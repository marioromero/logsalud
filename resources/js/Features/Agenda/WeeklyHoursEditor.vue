<script setup lang="ts">
import { computed, ref, watch } from "vue";
import AppButton from "../../Components/AppButton.vue";
import { dateKey } from "../../Data/agenda";
import { minutes, team, time } from "./blocks";
import { scheduleFor } from "./schedule";
import {
  affectedAppointments,
  clearWeek,
  cloneWeek,
  inheritsWeek,
  practiceWeek,
  readWeek,
  validateWeek,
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
  (event: "saved", message: string): void;
  (event: "dirty", value: boolean): void;
  (event: "request-restore"): void;
}>();

const now = new Date();
const today = dateKey(now);
const admin = props.admin;
const draft = ref<WeekSchedule | null>(null);
const restore = ref(false);
const restoreBaseline = ref<WeekSchedule | null>(null);
const confirmRestore = ref(false);
const agreed = ref(false);
const copyFrom = ref(0);
const copyTargets = ref<number[]>([]);

const inheritors = computed(() =>
  team(props.practiceId).filter((person) => inheritsWeek(props.practiceId, person.id)),
);

/** Administrative edits must never expose patient names. */
const events = computed(() => {
  const list = scheduleFor(props.practiceId, props.professionalId, now);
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

function serialize(week: WeekSchedule | null): string {
  return week ? JSON.stringify(week) : "";
}

/** Restore is only pending until a manual edit changes the inherited draft. */
const restoreIsExact = computed(
  () =>
    restore.value &&
    !!draft.value &&
    !!restoreBaseline.value &&
    serialize(draft.value) === serialize(restoreBaseline.value),
);

const dirty = computed(() => {
  if (!draft.value) return false;
  if (serialize(draft.value) !== serialize(savedWeek.value)) return true;
  return (
    props.scope === "individual" &&
    restore.value &&
    !inheritsWeek(props.practiceId, props.professionalId)
  );
});

const hoursError = computed(() => (draft.value ? validateWeek(draft.value) : ""));

const hoursAffected = computed(() =>
  draft.value ? affectedAppointments(draft.value, events.value, today) : [],
);

const practiceAffected = computed(() => {
  if (!draft.value || props.scope !== "practice") return [];
  return inheritors.value
    .map((person) => ({
      id: person.id,
      name: person.name,
      count: affectedAppointments(
        draft.value as WeekSchedule,
        scheduleFor(props.practiceId, person.id, now),
        today,
      ).length,
    }))
    .filter((row) => row.count > 0);
});

const practiceAffectedTotal = computed(() =>
  practiceAffected.value.reduce((sum, row) => sum + row.count, 0),
);

const hoursPending = computed(() =>
  props.scope === "practice" ? practiceAffectedTotal.value : hoursAffected.value.length,
);

function load(): void {
  confirmRestore.value = false;
  restore.value = false;
  restoreBaseline.value = null;
  draft.value = cloneWeek(
    props.scope === "practice"
      ? practiceWeek(props.practiceId)
      : readWeek(props.practiceId, props.professionalId),
  );
  agreed.value = false;
  copyFrom.value = 0;
  copyTargets.value = [];
}

function restoreHours(): void {
  confirmRestore.value = false;
  const inherited = practiceWeek(props.practiceId);
  restore.value = true;
  restoreBaseline.value = cloneWeek(inherited);
  draft.value = cloneWeek(inherited);
  agreed.value = false;
}

function requestRestore(): void {
  if (props.guardRestore) {
    emit("request-restore");
    return;
  }
  if (dirty.value) {
    confirmRestore.value = true;
    return;
  }
  restoreHours();
}

function addRange(day: number): void {
  const schedule = draft.value;
  if (!schedule) return;
  const ranges = schedule[day];
  if (!ranges.length) {
    ranges.push({ start: 8 * 60, end: 18 * 60 });
    return;
  }
  const last = ranges[ranges.length - 1];
  if (last.end + 60 <= 1440) {
    ranges.push({ start: last.end, end: last.end + 60 });
    return;
  }
  const first = ranges[0];
  if (first.start >= 60) ranges.unshift({ start: first.start - 60, end: first.start });
}

function closeDay(day: number): void {
  draft.value?.[day]?.splice(0);
}

function copyHours(): void {
  const schedule = draft.value;
  if (!schedule || !copyTargets.value.length) return;
  const source = schedule[copyFrom.value].map((range) => ({ ...range }));
  for (const day of copyTargets.value) {
    if (day !== copyFrom.value) schedule[day] = source.map((range) => ({ ...range }));
  }
  copyTargets.value = [];
}

function save(): void {
  const schedule = draft.value;
  if (!schedule || hoursError.value) return;
  if (hoursPending.value && !agreed.value) return;

  let message = "";
  if (props.scope === "practice") {
    if (!admin) return;
    writePracticeWeek(props.practiceId, schedule);
    message = "Horario general actualizado. Los horarios personalizados se mantienen.";
    load();
  } else if (restore.value && restoreIsExact.value) {
    clearWeek(props.practiceId, props.professionalId);
    message = "Horario heredado restaurado. Las citas existentes se mantienen.";
    load();
  } else {
    // A manual edit after restoring inheritance is saved as an individual override.
    writeWeek(props.practiceId, props.professionalId, schedule);
    message = "Horario personalizado guardado. Las citas existentes se mantienen.";
    load();
  }
  emit("saved", message);
}

watch(draft, () => {
  agreed.value = false;
  if (!restoreIsExact.value) {
    restore.value = false;
    restoreBaseline.value = null;
  }
}, { deep: true });

watch(
  () => props.professionalId,
  () => {
    if (props.scope === "practice") return;
    load();
    if (props.startInRestore) restoreHours();
  },
);

watch(dirty, (value) => emit("dirty", value), { immediate: true });

load();
if (props.startInRestore && props.scope === "individual") restoreHours();
</script>

<template>
  <div v-if="draft" data-testid="weekly-editor" class="grid gap-3.5 text-sm">
    <div
      v-if="scope === 'individual'"
      class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-2 py-1.5 text-xs"
    >
      <span data-testid="weekly-origin">
        <template v-if="restore">Se restaurará el horario heredado de la consulta.</template>
        <template v-else-if="inheritsWeek(practiceId, professionalId)">Heredado del horario de la consulta.</template>
        <template v-else>Personalizado para {{ professionalName }}.</template>
      </span>
      <AppButton
        v-if="!confirmRestore && !restore && !inheritsWeek(practiceId, professionalId)"
        size="sm"
        variant="ghost"
        data-testid="weekly-restore"
        @click="requestRestore"
      >
        Restaurar herencia
      </AppButton>
    </div>

    <div v-if="confirmRestore" class="rounded-lg border border-line bg-canvas p-3 text-xs"
      data-testid="weekly-restore-confirm" role="alert">
      <p>Hay cambios sin guardar. Si continúas, se descartan.</p>
      <div class="mt-2 flex flex-wrap gap-2">
        <AppButton size="sm" variant="ghost" data-testid="weekly-restore-keep" @click="confirmRestore = false">
          Seguir editando
        </AppButton>
        <AppButton size="sm" data-testid="weekly-restore-discard" @click="restoreHours">
          Descartar y continuar
        </AppButton>
      </div>
    </div>

    <section
      v-for="(ranges, day) in draft"
      :key="day"
      class="rounded-lg border border-line p-2"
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
            @change="range.start = minutes(($event.target as HTMLInputElement).value)"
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
            @change="range.end = minutes(($event.target as HTMLInputElement).value)"
          />
        </label>
        <AppButton
          size="sm"
          variant="ghost"
          :data-testid="'weekly-remove-' + day + '-' + index"
          @click="ranges.splice(index, 1)"
        >
          Quitar
        </AppButton>
      </div>
    </section>

    <section class="rounded-lg border border-line p-2">
      <p class="text-sm font-semibold">Copiar horario</p>
      <div class="mt-2 flex flex-wrap items-end gap-2">
        <label class="min-w-32">
          Desde
          <select v-model.number="copyFrom" class="field" data-testid="weekly-copy-source">
            <option v-for="(name, day) in WEEKDAY_NAMES" :key="name" :value="day">{{ name }}</option>
          </select>
        </label>
        <div class="flex flex-wrap gap-2">
          <label v-for="(name, day) in WEEKDAY_NAMES" :key="'copy-' + day" class="flex items-center gap-1 text-xs">
            <input v-model="copyTargets" type="checkbox" :value="day" :data-testid="'weekly-copy-' + day" />{{ name }}
          </label>
        </div>
        <AppButton
          size="sm"
          variant="secondary"
          :disabled="!copyTargets.length"
          data-testid="weekly-copy-apply"
          @click="copyHours"
        >
          Copiar
        </AppButton>
      </div>
    </section>

    <p v-if="hoursError" role="alert" class="text-sm text-[var(--color-danger)]" data-testid="weekly-error">
      {{ hoursError }}
    </p>

    <div v-if="practiceAffected.length" data-testid="weekly-affected" class="rounded-lg bg-canvas p-3 text-sm">
      <p class="font-medium text-[var(--color-danger)]">
        Hay {{ practiceAffectedTotal }}
        {{ practiceAffectedTotal === 1 ? "cita que quedaría" : "citas que quedarían" }} fuera del horario
        predeterminado en
        {{ practiceAffected.length === 1 ? "1 profesional" : practiceAffected.length + " profesionales" }}.
      </p>
      <ul class="mt-1 space-y-1">
        <li v-for="row in practiceAffected" :key="row.id">
          {{ row.name }} · {{ row.count }} {{ row.count === 1 ? "cita" : "citas" }}
        </li>
      </ul>
      <label class="mt-2 flex items-start gap-2">
        <input v-model="agreed" data-testid="weekly-keep-bookings" type="checkbox" class="mt-1" />
        <span>Mantener las citas existentes sin moverlas ni cancelarlas.</span>
      </label>
    </div>

    <div
      v-else-if="scope === 'individual' && hoursAffected.length"
      data-testid="weekly-affected"
      class="rounded-lg bg-canvas p-3 text-sm"
    >
      <p class="font-medium text-[var(--color-danger)]">
        Hay {{ hoursAffected.length }}
        {{ hoursAffected.length === 1 ? "cita que quedaría" : "citas que quedarían" }} fuera del horario.
      </p>
      <ul class="mt-1 space-y-1">
        <li v-for="event in hoursAffected" :key="event.id">
          {{ event.date.split("-").reverse().join("/") }} · {{ event.start }} · {{ event.patient }}
        </li>
      </ul>
      <label class="mt-2 flex items-start gap-2">
        <input v-model="agreed" data-testid="weekly-keep-bookings" type="checkbox" class="mt-1" />
        <span>Mantener las citas existentes sin moverlas ni cancelarlas.</span>
      </label>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <AppButton
        :disabled="!!hoursError || (hoursPending > 0 && !agreed)"
        data-testid="weekly-save"
        @click="save"
      >
        Guardar horario
      </AppButton>
    </div>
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
