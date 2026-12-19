"use client";

import { combineAllergenSummaries } from "@nodedr-restaurant/types";
import { ArrowLeft, BookOpen, ChevronRight, Globe, Minus, Plus, ReceiptText, RefreshCw, Search, ShoppingBag, Wallet, X } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { AllergenSummary } from "@/components/allergens/allergen-summary";
import { PauseBadge } from "@/components/menu/pause-badge";
import { UploadImage } from "@/components/ui/upload-image";
import { useI18n } from "@/lib/i18n/context";
import { LOCALE_LABELS, type Locale } from "@/lib/i18n/locales";
import type { KioskMenu, KioskMenuItem } from "@/lib/kiosk-api";
import { basketCount, basketTotal, toInclusiveUnitPrice, type BasketLine } from "@/lib/kiosk-basket";
import type { ServiceType, SubmitState } from "@/lib/kiosk-flow";
import { cn } from "@/lib/utils";
import { ModifierSheet, type ModifierChoice } from "./modifier-sheet";
import { SourceCodeNotice } from "@/components/legal/source-code-notice";

// The counter-QR screens a guest sees on their own phone: one scrolling menu
// with sticky category chips, a floating cart bar and a separate cart page.
// Same basket/reducer as the shared kiosk; only the presentation differs.

type Fmt = (n: number) => string;

/** Veg / non-veg mark: a square outline with a dot (green) or triangle (red). */
export function FoodMark({ veg, className }: { veg: boolean; className?: string }) {
  const { t } = useI18n();
  return (
    <span
      role="img"
      aria-label={veg ? t("counter.veg") : t("counter.nonVeg")}
      className={cn(
        "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] bg-white",
        veg ? "border-[#15803D]" : "border-[#B91C1C]",
        className,
      )}
    >
      {veg ? (
        <span className="h-2 w-2 rounded-full bg-[#15803D]" />
      ) : (
        <span className="h-0 w-0 border-x-[4px] border-b-[7px] border-x-transparent border-b-[#B91C1C]" />
      )}
    </span>
  );
}

