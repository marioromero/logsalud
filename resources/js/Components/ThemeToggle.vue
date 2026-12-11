<script setup lang="ts">
import { computed } from "vue";
import { Moon, Sun } from "lucide-vue-next";
import { useTheme } from "../Composables/useTheme";

withDefaults(defineProps<{ compact?: boolean }>(), { compact: false });

const { theme, toggle } = useTheme();
const label = computed(() => (theme.value === "dark" ? "Cambiar a tema claro" : "Cambiar a tema oscuro"));
// Warm amber sun with enough contrast on both surface tokens; the moon stays neutral.
const sunColor = computed(() => (theme.value === "dark" ? "#fbbf24" : "#b45309"));
</script>

<template>
  <button
    type="button"
    data-testid="theme-toggle"
    class="inline-flex items-center gap-2 rounded-lg border border-line bg-surface text-sm text-ink hover:tint-primary"
    :class="compact ? 'size-11 justify-center p-0' : 'px-3 py-1.5'"
    :data-sun-color="sunColor"
    :aria-label="label"
    :title="label"
    @click="toggle"
  >
    <Moon v-if="theme === 'dark'" class="size-4" aria-hidden="true" />
    <Sun v-else class="size-4" :style="{ color: sunColor }" aria-hidden="true" />
    <span v-if="!compact" class="hidden sm:inline">{{ theme === "dark" ? "Oscuro" : "Claro" }}</span>
  </button>
</template>
