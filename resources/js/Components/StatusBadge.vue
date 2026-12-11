<script setup lang="ts">
import { computed } from "vue";
import type { StatusTone } from "../Types";

const props = withDefaults(defineProps<{ label: string; tone?: StatusTone }>(), { tone: "neutral" });

const tones: Record<StatusTone, string> = {
  neutral: "border-[var(--ls-status-neutral-line)] bg-[var(--ls-status-neutral-soft)] text-[var(--ls-status-neutral)]",
  info: "border-[var(--ls-primary-line)] tint-primary text-primary",
  success: "border-[var(--ls-status-completed-line)] bg-[var(--ls-status-completed-soft)] text-[var(--ls-status-completed)]",
  warning: "border-[var(--ls-status-warning-line)] bg-[var(--ls-status-warning-soft)] text-[var(--ls-status-warning)]",
  danger: "border-[var(--ls-status-danger-line)] bg-[var(--ls-status-danger-soft)] text-[var(--ls-status-danger)]",
  confirmed: "border-[var(--ls-status-confirmed-line)] bg-[var(--ls-status-confirmed-soft)] text-[var(--ls-status-confirmed)]",
  completed: "border-[var(--ls-status-completed-line)] bg-[var(--ls-status-completed-soft)] text-[var(--ls-status-completed)]",
  active: "border-[var(--ls-status-active-line)] bg-[var(--ls-status-active-soft)] text-[var(--ls-status-active)]",
};

const classes = computed(() => tones[props.tone]);
</script>

<template>
  <span
    class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium"
    :class="classes"
    :data-tone="tone"
  >
    <span class="size-1.5 rounded-full bg-current" aria-hidden="true" />
    {{ label }}
  </span>
</template>
