import { z } from "zod";

/**
 * App themes (Settings > Appearance). A theme is five colours; every other
 * colour the app uses (borders, muted text, hover fills, status colours) is
 * worked out from them, so a custom theme only asks for these five.
 */
export interface ThemeColors {
  /** Page background. */
  bg: string;
  /** Sidebar and soft panels. */
  side: string;
  /** Cards, tiles and inputs that sit on the page. */
  card: string;
  /** Main text. */
  text: string;
  /** Buttons and the selected state. */
  primary: string;
}

export interface ThemePreset extends ThemeColors {
  id: string;
  name: string;
  mood: string;
  /** The preset used at night when "Switch to the dark version at night" is on. */
  darkId: string;
}

export const THEME_PRESETS: readonly ThemePreset[] = [
  { id: "light", name: "Clean light", mood: "Default", darkId: "dark", bg: "#FFFFFF", side: "#F9F9F9", card: "#F4F4F4", text: "#0D0D0D", primary: "#0D0D0D" },
  { id: "dark", name: "Clean dark", mood: "Night", darkId: "dark", bg: "#212121", side: "#171717", card: "#2C2C2C", text: "#ECECEC", primary: "#ECECEC" },
  { id: "saffron", name: "Saffron", mood: "Warm", darkId: "night", bg: "#FFFBF5", side: "#F6EFE4", card: "#F7EEDF", text: "#1A1612", primary: "#B8400B" },
  { id: "leaf", name: "Leaf", mood: "Fresh", darkId: "dark", bg: "#F7FAF8", side: "#EDF3EF", card: "#E7F0EA", text: "#12201A", primary: "#0F6E56" },
  { id: "ocean", name: "Ocean", mood: "Cool", darkId: "dark", bg: "#F7F9FC", side: "#EDF1F7", card: "#E8EDF6", text: "#0F1B2D", primary: "#2348C8" },
  { id: "night", name: "Night saffron", mood: "Dark, warm", darkId: "night", bg: "#16130F", side: "#0E0C0A", card: "#241F19", text: "#F5EFE6", primary: "#F2A007" },
];

export const DEFAULT_THEME_ID = "light";

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #1A2B3C");

export const customThemeSchema = z.object({
  id: z.string().regex(/^c[a-z0-9]{1,24}$/),
  name: z.string().trim().min(1).max(40),
  bg: hex,
  side: hex,
  card: hex,
  text: hex,
  primary: hex,
});
export type CustomTheme = z.infer<typeof customThemeSchema>;

export const appearanceSchema = z.object({
  /** A preset id or a custom theme id. */
  themeId: z.string().max(32),
  customThemes: z.array(customThemeSchema).max(12),
  /** Use the dark version when the device is set to dark mode. */
  autoDark: z.boolean(),
  /** Theme the customer QR menu too (off = plain Clean light). */
  customerMenu: z.boolean(),
  /** Each device may pick its own theme (stored on that device). */
  perDevice: z.boolean(),
});
export type Appearance = z.infer<typeof appearanceSchema>;

export const DEFAULT_APPEARANCE: Appearance = {
  themeId: DEFAULT_THEME_ID,
  customThemes: [],
  autoDark: true,
  customerMenu: true,
  perDevice: false,
};

/** Fills in anything missing from a stored value (older rows, null). */
export function normalizeAppearance(value: unknown): Appearance {
  const parsed = appearanceSchema.partial().safeParse(value ?? {});
  const v = parsed.success ? parsed.data : {};
  return { ...DEFAULT_APPEARANCE, ...v, customThemes: v.customThemes ?? [] };
}

export function findTheme(id: string | null | undefined, custom: readonly CustomTheme[] = []): ThemeColors & { id: string; name: string } {
  return (
    THEME_PRESETS.find((t) => t.id === id) ??
    custom.find((t) => t.id === id) ??
    THEME_PRESETS[0]
  );
}

/** The theme to show, given the device's dark-mode setting. */
export function resolveTheme(
  appearance: Appearance,
  opts: { deviceDark?: boolean; deviceThemeId?: string | null } = {},
) {
  const id = appearance.perDevice && opts.deviceThemeId ? opts.deviceThemeId : appearance.themeId;
  const picked = findTheme(id, appearance.customThemes);
  if (appearance.autoDark && opts.deviceDark && !isDarkTheme(picked)) {
    const preset = THEME_PRESETS.find((t) => t.id === picked.id);
    return findTheme(preset?.darkId ?? "dark");
  }
  return picked;
}

