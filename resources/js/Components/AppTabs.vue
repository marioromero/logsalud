<script setup lang="ts">
import type { TabItem } from "../Types";

const props = defineProps<{ tabs: TabItem[]; label: string }>();
const model = defineModel<string>({ default: "" });

function onKeydown(event: KeyboardEvent, index: number): void {
  if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
  event.preventDefault();
  const delta = event.key === "ArrowRight" ? 1 : -1;
  const next = (index + delta + props.tabs.length) % props.tabs.length;
  const tab = props.tabs[next];
  if (tab) model.value = tab.id;
}
</script>

<template>
  <div>
    <div role="tablist" :aria-label="label" class="flex flex-wrap gap-1 border-b border-line">
      <button
        v-for="(tab, index) in tabs"
        :key="tab.id"
        :id="'tab-' + tab.id"
        type="button"
        role="tab"
        :aria-selected="model === tab.id"
        :tabindex="model === tab.id ? 0 : -1"
        class="rounded-t-lg px-3 py-2 text-sm font-medium"
        :class="model === tab.id ? 'border-b-2 border-primary text-primary' : 'text-muted hover:text-ink'"
        @click="model = tab.id"
        @keydown="onKeydown($event, index)"
      >
        {{ tab.label }}
      </button>
    </div>
    <div class="pt-3 text-sm text-muted">
      <slot :active="model" />
    </div>
  </div>
</template>
