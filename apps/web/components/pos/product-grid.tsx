"use client";

import { useStaffFormat } from "@/hooks/use-staff-format";
import { useI18n } from "@/lib/i18n/context";
import { useEffect, useMemo, useRef, useState } from "react";
import { Minus } from "lucide-react";
import { PauseBadge } from "@/components/menu/pause-badge";
import { Input } from "@/components/ui/input";
import { QueryError } from "@/components/ui/query-error";
import { Skeleton } from "@/components/ui/skeleton";
import { useMenuCosts, useMfgSettings } from "@/hooks/use-manufacturing";
import { useCategories, type useMenuItems, type MenuItem } from "@/hooks/use-menu";
import { toInclusivePrice } from "@/lib/pricing-preview";
import { findItemByCode, itemCodeMatches } from "@/lib/pos-scan";
import { bumpTally, parseTally, popularFirst, quickCodes, quickPick, type Tally } from "@/lib/counter-speed";
import { wholeAmount } from "@/lib/price-text";
import { localizeMenu, searchableName } from "@/lib/menu-i18n";

const MOST_SOLD = "most-sold";
const MOST_SOLD_COUNT = 12;

/** Items that open the options window instead of going straight on the bill. */
const needsPicker = (item: MenuItem) =>
  item.modifierGroups.length > 0 || item.halfPrice != null || item.soldByWeight || (item.isCombo && item.comboMaxSelect > 0);

