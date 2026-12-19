import { storedTimeZone } from '../../common/time';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  customerMenuTheme,
  resolveTaxLabel,
  type KioskOrderDto,
} from '@nodedr-restaurant/types';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { BillShareService } from '../bill-share/bill-share.service';
import { assertMenuItemsAvailable } from '../menu/item-availability';
import { OrdersService } from '../orders/orders.service';
import { PublicMenuService } from './public-menu.service';

const SERVICE_LABEL = { DINE_IN: 'Dine-in', TAKEAWAY: 'Takeaway' } as const;
const MAX_ORDER_ATTEMPTS = 3;

/**
 * Self-service kiosk, reached only through the branch's opaque kioskToken.
 * Deliberately narrow: it can read the customer-visible menu and create one
 * KIOSK order at a time — never read back an order, list orders or touch any
 * staff data. Prices, modifiers and tax are all recomputed by OrdersService
 * (the same code the POS uses); nothing the client sends is trusted for money.
 */
@Injectable()
export class PublicKioskService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ordersService: OrdersService,
    private readonly publicMenu: PublicMenuService,
    private readonly notifications: NotificationsService,
    private readonly billShare: BillShareService,
  ) {}

  private async resolveBranch(kioskToken: string) {
    // A short/garbage token can never match; avoids a pointless query.
    if (!/^[a-f0-9]{32}$/.test(kioskToken)) {
      throw new NotFoundException('This kiosk is not available');
    }
    const branch = await this.prisma.branch.findUnique({
      where: { kioskToken },
      include: { restaurant: true },
    });
    if (!branch || !branch.isActive) {
      throw new NotFoundException('This kiosk is not available');
    }
    return branch;
  }

  /**
   * The table behind a table QR card, when it belongs to this branch. An
   * unknown or foreign token is ignored (the guest still orders, untabled).
   */
  private async resolveTable(branchId: string, tableToken?: string) {
    if (!tableToken || !/^[a-f0-9]{32}$/.test(tableToken)) return null;
    return this.prisma.table.findFirst({
      where: { qrToken: tableToken, floor: { branchId } },
      select: { id: true, number: true },
    });
  }

  /**
   * The table a phone order comes from under the branch's QR ordering mode:
   * "SHOP" ignores table cards (one shop-wide QR, orders untabled); "TABLE"
   * and "BOTH" honour them. A missing setting reads as "BOTH".
   */
  private tableForMode(
    branch: { id: string; qrOrderingMode?: string | null },
    tableToken?: string,
  ) {
    return branch.qrOrderingMode === 'SHOP'
      ? Promise.resolve(null)
      : this.resolveTable(branch.id, tableToken);
  }

  async getMenu(kioskToken: string, tableToken?: string) {
    const branch = await this.resolveBranch(kioskToken);
    const categories = await this.publicMenu.menuCategoriesForBranch(branch.id);
    const table = await this.tableForMode(branch, tableToken);
    return {
      table: table ? { number: table.number } : null,
      // Table QRs only: a phone that opened the shop-wide QR (or a stale
      // card) is asked to scan the card on its table. The kiosk touchscreen
      // ignores this.
      tableRequired: branch.qrOrderingMode === 'TABLE' && !table,
      restaurantName: branch.restaurant.name,
      branchName: branch.name,
      logoUrl: branch.restaurant.logoUrl ?? null,
      currency: branch.restaurant.currency,
      timezone: storedTimeZone(branch.restaurant.timezone),
      country: branch.country,
      taxMode: branch.taxMode,
      serviceChargePercent: branch.serviceChargePercent,
      serviceChargeFlat: branch.serviceChargeFlat,
      taxLabel: resolveTaxLabel(branch.taxRegime, branch.taxLabel),
      // Counter QR pay-first (phones only): needs a UPI id to pay to.
      payFirst: branch.qrPayFirst && !!branch.restaurant.upiVpa,
      services: {
        dineIn: branch.kioskDineInEnabled,
        takeaway: branch.kioskTakeawayEnabled,
      },
      // Settings > Appearance colours for the phone menu; null = Clean light.
      theme: customerMenuTheme(branch.appearance),
      // Empty categories are not worth a button on a touchscreen.
      categories: categories.filter((c) => c.items.length > 0),
    };
  }

  async createOrder(kioskToken: string, dto: KioskOrderDto) {
    const branch = await this.resolveBranch(kioskToken);
    // Emergency stop (Settings → Pause customer ordering): no new kiosk
    // orders while paused; staff POS is unaffected.
    if (branch.customerOrderingPaused) {
      throw new BadRequestException(
        'Online ordering is temporarily paused. Please order at the counter.',
      );
    }
    if (
      (dto.serviceType === 'DINE_IN' && !branch.kioskDineInEnabled) ||
      (dto.serviceType === 'TAKEAWAY' && !branch.kioskTakeawayEnabled)
    ) {
      throw new BadRequestException('That service option is not available');
    }

    // Retry of a submit we already completed: hand back the same order.
    const existing = await this.findByRequestId(branch.id, dto.requestId);
    if (existing) return this.present(existing, branch);

    // Table QRs only (Settings > Customer kiosk): a phone order must come
    // from a table card of this branch. The kiosk touchscreen is unaffected.
    const fromTable = await this.tableForMode(branch, dto.tableToken);
    if (
      dto.source === 'phone' &&
      branch.qrOrderingMode === 'TABLE' &&
      !fromTable
    ) {
      throw new BadRequestException(
        'Please scan the QR code on your table to order.',
      );
    }

    await this.assertAvailable(branch.id, dto.items);

    if (dto.appendTo) {
      const appended = await this.tryAppend(branch, dto);
      if (appended) return appended;
    }

    const createdById = await this.resolveActor(branch.id);
    const table = dto.serviceType === 'DINE_IN' ? fromTable : null;
    // Pay-first phone order: no acceptance step (nothing reaches the kitchen
    // until staff take the payment, so a leaked link cannot fire tickets).
    const payFirst =
      dto.source === 'phone' && branch.qrPayFirst && !!branch.restaurant.upiVpa;

    for (let attempt = 1; ; attempt++) {
      try {
        const order = await this.ordersService.createOrder(
          branch.id,
          createdById,
          {
            type: 'KIOSK',
            ...(table ? { tableId: table.id } : {}),
            notes: [
              dto.source === 'phone'
                ? table
                  ? 'Table QR'
                  : 'Counter QR'
                : 'Kiosk',
              table ? `Table ${table.number}` : null,
              SERVICE_LABEL[dto.serviceType],
            ]
              .filter(Boolean)
              .join(' · '),
            items: dto.items.map((i) => ({
              menuItemId: i.menuItemId,
              quantity: i.quantity,
              modifierIds: i.modifierIds,
              ...(i.weightGrams != null ? { weightGrams: i.weightGrams } : {}),
              ...(i.grossWeightGrams != null
                ? { grossWeightGrams: i.grossWeightGrams }
                : {}),
              ...(i.tareWeightGrams != null
                ? { tareWeightGrams: i.tareWeightGrams }
                : {}),
              ...(i.comboSelections?.length
                ? { comboSelections: i.comboSelections }
                : {}),
            })),
          },
          // ONLINE channel => category visibility + guest modifier limits
          // are enforced. Acceptance gate like QR orders: the order waits in
          // the Incoming strip unless the branch auto-confirms, so a leaked
          // kiosk URL can never fire kitchen tickets unreviewed.
          {
            channel: 'ONLINE',
            clientRequestId: dto.requestId,
            requireAcceptance: !payFirst,
            holdKitchenUntilPaid: payFirst,
          },
        );
        await this.alertOnBurst(branch.id, order.orderNumber);
        return this.present(order, branch);
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002'
        ) {
          // Either a concurrent duplicate submit (same requestId) ...
          const dup = await this.findByRequestId(branch.id, dto.requestId);
          if (dup) return this.present(dup, branch);
          // ... or two orders racing for the same daily order number.
          if (attempt < MAX_ORDER_ATTEMPTS) continue;
        }
        throw err;
      }
    }
  }

  // Request ids of rounds already added to an order, so a retried submit
  // (lost response) does not add the same items twice. Appends have no row
  // of their own to carry a unique clientRequestId, and a retry comes within
  // seconds, so an in-memory window is enough.
  private readonly appendedRequests = new Map<
    string,
    { orderId: string; at: number }
  >();
  private static readonly APPEND_REPLAY_MS = 60 * 60_000;

  /**
   * "Order more" from the phone's status page: add this round to the guest's
   * earlier order while it is still open, not declined and unpaid. Returns
   * null when it can't, and the caller creates a new order instead.
   */
  private async tryAppend(
    branch: Awaited<ReturnType<PublicKioskService['resolveBranch']>>,
    dto: KioskOrderDto,
  ) {
    const now = Date.now();
    for (const [key, v] of this.appendedRequests) {
      if (now - v.at > PublicKioskService.APPEND_REPLAY_MS)
        this.appendedRequests.delete(key);
    }
    const replay = this.appendedRequests.get(dto.requestId);
    if (replay) {
      const done = await this.prisma.order.findFirst({
        where: { id: replay.orderId, branchId: branch.id },
        include: { items: true },
      });
      if (done) return { ...this.present(done, branch), appended: true };
    }

    let claims: { orderId: string; branchId: string };
    try {
      claims = this.billShare.verifyOrderStatusToken(dto.appendTo!);
    } catch {
      return null;
    }
    if (claims.branchId !== branch.id) return null;
    const order = await this.prisma.order.findFirst({
      where: { id: claims.orderId, branchId: branch.id },
      select: {
        status: true,
        acceptance: true,
        payments: { select: { id: true }, take: 1 },
      },
    });
    if (
      !order ||
      order.status !== 'OPEN' ||
      order.acceptance === 'REJECTED' ||
      order.payments.length > 0
    ) {
      return null;
    }

    try {
      await this.ordersService.addItems(
        branch.id,
        claims.orderId,
        dto.items.map((i) => ({
          menuItemId: i.menuItemId,
          quantity: i.quantity,
          modifierIds: i.modifierIds,
          ...(i.weightGrams != null ? { weightGrams: i.weightGrams } : {}),
          ...(i.grossWeightGrams != null
            ? { grossWeightGrams: i.grossWeightGrams }
            : {}),
          ...(i.tareWeightGrams != null
            ? { tareWeightGrams: i.tareWeightGrams }
            : {}),
          ...(i.comboSelections?.length
            ? { comboSelections: i.comboSelections }
            : {}),
        })),
        { enforceModifierLimits: true, websiteOnly: true },
      );
    } catch (err) {
      // Closed, billed or paid in the meantime: fall back to a new order.
      if (
        err instanceof BadRequestException ||
        err instanceof ConflictException
      ) {
        return null;
      }
      throw err;
    }
    this.appendedRequests.set(dto.requestId, {
      orderId: claims.orderId,
      at: now,
    });
    const updated = await this.prisma.order.findFirstOrThrow({
      where: { id: claims.orderId },
      include: { items: true },
    });
    return { ...this.present(updated, branch), appended: true };
  }

  /**
   * Burst alert: many unauthenticated kiosk orders in a few minutes usually
   * means the kiosk URL leaked or a script is firing orders. Staff get one
   * notification (and can hit Settings → Pause customer ordering in one tap);
   * the created-order throttle already bounds the rate itself.
   */
  private async alertOnBurst(branchId: string, latestOrderNumber: string) {
    try {
      const since = new Date(Date.now() - 5 * 60_000);
      const recent = await this.prisma.order.count({
        where: { branchId, type: 'KIOSK', createdAt: { gt: since } },
      });
      // Alert once per burst, not on every later order while the sliding
      // window stays above the threshold. A plain `recent === 10` check
      // can be skipped entirely when concurrent submissions all commit
      // before any count runs, so also require that no burst alert was
      // sent recently.
      if (recent >= 10) {
        const alreadyAlerted = await this.prisma.notification.findFirst({
          where: {
            branchId,
            type: 'kiosk.burst',
            createdAt: { gt: new Date(Date.now() - 30 * 60_000) },
          },
          select: { id: true },
        });
        if (!alreadyAlerted) {
          await this.notifications.notifyByPermission(
            branchId,
            'settings.manage',
            {
              type: 'kiosk.burst',
              title: 'Unusual burst of kiosk orders',
              body: `${recent} kiosk orders in the last 5 minutes (latest ${latestOrderNumber}). If these look wrong, pause customer ordering in Settings.`,
              entity: 'Branch',
              entityId: branchId,
            },
          );
        }
      }
    } catch {
      // Best-effort: the order itself already succeeded.
    }
  }

  private findByRequestId(branchId: string, clientRequestId: string) {
    return this.prisma.order.findFirst({
      where: { branchId, clientRequestId },
      include: { items: true },
    });
  }

  /** Items switched off (or removed) since the kiosk loaded its menu. */
  private async assertAvailable(
    branchId: string,
    items: KioskOrderDto['items'],
  ) {
    const ids = [...new Set(items.map((i) => i.menuItemId))];
    const found = await this.prisma.menuItem.findMany({
      where: { id: { in: ids }, branchId },
      select: {
        id: true,
        isActive: true,
        pausedUntil: true,
        category: { select: { isActive: true } },
      },
    });
    assertMenuItemsAvailable(ids, found);
  }

  // Order.createdById is a required FK and a kiosk has no staff login:
  // attribute to the first staff member linked to the branch, exactly as the
  // table-QR flow does when no waiter is assigned.
  private async resolveActor(branchId: string) {
    const link = await this.prisma.userBranch.findFirst({
      where: { branchId },
      orderBy: { userId: 'asc' },
    });
    if (!link) {
      throw new NotFoundException(
        'This branch has no staff to receive the order',
      );
    }
    return link.userId;
  }

  // Only what the confirmation/ticket needs: no ids, no staff, no payments.
  private present(
    order: {
      id: string;
      orderNumber: string;
      subtotal: Prisma.Decimal;
      taxAmount: Prisma.Decimal;
      totalAmount: Prisma.Decimal;
      createdAt: Date;
      notes: string | null;
      acceptance?: string | null;
      items: {
        nameSnapshot: string;
        quantity: number;
        lineTotal: Prisma.Decimal;
        comboComponents?: { nameSnapshot: string; quantity: number }[];
      }[];
    },
    branch: { id: string; restaurant: { currency: string } },
  ) {
    const currency = branch.restaurant.currency;
    return {
      orderNumber: order.orderNumber,
      // The guest's own link to watch and pay this order (counter QR on a
      // phone). Signed, day-long, resolves to this one order only.
      statusToken: this.billShare.issueOrderStatusToken(order.id, branch.id),
      createdAt: order.createdAt,
      currency,
      items: order.items.map((i) => ({
        name: i.nameSnapshot,
        quantity: i.quantity,
        lineTotal: i.lineTotal.toString(),
        ...(i.comboComponents?.length
          ? {
              comboComponents: i.comboComponents.map((c) => ({
                name: c.nameSnapshot,
                quantity: c.quantity,
              })),
            }
          : {}),
      })),
      subtotal: order.subtotal.toString(),
      taxAmount: order.taxAmount.toString(),
      totalAmount: order.totalAmount.toString(),
      // Kiosk orders are never paid by the kiosk itself.
      paid: false,
      // PENDING when the branch requires staff acceptance: the guest
      // confirmation must say the order awaits acceptance, not "sent".
      acceptance: order.acceptance ?? 'CONFIRMED',
    };
  }
}
