import { qrForBill } from '../orders/upi';
import { storedTimeZone } from '../../common/time';
import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { BillPreviewDto } from '@nodedr-restaurant/types';
import { PrismaService } from '../../prisma/prisma.service';
import { BillShareService } from '../bill-share/bill-share.service';
import { OrdersService } from '../orders/orders.service';
import { NotificationsService } from '../../notifications/notifications.service';

/** Where a guest's order is, in the words the status page shows. */
export type GuestOrderStage =
  | 'AWAITING_ACCEPTANCE'
  | 'REJECTED'
  | 'CANCELLED'
  | 'WAITING_PAYMENT'
  | 'RECEIVED'
  | 'PREPARING'
  | 'READY'
  | 'COLLECTED';

/**
 * One honest stage from the order and its kitchen tickets. A paid order whose
 * food is still cooking stays at its kitchen stage: payment shows separately.
 */
export function guestOrderStage(order: {
  status: string;
  acceptance: string | null;
  kitchenHeldUntilPaid: boolean;
  heldForPayment: boolean;
  kots: { status: string }[];
}): GuestOrderStage {
  if (order.acceptance === 'REJECTED') return 'REJECTED';
  if (order.status === 'CANCELLED') return 'CANCELLED';
  if (order.acceptance === 'PENDING') return 'AWAITING_ACCEPTANCE';
  const k = order.kots
    .map((x) => x.status)
    .filter((s) => s !== 'CANCELLED' && s !== 'REJECTED');
  if (k.length === 0)
    return order.kitchenHeldUntilPaid || order.heldForPayment
      ? 'WAITING_PAYMENT'
      : 'RECEIVED';
  if (k.every((s) => s === 'SERVED')) return 'COLLECTED';
  if (k.every((s) => s === 'READY' || s === 'SERVED')) return 'READY';
  if (k.some((s) => s === 'PREPARING' || s === 'ACCEPTED')) return 'PREPARING';
  return 'RECEIVED';
}

