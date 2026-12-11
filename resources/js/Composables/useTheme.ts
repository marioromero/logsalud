import { ref } from "vue";

export type ThemeName = "light" | "dark";

const theme = ref<ThemeName>(
  localStorage.getItem("logsalud-theme") === "dark" ? "dark" : "light",
);

export function useTheme() {
  const apply = (next: ThemeName): void => {
    theme.value = next;
    document.documentElement.dataset.theme = next;
    localStorage.setItem("logsalud-theme", next);
  };

  const toggle = (): void => apply(theme.value === "dark" ? "light" : "dark");

  return { theme, apply, toggle };
}