function ServiceToggle({
  menu,
  value,
  onChange,
  disabled,
}: {
  menu: KioskMenu;
  value: ServiceType | null;
  onChange: (s: ServiceType) => void;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  if (!menu.services.dineIn || !menu.services.takeaway) return null;
  const opts: { v: ServiceType; label: string }[] = [
    { v: "DINE_IN", label: t("kiosk.service.dineIn") },
    { v: "TAKEAWAY", label: t("kiosk.service.takeaway") },
  ];
  return (
    <div role="radiogroup" aria-label={t("kiosk.service.title")} className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1">
      {opts.map((o) => (
        <button
          key={o.v}
          type="button"
          role="radio"
          aria-checked={value === o.v}
          disabled={disabled}
          onClick={() => onChange(o.v)}
          className={cn(
            "h-9 rounded-lg text-sm font-semibold transition-colors",
            value === o.v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** "Adding to your order #12" with the way out to a separate order. */
function AppendBanner({ number, onNewOrder }: { number: string; onNewOrder: () => void }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-3 rounded-xl bg-card px-3 py-2.5 shadow-sm ring-1 ring-primary/30">
      <ReceiptText className="h-5 w-5 shrink-0 text-primary" aria-hidden />
      <p className="min-w-0 flex-1 text-sm font-semibold">{t("counter.addingTo", { number })}</p>
      <button type="button" onClick={onNewOrder} className="shrink-0 rounded-lg px-2 py-1.5 text-xs font-bold text-primary underline-offset-2 hover:underline">
        {t("counter.newOrderInstead")}
      </button>
    </div>
  );
}

function LanguagePicker({ locale, locales, onLocale }: { locale: Locale; locales: Locale[]; onLocale: (l: Locale) => void }) {
  const { t } = useI18n();
  return (
    <label className="relative flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-semibold text-foreground">
      <Globe className="h-4 w-4" aria-hidden />
      <span>{LOCALE_LABELS[locale]}</span>
      <select
        aria-label={t("kiosk.language")}
        value={locale}
        onChange={(e) => onLocale(e.target.value as Locale)}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {locales.map((l) => (
          <option key={l} value={l}>
            {LOCALE_LABELS[l]}
          </option>
        ))}
      </select>
    </label>
  );
}

function Stepper({
  qty,
  name,
  onMinus,
  onPlus,
  plusDisabled,
  disabled,
  size = "md",
}: {
  qty: number;
  name: string;
  onMinus: () => void;
  onPlus: () => void;
  plusDisabled?: boolean;
  disabled?: boolean;
  size?: "md" | "sm";
}) {
  const { t } = useI18n();
  return (
    <div
      className={cn(
        "flex items-center justify-between rounded-lg border border-primary/30 bg-card font-bold text-primary shadow-sm",
        size === "md" ? "h-9 w-24" : "h-8 w-[5.5rem]",
      )}
    >
      <button
        type="button"
        aria-label={qty === 1 ? t("kiosk.basket.remove", { name }) : t("kiosk.basket.less", { name })}
        disabled={disabled}
        onClick={onMinus}
        className="flex h-full w-8 items-center justify-center disabled:opacity-40"
      >
        <Minus className="h-4 w-4" strokeWidth={3} aria-hidden />
      </button>
      <span className="text-sm tabular-nums" aria-live="polite">
        {qty}
      </span>
      <button
        type="button"
        aria-label={t("kiosk.basket.more", { name })}
        disabled={disabled || plusDisabled}
        onClick={onPlus}
        className="flex h-full w-8 items-center justify-center disabled:opacity-40"
      >
        <Plus className="h-4 w-4" strokeWidth={3} aria-hidden />
      </button>
    </div>
  );
}

export function PhoneMenuScreen({
  menu,
  pauseLabels,
  basket,
  unavailableNames,
  fmt,
  serviceType,
  locale,
  locales,
  onLocale,
  myOrderHref,
  appendingTo,
  onNewOrder,
  onService,
  onAdd,
  onChange,
  onCart,
}: {
  menu: KioskMenu;
  pauseLabels: ReadonlyMap<string, string>;
  basket: BasketLine[];
  unavailableNames: string[];
  fmt: Fmt;
  serviceType: ServiceType | null;
  locale: Locale;
  locales: Locale[];
  onLocale: (l: Locale) => void;
  myOrderHref: string | null;
  appendingTo: string | null;
  onNewOrder: () => void;
  onService: (s: ServiceType) => void;
  onAdd: (line: Omit<BasketLine, "key" | "quantity">) => void;
  onChange: (key: string, delta: number) => void;
  onCart: () => void;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query.trim().toLowerCase());
  const [picking, setPicking] = useState<KioskMenuItem | null>(null);
  const [active, setActive] = useState(menu.categories[0]?.id ?? "");
  const [catsOpen, setCatsOpen] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  const sticky = useRef<HTMLDivElement>(null);

  const unit = (item: KioskMenuItem, extra = 0, weightGrams?: number) =>
    toInclusiveUnitPrice(
      (weightGrams
        ? Math.round(((Number(item.weightPricePerKg ?? 0) * weightGrams) / 1000) * 100) / 100
        : Number(item.price)) + extra,
      Number(item.taxRatePercent),
      menu.taxMode,
    );

  const sections = useMemo(() => {
    if (!q) return menu.categories;
    const items = menu.categories.flatMap((c) =>
      c.items.filter((i) => i.name.toLowerCase().includes(q) || (i.description ?? "").toLowerCase().includes(q)),
    );
    return [{ id: "search", name: "", items }];
  }, [menu, q]);

  // Scroll-spy: the chip of the section under the sticky bar is the active one.
  useEffect(() => {
    const root = scroller.current;
    if (!root || q) return;
    const onScroll = () => {
      const top = (sticky.current?.getBoundingClientRect().bottom ?? 0) + 8;
      let current = menu.categories[0]?.id ?? "";
      for (const c of menu.categories) {
        const el = document.getElementById(`cat-${c.id}`);
        if (el && el.getBoundingClientRect().top <= top) current = c.id;
      }
      setActive(current);
    };
    root.addEventListener("scroll", onScroll, { passive: true });
    return () => root.removeEventListener("scroll", onScroll);
  }, [menu, q]);

  // Keep the active chip in view. Scrolls only the chip row: scrollIntoView
  // would also move the menu and cancel a chip tap's own smooth scroll.
  useEffect(() => {
    const row = chips.current;
    const chip = row?.querySelector<HTMLElement>(`[data-cat="${active}"]`);
    if (!row || !chip) return;
    row.scrollTo({ left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior: "smooth" });
  }, [active]);

  const jump = (id: string) => {
    setQuery("");
    setActive(id);
    requestAnimationFrame(() => {
      const el = document.getElementById(`cat-${id}`);
      const root = scroller.current;
      if (!el || !root) return;
      const offset = (sticky.current?.offsetHeight ?? 0) + 4;
      root.scrollTo({ top: el.offsetTop - offset, behavior: "smooth" });
    });
  };

  const linesOf = (itemId: string) => basket.filter((l) => l.menuItemId === itemId);
  const customisable = (item: KioskMenuItem) =>
    !!item.soldByWeight || item.modifierGroups.length > 0 || (item.comboMaxSelect ?? 0) > 0;

  const add = (item: KioskMenuItem) => {
    if (customisable(item)) setPicking(item);
    else
      onAdd({
        allergenInformation: item.allergenInformation,
        menuItemId: item.id,
        name: item.name,
        modifierIds: [],
        modifierLabel: "",
        unitPrice: unit(item),
      });
  };
  const addWithChoice = (item: KioskMenuItem, c: ModifierChoice) => {
    onAdd({
      allergenInformation: combineAllergenSummaries([
        item.allergenInformation,
        ...item.modifierGroups
          .flatMap((g) => g.modifierGroup.modifiers)
          .filter((m) => c.modifierIds.includes(m.id))
          .map((m) => m.allergenInformation),
      ]),
      menuItemId: item.id,
      name: item.name,
      modifierIds: c.modifierIds,
      modifierLabel: c.weightGrams ? [c.label, `${c.weightGrams} g`].filter(Boolean).join(" · ") : c.label,
      unitPrice: unit(item, c.extra, c.weightGrams),
      weightGrams: c.weightGrams,
      grossWeightGrams: c.grossWeightGrams,
      tareWeightGrams: c.tareWeightGrams,
      ...(c.comboSelections?.length ? { comboSelections: c.comboSelections } : {}),
    });
    setPicking(null);
  };

  const currentPicking = menu.categories.flatMap((c) => c.items).find((i) => i.id === picking?.id);
  const count = basketCount(basket);
  const total = basketTotal(basket);

  return (
    <div className="relative flex h-full flex-col bg-background">
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain" style={{ paddingBottom: count > 0 ? "10rem" : "5.5rem" }}>
        {/* brand header */}
        <header className="bg-gradient-to-b from-accent to-background px-4 pb-3 pt-4">
          <div className="flex items-start gap-3">
            {menu.logoUrl ? (
              <UploadImage src={menu.logoUrl} width={56} height={56} sizes="56px" className="h-14 w-14 shrink-0 rounded-2xl object-cover shadow-sm" />
            ) : (
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary text-2xl font-extrabold text-primary-foreground shadow-sm" aria-hidden>
                {menu.restaurantName.trim().charAt(0).toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1 pt-0.5">
              <h1 className="truncate text-xl font-extrabold leading-tight tracking-tight">{menu.restaurantName}</h1>
              <p className="truncate text-sm text-muted-foreground">
                {menu.table ? (
                  <span className="mr-1.5 inline-flex items-center rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
                    {t("counter.table", { number: menu.table.number })}
                  </span>
                ) : null}
                {menu.branchName}
              </p>
            </div>
            <LanguagePicker locale={locale} locales={locales} onLocale={onLocale} />
          </div>
          {myOrderHref && !appendingTo && (
            <a
              href={myOrderHref}
              className="mt-3 flex items-center gap-3 rounded-xl border border-primary/20 bg-card px-3 py-2.5 text-sm font-semibold shadow-sm"
            >
              <ReceiptText className="h-5 w-5 text-primary" aria-hidden />
              <span className="flex-1">{t("counter.myOrder")}</span>
              <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
            </a>
          )}
          <div className="mt-3">
            {appendingTo ? (
              <AppendBanner number={appendingTo} onNewOrder={onNewOrder} />
            ) : (
              <ServiceToggle menu={menu} value={serviceType} onChange={onService} />
            )}
          </div>
        </header>

        {/* sticky search + category chips */}
        <div ref={sticky} className="sticky top-0 z-10 border-b border-border/70 bg-background/95 px-4 pb-2 pt-2 backdrop-blur">
          <label className="relative block">
            <span className="sr-only">{t("kiosk.menu.search")}</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              type="search"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value.slice(0, 40))}
              placeholder={t("kiosk.menu.search")}
              className="h-10 w-full select-text rounded-xl border border-border bg-card pl-9 pr-9 text-[0.95rem] shadow-sm focus-visible:border-primary focus-visible:outline-none"
            />
            {query && (
              <button
                type="button"
                aria-label={t("kiosk.menu.clearSearch")}
                onClick={() => setQuery("")}
                className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            )}
          </label>
          {!q && (
            <nav ref={chips} aria-label={t("kiosk.menu.categories")} className="relative -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none]">
              {menu.categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  data-cat={c.id}
                  aria-current={active === c.id ? "true" : undefined}
                  onClick={() => jump(c.id)}
                  className={cn(
                    "h-8 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-[0.8rem] font-semibold transition-colors",
                    active === c.id
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-foreground",
                  )}
                >
                  {c.name}
                </button>
              ))}
            </nav>
          )}
        </div>

        {unavailableNames.length > 0 && (
          <p role="alert" className="mx-4 mt-3 rounded-xl bg-[#FEF3C7] px-3 py-2 text-sm font-medium text-[#92400E]">
            {t("kiosk.menu.unavailable", { names: unavailableNames.join(", ") })}
          </p>
        )}

        {sections.every((s) => s.items.length === 0) ? (
          <p className="px-6 py-16 text-center text-muted-foreground">{t("kiosk.menu.searchNone", { query })}</p>
        ) : (
          sections.map((section) => (
            <section key={section.id} id={`cat-${section.id}`} aria-label={section.name || undefined} className="px-4 pt-5">
              {section.name && (
                <h2 className="mb-1 flex items-baseline gap-2 text-lg font-extrabold tracking-tight">
                  {section.name}
                  <span className="text-xs font-semibold text-muted-foreground">{section.items.length}</span>
                </h2>
              )}
              <ul className="divide-y divide-dashed divide-border">
                {section.items.map((item) => {
                  const lines = linesOf(item.id);
                  const qty = lines.reduce((s, l) => s + l.quantity, 0);
                  const paused = pauseLabels.has(item.id);
                  const custom = customisable(item);
                  const control =
                    qty === 0 ? (
                      <button
                        type="button"
                        disabled={paused}
                        onClick={() => add(item)}
                        aria-label={`${t("kiosk.menu.add")} ${item.name}`}
                        className="h-9 w-24 rounded-lg border border-primary/30 bg-card text-sm font-extrabold uppercase tracking-wide text-primary shadow-sm active:scale-95 disabled:border-border disabled:text-muted-foreground disabled:shadow-none"
                      >
                        {t("kiosk.menu.add")}
                      </button>
                    ) : (
                      <Stepper
                        qty={qty}
                        name={item.name}
                        onMinus={() => onChange(lines[lines.length - 1].key, -1)}
                        onPlus={() => (custom ? setPicking(item) : onChange(lines[0].key, 1))}
                        plusDisabled={paused || !!item.soldByWeight}
                      />
                    );
                  return (
                    <li key={item.id} className="flex items-center gap-3 py-3.5">
                      <div className="min-w-0 flex-1">
                        <h3 className="flex items-start gap-2 text-[1rem] font-bold leading-snug">
                          <FoodMark veg={item.isVeg} className="mt-[0.2rem]" />
                          {item.name}
                        </h3>
                        <p className="mt-0.5 text-[0.95rem] font-semibold tabular-nums">
                          {item.soldByWeight
                            ? `${fmt(toInclusiveUnitPrice(Number(item.weightPricePerKg ?? 0), Number(item.taxRatePercent), menu.taxMode))} / kg`
                            : fmt(unit(item))}
                        </p>
                        <PauseBadge label={pauseLabels.get(item.id)} />
                        <AllergenSummary information={item.allergenInformation} compact />
                        {item.description && (
                          <p className="mt-1 line-clamp-2 text-[0.85rem] leading-snug text-muted-foreground">{item.description}</p>
                        )}
                      </div>
                      <div className="flex w-28 shrink-0 flex-col items-center">
                        {item.imageUrl ? (
                          <div className="relative mb-4">
                            <UploadImage
                              src={item.imageUrl}
                              width={112}
                              height={112}
                              sizes="112px"
                              className={cn("h-28 w-28 rounded-2xl object-cover", paused && "grayscale")}
                            />
                            <div className="absolute -bottom-4 left-1/2 -translate-x-1/2">{control}</div>
                          </div>
                        ) : (
                          <div className="flex h-full items-center">{control}</div>
                        )}
                        {custom && <p className="mt-1 text-[0.7rem] text-muted-foreground">{t("counter.customisable")}</p>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
        <SourceCodeNotice />
      </div>

      {count > 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-3 pb-3" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
          <button
            type="button"
            onClick={onCart}
            className="pointer-events-auto flex h-14 w-full items-center gap-3 rounded-2xl bg-primary px-4 text-primary-foreground shadow-[0_8px_24px_-6px_rgba(0,0,0,0.35)] active:scale-[0.99]"
          >
            <ShoppingBag className="h-5 w-5" aria-hidden />
            <span className="flex flex-col items-start leading-tight">
              <span className="text-[0.75rem] font-semibold uppercase tracking-wide opacity-90">
                {count === 1 ? t("kiosk.basket.item") : t("kiosk.basket.items", { count })}
              </span>
              <span className="text-base font-extrabold tabular-nums">{fmt(total)}</span>
            </span>
            <span className="ml-auto flex items-center gap-1 text-base font-bold">
              {t("counter.viewCart")}
              <ChevronRight className="h-5 w-5" aria-hidden />
            </span>
          </button>
        </div>
      )}

      {!q && menu.categories.length > 1 && (
        <>
          {catsOpen && (
            <button
              type="button"
              aria-label={t("counter.close")}
              onClick={() => setCatsOpen(false)}
              className="absolute inset-0 z-30 bg-black/50 backdrop-blur-[1px]"
            />
          )}
          <div
            className="pointer-events-none absolute right-3 z-40 flex flex-col items-end gap-3"
            style={{ bottom: count > 0 ? "calc(max(0.75rem, env(safe-area-inset-bottom)) + 4.25rem)" : "max(1rem, env(safe-area-inset-bottom))" }}
          >
            {catsOpen && (
              <nav
                aria-label={t("counter.menu")}
                className="pointer-events-auto max-h-[60vh] w-[min(18rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl bg-foreground p-2 text-background shadow-2xl"
              >
                <ul>
                  {menu.categories.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setCatsOpen(false);
                          jump(c.id);
                        }}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-[0.95rem]",
                          active === c.id ? "bg-primary font-bold text-primary-foreground" : "font-medium hover:bg-background/10",
                        )}
                      >
                        <span className="truncate">{c.name}</span>
                        <span className="tabular-nums opacity-80">{c.items.length}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
            <button
              type="button"
              aria-expanded={catsOpen}
              onClick={() => setCatsOpen((o) => !o)}
              className={cn(
                "pointer-events-auto flex h-12 items-center gap-2 rounded-full px-5 text-sm font-bold shadow-[0_8px_24px_-6px_rgba(0,0,0,0.45)] active:scale-95",
                catsOpen ? "bg-background text-foreground" : "bg-foreground text-background",
              )}
            >
              {catsOpen ? <X className="h-4 w-4" aria-hidden /> : <BookOpen className="h-4 w-4" aria-hidden />}
              {catsOpen ? t("counter.close") : t("counter.menu")}
            </button>
          </div>
        </>
      )}

      {currentPicking && (
        <ModifierSheet
          key={currentPicking.id}
          item={currentPicking}
          pauseLabel={pauseLabels.get(currentPicking.id)}
          priceText={fmt}
          onCancel={() => setPicking(null)}
          onConfirm={(c) => addWithChoice(currentPicking, c)}
        />
      )}
    </div>
  );
}

export function PhoneCartScreen({
  menu,
  pauseLabels,
  blockedByPause,
  basket,
  submit,
  locked,
  online,
  fmt,
  serviceType,
  appendingTo,
  onNewOrder,
  onService,
  onChange,
  onBack,
  onConfirm,
  onStartOver,
}: {
  menu: KioskMenu;
  pauseLabels: ReadonlyMap<string, string>;
  blockedByPause: boolean;
  basket: BasketLine[];
  submit: SubmitState;
  locked: boolean;
  online: boolean;
  fmt: Fmt;
  serviceType: ServiceType | null;
  appendingTo: string | null;
  onNewOrder: () => void;
  onService: (s: ServiceType) => void;
  onChange: (key: string, delta: number) => void;
  onBack: () => void;
  onConfirm: () => void;
  onStartOver: () => void;
}) {
  const { t } = useI18n();
  const pending = submit.status === "pending";
  const failed = submit.status === "error" ? submit.kind : null;
  const ambiguous = failed === "network" || failed === "server";
  const vegOf = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const c of menu.categories) for (const i of c.items) m.set(i.id, i.isVeg);
    return m;
  }, [menu]);
  const subtotal = basketTotal(basket);
  const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
  // Mirrors the server's quote so the confirmed total is the saved bill's total.
  const serviceCharge =
    subtotal > 0
      ? round2((subtotal * Number(menu.serviceChargePercent ?? 0)) / 100) + round2(Number(menu.serviceChargeFlat ?? 0))
      : 0;
  const toPay = subtotal + serviceCharge;
  const showTax = Number.isFinite(subtotal) && menu.categories.some((c) => c.items.some((i) => Number(i.taxRatePercent) > 0));
  const taxText =
    menu.taxMode === "INCLUSIVE"
      ? t("kiosk.review.taxIncluded", { tax: menu.taxLabel })
      : t("kiosk.review.taxAdded", { tax: menu.taxLabel });

  return (
    <div className="flex h-full flex-col bg-background">
      <header className="flex items-center gap-2 border-b border-border bg-card px-2 py-2">
        <button
          type="button"
          aria-label={t("kiosk.review.back")}
          disabled={locked}
          onClick={onBack}
          className="flex h-10 w-10 items-center justify-center rounded-full disabled:opacity-40"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </button>
        <div className="min-w-0">
          <h1 className="text-base font-extrabold leading-tight">{t("kiosk.basket.title")}</h1>
          <p className="truncate text-xs text-muted-foreground">{menu.restaurantName}</p>
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {appendingTo ? (
          !locked && <AppendBanner number={appendingTo} onNewOrder={onNewOrder} />
        ) : (
          <ServiceToggle menu={menu} value={serviceType} onChange={onService} disabled={locked} />
        )}

        <section className="rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border/60">
          <ul className="space-y-4">
            {basket.map((l) => (
              <li key={l.key} className="flex items-start gap-3">
                <FoodMark veg={vegOf.get(l.menuItemId) ?? true} className="mt-1" />
                <div className="min-w-0 flex-1">
                  <p className="text-[0.95rem] font-semibold leading-snug">{l.name}</p>
                  {l.modifierLabel && <p className="text-xs leading-snug text-muted-foreground">{l.modifierLabel}</p>}
                  <PauseBadge label={pauseLabels.get(l.menuItemId)} />
                  <AllergenSummary information={l.allergenInformation} compact />
                  <p className="text-xs tabular-nums text-muted-foreground">{fmt(l.unitPrice)}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Stepper
                    size="sm"
                    qty={l.quantity}
                    name={l.name}
                    disabled={locked}
                    onMinus={() => onChange(l.key, -1)}
                    onPlus={() => onChange(l.key, 1)}
                    plusDisabled={l.weightGrams != null || pauseLabels.has(l.menuItemId)}
                  />
                  <p className="text-sm font-semibold tabular-nums">{fmt(round2(l.unitPrice * l.quantity))}</p>
                </div>
              </li>
            ))}
          </ul>
          {!locked && (
            <button type="button" onClick={onBack} className="mt-4 flex w-full items-center gap-2 border-t border-dashed border-border pt-3 text-sm font-semibold text-primary">
              <Plus className="h-4 w-4" aria-hidden />
              {t("counter.addMore")}
            </button>
          )}
        </section>

        <section className="rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border/60">
          <h2 className="mb-2 text-sm font-extrabold">{t("counter.bill")}</h2>
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">{t("counter.itemTotal")}</dt>
              <dd className="tabular-nums">{fmt(subtotal)}</dd>
            </div>
            {serviceCharge > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{t("order.serviceCharge")}</dt>
                <dd className="tabular-nums">{fmt(serviceCharge)}</dd>
              </div>
            )}
            <div className="flex justify-between border-t border-border pt-2 text-base font-extrabold">
              <dt>{t("counter.toPay")}</dt>
              <dd className="tabular-nums">{fmt(toPay)}</dd>
            </div>
          </dl>
          {showTax && <p className="mt-1 text-xs text-muted-foreground">{taxText}</p>}
        </section>

        <p className="flex items-start gap-3 rounded-2xl bg-accent px-4 py-3 text-sm font-medium text-accent-foreground">
          <Wallet className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          {menu.payFirst ? t("counter.payFirstNote") : t("counter.payAnyTime")}
        </p>

        {blockedByPause && <Notice tone="warning">{t("menu.removePaused")}</Notice>}
        {!online && <Notice tone="error" title={t("kiosk.offline.title")}>{t("kiosk.offline.body")}</Notice>}
        {failed && (
          <Notice tone="error" title={t(`kiosk.err.${failed}.title`)}>
            {failed === "validation" && submit.status === "error" && submit.message
              ? `${t("kiosk.err.validation.body")} (${submit.message})`
              : t(`kiosk.err.${failed}.body`)}
          </Notice>
        )}
      </div>

      <div className="space-y-2 border-t border-border bg-card px-3 pt-3" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
        <button
          type="button"
          disabled={!online || blockedByPause || basket.length === 0 || pending}
          aria-busy={pending || undefined}
          onClick={onConfirm}
          className="flex h-14 w-full items-center justify-between rounded-2xl bg-primary px-5 text-primary-foreground shadow-md disabled:opacity-60"
        >
          <span className="text-lg font-extrabold tabular-nums">{fmt(toPay)}</span>
          <span className="flex items-center gap-2 text-base font-bold">
            {pending ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground/40 border-t-primary-foreground" aria-hidden />
                {t("kiosk.review.sending")}
              </>
            ) : ambiguous ? (
              <>
                <RefreshCw className="h-5 w-5" aria-hidden />
                {t("kiosk.review.retry")}
              </>
            ) : (
              <>
                {appendingTo ? t("counter.addToOrder") : menu.payFirst ? t("counter.payAndOrder") : t("counter.placeOrder")}
                <ChevronRight className="h-5 w-5" aria-hidden />
              </>
            )}
          </span>
        </button>
        {ambiguous && (
          <button type="button" disabled={pending} onClick={onStartOver} className="h-10 w-full rounded-xl text-sm font-semibold text-muted-foreground">
            {t("kiosk.review.startOver")}
          </button>
        )}
      </div>
    </div>
  );
}

function Notice({ tone, title, children }: { tone: "warning" | "error"; title?: string; children?: React.ReactNode }) {
  return (
    <div
      role="alert"
      className={cn(
        "rounded-2xl px-4 py-3 text-sm",
        tone === "error" ? "bg-[#FEE2E2] text-[#991B1B]" : "bg-[#FEF3C7] text-[#92400E]",
      )}
    >
      {title && <p className="font-bold">{title}</p>}
      {children && <p>{children}</p>}
    </div>
  );
}
