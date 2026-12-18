import { guestOrderStage } from './public-bill.service';

const base = {
  status: 'OPEN',
  acceptance: 'NOT_REQUIRED',
  kitchenHeldUntilPaid: false,
  heldForPayment: false,
  kots: [] as { status: string }[],
};
const kots = (...statuses: string[]) => statuses.map((status) => ({ status }));

describe('guestOrderStage', () => {
  it('waits for staff when the order needs accepting', () => {
    expect(guestOrderStage({ ...base, acceptance: 'PENDING' })).toBe(
      'AWAITING_ACCEPTANCE',
    );
  });

  it('says so plainly when staff reject or cancel the order', () => {
    expect(guestOrderStage({ ...base, acceptance: 'REJECTED' })).toBe(
      'REJECTED',
    );
    expect(guestOrderStage({ ...base, status: 'CANCELLED' })).toBe('CANCELLED');
  });

  it('a pay-first order with no kitchen ticket is waiting for payment', () => {
    expect(guestOrderStage({ ...base, kitchenHeldUntilPaid: true })).toBe(
      'WAITING_PAYMENT',
    );
  });

  it('follows the kitchen tickets, ignoring cancelled ones', () => {
    expect(guestOrderStage({ ...base, kots: kots('NEW') })).toBe('RECEIVED');
    expect(guestOrderStage({ ...base, kots: kots('NEW', 'PREPARING') })).toBe(
      'PREPARING',
    );
    expect(guestOrderStage({ ...base, kots: kots('READY', 'CANCELLED') })).toBe(
      'READY',
    );
    expect(guestOrderStage({ ...base, kots: kots('READY', 'SERVED') })).toBe(
      'READY',
    );
    expect(guestOrderStage({ ...base, kots: kots('SERVED') })).toBe(
      'COLLECTED',
    );
  });

  it('a paid order still shows where its food is', () => {
    expect(
      guestOrderStage({ ...base, status: 'PAID', kots: kots('PREPARING') }),
    ).toBe('PREPARING');
  });
});
