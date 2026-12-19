"use client";

import { useI18n } from "@/lib/i18n/context";
import type { SessionUser } from "@nodedr-restaurant/types";
import { Menu, PanelLeftClose, PanelLeftOpen, SquarePen } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { EntityDialogHost } from "@/components/layout/entity-dialog-host";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { hasPermission } from "@/hooks/use-auth";
import { useBranch } from "@/hooks/use-branch";
import { useDisplaySettings } from "@/hooks/use-settings";
import { StaffCurrencyContext } from "@/hooks/use-staff-format";
import { cn } from "@/lib/utils";
import { BrandFooter } from "./brand-footer";
import { BranchSwitcher } from "./branch-switcher";
import { LanguageSwitcher } from "./language-switcher";
import { Logo } from "./logo";
import { DemoBanner } from "@/components/demo/demo-banner";
import { MobileBottomNav } from "./mobile-bottom-nav";
import { HiddenFeatureNotice } from "./hidden-feature-notice";
import { OpenOrdersList } from "./open-orders-list";
import { SidebarNav } from "./sidebar-nav";
import { UserMenu } from "./user-menu";

// The restaurant's own logo + name lead the sidebar header: this is
// white-label self-hosted software, so the operator's branding takes the
// prime spot. The OrderRestro product mark moves to a small credit line at the
// bottom (BrandFooter). Falls back to the product mark only until the
// restaurant sets its own logo/name under Settings.
function RestaurantBrand() {
  const { branchId, branches } = useBranch();
  const { data } = useDisplaySettings(branchId);
  const restaurant = data?.restaurant;
  const branchName = branches.length <= 1 ? data?.branch.name : undefined;

  return (
    <span className="flex min-w-0 flex-1 items-center gap-2">
      {restaurant?.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- uploaded asset served from the backend, not a Next-optimizable remote source
        <img src={restaurant.logoUrl} alt="" className="h-7 w-7 shrink-0 rounded-lg object-contain" />
      ) : null}
      <span className="flex min-w-0 flex-col">
        <span
          className="line-clamp-2 text-[15px] leading-tight font-semibold break-words text-sidebar-foreground"
          title={restaurant?.name ?? "OrderRestro"}
        >
          {restaurant?.name ?? "OrderRestro"}
        </span>
        {branchName && branchName !== restaurant?.name ? (
          <span className="truncate text-xs text-muted-foreground" title={branchName}>
            {branchName}
          </span>
        ) : null}
      </span>
    </span>
  );
}

