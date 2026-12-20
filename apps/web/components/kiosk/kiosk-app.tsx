"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { QrCode } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useMenuPauseLabels } from "@/hooks/use-menu-pauses";
import { useI18n } from "@/lib/i18n/context";
import { LOCALE_TAGS } from "@/lib/i18n/locales";
import { localizeMenu } from "@/lib/menu-i18n";
import { formatCurrency } from "@/lib/format";
import { KioskApiError, kioskApi, type KioskMenu } from "@/lib/kiosk-api";
import { api } from "@/lib/api";
import { withReportedMenuPauses } from "@/lib/menu-pauses";
import { toOrderItems, withCurrentBasketAllergens } from "@/lib/kiosk-basket";
import { initialKioskState, isBasketLocked, kioskReducer } from "@/lib/kiosk-flow";
import { uuid } from "@/lib/uuid";
import { applyThemeToElement } from "@/lib/theme-apply";
import { KButton } from "./kiosk-ui";
import { Banner } from "./kiosk-ui";
import { MenuScreen } from "./menu-screen";
import { DoneScreen, ReviewScreen } from "./review-screen";
import { useIdle, useKioskServiceWorker, useOnline, useScreenAwake } from "./use-kiosk-device";
import { ServiceScreen, WelcomeScreen, type MenuLoad } from "./welcome-screen";
import { PhoneCartScreen, PhoneMenuScreen } from "./phone-ordering";
import { LOCALES_SHOWN, KioskHeader } from "./kiosk-header";

const IDLE_MS = 60_000;
const IDLE_WARN_SECONDS = 15;
const DONE_VISIBLE_SECONDS = 25;
const MENU_RETRY_MS = 10_000;

/**
 * `kiosk`: a shared touchscreen (idle reset, full screen, Spanish start).
 * `phone`: a guest on their own phone from the counter QR. Same menu and
 * order path, but no idle reset, and once the order is placed the phone goes
 * to its own status page (token number, kitchen progress, pay by UPI).
 */
export type KioskVariant = "kiosk" | "phone";

