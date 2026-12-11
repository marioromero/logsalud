import { computed, reactive, ref, watch, type CSSProperties } from "vue";
import { useTheme, type ThemeName } from "./useTheme";

export const DEFAULT_BRAND = {
  primary: "#396c91",
  secondary: "#a94f39",
} as const;

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface BrandTokens {
  brandPrimary: string;
  brandSecondary: string;
  primary: string;
  secondary: string;
  primarySoft: string;
  secondarySoft: string;
  primaryLine: string;
  secondaryLine: string;
  primaryInk: string;
  secondaryInk: string;
  focus: string;
  surface: string;
  canvas: string;
  ink: string;
  muted: string;
  border: string;
}

export interface ThemePreview {
  theme: ThemeName;
  tokens: BrandTokens;
  primaryContrast: number;
  borderContrast: number;
  style: CSSProperties;
}

const HEX = /^#[0-9a-f]{6}$/i;

export function isHexColor(value: string): boolean {
  return HEX.test(value.trim());
}

export function normalizeHex(value: string): string | null {
  const trimmed = value.trim();
  return HEX.test(trimmed) ? trimmed.toLowerCase() : null;
}

function parseHex(value: string): Rgb {
  const hex = value.replace("#", "");
  return {
    r: Number.parseInt(hex.slice(0, 2), 16),
    g: Number.parseInt(hex.slice(2, 4), 16),
    b: Number.parseInt(hex.slice(4, 6), 16),
  };
}

function toHex({ r, g, b }: Rgb): string {
  const channel = (value: number): string =>
    Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, "0");
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

