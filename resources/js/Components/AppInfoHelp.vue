<script lang="ts">
import { ref as vueRef } from "vue";

const activeHelp = vueRef<symbol | null>(null);
let helpSequence = 0;
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { Info } from "lucide-vue-next";

const props = defineProps<{ label: string; text: string }>();

const instance = Symbol("app-info-help");
const popupId = `app-info-help-${++helpSequence}`;
const root = ref<HTMLSpanElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);
const popup = ref<HTMLElement | null>(null);
const mode = ref<"hover" | "pinned">("hover");
const coords = ref({ top: 0, left: 0, ready: false });
const isOpen = computed(() => activeHelp.value === instance);

let closeTimer: number | null = null;
let rootHovered = false;
let popupHovered = false;
let pointerInteraction = false;

function clearCloseTimer(): void {
  if (closeTimer !== null) {
    window.clearTimeout(closeTimer);
    closeTimer = null;
  }
}

function open(nextMode: "hover" | "pinned"): void {
  clearCloseTimer();
  mode.value = nextMode;
  activeHelp.value = instance;
}

function close(): void {
  clearCloseTimer();
  rootHovered = false;
  popupHovered = false;
  if (activeHelp.value === instance) {
    activeHelp.value = null;
  }
}

function scheduleHoverClose(): void {
  if (!isOpen.value || mode.value !== "hover" || rootHovered || popupHovered) {
    return;
  }
  clearCloseTimer();
  closeTimer = window.setTimeout(() => {
    closeTimer = null;
    if (isOpen.value && mode.value === "hover" && !rootHovered && !popupHovered) {
      close();
    }
  }, 150);
}

function onPointerEnter(event: PointerEvent): void {
  if (event.pointerType !== "mouse") {
    return;
  }
  rootHovered = true;
  clearCloseTimer();
  if (!isOpen.value) {
    open("hover");
  }
}

function onPointerLeave(event: PointerEvent): void {
  if (event.pointerType !== "mouse") {
    return;
  }
  rootHovered = false;
  scheduleHoverClose();
}

function onPopupPointerEnter(event: PointerEvent): void {
  if (event.pointerType !== "mouse") {
    return;
  }
  popupHovered = true;
  clearCloseTimer();
}

function onPopupPointerLeave(event: PointerEvent): void {
  if (event.pointerType !== "mouse") {
    return;
  }
  popupHovered = false;
  scheduleHoverClose();
}

function onPointerDown(): void {
  pointerInteraction = true;
}

function onPointerUp(): void {
  window.setTimeout(() => {
    pointerInteraction = false;
  }, 700);
}

function onPointerCancel(): void {
  pointerInteraction = false;
}

function onFocus(): void {
  if (pointerInteraction) {
    return;
  }
  clearCloseTimer();
  mode.value = "pinned";
  activeHelp.value = instance;
}

function onBlur(event: FocusEvent): void {
  pointerInteraction = false;
  if (!isOpen.value) {
    return;
  }
  const next = event.relatedTarget as Node | null;
  if (!next || root.value?.contains(next) || popup.value?.contains(next)) {
    return;
  }
  close();
}

function onClick(): void {
  pointerInteraction = false;
  if (isOpen.value && mode.value === "pinned") {
    close();
    return;
  }
  open("pinned");
}

function isInside(target: Node | null): boolean {
  return Boolean(target && (root.value?.contains(target) || popup.value?.contains(target)));
}

function onDocumentPointerDown(event: PointerEvent): void {
  const target = event.target as Node | null;
  if (isInside(target)) {
    return;
  }
  close();
}

function onGlobalKeydown(event: KeyboardEvent): void {
  if (event.key !== "Escape") {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
  close();
}

async function updatePosition(): Promise<void> {
  await nextTick();
  if (!isOpen.value || !trigger.value || !popup.value) {
    return;
  }
  const triggerRect = trigger.value.getBoundingClientRect();
  const popupRect = popup.value.getBoundingClientRect();
  const margin = 8;
  const gap = 6;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  let left = triggerRect.left + triggerRect.width / 2 - popupRect.width / 2;
  const maxLeft = Math.max(margin, viewportWidth - popupRect.width - margin);
  left = Math.min(Math.max(left, margin), maxLeft);
  let top = triggerRect.bottom + gap;
  if (top + popupRect.height > viewportHeight - margin) {
    const above = triggerRect.top - gap - popupRect.height;
    top = above >= margin ? above : Math.max(margin, viewportHeight - popupRect.height - margin);
  }
  coords.value = { top: Math.round(top), left: Math.round(left), ready: true };
}

function reposition(): void {
  void updatePosition();
}

function attachListeners(): void {
  window.addEventListener("keydown", onGlobalKeydown, true);
  window.addEventListener("resize", reposition);
  window.addEventListener("scroll", reposition, true);
  document.addEventListener("pointerdown", onDocumentPointerDown, true);
}

function detachListeners(): void {
  window.removeEventListener("keydown", onGlobalKeydown, true);
  window.removeEventListener("resize", reposition);
  window.removeEventListener("scroll", reposition, true);
  document.removeEventListener("pointerdown", onDocumentPointerDown, true);
}

watch(isOpen, async (open) => {
  if (open) {
    await nextTick();
    if (!isOpen.value) {
      return;
    }
    attachListeners();
    await updatePosition();
    return;
  }
  detachListeners();
  clearCloseTimer();
  rootHovered = false;
  popupHovered = false;
  coords.value = { top: 0, left: 0, ready: false };
});

onBeforeUnmount(() => {
  detachListeners();
  clearCloseTimer();
  if (activeHelp.value === instance) {
    activeHelp.value = null;
  }
});
</script>

<template>
  <span
    ref="root"
    class="inline-flex shrink-0 align-middle"
    @pointerenter="onPointerEnter"
    @pointerleave="onPointerLeave"
  >
    <button
      ref="trigger"
      type="button"
      :aria-label="`Información: ${props.label}`"
      :aria-expanded="isOpen"
      :aria-controls="isOpen ? popupId : undefined"
      :aria-describedby="isOpen ? popupId : undefined"
      class="relative inline-flex size-7 -my-1 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-primary transition hover:tint-primary after:absolute after:-inset-1.5 after:content-['']"
      @pointerdown="onPointerDown"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
      @focus="onFocus"
      @blur="onBlur"
      @click.stop.prevent="onClick"
    >
      <Info class="size-3.5" aria-hidden="true" />
    </button>
    <Teleport to="body">
      <span
        v-if="isOpen"
        ref="popup"
        :id="popupId"
        role="tooltip"
        data-testid="info-help-popup"
        class="fixed z-[60] block w-max rounded-lg border border-line bg-surface p-3 text-left text-xs leading-relaxed text-ink shadow-xl"
        :style="{
          top: `${coords.top}px`,
          left: `${coords.left}px`,
          maxWidth: 'min(18rem, calc(100vw - 1rem))',
          maxHeight: 'calc(100dvh - 1rem)',
          overflowY: 'auto',
          visibility: coords.ready ? 'visible' : 'hidden',
        }"
        @pointerenter="onPopupPointerEnter"
        @pointerleave="onPopupPointerLeave"
      >
        {{ props.text }}
      </span>
    </Teleport>
  </span>
</template>
