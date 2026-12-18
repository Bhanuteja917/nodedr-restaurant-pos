"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ChefHat, Clock, ReceiptText, ShoppingBag, XCircle } from "lucide-react";
import { use, useState, useSyncExternalStore } from "react";
import { buildUpiUri, upiAppLinks } from "@/lib/upi";
import { GuestBill, type PublicBillResponse } from "@/components/guest/guest-bill";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n/context";
import { LOCALE_TAGS } from "@/lib/i18n/locales";
import { cn } from "@/lib/utils";

type Stage =
  | "AWAITING_ACCEPTANCE"
  | "REJECTED"
  | "CANCELLED"
  | "WAITING_PAYMENT"
  | "RECEIVED"
  | "PREPARING"
  | "READY"
  | "COLLECTED";

interface OrderStatusResponse extends PublicBillResponse {
  stage: Stage;
  paid: boolean;
  paymentClaimed?: boolean;
}

// Stops polling once nothing more can happen to the order.
const FINAL: Stage[] = ["REJECTED", "CANCELLED"];
const STEPS: Stage[] = ["RECEIVED", "PREPARING", "READY"];

// The counter-QR guest's own page: token number, where the kitchen is, and
// the bill with a pay-by-UPI button. No login: the signed token in the URL
// was handed to this phone when it placed the order (PublicBillService).
export default function OrderStatusPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const { t, locale } = useI18n();
  const localeTag = LOCALE_TAGS[locale];

  const { data, isLoading, error } = useQuery({
    queryKey: ["public-order-status", token],
    queryFn: () => api.get<OrderStatusResponse>(`/public/order-status/${encodeURIComponent(token)}`),
    retry: false,
    refetchInterval: (q) => {
      const d = q.state.data;
      if (q.state.status === "error") return false;
      if (d && (FINAL.includes(d.stage) || (d.stage === "COLLECTED" && d.paid))) return false;
      return 5_000;
    },
    refetchIntervalInBackground: false,
  });

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-2 bg-background px-6 text-center">
        <ReceiptText className="h-10 w-10 text-muted-foreground" aria-hidden />
        <p className="text-lg font-medium text-foreground">{t("order.qrNotRecognized")}</p>
        <p className="text-sm text-muted-foreground">
          {error instanceof ApiError ? error.message : t("order.askStaffForHelp")}
        </p>
      </div>
    );
  }

  const stage = data?.stage;
  const orderMoreHref = typeof window !== "undefined" ? lastCounterHref() : null;
  // "Order more" adds to this order while it can still take items.
  const canAppend = !!data && !!stage && !data.paid && !FINAL.includes(stage);

  return (
    <div className="kiosk-root counter-root min-h-screen bg-background pb-10 text-foreground">
      <header className="bg-gradient-to-b from-accent to-background px-4 pb-2 pt-4">
        {isLoading || !data ? (
          <Skeleton className="h-14 w-48 rounded-2xl" />
        ) : (
          <div className="mx-auto flex max-w-lg items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-xl font-extrabold text-primary-foreground shadow-sm" aria-hidden>
              {data.restaurantName.trim().charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-extrabold leading-tight tracking-tight">{data.restaurantName}</h1>
              <p className="truncate text-sm text-muted-foreground">{data.branch.name}</p>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-4">
        {isLoading || !data || !stage ? (
          <div className="flex flex-col gap-4">
            <Skeleton className="h-40 rounded-2xl" />
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 rounded-xl" />
            ))}
          </div>
        ) : (
          <>
            <section
              aria-live="polite"
              className={cn(
                "flex flex-col items-center gap-2 rounded-2xl p-6 text-center shadow-sm ring-1",
                stage === "READY" ? "bg-success/10 ring-success" : "bg-card ring-border/60",
              )}
            >
              <p className="text-4xl font-bold tabular-nums tracking-tight text-foreground">
                {t("order.orderNumber", { number: shortNumber(data.order.orderNumber) })}
              </p>
              <StageLine stage={stage} t={t} />
              {stage !== "WAITING_PAYMENT" && (
              <p
                className={cn(
                  "mt-1 rounded-full px-3 py-1 text-xs font-semibold",
                  data.paid ? "bg-success/10 text-success" : "bg-secondary text-secondary-foreground",
                )}
              >
                {data.paid ? t("order.paid") : t("order.cashDue")}
              </p>
              )}
            </section>

            {stage === "WAITING_PAYMENT" && !data.paid && <PayFirstCard data={data} token={token} />}

            {STEPS.includes(stage) && (
              <ol className="grid grid-cols-3 gap-2 text-center text-xs" aria-label={t("counter.myOrder")}>
                {STEPS.map((s, i) => {
                  const reached = STEPS.indexOf(stage) >= i;
                  return (
                    <li
                      key={s}
                      className={cn(
                        "rounded-xl px-2 py-2 font-semibold",
                        reached ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground ring-1 ring-border/60",
                      )}
                    >
                      {t(s === "RECEIVED" ? "order.received" : s === "PREPARING" ? "order.preparing" : "order.ready")}
                    </li>
                  );
                })}
              </ol>
            )}

            {!data.paid && data.order.balanceDue > 0 && !FINAL.includes(stage) && (data.upi || data.qr) && (
              <p className="text-center text-xs text-muted-foreground">{t("counter.upiNote")}</p>
            )}

            <GuestBill
              data={data}
              localeTag={localeTag}
              payLabel={(amount) => t("counter.payUpi", { amount })}
            />

            {!FINAL.includes(stage) && stage !== "COLLECTED" && (
              <p className="text-center text-xs text-muted-foreground">{t("counter.keepOpen")}</p>
            )}

            {orderMoreHref && (
              <div className="flex flex-col gap-2">
                <a
                  href={canAppend ? `${orderMoreHref}?add=${encodeURIComponent(token)}` : orderMoreHref}
                  className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-card text-sm font-bold text-primary shadow-sm ring-1 ring-border/60"
                >
                  <ShoppingBag className="h-4 w-4" aria-hidden />
                  {t("order.orderMore")}
                </a>
                {canAppend && (
                  <a href={orderMoreHref} className="py-1 text-center text-xs font-semibold text-muted-foreground underline underline-offset-2">
                    {t("counter.newOrderInstead")}
                  </a>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function StageLine({ stage, t }: { stage: Stage; t: ReturnType<typeof useI18n>["t"] }) {
  const map: Record<Stage, { icon: React.ReactNode; text: string }> = {
    AWAITING_ACCEPTANCE: { icon: <Clock className="h-5 w-5" />, text: t("order.awaitingConfirmation") },
    REJECTED: { icon: <XCircle className="h-5 w-5 text-destructive" />, text: t("counter.rejected") },
    CANCELLED: { icon: <XCircle className="h-5 w-5 text-destructive" />, text: t("order.cancelled") },
    WAITING_PAYMENT: { icon: <Clock className="h-5 w-5" />, text: t("order.kitchen.WAITING_PAYMENT") },
    RECEIVED: { icon: <ChefHat className="h-5 w-5" />, text: t("order.kitchen.NEW") },
    PREPARING: { icon: <ChefHat className="h-5 w-5" />, text: t("order.kitchen.PREPARING") },
    READY: { icon: <CheckCircle2 className="h-5 w-5 text-success" />, text: t("order.collect") },
    COLLECTED: { icon: <CheckCircle2 className="h-5 w-5 text-success" />, text: t("order.kitchen.SERVED") },
  };
  const { icon, text } = map[stage];
  return (
    <p className="flex items-center gap-2 text-base font-semibold text-foreground">
      <span aria-hidden>{icon}</span>
      {text}
    </p>
  );
}

/** "20261218-0042" → "42": the number staff call out at the counter. */
function shortNumber(orderNumber: string): string {
  const tail = orderNumber.split("-").pop() ?? orderNumber;
  return tail.replace(/^0+(?=\d)/, "");
}

/** The counter page this phone ordered from, so "Order more" goes back to the same menu. */
function lastCounterHref(): string | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith("counter-orders:")) return `/c/${encodeURIComponent(key.slice("counter-orders:".length))}`;
    }
  } catch {
    /* storage blocked */
  }
  return null;
}

const noSubscribe = () => () => {};
// iPadOS reports itself as a Mac with touch.
const isIos = () => {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
};

/**
 * Pay-first counter QR: pay the restaurant's UPI id, then "I've paid" (with
 * an optional reference) tells the cashier to check and take the payment,
 * which sends the order to the kitchen.
 */
function PayFirstCard({ data, token }: { data: OrderStatusResponse; token: string }) {
  const { t, locale } = useI18n();
  const queryClient = useQueryClient();
  const [ref, setRef] = useState("");
  const ios = useSyncExternalStore(noSubscribe, isIos, () => false);
  const [copied, setCopied] = useState(false);
  const amount = data.order.balanceDue;
  const upiUri =
    data.qr?.uri ??
    (data.upi
      ? buildUpiUri({
          currency: data.currency,
          vpa: data.upi.vpa,
          name: data.upi.payeeName,
          amount,
          note: `Order ${data.order.orderNumber}`,
        })
      : null);
  const claim = useMutation({
    mutationFn: () =>
      api.post<OrderStatusResponse>(`/public/order-status/${encodeURIComponent(token)}/paid`, ref.trim() ? { ref: ref.trim() } : {}),
    onSuccess: (d) => queryClient.setQueryData(["public-order-status", token], d),
  });
  const money = new Intl.NumberFormat(LOCALE_TAGS[locale], { style: "currency", currency: data.currency }).format(amount);

  if (data.paymentClaimed) {
    return (
      <section role="status" className="flex items-start gap-3 rounded-2xl bg-accent p-4 text-sm font-medium text-accent-foreground">
        <Clock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
        {t("counter.checkingPayment")}
      </section>
    );
  }
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-primary/30">
      <p className="text-sm font-semibold">{t("counter.payToConfirm")}</p>
      {upiUri && !ios && (
        <a href={upiUri} className="flex h-12 items-center justify-center rounded-xl bg-primary text-base font-bold text-primary-foreground shadow-sm">
          {t("counter.payUpi", { amount: money })}
        </a>
      )}
      {upiUri && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold text-muted-foreground">{ios ? t("counter.payUpi", { amount: money }) : t("counter.payWith")}</p>
          <div className="grid grid-cols-3 gap-2">
            {upiAppLinks(upiUri).map((a) => (
              <a
                key={a.id}
                href={a.href}
                className={cn(
                  "flex h-11 items-center justify-center rounded-xl text-sm font-bold",
                  ios ? "bg-primary text-primary-foreground shadow-sm" : "bg-card text-primary ring-1 ring-primary/30",
                )}
              >
                {a.label}
              </a>
            ))}
          </div>
          {ios && (
            <a href={upiUri} className="text-center text-xs font-semibold text-muted-foreground underline underline-offset-2">
              {t("counter.otherUpiApp")}
            </a>
          )}
        </div>
      )}
      {data.upi?.vpa && (
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(data.upi!.vpa).then(() => setCopied(true));
          }}
          className="flex items-center justify-between rounded-xl bg-muted px-3 py-2 text-left text-xs"
        >
          <span className="truncate">
            {t("counter.upiId")}: <span className="font-semibold text-foreground">{data.upi.vpa}</span>
          </span>
          <span className="ml-2 shrink-0 font-bold text-primary">{copied ? t("counter.copied") : t("counter.copy")}</span>
        </button>
      )}
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {t("counter.refOptional")}
        <input
          value={ref}
          onChange={(e) => setRef(e.target.value.slice(0, 40))}
          inputMode="text"
          autoComplete="off"
          className="h-10 rounded-xl border border-border bg-background px-3 text-sm text-foreground focus-visible:border-primary focus-visible:outline-none"
        />
      </label>
      <button
        type="button"
        disabled={claim.isPending}
        onClick={() => claim.mutate()}
        className="flex h-11 items-center justify-center rounded-xl bg-card text-sm font-bold text-primary ring-1 ring-primary/40 disabled:opacity-60"
      >
        {t("counter.iPaid")}
      </button>
      {claim.isError && (
        <p role="alert" className="text-xs text-destructive">
          {claim.error instanceof ApiError ? claim.error.message : t("order.askStaffForHelp")}
        </p>
      )}
    </section>
  );
}
