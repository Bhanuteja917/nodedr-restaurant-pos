"use client";

import { useBranch } from "@/hooks/use-branch";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { useUpdateKotStatus } from "@/hooks/use-kds";
import {
  useAcceptOrder,
  useManagedOrders,
  useReleaseOrder,
  useSendToKitchen,
  type ManagedOrder,
} from "@/hooks/use-orders";
import { useStaffFormat } from "@/hooks/use-staff-format";
import { openEntity } from "@/lib/entity-events";
import { type Translate, useI18n } from "@/lib/i18n/context";
import { ageText } from "@/lib/age-text";
import { minutesSince, orderToken } from "@/lib/order-token";
import { laneOf, liveKots, type Lane } from "@/lib/order-lanes";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

// Clean Orders board: every open order in one of five lanes, read left to
// right: to accept, paying, cooking, ready, and served but not paid yet. A
// card opens the order's full window; the button on it does the next step.

const LANES: { key: Lane; label: string }[] = [
  { key: "accept", label: "To accept" },
  { key: "paying", label: "Paying" },
  { key: "cooking", label: "Cooking" },
  { key: "ready", label: "Ready to collect" },
  { key: "unpaid", label: "Served, not paid" },
];

function whereOf(t: Translate, o: ManagedOrder) {
  if (o.table) return o.table.name ?? t("Table {number}", { number: o.table.number });
  if (o.type === "TAKEAWAY") return t("Take away");
  if (o.type === "DELIVERY") return t("Delivery");
  if (o.type === "QR_ORDER" || o.type === "KIOSK") return t("Shop QR");
  return t("Eat here");
}

function OrderCard({ order, lane }: { order: ManagedOrder; lane: Lane }) {
  const { t } = useI18n();
  const fmt = useStaffFormat();
  const { branchId } = useBranch();
  const { data: me } = useCurrentUser();
  const accept = useAcceptOrder(branchId);
  const release = useReleaseOrder(branchId);
  const sendUnpaid = useSendToKitchen(branchId);
  const kot = useUpdateKotStatus(branchId);
  const canKitchen = hasPermission(me?.user, "kds.manage");
  const age = minutesSince(order.createdAt);
  const late = (lane === "cooking" || lane === "accept" || lane === "paying") && age >= 10;
  const name = order.guestName ?? order.customer?.name;
  const live = liveKots(order.kots);

  const advance = (from: string, to: "READY" | "SERVED", done: string) => {
    const ids = live.filter((k) => k.status === from).map((k) => k.id);
    Promise.all(ids.map((id) => kot.mutateAsync({ id, status: to })))
      .then(() => toast.success(done))
      .catch((e) => toast.error(e instanceof Error ? e.message : t("Could not save")));
  };

  type Step = { label: string; run: () => void; busy: boolean };
  let action: Step | null = null;
  let second: Step | null = null;
  if (lane === "accept") {
    action = {
      label: t("Accept"),
      busy: accept.isPending,
      run: () => accept.mutate(order.id, { onError: (e) => toast.error(e instanceof Error ? e.message : t("Could not save")) }),
    };
  } else if (lane === "paying" && order.kitchenHeldUntilPaid) {
    // Taking the payment in the order window fires the kitchen tickets.
    action = { label: t("Take payment"), busy: false, run: () => openEntity("Order", order.id) };
    second = {
      label: t("Send to kitchen unpaid"),
      busy: sendUnpaid.isPending,
      run: () => sendUnpaid.mutate(order.id, { onError: (e) => toast.error(e instanceof Error ? e.message : t("Could not save")) }),
    };
  } else if (lane === "paying") {
    action = {
      label: t("Send to kitchen anyway"),
      busy: release.isPending,
      run: () => release.mutate(order.id),
    };
  } else if (lane === "cooking" && canKitchen && live.length > 0 && live.every((k) => k.status === "PREPARING")) {
    action = {
      label: t("Ready"),
      busy: kot.isPending,
      run: () => advance("PREPARING", "READY", t("Token {token} is ready", { token: orderToken(order.orderNumber) })),
    };
  } else if (lane === "ready" && canKitchen) {
    action = {
      label: t("Collected"),
      busy: kot.isPending,
      run: () => advance("READY", "SERVED", t("Token {token} collected", { token: orderToken(order.orderNumber) })),
    };
  } else if (lane === "unpaid") {
    action = { label: t("Take payment"), busy: false, run: () => openEntity("Order", order.id) };
  }

  return (
    <article
      className={cn(
        "flex flex-col gap-3 rounded-[20px] p-4",
        lane === "ready" ? "bg-success/10" : late ? "bg-warning/10" : "bg-secondary",
      )}
    >
      <button
        type="button"
        onClick={() => openEntity("Order", order.id)}
        className="flex flex-col gap-1.5 text-left"
        aria-label={t("Open order {token}", { token: orderToken(order.orderNumber) })}
      >
        <span className="flex items-baseline justify-between gap-2">
          <span className="text-[28px] leading-none font-semibold tabular-nums text-foreground">
            {orderToken(order.orderNumber)}
          </span>
          <span className={cn("text-xs tabular-nums", late ? "text-warning" : "text-muted-foreground")}>
            {ageText(t, age)}
          </span>
        </span>
        <span className="text-sm text-muted-foreground">
          {whereOf(t, order)}
          {name ? ` · ${name}` : ""}
          {" · "}
          {fmt.currency(order.totalAmount)}
        </span>
        <span className="flex flex-col text-sm text-foreground">
          {order.items.slice(0, 4).map((i) => (
            <span key={i.id} className="truncate">
              {i.quantity} × {i.nameSnapshot}
            </span>
          ))}
          {order.items.length > 4 && (
            <span className="text-muted-foreground">{t("{count} more items", { count: order.items.length - 4 })}</span>
          )}
        </span>
        {lane === "paying" && order.payIntent === "CASH" && (
          <span className="text-xs text-warning">{t("Cash due at register")}</span>
        )}
      </button>
      {(action || second) && (
        <div className="flex flex-wrap gap-2">
          {action && (
            <button
              type="button"
              disabled={action.busy}
              onClick={action.run}
              className="h-10 flex-1 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-50"
            >
              {action.label}
            </button>
          )}
          {second && (
            <button
              type="button"
              disabled={second.busy}
              onClick={second.run}
              className="h-10 flex-1 rounded-full border border-input bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-50"
            >
              {second.label}
            </button>
          )}
        </div>
      )}
    </article>
  );
}

