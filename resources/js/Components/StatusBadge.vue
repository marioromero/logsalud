<script setup lang="ts">
import { computed } from "vue";
import type { StatusTone } from "../Types";

const props = withDefaults(defineProps<{ label: string; tone?: StatusTone }>(), { tone: "neutral" });

const tones: Record<StatusTone, string> = {
  neutral: "border-line bg-canvas text-ink",
  info: "border-[var(--ls-primary-line)] tint-primary text-primary",
  success: "border-[var(--color-success)] text-[var(--color-success)]",
  warning: "border-[var(--color-warning)] text-[var(--color-warning)]",
  danger: "border-[var(--color-danger)] text-[var(--color-danger)]",
};

const classes = computed(() => tones[props.tone]);
</script>

<template>
  <span class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium" :class="classes">
    <span class="size-1.5 rounded-full bg-current" aria-hidden="true" />
    {{ label }}
  </span>
</template>
