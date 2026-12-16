<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { GripVertical } from "lucide-vue-next";
import StatusBadge from "../../Components/StatusBadge.vue";
import { formatClp } from "../../Composables/formatClp";
import {
  CLINICAL_LOCATION_LABELS,
  type Attendance,
} from "../Shared/clinical";
import {
  PROGRAM_STATUS_LABELS,
  PROGRAM_STATUS_TONES,
  type Program,
  type ProgramStatus,
} from "../Shared/programs";

interface Lane {
  id: string;
  name: string;
  status: ProgramStatus | null;
  plannedSessions: number | null;
}

const props = defineProps<{
  programs: Program[];
  attendances: Attendance[];
}>();

const emit = defineEmits<{
  (event: "move", attendanceId: string, targetProgramId: string | null): void;
}>();

const dragId = ref<string | null>(null);
const ghost = ref<{ x: number; y: number } | null>(null);
const target = ref<string | null>(null);
let pointerId = -1;
let startX = 0;
let startY = 0;
let active = false;

const sortedAttendances = computed<Attendance[]>(() =>
  [...props.attendances].sort(
    (a, b) =>
      `${b.current.date}T${b.current.time}`.localeCompare(
        `${a.current.date}T${a.current.time}`,
      ) || b.createdAt.localeCompare(a.createdAt),
  ),
);

const lanes = computed<Lane[]>(() => [
  { id: "unassigned", name: "Sin programa", status: null, plannedSessions: null },
  ...props.programs.map((program) => ({
    id: program.id,
    name: program.name,
    status: program.status,
    plannedSessions: program.plannedSessions,
  })),
]);

function programFor(attendanceId: string): Program | null {
  return (
    props.programs.find((program) => program.attendanceIds.includes(attendanceId)) ??
    null
  );
}

function laneForAttendance(attendanceId: string): string {
  return programFor(attendanceId)?.id ?? "unassigned";
}

function laneAttendances(laneId: string): Attendance[] {
  return sortedAttendances.value.filter(
    (attendance) => laneForAttendance(attendance.id) === laneId,
  );
}

function laneById(laneId: string): Lane | undefined {
  return lanes.value.find((lane) => lane.id === laneId);
}

function laneOptionLabel(lane: Lane): string {
  return lane.status ? `${lane.name} · ${PROGRAM_STATUS_LABELS[lane.status]}` : lane.name;
}

function destinationOptions(attendanceId: string): Lane[] {
  const current = laneForAttendance(attendanceId);
  return lanes.value.filter((lane) => lane.id !== current);
}

function laneStatusText(lane: Lane): string {
  if (!lane.status || lane.plannedSessions === null) {
    return "";
  }
  const count = laneAttendances(lane.id).length;
  const remaining = Math.max(0, lane.plannedSessions - count);
  return `${count} de ${lane.plannedSessions} completadas · ${remaining} restantes`;
}

function attendanceTotal(attendance: Attendance): number {
  return attendance.current.items.reduce(
    (sum, item) => sum + item.agreedAmountClp,
    0,
  );
}

function displayDate(value: string): string {
  return value.split("-").reverse().join("/");
}

function hit(x: number, y: number): string | null {
  const element = document.elementFromPoint(x, y) as HTMLElement | null;
  const lane = element?.closest<HTMLElement>("[data-program-lane]");
  return lane?.dataset.programLane ?? null;
}

function move(attendanceId: string, laneId: string): void {
  const lane = laneById(laneId);
  if (!lane || laneForAttendance(attendanceId) === laneId) {
    return;
  }
  emit("move", attendanceId, laneId === "unassigned" ? null : laneId);
}