export function OrdersBoard() {
  const { t } = useI18n();
  const { branchId } = useBranch();
  const { data: active, isLoading } = useManagedOrders(branchId, "active");
  const { data: pending } = useManagedOrders(branchId, "pending");
  const orders = [...(pending ?? []), ...(active ?? [])].filter(
    (o) => o.status === "OPEN" || o.status === "BILLED",
  );
  const byLane = new Map<Lane, ManagedOrder[]>(LANES.map((l) => [l.key, []]));
  for (const o of orders) byLane.get(laneOf(o))?.push(o);
  for (const list of byLane.values()) list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  // Lanes with nothing in them stay out of the way, except the three every shift uses.
  const shown = LANES.filter((l) => (byLane.get(l.key)?.length ?? 0) > 0 || l.key === "cooking" || l.key === "ready" || l.key === "paying");

  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-64 rounded-[20px]" />
        ))}
      </div>
    );
  }

  return (
    <div
      className="grid min-h-0 gap-5 overflow-x-auto pb-2"
      style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(240px, 1fr))` }}
    >
      {shown.map((lane) => {
        const list = byLane.get(lane.key) ?? [];
        return (
          <section key={lane.key} aria-label={t(lane.label)} className="flex min-w-0 flex-col gap-3">
            <h2 className="flex items-center gap-2 px-1 text-sm font-medium text-foreground">
              {t(lane.label)}
              <span className="rounded-full bg-secondary px-2 py-0.5 text-xs tabular-nums text-muted-foreground">
                {list.length}
              </span>
            </h2>
            {list.length === 0 ? (
              <p className="rounded-[20px] border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                {t("Nothing here")}
              </p>
            ) : (
              list.map((o) => <OrderCard key={o.id} order={o} lane={lane.key} />)
            )}
          </section>
        );
      })}
    </div>
  );
}
