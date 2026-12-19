import type { CSSProperties } from "react";
import { isDarkTheme, themeTokens, type ThemeColors } from "@nodedr-restaurant/types";

// Settings > Appearance at run time. The theme's colours become CSS custom
// properties on an element (the page root for staff screens, the customer
// menu's own wrapper on guest pages). globals.css holds Clean light/dark as
// the defaults, so nothing changes until a theme is applied.

const LAST_KEY = "orderrestro.theme.last";
const DEVICE_KEY = "orderrestro.theme.device";

/** Inline style object for a theme, for a wrapper element (guest pages). */
export function themeStyle(t: ThemeColors | null | undefined): CSSProperties | undefined {
  if (!t) return undefined;
  return { ...themeTokens(t), colorScheme: isDarkTheme(t) ? "dark" : "light" } as CSSProperties;
}

/** Puts a theme's colours on the page root, and remembers it for the next load. */
export function applyThemeToRoot(t: ThemeColors) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  for (const [k, v] of Object.entries(themeTokens(t))) root.style.setProperty(k, v);
  root.style.colorScheme = isDarkTheme(t) ? "dark" : "light";
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify({ bg: t.bg, side: t.side, card: t.card, text: t.text, primary: t.primary }));
  } catch {
    /* storage blocked */
  }
}

/** The theme shown last time on this device, so a reload does not flash the default. */
export function lastTheme(): ThemeColors | null {
  try {
    const raw = localStorage.getItem(LAST_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<ThemeColors>;
    const ok = (["bg", "side", "card", "text", "primary"] as const).every(
      (k) => typeof v[k] === "string" && /^#[0-9a-fA-F]{6}$/.test(v[k] as string),
    );
    return ok ? (v as ThemeColors) : null;
  } catch {
    return null;
  }
}

/** Theme picked on this device (only used when the branch allows a pick per device). */
export function deviceThemeId(): string | null {
  try {
    return localStorage.getItem(DEVICE_KEY);
  } catch {
    return null;
  }
}

export function setDeviceThemeId(id: string | null) {
  try {
    if (id) localStorage.setItem(DEVICE_KEY, id);
    else localStorage.removeItem(DEVICE_KEY);
  } catch {
    /* storage blocked */
  }
  window.dispatchEvent(new Event("orderrestro-theme-device"));
}

/**
 * Guest pages: puts the branch's customer-menu theme on one element (the
 * phone menu's root), or takes it off again with null. Returns a function
 * that removes what it set.
 */
export function applyThemeToElement(el: HTMLElement | null, t: ThemeColors | null | undefined): () => void {
  if (!el || !t) return () => {};
  const tokens = themeTokens(t);
  for (const [k, v] of Object.entries(tokens)) el.style.setProperty(k, v);
  el.style.colorScheme = isDarkTheme(t) ? "dark" : "light";
  return () => {
    for (const k of Object.keys(tokens)) el.style.removeProperty(k);
    el.style.removeProperty("color-scheme");
  };
}