export function KioskApp({ token, variant = "kiosk" }: { token: string; variant?: KioskVariant }) {
  const phone = variant === "phone";
  const router = useRouter();
  const { t, locale, setLocale } = useI18n();
  const [state, dispatch] = useReducer(kioskReducer, initialKioskState);
  const queryClient = useQueryClient();
  const online = useOnline();
  const keepAwake = useScreenAwake();
  useKioskServiceWorker(!phone);

  // Table QR cards open /c/<token>?table=<tableToken>. Kept for the visit so
  // "Order more" from the status page still lands on the same table.
  const [table] = useState(() => (phone ? tableFromVisit(token) : null));
  const menuKey = useMemo(() => ["kiosk-menu", token, table] as const, [token, table]);
  const menuQuery = useQuery({
    queryKey: menuKey,
    queryFn: () => kioskApi.menu(token, table),
    retry: false,
    staleTime: 30_000,
    refetchInterval: (q) => {
      if (q.state.status === "error") {
        return (q.state.error as KioskApiError)?.kind === "notFound" ? false : MENU_RETRY_MS;
      }
      return state.step === "menu" || state.step === "review" ? 15_000 : false;
    },
  });

  // Dish, category and option names in the guest's language where the restaurant added one.
  const menu = useMemo(() => (menuQuery.data ? localizeMenu(menuQuery.data, locale) : undefined), [menuQuery.data, locale]);
  // Counter QR on a phone: the branch's Appearance theme, when it themes the
  // customer menu. The kiosk touchscreen keeps the light palette.
  const themeKey = phone && menu?.theme ? JSON.stringify(menu.theme) : "";
  useEffect(() => {
    if (!themeKey) return;
    return applyThemeToElement(document.querySelector<HTMLElement>(".counter-root"), JSON.parse(themeKey));
  }, [themeKey]);
  const menuItems = useMemo(() => menu?.categories.flatMap((category) => category.items), [menu]);
  const displayedBasket = useMemo(() => withCurrentBasketAllergens(state.basket, menuItems ?? []), [state.basket, menuItems]);
  const pauseLabels = useMenuPauseLabels(menuItems, menu?.timezone);
  // A lost response can belong to an already accepted order. Keep the exact retry available.
  const blockedByPause = !isBasketLocked(state) && state.basket.some((line) => pauseLabels.has(line.menuItemId));
  const load: MenuLoad = menu
    ? menu.categories.length > 0
      ? { status: "ready", menu }
      : { status: "empty", menu }
    : menuQuery.isError
      ? (menuQuery.error as KioskApiError).kind === "notFound"
        ? { status: "notFound" }
        : { status: "unreachable" }
      : { status: "loading" };

  const localeTag = LOCALE_TAGS[locale];
  const fmt = useCallback(
    (n: number | string) => formatCurrency(n, menu?.currency, localeTag),
    [menu?.currency, localeTag],
  );

  // "Order more" from the status page (/c/<token>?add=<statusToken>): this
  // round joins that order while it is open and unpaid, unless the guest
  // chooses a new order. The server re-checks and falls back to a new order.
  const [appendTo, setAppendTo] = useState<{ token: string; number: string } | null>(null);
  useEffect(() => {
    if (!phone) return;
    const add = new URLSearchParams(window.location.search).get("add");
    if (!add) return;
    let live = true;
    api
      .get<{ stage: string; paid: boolean; order: { orderNumber: string } }>(
        `/public/order-status/${encodeURIComponent(add)}`,
      )
      .then((d) => {
        if (live && !d.paid && d.stage !== "REJECTED" && d.stage !== "CANCELLED") {
          setAppendTo({ token: add, number: (d.order.orderNumber.split("-").pop() ?? "").replace(/^0+(?=\d)/, "") });
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [phone]);
  const startNewOrder = () => {
    setAppendTo(null);
    window.history.replaceState(null, "", window.location.pathname);
  };

  // ---- submit ------------------------------------------------------------
  const inFlight = useRef(false);
  const submit = async () => {
    if (!menu || !state.serviceType || blockedByPause || inFlight.current || state.submit.status === "pending") return;
    inFlight.current = true;
    const fresh = uuid();
    const requestId = state.requestId ?? fresh; // retry => identical key
    dispatch({ type: "SUBMIT_START", newRequestId: fresh });
    try {
      const result = await kioskApi.order(token, {
        requestId,
        serviceType: state.serviceType,
        ...(phone ? { source: "phone" as const } : {}),
        ...(phone && appendTo ? { appendTo: appendTo.token } : {}),
        // The server seats dine-in orders at the card's table, and in table-QR
        // mode it needs the card for takeaway too.
        ...(table && menu.table ? { tableToken: table } : {}),
        items: toOrderItems(state.basket),
      });
      if (phone && result.statusToken) {
        rememberPhoneOrder(token, result.statusToken);
        router.replace(`/o/${encodeURIComponent(result.statusToken)}`);
        return;
      }
      dispatch({ type: "SUBMIT_OK", confirmation: result });
    } catch (err) {
      const e = err instanceof KioskApiError ? err : new KioskApiError("network", "No connection");
      if (e.kind === "unavailable") {
        queryClient.setQueryData<KioskMenu>(menuKey, (current) => withReportedMenuPauses(current, e.pausedItems));
        dispatch({ type: "ITEMS_UNAVAILABLE", ids: e.unavailableItemIds, pausedIds: e.pausedItems.map((item) => item.id) });
        void menuQuery.refetch();
      } else if (e.kind === "network") dispatch({ type: "SUBMIT_FAIL", kind: "network" });
      else if (e.kind === "server") dispatch({ type: "SUBMIT_FAIL", kind: "server" });
      else if (e.kind === "rate") dispatch({ type: "SUBMIT_FAIL", kind: "rate" });
      else dispatch({ type: "SUBMIT_FAIL", kind: "validation", message: e.message });
    } finally {
      inFlight.current = false;
    }
  };

  // ---- reset / idle ------------------------------------------------------
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [idleWarn, setIdleWarn] = useState<number | null>(null);
  const reset = useCallback(() => {
    dispatch({ type: "RESET" });
    setIdleWarn(null);
    setConfirmCancel(false);
    if (!phone) setLocale("es");
    void menuQuery.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setLocale]);

  const interacting =
    state.step === "service" || state.step === "menu" || state.step === "review";
  // An ambiguous submit outcome is deliberately locked until the guest chooses
  // Retry (same requestId) or Start over. Auto-resetting here would discard the
  // idempotency key and let a retry create a second paid order.
  useIdle(!phone && interacting && !isBasketLocked(state) && idleWarn === null, IDLE_MS, () =>
    setIdleWarn(IDLE_WARN_SECONDS),
  );
  useEffect(() => {
    if (idleWarn === null) return;
    if (idleWarn <= 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      reset();
      return;
    }
    const id = setTimeout(() => setIdleWarn((s) => (s === null ? null : s - 1)), 1000);
    return () => clearTimeout(id);
  }, [idleWarn, reset]);

  // Confirmation stays on screen for a fixed time before the clean start screen.
  const [doneLeft, setDoneLeft] = useState(DONE_VISIBLE_SECONDS);
  useEffect(() => {
    if (state.step !== "done") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDoneLeft(DONE_VISIBLE_SECONDS);
    const id = setInterval(() => setDoneLeft((s) => s - 1), 1000);
    return () => clearInterval(id);
  }, [state.step]);
  useEffect(() => {
    if (state.step === "done" && doneLeft <= 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      reset();
    }
  }, [state.step, doneLeft, reset]);

  const askCancel = () => (state.basket.length > 0 ? setConfirmCancel(true) : reset());

  // A phone has no "tap to start" moment: go straight to the menu once it loads.
  // Eat-here / take-away is a toggle on the phone menu, so skip the choice
  // screen and start on eat-here.
  useEffect(() => {
    if (phone && menu && menu.categories.length > 0 && state.step === "welcome") {
      dispatch({ type: "START", services: menu.services });
    }
    if (phone && menu && state.step === "service") {
      dispatch({ type: "CHOOSE_SERVICE", serviceType: menu.services.dineIn ? "DINE_IN" : "TAKEAWAY" });
    }
  }, [phone, menu, state.step]);
  const recentOrders = useRecentPhoneOrders(phone ? token : null);

  const header = (
    <KioskHeader
      name={menu?.restaurantName ?? ""}
      locale={locale}
      onLocale={setLocale}
      locales={LOCALES_SHOWN}
      onCancel={askCancel}
      cancelLabel={t("kiosk.cancel")}
      languageLabel={t("kiosk.language")}
      serviceLabel={
        state.serviceType
          ? state.serviceType === "DINE_IN"
            ? t("kiosk.service.dineIn")
            : t("kiosk.service.takeaway")
          : null
      }
      onChangeService={
        state.step === "menu" && menu?.services.dineIn && menu.services.takeaway && state.basket.length === 0
          ? () => dispatch({ type: "GOTO", step: "service" })
          : undefined
      }
      changeLabel={t("kiosk.review.change")}
    />
  );

  const serviceLabel =
    state.serviceType === "DINE_IN" ? t("kiosk.service.dineIn") : t("kiosk.service.takeaway");

  let screen: React.ReactNode;
  if (phone && menu?.tableRequired) {
    // Table QRs only (Settings > Customer kiosk): this phone opened the
    // shop-wide QR, or a card that is no longer valid.
    screen = (
      <ScanTableScreen
        menu={menu}
        myOrderHref={recentOrders.length > 0 ? `/o/${encodeURIComponent(recentOrders[0])}` : null}
      />
    );
  } else if (phone && (state.step === "welcome" || !menu) && load.status !== "loading" && load.status !== "ready") {
    screen = (
      <WelcomeScreen load={load} onRetry={() => void menuQuery.refetch()} onStart={() => {}} />
    );
  } else if (phone && (state.step === "welcome" || !menu)) {
    screen = <div className="flex h-full items-center justify-center" aria-busy="true"><span className="h-10 w-10 animate-spin rounded-full border-4 border-muted border-t-primary" /></div>;
  } else if (state.step === "welcome" || !menu) {
    screen = (
      <WelcomeScreen
        load={load}
        onRetry={() => void menuQuery.refetch()}
        onStart={() => {
          // A real tap: the only moment the browser lets us keep the screen on / go full-screen.
          keepAwake();
          void menuQuery.refetch();
          if (!document.fullscreenElement) {
            void document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});
          }
          dispatch({ type: "START", services: menu?.services ?? { dineIn: true, takeaway: true } });
        }}
      />
    );
  } else if (state.step === "service") {
    screen = (
      <div className="flex h-full flex-col">
        {header}
        <div className="min-h-0 flex-1">
          <ServiceScreen
            services={menu.services}
            onChoose={(serviceType) => dispatch({ type: "CHOOSE_SERVICE", serviceType })}
          />
        </div>
      </div>
    );
  } else if (phone && state.step === "menu") {
    screen = (
      <PhoneMenuScreen
        menu={menu}
        pauseLabels={pauseLabels}
        basket={displayedBasket}
        unavailableNames={state.unavailableNames}
        fmt={fmt}
        serviceType={state.serviceType}
        locale={locale}
        locales={LOCALES_SHOWN}
        onLocale={setLocale}
        myOrderHref={recentOrders.length > 0 ? `/o/${encodeURIComponent(recentOrders[0])}` : null}
        appendingTo={appendTo?.number ?? null}
        onNewOrder={startNewOrder}
        onService={(serviceType) => dispatch({ type: "SET_SERVICE", serviceType })}
        onAdd={(line) => dispatch({ type: "ADD", line })}
        onChange={(key, delta) => dispatch({ type: "CHANGE_QTY", key, delta })}
        onCart={() => dispatch({ type: "GOTO", step: "review" })}
      />
    );
  } else if (phone && state.step === "review") {
    screen = (
      <PhoneCartScreen
        menu={menu}
        pauseLabels={pauseLabels}
        blockedByPause={blockedByPause}
        basket={displayedBasket}
        submit={state.submit}
        locked={isBasketLocked(state)}
        online={online}
        fmt={fmt}
        serviceType={state.serviceType}
        appendingTo={appendTo?.number ?? null}
        onNewOrder={startNewOrder}
        onService={(serviceType) => dispatch({ type: "SET_SERVICE", serviceType })}
        onChange={(key, delta) => dispatch({ type: "CHANGE_QTY", key, delta })}
        onBack={() => dispatch({ type: "GOTO", step: "menu" })}
        onConfirm={() => void submit()}
        onStartOver={reset}
      />
    );
  } else if (state.step === "menu") {
    screen = (
      <MenuScreen
        menu={menu}
        pauseLabels={pauseLabels}
        basket={displayedBasket}
        unavailableNames={state.unavailableNames}
        fmt={fmt}
        header={header}
        onAdd={(line) => dispatch({ type: "ADD", line })}
        onChange={(key, delta) => dispatch({ type: "CHANGE_QTY", key, delta })}
        onReview={() => dispatch({ type: "GOTO", step: "review" })}
      />
    );
  } else if (state.step === "review") {
    screen = (
      <ReviewScreen
        menu={menu}
        pauseLabels={pauseLabels}
        blockedByPause={blockedByPause}
        basket={displayedBasket}
        submit={state.submit}
        locked={isBasketLocked(state)}
        online={online}
        fmt={fmt}
        header={header}
        serviceLabel={serviceLabel}
        onChange={(key, delta) => dispatch({ type: "CHANGE_QTY", key, delta })}
        onBack={() => dispatch({ type: "GOTO", step: "menu" })}
        onConfirm={() => void submit()}
        onStartOver={reset}
      />
    );
  } else if (state.confirmation) {
    screen = (
      <DoneScreen
        menu={menu}
        confirmation={state.confirmation}
        secondsLeft={Math.max(doneLeft, 0)}
        localeTag={localeTag}
        online={online}
        onNewOrder={reset}
      />
    );
  }

  return (
    <div
      lang={localeTag}
      className={phone ? "relative h-full" : "relative h-full select-none"}
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
        paddingLeft: "env(safe-area-inset-left)",
        paddingRight: "env(safe-area-inset-right)",
      }}
    >
      {!online && state.step !== "review" && (
        <div className="absolute inset-x-0 top-0 z-20 p-3">
          <Banner tone="error" title={t("kiosk.offline.title")}>
            {t("kiosk.offline.body")}
          </Banner>
        </div>
      )}
      {screen}

      {confirmCancel && (
        <Overlay>
          <p className="text-[1.75rem] font-bold">{t("kiosk.cancel.confirm")}</p>
          <div className="flex gap-3">
            <KButton variant="secondary" large className="flex-1" onClick={() => setConfirmCancel(false)}>
              {t("kiosk.review.back")}
            </KButton>
            <KButton variant="danger" large className="flex-1" onClick={reset}>
              {t("kiosk.cancel")}
            </KButton>
          </div>
        </Overlay>
      )}
      {idleWarn !== null && (
        <Overlay>
          <p className="text-[2rem] font-bold">{t("kiosk.idle.title")}</p>
          <p className="text-[1.35rem] text-muted-foreground tabular-nums" aria-live="polite">
            {t("kiosk.idle.body", { seconds: Math.max(idleWarn, 0) })}
          </p>
          <KButton large onClick={() => setIdleWarn(null)}>
            {t("kiosk.idle.continue")}
          </KButton>
        </Overlay>
      )}
    </div>
  );
}