function NewOrderLink({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const { t } = useI18n();
  return (
    <div className={cn("pb-2", collapsed ? "px-2" : "px-2.5")}>
      <Link
        href="/pos"
        onClick={onNavigate}
        title={collapsed ? t("New order") : undefined}
        aria-label={collapsed ? t("New order") : undefined}
        className={cn(
          "flex h-10 items-center gap-3 rounded-[10px] px-2.5 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent/70",
          collapsed && "justify-center px-0",
        )}
      >
        <SquarePen className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
        {!collapsed && t("New order")}
      </Link>
    </div>
  );
}

function SidebarBody({
  user,
  collapsed,
  onNavigate,
}: {
  user?: SessionUser;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const { branches } = useBranch();
  const canOrder = hasPermission(user, "orders.create");
  return (
    <>
      {/* Keep the switcher mounted when collapsed: unmounting its trigger
          while a portalled branch menu has focus loses that focus too. */}
      {branches.length > 1 && (
        <div className={cn("px-2.5 pb-2", collapsed && "hidden")}>
          <BranchSwitcher />
        </div>
      )}
      {canOrder && <NewOrderLink collapsed={collapsed} onNavigate={onNavigate} />}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-2">
        <SidebarNav user={user} collapsed={collapsed} onNavigate={onNavigate} />
        {!collapsed && <OpenOrdersList user={user} onNavigate={onNavigate} />}
      </div>
      <div className={cn("pb-1", collapsed ? "px-2" : "px-2.5")}>
        <UserMenu user={user} collapsed={collapsed} />
      </div>
      <BrandFooter collapsed={collapsed} />
    </>
  );
}

export function AppShell({
  user,
  children,
}: {
  user?: SessionUser;
  children: React.ReactNode;
}) {
  const { t: translate } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);
  // Desktop sidebar is open by default (Clean design). It never opens or closes
  // by itself: only the toggle changes it, and that choice is remembered per
  // browser. In the compact rail every icon is a normal link (name shown as a tooltip).
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    let v = false;
    try { v = localStorage.getItem("orderrestro.sidebar.collapsed") === "1"; } catch { /* storage blocked */ }
    const t = setTimeout(() => setCollapsed(v), 0);
    return () => clearTimeout(t);
  }, []);
  const toggle = () => setCollapsed((c) => { const n = !c; try { localStorage.setItem("orderrestro.sidebar.collapsed", n ? "1" : "0"); } catch { /* storage blocked */ } return n; });
  const { branchId: shellBranch } = useBranch();
  const { data: shellDisplay } = useDisplaySettings(shellBranch);
  const counterMode = shellDisplay?.branch.counterMode;

  return (
    <div className="flex h-dvh flex-col bg-background">
      <DemoBanner />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:ring-2 focus:ring-ring"
      >
        {translate("Skip to content")}
      </a>
      <StaffCurrencyContext.Provider value={shellDisplay?.restaurant.currency}>
      <div className="flex min-h-0 flex-1">
      {/* Desktop sidebar */}
      <aside
        id="app-sidebar"
        aria-label={translate("Main navigation")}
        className={`relative hidden shrink-0 transition-[width] duration-200 motion-reduce:transition-none lg:block ${collapsed ? "w-[4.5rem]" : "w-[260px]"}`}
      >
        <div className="absolute inset-0 flex flex-col bg-sidebar">
          <div className={cn("flex min-h-14 shrink-0 py-2 items-center gap-1", collapsed ? "justify-center px-2" : "pr-2 pl-5")}>
            {collapsed ? null : <RestaurantBrand />}
            <button
              type="button"
              onClick={toggle}
              aria-controls="app-sidebar"
              aria-expanded={!collapsed}
              aria-label={collapsed ? translate("Expand navigation") : translate("Collapse navigation")}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-muted-foreground hover:bg-sidebar-accent/70 focus-visible:outline-2 focus-visible:outline-ring"
            >
              {collapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" /> : <PanelLeftClose className="h-[18px] w-[18px]" />}
            </button>
          </div>
          <SidebarBody user={user} collapsed={collapsed} />
        </div>
      </aside>

      {/* Mobile drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="flex w-[280px] flex-col bg-sidebar p-0">
          <SheetTitle className="sr-only">{translate("Navigation")}</SheetTitle>
          <div className="flex min-h-14 shrink-0 py-2 items-center gap-2 px-5">
            <RestaurantBrand />
          </div>
          <SidebarBody user={user} collapsed={false} onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 bg-background px-3 sm:px-5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex h-9 w-9 items-center justify-center rounded-[10px] text-muted-foreground hover:bg-secondary lg:hidden"
            aria-label={translate("Open navigation")}
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="flex min-w-0 items-center gap-2 lg:hidden">
            <Logo />
            <span className="truncate text-sm font-semibold">{shellDisplay?.restaurant?.name ?? "OrderRestro"}</span>
          </span>
          <div className="flex-1" />
          {counterMode ? (
            <span className="hidden rounded-full border border-border px-3 py-1 text-xs text-muted-foreground sm:inline">
              {translate("Counter mode · pay first")}
            </span>
          ) : null}
          <LanguageSwitcher compact />
          <NotificationBell />
        </header>
        <main id="main-content" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-24 sm:px-6 sm:pb-24 lg:px-8 lg:pb-8"><HiddenFeatureNotice user={user} />{children}</main>
        <EntityDialogHost />
      </div>
      <MobileBottomNav user={user} onMore={() => setMobileOpen(true)} />
      </div>
      </StaffCurrencyContext.Provider>
    </div>
  );
}
