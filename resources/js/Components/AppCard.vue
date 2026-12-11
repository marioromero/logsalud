<script setup lang="ts">
withDefaults(
  defineProps<{
    title?: string;
    accent?: "primary" | "secondary" | "none";
    metric?: string;
    caption?: string;
    highlight?: boolean;
    selected?: boolean;
  }>(),
  { title: "", accent: "none", metric: "", caption: "", highlight: false, selected: false },
);
</script>

<template>
  <section
    class="rounded-xl border border-line bg-surface p-4 shadow-sm"
    :class="[
      accent === 'primary' ? 'practice-accent-top' : '',
      accent === 'secondary' ? 'practice-accent-side' : '',
      highlight ? 'tint-primary' : '',
      selected ? 'ring-2 ring-[var(--ls-focus)]' : '',
    ]"
  >
    <header v-if="title || metric" class="mb-2 flex items-baseline justify-between gap-2">
      <h3 v-if="title" class="text-sm font-semibold text-ink">{{ title }}</h3>
      <span v-if="metric" class="text-xl font-semibold text-primary">{{ metric }}</span>
    </header>
    <p v-if="caption" class="mb-2 text-xs text-muted">{{ caption }}</p>
    <slot />
  </section>
</template>