function ScanTableScreen({ menu, myOrderHref }: { menu: KioskMenu; myOrderHref: string | null }) {
  const { t } = useI18n();
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 px-6 text-center">
      {menu.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={menu.logoUrl} alt="" className="h-20 w-20 rounded-2xl object-contain" />
      ) : null}
      <p className="text-lg font-bold">{menu.restaurantName}</p>
      <QrCode className="h-16 w-16 text-primary" aria-hidden />
      <div className="flex max-w-sm flex-col gap-2">
        <h1 className="text-2xl font-extrabold leading-tight">{t("counter.scanTable.title")}</h1>
        <p className="text-base text-muted-foreground">{t("counter.scanTable.body")}</p>
      </div>
      {myOrderHref ? (
        <a href={myOrderHref} className="rounded-full border border-border px-5 py-2.5 text-sm font-semibold">
          {t("counter.scanTable.myOrder")}
        </a>
      ) : null}
    </div>
  );
}

function Overlay({ children, onEscape }: { children: React.ReactNode; onEscape?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const dialog = ref.current;
    dialog?.querySelector<HTMLElement>("button, [tabindex]:not([tabindex='-1'])")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && onEscape) {
        e.preventDefault();
        onEscape();
      }
      if (e.key !== "Tab" || !dialog) return;
      const focusable = [...dialog.querySelectorAll<HTMLElement>("button:not([disabled]), [tabindex]:not([tabindex='-1'])")];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [onEscape]);
  return (
    <div ref={ref} role="alertdialog" aria-modal="true" className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-6">
      <div className="flex w-full max-w-[40rem] flex-col gap-5 rounded-3xl bg-card p-8 text-center shadow-2xl">
        {children}
      </div>
    </div>
  );
}

