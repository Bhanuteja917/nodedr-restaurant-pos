// Orders board (Clean design): which lane an open order sits in.
export type Lane = "accept" | "paying" | "cooking" | "ready" | "unpaid";

const LIVE = new Set(["NEW", "HELD", "ACCEPTED", "PREPARING", "READY"]);

export interface LaneInput {
  acceptance: string;
  heldForPayment?: boolean;
  kitchenHeldUntilPaid?: boolean;
  kots?: { status: string }[];
}

/** Kitchen tickets still in the kitchen (not served, cancelled or declined). */
export function liveKots<T extends { status: string }>(kots: T[] | undefined): T[] {
  return (kots ?? []).filter((k) => LIVE.has(k.status));
}

export function laneOf(o: LaneInput): Lane {
  if (o.acceptance === "PENDING") return "accept";
  if (o.heldForPayment || o.kitchenHeldUntilPaid) return "paying";
  const live = liveKots(o.kots);
  if (live.length > 0 && live.every((k) => k.status === "READY")) return "ready";
  if (live.length > 0) return "cooking";
  return "unpaid";
}