function start(event: PointerEvent, attendanceId: string): void {
  if (!event.isPrimary || event.button !== 0) {
    return;
  }
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  pointerId = event.pointerId;
  dragId.value = attendanceId;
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
    const laneId = hit(event.clientX, event.clientY);
    if (laneId) {
      move(dragId.value, laneId);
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
  <div data-testid="program-board" class="space-y-3">
    <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      <section
        v-for="lane in lanes"
        :key="lane.id"
        :data-program-lane="lane.id"
        :data-testid="'program-lane-' + lane.id"
        class="min-w-0 rounded-xl border p-3 transition"
        :class="[
          target === lane.id
            ? 'border-[var(--ls-focus)] tint-primary ring-1 ring-[var(--ls-focus)]'
            : 'border-line bg-canvas',
          lane.id === 'unassigned' ? 'border-dashed' : '',
        ]"
      >
        <header class="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-line pb-2">
          <div class="min-w-0">
            <h4 class="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">
              <span class="size-2 shrink-0 rounded-full bg-brand" aria-hidden="true" />
              <span class="truncate">{{ lane.name }}</span>
            </h4>
            <p v-if="laneStatusText(lane)" class="mt-1 text-xs text-muted">
              {{ laneStatusText(lane) }}
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-1">
            <StatusBadge
              v-if="lane.status"
              :label="PROGRAM_STATUS_LABELS[lane.status]"
              :tone="PROGRAM_STATUS_TONES[lane.status]"
            />
            <span class="rounded-full border border-line bg-surface px-2 py-0.5 text-xs text-muted">
              {{ laneAttendances(lane.id).length }}
            </span>
          </div>
        </header>

        <div class="grid gap-2">
          <article
            v-for="attendance in laneAttendances(lane.id)"
            :key="attendance.id"
            :data-program-card="attendance.id"
            :data-attendance-id="attendance.id"
            :data-testid="'program-attendance-' + attendance.id"
            class="rounded-lg border border-line bg-surface shadow-sm transition"
            :class="dragId === attendance.id ? 'opacity-50' : ''"
          >
            <div class="flex items-center gap-1 rounded-t-lg px-1.5 pt-1.5">
              <button
                type="button"
                :data-testid="'program-drag-' + attendance.id"
                class="cursor-grab touch-none rounded p-1 text-muted hover:text-ink active:cursor-grabbing"
                :aria-label="'Arrastrar atención ' + attendance.current.treatmentDescription"
                @pointerdown.prevent="start($event, attendance.id)"
                @pointermove="track"
                @pointerup="drop"
                @pointercancel="clear"
                @lostpointercapture="clear"
              >
                <GripVertical class="size-4" aria-hidden="true" />
              </button>
              <span class="min-w-0 flex-1 truncate text-xs font-semibold text-ink">
                {{ displayDate(attendance.current.date) }} {{ attendance.current.time }}
                · {{ CLINICAL_LOCATION_LABELS[attendance.current.location] }}
              </span>
            </div>
            <div class="grid gap-1 px-2 pb-1 pt-1">
              <p class="break-words text-sm font-medium text-ink">
                {{ attendance.current.treatmentDescription }}
              </p>
              <p class="text-xs text-muted">
                {{ attendance.current.professionalName }} ·
                {{ attendance.current.items.length }}
                {{ attendance.current.items.length === 1 ? "Tratamiento" : "Tratamientos" }} ·
                {{ formatClp(attendanceTotal(attendance)) }}
              </p>
              <p class="text-xs text-muted">
                Programa actual: {{ programFor(attendance.id)?.name ?? "Sin programa" }}
              </p>
            </div>
            <div class="px-2 pb-2 pt-1">
              <select
                :id="'program-move-' + attendance.id"
                :data-testid="'program-move-' + attendance.id"
                class="w-full rounded-md border border-line bg-surface px-2 py-1 text-xs text-ink"
                :aria-label="'Mover atención ' + attendance.current.treatmentDescription + ' a otro programa'"
                :value="''"
                @change="(event) => { const value = (event.target as HTMLSelectElement).value; if (value) { move(attendance.id, value); (event.target as HTMLSelectElement).value = ''; } }"
              >
                <option value="" disabled>Mover a…</option>
                <option
                  v-for="option in destinationOptions(attendance.id)"
                  :key="option.id"
                  :value="option.id"
                >
                  {{ laneOptionLabel(option) }}
                </option>
              </select>
            </div>
          </article>

          <div
            class="grid min-h-12 place-items-center rounded-lg border border-dashed px-2 text-center text-xs"
            :class="target === lane.id ? 'border-[var(--ls-focus)] text-primary' : 'border-line text-muted'"
          >
            {{
              target === lane.id
                ? "Suelta aquí"
                : laneAttendances(lane.id).length
                  ? "Suelta aquí para añadir al final"
                  : "Sin atenciones · arrastra aquí"
            }}
          </div>
        </div>
      </section>
    </div>

    <div
      v-if="ghost"
      aria-hidden="true"
      class="pointer-events-none fixed left-0 top-0 z-50 flex max-w-56 items-center gap-2 rounded-lg border border-[var(--ls-focus)] bg-surface px-3 py-2 text-sm font-semibold text-ink shadow-lg"
      :style="{ transform: `translate(${ghost.x + 12}px, ${ghost.y + 14}px)` }"
    >
      <GripVertical class="size-4" aria-hidden="true" />
      {{ sortedAttendances.find((attendance) => attendance.id === dragId)?.current.treatmentDescription }}
    </div>
  </div>
</template>
