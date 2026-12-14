<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { CalendarClock, ChevronDown, LockKeyhole, SlidersHorizontal } from "lucide-vue-next";
import AppAutocomplete from "../../Components/AppAutocomplete.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppModal from "../../Components/AppModal.vue";
import type { MockSession } from "../Shared/identity";
import { dateKey } from "../../Data/agenda";
import { scheduleFor } from "./schedule";
import { bookingLimit, type BookingRules } from "./booking";
import LeadTimeFields from "./LeadTimeFields.vue";
import RangeCalendar from "./RangeCalendar.vue";
import { agendaAccess, conflicts, contains, describe, minutes, team, time, type Block, type Period } from "./blocks";
import { affectedAppointments, clearWeek, cloneWeek, inheritsWeek, practiceWeek, readWeek, validateWeek,
  WEEKDAY_NAMES, writePracticeWeek, writeWeek, type WeekSchedule } from "./weekly";

const props = defineProps<{ practiceId: string; session: MockSession }>();
const access = agendaAccess(props.session, props.practiceId);
const roster = team(props.practiceId).filter(p => access.admin || p.id === access.own);
const target = ref(roster.find(p => p.id === access.own)?.id ?? roster.find(p => p.active)?.id ?? roster[0]?.id ?? "");
const options = roster.map(p => ({ value: p.id, label: p.name, note: p.active ? "" : "Inactivo" }));
const chosen = computed({
  get: () => target.value ? [target.value] : [],
  set: (ids: string[]) => { target.value = ids[0] ?? ""; },
});
const person = computed(() => roster.find(p => p.id === target.value));
const canBlock = computed(() => !!person.value && access.allowed(target.value));
const now = new Date();
const today = dateKey(now);
const rulesDraft = ref<BookingRules | null>(null);
const latest = computed(() => {
  const rules = access.bookingRules(target.value);
  return bookingLimit(today, rules.individual ?? rules.general);
});
const validRules = computed(() => {
  const rules = rulesDraft.value;
  return !!rules && !!bookingLimit(today, rules.general) && (!rules.individual || !!bookingLimit(today, rules.individual));
});
function saveBookingRules() {
  if (!rulesDraft.value || !access.saveRules(target.value, rulesDraft.value, today)) return;
  rulesDraft.value = null;
  selected.value = null;
  feedback.value = "Anticipación de reservas actualizada.";
}
const events = computed(() => {
  const list = scheduleFor(props.practiceId, target.value, now);
  if (access.own === target.value) return list;
  return list.map(e => e.state === "busy" ? { ...e, patient: "Cita", service: "Atención" } : e);
});
const blocks = computed(() => access.blocks(target.value).sort((a,b) => a.from.localeCompare(b.from) || a.start-b.start));
const count = computed(() => blocks.value.filter(b => contains(b,today)).length +
  events.value.filter(e => e.date === today && e.state === "blocked").length);
const blocking = ref(false);
const selected = ref<Period | null>(null);
const draft = ref<Period | null>(null);
const releasing = ref<Block | null>(null);
const detail = ref<HTMLDetailsElement>();
const editingPolicy = ref(false);
const policy = ref(access.policy());
const reason = ref("");
const agreed = ref(false);
const feedback = ref("");
const error = ref("");
const affected = computed(() => draft.value ? conflicts(draft.value,events.value) : []);
const validation = computed(() => draft.value ? access.check(target.value,draft.value,reason.value) : "");
const whole = computed(() => draft.value?.start === 0 && draft.value.end === 1440);
const week = computed(() => readWeek(props.practiceId, target.value));
const canEditHours = computed(() => !!person.value && (access.admin || access.own === target.value));
const editingHours = ref(false);
const hoursDraft = ref<WeekSchedule | null>(null);
const hoursAgreed = ref(false);
const copyFrom = ref(0);
const copyTargets = ref<number[]>([]);
const hoursError = computed(() => hoursDraft.value ? validateWeek(hoursDraft.value) : "");
const hoursAffected = computed(() => hoursDraft.value ? affectedAppointments(hoursDraft.value, events.value, today) : []);
const hoursScope = ref<"practice" | "individual">("individual");
const hoursRestore = ref(false);
/** Professionals that currently inherit the practice default. */
const inheritors = computed(() => roster.filter(p => inheritsWeek(props.practiceId, p.id)));
/** Practice-wide impact, aggregated per professional and without patient data. */
const practiceAffected = computed(() => {
  if (!hoursDraft.value || hoursScope.value !== "practice") return [];
  return inheritors.value
    .map(p => ({ id: p.id, name: p.name,
      count: affectedAppointments(hoursDraft.value!, scheduleFor(props.practiceId, p.id, now), today).length }))
    .filter(row => row.count > 0);
});
const practiceAffectedTotal = computed(() => practiceAffected.value.reduce((sum, row) => sum + row.count, 0));
const hoursPending = computed(() => hoursScope.value === "practice"
  ? practiceAffectedTotal.value : hoursAffected.value.length);
