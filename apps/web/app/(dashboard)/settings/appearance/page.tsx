"use client";

import {
  THEME_PRESETS,
  normalizeAppearance,
  onPrimary,
  themeReadable,
  type Appearance,
  type CustomTheme,
  type ThemeColors,
} from "@nodedr-restaurant/types";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { QueryError } from "@/components/ui/query-error";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useBranch } from "@/hooks/use-branch";
import { useSettings, useUpdateBranchSettings } from "@/hooks/use-settings";
import { useI18n } from "@/lib/i18n/context";
import { themeStyle } from "@/lib/theme-apply";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

type ColorKey = keyof ThemeColors;
const COLOR_FIELDS: { key: ColorKey; label: string }[] = [
  { key: "bg", label: "Background" },
  { key: "side", label: "Sidebar" },
  { key: "card", label: "Cards" },
  { key: "text", label: "Text" },
  { key: "primary", label: "Buttons" },
];

function newId(existing: CustomTheme[]) {
  let n = existing.length + 1;
  while (existing.some((c) => c.id === `c${n}`)) n += 1;
  return `c${n}`;
}

/** Small picture of a theme: sidebar strip, two lines of text, a button. */
function Swatch({ t }: { t: ThemeColors }) {
  return (
    <span aria-hidden className="flex h-20 w-full overflow-hidden rounded-xl ring-1 ring-border" style={{ background: t.bg }}>
      <span className="flex w-1/3 flex-col gap-1.5 p-2" style={{ background: t.side }}>
        <span className="h-1.5 w-3/4 rounded-full opacity-60" style={{ background: t.text }} />
        <span className="h-1.5 w-1/2 rounded-full opacity-30" style={{ background: t.text }} />
        <span className="h-1.5 w-2/3 rounded-full opacity-30" style={{ background: t.text }} />
      </span>
      <span className="flex flex-1 flex-col justify-between p-2">
        <span className="h-5 w-full rounded-md" style={{ background: t.card }} />
        <span className="h-4 w-10 self-end rounded-full" style={{ background: t.primary }} />
      </span>
    </span>
  );
}

const PREVIEW_ITEMS = [
  { name: "Masala Dosa", price: "110" },
  { name: "Vada Pav", price: "25" },
  { name: "Peri Peri Fries", price: "120" },
  { name: "Paneer Roll", price: "130" },
];

