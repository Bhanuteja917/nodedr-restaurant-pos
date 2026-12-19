"use client";

import { useStaffFormat } from "@/hooks/use-staff-format";
import { EyeOff, Layers, Leaf, Pencil, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { AddCategoryDialog } from "@/components/menu/add-category-dialog";
import { CoursesManagerDialog } from "@/components/menu/courses-manager";
import { ImportCsvDialog } from "@/components/imports/import-csv-dialog";
import { BulkPriceDialog } from "@/components/menu/bulk-price-dialog";
import { AddItemDialog } from "@/components/menu/add-item-dialog";
import { ComboComponentsDialog } from "@/components/menu/combo-components-dialog";
import { EditCategoryDialog } from "@/components/menu/edit-category-dialog";
import { EditItemDialog } from "@/components/menu/edit-item-dialog";
import { PauseBadge } from "@/components/menu/pause-badge";
import { PauseSalesDialog } from "@/components/menu/pause-sales-dialog";
import { StatusNote, useStatusNote } from "@/components/ui/status-note";
import { UploadImage } from "@/components/ui/upload-image";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { MenuColumnsPanel } from "@/components/menu/menu-columns-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { useBranch } from "@/hooks/use-branch";
import {
  useCategories,
  useDeleteCategory,
  useDeleteMenuItem,
  useMenuItems,
  useSetMenuItemPause,
  type MenuCategory,
  type MenuItem,
} from "@/hooks/use-menu";
import { useMenuPauseLabels } from "@/hooks/use-menu-pauses";
import { useDisplaySettings } from "@/hooks/use-settings";
import { useI18n } from "@/lib/i18n/context";
import { ApiError } from "@/lib/api";
import { pausedItemsByReturn } from "@/lib/menu-pauses";
import { cn } from "@/lib/utils";
import { wholeAmount } from "@/lib/price-text";
import {
  DEFAULT_PREFS,
  layoutColumns,
  parsePrefs,
  type ColumnPrefs,
  type MenuColumnId,
} from "@/lib/menu-columns";

const COLUMNS_KEY = "orderrestro.menu.columns";

export default function MenuPage() {
  const { branchId } = useBranch();
  return <BranchMenu key={branchId} branchId={branchId} />;
}

function BranchMenu({ branchId }: { branchId: string | null }) {
  const fmt = useStaffFormat();
  const { t } = useI18n();
  const { data: settings } = useDisplaySettings(branchId);
  const timezone = settings?.restaurant.timezone;
  const { data: me } = useCurrentUser();
  // menu.view alone is read-only; every edit control needs menu.manage.
  const canManage = hasPermission(me?.user, "menu.manage");
  const { data: categories, isLoading: categoriesLoading } = useCategories(branchId);
  const [view, setView] = useState("all");
  const selectedCategory = categories?.find((category) => view === `category:${category.id}`);
  const pausedOnly = view === "paused";
  // Deleting an item that appears in past orders archives it (isActive false) instead of removing it, so hide those here.
  const { data: rawItems, isLoading: itemsLoading, isError: itemsFailed } = useMenuItems(branchId);
  const pauseLabels = useMenuPauseLabels(rawItems, timezone);
  const allItems = rawItems?.filter((item) => item.isActive);
  const pausedItems = rawItems && pausedItemsByReturn(rawItems, pauseLabels);
  const items = pausedOnly ? pausedItems : allItems?.filter((item) =>
    view === "all" || view === `category:${item.categoryId}`);
  const views = [
    { id: "all", label: t("All items"), count: allItems?.length },
    { id: "paused", label: t("menu.pausedView"), count: pausedItems?.length },
  ];
  const deleteItem = useDeleteMenuItem(branchId);
  const deleteCategory = useDeleteCategory(branchId);
  const [comboItem, setComboItem] = useState<MenuItem | null>(null);
  const [editingCategory, setEditingCategory] = useState<MenuCategory | null>(null);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);

  const pause = useSetMenuItemPause(branchId);
  const [pausingItem, setPausingItem] = useState<MenuItem | null>(null);
  const pauseTrigger = useRef<HTMLButtonElement>(null);
  const { note, show, clear } = useStatusNote();
  const pauseError = (error: unknown) => error instanceof ApiError ? error.message : t("menu.pauseFailed");

  // One switch per dish: off asks until when (pause sales), on resumes at once.
  function saleSwitch(item: MenuItem) {
    const paused = pauseLabels.has(item.id);
    return (
      <Switch
        checked={!paused}
        disabled={pause.isPending}
        aria-label={t(paused ? "menu.resumeTitle" : "menu.pauseTitle", { name: item.name })}
        onCheckedChange={(on) => {
          clear();
          if (on) {
            pause.mutate({ id: item.id, change: { resume: true } }, {
              onSuccess: () => show("success", t("menu.resumed", { name: item.name })),
              onError: (error) => show("error", pauseError(error)),
            });
          } else {
            pause.reset();
            const el = document.activeElement;
            pauseTrigger.current = el instanceof HTMLButtonElement ? el : null;
            setPausingItem(item);
          }
        }}
      />
    );
  }

  const removeItem = (item: MenuItem) => {
    if (!confirm(t("Remove {name} from the menu?", { name: item.name }))) return;
    deleteItem.mutate(item.id, {
      onSuccess: () => toast.success(t("{name} removed", { name: item.name })),
      onError: (err) => toast.error(err instanceof ApiError ? err.message : t("Could not remove item")),
    });
  };

  const money = (v: string) => wholeAmount(fmt.currency(v));

  // Search narrows whatever the chips picked.
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shownItems = items?.filter((i) => !needle || i.name.toLowerCase().includes(needle));
  const allVeg = !!allItems && allItems.length > 0 && allItems.every((i) => i.isVeg);

  // Table columns: hide, move and pin, saved on this device. Columns every
  // dish leaves empty start hidden.
  const [colPrefs, setColPrefs] = useState<ColumnPrefs>(() => {
    try {
      return parsePrefs(typeof window === "undefined" ? null : localStorage.getItem(COLUMNS_KEY));
    } catch {
      return DEFAULT_PREFS;
    }
  });
  const saveColPrefs = (next: ColumnPrefs) => {
    setColPrefs(next);
    try { localStorage.setItem(COLUMNS_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  };
  const colData = {
    hasStation: !!allItems?.some((i) => i.station),
    hasTax: !!allItems?.some((i) => Number(i.taxRatePercent) > 0),
    hasPhoto: !!allItems?.some((i) => i.imageUrl),
    oneCategory: !!selectedCategory,
    canManage,
  };
  const columns = layoutColumns(colPrefs, colData);
  const tableWidth = columns.reduce((w, c) => w + c.width, 0) + 120;

  function cell(id: MenuColumnId, item: MenuItem) {
    switch (id) {
      case "photo":
        return item.imageUrl ? (
          <UploadImage src={item.imageUrl} width={40} height={40} className="h-10 w-10 rounded-lg object-cover" />
        ) : null;
      case "name":
        return (
          <button
            type="button"
            onClick={() => canManage && setEditingItem(item)}
            className="flex min-w-0 flex-col items-start gap-1 text-left"
          >
            <span className="flex items-center gap-1.5 font-medium text-foreground">
              {!allVeg && item.isVeg && <Leaf className="h-3.5 w-3.5 shrink-0 text-success" aria-label={t("Veg")} />}
              <span className="[overflow-wrap:anywhere]">{item.name}</span>
              {item.isCombo && <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">{t("Combo")}</span>}
            </span>
            <PauseBadge label={pauseLabels.get(item.id)} />
          </button>
        );
      case "category":
        return <span className="text-muted-foreground">{item.category.name}</span>;
      case "station":
        return item.station ? <span className="text-muted-foreground">{item.station.name}</span> : null;
      case "price":
        return <span className="font-medium text-foreground">{money(item.price)}</span>;
      case "tax":
        return Number(item.taxRatePercent) > 0 ? <span className="text-muted-foreground">{Number(item.taxRatePercent)}%</span> : null;
      case "sale":
        return canManage ? saleSwitch(item) : null;
    }
  }

  const onDeleteCategory = (category: MenuCategory) => {
    if (!confirm(t("Delete the \"{name}\" category? This cannot be undone.", { name: category.name }))) return;
    deleteCategory.mutate(category.id, {
      onSuccess: () => {
        toast.success(t("\"{name}\" deleted", { name: category.name }));
        if (selectedCategory?.id === category.id) setView("all");
      },
      onError: (err) =>
        toast.error(
          err instanceof ApiError ? err.message : t("Could not delete category — remove its items first"),
        ),
    });
  };

  return (
    <div className="flex flex-col gap-5 pb-12">
      {/* Title and the actions that change the whole menu */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-medium tracking-tight text-foreground">{t("Menu")}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {allVeg ? t("All vegetarian") + " · " : ""}
            {canManage ? t("Categories, items, and pricing") : t("Categories, items, and pricing (view only)")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasPermission(me?.user, "allergens.view") && (
            <Link
              href="/allergens"
              className="flex h-9 items-center rounded-full border border-input bg-background px-3.5 text-sm text-foreground transition-colors hover:bg-secondary"
            >
              {t("Allergen information")}
            </Link>
          )}
          {canManage && <CoursesManagerDialog branchId={branchId} />}
          {canManage && <BulkPriceDialog branchId={branchId} categories={categories ?? []} />}
          {canManage && <ImportCsvDialog kind="menu" branchId={branchId} />}
          {canManage && <AddItemDialog branchId={branchId} categories={categories ?? []} />}
        </div>
      </div>

      {/* Categories as chips */}
      {categoriesLoading ? (
        <Skeleton className="h-9 w-full rounded-full" />
      ) : (
        <nav aria-label={t("Categories")} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
          {[
            ...views.map((v) => ({ id: v.id, label: v.label, count: v.count, hidden: false })),
            ...(categories ?? []).map((c) => ({ id: `category:${c.id}`, label: c.name, count: c._count.items, hidden: !c.showOnWebsite })),
          ]
            .filter((c) => c.id !== "paused" || (c.count ?? 0) > 0 || view === "paused")
            .map((c) => {
              const on = view === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setView(c.id)}
                  className={cn(
                    "flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm transition-colors",
                    on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background text-foreground hover:bg-secondary",
                  )}
                >
                  {c.hidden && <EyeOff className="h-3.5 w-3.5" aria-label={t("Hidden from website")} />}
                  {c.label}
                  {c.count !== undefined && (
                    <span className={cn("text-xs tabular-nums", on ? "text-primary-foreground/70" : "text-muted-foreground")}>{c.count}</span>
                  )}
                </button>
              );
            })}
          {canManage && <AddCategoryDialog branchId={branchId} />}
        </nav>
      )}

      {/* The list */}
      <section className="flex flex-col gap-3" aria-labelledby="menu-list-heading">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0">
            <h2 id="menu-list-heading" className="text-lg font-medium text-foreground">
              {pausedOnly ? t("menu.pausedView") : selectedCategory?.name ?? t("All items")}
            </h2>
            <p className="text-xs text-muted-foreground">
              {pausedOnly ? t("menu.pauseSortHint") : items ? t("{count} dishes & items", { count: items.length }) : t("Loading items…")}
              {selectedCategory && !selectedCategory.showOnWebsite ? ` · ${t("Hidden from website")}` : ""}
            </p>
          </div>
          {selectedCategory && canManage && (
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" onClick={() => setEditingCategory(selectedCategory)}>
                <Pencil className="h-3.5 w-3.5" /> {t("Edit")}
              </Button>
              <Button variant="ghost" size="sm" className="text-destructive" onClick={() => onDeleteCategory(selectedCategory)}>
                <Trash2 className="h-3.5 w-3.5" /> {t("Delete")}
              </Button>
            </div>
          )}
          <div className="flex-1" />
          <label className="relative block w-full sm:w-64">
            <span className="sr-only">{t("Find a dish")}</span>
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("Find a dish")}
              className="h-9 w-full rounded-full border border-transparent bg-secondary pr-4 pl-10 text-sm outline-none focus-visible:border-input"
            />
          </label>
          <div className="hidden md:block">
            <MenuColumnsPanel prefs={colPrefs} data={colData} onChange={saveColPrefs} />
          </div>
        </div>

        <StatusNote note={note} onClear={clear} />
        {itemsLoading ? (
          <div className="flex flex-col gap-2.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-14 rounded-xl" />
            ))}
          </div>
        ) : itemsFailed && !rawItems ? (
          <p role="alert" className="py-8 text-center text-sm text-destructive">{t("menu.itemsLoadFailed")}</p>
        ) : shownItems && shownItems.length > 0 ? (
          <>
            {/* Phones: name, price and the on/off switch; tap a dish to edit it */}
            <ul className="flex flex-col divide-y divide-border md:hidden">
              {shownItems.map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-3">
                  <button
                    type="button"
                    onClick={() => canManage && setEditingItem(item)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    {item.imageUrl && (
                      <UploadImage src={item.imageUrl} width={44} height={44} className="h-11 w-11 shrink-0 rounded-xl object-cover" />
                    )}
                    <span className="flex min-w-0 flex-col">
                      <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                        {!allVeg && item.isVeg && <Leaf className="h-3.5 w-3.5 shrink-0 text-success" aria-label={t("Veg")} />}
                        <span className="break-words">{item.name}</span>
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {money(item.price)}
                        {view === "all" || pausedOnly ? ` · ${item.category.name}` : ""}
                      </span>
                      {pauseLabels.has(item.id) && <span className="mt-1"><PauseBadge label={pauseLabels.get(item.id)} /></span>}
                    </span>
                  </button>
                  {canManage && saleSwitch(item)}
                </li>
              ))}
            </ul>

            {/* Desktop: the table, with columns you can hide, move and pin */}
            <div className="hidden overflow-x-auto rounded-2xl border border-border md:block">
              <table className="w-full border-collapse text-sm" style={{ minWidth: tableWidth }}>
                <thead>
                  <tr className="border-b border-border">
                    {columns.map((c) => (
                      <th
                        key={c.id}
                        scope="col"
                        style={{ width: c.width, left: c.left }}
                        className={cn(
                          "bg-background px-3 py-2.5 text-left text-xs font-medium text-muted-foreground",
                          c.align === "right" && "text-right",
                          c.pinned && "sticky z-10",
                        )}
                      >
                        {c.id === "photo" ? <span className="sr-only">{t(c.label)}</span> : t(c.label)}
                      </th>
                    ))}
                    <th scope="col" className="sticky right-0 z-10 w-24 bg-background px-3 py-2.5"><span className="sr-only">{t("Actions")}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shownItems.map((item) => (
                    <tr key={item.id} className="group border-b border-border last:border-0 hover:bg-secondary/50">
                      {columns.map((c) => (
                        <td
                          key={c.id}
                          style={{ width: c.width, left: c.left }}
                          className={cn(
                            "bg-background px-3 py-2.5 align-middle group-hover:bg-secondary",
                            c.align === "right" && "text-right tabular-nums",
                            c.pinned && "sticky z-[1]",
                          )}
                        >
                          {cell(c.id, item)}
                        </td>
                      ))}
                      <td className="sticky right-0 z-[1] bg-background px-3 py-2.5 group-hover:bg-secondary">
                        {canManage && (
                          <div className="flex items-center justify-end gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              title={t("Edit item")}
                              aria-label={t("Edit item {name}", { name: item.name })}
                              onClick={() => setEditingItem(item)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className={cn(item.isCombo && "text-foreground")}
                              title={t("Combo components")}
                              aria-label={t("Combo components for {name}", { name: item.name })}
                              onClick={() => setComboItem(item)}
                            >
                              <Layers className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="text-muted-foreground hover:text-destructive"
                              title={t("Delete item")}
                              aria-label={t("Delete item {name}", { name: item.name })}
                              onClick={() => removeItem(item)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : query.trim() ? (
          <p role="status" className="py-16 text-center text-sm text-muted-foreground">{t("No dish matches \"{query}\"", { query: query.trim() })}</p>
        ) : pausedOnly ? (
          <p role="status" className="py-16 text-center text-sm text-muted-foreground">{t("menu.noPausedItems")}</p>
        ) : (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <p className="text-sm font-semibold text-foreground">{t("No items yet")}</p>
            <p className="text-xs text-muted-foreground">
              {t("Add a category, then add your first menu item.")}
            </p>
          </div>
        )}
      </section>

      {canManage && pausingItem && (
        <PauseSalesDialog
          itemName={pausingItem.name}
          timezone={timezone}
          pending={pause.isPending}
          error={pause.isError ? pauseError(pause.error) : undefined}
          triggerRef={pauseTrigger}
          onClose={() => setPausingItem(null)}
          onPause={(change) => pause.mutate({ id: pausingItem.id, change }, {
            onSuccess: () => {
              show("success", t("menu.paused", { name: pausingItem.name }));
              setPausingItem(null);
            },
          })}
        />
      )}

      <ComboComponentsDialog
        branchId={branchId}
        item={comboItem}
        allItems={allItems ?? []}
        open={!!comboItem}
        onOpenChange={(open) => !open && setComboItem(null)}
      />

      {editingCategory && (
        <EditCategoryDialog
          branchId={branchId}
          category={editingCategory}
          onClose={() => setEditingCategory(null)}
        />
      )}

      {editingItem && (
        <EditItemDialog
          branchId={branchId}
          item={editingItem}
          categories={categories ?? []}
          onClose={() => setEditingItem(null)}
          asPanel
        />
      )}
    </div>
  );
}
