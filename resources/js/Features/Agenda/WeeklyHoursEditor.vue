<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import AppButton from "../../Components/AppButton.vue";
import AppModal from "../../Components/AppModal.vue";
import AppOperationFeedback from "../../Components/AppOperationFeedback.vue";
import { useOperationFeedback } from "../../Composables/useOperationFeedback";
import { dateKey } from "../../Data/agenda";
import { minutes, team, time } from "./blocks";
import { scheduleFor } from "./schedule";
import { appointmentEventsFor } from "./appointments";
import {
  affectedAppointments,
  clearWeek,
  cloneWeek,
  inheritsWeek,
  practiceWeek,
  readWeek,
  validateDay,
  WEEKDAY_NAMES,
  writePracticeWeek,
  writeWeek,
  type WeekSchedule,
} from "./weekly";

const props = withDefaults(
  defineProps<{
    practiceId: string;
    professionalId: string;
    professionalName: string;
    admin?: boolean;
    scope?: "practice" | "individual";
    startInRestore?: boolean;
    guardRestore?: boolean;
  }>(),
  { admin: false, scope: "individual", startInRestore: false, guardRestore: false },
);

const emit = defineEmits<{
  (event: "dirty", value: boolean): void;
  (event: "request-restore"): void;
  (event: "ack-open", value: boolean): void;
}>();

const { ack, showAck, acknowledge } = useOperationFeedback();
const editorRoot = ref<HTMLElement | null>(null);
const returnFocusTestId = ref("");
let savedScrollTop = 0;
let savedScrollParent: HTMLElement | null = null;

const now = new Date();
const today = dateKey(now);
const admin = props.admin;
const draft = ref<WeekSchedule | null>(null);
const restorePending = ref(false);
const agreed = ref(false);
const conflictOpen = ref(false);
const conflictDay = ref<number | null>(null);
const conflictKind = ref<"day" | "restore">("day");
const pendingWeek = ref<WeekSchedule | null>(null);
const replicateOpen = ref(false);
const replicateSource = ref<number | null>(null);
const replicateTargets = ref<number[]>([]);
const replicateError = ref("");

const inheritors = computed(() =>
  team(props.practiceId).filter((person) => inheritsWeek(props.practiceId, person.id)),
);

/** Administrative edits must never expose patient names. */
const events = computed(() => {
  const list = [
    ...scheduleFor(props.practiceId, props.professionalId, now),
    ...appointmentEventsFor(props.practiceId, props.professionalId, admin),
  ];
  if (!admin) return list;
  return list.map((event) =>
    event.state === "busy" ? { ...event, patient: "Cita", service: "Atención" } : event,
  );
});

const savedWeek = computed(() =>
  props.scope === "practice"
    ? practiceWeek(props.practiceId)
    : readWeek(props.practiceId, props.professionalId),
);

function serialize(day: WeekSchedule[number]): string {
  return JSON.stringify(day);
}

function dayDirty(day: number): boolean {
  if (!draft.value) return false;
  return serialize(draft.value[day] ?? []) !== serialize(savedWeek.value[day] ?? []);
}

function dayError(day: number): string {
  return draft.value ? validateDay(day, draft.value[day] ?? []) : "";
}

const dirty = computed(() => {
  if (!draft.value) return false;
  return restorePending.value || draft.value.some((_, day) => dayDirty(day));
});

function impactFor(day: number, week: WeekSchedule) {
  if (props.scope === "practice") {
    const rows = inheritors.value
      .map((person) => {
        const personEvents = [
          ...scheduleFor(props.practiceId, person.id, now),
          ...appointmentEventsFor(props.practiceId, person.id, true),
        ];
        const already = new Set(
          affectedAppointments(savedWeek.value, personEvents, today).map((event) => event.id),
        );
        const count = affectedAppointments(week, personEvents, today).filter(
          (event) => !already.has(event.id),
        ).length;
        return { id: person.id, name: person.name, count };
      })
      .filter((row) => row.count > 0);
    return { rows, events: [], total: rows.reduce((sum, row) => sum + row.count, 0) };
  }
  const already = new Set(
    affectedAppointments(savedWeek.value, events.value, today).map((event) => event.id),
  );
  const affected = affectedAppointments(week, events.value, today).filter(
    (event) => !already.has(event.id),
  );
  return { rows: [], events: affected, total: affected.length };
}

