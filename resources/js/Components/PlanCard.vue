<script setup lang="ts">
import { ArrowDown, ArrowUp } from "lucide-vue-next";
import type { PlanSummary } from "../Types";
import StatusBadge from "./StatusBadge.vue";

withDefaults(
  defineProps<{
    plan: PlanSummary;
    moveable?: boolean;
    canMoveUp?: boolean;
    canMoveDown?: boolean;
  }>(),
  { moveable: false, canMoveUp: false, canMoveDown: false },
);

const emit = defineEmits<{ (event: "move", delta: number): void }>();
</script>

<template>
  <article
    :data-testid="'plan-' + plan.id"
    class="practice-accent-side rounded-xl border border-line bg-surface p-3"
    :tabindex="moveable ? 0 : undefined"
    @keydown.alt.up.prevent="moveable && emit('move', -1)"
    @keydown.alt.down.prevent="moveable && emit('move', 1)"
  >
    <header class="flex items-start justify-between gap-2">
      <h4 class="text-sm font-semibold text-ink">{{ plan.name }}</h4>
      <StatusBadge :label="`${plan.sessions} sesiones`" tone="info" />
    </header>
    <div
      class="mt-2 h-2 overflow-hidden rounded-full bg-canvas"
      role="progressbar"
      :aria-valuenow="plan.progress"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-label="'Progreso de ' + plan.name"
    >
      <div class="h-full bg-brand" :style="{ width: plan.progress + '%' }" />
    </div>
    <p class="mt-1 text-xs text-muted">{{ plan.progress }}% completado</p>
    <div v-if="moveable" class="mt-2 flex items-center gap-2">
      <button
        type="button"
        class="rounded border border-line p-1 text-ink disabled:opacity-40"
        :disabled="!canMoveUp"
        :aria-label="'Mover ' + plan.name + ' arriba'"
        @click="emit('move', -1)"
      >
        <ArrowUp class="size-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="rounded border border-line p-1 text-ink disabled:opacity-40"
        :disabled="!canMoveDown"
        :aria-label="'Mover ' + plan.name + ' abajo'"
        @click="emit('move', 1)"
      >
        <ArrowDown class="size-3.5" aria-hidden="true" />
      </button>
      <span class="text-xs text-muted">Mover con botones o Alt+↑/↓</span>
    </div>
  </article>
</template>