@Injectable()
export class PublicBillService {
  constructor(
    private readonly billShare: BillShareService,
    private readonly orders: OrdersService,
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  // Returns only what a paper bill already shows: no internal ids, costs or
  // other orders. Priced live with the adjustments signed into the token, so
  // an item added after the QR was shown is reflected and a paid order shows
  // its stored receipt figures.
  async getByToken(token: string) {
    const { orderId, branchId, adj } = this.billShare.verifyToken(token);
    return this.build(orderId, branchId, adj);
  }

  /**
   * The counter-QR guest's own order: the same bill a bill link shows, plus
   * where the kitchen is with it. Reachable only with the signed status token
   * handed back when that phone placed the order.
   */
  async getOrderStatus(token: string) {
    const { orderId, branchId } = this.billShare.verifyOrderStatusToken(token);
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, branchId },
      select: {
        status: true,
        acceptance: true,
        kitchenHeldUntilPaid: true,
        heldForPayment: true,
        guestPaymentClaimedAt: true,
        kots: { select: { status: true } },
      },
    });
    if (!order)
      throw new UnauthorizedException(
        'This order link has expired or is no longer valid',
      );
    const bill = await this.build(orderId, branchId, {});
    return {
      stage: guestOrderStage(order),
      paid: order.status === 'PAID',
      // Pay-first: the guest already said they paid; staff are checking.
      paymentClaimed: !!order.guestPaymentClaimedAt,
      ...bill,
    };
  }

  /**
   * Pay-first counter QR: the guest says they paid by UPI. Nothing reaches
   * the bank from here, so this only tells the cashier to check and take the
   * payment (which then sends the order to the kitchen). Repeat taps are
   * harmless: the first claim's time is kept and staff are told once.
   */
  async claimPayment(token: string, ref?: string) {
    const { orderId, branchId } = this.billShare.verifyOrderStatusToken(token);
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, branchId },
      select: {
        orderNumber: true,
        status: true,
        totalAmount: true,
        notes: true,
        guestPaymentClaimedAt: true,
      },
    });
    if (!order)
      throw new UnauthorizedException(
        'This order link has expired or is no longer valid',
      );
    if (order.status !== 'OPEN') {
      throw new ConflictException('This order is already closed or paid');
    }
    const cleanRef = ref?.replace(/[^A-Za-z0-9-]/g, '').slice(0, 40) || null;
    const first = !order.guestPaymentClaimedAt;
    const note = `Guest says paid by UPI${cleanRef ? ` (ref ${cleanRef})` : ''}`;
    await this.prisma.order.update({
      where: { id: orderId },
      data: {
        guestPaymentClaimedAt: order.guestPaymentClaimedAt ?? new Date(),
        ...(cleanRef ? { guestPaymentRef: cleanRef } : {}),
        ...(first || cleanRef
          ? {
              notes: [
                order.notes?.replace(/ · Guest says paid by UPI.*$/, ''),
                note,
              ]
                .filter(Boolean)
                .join(' · '),
            }
          : {}),
      },
    });
    if (first) {
      try {
        await this.notifications.notifyByPermission(branchId, 'orders.create', {
          type: 'order.guest_paid',
          title: `Order ${order.orderNumber}: customer says paid`,
          body: `Check your UPI app for ${Number(order.totalAmount).toFixed(2)}${cleanRef ? ` (ref ${cleanRef})` : ''}, then take the payment as UPI to send it to the kitchen.`,
          entity: 'Order',
          entityId: orderId,
        });
      } catch {
        // Best effort: the note on the order still shows it.
      }
    }
    return this.getOrderStatus(token);
  }

  private async build(orderId: string, branchId: string, adj: BillPreviewDto) {
    const { order, overrides } = await this.orders.getBillForPrint(
      branchId,
      orderId,
      adj,
    );
    const restaurant = order.branch.restaurant;

    return {
      restaurantName: restaurant.name,
      currency: restaurant.currency,
      timezone: storedTimeZone(restaurant.timezone),
      branch: {
        name: order.branch.name,
        address: order.branch.address,
        phone: order.branch.phone,
      },
      order: {
        orderNumber: order.orderNumber,
        type: order.type,
        createdAt: order.createdAt,
        table: order.table
          ? { label: order.table.name ?? `#${order.table.number}` }
          : null,
        customer: order.customer ? { name: order.customer.name } : null,
        subtotal: Number(order.subtotal),
        discountAmount: Number(overrides.discountAmount),
        taxAmount: Number(overrides.taxAmount),
        tipAmount: Number(overrides.tipAmount),
        deliveryAddress: order.deliveryAddress ?? null,
        deliveryPincode: order.deliveryPincode ?? null,
        serviceChargeAmount: Number(overrides.serviceChargeAmount ?? 0),
        deliveryFee: Number(overrides.deliveryFee),
        loyaltyDiscountAmount: Number(overrides.loyaltyDiscountAmount),
        totalAmount: Number(overrides.totalAmount),
        isProvisional: overrides.isProvisional,
        amountPaid: Number(overrides.amountPaid),
        balanceDue: Number(overrides.balanceDue),
        items: order.items.map((item) => ({
          nameSnapshot: item.nameSnapshot,
          quantity: item.quantity,
          unitPriceSnapshot: Number(item.unitPriceSnapshot),
          lineTotal: Number(item.lineTotal),
          modifiers: item.modifiers.map((m) => ({
            nameSnapshot: m.nameSnapshot,
            priceAdjSnapshot: Number(m.priceAdjSnapshot),
          })),
          comboComponents: item.comboComponents.map((c) => ({
            nameSnapshot: c.nameSnapshot,
            quantity: c.quantity,
          })),
        })),
        payments: order.payments.map((p) => ({
          method: p.method,
          amount: Number(p.amount),
        })),
      },
      // Only while something is still owed and a QR scheme is configured.
      upi:
        restaurant.currency.toUpperCase() === 'INR' &&
        overrides.isProvisional &&
        overrides.balanceDue > 0 &&
        restaurant.upiVpa
          ? {
              vpa: restaurant.upiVpa,
              payeeName: restaurant.upiPayeeName || restaurant.name,
            }
          : null,
      // The same for any country's scheme (Pix, SEPA, QRIS, UPI), pre-built.
      qr: qrForBill({
        restaurant,
        orderNumber: order.orderNumber,
        balanceDue: overrides.balanceDue,
        isProvisional: overrides.isProvisional,
      }),
    };
  }
}
