<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { CalendarClock } from "lucide-vue-next";
import AppAutocomplete from "../../Components/AppAutocomplete.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppModal from "../../Components/AppModal.vue";
import type { MockSession } from "../Shared/identity";
import { dateKey } from "../../Data/agenda";
import type { AgendaEvent } from "../../Types";
import { scheduleFor } from "./schedule";
import { bookingLimit } from "./booking";
import RangeCalendar from "./RangeCalendar.vue";
import WeeklyHoursEditor from "./WeeklyHoursEditor.vue";
import { agendaAccess, conflicts, contains, describe, minutes, team, time, type Block, type Period } from "./blocks";
import { inheritsWeek, readWeek, weekSummary } from "./weekly";
import { appointmentEventsFor, createMockAgendaAdapter } from "./appointments";
import BookingPriceBreakdown from "./BookingPriceBreakdown.vue";
import StaffBookingForm from "./StaffBookingForm.vue";
import StaffAppointments from "./StaffAppointments.vue";
import type { Appointment, AppointmentPriceItem } from "../Shared/agenda";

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
const latest = computed(() => {
  const rules = access.bookingRules(target.value);
  return bookingLimit(today, rules.individual ?? rules.general);
});
const canManageClinical = computed(() => !!access.own && access.own === target.value);
const events = computed(() => {
  const redact = access.own !== target.value;
  const list = [
    ...scheduleFor(props.practiceId, target.value, now),
    ...appointmentEventsFor(props.practiceId, target.value, redact),
  ];
  if (!redact) return list;
  return list.map(e => e.state === "busy" ? { ...e, patient: "Cita", service: "Atención" } : e);
});
const canBook = computed(() =>
  !!person.value &&
  person.value.active &&
  !person.value.deleted &&
  (access.admin || canManageClinical.value),
);
const agendaAdapter = createMockAgendaAdapter();
const bookingOpen = ref(false);
const bookingDate = ref("");
const bookingStart = ref("");
const bookingProfessional = ref("");
const bookingFeedback = ref("");
const editingAppointment = ref<Appointment | null>(null);
const canEditActiveEvent = computed(
  () =>
    !!activeEvent.value &&
    activeEvent.value.id.startsWith("cita-") &&
    (access.admin || canManageClinical.value),
);
function openBooking(prefill?: { date?: string; start?: string }) {
  editingAppointment.value = null;
  bookingDate.value = prefill?.date ?? "";
  bookingStart.value = prefill?.start ?? "";
  bookingProfessional.value = target.value;
  bookingOpen.value = true;
}
function openEditBooking(appointment: Appointment) {
  editingAppointment.value = appointment;
  bookingDate.value = "";
  bookingStart.value = "";
  bookingProfessional.value = appointment.professionalId;
  activeEvent.value = null;
  bookingOpen.value = true;
}
function closeBooking() {
  bookingOpen.value = false;
  editingAppointment.value = null;
}
function editActiveEvent() {
  if (!activeEvent.value) {
    return;
  }
  const result = agendaAdapter.getForStaff(props.session, props.practiceId, activeEvent.value.id);
  if (result.status === "valid") {
    openEditBooking(result.data);
    return;
  }
  feedback.value = result.message;
}
function onBookSlot(period: Period) {
  openBooking({ date: period.from, start: time(period.start) });
}
function onBookingCreated(appointment: Appointment, updated = false) {
  closeBooking();
  bookingFeedback.value =
    `${updated ? "Reserva actualizada" : "Reserva confirmada"}: ${appointment.patient.givenName}, ` +
    `${appointment.date.split("-").reverse().join("/")} ${appointment.start}` +
    `${appointment.programName ? " · " + appointment.programName : ""}.`;
}
const blocks = computed(() => access.blocks(target.value).sort((a,b) => a.from.localeCompare(b.from) || a.start-b.start));
const count = computed(() => blocks.value.filter(b => contains(b,today)).length +
  events.value.filter(e => e.date === today && e.state === "blocked").length);