function linear(channel: number): number {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(color: string): number {
  const { r, g, b } = parseHex(color);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

export function contrastRatio(first: string, second: string): number {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

function mix(from: string, to: string, amount: number): string {
  const a = parseHex(from);
  const b = parseHex(to);
  return toHex({
    r: a.r + (b.r - a.r) * amount,
    g: a.g + (b.g - a.g) * amount,
    b: a.b + (b.b - a.b) * amount,
  });
}

function readable(color: string, background: string, target: number): string {
  if (contrastRatio(color, background) >= target) {
    return color;
  }
  const direction = relativeLuminance(background) < 0.5 ? "#ffffff" : "#000000";
  for (let step = 1; step <= 40; step += 1) {
    const candidate = mix(color, direction, step / 40);
    if (contrastRatio(candidate, background) >= target) {
      return candidate;
    }
  }
  return direction;
}

function foregroundFor(background: string): string {
  const white = contrastRatio("#ffffff", background);
  const black = contrastRatio("#000000", background);
  return white >= black ? "#ffffff" : "#000000";
}

export function deriveBrand(
  input: { primary: string; secondary: string },
  theme: ThemeName,
): BrandTokens {
  const brandPrimary = normalizeHex(input.primary) ?? DEFAULT_BRAND.primary;
  const brandSecondary = normalizeHex(input.secondary) ?? DEFAULT_BRAND.secondary;
  const surface = theme === "dark" ? "#162330" : "#ffffff";
  const canvas = theme === "dark" ? "#101922" : "#f6f8fa";
  const ink = theme === "dark" ? "#f0f5fa" : "#1f2937";
  const muted = theme === "dark" ? "#b3c2d0" : "#526174";
  const border = theme === "dark" ? "#334659" : "#d5dce3";

  return {
    brandPrimary,
    brandSecondary,
    primary: readable(brandPrimary, surface, 4.5),
    secondary: readable(brandSecondary, surface, 4.5),
    primarySoft: `color-mix(in srgb, ${brandPrimary} 14%, transparent)`,
    secondarySoft: `color-mix(in srgb, ${brandSecondary} 14%, transparent)`,
    primaryLine: readable(brandPrimary, surface, 3),
    secondaryLine: readable(brandSecondary, surface, 3),
    primaryInk: foregroundFor(brandPrimary),
    secondaryInk: foregroundFor(brandSecondary),
    focus: readable(brandPrimary, surface, 3),
    surface,
    canvas,
    ink,
    muted,
    border,
  };
}

function previewStyle(tokens: BrandTokens): CSSProperties {
  return {
    "--ls-brand-primary": tokens.brandPrimary,
    "--ls-brand-secondary": tokens.brandSecondary,
    "--ls-primary": tokens.primary,
    "--ls-secondary": tokens.secondary,
    "--ls-primary-soft": tokens.primarySoft,
    "--ls-secondary-soft": tokens.secondarySoft,
    "--ls-primary-line": tokens.primaryLine,
    "--ls-secondary-line": tokens.secondaryLine,
    "--ls-primary-ink": tokens.primaryInk,
    "--ls-secondary-ink": tokens.secondaryInk,
    "--ls-focus": tokens.focus,
    "--ls-surface": tokens.surface,
    "--ls-canvas": tokens.canvas,
    "--ls-ink": tokens.ink,
    "--ls-muted": tokens.muted,
    "--ls-border": tokens.border,
    colorScheme: tokens.surface === "#162330" ? "dark" : "light",
  } as CSSProperties;
}

const input = reactive({
  primary: DEFAULT_BRAND.primary,
  secondary: DEFAULT_BRAND.secondary,
});
const errors = reactive({ primary: "", secondary: "" });
const applied = ref<{ primary: string; secondary: string } | null>(null);
const { theme } = useTheme();

function paint(): void {
  if (!applied.value) {
    return;
  }
  const tokens = deriveBrand(applied.value, theme.value);
  const root = document.documentElement.style;
  root.setProperty("--ls-brand-primary", tokens.brandPrimary);
  root.setProperty("--ls-brand-secondary", tokens.brandSecondary);
  root.setProperty("--ls-primary", tokens.primary);
  root.setProperty("--ls-secondary", tokens.secondary);
  root.setProperty("--ls-primary-soft", tokens.primarySoft);
  root.setProperty("--ls-secondary-soft", tokens.secondarySoft);
  root.setProperty("--ls-primary-line", tokens.primaryLine);
  root.setProperty("--ls-secondary-line", tokens.secondaryLine);
  root.setProperty("--ls-primary-ink", tokens.primaryInk);
  root.setProperty("--ls-secondary-ink", tokens.secondaryInk);
  root.setProperty("--ls-focus", tokens.focus);
}

function clearApplied(): void {
  const root = document.documentElement.style;
  for (const token of [
    "--ls-brand-primary",
    "--ls-brand-secondary",
    "--ls-primary",
    "--ls-secondary",
    "--ls-primary-soft",
    "--ls-secondary-soft",
    "--ls-primary-line",
    "--ls-secondary-line",
    "--ls-primary-ink",
    "--ls-secondary-ink",
    "--ls-focus",
  ]) {
    root.removeProperty(token);
  }
}

watch(theme, () => paint());

const previews = computed<Record<ThemeName, ThemePreview>>(() => {
  const light = deriveBrand(input, "light");
  const dark = deriveBrand(input, "dark");
  return {
    light: {
      theme: "light",
      tokens: light,
      primaryContrast: contrastRatio(light.primary, light.surface),
      borderContrast: contrastRatio(light.primaryLine, light.surface),
      style: previewStyle(light),
    },
    dark: {
      theme: "dark",
      tokens: dark,
      primaryContrast: contrastRatio(dark.primary, dark.surface),
      borderContrast: contrastRatio(dark.primaryLine, dark.surface),
      style: previewStyle(dark),
    },
  };
});

export function useBrand() {
  function apply(): boolean {
    const primary = normalizeHex(input.primary);
    const secondary = normalizeHex(input.secondary);
    errors.primary = primary ? "" : "Use un HEX de 6 dígitos, por ejemplo #396c91.";
    errors.secondary = secondary ? "" : "Use un HEX de 6 dígitos, por ejemplo #a94f39.";
    if (!primary || !secondary) {
      return false;
    }
    applied.value = { primary, secondary };
    paint();
    return true;
  }

  function reset(): void {
    input.primary = DEFAULT_BRAND.primary;
    input.secondary = DEFAULT_BRAND.secondary;
    errors.primary = "";
    errors.secondary = "";
    applied.value = null;
    clearApplied();
  }

  return { input, errors, applied, previews, apply, reset };
}