const hoursSummary = computed(() => {
  const schedule = week.value;
  const open = schedule.filter(day => day.length).length;
  const standard = schedule.every(day => day.length === 1 && day[0].start === 480 && day[0].end === 1080);
  if (!open) return "Horario semanal: todos los días cerrados.";
  if (standard) return "Horario semanal: 08:00–18:00 todos los días.";
  return "Horario semanal: " + open + (open === 1 ? " día con atención." : " días con atención.");
});

watch(blocking, () => {
  selected.value = null;
  if (blocking.value) feedback.value = "";
});
watch([target, canBlock], () => {
  blocking.value = false;
  selected.value = draft.value = releasing.value = null;
  rulesDraft.value = null;
  editingHours.value = false;
  hoursDraft.value = null;
  hoursRestore.value = false;
  hoursScope.value = "individual";
  feedback.value = "";
  if (detail.value) detail.value.open = false;
});
watch(draft, () => { agreed.value = false; error.value = ""; }, { deep: true });
watch(hoursDraft, () => { hoursAgreed.value = false; }, { deep: true });

function create(period: Period) {
  if (!canBlock.value || !blocking.value || draft.value) return;
  selected.value = null;
  agreed.value = false;
  error.value = "";
  reason.value = feedback.value = "";
  draft.value = { ...period };
}
function changeHours(all: boolean) {
  if (draft.value) Object.assign(draft.value, all ? { start: 0, end: 1440 } : { start: 9*60, end: 10*60 });
}
function confirm() {
  if (!draft.value) return;
  error.value = access.add(target.value,draft.value,reason.value,events.value,agreed.value);
  if (!error.value) {
    feedback.value = "Bloqueo creado · " + describe(draft.value);
    draft.value = selected.value = null;
    blocking.value = false;
  }
}
function inspect(id: number) {
  if (!detail.value) return;
  detail.value.open = true;
  document.getElementById("period-" + id)?.focus();
}
function release() {
  if (!releasing.value || !access.removable(releasing.value)) return;
  access.remove(releasing.value.id);
  releasing.value = null;
  feedback.value = "Bloqueo eliminado. Las citas y las pausas se mantienen.";
}
function savePolicy() {
  access.update(policy.value);
  editingPolicy.value = false;
  feedback.value = "Permisos actualizados para esta consulta.";
}
function openHours() {
  if (!canEditHours.value) return;
  hoursScope.value = "individual";
  hoursRestore.value = false;
  hoursDraft.value = readWeek(props.practiceId, target.value);
  hoursAgreed.value = false;
  copyFrom.value = 0;
  copyTargets.value = [];
  editingHours.value = true;
}
function closeHours() {
  editingHours.value = false;
  hoursDraft.value = null;
  hoursRestore.value = false;
  hoursScope.value = "individual";
}
/** Reuse the same editor for the practice default or the individual schedule. */
function setScope(scope: "practice" | "individual") {
  if (scope === "practice" && !access.admin) return;
  hoursScope.value = scope;
  hoursRestore.value = false;
  hoursDraft.value = cloneWeek(scope === "practice"
    ? practiceWeek(props.practiceId) : readWeek(props.practiceId, target.value));
  hoursAgreed.value = false;
  copyTargets.value = [];
}
function restoreHours() {
  if (!canEditHours.value) return;
  hoursRestore.value = true;
  hoursDraft.value = practiceWeek(props.practiceId);
  hoursAgreed.value = false;
}
function addRange(day: number) {
  const schedule = hoursDraft.value;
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
function closeDay(day: number) {
  hoursDraft.value?.[day]?.splice(0);
}
function copyHours() {
  const schedule = hoursDraft.value;
  if (!schedule || !copyTargets.value.length) return;
  const source = schedule[copyFrom.value].map(range => ({ ...range }));
  for (const day of copyTargets.value) {
    if (day !== copyFrom.value) schedule[day] = source.map(range => ({ ...range }));
  }
  copyTargets.value = [];
}
function saveHours() {
  const schedule = hoursDraft.value;
  if (!schedule || !canEditHours.value || hoursError.value) return;
  if (hoursPending.value && !hoursAgreed.value) return;
  if (hoursScope.value === "practice") {
    if (!access.admin) return;
    writePracticeWeek(props.practiceId, schedule);
    feedback.value = "Horario de la consulta actualizado. Los horarios personalizados se mantienen.";
  } else if (hoursRestore.value) {
    clearWeek(props.practiceId, target.value);
    feedback.value = "Se restauró el horario heredado de la consulta. Las citas existentes se mantienen.";
  } else {
    writeWeek(props.practiceId, target.value, schedule);
    feedback.value = "Horario semanal guardado. Las citas existentes se mantienen.";
  }
  closeHours();
}
</script>

<template>
  <header class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <p class="text-xs font-semibold uppercase tracking-wide text-primary">{{ access.admin ? "Administración" : "Área profesional" }}</p>
      <h1 class="mt-1 text-2xl font-bold tracking-tight text-ink">{{ access.admin ? "Agendas del equipo" : "Mi agenda" }}</h1>
    </div>
    <div v-if="access.admin" class="flex flex-wrap gap-2">
      <AppButton v-if="person" variant="secondary" size="sm" data-testid="booking-open" @click="rulesDraft = access.bookingRules(target)">
        <CalendarClock class="size-4" /> Anticipación de reservas
      </AppButton>
      <AppButton variant="secondary" size="sm" @click="policy = access.policy(); editingPolicy = true">
        <SlidersHorizontal class="size-4" /> Permisos de bloqueo
      </AppButton>
    </div>
  </header>
  <AppCard v-if="roster.length" accent="primary">
    <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
      <AppAutocomplete v-if="access.admin" id="agenda-professional" v-model="chosen"
        class="w-full sm:max-w-sm" label="Agenda de" :options="options" :multiple="false" placeholder="Buscar profesional" />
      <dl v-if="person" class="flex flex-wrap gap-4 text-sm text-ink" data-testid="agenda-summary">
        <div class="flex items-center gap-2">
          <dt>Sesiones de hoy</dt><dd class="text-xl font-bold text-primary">{{ events.filter(e => e.date === today && e.state === "busy").length }}</dd>
        </div>
        <div class="flex items-center gap-2">
          <dt>Bloqueos de hoy</dt><dd class="text-xl font-bold" data-testid="today-blocks">{{ count }}</dd>
        </div>
      </dl>
    </div>
    <div v-if="canEditHours" class="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
      <p class="text-xs text-muted" data-testid="weekly-hours-summary">{{ hoursSummary }}
        <span class="ml-1 rounded-full bg-canvas px-2 py-0.5 text-[11px]" data-testid="weekly-hours-origin">{{ inheritsWeek(practiceId, target) ? "Heredado" : "Personalizado" }}</span>
        <span class="inline-block" data-testid="booking-limit">Reservas hasta el {{ latest.split("-").reverse().join("/") }} inclusive.</span>
      </p>
      <AppButton size="sm" variant="secondary" data-testid="weekly-hours-open" @click="openHours">
        <CalendarClock class="size-4" /> Horario semanal
      </AppButton>
    </div>
    <p v-if="!person" class="text-sm text-muted">Elige un profesional para ver su agenda.</p>
    <template v-else>
    <details ref="detail" class="group mb-3 rounded-lg border border-line" data-testid="block-list">
      <summary class="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm font-medium">
        <LockKeyhole class="size-4 text-primary" /> Períodos bloqueados
        <span class="rounded-full bg-canvas px-2 text-xs">{{ blocks.length }}</span>
        <ChevronDown class="ml-auto size-4 group-open:rotate-180" />
      </summary>
      <div class="max-h-56 overflow-y-auto border-t border-line px-3 text-sm">
        <p v-if="!blocks.length" class="py-3 text-muted">No hay bloqueos adicionales.</p>
        <div v-for="item in blocks" :id="'period-' + item.id" :key="item.id" tabindex="-1"
          class="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 last:border-0 focus:bg-canvas">
          <div class="min-w-0">
            <p class="font-semibold">{{ describe(item) }}</p>
            <p class="break-words text-xs text-muted">{{ item.administrative ? "Administración" : "Personal" }}{{ item.reason ? " · " + item.reason : "" }}</p>
          </div>
          <AppButton v-if="access.removable(item)" size="sm" variant="secondary" @click="releasing = item">Liberar</AppButton>
        </div>
      </div>
    </details>
    <p v-if="!canBlock" class="mb-3 text-sm text-muted">Los bloqueos de tu agenda los gestiona la administración de la consulta.</p>
    <p v-if="feedback && !selected" role="status" class="mb-3 text-xs text-primary">{{ feedback }}</p>
    <div v-if="selected" class="tint-primary mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg p-3">
      <p data-testid="agenda-selection" class="text-sm font-semibold">{{ describe(selected) }}</p>
      <div class="flex flex-wrap gap-1">
        <AppButton size="sm" variant="ghost" @click="selected = null">Limpiar selección</AppButton>
      </div>
    </div>
    <RangeCalendar :key="target" v-model="selected" v-model:blocking="blocking" :events="events" :blocks="blocks" :can-block="canBlock"
      :today="today" :latest="latest" :week="week" @create="create" @inspect="inspect" />
    </template>
  </AppCard>
  <p v-else>Sin profesionales disponibles en esta consulta.</p>

  <AppModal v-if="access.admin" :open="!!rulesDraft" title="Anticipación de reservas"
    description="Define con cuánta anticipación se puede pedir una hora. Las citas existentes se mantienen." @close="rulesDraft = null">
    <form v-if="rulesDraft && person" id="booking-form" class="dialog-body" @submit.prevent="saveBookingRules">
      <LeadTimeFields v-model="rulesDraft.general" label="Plazo general de la consulta" />
      <p class="text-xs text-muted">Aplica a todos los profesionales sin plazo propio.</p>
      <label class="flex items-center gap-2">
        <input type="checkbox" :checked="!!rulesDraft.individual" data-testid="booking-override"
          @change="rulesDraft.individual = ($event.target as HTMLInputElement).checked ? { ...rulesDraft.general } : null" />
        Usar un plazo propio para {{ person.name }}
      </label>
      <LeadTimeFields v-if="rulesDraft.individual" v-model="rulesDraft.individual" label="Plazo individual" />
      <p v-if="validRules" class="text-xs text-primary">{{ person.name }} · Reservas hasta el
        {{ bookingLimit(today, rulesDraft.individual ?? rulesDraft.general).split("-").reverse().join("/") }} inclusive.
      </p>
      <p v-else role="alert">Ingresa un plazo entero positivo con una fecha válida.</p>
    </form>
    <template #actions>
      <AppButton variant="ghost" @click="rulesDraft = null">Cancelar</AppButton>
      <AppButton form="booking-form" type="submit" :disabled="!validRules">Guardar plazos</AppButton>
    </template>
  </AppModal>

  <AppModal :open="!!draft" title="Bloquear período" :description="person?.name" @close="draft = null">
    <form v-if="draft" id="block-form" autocomplete="off" class="dialog-body" @submit.prevent="confirm">
      <div class="grid grid-cols-2 gap-2">
        <label>Desde<input v-model="draft.from" class="field" type="date" required /></label>
        <label>Hasta<input v-model="draft.to" class="field" type="date" required /></label>
      </div>
      <label class="flex items-center gap-2"><input type="checkbox" :checked="whole" @change="changeHours(($event.target as HTMLInputElement).checked)" /> Todo el día</label>
      <div v-if="!whole" class="grid grid-cols-2 gap-2">
        <label>Inicio<input class="field" type="time" :value="time(draft.start)" required @change="draft.start = minutes(($event.target as HTMLInputElement).value)" /></label>
        <label>Fin<input class="field" type="time" :value="time(draft.end)" required @change="draft.end = minutes(($event.target as HTMLInputElement).value)" /></label>
      </div>
      <p class="tint-primary rounded-lg p-3 text-sm font-semibold text-primary" role="status">{{ describe(draft) }}</p>
      <label>Motivo (opcional)
        <input v-model="reason" :list="access.admin ? 'block-reasons' : undefined" maxlength="100"
          class="field" data-testid="block-reason" autocomplete="off" :placeholder="access.admin ? 'Busca o escribe un motivo' : 'Escribe un motivo personal'" />
      </label>
      <datalist v-if="access.admin" id="block-reasons">
        <option v-for="option in access.reasons()" :key="option" :value="option" />
      </datalist>
      <label v-if="affected.length" class="flex items-start gap-2 rounded-lg bg-canvas p-3">
        <input v-model="agreed" data-testid="keep-bookings" type="checkbox" class="mt-1" />
        <span>Hay {{ affected.length }} {{ affected.length === 1 ? "cita en este período" : "citas en este período" }}. Mantener las citas sin moverlas ni cancelarlas.</span>
      </label>
      <p v-if="validation || error" role="alert" class="text-sm text-[var(--color-danger)]">{{ validation || error }}</p>
    </form>
    <template #actions>
      <AppButton variant="ghost" @click="draft = null">Cancelar</AppButton>
      <AppButton :disabled="!!validation || (!!affected.length && !agreed)" type="submit" form="block-form">{{ whole && draft && draft.from !== draft.to ? "Confirmar bloqueo de días completos" : "Confirmar bloqueo" }}</AppButton>
    </template>
  </AppModal>
  <AppModal :open="!!releasing" title="¿Liberar este período?" :description="releasing ? describe(releasing) : ''" @close="releasing = null">
    <template #actions>
      <AppButton variant="ghost" @click="releasing = null">Cancelar</AppButton>
      <AppButton @click="release">Confirmar liberación</AppButton>
    </template>
  </AppModal>
  <AppModal v-if="access.admin" :open="editingPolicy" title="Permisos de bloqueo" @close="editingPolicy = false">
    <div class="dialog-body">
      <p>¿Quién puede bloquear su propia agenda?</p>
      <label><input v-model="policy.mode" type="radio" value="all" /> Todos los profesionales</label>
      <label><input v-model="policy.mode" type="radio" value="none" /> Nadie</label>
      <label><input v-model="policy.mode" type="radio" value="some" /> Solo los seleccionados</label>
      <AppAutocomplete v-if="policy.mode === 'some'" id="block-allowed" v-model="policy.ids"
        label="Profesionales habilitados" :options="options" placeholder="Buscar por nombre" />
      <p class="text-xs text-muted">La administración siempre puede gestionar los bloqueos del equipo. Los períodos ya creados se mantienen.</p>
    </div>
    <template #actions>
      <AppButton variant="ghost" @click="editingPolicy = false">Cancelar</AppButton>
      <AppButton :disabled="policy.mode === 'some' && !policy.ids.length" @click="savePolicy">Guardar permisos</AppButton>
    </template>
  </AppModal>
  <AppModal :open="editingHours" title="Horario semanal" :description="person?.name" @close="closeHours">
    <div v-if="hoursDraft" class="dialog-body" data-testid="weekly-editor">
      <div v-if="access.admin" role="group" aria-label="Ámbito del horario" class="flex flex-wrap gap-1 rounded-lg border border-line bg-canvas p-1">
        <button type="button" data-testid="weekly-scope-practice" :aria-pressed="hoursScope === 'practice'"
          class="rounded-md px-3 py-1.5 text-xs font-semibold" :class="hoursScope === 'practice' ? 'bg-brand text-[var(--ls-primary-ink)]' : 'text-muted'"
          @click="setScope('practice')">Predeterminado de la consulta</button>
        <button type="button" data-testid="weekly-scope-individual" :aria-pressed="hoursScope === 'individual'"
          class="rounded-md px-3 py-1.5 text-xs font-semibold" :class="hoursScope === 'individual' ? 'bg-brand text-[var(--ls-primary-ink)]' : 'text-muted'"
          @click="setScope('individual')">{{ person?.name }}</button>
      </div>
      <p class="text-xs text-muted" data-testid="weekly-scope-hint">
        <template v-if="hoursScope === 'practice'">Horario predeterminado de la consulta. Lo heredan
          {{ inheritors.length === 1 ? "1 profesional" : inheritors.length + " profesionales" }} y los horarios personalizados no cambian.</template>
        <template v-else>Horario recurrente de atención de {{ person?.name }}. Al guardar queda como horario personalizado.</template>
      </p>
      <div v-if="hoursScope === 'individual'" class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-2 py-1.5 text-xs">
        <span data-testid="weekly-origin">
          <template v-if="hoursRestore">Se restaurará el horario heredado de la consulta.</template>
          <template v-else-if="inheritsWeek(practiceId, target)">Heredado del horario de la consulta.</template>
          <template v-else>Personalizado para {{ person?.name }}.</template>
        </span>
        <AppButton v-if="!hoursRestore && !inheritsWeek(practiceId, target)" size="sm" variant="ghost"
          data-testid="weekly-restore" @click="restoreHours">Restaurar herencia</AppButton>
      </div>
      <p class="text-xs text-muted">Horario recurrente de atención. Los tramos se aplican a las semanas siguientes y usan pasos de 15 minutos.</p>
      <section v-for="(ranges, day) in hoursDraft" :key="day" class="rounded-lg border border-line p-2" :data-testid="'weekly-day-' + day">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <strong class="text-sm">{{ WEEKDAY_NAMES[day] }}</strong>
          <span v-if="!ranges.length" class="text-xs text-muted" :data-testid="'weekly-closed-' + day">Cerrado</span>
          <div class="flex flex-wrap gap-1">
            <AppButton v-if="ranges.length" size="sm" variant="ghost" :data-testid="'weekly-close-' + day" @click="closeDay(day)">Cerrar día</AppButton>
            <AppButton size="sm" variant="secondary" :data-testid="'weekly-add-' + day" @click="addRange(day)">Agregar tramo</AppButton>
          </div>
        </div>
        <div v-for="(range, index) in ranges" :key="index" class="mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
          <label>Desde
            <input class="field" type="time" step="900" :value="time(range.start)" :data-testid="'weekly-start-' + day + '-' + index"
              @change="range.start = minutes(($event.target as HTMLInputElement).value)" />
          </label>
          <label>Hasta
            <input class="field" type="time" step="900" :value="time(range.end)" :data-testid="'weekly-end-' + day + '-' + index"
              @change="range.end = minutes(($event.target as HTMLInputElement).value)" />
          </label>
          <AppButton size="sm" variant="ghost" :data-testid="'weekly-remove-' + day + '-' + index" @click="ranges.splice(index, 1)">Quitar</AppButton>
        </div>
      </section>
      <section class="rounded-lg border border-line p-2">
        <p class="text-sm font-semibold">Copiar horario</p>
        <div class="mt-2 flex flex-wrap items-end gap-2">
          <label class="min-w-32">Desde
            <select v-model.number="copyFrom" class="field" data-testid="weekly-copy-source">
              <option v-for="(name, day) in WEEKDAY_NAMES" :key="name" :value="day">{{ name }}</option>
            </select>
          </label>
          <div class="flex flex-wrap gap-2">
            <label v-for="(name, day) in WEEKDAY_NAMES" :key="'copy-' + day" class="flex items-center gap-1 text-xs">
              <input v-model="copyTargets" type="checkbox" :value="day" :data-testid="'weekly-copy-' + day" />{{ name }}
            </label>
          </div>
          <AppButton size="sm" variant="secondary" :disabled="!copyTargets.length" data-testid="weekly-copy-apply" @click="copyHours">Copiar</AppButton>
        </div>
      </section>
      <p v-if="hoursError" role="alert" class="text-sm text-[var(--color-danger)]" data-testid="weekly-error">{{ hoursError }}</p>
      <div v-if="practiceAffected.length" data-testid="weekly-affected" class="rounded-lg bg-canvas p-3 text-sm">
        <p class="font-medium text-[var(--color-danger)]">Hay {{ practiceAffectedTotal }} {{ practiceAffectedTotal === 1 ? "cita que quedaría" : "citas que quedarían" }} fuera del horario predeterminado
          en {{ practiceAffected.length === 1 ? "1 profesional" : practiceAffected.length + " profesionales" }}.</p>
        <ul class="mt-1 space-y-1">
          <li v-for="row in practiceAffected" :key="row.id">{{ row.name }} · {{ row.count }} {{ row.count === 1 ? "cita" : "citas" }}</li>
        </ul>
        <label class="mt-2 flex items-start gap-2">
          <input v-model="hoursAgreed" data-testid="weekly-keep-bookings" type="checkbox" class="mt-1" />
          <span>Mantener las citas existentes sin moverlas ni cancelarlas.</span>
        </label>
      </div>
      <div v-else-if="hoursScope === 'individual' && hoursAffected.length" data-testid="weekly-affected" class="rounded-lg bg-canvas p-3 text-sm">
        <p class="font-medium text-[var(--color-danger)]">Hay {{ hoursAffected.length }} {{ hoursAffected.length === 1 ? "cita que quedaría" : "citas que quedarían" }} fuera del horario.</p>
        <ul class="mt-1 space-y-1">
          <li v-for="event in hoursAffected" :key="event.id">
            {{ event.date.split("-").reverse().join("/") }} · {{ event.start }} · {{ event.patient }}
          </li>
        </ul>
        <label class="mt-2 flex items-start gap-2">
          <input v-model="hoursAgreed" data-testid="weekly-keep-bookings" type="checkbox" class="mt-1" />
          <span>Mantener las citas existentes sin moverlas ni cancelarlas.</span>
        </label>
      </div>
    </div>
    <template #actions>
      <AppButton variant="ghost" data-testid="weekly-cancel" @click="closeHours">Cancelar</AppButton>
      <AppButton :disabled="!!hoursError || (hoursPending > 0 && !hoursAgreed)" data-testid="weekly-save" @click="saveHours">Guardar horario</AppButton>
    </template>
  </AppModal>
</template>

<style scoped>
.field { display: block; width: 100%; min-width: 0; margin-top: .25rem; border-radius: .5rem; border: 1px solid var(--color-line); background: var(--color-surface); color: var(--color-ink); padding: .55rem; font-size: .875rem; }
.dialog-body { display: grid; gap: .875rem; font-size: .875rem; max-height: 55dvh; overflow-y: auto; padding: 2px; }
.dialog-body :deep([role=listbox]) { position: static; max-height: 8rem; }
.dialog-body label { min-width: 0; }
</style>