export function ProductGrid({
  branchId,
  onSelect,
  menu,
  pauseLabels,
  taxMode = "INCLUSIVE",
  cartQty,
  onRemoveOne,
}: {
  branchId: string | null;
  onSelect: (item: MenuItem) => void;
  menu: ReturnType<typeof useMenuItems>;
  pauseLabels: ReadonlyMap<string, string>;
  taxMode?: "INCLUSIVE" | "EXCLUSIVE";
  /** How many of each dish the open bill holds, shown on its tile. */
  cartQty?: ReadonlyMap<string, number>;
  /** Takes one of that dish off the bill (the tile's minus). */
  onRemoveOne?: (menuItemId: string) => void;
}) {
  const fmt = useStaffFormat();
  const { t, locale } = useI18n();
  const { data: rawCategories } = useCategories(branchId);
  // Dish and category names in the staff member's language where the restaurant added one.
  const categories = useMemo(() => rawCategories && localizeMenu(rawCategories, locale), [rawCategories, locale]);
  // Opens on what this counter sells most, so most orders need no browsing.
  const [activeCategoryId, setActiveCategoryId] = useState<string | undefined>(MOST_SOLD);
  const searchRef = useRef<HTMLInputElement>(null);
  const tallyKey = `pos.mostSold.${branchId ?? "none"}`;
  const readTally = (): Tally => {
    try { return typeof window === "undefined" ? {} : parseTally(localStorage.getItem(tallyKey)); } catch { return {}; }
  };
  const [tally, setTally] = useState<Tally>(readTally);
  // The Most sold order is fixed while the screen is open, so a tile never
  // moves under the cashier's finger; new sales count from the next visit.
  const [rankTally] = useState<Tally>(readTally);
  // Desktop counters type: the search box is ready as soon as the screen opens.
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches) searchRef.current?.focus();
  }, []);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 150);
    return () => clearTimeout(timer);
  }, [search]);
  const { data: rawItems, isLoading, isError, error, refetch, isFetching } = menu;
  const items = useMemo(() => rawItems && localizeMenu(rawItems, locale), [rawItems, locale]);

  // Optional line under each price: the posted production cost (today's when there was a batch today). Off until someone
  // switches it on here, remembered on this device. Only shown to people allowed to see cost reports, and only when costing is on.
  const { data: mfg } = useMfgSettings(branchId);
  const canSeeCost = !!mfg?.enabled && mfg.canReport;
  const [showCost, setShowCost] = useState(() => {
    try { return typeof window !== "undefined" && localStorage.getItem("pos.showProductionCost") === "1"; } catch { return false; }
  });
  const toggleCost = () => {
    const next = !showCost;
    setShowCost(next);
    try { localStorage.setItem("pos.showProductionCost", next ? "1" : "0"); } catch { /* not remembered */ }
  };
  const { data: costs } = useMenuCosts(branchId, canSeeCost && showCost);
  const costOf = new Map((costs?.items ?? []).map((c) => [c.menuItemId, c]));

  // Archived items (deleted but kept for old orders) are not for sale. A typed/scanned barcode or SKU also finds its item.
  const onSale = items?.filter((i) => i.isActive) ?? [];
  const codes = quickCodes(onSale);
  const allVeg = onSale.length > 0 && onSale.every((i) => i.isVeg);
  const needle = debouncedSearch.trim().toLowerCase();
  // Typing searches the whole menu, whichever chip is on.
  const filtered = !items
    ? undefined
    : needle
      ? onSale.filter(
          (i) =>
            searchableName(i).toLowerCase().includes(needle) ||
            String(codes.get(i.id)) === needle ||
            itemCodeMatches(i, debouncedSearch),
        )
      : activeCategoryId === MOST_SOLD
        ? popularFirst(onSale, rankTally, MOST_SOLD_COUNT)
        : onSale.filter((i) => !activeCategoryId || i.categoryId === activeCategoryId);

  const add = (item: MenuItem, quantity = 1) => {
    const times = needsPicker(item) ? 1 : quantity;
    for (let n = 0; n < times; n += 1) onSelect(item);
    if (pauseLabels.has(item.id)) return;
    const next = bumpTally(tally, item.id, times);
    setTally(next);
    try { localStorage.setItem(tallyKey, JSON.stringify(next)); } catch { /* not remembered */ }
  };

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          placeholder={t("Type a dish or its number, then Enter")}
          aria-label={t("Search menu")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          ref={searchRef}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setSearch("");
              return;
            }
            if (e.key !== "Enter") return;
            // A scanner ends with Enter: the exact barcode/SKU match wins. Then an item
            // number ("12", or "12*3" for three), then the first dish whose name matches.
            const hit = findItemByCode(items, search);
            const pick = hit ? { item: hit, quantity: 1 } : quickPick(onSale, codes, search);
            if (!pick) return;
            e.preventDefault();
            add(pick.item, pick.quantity);
            setSearch("");
            setDebouncedSearch("");
          }}
          className="h-11 rounded-full bg-secondary px-4 sm:flex-1"
        />
        {canSeeCost && (
          <button
            type="button"
            role="switch"
            aria-checked={showCost}
            onClick={toggleCost}
            className="flex h-11 shrink-0 items-center gap-2 rounded-full border border-input bg-background px-4 text-sm text-foreground transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span aria-hidden className={`relative inline-block h-5 w-9 rounded-full transition-colors ${showCost ? "bg-primary" : "bg-muted-foreground/40"}`}>
              <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${showCost ? "left-[1.125rem]" : "left-0.5"}`} />
            </span>
            {t("Show production cost")}
          </button>
        )}
      </div>

      {categories && categories.length > 0 && (
        <nav aria-label={t("Category")} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
          {[{ id: MOST_SOLD as string | undefined, label: t("Most sold") }, { id: undefined as string | undefined, label: t("All") }, ...categories.map((c) => ({ id: c.id as string | undefined, label: c.name }))].map((c) => {
            const on = activeCategoryId === c.id;
            return (
              <button
                key={c.id ?? "all"}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setActiveCategoryId(c.id);
                  setSearch("");
                  setDebouncedSearch("");
                }}
                className={`h-9 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background text-foreground hover:bg-secondary"}`}
              >
                {c.label}
              </button>
            );
          })}
        </nav>
      )}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {isError && !items ? (
        <QueryError error={error} what={t("the menu")} onRetry={() => void refetch()} retrying={isFetching} />
      ) : (
      <div
        className="grid flex-1 content-start gap-2 overflow-y-auto pb-4 [grid-template-columns:repeat(auto-fill,minmax(8.5rem,1fr))]"
        style={{ gridAutoRows: showCost ? "7.5rem" : "4.75rem" }}
      >
        {isLoading &&
          Array.from({ length: 12 }).map((_, i) => <Skeleton key={i} className="h-full rounded-xl" />)}
        {filtered?.map((item) => {
          const c = showCost ? costOf.get(item.id) : undefined;
          const price = item.soldByWeight
            ? `${wholeAmount(fmt.currency(toInclusivePrice(Number(item.weightPricePerKg ?? 0), Number(item.taxRatePercent ?? 0), taxMode)))}/kg`
            : wholeAmount(fmt.currency(toInclusivePrice(Number(item.price), Number(item.taxRatePercent ?? 0), taxMode)));
          const qty = cartQty?.get(item.id) ?? 0;
          const code = codes.get(item.id);
          const paused = pauseLabels.has(item.id);
          return (
            <div key={item.id} className="relative min-w-0">
              <button
                type="button"
                title={item.name}
                aria-label={`${item.name}, ${price}${code ? `, ${t("number {code}", { code })}` : ""}${qty ? `, ${t("{count} on the bill", { count: qty })}` : ""}`}
                disabled={paused}
                onClick={() => add(item)}
                className={`flex h-full w-full min-w-0 flex-col justify-between overflow-hidden rounded-xl border-[1.5px] px-3 py-2 text-left transition-all enabled:active:scale-[0.97] disabled:cursor-not-allowed disabled:border-dashed disabled:border-border disabled:bg-background ${qty ? "border-primary bg-primary/10" : "border-transparent bg-secondary enabled:hover:border-foreground/30"}`}
              >
                <span className="flex w-full min-w-0 items-start gap-1.5">
                  {!allVeg && <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.isVeg ? "bg-success" : "bg-destructive"}`} />}
                  <span className="line-clamp-2 min-w-0 flex-1 text-[13px] font-medium leading-tight text-foreground [overflow-wrap:break-word]">
                    {item.name}
                  </span>
                </span>
                <span className="flex w-full items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold tabular-nums text-foreground">{price}</span>
                  {paused ? (
                    <PauseBadge label={pauseLabels.get(item.id)} />
                  ) : (
                    code !== undefined && <span className="text-[11px] tabular-nums text-muted-foreground">#{code}</span>
                  )}
                </span>
                {showCost && (
                  <span
                    className="block h-8 w-full overflow-hidden border-t border-border/70 pt-1 text-[11px] leading-snug text-muted-foreground"
                    data-testid={c ? "pos-production-cost" : undefined}
                    title={c ? t("Difference {formatCurrency} before expenses, discounts and tax", { formatCurrency: fmt.currency(c.indicativeDifference) }) : undefined}
                  >
                    {c && (
                      <>
                        <span className="block truncate">
                          {c.isToday ? t("Today’s production cost") : t("Production cost ({toLocaleDateString}, not today)", { toLocaleDateString: new Date(`${c.costDate}T12:00:00`).toLocaleDateString(fmt.localeTag, { day: "numeric", month: "short" }) })}
                        </span>
                        <b className="tabular-nums text-foreground">{fmt.currency(c.costPerPortion)}</b>
                      </>
                    )}
                  </span>
                )}
              </button>
              {qty > 0 && (
                <span className="pointer-events-none absolute -top-1.5 right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold tabular-nums text-primary-foreground">
                  {qty}
                </span>
              )}
              {qty > 0 && onRemoveOne && (
                <button
                  type="button"
                  onClick={() => onRemoveOne(item.id)}
                  aria-label={t("Remove one {name}", { name: item.name })}
                  className="absolute right-1.5 bottom-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-background text-foreground shadow-sm ring-1 ring-border hover:bg-secondary"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}
        {filtered?.length === 0 && !isLoading && (
          <p className="col-span-full py-10 text-center text-sm text-muted-foreground">
            {search ? <>{t("No items match \"{search}\"", { search })}</> : t("No items in this category yet")}
          </p>
        )}
      </div>
      )}
      </div>
    </div>
  );
}
