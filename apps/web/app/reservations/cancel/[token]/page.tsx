"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { use } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n/context";
import { LOCALE_TAGS } from "@/lib/i18n/locales";

const STATUS_KEYS: Record<string, string> = {
  RESERVED: "reservation.status.RESERVED",
  CONFIRMED: "reservation.status.CONFIRMED",
  ARRIVED: "reservation.status.ARRIVED",
  COMPLETED: "reservation.status.COMPLETED",
  CANCELLED: "reservation.status.CANCELLED",
  NO_SHOW: "reservation.status.NO_SHOW",
};

interface PublicReservation {
  branchName: string;
  customerName: string;
  guestCount: number;
  reservedAt: string;
  status: string;
  canCancel: boolean;
}

// Public guest page behind the private link in the reservation
// confirmation/reminder email. The token in the URL is the only
// credential: this page can show this one booking and cancel it, nothing
// else. Cancelling needs an explicit confirm click, so opening the link
// (or a mail scanner fetching it) can never cancel by accident.
export default function CancelReservationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const { t, locale } = useI18n();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const { data, error, isLoading } = useQuery({
    queryKey: ["public-reservation", token],
    queryFn: () =>
      api.get<PublicReservation>(`/public/reservations/${encodeURIComponent(token)}`),
    retry: false,
  });
  const cancel = useMutation({
    mutationFn: () =>
      api.post<{ ok: true }>(`/public/reservations/${encodeURIComponent(token)}/cancel`),
    onSuccess: () => {
      setCancelled(true);
      void queryClient.invalidateQueries({ queryKey: ["public-reservation", token] });
    },
  });

  if (isLoading)
    return (
      <main className="mx-auto max-w-md p-6">
        <Skeleton className="h-64 rounded-2xl" />
      </main>
    );
  if (error || !data)
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-2 p-6 text-center">
        <p className="text-lg font-semibold text-foreground">{t("reservation.notFound")}</p>
        <p className="text-sm text-muted-foreground">
          {error instanceof ApiError && error.status === 404
            ? t("reservation.notFoundHint")
            : t("reservation.tryAgain")}
        </p>
      </main>
    );

  const when = new Date(data.reservedAt).toLocaleString(LOCALE_TAGS[locale], {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const done = cancelled || data.status === "CANCELLED";

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 p-5">
      <header>
        <p className="text-sm text-muted-foreground">{data.branchName}</p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("reservation.yours")}</h1>
      </header>

      <section className="flex flex-col gap-2 rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
        <p className="text-sm text-foreground">
          <span className="text-muted-foreground">{t("reservation.name")} </span>
          {data.customerName}
        </p>
        <p className="text-sm text-foreground">
          <span className="text-muted-foreground">{t("reservation.party")} </span>
          {t("reservation.guests", { count: data.guestCount })}
        </p>
        <p className="text-sm text-foreground">
          <span className="text-muted-foreground">{t("reservation.when")} </span>
          {when}
        </p>
        <p className="text-sm text-foreground">
          <span className="text-muted-foreground">{t("reservation.statusLabel")} </span>
          {STATUS_KEYS[data.status] ? t(STATUS_KEYS[data.status]) : data.status}
        </p>
      </section>

      {done ? (
        <p className="rounded-2xl bg-secondary/50 p-4 text-sm font-medium text-foreground" role="status">
          {t("reservation.cancelledDone")}
        </p>
      ) : data.canCancel ? (
        confirming ? (
          <section className="flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
            <p className="text-sm text-foreground">{t("reservation.confirmCancel")}</p>
            {cancel.isError && (
              <p className="text-sm text-destructive" role="alert">
                {cancel.error instanceof ApiError
                  ? cancel.error.message
                  : t("reservation.cancelFailed")}
              </p>
            )}
            <div className="flex gap-2">
              <Button variant="destructive" disabled={cancel.isPending} onClick={() => cancel.mutate()}>
                {cancel.isPending ? t("reservation.cancelling") : t("reservation.yesCancel")}
              </Button>
              <Button variant="outline" disabled={cancel.isPending} onClick={() => setConfirming(false)}>
                {t("reservation.keep")}
              </Button>
            </div>
          </section>
        ) : (
          <Button variant="outline" onClick={() => setConfirming(true)}>
            {t("reservation.cancel")}
          </Button>
        )
      ) : (
        <p className="text-sm text-muted-foreground" role="status">
          {t("reservation.locked")}
        </p>
      )}
    </main>
  );
}
