<script setup lang="ts">
import type { PlanSummary } from "../Types";
import StatusBadge from "./StatusBadge.vue";

defineProps<{ plan: PlanSummary; moveable?: boolean }>();
</script>

<template>
  <article class="practice-accent-side rounded-xl border border-line bg-surface p-3">
    <header class="flex items-start justify-between gap-2">
      <h4 class="text-sm font-semibold text-ink">{{ plan.name }}</h4>
      <StatusBadge :label="`${plan.sessions} sesiones`" tone="info" />
    </header>
    <div class="mt-2 h-2 overflow-hidden rounded-full bg-canvas" role="progressbar" :aria-valuenow="plan.progress" aria-valuemin="0" aria-valuemax="100" :aria-label="'Progreso de ' + plan.name">
      <div class="h-full bg-primary" :style="{ width: plan.progress + '%' }" />
    </div>
    <p class="mt-1 text-xs text-muted">{{ plan.progress }}% completado</p>
    <p v-if="moveable" class="mt-2 text-xs text-muted">Movible con menú o teclado (sin arrastre obligatorio).</p>
  </article>
</template>
