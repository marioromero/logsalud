<script setup lang="ts">
import { nextTick, ref, useId } from "vue";
import type { TabItem } from "../Types";

const props = defineProps<{ tabs: TabItem[]; label: string }>();
const model = defineModel<string>({ default: "" });
const uid = useId();
const tabRefs = ref<HTMLButtonElement[]>([]);

const tabId = (id: string): string => `${uid}-tab-${id}`;
const panelId = `${uid}-panel`;

function enabledAt(index: number): boolean {
  return !props.tabs[index]?.disabled;
}

function activate(index: number, moveFocus = false): void {
  const tab = props.tabs[index];
  if (!tab || tab.disabled) {
    return;
  }
  model.value = tab.id;
  if (moveFocus) {
    void nextTick(() => tabRefs.value[index]?.focus());
  }
}

function onKeydown(event: KeyboardEvent, index: number): void {
  const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
  if (!keys.includes(event.key)) {
    return;
  }
  event.preventDefault();
  let next = index;
  if (event.key === "Home") {
    next = 0;
  } else if (event.key === "End") {
    next = props.tabs.length - 1;
  } else {
    const delta = event.key === "ArrowRight" ? 1 : -1;
    next = (index + delta + props.tabs.length) % props.tabs.length;
  }
  let guard = 0;
  while (!enabledAt(next) && guard < props.tabs.length) {
    next = (next + 1) % props.tabs.length;
    guard += 1;
  }
  activate(next, true);
}
</script>

<template>
  <div>
    <div role="tablist" :aria-label="label" class="flex flex-wrap gap-1 border-b border-line">
      <button
        v-for="(tab, index) in tabs"
        :id="tabId(tab.id)"
        :key="tab.id"
        ref="tabRefs"
        type="button"
        role="tab"
        :aria-selected="model === tab.id"
        :aria-controls="panelId"
        :tabindex="model === tab.id ? 0 : -1"
        :disabled="tab.disabled"
        class="rounded-t-lg px-3 py-2 text-sm font-medium disabled:opacity-40"
        :class="model === tab.id ? 'border-b-2 border-primary text-primary' : 'text-muted hover:text-ink'"
        @click="activate(index)"
        @keydown="onKeydown($event, index)"
      >
        {{ tab.label }}
      </button>
    </div>
    <div
      :id="panelId"
      role="tabpanel"
      :aria-labelledby="tabId(model)"
      tabindex="0"
      class="pt-3 text-sm text-muted"
    >
      <slot :active="model" />
    </div>
  </div>
</template>
