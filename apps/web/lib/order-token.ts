// The short number staff and guests call out: the daily sequence at the end
// of an order number ("20261219-0043" -> "43"). Anything else is shown whole.
export function orderToken(orderNumber: string): string {
  const m = /^\d{8}-(\d+)$/.exec(orderNumber);
  return m ? String(Number(m[1])) : orderNumber;
}

/** Whole minutes since a time, never negative. */
export function minutesSince(iso: string, now = Date.now()): number {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
}
