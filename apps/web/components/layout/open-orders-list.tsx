"use client";

import { hasPermission } from "@/hooks/use-auth";
import { useBranch } from "@/hooks/use-branch";
import { useManagedOrders, type ManagedOrder } from "@/hooks/use-orders";
import { type Translate, useI18n } from "@/lib/i18n/context";
import { openEntity } from "@/lib/entity-events";
import { minutesSince, orderToken } from "@/lib/order-token";
import type { SessionUser } from "@nodedr-restaurant/types";

// Clean sidebar: the orders still open right now, newest first, listed like
// a chat history. Tapping one opens that order's window.
const SHOWN = 8;

function where(t: Translate, o: ManagedOrder) {
  if (o.table) return o.table.name ?? t("Table {number}", { number: o.table.number });
  if (o.type === "TAKEAWAY") return t("Take away");
  if (o.type === "DELIVERY") return t("Delivery");
  if (o.type === "QR_ORDER" || o.type === "KIOSK") return t("Shop QR");
  return o.guestName ?? t("Eat here");
}

function state(t: Translate, o: ManagedOrder) {
  if (o.heldForPayment) return t("paying");
  const m = minutesSince(o.createdAt);
  return m < 1 ? t("just now") : t("{m} min", { m });
}

export function OpenOrdersList({ user, onNavigate }: { user?: SessionUser; onNavigate?: () => void }) {
  const { t } = useI18n();
  const { branchId } = useBranch();
  const allowed = hasPermission(user, "orders.create");
  const { data } = useManagedOrders(allowed ? branchId : null, "active");
  if (!allowed) return null;
  const orders = (data ?? [])
    .filter((o) => o.status === "OPEN" || o.status === "BILLED")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="flex min-h-0 flex-col px-2.5">
      <p className="px-2.5 pt-4 pb-1.5 text-xs font-medium text-muted-foreground">{t("Open orders")}</p>
      {orders.length === 0 ? (
        <p className="px-2.5 py-1 text-sm text-muted-foreground">{t("Nothing open right now")}</p>
      ) : (
        <ul className="flex flex-col gap-px" aria-label={t("Open orders")}>
          {orders.slice(0, SHOWN).map((o) => (
            <li key={o.id}>
              <button
                type="button"
                onClick={() => {
                  openEntity("Order", o.id);
                  onNavigate?.();
                }}
                className="flex h-9 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent/70"
              >
                <span className="w-8 shrink-0 font-semibold tabular-nums">{orderToken(o.orderNumber)}</span>
                <span className="truncate text-muted-foreground">
                  {where(t, o)} · {state(t, o)}
                </span>
              </button>
            </li>
          ))}
          {orders.length > SHOWN && (
            <li className="px-2.5 py-1 text-xs text-muted-foreground">
              {t("{count} more on the Orders screen", { count: orders.length - SHOWN })}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
