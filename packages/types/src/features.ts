// Feature visibility: a branch can hide the features it does not use so the
// staff screens only show what this outlet needs. Hiding is a display choice
// only. A hidden page still opens from a saved link, its data stays, and the
// API keeps working; it just leaves the menus, settings tabs and dashboard.
//
// Branches store the keys they HIDE (empty = everything shown), so features
// added later show up until someone hides them.

export type FeatureGroup = "sales" | "kitchen" | "people" | "business" | "admin" | "settings";

export interface FeatureDef {
  key: string;
  label: string;
  description: string;
  group: FeatureGroup;
  /** Staff page or settings tab this feature owns (hidden from menus and tabs). */
  href?: string;
}

export const FEATURE_GROUP_LABELS: Record<FeatureGroup, string> = {
  sales: "Sales",
  kitchen: "Kitchen and menu",
  people: "Customers and delivery",
  business: "Business",
  admin: "Admin",
  settings: "Settings pages and sections",
};

// The POS, Settings and the Settings > General, Staff, Roles, Security and
// Features tabs are never hideable, so there is always a way back.
export const FEATURES: readonly FeatureDef[] = [
  { key: "dashboard", label: "Dashboard", description: "Today's sales, orders and charts.", group: "sales", href: "/dashboard" },
  { key: "orders", label: "Orders", description: "Active and past orders list.", group: "sales", href: "/orders" },
  { key: "tables", label: "Tables", description: "Floor plan and table status. Table QR ordering and table picking in the POS keep working.", group: "sales", href: "/tables" },
  { key: "reservations", label: "Reservations", description: "Table bookings and the waitlist.", group: "sales", href: "/reservations" },

  { key: "menu", label: "Menu", description: "Items, categories and prices.", group: "kitchen", href: "/menu" },
  { key: "allergens", label: "Allergen information", description: "Allergen chart for the menu.", group: "kitchen", href: "/allergens" },
  { key: "kds", label: "Kitchen display", description: "Kitchen ticket screen. Kitchen ticket printing keeps working.", group: "kitchen", href: "/kds" },
  { key: "inventory", label: "Inventory", description: "Stock, purchases and food waste.", group: "kitchen", href: "/inventory" },

  { key: "customers", label: "Customers", description: "Customer list, dues and loyalty.", group: "people", href: "/customers" },
  { key: "delivery", label: "Delivery", description: "Delivery dispatch and riders. Delivery orders in the POS keep working.", group: "people", href: "/delivery" },
  { key: "myDeliveries", label: "My deliveries", description: "The rider's own delivery list.", group: "people", href: "/my-deliveries" },

  { key: "accounting", label: "Accounting", description: "Expenses and books.", group: "business", href: "/accounting" },
  { key: "reports", label: "Reports", description: "Sales and tax reports.", group: "business", href: "/reports" },
  { key: "marketing", label: "Marketing", description: "Campaigns, coupons and offers.", group: "business", href: "/marketing" },

  { key: "team", label: "Team", description: "Employees and payroll.", group: "admin", href: "/team" },
  { key: "attendance", label: "Attendance", description: "Clock in and out.", group: "admin", href: "/attendance" },
  { key: "operations", label: "Operations", description: "Checklists and maintenance.", group: "admin", href: "/operations" },

  { key: "settings.onlineOrders", label: "Online orders section", description: "Online order settings card on Settings > General.", group: "settings" },
  { key: "settings.reservationEmails", label: "Reservation emails section", description: "Booking email settings card on Settings > General.", group: "settings" },
  { key: "settings.printers", label: "Printer sections", description: "Bluetooth printer and printer check cards on Settings > General.", group: "settings" },
  { key: "settings.mobileApp", label: "Mobile app section", description: "Mobile app download card on Settings > General.", group: "settings" },
  { key: "settings.audit", label: "Audit log", description: "Settings tab.", group: "settings", href: "/settings/audit-log" },
  { key: "settings.backup", label: "Backup", description: "Settings tab.", group: "settings", href: "/settings/backup" },
  { key: "settings.updates", label: "Updates", description: "Settings tab.", group: "settings", href: "/settings/updates" },
  { key: "settings.sync", label: "Sync", description: "Settings tab.", group: "settings", href: "/settings/sync" },
  { key: "settings.devices", label: "Phones", description: "Settings tab.", group: "settings", href: "/settings/devices" },
  { key: "settings.customerScreen", label: "Customer screen", description: "Settings tab.", group: "settings", href: "/settings/customer-screen" },
  { key: "settings.buzzers", label: "Buzzers", description: "Settings tab.", group: "settings", href: "/settings/buzzers" },
  { key: "settings.simulator", label: "Simulator", description: "Settings tab.", group: "settings", href: "/simulator" },
  { key: "settings.integrations", label: "Integrations", description: "Settings tab.", group: "settings", href: "/settings/integrations" },
  { key: "settings.payments", label: "Payment gateways", description: "Settings tab.", group: "settings", href: "/settings/payment-gateways" },
  { key: "settings.apiKeys", label: "API keys", description: "Settings tab.", group: "settings", href: "/settings/api-keys" },
  { key: "settings.webhooks", label: "Webhooks", description: "Settings tab.", group: "settings", href: "/settings/webhooks" },
];

export const FEATURE_KEYS: readonly string[] = FEATURES.map((f) => f.key);

/**
 * Hiding a feature also hides the sections that only make sense with it
 * (e.g. reservation emails without reservations).
 */
export const FEATURE_IMPLIES: Readonly<Record<string, readonly string[]>> = {
  reservations: ["settings.reservationEmails"],
};

/** One tap for a small counter / QR outlet: POS, orders, menu, kitchen, QR. */
export const COUNTER_QR_PRESET: readonly string[] = [
  "reservations",
  "allergens",
  "inventory",
  "customers",
  "delivery",
  "myDeliveries",
  "accounting",
  "marketing",
  "team",
  "attendance",
  "operations",
  "settings.reservationEmails",
  "settings.sync",
  "settings.buzzers",
  "settings.simulator",
  "settings.integrations",
  "settings.payments",
  "settings.apiKeys",
  "settings.webhooks",
];

/** Keep only known keys, once each, in catalog order. */
export function normalizeHiddenFeatures(keys: readonly string[]): string[] {
  const set = new Set(keys);
  return FEATURE_KEYS.filter((k) => set.has(k));
}

/** Is `key` hidden, directly or because a feature it belongs to is hidden. */
export function isFeatureHidden(hidden: readonly string[] | null | undefined, key: string): boolean {
  if (!hidden || hidden.length === 0) return false;
  if (hidden.includes(key)) return true;
  return hidden.some((h) => FEATURE_IMPLIES[h]?.includes(key));
}

/** Feature that owns `href` (exact page or a sub-page of it), if any. */
export function featureForHref(href: string): FeatureDef | undefined {
  const path = href.split("?")[0];
  let best: FeatureDef | undefined;
  for (const f of FEATURES) {
    if (!f.href) continue;
    if (path === f.href || path.startsWith(`${f.href}/`)) {
      if (!best || f.href.length > (best.href?.length ?? 0)) best = f;
    }
  }
  return best;
}

/** False when the page at `href` belongs to a hidden feature. */
export function isHrefVisible(hidden: readonly string[] | null | undefined, href: string): boolean {
  const f = featureForHref(href);
  return !f || !isFeatureHidden(hidden, f.key);
}
