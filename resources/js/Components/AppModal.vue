<script setup lang="ts">
import { nextTick, ref, watch } from "vue";

const props = withDefaults(defineProps<{ open: boolean; title: string; description?: string }>(), {
  description: "",
});
const emit = defineEmits<{ (event: "close"): void }>();

const panel = ref<HTMLElement | null>(null);

watch(
  () => props.open,
  async (open) => {
    if (open) {
      await nextTick();
      panel.value?.focus();
    }
  },
);

function onKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") emit("close");
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="presentation"
      @click.self="emit('close')"
    >
      <div
        ref="panel"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        tabindex="-1"
        class="w-full max-w-md rounded-xl border border-line bg-surface p-4 shadow-xl"
        @keydown="onKeydown"
      >
        <header class="mb-2 flex items-start justify-between gap-3">
          <h2 class="text-base font-semibold text-ink">{{ title }}</h2>
          <button type="button" class="text-muted hover:text-ink" aria-label="Cerrar" @click="emit('close')">✕</button>
        </header>
        <p v-if="description" class="mb-3 text-sm text-muted">{{ description }}</p>
        <slot />
        <footer class="mt-4 flex justify-end gap-2">
          <slot name="actions" />
        </footer>
      </div>
    </div>
  </Teleport>
</template>
