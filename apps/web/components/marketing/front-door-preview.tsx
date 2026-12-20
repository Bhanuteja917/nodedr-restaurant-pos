"use client";

import { useI18n } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";

// A small, decorative picture of the Clean app (grey list of open orders beside
// a bill) for the front page and the sign-in page. Dish lines are drawn as bars
// so the picture reads the same in every language and for every restaurant.
const ORDERS = [
  { token: 14, status: "cooking", active: true },
  { token: 13, status: "ready", active: false },
  { token: 12, status: "cooking", active: false },
  { token: 11, status: "served", active: false },
] as const;

const STATUS_STYLE: Record<(typeof ORDERS)[number]["status"], string> = {
  cooking: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  ready: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  served: "bg-foreground/10 text-muted-foreground",
};

export function FrontDoorPreview({ className }: { className?: string }) {
  const { t } = useI18n();
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none select-none overflow-hidden rounded-2xl border border-border bg-background shadow-[0_24px_60px_-24px_rgb(0_0_0/0.25)]",
        className,
      )}
    >
      <div className="flex items-center gap-1.5 border-b border-border px-4 py-3">
        <span className="size-2.5 rounded-full bg-foreground/15" />
        <span className="size-2.5 rounded-full bg-foreground/15" />
        <span className="size-2.5 rounded-full bg-foreground/15" />
      </div>
      <div className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="flex flex-col gap-1 bg-sidebar p-3">
          <p className="px-2 pb-1 text-[0.7rem] font-medium uppercase tracking-wide text-muted-foreground">
            {t("front.preview.openOrders")}
          </p>
          {ORDERS.map((order) => (
            <div
              key={order.token}
              className={cn(
                "flex items-center justify-between gap-2 rounded-lg px-2 py-2",
                order.active && "bg-sidebar-accent",
              )}
            >
              <span className="truncate text-xs font-medium text-foreground">
                {t("front.preview.order", { n: order.token })}
              </span>
              <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[0.65rem] font-medium", STATUS_STYLE[order.status])}>
                {t(`front.preview.${order.status}`)}
              </span>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-foreground">{t("front.preview.order", { n: 14 })}</span>
            <span className="h-2 w-10 rounded-full bg-foreground/10" />
          </div>
          {[0.75, 0.55, 0.65].map((width, i) => (
            <div key={i} className="flex items-center justify-between gap-3">
              <span className="h-2 rounded-full bg-foreground/15" style={{ width: `${width * 100}%` }} />
              <span className="h-2 w-6 rounded-full bg-foreground/10" />
            </div>
          ))}
          <div className="mt-1 border-t border-dashed border-border pt-3">
            <div className="flex items-center justify-between">
              <span className="h-2.5 w-12 rounded-full bg-foreground/20" />
              <span className="h-2.5 w-8 rounded-full bg-foreground/20" />
            </div>
          </div>
          <div className="mt-1 flex h-8 items-center justify-center rounded-full bg-primary">
            <span className="h-2 w-16 rounded-full bg-primary-foreground/60" />
          </div>
        </div>
      </div>
    </div>
  );
}
