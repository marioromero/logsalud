<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { GripVertical } from "lucide-vue-next";
import type { SessionCard } from "../Types";
import StatusBadge from "./StatusBadge.vue";

interface Lane {
  id: string;
  name: string;
}

const lanes: Lane[] = [
  { id: "g1", name: "Plan lumbar" },
  { id: "g2", name: "Rehabilitación hombro" },
  { id: "g3", name: "Plan cervical" },
  { id: "unassigned", name: "Sin asignar" },
];

const dimensions = [
  { id: "g1", name: "Plan lumbar" },
  { id: "g2", name: "Rehabilitación hombro" },
  { id: "g3", name: "Plan cervical" },
];

const sessions = ref<SessionCard[]>([
  { id: "s1", title: "Evaluación inicial", planId: "g1", status: "Confirmada", tone: "confirmed", duration: 45 },
  { id: "s2", title: "Control de movilidad", planId: "g1", status: "Completada", tone: "completed", duration: 45 },
  { id: "s3", title: "Sesión de seguimiento", planId: "g2", status: "Completada", tone: "completed", duration: 60 },
  { id: "s4", title: "Revisión de ejercicios", planId: null, status: "Pendiente", tone: "warning", duration: 30 },
  { id: "s5", title: "Educación postural", planId: "g3", status: "Activa", tone: "active", duration: 40 },
  { id: "s6", title: "Fortalecimiento", planId: "g2", status: "Confirmada", tone: "confirmed", duration: 50 },
  { id: "s7", title: "Descarga muscular", planId: null, status: "Completada", tone: "completed", duration: 30 },
]);

const message = ref("");
const dragId = ref<string | null>(null);
const ghost = ref<{ x: number; y: number } | null>(null);
const target = ref<{ lane: string; beforeId: string | null } | null>(null);
let pointerId = -1;
let startX = 0;
let startY = 0;
let active = false;

function laneOf(session: SessionCard): string {
  return session.planId ?? "unassigned";
}

function laneSessions(lane: string): SessionCard[] {
  return sessions.value.filter((session) => laneOf(session) === lane);
}

function laneName(lane: string): string {
  return lanes.find((item) => item.id === lane)?.name ?? lane;
}

function totals(lane: string): { total: number; progress: number } {
  const list = laneSessions(lane);
  const done = list.filter((session) => session.status === "Completada").length;
  return { total: list.length, progress: list.length ? Math.round((done / list.length) * 100) : 0 };
}

const planProgress = computed(() =>
  dimensions.map((lane) => ({ ...lane, ...totals(lane.id) })),
);

function hit(x: number, y: number): { lane: string; beforeId: string | null } | null {
  const el = document.elementFromPoint(x, y) as HTMLElement | null;
  const lane = el?.closest<HTMLElement>("[data-session-lane]");
  if (!lane) {
    return null;
  }
  const card = el?.closest<HTMLElement>("[data-session-card]");
  return { lane: lane.dataset.sessionLane ?? "", beforeId: card?.dataset.sessionCard ?? null };
}

function move(id: string, lane: string, beforeId: string | null = null, focus = false): void {
  const index = sessions.value.findIndex((session) => session.id === id);
  if (index < 0) {
    return;
  }
  const [item] = sessions.value.splice(index, 1);
  if (!item) {
    return;
  }
  item.planId = lane === "unassigned" ? null : lane;
  if (beforeId) {
    const before = sessions.value.findIndex((session) => session.id === beforeId);
    sessions.value.splice(before >= 0 ? before : sessions.value.length, 0, item);
  } else {
    let last = -1;
    sessions.value.forEach((session, i) => {
      if (laneOf(session) === lane) {
        last = i;
      }
    });
    sessions.value.splice(last >= 0 ? last + 1 : sessions.value.length, 0, item);
  }
  message.value = `${item.title}: ${laneName(lane)}.`;
  if (focus) {
    void nextTick(() => document.getElementById(`session-move-${id}`)?.focus());
  }
}

function start(event: PointerEvent, id: string): void {
  if (!event.isPrimary || event.button !== 0) {
    return;
  }
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  pointerId = event.pointerId;
  dragId.value = id;
  startX = event.clientX;
  startY = event.clientY;
  active = false;
  ghost.value = { x: event.clientX, y: event.clientY };
}

function track(event: PointerEvent): void {
  if (dragId.value === null || event.pointerId !== pointerId) {
    return;
  }
  ghost.value = { x: event.clientX, y: event.clientY };
  if (!active && Math.hypot(event.clientX - startX, event.clientY - startY) > 5) {
    active = true;
  }
  if (active) {
    target.value = hit(event.clientX, event.clientY);
  }
}

function drop(event: PointerEvent): void {
  if (dragId.value === null || event.pointerId !== pointerId) {
    return;
  }
  if (active) {
    const destination = hit(event.clientX, event.clientY);
    if (destination && dragId.value !== destination.beforeId) {
      move(dragId.value, destination.lane, destination.beforeId);
    }
  }
  clear();
}

function clear(): void {
  dragId.value = null;
  ghost.value = null;
  target.value = null;
  pointerId = -1;
  active = false;
}

function onKey(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    clear();
  }
}

onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));
</script>