/** The colours for the customer phone menu, or null for plain Clean light. */
export function customerMenuTheme(value: unknown): ThemeColors | null {
  const a = normalizeAppearance(value);
  if (!a.customerMenu) return null;
  const t = findTheme(a.themeId, a.customThemes);
  if (t.id === DEFAULT_THEME_ID) return null;
  return { bg: t.bg, side: t.side, card: t.card, text: t.text, primary: t.primary };
}

function channel(v: number) {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/** WCAG relative luminance of a #RRGGBB colour. */
export function luminance(color: string): number {
  const h = color.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return 0;
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function isDarkTheme(t: Pick<ThemeColors, "bg">): boolean {
  return luminance(t.bg) < 0.2;
}

/** Text colour on top of the button colour. */
export function onPrimary(primary: string): string {
  return contrastRatio(primary, "#0D0D0D") >= contrastRatio(primary, "#FFFFFF") ? "#0D0D0D" : "#FFFFFF";
}

/** Whether text and buttons are easy to read (WCAG AA, 4.5:1). */
export function themeReadable(t: ThemeColors): { text: boolean; buttons: boolean } {
  return {
    text: contrastRatio(t.text, t.bg) >= 4.5,
    buttons: contrastRatio(onPrimary(t.primary), t.primary) >= 4.5,
  };
}

/** Mix two #RRGGBB colours; amount is the share of `a` (0..1). */
export function mixColors(a: string, b: string, amount: number): string {
  const pa = a.replace("#", "");
  const pb = b.replace("#", "");
  const out = [0, 2, 4].map((i) => {
    const va = parseInt(pa.slice(i, i + 2), 16);
    const vb = parseInt(pb.slice(i, i + 2), 16);
    return Math.round(va * amount + vb * (1 - amount))
      .toString(16)
      .padStart(2, "0");
  });
  return `#${out.join("")}`.toUpperCase();
}

/**
 * Every CSS custom property the app reads, from a theme's five colours.
 * Status colours come in a light and a dark set so they stay readable.
 */
export function themeTokens(t: ThemeColors): Record<string, string> {
  const dark = isDarkTheme(t);
  const fg = onPrimary(t.primary);
  const border = mixColors(t.text, t.bg, dark ? 0.16 : 0.1);
  const status = dark
    ? { destructive: "#FF8A8A", success: "#5BC69A", warning: "#F2BA62", info: "#80B4FF" }
    : { destructive: "#C2410C", success: "#16794C", warning: "#A65C00", info: "#2863B8" };
  return {
    "--background": t.bg,
    "--foreground": t.text,
    "--card": t.bg,
    "--card-foreground": t.text,
    "--popover": dark ? t.card : t.bg,
    "--popover-foreground": t.text,
    "--primary": t.primary,
    "--primary-hover": mixColors(t.primary, t.bg, 0.86),
    "--primary-foreground": fg,
    "--secondary": t.card,
    "--secondary-foreground": t.text,
    "--muted": t.card,
    "--muted-foreground": mixColors(t.text, t.bg, dark ? 0.68 : 0.64),
    "--accent": mixColors(t.text, t.bg, dark ? 0.1 : 0.06),
    "--accent-foreground": t.text,
    "--destructive": status.destructive,
    "--destructive-foreground": dark ? "#0D0D0D" : "#FFFFFF",
    "--success": status.success,
    "--warning": status.warning,
    "--info": status.info,
    "--border": border,
    "--input": mixColors(t.text, t.bg, dark ? 0.24 : 0.16),
    "--ring": dark ? "#80B4FF" : "#3C82F6",
    "--chart-1": t.primary === t.text ? (dark ? "#ECECEC" : "#0D0D0D") : t.primary,
    "--chart-2": status.success,
    "--chart-3": status.warning,
    "--chart-4": status.info,
    "--chart-5": mixColors(t.text, t.bg, 0.45),
    "--sidebar": t.side,
    "--sidebar-foreground": t.text,
    "--sidebar-primary": t.primary,
    "--sidebar-primary-foreground": fg,
    "--sidebar-accent": mixColors(t.text, t.side, dark ? 0.12 : 0.07),
    "--sidebar-accent-foreground": t.text,
    "--sidebar-border": t.side,
    "--sidebar-ring": dark ? "#80B4FF" : "#3C82F6",
  };
}
