// Menu screen table columns (Clean design): which show, in what order, and
// which stay pinned at the left while the table scrolls sideways. Saved per
// device. A column nobody chose to show or hide is hidden when every dish
// leaves it empty (no station set, 0% tax on all, no photos).

export type MenuColumnId = "photo" | "name" | "category" | "station" | "price" | "tax" | "sale";

export const MENU_COLUMNS: { id: MenuColumnId; label: string; width: number; align?: "right" }[] = [
  { id: "photo", label: "Photo", width: 64 },
  { id: "name", label: "Item", width: 280 },
  { id: "category", label: "Category", width: 170 },
  { id: "station", label: "Station", width: 150 },
  { id: "price", label: "Price", width: 110, align: "right" },
  { id: "tax", label: "Tax", width: 80, align: "right" },
  { id: "sale", label: "On sale", width: 100 },
];

/** The item name always shows, so every row stays recognisable. */
export const ALWAYS_SHOWN: MenuColumnId = "name";

export interface ColumnPrefs {
  order: MenuColumnId[];
  /** Explicit choices only; a column missing here follows the empty rule. */
  visible: Partial<Record<MenuColumnId, boolean>>;
  pinned: MenuColumnId[];
}

export const DEFAULT_PREFS: ColumnPrefs = {
  order: MENU_COLUMNS.map((c) => c.id),
  visible: {},
  pinned: ["name"],
};

const IDS = new Set<string>(MENU_COLUMNS.map((c) => c.id));

/** Reads saved prefs, dropping unknown ids and adding columns added since. */
export function parsePrefs(raw: string | null): ColumnPrefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const v = JSON.parse(raw) as Partial<ColumnPrefs>;
    const order = (Array.isArray(v.order) ? v.order : []).filter((id): id is MenuColumnId => IDS.has(id));
    for (const c of MENU_COLUMNS) if (!order.includes(c.id)) order.push(c.id);
    const visible: ColumnPrefs["visible"] = {};
    for (const [k, b] of Object.entries(v.visible ?? {})) {
      if (IDS.has(k) && typeof b === "boolean") visible[k as MenuColumnId] = b;
    }
    const pinned = (Array.isArray(v.pinned) ? v.pinned : []).filter((id): id is MenuColumnId => IDS.has(id));
    return { order: [...new Set(order)], visible, pinned: [...new Set(pinned)] };
  } catch {
    return DEFAULT_PREFS;
  }
}

export interface ColumnData {
  hasStation: boolean;
  hasTax: boolean;
  hasPhoto: boolean;
  /** One category is picked, so every row shares it. */
  oneCategory: boolean;
  /** Staff who may only view the menu get no on/off switch. */
  canManage: boolean;
}

/** Whether a column shows by default when nobody has chosen. */
export function shownByDefault(id: MenuColumnId, d: ColumnData): boolean {
  if (id === "station") return d.hasStation;
  if (id === "tax") return d.hasTax;
  if (id === "photo") return d.hasPhoto;
  if (id === "category") return !d.oneCategory;
  if (id === "sale") return d.canManage;
  return true;
}

export function isShown(id: MenuColumnId, prefs: ColumnPrefs, d: ColumnData): boolean {
  if (id === ALWAYS_SHOWN) return true;
  if (id === "sale" && !d.canManage) return false;
  return prefs.visible[id] ?? shownByDefault(id, d);
}

/** The columns to draw: pinned first (in their order), each with its sticky left offset. */
export function layoutColumns(prefs: ColumnPrefs, d: ColumnData) {
  const byId = new Map(MENU_COLUMNS.map((c) => [c.id, c]));
  const shown = prefs.order.filter((id) => isShown(id, prefs, d));
  const pinned = shown.filter((id) => prefs.pinned.includes(id));
  const rest = shown.filter((id) => !prefs.pinned.includes(id));
  let left = 0;
  return [...pinned, ...rest].map((id) => {
    const col = byId.get(id)!;
    const isPinned = prefs.pinned.includes(id);
    const out = { ...col, pinned: isPinned, left: isPinned ? left : undefined };
    if (isPinned) left += col.width;
    return out;
  });
}

/** Moves a column one place up (-1) or down (+1) in the order. */
export function moveColumn(prefs: ColumnPrefs, id: MenuColumnId, dir: -1 | 1): ColumnPrefs {
  const order = [...prefs.order];
  const i = order.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return prefs;
  [order[i], order[j]] = [order[j], order[i]];
  return { ...prefs, order };
}

export function setShown(prefs: ColumnPrefs, id: MenuColumnId, shown: boolean): ColumnPrefs {
  if (id === ALWAYS_SHOWN) return prefs;
  return { ...prefs, visible: { ...prefs.visible, [id]: shown } };
}

export function togglePin(prefs: ColumnPrefs, id: MenuColumnId): ColumnPrefs {
  const pinned = prefs.pinned.includes(id) ? prefs.pinned.filter((p) => p !== id) : [...prefs.pinned, id];
  return { ...prefs, pinned };
}