<template>
  <div data-testid="session-board" class="space-y-4">
    <div class="grid gap-3 sm:grid-cols-3">
      <div
        v-for="plan in planProgress"
        :key="plan.id"
        class="rounded-lg border border-line bg-surface p-3"
        :data-testid="'session-progress-' + plan.id"
      >
        <div class="flex items-baseline justify-between gap-2">
          <span class="text-sm font-semibold text-ink">{{ plan.name }}</span>
          <span class="text-xs text-muted">{{ plan.total }} sesiones</span>
        </div>
        <div class="mt-2 h-2 overflow-hidden rounded-full bg-canvas" role="progressbar" :aria-valuenow="plan.progress" aria-valuemin="0" aria-valuemax="100" :aria-label="'Progreso de ' + plan.name">
          <div class="h-full bg-brand" :style="{ width: plan.progress + '%' }" />
        </div>
        <p class="mt-1 text-xs text-muted">{{ plan.progress }}% completado · conteo derivado</p>
      </div>
    </div>

    <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      <section
        v-for="lane in lanes"
        :key="lane.id"
        :data-session-lane="lane.id"
        :data-testid="'session-group-' + lane.id"
        class="min-w-0 rounded-xl border p-3 transition"
        :class="[
          target?.lane === lane.id ? 'border-[var(--ls-focus)] tint-primary ring-1 ring-[var(--ls-focus)]' : 'border-line bg-canvas',
          lane.id === 'unassigned' ? 'border-dashed' : '',
        ]"
      >
        <header class="mb-3 flex items-center justify-between gap-2 border-b border-line pb-2">
          <h4 class="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">
            <span class="size-2 shrink-0 rounded-full bg-brand" aria-hidden="true" />
            <span class="truncate">{{ lane.name }}</span>
          </h4>
          <span class="rounded-full border border-line bg-surface px-2 py-0.5 text-xs text-muted">{{ laneSessions(lane.id).length }}</span>
        </header>

        <div class="grid gap-2">
          <article
            v-for="session in laneSessions(lane.id)"
            :key="session.id"
            :data-session-card="session.id"
            :data-testid="'session-' + session.id"
            class="rounded-lg border border-line bg-surface shadow-sm transition"
            :class="[
              dragId === session.id ? 'opacity-50' : '',
              target?.beforeId === session.id && dragId !== session.id ? 'border-t-2 border-t-[var(--ls-focus)]' : '',
            ]"
          >
            <div class="flex items-center gap-1 rounded-t-lg px-1.5 pt-1.5">
              <button
                type="button"
                class="cursor-grab touch-none rounded p-1 text-muted hover:text-ink active:cursor-grabbing"
                :aria-label="'Arrastrar ' + session.title"
                @pointerdown.prevent="start($event, session.id)"
                @pointermove="track"
                @pointerup="drop"
                @pointercancel="clear"
                @lostpointercapture="clear"
              >
                <GripVertical class="size-4" aria-hidden="true" />
              </button>
              <span class="min-w-0 flex-1 truncate text-xs font-semibold text-ink">{{ session.title }}</span>
              <span class="text-[11px] text-muted">{{ session.duration }} min</span>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-1 px-2 pb-2 pt-1">
              <StatusBadge :label="session.status" :tone="session.tone" />
              <span class="text-[11px] text-muted">{{ laneName(laneOf(session)) }}</span>
            </div>
            <div class="px-2 pb-2">
              <select
                :id="'session-move-' + session.id"
                class="w-full rounded-md border border-line bg-surface px-2 py-1 text-xs text-ink"
                :aria-label="'Mover ' + session.title + ' a otro grupo'"
                :value="''"
                @change="(event) => { const value = (event.target as HTMLSelectElement).value; if (value) { move(session.id, value, null, true); (event.target as HTMLSelectElement).value = ''; } }"
              >
                <option value="" disabled>Mover a…</option>
                <option
                  v-for="option in lanes"
                  :key="option.id"
                  v-show="option.id !== laneOf(session)"
                  :value="option.id"
                >
                  {{ option.name }}
                </option>
              </select>
            </div>
          </article>

          <div
            class="grid min-h-12 place-items-center rounded-lg border border-dashed px-2 text-center text-xs"
            :class="target?.lane === lane.id ? 'border-[var(--ls-focus)] text-primary' : 'border-line text-muted'"
          >
            {{ target?.lane === lane.id ? "Suelta aquí" : laneSessions(lane.id).length ? "Suelta aquí para añadir al final" : "Sin sesiones · arrastra aquí" }}
          </div>
        </div>
      </section>
    </div>

    <p role="status" class="text-xs text-muted" data-testid="session-status">{{ message }}</p>

    <div
      v-if="ghost"
      aria-hidden="true"
      class="pointer-events-none fixed left-0 top-0 z-50 flex max-w-48 items-center gap-2 rounded-lg border border-[var(--ls-focus)] bg-surface px-3 py-2 text-sm font-semibold text-ink shadow-lg"
      :style="{ transform: `translate(${ghost.x + 12}px, ${ghost.y + 14}px)` }"
    >
      <GripVertical class="size-4" aria-hidden="true" />
      {{ sessions.find((session) => session.id === dragId)?.title }}
    </div>
  </div>
</template>
