<script setup lang="ts">
withDefaults(
  defineProps<{ legend: string; description?: string; step?: string; error?: string }>(),
  { description: "", step: "", error: "" },
);
</script>

<template>
  <fieldset class="space-y-3 rounded-xl border border-line bg-surface p-4">
    <legend class="px-1 text-sm font-semibold text-ink">
      {{ legend }}
      <span v-if="step" class="ml-2 rounded-full tint-primary px-2 py-0.5 text-xs font-medium text-primary">{{ step }}</span>
    </legend>
    <p v-if="description" class="text-xs text-muted">{{ description }}</p>
    <slot />
    <p v-if="error" class="text-xs text-[var(--color-danger)]">{{ error }}</p>
  </fieldset>
</template>
