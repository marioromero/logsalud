<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    description?: string;
    tone?: "default" | "danger";
    size?: "default" | "wide";
    bounded?: boolean;
  }>(),
  { description: "", tone: "default", size: "default", bounded: false },
);
const emit = defineEmits<{ (event: "close"): void }>();
const isBounded = computed(() => props.bounded || props.size === "wide");

const panel = ref<HTMLElement | null>(null);
let previouslyFocused: HTMLElement | null = null;

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusable(): HTMLElement[] {
  return panel.value
    ? Array.from(panel.value.querySelectorAll<HTMLElement>(FOCUSABLE))
    : [];
}

async function onOpen(): Promise<void> {
  previouslyFocused = document.activeElement as HTMLElement | null;
  await nextTick();
  const items = focusable();
  (items[0] ?? panel.value)?.focus();
}

async function restoreFocus(): Promise<void> {
  await nextTick();
  previouslyFocused?.focus();
  previouslyFocused = null;
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      await onOpen();
    } else {
      await restoreFocus();
    }
  },
);

onBeforeUnmount(() => {
  if (props.open) {
    previouslyFocused?.focus();
  }
});

function onKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    event.preventDefault();
    emit("close");
    return;
  }
  if (event.key !== "Tab") {
    return;
  }
  const items = focusable();
  if (!items.length) {
    event.preventDefault();
    panel.value?.focus();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) {
    return;
  }
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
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
        :data-testid="'modal'"
        class="w-full rounded-xl border border-line bg-surface p-4 shadow-xl"
        :class="[
          size === 'wide' ? 'max-w-5xl' : 'max-w-md',
          isBounded ? 'flex max-h-[calc(100dvh-2rem)] min-h-0 flex-col overflow-hidden' : '',
        ]"
        @keydown="onKeydown"
      >
        <header
          class="mb-2 flex items-start justify-between gap-3"
          :class="isBounded ? 'shrink-0' : ''"
        >
          <h2
            class="min-w-0 text-base font-semibold"
            :class="tone === 'danger' ? 'text-[var(--color-danger)]' : 'text-ink'"
          >
            {{ title }}
          </h2>
          <button
            type="button"
            class="shrink-0 text-muted hover:text-ink"
            aria-label="Cerrar"
            @click="emit('close')"
          >
            ✕
          </button>
        </header>
        <div
          :class="
            isBounded
              ? 'min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden'
              : ''
          "
        >
          <p v-if="description" class="mb-3 text-sm text-muted">{{ description }}</p>
          <slot />
        </div>
        <footer
          class="mt-4 flex justify-end gap-2"
          :class="isBounded ? 'shrink-0 flex-wrap' : ''"
        >
          <slot name="actions" />
        </footer>
      </div>
    </div>
  </Teleport>
</template>
