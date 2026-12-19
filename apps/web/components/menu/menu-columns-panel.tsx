"use client";

import { ArrowDown, ArrowUp, Columns3, Pin, PinOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { useI18n } from "@/lib/i18n/context";
import {
  ALWAYS_SHOWN,
  DEFAULT_PREFS,
  MENU_COLUMNS,
  isShown,
  moveColumn,
  setShown,
  togglePin,
  type ColumnData,
  type ColumnPrefs,
} from "@/lib/menu-columns";
import { cn } from "@/lib/utils";

// Menu screen: show or hide each column, move it up or down, and pin it so
// it stays in view while the table scrolls sideways. Saved on this device.
export function MenuColumnsPanel({
  prefs,
  data,
  onChange,
}: {
  prefs: ColumnPrefs;
  data: ColumnData;
  onChange: (next: ColumnPrefs) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const label = new Map(MENU_COLUMNS.map((c) => [c.id, c.label]));

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const columns = prefs.order.filter((id) => id !== "sale" || data.canManage);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 items-center gap-1.5 rounded-full border border-input bg-background px-3.5 text-sm text-foreground transition-colors hover:bg-secondary"
      >
        <Columns3 className="h-4 w-4" aria-hidden />
        {t("Columns")}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={t("Columns")}
          className="absolute right-0 z-30 mt-2 w-80 rounded-2xl border border-border bg-popover p-2 text-popover-foreground shadow-lg"
        >
          <p className="px-2 pt-1 pb-2 text-xs text-muted-foreground">
            {t("Show, move or pin columns. Pinned columns stay in view when the table scrolls.")}
          </p>
          <ul className="flex flex-col">
            {columns.map((id, i) => {
              const shown = isShown(id, prefs, data);
              const pinned = prefs.pinned.includes(id);
              const name = t(label.get(id) ?? id);
              return (
                <li key={id} className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-secondary/60">
                  <Checkbox
                    checked={shown}
                    disabled={id === ALWAYS_SHOWN}
                    onCheckedChange={(v) => onChange(setShown(prefs, id, !!v))}
                    aria-label={t("Show {name}", { name })}
                  />
                  <span className={cn("flex-1 text-sm", !shown && "text-muted-foreground")}>{name}</span>
                  <button
                    type="button"
                    onClick={() => onChange(togglePin(prefs, id))}
                    aria-pressed={pinned}
                    aria-label={pinned ? t("Unpin {name}", { name }) : t("Pin {name}", { name })}
                    title={pinned ? t("Unpin {name}", { name }) : t("Pin {name}", { name })}
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-background",
                      pinned ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {pinned ? <Pin className="h-4 w-4" /> : <PinOff className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    disabled={i === 0}
                    onClick={() => onChange(moveColumn(prefs, id, -1))}
                    aria-label={t("Move {name} up", { name })}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:opacity-30"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={i === columns.length - 1}
                    onClick={() => onChange(moveColumn(prefs, id, 1))}
                    aria-label={t("Move {name} down", { name })}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:opacity-30"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            onClick={() => onChange(DEFAULT_PREFS)}
            className="mt-1 w-full rounded-xl px-2 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
          >
            {t("Reset columns")}
          </button>
        </div>
      )}
    </div>
  );
}
