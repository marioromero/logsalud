<script setup lang="ts">
import { computed } from "vue";
import { useTheme } from "../../Composables/useTheme";
import type { LogoAsset } from "../Shared/identity";

const props = withDefaults(
  defineProps<{
    logo: LogoAsset | null;
    darkLogo?: LogoAsset | null;
    name: string;
    size?: "sm" | "md" | "lg";
    testId: string;
  }>(),
  { size: "md", darkLogo: null },
);

const { theme } = useTheme();
const effectiveLogo = computed<LogoAsset | null>(() =>
  theme.value === "dark" && props.darkLogo ? props.darkLogo : props.logo,
);

const imageBounds: Record<string, string> = {
  sm: "max-h-8 max-w-[96px]",
  md: "max-h-10 max-w-[128px] sm:max-h-14 sm:max-w-[160px]",
  lg: "max-h-9 max-w-[120px] sm:max-h-[72px] sm:max-w-[180px]",
};

const fallbackBounds: Record<string, string> = {
  sm: "size-8 text-sm",
  md: "size-10 text-base",
  lg: "size-10 text-base sm:size-12 sm:text-lg",
};

const initial = computed(() => (props.name.trim().charAt(0) || "P").toUpperCase());
</script>

<template>
  <img
    v-if="effectiveLogo"
    :src="effectiveLogo.dataUrl"
    :alt="'Logo de ' + name"
    :data-testid="testId + '-image'"
    :class="['block object-contain', imageBounds[size]]"
  />
  <span
    v-else
    :data-testid="testId + '-fallback'"
    class="grid shrink-0 place-items-center rounded-lg border border-line bg-canvas font-semibold text-muted"
    :class="fallbackBounds[size]"
    :aria-label="'Sin logo; inicial de ' + name"
  >
    {{ initial }}
  </span>
</template>
