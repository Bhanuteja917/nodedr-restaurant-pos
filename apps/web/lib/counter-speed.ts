// Counter speed helpers (Clean counter): short item numbers for the
// keyboard, a per-device tally of what this counter sells most, and the
// pick behind "type and press Enter".

export interface QuickItem {
  id: string;
  name: string;
  isActive: boolean;
}

/** Item numbers 1, 2, 3… in menu order, counting only items on sale. */
export function quickCodes(items: readonly QuickItem[]): Map<string, number> {
  const codes = new Map<string, number>();
  let n = 0;
  for (const item of items) {
    if (!item.isActive) continue;
    n += 1;
    codes.set(item.id, n);
  }
  return codes;
}

export type Tally = Record<string, number>;

export function parseTally(raw: string | null): Tally {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as unknown;
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: Tally = {};
    for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
      if (typeof n === "number" && Number.isFinite(n) && n > 0) out[k] = n;
    }
    return out;
  } catch {
    return {};
  }
}

export function bumpTally(tally: Tally, id: string, by = 1): Tally {
  return { ...tally, [id]: (tally[id] ?? 0) + by };
}

/**
 * The items this counter sells most, most first; ties and items never sold
 * keep menu order, so a new counter still shows the start of the menu.
 */
export function popularFirst<T extends QuickItem>(items: readonly T[], tally: Tally, limit: number): T[] {
  return items
    .filter((i) => i.isActive)
    .map((item, index) => ({ item, index, n: tally[item.id] ?? 0 }))
    .sort((a, b) => b.n - a.n || a.index - b.index)
    .slice(0, limit)
    .map((x) => x.item);
}

/**
 * What Enter adds from the search box: "12" is item number 12, "12*3" or
 * "12x3" adds three, and words add the first item whose name matches
 * (names starting with the words come first).
 */
export function quickPick<T extends QuickItem>(
  items: readonly T[],
  codes: ReadonlyMap<string, number>,
  query: string,
): { item: T; quantity: number } | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const qty = /^(.*?)\s*[*x×]\s*(\d{1,2})$/.exec(q);
  const text = qty ? qty[1].trim() : q;
  const quantity = qty ? Math.max(1, Number(qty[2])) : 1;
  if (!text) return null;
  const onSale = items.filter((i) => i.isActive);
  if (/^\d+$/.test(text)) {
    const n = Number(text);
    const item = onSale.find((i) => codes.get(i.id) === n);
    return item ? { item, quantity } : null;
  }
  const starts = onSale.find((i) => i.name.toLowerCase().startsWith(text));
  const contains = starts ?? onSale.find((i) => i.name.toLowerCase().includes(text));
  return contains ? { item: contains, quantity } : null;
}
