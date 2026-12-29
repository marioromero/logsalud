<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import AppButton from "./AppButton.vue";
import AppModal from "./AppModal.vue";
import type { OperationAck, OperationToast } from "../Composables/useOperationFeedback";

const props = withDefaults(
  defineProps<{
    toast?: OperationToast | null;
    ack?: OperationAck | null;
    duration?: number;
    inlineAck?: boolean;
  }>(),
  { toast: null, ack: null, duration: 3000, inlineAck: false },
);

const emit = defineEmits<{
  (event: "dismiss-toast"): void;
  (event: "acknowledge"): void;
}>();

function normalizedOutcome(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[.!?]+$/u, "")
    .toLowerCase();
}

const ackTitleMatchesMessage = computed(
  () =>
    Boolean(props.ack) &&
    normalizedOutcome(props.ack?.title ?? "") === normalizedOutcome(props.ack?.message ?? ""),
);

let timer: ReturnType<typeof setTimeout> | null = null;
let startedAt = 0;
let remaining = props.duration;
let paused = false;

function clearTimer(): void {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
}

function schedule(): void {
  clearTimer();
  if (!props.toast || paused) {
    return;
  }
  startedAt = Date.now();
  const id = props.toast.id;
  timer = setTimeout(() => {
    timer = null;
    if (props.toast && props.toast.id === id) {
      emit("dismiss-toast");
    }
  }, Math.max(0, remaining));
}

function pause(): void {
  if (!props.toast || paused) {
    return;
  }
  paused = true;
  remaining = Math.max(0, remaining - (Date.now() - startedAt));
  clearTimer();
}

function resume(): void {
  if (!props.toast || !paused) {
    return;
  }
  paused = false;
  schedule();
}

function dismiss(): void {
  clearTimer();
  emit("dismiss-toast");
}

watch(
  () => props.toast?.id ?? 0,
  (id) => {
    clearTimer();
    paused = false;
    remaining = props.duration;
    if (id && props.toast) {
      schedule();
    }
  },
  { immediate: true },
);

watch(
  () => props.duration,
  () => {
    remaining = props.duration;
    if (!paused) {
      schedule();
    }
  },
);

onBeforeUnmount(() => {
  clearTimer();
});
</script>

<template>
  <div
    v-if="toast"
    data-testid="operation-toast"
    role="status"
    aria-live="polite"
    class="fixed inset-x-3 bottom-3 z-[80] flex items-start justify-between gap-3 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink shadow-lg sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-auto sm:max-w-sm sm:min-w-64"
    @mouseenter="pause"
    @mouseleave="resume"
    @focusin="pause"
    @focusout="resume"
  >
    <span data-testid="operation-toast-message" class="min-w-0 break-words">{{ toast.message }}</span>
    <button
      type="button"
      data-testid="operation-toast-close"
      class="shrink-0 rounded p-0.5 text-muted hover:text-ink"
      aria-label="Cerrar aviso"
      @click="dismiss"
    >
      ✕
    </button>
  </div>

  <section
    v-if="inlineAck && ack"
    data-testid="operation-ack"
    class="grid gap-2 rounded-lg border border-line bg-canvas p-3 text-sm text-ink"
  >
    <p
      v-if="!ackTitleMatchesMessage"
      class="text-sm font-semibold"
      :class="ack.tone === 'danger' ? 'text-[var(--color-danger)]' : 'text-ink'"
    >
      {{ ack.title }}
    </p>
    <p data-testid="operation-ack-message" class="break-words">{{ ack.message }}</p>
    <ul
      v-if="ack.details && ack.details.length"
      data-testid="operation-ack-details"
      class="grid gap-1 text-xs text-muted"
    >
      <li v-for="(detail, index) in ack.details" :key="index" class="break-words">
        {{ detail }}
      </li>
    </ul>
    <div class="flex justify-end">
      <AppButton data-testid="operation-ack-accept" size="sm" @click="emit('acknowledge')">
        Aceptar
      </AppButton>
    </div>
  </section>
  <AppModal
    v-else-if="!inlineAck"
    :open="Boolean(ack)"
    :title="ack?.title ?? ''"
    :tone="ack?.tone === 'danger' ? 'danger' : 'default'"
    bounded
    @close="emit('acknowledge')"
  >
    <div
      v-if="ack"
      data-testid="operation-ack"
      class="grid gap-2 text-sm text-ink"
      :class="ackTitleMatchesMessage && !(ack.details && ack.details.length) ? 'min-h-[1px]' : ''"
    >
      <p
        v-if="!ackTitleMatchesMessage"
        data-testid="operation-ack-message"
        class="break-words"
      >
        {{ ack.message }}
      </p>
      <ul
        v-if="ack.details && ack.details.length"
        data-testid="operation-ack-details"
        class="grid gap-1 text-xs text-muted"
      >
        <li v-for="(detail, index) in ack.details" :key="index" class="break-words">
          {{ detail }}
        </li>
      </ul>
    </div>
    <template #actions>
      <AppButton data-testid="operation-ack-accept" size="sm" @click="emit('acknowledge')">
        Aceptar
      </AppButton>
    </template>
  </AppModal>
</template>
