// Names the restaurant typed in other languages for its dishes, categories and options.
// Stored on each record as translations: {"hi": {"name": "मसाला डोसा", "description": "…"}}.
// Every screen falls back to the name and description as typed when a language or field is blank.

export type MenuTranslation = { name?: string; description?: string };
export type MenuTranslations = Record<string, MenuTranslation | undefined>;

function entry(translations: unknown, locale: string): MenuTranslation | undefined {
  if (!translations || typeof translations !== "object" || Array.isArray(translations)) return undefined;
  const value = (translations as Record<string, unknown>)[locale];
  return value && typeof value === "object" ? (value as MenuTranslation) : undefined;
}

/** The name to show in this language, or the name as typed. */
export function localName(record: { name: string; translations?: unknown }, locale: string): string {
  const name = entry(record.translations, locale)?.name;
  return typeof name === "string" && name.trim() ? name.trim() : record.name;
}

/** The description to show in this language, or the description as typed. */
export function localDescription(
  record: { description?: string | null; translations?: unknown },
  locale: string,
): string | null | undefined {
  const description = entry(record.translations, locale)?.description;
  return typeof description === "string" && description.trim() ? description.trim() : record.description;
}

/**
 * A copy of a menu (or any part of one) with every name and description in this language.
 * Any object that has a string `name` and a `translations` map is switched; the name as typed is
 * kept in `originalName` so search can still find a dish by it. Ids, prices and everything else
 * are untouched, so orders still carry the same items.
 */
export function localizeMenu<T>(value: T, locale: string): T {
  if (Array.isArray(value)) return value.map((v) => localizeMenu(v, locale)) as T;
  if (!value || typeof value !== "object" || value instanceof Date) return value;
  const source = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(source)) {
    out[key] = key === "translations" ? child : localizeMenu(child, locale);
  }
  if (typeof source.name === "string" && "translations" in source) {
    const name = localName(source as { name: string; translations?: unknown }, locale);
    if (name !== source.name) {
      out.originalName = source.name;
      out.name = name;
    }
    if ("description" in source) {
      out.description = localDescription(source as { description?: string | null; translations?: unknown }, locale);
    }
  }
  return out as T;
}

/** Text a search box matches: the name shown and the name as typed. */
export function searchableName(record: { name: string; originalName?: string }): string {
  return record.originalName ? `${record.name} ${record.originalName}` : record.name;
}
