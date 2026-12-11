<script setup lang="ts">
import { computed } from "vue";
import type { StatusTone } from "../Types";

const props = withDefaults(
  defineProps<{ title: string; tone?: StatusTone; role?: string }>(),
  { tone: "info", role: "status" },
);

const tones: Record<StatusTone, string> = {
  neutral: "border-line bg-canvas text-ink",
  info: "border-[var(--ls-primary-line)] tint-primary text-ink",
  success: "border-[var(--color-success)] text-[var(--color-success)]",
  warning: "border-[var(--color-warning)] text-[var(--color-warning)]",
  danger: "border-[var(--color-danger)] text-[var(--color-danger)]",
};

const classes = computed(() => tones[props.tone]);
</script>

<template>
  <div class="rounded-lg border px-3 py-2 text-sm" :class="classes" :role="role">
    <p class="font-semibold">{{ title }}</p>
    <div class="text-xs opacity-90"><slot /></div>
  </div>
</template>