// The phone keeps its counter-QR orders for the day so a guest who closes the
// tab can get back to their token number and bill. Tokens only, newest first.
const PHONE_ORDERS_KEY = (token: string) => `counter-orders:${token}`;
const PHONE_ORDERS_MAX_AGE_MS = 12 * 60 * 60 * 1000;

function tableFromVisit(token: string): string | null {
  if (typeof window === "undefined") return null;
  const key = `kiosk-table:${token}`;
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("table");
    if (fromUrl && /^[a-f0-9]{32}$/.test(fromUrl)) {
      sessionStorage.setItem(key, fromUrl);
      return fromUrl;
    }
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function rememberPhoneOrder(token: string, statusToken: string) {
  try {
    const now = Date.now();
    const kept = readPhoneOrders(token).filter((o) => o.statusToken !== statusToken);
    localStorage.setItem(PHONE_ORDERS_KEY(token), JSON.stringify([{ statusToken, at: now }, ...kept].slice(0, 5)));
  } catch {
    /* storage blocked: the status page URL still works */
  }
}

function readPhoneOrders(token: string): { statusToken: string; at: number }[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PHONE_ORDERS_KEY(token)) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (o): o is { statusToken: string; at: number } =>
        !!o && typeof o.statusToken === "string" && typeof o.at === "number" && Date.now() - o.at < PHONE_ORDERS_MAX_AGE_MS,
    );
  } catch {
    return [];
  }
}

function useRecentPhoneOrders(token: string | null): string[] {
  const [orders, setOrders] = useState<string[]>([]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after mount
    if (token) setOrders(readPhoneOrders(token).map((o) => o.statusToken));
  }, [token]);
  return orders;
}