const conflictImpact = computed(() => {
  if (conflictKind.value === "restore") {
    return impactFor(0, practiceWeek(props.practiceId));
  }
  if (conflictDay.value === null || !draft.value) {
    return { rows: [], events: [], total: 0 };
  }
  return impactFor(conflictDay.value, proposedWeek(conflictDay.value));
});

function proposedWeek(day: number): WeekSchedule {
  const schedule = draft.value;
  const next = cloneWeek(savedWeek.value);
  if (schedule) next[day] = schedule[day].map((range) => ({ ...range }));
  return next;
}

function resetDraft(): void {
  draft.value = cloneWeek(savedWeek.value);
  restorePending.value = false;
  agreed.value = false;
  conflictOpen.value = false;
  conflictDay.value = null;
  conflictKind.value = "day";
  pendingWeek.value = null;
  replicateOpen.value = false;
  replicateSource.value = null;
  replicateTargets.value = [];
  replicateError.value = "";
}

function load(): void {
  resetDraft();
  if (props.startInRestore && props.scope === "individual") {
    restoreHours();
  }
}

function restoreHours(): void {
  restorePending.value = true;
  draft.value = cloneWeek(practiceWeek(props.practiceId));
  agreed.value = false;
}

function requestRestore(): void {
  if (props.guardRestore) {
    emit("request-restore");
    return;
  }
  restoreHours();
}

function cancelRestore(): void {
  restorePending.value = false;
  draft.value = cloneWeek(savedWeek.value);
}

