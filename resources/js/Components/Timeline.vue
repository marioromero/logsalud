<script setup lang="ts">
import type { TimelineItem } from "../Types";

defineProps<{ items: TimelineItem[] }>();
</script>

<template>
  <ol class="space-y-3">
    <li v-for="item in items" :key="item.id" class="relative border-l border-line pl-3">
      <span class="absolute -left-1 top-1.5 size-2 rounded-full bg-primary" aria-hidden="true" />
      <p class="text-sm text-ink">{{ item.action }}</p>
      <p class="text-xs text-muted">{{ item.date }} · {{ item.user }} · {{ item.status }}</p>
    </li>
  </ol>
</template>
