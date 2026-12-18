import { qrForBill } from '../orders/upi';
import { storedTimeZone } from '../../common/time';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { BillPreviewDto } from '@nodedr-restaurant/types';
import { PrismaService } from '../../prisma/prisma.service';
import { BillShareService } from '../bill-share/bill-share.service';
import { OrdersService } from '../orders/orders.service';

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
      ...bill,
    };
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