function scrollableParent(): HTMLElement | null {
  let node = editorRoot.value?.parentElement ?? null;
  while (node) {
    const style = window.getComputedStyle(node);
    if (/(auto|scroll)/.test(style.overflowY)) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

function announceOutcome(title: string, message: string, focusTestId: string): void {
  savedScrollParent = scrollableParent();
  savedScrollTop = savedScrollParent?.scrollTop ?? 0;
  returnFocusTestId.value = focusTestId;
  showAck({ title, message });
  emit("ack-open", true);
  void nextTick(() => {
    editorRoot.value
      ?.querySelector<HTMLElement>('[data-testid="operation-ack-accept"]')
      ?.focus();
  });
}

function acknowledgeOutcome(): void {
  const targetTestId = returnFocusTestId.value;
  const scrollParent = savedScrollParent;
  const scrollTop = savedScrollTop;
  acknowledge();
  emit("ack-open", false);
  void nextTick(() => {
    const root = editorRoot.value;
    if (!root) {
      return;
    }
    if (scrollParent) {
      scrollParent.scrollTop = scrollTop;
    }
    const target = targetTestId
      ? root.querySelector<HTMLElement>(`[data-testid="${targetTestId}"]`)
      : null;
    if (!target) {
      return;
    }
    target.focus({ preventScroll: true });
    if (scrollParent) {
      const targetBox = target.getBoundingClientRect();
      const scrollBox = scrollParent.getBoundingClientRect();
      if (targetBox.top < scrollBox.top || targetBox.bottom > scrollBox.bottom) {
        target.scrollIntoView({ block: "nearest" });
      }
    }
  });
}

function commitRestore(): void {
  if (props.scope !== "individual") return;
  clearWeek(props.practiceId, props.professionalId);
  const person = props.professionalName.trim() || "El profesional";
  resetDraft();
  emit("dirty", false);
  announceOutcome(
    "Horario heredado restaurado",
    `${person} vuelve a usar el horario general de la consulta.`,
    "weekly-day-0",
  );
}

function confirmRestore(): void {
  if (props.scope !== "individual" || !restorePending.value) return;
  const impact = impactFor(0, practiceWeek(props.practiceId));
  if (impact.total > 0) {
    conflictKind.value = "restore";
    conflictDay.value = null;
    agreed.value = false;
    conflictOpen.value = true;
    return;
  }
  commitRestore();
}

function markEdited(): void {
  restorePending.value = false;
}

function updateRange(day: number, index: number, field: "start" | "end", value: string): void {
  const ranges = draft.value?.[day];
  const range = ranges?.[index];
  if (!range) return;
  markEdited();
  range[field] = minutes(value);
}

function addRange(day: number): void {
  const schedule = draft.value;
  if (!schedule) return;
  const ranges = schedule[day];
  markEdited();
  if (!ranges.length) {
    ranges.push({ start: 8 * 60, end: 18 * 60 });
    return;
  }
  const last = ranges[ranges.length - 1]!;
  if (last.end + 60 <= 1440) {
    ranges.push({ start: last.end, end: last.end + 60 });
    return;
  }
  const first = ranges[0]!;
  if (first.start >= 60) ranges.unshift({ start: first.start - 60, end: first.start });
}

function closeDay(day: number): void {
  markEdited();
  draft.value?.[day]?.splice(0);
}

function removeRange(day: number, index: number): void {
  markEdited();
  draft.value?.[day]?.splice(index, 1);
}

function cancelDay(day: number): void {
  if (!draft.value) return;
  draft.value[day] = cloneWeek(savedWeek.value)[day] ?? [];
}

function commitDay(day: number, next: WeekSchedule): void {
  if (props.scope === "practice") {
    if (!admin) return;
    writePracticeWeek(props.practiceId, next);
  } else {
    writeWeek(props.practiceId, props.professionalId, next);
  }
  if (draft.value) {
    draft.value[day] = next[day]!.map((range) => ({ ...range }));
  }
  const dayName = WEEKDAY_NAMES[day]!;
  if (props.scope === "practice") {
    announceOutcome(
      `Horario general del ${dayName} guardado`,
      "La agenda de la consulta ya usa este horario.",
      `weekly-day-${day}`,
    );
  } else {
    const person = props.professionalName.trim() || "El profesional";
    announceOutcome(
      `Horario personalizado del ${dayName} guardado`,
      `${person} ya usa este horario para ese día.`,
      `weekly-day-${day}`,
    );
  }
}

function saveDay(day: number): void {
  if (!draft.value || restorePending.value || dayError(day)) return;
  const next = proposedWeek(day);
  const impact = impactFor(day, next);
  if (impact.total > 0) {
    conflictKind.value = "day";
    pendingWeek.value = next;
    conflictDay.value = day;
    agreed.value = false;
    conflictOpen.value = true;
    return;
  }
  commitDay(day, next);
}

function confirmConflict(): void {
  if (!agreed.value) return;
  if (conflictKind.value === "restore") {
    conflictOpen.value = false;
    agreed.value = false;
    commitRestore();
    return;
  }
  if (conflictDay.value === null || !pendingWeek.value) return;
  const day = conflictDay.value;
  const next = pendingWeek.value;
  conflictOpen.value = false;
  conflictDay.value = null;
  pendingWeek.value = null;
  agreed.value = false;
  commitDay(day, next);
}

function openReplicate(day: number): void {
  if (!draft.value || restorePending.value || dayError(day)) return;
  replicateSource.value = day;
  replicateTargets.value = [];
  replicateError.value = "";
  replicateOpen.value = true;
}

function applyReplicate(): void {
  if (!draft.value || replicateSource.value === null) return;
  if (!replicateTargets.value.length) {
    replicateError.value = "Selecciona al menos un día.";
    return;
  }
  const sourceError = dayError(replicateSource.value);
  if (sourceError) {
    replicateError.value = sourceError;
    return;
  }
  const source = draft.value[replicateSource.value]!.map((range) => ({ ...range }));
  const firstTarget = replicateTargets.value[0]!;
  for (const day of replicateTargets.value) {
    if (day !== replicateSource.value) {
      draft.value[day] = source.map((range) => ({ ...range }));
    }
  }
  replicateOpen.value = false;
  replicateTargets.value = [];
  announceOutcome(
    "Horario replicado en borrador",
    "Guarda cada día para confirmar.",
    `weekly-day-${firstTarget}`,
  );
}

watch(
  () => props.professionalId,
  () => {
    if (props.scope === "practice") return;
    load();
  },
);

watch(dirty, (value) => emit("dirty", value), { immediate: true });

load();
</script>

<template>
  <div ref="editorRoot" v-if="draft" data-testid="weekly-editor" class="grid gap-3.5 text-sm">
    <template v-if="!ack">
    <div
      v-if="scope === 'individual'"
      class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-2 py-1.5 text-xs"
    >
      <span data-testid="weekly-origin">
        <template v-if="restorePending">Se restaurará el horario heredado de la consulta.</template>
        <template v-else-if="inheritsWeek(practiceId, professionalId)">Heredado del horario de la consulta.</template>
        <template v-else>Personalizado para {{ professionalName }}.</template>
      </span>
      <div class="flex flex-wrap gap-1">
        <template v-if="restorePending">
          <AppButton size="sm" data-testid="weekly-restore-save" @click="confirmRestore">
            Confirmar restauración
          </AppButton>
          <AppButton size="sm" variant="ghost" data-testid="weekly-restore-cancel" @click="cancelRestore">
            Cancelar
          </AppButton>
        </template>
        <AppButton
          v-else-if="!inheritsWeek(practiceId, professionalId)"
          size="sm"
          variant="ghost"
          data-testid="weekly-restore"
          @click="requestRestore"
        >
          Restaurar herencia
        </AppButton>
      </div>
    </div>

    <section
      v-for="(ranges, day) in draft"
      :key="day"
      tabindex="-1"
      class="rounded-lg border border-line p-2 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ls-focus)]"
      :data-testid="'weekly-day-' + day"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <strong class="text-sm">{{ WEEKDAY_NAMES[day] }}</strong>
        <span v-if="!ranges.length" class="text-xs text-muted" :data-testid="'weekly-closed-' + day">Cerrado</span>
        <div class="flex flex-wrap gap-1">
          <AppButton
            v-if="ranges.length"
            size="sm"
            variant="ghost"
            :data-testid="'weekly-close-' + day"
            @click="closeDay(day)"
          >
            Cerrar día
          </AppButton>
          <AppButton size="sm" variant="secondary" :data-testid="'weekly-add-' + day" @click="addRange(day)">
            Agregar tramo
          </AppButton>
          <AppButton
            size="sm"
            :disabled="!dayDirty(day) || restorePending || !!dayError(day)"
            :data-testid="'weekly-save-' + day"
            @click="saveDay(day)"
          >
            Guardar
          </AppButton>
          <AppButton
            size="sm"
            variant="ghost"
            :disabled="!dayDirty(day) || restorePending"
            :data-testid="'weekly-cancel-' + day"
            @click="cancelDay(day)"
          >
            Cancelar
          </AppButton>
          <AppButton
            size="sm"
            variant="ghost"
            :disabled="restorePending || !!dayError(day)"
            :data-testid="'weekly-replicate-' + day"
            @click="openReplicate(day)"
          >
            Replicar
          </AppButton>
        </div>
      </div>
      <div
        v-for="(range, index) in ranges"
        :key="index"
        class="mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2"
      >
        <label>
          Desde
          <input
            class="field"
            type="time"
            step="900"
            :value="time(range.start)"
            :data-testid="'weekly-start-' + day + '-' + index"
            @change="updateRange(day, index, 'start', ($event.target as HTMLInputElement).value)"
          />
        </label>
        <label>
          Hasta
          <input
            class="field"
            type="time"
            step="900"
            :value="time(range.end)"
            :data-testid="'weekly-end-' + day + '-' + index"
            @change="updateRange(day, index, 'end', ($event.target as HTMLInputElement).value)"
          />
        </label>
        <AppButton
          size="sm"
          variant="ghost"
          :data-testid="'weekly-remove-' + day + '-' + index"
          @click="removeRange(day, index)"
        >
          Quitar
        </AppButton>
      </div>
      <p
        v-if="dayError(day)"
        role="alert"
        class="mt-2 text-xs text-[var(--color-danger)]"
        :data-testid="'weekly-error-' + day"
      >
        {{ dayError(day) }}
      </p>
    </section>

    <AppModal :open="replicateOpen" title="Replicar horario" :description="replicateSource !== null ? WEEKDAY_NAMES[replicateSource] : ''" @close="replicateOpen = false">
      <div data-testid="weekly-replicate-modal" class="grid gap-2 text-sm">
        <p class="font-medium text-ink">Días de destino</p>
        <template v-for="(name, day) in WEEKDAY_NAMES" :key="'replicate-' + day">
          <label v-if="day !== replicateSource" class="flex items-center gap-2">
            <input
              v-model="replicateTargets"
              type="checkbox"
              :value="day"
              :data-testid="'weekly-replicate-target-' + day"
            />
            {{ name }}
          </label>
        </template>
        <p v-if="replicateError" role="alert" class="text-xs text-[var(--color-danger)]">
          {{ replicateError }}
        </p>
      </div>
      <template #actions>
        <AppButton variant="ghost" data-testid="weekly-replicate-cancel" @click="replicateOpen = false">
          Cancelar
        </AppButton>
        <AppButton :disabled="!replicateTargets.length" data-testid="weekly-replicate-apply" @click="applyReplicate">
          Aplicar
        </AppButton>
      </template>
    </AppModal>

    <AppModal :open="conflictOpen" title="Citas fuera del horario" @close="conflictOpen = false">
      <div data-testid="weekly-affected" class="grid gap-2 text-sm">
        <template v-if="scope === 'practice'">
          <p class="font-medium text-[var(--color-danger)]">
            Hay {{ conflictImpact.total }}
            {{ conflictImpact.total === 1 ? "cita que quedaría" : "citas que quedarían" }} fuera del horario
            predeterminado en
            {{ conflictImpact.rows.length === 1 ? "1 profesional" : conflictImpact.rows.length + " profesionales" }}.
          </p>
          <ul class="space-y-1">
            <li v-for="row in conflictImpact.rows" :key="row.id">
              {{ row.name }} · {{ row.count }} {{ row.count === 1 ? "cita" : "citas" }}
            </li>
          </ul>
        </template>
        <template v-else>
          <p class="font-medium text-[var(--color-danger)]">
            Hay {{ conflictImpact.total }}
            {{ conflictImpact.total === 1 ? "cita que quedaría" : "citas que quedarían" }} fuera del horario.
          </p>
          <ul class="space-y-1">
            <li v-for="event in conflictImpact.events" :key="event.id">
              {{ event.date.split("-").reverse().join("/") }} · {{ event.start }} · {{ event.patient }}
            </li>
          </ul>
        </template>
        <label class="mt-1 flex items-start gap-2">
          <input v-model="agreed" data-testid="weekly-keep-bookings" type="checkbox" class="mt-1" />
          <span>Mantener las citas existentes sin moverlas ni cancelarlas.</span>
        </label>
      </div>
      <template #actions>
        <AppButton variant="ghost" data-testid="weekly-conflict-cancel" @click="conflictOpen = false">
          Cancelar
        </AppButton>
        <AppButton :disabled="!agreed" data-testid="weekly-conflict-confirm" @click="confirmConflict">
          Guardar
        </AppButton>
      </template>
    </AppModal>
    </template>
    <AppOperationFeedback
      v-else
      :ack="ack"
      inline-ack
      @acknowledge="acknowledgeOutcome"
    />
  </div>
</template>

<style scoped>
.field {
  display: block;
  width: 100%;
  min-width: 0;
  margin-top: 0.25rem;
  border-radius: 0.5rem;
  border: 1px solid var(--color-line);
  background: var(--color-surface);
  color: var(--color-ink);
  padding: 0.55rem;
  font-size: 0.875rem;
}
</style>
