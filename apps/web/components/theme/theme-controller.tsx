"use client";

import { isDarkTheme } from "@nodedr-restaurant/types";
import { useTheme } from "next-themes";
import { useEffect, useLayoutEffect } from "react";
import { useActiveTheme } from "@/hooks/use-appearance";
import { applyThemeToRoot, lastTheme } from "@/lib/theme-apply";

// Mounted once for the signed-in app. Paints the theme this device showed
// last straight away (no flash of the default on reload), then the branch's
// current theme once settings load, and keeps next-themes' light/dark class in
// step so `dark:` styles match the theme.
export function ThemeController() {
  const { theme, loaded } = useActiveTheme();
  const { setTheme } = useTheme();

  useLayoutEffect(() => {
    const last = lastTheme();
    if (last) applyThemeToRoot(last);
  }, []);

  const key = [theme.bg, theme.side, theme.card, theme.text, theme.primary].join(",");
  useEffect(() => {
    if (!loaded) return;
    const [bg, side, card, text, primary] = key.split(",");
    const colors = { bg, side, card, text, primary };
    applyThemeToRoot(colors);
    setTheme(isDarkTheme(colors) ? "dark" : "light");
  }, [loaded, key, setTheme]);

  return null;
}
