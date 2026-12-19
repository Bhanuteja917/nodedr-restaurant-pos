"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, MoreHorizontal } from "lucide-react";
import { useState } from "react";
import type { SessionUser } from "@nodedr-restaurant/types";
import { hasPermission } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/context";
import { useNavBadges } from "@/hooks/use-nav-badges";
import { useFeatures } from "@/hooks/use-features";
import { NavDot } from "./nav-dot";
import { NAV_ITEMS, type NavItem } from "./nav-items";

// Clean sidebar: the seven screens used all day in one short list, the rest
// folded under "More" so the list stays calm. "More" opens by itself when the
// current page is one of its screens.
const MAIN_ORDER = ["/dashboard", "/pos", "/orders", "/menu", "/tables", "/reports", "/settings"];

function NavLink({
  item,
  active,
  collapsed,
  dot,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  dot: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useI18n();
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      title={collapsed ? t(item.labelKey) : undefined}
      aria-label={collapsed ? t(item.labelKey) : undefined}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex h-9 items-center gap-3 rounded-[10px] px-2.5 text-sm text-sidebar-foreground transition-colors",
        collapsed && "justify-center px-0",
        active ? "bg-sidebar-accent font-medium" : "hover:bg-sidebar-accent/70",
      )}
    >
      <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
      {!collapsed && <span className="truncate">{t(item.labelKey)}</span>}
      {dot && !active ? <NavDot /> : null}
    </Link>
  );
}

export function SidebarNav({
  user,
  onNavigate,
  collapsed = false,
}: {
  user?: SessionUser;
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  const pathname = usePathname();
  const { t } = useI18n();
  const badges = useNavBadges();
  const { showsHref } = useFeatures();
  const [moreOpen, setMoreOpen] = useState(false);

  const allowed = NAV_ITEMS.filter(
    (item) => (!item.permission || hasPermission(user, item.permission)) && showsHref(item.href),
  );
  const main = allowed
    .filter((i) => i.main)
    .sort((a, b) => MAIN_ORDER.indexOf(a.href) - MAIN_ORDER.indexOf(b.href));
  const more = allowed.filter((i) => !i.main);
  const isActive = (href: string) => !!pathname?.startsWith(href);
  const moreActive = more.some((i) => isActive(i.href));
  const moreDot = more.some((i) => badges.nav[i.href] && !isActive(i.href));
  const showMore = moreOpen || moreActive;

  return (
    <nav aria-label={t("Main navigation")} className={cn("flex flex-col gap-0.5", collapsed ? "px-2" : "px-2.5")}>
      {main.map((item) => (
        <NavLink
          key={item.href}
          item={item}
          active={isActive(item.href)}
          collapsed={collapsed}
          dot={!!badges.nav[item.href]}
          onNavigate={onNavigate}
        />
      ))}
      {more.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setMoreOpen((o) => !o)}
            aria-expanded={showMore}
            title={collapsed ? t("More") : undefined}
            aria-label={collapsed ? t("More") : undefined}
            className={cn(
              "relative flex h-9 items-center gap-3 rounded-[10px] px-2.5 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent/70",
              collapsed && "justify-center px-0",
            )}
          >
            <MoreHorizontal className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
            {!collapsed && (
              <>
                <span className="flex-1 text-left">{t("More")}</span>
                <ChevronRight className={cn("h-4 w-4 transition-transform", showMore && "rotate-90")} />
              </>
            )}
            {moreDot && !showMore ? <NavDot /> : null}
          </button>
          {showMore &&
            more.map((item) => (
              <NavLink
                key={item.href}
                item={item}
                active={isActive(item.href)}
                collapsed={collapsed}
                dot={!!badges.nav[item.href]}
                onNavigate={onNavigate}
              />
            ))}
        </>
      )}
    </nav>
  );
}
