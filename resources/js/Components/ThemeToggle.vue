<script setup lang="ts">
import { computed } from "vue";
import { Moon, Sun } from "lucide-vue-next";
import { useTheme } from "../Composables/useTheme";

const { theme, toggle } = useTheme();
const label = computed(() => (theme.value === "dark" ? "Cambiar a tema claro" : "Cambiar a tema oscuro"));
</script>

<template>
  <button
    type="button"
    data-testid="theme-toggle"
    class="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm text-ink hover:tint-primary"
    :aria-label="label"
    :title="label"
    @click="toggle"
  >
    <Moon v-if="theme === 'dark'" class="size-4" aria-hidden="true" />
    <Sun v-else class="size-4" aria-hidden="true" />
    <span class="hidden sm:inline">{{ theme === "dark" ? "Oscuro" : "Claro" }}</span>
  </button>
</template>
