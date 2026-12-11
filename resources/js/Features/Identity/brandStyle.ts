import type { CSSProperties } from "vue";
import type { BrandTokens } from "../../Composables/useBrand";
import type { ThemeName } from "../../Composables/useTheme";

/**
 * Scopes derived brand tokens to the preview wrapper instead of mutating
 * document.documentElement, so the accepted gallery keeps its own state.
 */
export function brandStyle(tokens: BrandTokens, theme: ThemeName): CSSProperties {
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
    colorScheme: theme === "dark" ? "dark" : "light",
  } as CSSProperties;
}
