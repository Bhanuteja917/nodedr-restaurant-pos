"use client";

import { useQuery } from "@tanstack/react-query";
import { Bike, CheckCircle2, MapPin, Phone, XCircle } from "lucide-react";
import { use } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";

interface Track {
  orderNumber: string;
  restaurant: string;
  restaurantPhone: string | null;
  promisedAt: string | null;
  destination: { lat: number; lng: number } | null;
  status: "UNASSIGNED" | "ASSIGNED" | "PICKED_UP" | "DELIVERED" | "FAILED" | "CANCELLED";
  rider: { firstName: string; lat: number; lng: number; updatedSecondsAgo: number } | null;
  distanceKm: number | null;
  etaMinutes: number | null;
  note: string | null;
}

const STEPS = [
  { key: "UNASSIGNED", label: "track.step.preparing" },
  { key: "ASSIGNED", label: "track.step.assigned" },
  { key: "PICKED_UP", label: "track.step.onTheWay" },
  { key: "DELIVERED", label: "track.step.delivered" },
] as const;

// The server explains a missing live position in English; show its known sentences in the guest's language.
const NOTES: Record<string, string> = {
  "Your order is being prepared.": "track.note.preparing",
  "A rider has your order and will set off soon.": "track.note.assigned",
  "Your rider is on the way. Their live position is not available right now.": "track.note.noPosition",
};

// Public page behind the link the restaurant sends. It refreshes by itself while the delivery is live, and shows the
// rider's distance and a rough arrival only while the rider is sharing a fresh position.
export default function TrackPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const { t } = useI18n();
  const { data, error, isLoading } = useQuery({
    queryKey: ["track", token],
    queryFn: () => api.get<Track>(`/public/track/${encodeURIComponent(token)}`),
    retry: false,
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      return s === "DELIVERED" || s === "FAILED" || s === "CANCELLED" ? false : 10_000;
    },
  });

  if (isLoading)
    return <main className="mx-auto max-w-md p-6"><Skeleton className="h-64 rounded-2xl" /></main>;
  if (error || !data)
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-2 p-6 text-center">
        <p className="text-lg font-semibold text-foreground">{t("track.expired")}</p>
        <p className="text-sm text-muted-foreground">
          {error instanceof ApiError && error.status === 404 ? t("track.notFound") : t("track.askNewLink")}
        </p>
      </main>
    );

  const idx = STEPS.findIndex((s) => s.key === data.status);
  const closed = data.status === "FAILED" || data.status === "CANCELLED";
  const map = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 p-5">
      <header>
        <p className="text-sm text-muted-foreground">{data.restaurant}</p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("track.order", { number: data.orderNumber })}</h1>
      </header>

      {closed ? (
        <div className="flex items-center gap-3 rounded-2xl bg-secondary/50 p-4" role="status">
          <XCircle className="h-6 w-6 text-destructive" aria-hidden />
          <p className="text-sm font-medium text-foreground">
            {data.status === "CANCELLED" ? t("track.cancelled") : t("track.failed")}
          </p>
        </div>
      ) : (
        <ol className="flex flex-col gap-3" aria-label={t("track.progress")}>
          {STEPS.map((s, i) => (
            <li key={s.key} className="flex items-center gap-3" aria-current={i === idx ? "step" : undefined}>
              {i < idx || data.status === "DELIVERED" ? (
                <CheckCircle2 className="h-5 w-5 text-success" aria-hidden />
              ) : (
                <span className={cn("h-5 w-5 rounded-full border-2", i === idx ? "border-primary bg-primary/20" : "border-border")} aria-hidden />
              )}
              <span className={cn("text-sm", i === idx ? "font-semibold text-foreground" : "text-muted-foreground")}>{t(s.label)}</span>
            </li>
          ))}
        </ol>
      )}

      {data.rider ? (
        <section className="flex flex-col gap-2 rounded-2xl bg-card p-4 ring-1 ring-foreground/10" aria-live="polite">
          <p className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Bike className="h-4 w-4" aria-hidden /> {t("track.riderOnWay", { name: data.rider.firstName })}
          </p>
          {data.distanceKm != null && data.etaMinutes != null && (
            <p className="text-3xl font-semibold tabular-nums text-foreground">
              {t("track.eta", { minutes: data.etaMinutes })} <span className="text-base font-normal text-muted-foreground">· {t("track.distance", { km: data.distanceKm })}</span>
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            {data.rider.updatedSecondsAgo < 60 ? t("track.updatedJustNow") : t("track.updatedMinutesAgo", { minutes: Math.round(data.rider.updatedSecondsAgo / 60) })}
          </p>
          <a className="inline-flex w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline" href={map(data.rider.lat, data.rider.lng)} target="_blank" rel="noopener noreferrer">
            <MapPin className="h-4 w-4" aria-hidden /> {t("track.seeWhere")}
          </a>
        </section>
      ) : (
        data.note && <p className="rounded-2xl bg-secondary/40 p-4 text-sm text-foreground" role="status">{NOTES[data.note] ? t(NOTES[data.note]) : data.note}</p>
      )}

      {data.status === "DELIVERED" && <p className="text-sm text-muted-foreground">{t("track.deliveredEnjoy")}</p>}

      {data.restaurantPhone && (
        <a className="mt-auto inline-flex items-center gap-2 text-sm text-muted-foreground" href={`tel:${data.restaurantPhone}`}>
          <Phone className="h-4 w-4" aria-hidden /> {t("track.call", { name: data.restaurant })}
        </a>
      )}
    </main>
  );
}
