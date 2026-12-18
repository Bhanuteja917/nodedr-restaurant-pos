"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { featureForHref, type SessionUser } from "@nodedr-restaurant/types";
import { hasPermission } from "@/hooks/use-auth";
import { useFeatures } from "@/hooks/use-features";
import { useI18n } from "@/lib/i18n/context";
import { NAV_ITEMS } from "./nav-items";

// A page whose feature is off in Settings > Features still opens from a saved
// link; this note says so and offers the way back. Signing in lands on the
// dashboard, so when the dashboard is off staff go to their first shown page.
export function HiddenFeatureNotice({ user }: { user?: SessionUser }) {
  const { t } = useI18n();
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const { isHidden, showsHref } = useFeatures();
  const feature = featureForHref(pathname);
  const hidden = !!feature && isHidden(feature.key);

  const landing =
    hidden && pathname === "/dashboard"
      ? NAV_ITEMS.find(
          (i) => i.href !== "/dashboard" && (!i.permission || hasPermission(user, i.permission)) && showsHref(i.href),
        )?.href
      : undefined;

  useEffect(() => {
    if (landing) router.replace(landing);
  }, [landing, router]);

  if (!hidden || landing) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/60 px-4 py-2 text-sm text-muted-foreground">
      <span>{t("{name} is turned off for this branch, so it is not in the menu.", { name: t(feature.label) })}</span>
      {hasPermission(user, "settings.manage") && (
        <Link href="/settings/features" className="font-semibold text-primary hover:underline">
          {t("Turn it on in Settings > Features")}
        </Link>
      )}
    </div>
  );
}
