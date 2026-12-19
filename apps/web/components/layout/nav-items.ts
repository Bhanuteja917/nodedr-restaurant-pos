import {
  CalendarClock,
  Clock,
  Bike,
  Truck,
  Users,
  Landmark,
  BarChart3,
  Megaphone,
  Wrench,
  ChefHat,
  Home,
  ListOrdered,
  MonitorSmartphone,
  QrCode,
  ClipboardList,
  Package,
  Settings,
  ShoppingCart,
  UsersRound,
  UtensilsCrossed,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  labelKey: string;
  href: string;
  icon: LucideIcon;
  permission?: string;
  /** Clean sidebar: shown in the short main list; the rest sit under "More". */
  main?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { labelKey: "Home", href: "/dashboard", icon: Home, permission: "dashboard.sales.view", main: true },
  { labelKey: "Counter", href: "/pos", icon: MonitorSmartphone, permission: "orders.create", main: true },
  { labelKey: "nav.orders", href: "/orders", icon: ListOrdered, permission: "orders.create", main: true },
  { labelKey: "Tables and QR", href: "/tables", icon: QrCode, permission: "tables.view", main: true },
  {
    labelKey: "nav.reservations",
    href: "/reservations",
    icon: CalendarClock,
    permission: "reservations.manage",
  },
  { labelKey: "Allergen information", href: "/allergens", icon: ClipboardList, permission: "allergens.view" },
  { labelKey: "nav.menu", href: "/menu", icon: UtensilsCrossed, permission: "menu.view", main: true },
  { labelKey: "nav.kds", href: "/kds", icon: ChefHat, permission: "kds.manage" },
  { labelKey: "nav.customers", href: "/customers", icon: UsersRound, permission: "customers.manage" },
  { labelKey: "nav.inventory", href: "/inventory", icon: Package, permission: "journal.manage" },
  { labelKey: "nav.myDeliveries", href: "/my-deliveries", icon: Bike, permission: "delivery.rider" },
  { labelKey: "nav.delivery", href: "/delivery", icon: Truck, permission: "delivery.manage" },
  { labelKey: "nav.team", href: "/team", icon: Users, permission: "staff.manage" },
  { labelKey: "nav.accounting", href: "/accounting", icon: Landmark, permission: "expenses.submit" },
  { labelKey: "nav.reports", href: "/reports", icon: BarChart3, permission: "reports.access", main: true },
  { labelKey: "nav.marketing", href: "/marketing", icon: Megaphone, permission: "marketing.manage" },
  { labelKey: "nav.operations", href: "/operations", icon: Wrench, permission: "operations.manage" },
  { labelKey: "nav.attendance", href: "/attendance", icon: Clock },
  { labelKey: "nav.settings", href: "/settings", icon: Settings, permission: "settings.manage", main: true },
];

export interface NavGroup {
  id: string;
  labelKey: string;
  icon: LucideIcon;
  hrefs: string[];
}

/** Sidebar sections. Dashboard stays on top by itself; each group opens and closes from its heading. */
export const NAV_GROUPS: NavGroup[] = [
  { id: "sales", labelKey: "nav.group.sales", icon: ShoppingCart, hrefs: ["/pos", "/orders", "/tables", "/reservations"] },
  { id: "kitchen", labelKey: "nav.group.kitchen", icon: ChefHat, hrefs: ["/menu", "/allergens", "/kds", "/inventory"] },
  { id: "people", labelKey: "nav.group.people", icon: UsersRound, hrefs: ["/customers", "/delivery", "/my-deliveries"] },
  { id: "business", labelKey: "nav.group.business", icon: Landmark, hrefs: ["/accounting", "/reports", "/marketing"] },
  { id: "admin", labelKey: "nav.group.admin", icon: Settings, hrefs: ["/team", "/attendance", "/operations", "/settings"] },
];