const blocking = ref(false);
const draft = ref<Period | null>(null);
const releasing = ref<Block | null>(null);
const blockDetail = ref<Block | null>(null);
const blocksOpen = ref(false);
const activeEvent = ref<AgendaEvent | null>(null);
const activeEventAppointment = ref<Appointment | null>(null);
const eventBreakdownOpen = ref(false);
const reason = ref("");
const agreed = ref(false);
const feedback = ref("");
const error = ref("");
const affected = computed(() => draft.value ? conflicts(draft.value,events.value) : []);
const validation = computed(() => draft.value ? access.check(target.value,draft.value,reason.value) : "");
const whole = computed(() => draft.value?.start === 0 && draft.value.end === 1440);
const week = computed(() => readWeek(props.practiceId, target.value));
/** Self-management only: administrative configuration lives in Administrador > Agenda. */
const canEditHours = computed(() => !!person.value && access.own === target.value);
const editingHours = ref(false);
const hoursDirty = ref(false);
const hoursRestore = ref(false);
const hoursRestoreAttempt = ref(0);
const hoursPending = ref<null | (() => void)>(null);
const hoursSummary = computed(() => weekSummary(week.value));
const activeEventEnd = computed(() =>
  activeEvent.value ? time(minutes(activeEvent.value.start) + activeEvent.value.duration) : "",
);
const activeEventItems = computed<AppointmentPriceItem[]>(() => {
  const appointment = activeEventAppointment.value;
  if (!appointment) {
    return [];
  }
  const price = appointment.price;
  if (Array.isArray(price.items) && price.items.length) {
    return price.items;
  }
  return [
    {
      treatmentId: price.treatmentId,
      treatmentName: price.treatmentName,
      variant: price.variant,
      durationMinutes: price.durationMinutes,
      catalogPriceClp: price.baseClp,
      agreedPriceClp: price.baseClp,
      adjustmentClp: 0,
    },
  ];
});

watch(activeEvent, (event) => {
  eventBreakdownOpen.value = false;
  if (!event || !event.id.startsWith("cita-")) {
    activeEventAppointment.value = null;
    return;
  }
  const result = agendaAdapter.getForStaff(props.session, props.practiceId, event.id);
  activeEventAppointment.value = result.status === "valid" ? result.data : null;
});

watch(blocking, () => {
  if (blocking.value) feedback.value = "";
});
watch([target, canBlock], () => {
  blocking.value = false;
  draft.value = releasing.value = blockDetail.value = activeEvent.value = null;
  activeEventAppointment.value = null;
  blocksOpen.value = false;
  closeHours();
  feedback.value = "";
  bookingOpen.value = false;
  editingAppointment.value = null;
  bookingFeedback.value = "";
});
watch(hoursDirty, (dirty) => {
  if (!dirty) hoursPending.value = null;
});
watch(draft, () => { agreed.value = false; error.value = ""; }, { deep: true });

function create(period: Period) {
  if (!canBlock.value || draft.value) return;
  agreed.value = false;
  error.value = "";
  reason.value = feedback.value = "";
  draft.value = { ...period };
}
function openBlock(id: number) {
  const block = blocks.value.find((item) => item.id === id);
  if (block) blockDetail.value = block;
}
function startRelease(block: Block) {
  blockDetail.value = null;
  blocksOpen.value = false;
  releasing.value = block;
}
function changeHours(all: boolean) {
  if (draft.value) Object.assign(draft.value, all ? { start: 0, end: 1440 } : { start: 9*60, end: 10*60 });
}
function confirm() {
  if (!draft.value) return;
  error.value = access.add(target.value,draft.value,reason.value,events.value,agreed.value);
  if (!error.value) {
    feedback.value = "Bloqueo creado · " + describe(draft.value);
    draft.value = null;
    blocking.value = false;
  }
}
function release() {
  if (!releasing.value || !access.removable(releasing.value)) return;
  access.remove(releasing.value.id);
  releasing.value = null;
  feedback.value = "Bloqueo eliminado.";
}
function openHours() {
  if (!canEditHours.value) return;
  hoursDirty.value = false;
  hoursRestore.value = false;
  hoursPending.value = null;
  editingHours.value = true;
}
function closeHours() {
  editingHours.value = false;
  hoursDirty.value = false;
  hoursRestore.value = false;
  hoursPending.value = null;
}
function guardHours(action: () => void) {
  if (hoursDirty.value) {
    hoursPending.value = action;
    return;
  }
  action();
}
function keepEditingHours() {
  hoursPending.value = null;
}
function discardHoursPending() {
  const action = hoursPending.value;
  hoursPending.value = null;
  action?.();
}
function restoreHours() {
  guardHours(() => {
    hoursRestore.value = true;
    hoursRestoreAttempt.value += 1;
  });
}
function onHoursSaved(message: string) {
  hoursRestore.value = false;
  feedback.value = message;
}
</script>