/** The customer phone menu in the theme being looked at. */
function CustomerPreview({ t, restaurant }: { t: ThemeColors | null; restaurant: string }) {
  const { t: translate } = useI18n();
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-medium text-muted-foreground">{translate("Customer menu preview")}</p>
      <div
        style={themeStyle(t)}
        className="mx-auto flex w-full max-w-[300px] flex-col overflow-hidden rounded-[32px] border border-border bg-background text-foreground shadow-sm"
      >
        <div className="flex flex-col gap-3 p-5">
          <div>
            <p className="text-base font-semibold">{restaurant}</p>
            <p className="text-xs text-muted-foreground">{translate("Menu")}</p>
          </div>
          <div className="rounded-full bg-muted px-4 py-2 text-sm text-muted-foreground">{translate("Search the menu")}</div>
          <div className="flex flex-col divide-y divide-border">
            {PREVIEW_ITEMS.map((p) => (
              <div key={p.name} className="flex items-center justify-between py-2.5">
                <span className="flex flex-col">
                  <span className="text-sm font-medium">{p.name}</span>
                  <span className="text-xs text-muted-foreground">₹{p.price}</span>
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-base">+</span>
              </div>
            ))}
          </div>
        </div>
        <div className="p-3">
          <div className="flex items-center justify-between rounded-full bg-primary px-4 py-3 text-sm font-medium text-primary-foreground">
            <span>{translate("2 items")}</span>
            <span>{translate("View order")}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// Settings > Appearance: pick one of six themes or make your own. Every
// staff screen and, unless switched off, the customer QR menu change at once.
export default function AppearanceSettingsPage() {
  const { t } = useI18n();
  const { branchId } = useBranch();
  const { data, isLoading, isError, error, refetch, isFetching } = useSettings(branchId);
  const update = useUpdateBranchSettings(branchId);
  const appearance = normalizeAppearance(data?.branch.appearance);
  const [draft, setDraft] = useState<CustomTheme | null>(null);

  const save = (next: Partial<Appearance>, message?: string) =>
    update.mutate(
      { appearance: { ...appearance, ...next } },
      {
        onSuccess: () => {
          if (message) toast.success(message);
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : t("Could not save")),
      },
    );

  const themes: (ThemeColors & { id: string; name: string; mood: string; custom: boolean })[] = [
    ...THEME_PRESETS.map((p) => ({ ...p, custom: false })),
    ...appearance.customThemes.map((c) => ({ ...c, mood: "Custom", custom: true })),
  ];
  const current = themes.find((x) => x.id === appearance.themeId) ?? themes[0];
  const previewed: ThemeColors = draft ?? current;
  const readable = draft ? themeReadable(draft) : null;

  const startCreate = () => {
    const base = THEME_PRESETS[2];
    setDraft({
      id: newId(appearance.customThemes),
      name: t("My theme"),
      bg: base.bg,
      side: base.side,
      card: base.card,
      text: base.text,
      primary: base.primary,
    });
  };

  const saveDraft = () => {
    if (!draft) return;
    const name = draft.name.trim() || t("My theme");
    const others = appearance.customThemes.filter((c) => c.id !== draft.id);
    save({ customThemes: [...others, { ...draft, name }], themeId: draft.id }, t("{name} saved and turned on", { name }));
    setDraft(null);
  };

  const removeCustom = (id: string, name: string) =>
    save(
      {
        customThemes: appearance.customThemes.filter((c) => c.id !== id),
        themeId: appearance.themeId === id ? "light" : appearance.themeId,
      },
      t("{name} removed", { name }),
    );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[28px] font-medium tracking-tight text-foreground">{t("Settings")}</h1>
        <p className="text-sm text-muted-foreground">{t("Restaurant, branch, and staff configuration")}</p>
      </div>

      <SettingsTabs />

      {isError ? (
        <QueryError error={error} what={t("the settings")} onRetry={() => void refetch()} retrying={isFetching} />
      ) : isLoading || !data ? (
        <Skeleton className="h-96 w-full rounded-2xl" />
      ) : (
        <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_320px]">
          <section className="flex flex-col gap-6" aria-labelledby="theme-heading">
            <div className="flex flex-col gap-1">
              <h2 id="theme-heading" className="text-lg font-medium text-foreground">{t("Theme")}</h2>
              <p className="text-sm text-muted-foreground">
                {t("Pick one, or make your own. Every screen changes at once: counter, kitchen, reports and the customer menu.")}
              </p>
            </div>

            <div role="radiogroup" aria-label={t("Theme")} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {themes.map((th) => {
                const on = !draft && th.id === current.id;
                return (
                  <div key={th.id} className="relative">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={on}
                      disabled={update.isPending}
                      onClick={() => {
                        setDraft(null);
                        if (th.id !== appearance.themeId) save({ themeId: th.id }, t("{name} turned on", { name: t(th.name) }));
                      }}
                      className={cn(
                        "flex w-full flex-col gap-2 rounded-2xl p-2 text-left ring-2 transition-shadow",
                        on ? "ring-foreground" : "ring-transparent hover:ring-border",
                      )}
                    >
                      <Swatch t={th} />
                      <span className="flex flex-col px-1 pb-1">
                        <span className="text-sm font-medium text-foreground">{th.custom ? th.name : t(th.name)}</span>
                        <span className="text-xs text-muted-foreground">{t(th.mood)}</span>
                      </span>
                    </button>
                    {th.custom && (
                      <button
                        type="button"
                        onClick={() => removeCustom(th.id, th.name)}
                        disabled={update.isPending}
                        aria-label={t("Remove {name}", { name: th.name })}
                        className="absolute top-3.5 right-3.5 flex h-7 w-7 items-center justify-center rounded-full bg-background/90 text-muted-foreground ring-1 ring-border hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
              {appearance.customThemes.length < 12 && (
                <button
                  type="button"
                  onClick={startCreate}
                  aria-pressed={!!draft}
                  className={cn(
                    "flex min-h-[132px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-input p-2 text-sm text-muted-foreground transition-colors hover:text-foreground",
                    draft && "border-foreground text-foreground",
                  )}
                >
                  <Plus className="h-5 w-5" />
                  {t("Create your own")}
                </button>
              )}
            </div>

            {draft ? (
              <div className="flex flex-col gap-5 rounded-2xl bg-muted p-5">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="flex min-w-[200px] flex-1 flex-col gap-1.5">
                    <Label htmlFor="theme-name">{t("Theme name")}</Label>
                    <Input
                      id="theme-name"
                      value={draft.name}
                      maxLength={40}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      className="bg-background"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-muted-foreground">{t("Start from")}</span>
                    {THEME_PRESETS.slice(0, 3).map((p) => (
                      <Button
                        key={p.id}
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setDraft({ ...draft, bg: p.bg, side: p.side, card: p.card, text: p.text, primary: p.primary })}
                      >
                        {t(p.name)}
                      </Button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {COLOR_FIELDS.map((f) => (
                    <label key={f.key} className="flex items-center gap-2.5 rounded-xl bg-background p-2.5">
                      <input
                        type="color"
                        value={draft[f.key]}
                        onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value.toUpperCase() })}
                        aria-label={t("{name} colour", { name: t(f.label) })}
                        className="h-9 w-9 shrink-0 cursor-pointer rounded-full border border-border bg-transparent p-0"
                      />
                      <span className="flex min-w-0 flex-col">
                        <span className="text-sm font-medium text-foreground">{t(f.label)}</span>
                        <span className="text-xs tabular-nums text-muted-foreground">{draft[f.key]}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <p className={cn("text-sm", readable?.text && readable.buttons ? "text-muted-foreground" : "text-destructive")} role="status">
                  {readable?.text && readable.buttons
                    ? t("Text and buttons are easy to read with these colours.")
                    : t("Some text may be hard to read. Try a darker text colour or a stronger button colour.")}
                </p>
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className="rounded-full px-4 py-2 text-sm font-medium"
                    style={{ background: draft.primary, color: onPrimary(draft.primary) }}
                  >
                    {t("Pay")}
                  </span>
                  <div className="flex-1" />
                  <Button type="button" variant="outline" onClick={() => setDraft(null)}>
                    {t("Cancel")}
                  </Button>
                  <Button type="button" onClick={saveDraft} disabled={update.isPending}>
                    {t("Save theme")}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-border rounded-2xl border border-border">
                {(
                  [
                    {
                      key: "autoDark",
                      title: "Switch to the dark version at night",
                      body: "Follows each device's light or dark setting.",
                    },
                    {
                      key: "customerMenu",
                      title: "Use this theme on the customer QR menu",
                      body: "Turn off to keep the customer menu in plain white.",
                    },
                    {
                      key: "perDevice",
                      title: "Each device can pick its own",
                      body: "The kitchen tablet can stay dark while the counter stays light. Pick it from the name at the bottom of the sidebar.",
                    },
                  ] as const
                ).map((o) => (
                  <div key={o.key} className="flex items-center justify-between gap-4 p-4">
                    <div className="flex flex-col gap-0.5">
                      <Label htmlFor={`appearance-${o.key}`} className="text-sm font-medium text-foreground">
                        {t(o.title)}
                      </Label>
                      <p className="text-sm text-muted-foreground">{t(o.body)}</p>
                    </div>
                    <Switch
                      id={`appearance-${o.key}`}
                      checked={appearance[o.key]}
                      disabled={update.isPending}
                      onCheckedChange={(v) => save({ [o.key]: v } as Partial<Appearance>)}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          <aside aria-label={t("Customer menu preview")}>
            <CustomerPreview
              t={appearance.customerMenu || draft ? previewed : null}
              restaurant={data.restaurant.name}
            />
          </aside>
        </div>
      )}
    </div>
  );
}
