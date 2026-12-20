"use client";

import { Languages, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n/context";
import { DEFAULT_LOCALE, LOCALES, LOCALE_LABELS, isLocale } from "@/lib/i18n/locales";
import type { MenuTranslation } from "@/lib/menu-i18n";
import { toast } from "@/lib/toast";

export type TranslationsDraft = Record<string, MenuTranslation>;

/** The draft as the API takes it: blank fields and languages dropped. */
export function cleanTranslations(draft: TranslationsDraft): TranslationsDraft {
  const out: TranslationsDraft = {};
  for (const [language, entry] of Object.entries(draft)) {
    const name = entry.name?.trim();
    const description = entry.description?.trim();
    if (name || description) out[language] = { ...(name ? { name } : {}), ...(description ? { description } : {}) };
  }
  return out;
}

/** A saved translations map as an editable draft (unknown shapes read as empty). */
export function draftFromTranslations(value: unknown): TranslationsDraft {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: TranslationsDraft = {};
  for (const [language, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!entry || typeof entry !== "object") continue;
    const { name, description } = entry as MenuTranslation;
    out[language] = {
      ...(typeof name === "string" ? { name } : {}),
      ...(typeof description === "string" ? { description } : {}),
    };
  }
  return out;
}

const selectClass =
  "h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Names of one dish or category in other languages. Guests and staff who pick a language see these;
 * a blank field shows the name as typed. "Fill in automatically" asks the server's AI key for a
 * suggestion, which the person checks before saving.
 */
export function TranslationsEditor({
  value,
  onChange,
  source,
  withDescription = false,
  idPrefix,
}: {
  value: TranslationsDraft;
  onChange: (next: TranslationsDraft) => void;
  /** The name (and description) as typed, shown as placeholders and sent for auto-translate. */
  source: { name: string; description?: string };
  withDescription?: boolean;
  idPrefix: string;
}) {
  const { t, locale } = useI18n();
  const languages = Object.keys(value);
  const available = LOCALES.filter((code) => code !== DEFAULT_LOCALE && !languages.includes(code));
  const suggested = locale !== DEFAULT_LOCALE && available.includes(locale) ? locale : available.includes("hi") ? "hi" : available[0];
  const [adding, setAdding] = useState<string>(suggested ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const label = (code: string) => (isLocale(code) ? LOCALE_LABELS[code] : code);

  const set = (code: string, field: keyof MenuTranslation, text: string) =>
    onChange({ ...value, [code]: { ...value[code], [field]: text } });

  const add = () => {
    const code = available.includes(adding as (typeof available)[number]) ? adding : suggested;
    if (!code) return;
    onChange({ ...value, [code]: {} });
    const next = available.filter((c) => c !== code);
    setAdding(next.includes("hi") ? "hi" : (next[0] ?? ""));
  };

  const remove = (code: string) => {
    const next = { ...value };
    delete next[code];
    onChange(next);
  };

  const autoFill = async (code: string) => {
    const name = source.name.trim();
    const description = withDescription ? (source.description ?? "").trim() : "";
    if (!name) return;
    setBusy(code);
    try {
      const texts = description ? [name, description] : [name];
      const result = await api.post<{ texts: string[] }>("/menu/translate", { language: code, texts });
      const entry = value[code] ?? {};
      onChange({
        ...value,
        [code]: {
          ...entry,
          name: entry.name?.trim() ? entry.name : (result.texts[0] ?? ""),
          ...(description ? { description: entry.description?.trim() ? entry.description : (result.texts[1] ?? "") } : {}),
        },
      });
      toast.success(t("Check the {language} names, then save.", { language: label(code) }));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t("Could not fill this in automatically. You can type the names yourself."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border p-3">
      <div>
        <p className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Languages className="h-4 w-4 text-muted-foreground" aria-hidden />
          {t("Names in other languages")}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {t("Guests and staff who pick that language see these names. Leave a field empty to show the name above.")}
        </p>
      </div>

      {languages.map((code) => (
        <div key={code} className="flex flex-col gap-2 rounded-lg bg-secondary/40 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-foreground">{label(code)}</span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy !== null || !source.name.trim()}
                onClick={() => void autoFill(code)}
              >
                {busy === code ? t("Translating…") : t("Fill in automatically")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t("Remove {language}", { language: label(code) })}
                onClick={() => remove(code)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <Input
            id={`${idPrefix}-${code}-name`}
            value={value[code]?.name ?? ""}
            onChange={(e) => set(code, "name", e.target.value)}
            placeholder={source.name}
            aria-label={t("Name in {language}", { language: label(code) })}
            lang={code}
            className="rounded-xl"
          />
          {withDescription && (
            <Textarea
              id={`${idPrefix}-${code}-description`}
              value={value[code]?.description ?? ""}
              onChange={(e) => set(code, "description", e.target.value)}
              placeholder={source.description?.trim() ? source.description : t("Optional")}
              aria-label={t("Description in {language}", { language: label(code) })}
              lang={code}
              rows={2}
              className="rounded-xl"
            />
          )}
        </div>
      ))}

      {available.length > 0 && (
        <div className="flex items-center gap-2">
          <select
            className={selectClass}
            value={adding}
            onChange={(e) => setAdding(e.target.value)}
            aria-label={t("Add a language")}
          >
            {available.map((code) => (
              <option key={code} value={code}>
                {LOCALE_LABELS[code]}
              </option>
            ))}
          </select>
          <Button type="button" variant="outline" size="sm" onClick={add}>
            {t("Add a language")}
          </Button>
        </div>
      )}
    </div>
  );
}