<template>
  <header class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h1 class="text-2xl font-bold tracking-tight text-ink">{{ access.admin ? "Agendas del equipo" : "Mi agenda" }}</h1>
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
    <div v-if="person" class="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
      <p class="text-xs text-muted" data-testid="weekly-hours-summary">{{ hoursSummary }}
        <span class="ml-1 rounded-full bg-canvas px-2 py-0.5 text-[11px]" data-testid="weekly-hours-origin">{{ inheritsWeek(practiceId, target) ? "Heredado" : "Personalizado" }}</span>
        <span class="inline-block" data-testid="booking-limit">Reservas hasta el {{ latest.split("-").reverse().join("/") }} inclusive.</span>
      </p>
      <AppButton v-if="canEditHours" size="sm" variant="secondary" data-testid="weekly-hours-open" @click="openHours">
        <CalendarClock class="size-4" /> Horario semanal
      </AppButton>
    </div>
    <p v-if="!person" class="text-sm text-muted">Elige un profesional para ver su agenda.</p>
    <template v-else>
    <p v-if="!canBlock" class="mb-3 text-sm text-muted">La administración gestiona los bloqueos de tu agenda.</p>
    <p v-if="feedback" role="status" class="mb-3 text-xs text-primary">{{ feedback }}</p>
    <p
      v-if="bookingFeedback"
      data-testid="staff-booking-feedback"
      role="status"
      class="mb-3 text-xs text-primary"
    >
      {{ bookingFeedback }}
    </p>
    <RangeCalendar :key="target" v-model:blocking="blocking" :events="events" :blocks="blocks" :can-block="canBlock"
      :can-book="canBook" :block-count="blocks.length" :today="today" :latest="latest" :week="week"
      @create="create" @open-event="activeEvent = $event" @open-block="openBlock"
      @open-blocks="blocksOpen = true" @book="onBookSlot" />
    </template>
  </AppCard>
  <p v-else>Sin profesionales disponibles en esta consulta.</p>

  <AppCard
    v-if="roster.length && canManageClinical"
    data-testid="staff-clinical-card"
    title="Reservas y citas de mi agenda"
  >
    <div class="grid gap-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <AppButton
          size="sm"
          variant="secondary"
          data-testid="staff-booking-open"
          class="ml-auto"
          @click="openBooking()"
        >
          Nueva reserva
        </AppButton>
      </div>
      <StaffAppointments :practice-id="practiceId" :session="session" />
    </div>
  </AppCard>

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

  <AppModal :open="!!activeEvent" :title="activeEvent?.state === 'blocked' ? 'Detalle del bloqueo' : 'Detalle de la cita'" @close="activeEvent = null">
    <dl v-if="activeEvent" data-testid="agenda-event-modal" class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      <dt class="text-muted">Paciente</dt>
      <dd data-testid="event-modal-patient" class="text-ink">{{ activeEvent.patient }}</dd>
      <dt class="text-muted">Fecha</dt>
      <dd data-testid="event-modal-date" class="text-ink">{{ activeEvent.date.split("-").reverse().join("/") }}</dd>
      <dt class="text-muted">Horario</dt>
      <dd data-testid="event-modal-time" class="text-ink">{{ activeEvent.start }}–{{ activeEventEnd }}</dd>
      <dt class="text-muted">Duración</dt>
      <dd data-testid="event-modal-duration" class="text-ink">{{ activeEvent.duration }} min</dd>
      <dt class="text-muted">Servicio</dt>
      <dd data-testid="event-modal-service" class="text-ink">{{ activeEvent.service }}</dd>
      <dt class="text-muted">Estado</dt>
      <dd data-testid="event-modal-status" class="text-ink">{{ activeEvent.status }}</dd>
    </dl>
    <div v-if="activeEventAppointment" class="mt-3">
      <BookingPriceBreakdown
        v-model:open="eventBreakdownOpen"
        :prefix="'event-' + activeEventAppointment.id"
        :audience="access.admin ? 'admin' : 'collaborator'"
        :items="activeEventItems"
        :total-clp="activeEventAppointment.price.totalClp"
        :subtotal-clp="activeEventAppointment.price.subtotalClp ?? activeEventAppointment.price.baseClp"
        :surcharge-clp="activeEventAppointment.price.surchargeClp"
        :sector-description="activeEventAppointment.price.sectorDescription"
        :show-surcharge="activeEventAppointment.variant === 'home'"
      />
    </div>
    <template #actions>
      <AppButton
        v-if="canEditActiveEvent"
        data-testid="event-edit-appointment"
        variant="secondary"
        @click="editActiveEvent"
      >
        Editar reserva
      </AppButton>
      <AppButton variant="ghost" @click="activeEvent = null">Cerrar</AppButton>
    </template>
  </AppModal>

  <AppModal :open="!!blockDetail" title="Detalle del bloqueo" :description="blockDetail ? describe(blockDetail) : ''" @close="blockDetail = null">
    <div v-if="blockDetail" data-testid="block-detail-modal" class="grid gap-2 text-sm">
      <p class="text-ink">
        {{ blockDetail.administrative ? "Administración" : "Personal" }}{{ blockDetail.reason ? " · " + blockDetail.reason : "" }}
      </p>
    </div>
    <template #actions>
      <AppButton variant="ghost" @click="blockDetail = null">Cerrar</AppButton>
      <AppButton v-if="blockDetail && access.removable(blockDetail)" data-testid="block-detail-release" @click="startRelease(blockDetail)">Liberar</AppButton>
    </template>
  </AppModal>

  <AppModal :open="blocksOpen" title="Bloqueos" @close="blocksOpen = false">
    <div data-testid="block-list" class="grid max-h-[55dvh] gap-2 overflow-y-auto text-sm">
      <p v-if="!blocks.length" class="text-muted">Sin bloqueos registrados.</p>
      <div v-for="item in blocks" :key="item.id" :data-testid="'blocks-item-' + item.id" class="rounded-lg border border-line p-2">
        <p class="font-semibold">{{ describe(item) }}</p>
        <p class="break-words text-xs text-muted">{{ item.administrative ? "Administración" : "Personal" }}{{ item.reason ? " · " + item.reason : "" }}</p>
        <div class="mt-2 flex flex-wrap gap-2">
          <AppButton size="sm" variant="ghost" @click="blockDetail = item; blocksOpen = false">Detalle</AppButton>
          <AppButton v-if="access.removable(item)" size="sm" variant="secondary" @click="startRelease(item)">Liberar</AppButton>
        </div>
      </div>
    </div>
    <template #actions>
      <AppButton variant="ghost" @click="blocksOpen = false">Cerrar</AppButton>
    </template>
  </AppModal>

  <AppModal :open="bookingOpen" :title="editingAppointment ? 'Editar reserva' : 'Nueva reserva'" :description="person?.name" size="wide" @close="closeBooking">
    <div v-if="bookingOpen" class="max-h-[78dvh] overflow-y-auto pr-1">
      <StaffBookingForm
        :practice-id="practiceId"
        :session="session"
        :initial-date="bookingDate"
        :initial-start="bookingStart"
        :initial-professional-id="bookingProfessional"
        :editing-appointment="editingAppointment"
        @booked="onBookingCreated"
      />
    </div>
    <template #actions>
      <AppButton variant="ghost" data-testid="staff-booking-cancel" @click="closeBooking">Cancelar</AppButton>
    </template>
  </AppModal>

  <AppModal :open="editingHours" title="Horario semanal" :description="person?.name" @close="guardHours(closeHours)">
    <div v-if="editingHours && person" class="dialog-body">
      <WeeklyHoursEditor
        :key="person.id + (hoursRestore ? '-hours-restore-' + hoursRestoreAttempt : '-hours-edit')"
        :practice-id="practiceId"
        :professional-id="person.id"
        :professional-name="person.name"
        :start-in-restore="hoursRestore"
        guard-restore
        @request-restore="restoreHours"
        @dirty="hoursDirty = $event"
        @saved="onHoursSaved"
      />
    </div>
    <template #actions>
      <AppButton variant="ghost" data-testid="weekly-cancel" @click="guardHours(closeHours)">Cancelar</AppButton>
    </template>
  </AppModal>

  <AppModal :open="!!hoursPending" title="Cambios sin guardar" @close="keepEditingHours">
    <div data-testid="weekly-unsaved-confirm" role="alert" class="text-sm text-ink">
      Hay cambios sin guardar. Si continúas, se descartan.
    </div>
    <template #actions>
      <AppButton size="sm" variant="ghost" data-testid="weekly-unsaved-keep" @click="keepEditingHours">
        Seguir editando
      </AppButton>
      <AppButton size="sm" data-testid="weekly-unsaved-discard" @click="discardHoursPending">
        Descartar y continuar
      </AppButton>
    </template>
  </AppModal>
</template>

<style scoped>
.field { display: block; width: 100%; min-width: 0; margin-top: .25rem; border-radius: .5rem; border: 1px solid var(--color-line); background: var(--color-surface); color: var(--color-ink); padding: .55rem; font-size: .875rem; }
.dialog-body { display: grid; gap: .875rem; font-size: .875rem; max-height: 55dvh; overflow-y: auto; padding: 2px; }
.dialog-body :deep([role=listbox]) { position: static; max-height: 8rem; }
.dialog-body label { min-width: 0; }
</style>
