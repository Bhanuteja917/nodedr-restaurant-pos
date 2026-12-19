"use client";

import { normalizeAppearance, resolveTheme, type Appearance } from "@nodedr-restaurant/types";
import { useSyncExternalStore } from "react";
import { useBranch } from "@/hooks/use-branch";
import { useDisplaySettings } from "@/hooks/use-settings";
import { deviceThemeId } from "@/lib/theme-apply";

// Settings > Appearance for the current branch, plus what this device adds:
// its dark-mode setting and, when the branch allows it, its own theme pick.

function subscribeDark(cb: () => void) {
  const q = window.matchMedia("(prefers-color-scheme: dark)");
  q.addEventListener("change", cb);
  return () => q.removeEventListener("change", cb);
}
const darkNow = () => window.matchMedia("(prefers-color-scheme: dark)").matches;

function subscribeDevice(cb: () => void) {
  window.addEventListener("orderrestro-theme-device", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("orderrestro-theme-device", cb);
    window.removeEventListener("storage", cb);
  };
}

export function useDeviceDark() {
  return useSyncExternalStore(subscribeDark, darkNow, () => false);
}

export function useDeviceThemeId() {
  return useSyncExternalStore(subscribeDevice, deviceThemeId, () => null);
}

export function useAppearance(): { appearance: Appearance; loaded: boolean } {
  const { branchId } = useBranch();
  const { data } = useDisplaySettings(branchId);
  return { appearance: normalizeAppearance(data?.branch.appearance), loaded: !!data };
}

/** The theme every staff screen on this device shows right now. */
export function useActiveTheme() {
  const { appearance, loaded } = useAppearance();
  const deviceDark = useDeviceDark();
  const deviceId = useDeviceThemeId();
  return { theme: resolveTheme(appearance, { deviceDark, deviceThemeId: deviceId }), appearance, loaded };
}
