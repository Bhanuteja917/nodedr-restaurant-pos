"use client";

import { useStaffFormat } from "@/hooks/use-staff-format";
import { useI18n } from "@/lib/i18n/context";
import { THEME_PRESETS, type SessionUser } from "@nodedr-restaurant/types";
import { LogOut, Palette, Server, Trash2 } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DeleteAccountDialog } from "@/components/layout/delete-account-dialog";
import { hasPermission, useLogout } from "@/hooks/use-auth";
import { useAppearance, useDeviceThemeId } from "@/hooks/use-appearance";
import { changeServer, isNativeApp } from "@/lib/native";
import { setDeviceThemeId } from "@/lib/theme-apply";
import { cn } from "@/lib/utils";

function initials(name?: string) {
  if (!name) return "?";
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

// Clean sidebar footer: the signed-in person, with sign-out and, when the
// branch lets each device pick its own theme, that pick.
export function UserMenu({ user, collapsed = false }: { user?: SessionUser; collapsed?: boolean }) {
  const fmt = useStaffFormat();
  const { t } = useI18n();
  const logout = useLogout();
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const { appearance } = useAppearance();
  const deviceId = useDeviceThemeId();
  const themes = [...THEME_PRESETS, ...appearance.customThemes];

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            "flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left hover:bg-sidebar-accent/70",
            collapsed && "justify-center px-0",
          )}
          aria-label={collapsed ? user?.name : undefined}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
            {initials(user?.name)}
          </span>
          {!collapsed && (
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-sidebar-foreground">{user?.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{fmt.role(user?.roleName)}</span>
            </span>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="top" className="w-60">
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              <p className="text-sm font-medium">{user?.name}</p>
              <p className="text-xs font-normal text-muted-foreground">{fmt.role(user?.roleName)}</p>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          {appearance.perDevice && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                  {t("Theme on this device")}
                </DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={deviceId ?? ""}
                  onValueChange={(v) => setDeviceThemeId(v ? String(v) : null)}
                >
                  <DropdownMenuRadioItem value="">{t("Same as the shop")}</DropdownMenuRadioItem>
                  {themes.map((th) => (
                    <DropdownMenuRadioItem key={th.id} value={th.id}>
                      <span
                        aria-hidden
                        className="h-3.5 w-3.5 rounded-full ring-1 ring-border"
                        style={{ background: th.primary }}
                      />
                      {t(th.name)}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuGroup>
            </>
          )}
          <DropdownMenuSeparator />
          {hasPermission(user, "settings.manage") && (
            <DropdownMenuItem onClick={() => router.push("/settings/appearance")}>
              <Palette className="h-4 w-4" />
              {t("Appearance")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={() => logout.mutate(undefined, { onSuccess: () => router.push("/login") })}
          >
            <LogOut className="h-4 w-4" />
            {t("Sign out")}
          </DropdownMenuItem>
          {isNativeApp() && (
            <DropdownMenuItem
              onClick={() => logout.mutate(undefined, { onSuccess: () => changeServer() })}
            >
              <Server className="h-4 w-4" />
              {t("Change server")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => setDeleting(true)} className="text-destructive">
            <Trash2 className="h-4 w-4" />
            {t("Delete my account")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DeleteAccountDialog open={deleting} onOpenChange={setDeleting} />
    </>
  );
}
