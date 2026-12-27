<script setup lang="ts">
import { computed, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppModal from "../../Components/AppModal.vue";
import AppSelect from "../../Components/AppSelect.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import { formatClp } from "../../Composables/formatClp";
import { dateKey } from "../../Data/agenda";
import {
  APPOINTMENT_STATUSES,
  APPOINTMENT_STATUS_LABELS,
  APPOINTMENT_STATUS_TONES,
  bookingKind,
  type Appointment,
  type AppointmentHistoryEntry,
  type AppointmentPriceItem,
  type AppointmentStatus,
} from "../Shared/agenda";
import type { MockSession } from "../Shared/identity";
import { createMockAgendaAdapter } from "./appointments";
import { isQaMode } from "../Identity/qa";
import { bookingHorizon } from "./availability";
import { requestClinicalOpen } from "../Clinical/navigation";
import BookingPriceBreakdown from "./BookingPriceBreakdown.vue";
import ListPager from "./ListPager.vue";
import StaffBookingForm from "./StaffBookingForm.vue";
import ConsentStatusAlert from "../Patients/ConsentStatusAlert.vue";
import { resolveAppointmentConsent } from "../Patients/consentStatus";

const props = defineProps<{ practiceId: string; session: MockSession }>();
const adapter = createMockAgendaAdapter();
const qaMode = isQaMode();
const PAGE_SIZE = 5;
const today = dateKey(new Date());
const now = () => new Date();

const search = ref("");
const page = ref(1);
const selectedId = ref("");
const feedback = ref("");
const actionError = ref("");
const cancelling = ref(false);
const rescheduling = ref(false);
const rescheduleDate = ref("");
const rescheduleStart = ref("");
const rescheduleQuery = ref("");
const reschedulePage = ref(1);
const rescheduleConflict = ref(false);
const rescheduleError = ref("");
const correcting = ref(false);
const correctionStatus = ref<AppointmentStatus>("CONFIRMED");
const correctionReason = ref("");
const correctionConflict = ref(false);
const correctionError = ref("");
const editingAppointment = ref<Appointment | null>(null);
const detailBreakdownOpen = ref(false);

function appointmentItems(appointment: Appointment): AppointmentPriceItem[] {
  if (bookingKind(appointment) === "initial") {
    return [];
  }
  const price = appointment.price;
  if (Array.isArray(price.items) && price.items.length) {
    return price.items;
  }
  return [
    {
      treatmentId: price.treatmentId ?? "",
      treatmentName: price.treatmentName ?? "",
      variant: price.variant,
      durationMinutes: price.durationMinutes,
      catalogPriceClp: price.baseClp ?? 0,
      agreedPriceClp: price.baseClp ?? 0,
      adjustmentClp: 0,
    },
  ];
}

function appointmentTitle(appointment: Appointment): string {
  return bookingKind(appointment) === "initial"
    ? "Reserva inicial"
    : (appointment.treatmentName ?? "");
}

function canEditAppointment(appointment: Appointment): boolean {
  return (
    appointment.status === "CONFIRMED" &&
    new Date(`${appointment.date}T${appointment.start}:00`).getTime() > now().getTime()
  );
}

function openEditCurrent(): void {
  if (!selected.value || !canEditAppointment(selected.value)) {
    return;
  }
  feedback.value = "";
  actionError.value = "";
  editingAppointment.value = selected.value;
}

function onEdited(_appointment: Appointment): void {
  editingAppointment.value = null;
  feedback.value = "Reserva actualizada.";
}

const listResult = computed(() => adapter.listForStaff(props.session, props.practiceId));
const appointments = computed(() =>
  listResult.value.status === "valid" ? listResult.value.data : [],
);
const consentIndicators = computed(() => {
  const map: Record<string, { label: string; tone: "warning" | "danger" }> = {};
  for (const appointment of appointments.value) {
    const view = resolveAppointmentConsent(props.session, props.practiceId, appointment);
    if (view && view.summary.status !== "none") {
      map[appointment.id] = {
        label: view.summary.label,
        tone: view.summary.status === "review" ? "danger" : "warning",
      };
    }
  }
  return map;
});
const loadError = computed(() =>
  listResult.value.status !== "valid" ? listResult.value.message : "",
);
function statusLabel(status: AppointmentStatus): string {
  return APPOINTMENT_STATUS_LABELS[status];
}

function formatWhen(date: string, start: string): string {
  return `${date.split("-").reverse().join("/")} ${start}`;
}

const filtered = computed(() => {
  const term = search.value.trim().toLowerCase();
  if (!term) {
    return appointments.value;
  }
  return appointments.value.filter((appointment) => {
    const text = [
      appointment.id,
      appointment.date,
      appointment.start,
      appointment.patient.givenName,
      appointment.patient.rut,
      appointment.patient.email,
      appointment.patient.phone,
      appointmentTitle(appointment),
      appointment.specialtyName ?? "",
      ...appointmentItems(appointment).map((item) => item.treatmentName),
      appointment.professionalName,
      appointment.programName ?? "",
      statusLabel(appointment.status),
      appointment.privateToken,
    ]
      .join(" ")
      .toLowerCase();
    return text.includes(term);
  });
});
const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)));
const paged = computed(() =>
  filtered.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE),
);
watch(search, () => {
  page.value = 1;
});
watch(pageCount, (count) => {
  if (page.value > count) {
    page.value = count;
  }
});
watch(filtered, () => {
  if (page.value > pageCount.value) {
    page.value = pageCount.value;
  }
});

const selected = computed(() => appointments.value.find((item) => item.id === selectedId.value) ?? null);

watch(selectedId, () => {
  feedback.value = "";
  actionError.value = "";
  cancelling.value = false;
  rescheduling.value = false;
  correcting.value = false;
  rescheduleStart.value = "";
  rescheduleError.value = "";
  correctionError.value = "";
  correctionConflict.value = false;
  detailBreakdownOpen.value = false;
});

const rescheduleMax = computed(() =>
  selected.value
    ? bookingHorizon(selected.value.practiceId, selected.value.professionalId, today) || today
    : today,
);

const rescheduleSlotsResult = computed(() => {
  if (!selected.value || !rescheduleDate.value) {
    return null;
  }
  if (bookingKind(selected.value) === "initial") {
    return adapter.availableSlots(
      selected.value.practiceId,
      {
        kind: "initial",
        date: rescheduleDate.value,
        variant: selected.value.variant,
        professionalId: selected.value.professionalId,
        durationMinutes: selected.value.price.durationMinutes,
        excludeAppointmentId: selected.value.id,
      },
      now(),
    );
  }
  const items = appointmentItems(selected.value).map((item) => ({
    treatmentId: item.treatmentId,
  }));
  return adapter.availableSlots(
    selected.value.practiceId,
    {
      date: rescheduleDate.value,
      treatmentId: items[0]?.treatmentId ?? selected.value.treatmentId,
      items,
      variant: selected.value.variant,
      professionalId: selected.value.professionalId,
      durationMinutes: selected.value.price.durationMinutes,
      excludeAppointmentId: selected.value.id,
    },
    now(),
  );
});
const allSlots = computed(() =>
  rescheduleSlotsResult.value?.status === "valid" ? rescheduleSlotsResult.value.data : [],
);
const slotsError = computed(() =>
  rescheduleSlotsResult.value && rescheduleSlotsResult.value.status !== "valid"
    ? rescheduleSlotsResult.value.message
    : "",
);
const filteredSlots = computed(() => {
  const term = rescheduleQuery.value.trim();
  return term ? allSlots.value.filter((slot) => slot.start.includes(term)) : allSlots.value;
});
const slotPageCount = computed(() => Math.max(1, Math.ceil(filteredSlots.value.length / PAGE_SIZE)));
const pagedSlots = computed(() =>
  filteredSlots.value.slice((reschedulePage.value - 1) * PAGE_SIZE, reschedulePage.value * PAGE_SIZE),
);
watch([rescheduleDate, rescheduleQuery], () => {
  reschedulePage.value = 1;
  rescheduleStart.value = "";
  rescheduleError.value = "";
});
watch(slotPageCount, (count) => {
  if (reschedulePage.value > count) {
    reschedulePage.value = count;
  }
});
watch(filteredSlots, () => {
  if (reschedulePage.value > slotPageCount.value) {
    reschedulePage.value = slotPageCount.value;
  }
});

function defaultRescheduleDate(): string {
  if (!selected.value) {
    return today;
  }
  const base = new Date(`${today}T12:00:00`);
  base.setDate(base.getDate() + 1);
  const candidate = dateKey(base);
  const limit = bookingHorizon(selected.value.practiceId, selected.value.professionalId, today);
  if (candidate >= today && (!limit || candidate <= limit)) {
    return candidate;
  }
  return limit && limit >= today ? limit : today;
}

function openReschedule(): void {
  feedback.value = "";
  actionError.value = "";
  rescheduleError.value = "";
  rescheduleStart.value = "";
  rescheduleQuery.value = "";
  reschedulePage.value = 1;
  rescheduleDate.value = defaultRescheduleDate();
  rescheduling.value = true;
}

function openCorrection(): void {
  if (!selected.value) {
    return;
  }
  feedback.value = "";
  actionError.value = "";
  correctionError.value = "";
  correctionReason.value = "";
  correctionConflict.value = false;
  correctionStatus.value = selected.value.status;
  correcting.value = true;
}

function changeStatus(status: AppointmentStatus): void {
  if (!selected.value) {
    return;
  }
  feedback.value = "";
  actionError.value = "";
  const result = adapter.changeStatus(
    props.session,
    props.practiceId,
    selected.value.id,
    { status },
    now(),
  );
  if (result.status !== "valid") {
    actionError.value = result.message;
    return;
  }
  feedback.value = `Estado actualizado a ${statusLabel(result.data.status)}.`;
}

function submitCorrection(): void {
  if (!selected.value) {
    return;
  }
  correctionError.value = "";
  feedback.value = "";
  actionError.value = "";
  const result = adapter.changeStatus(
    props.session,
    props.practiceId,
    selected.value.id,
    {
      status: correctionStatus.value,
      correction: true,
      reason: correctionReason.value,
      simulateConflict: qaMode && correctionConflict.value,
    },
    now(),
  );
  if (result.status !== "valid") {
    correctionError.value = result.message;
    return;
  }
  correctionConflict.value = false;
  correcting.value = false;
  feedback.value = "Corrección explícita registrada en el historial.";
}

function confirmCancel(): void {
  if (!selected.value) {
    return;
  }
  feedback.value = "";
  actionError.value = "";
  const result = adapter.cancelAsStaff(props.session, props.practiceId, selected.value.id, now());
  cancelling.value = false;
  if (result.status !== "valid") {
    actionError.value = result.message;
    return;
  }
  feedback.value = "Cita cancelada. El historial se mantiene.";
}

function submitReschedule(): void {
  if (!selected.value) {
    return;
  }
  rescheduleError.value = "";
  feedback.value = "";
  actionError.value = "";
  if (!rescheduleDate.value || !rescheduleStart.value) {
    rescheduleError.value = "Selecciona una fecha y un nuevo horario.";
    return;
  }
  const result = adapter.rescheduleAsStaff(
    props.session,
    props.practiceId,
    selected.value.id,
    {
      date: rescheduleDate.value,
      start: rescheduleStart.value,
      simulateConflict: qaMode && rescheduleConflict.value,
    },
    now(),
  );
  if (result.status !== "valid") {
    rescheduleError.value = result.message;
    if (result.field === "slot") {
      rescheduleStart.value = "";
    }
    return;
  }
  rescheduleConflict.value = false;
  rescheduling.value = false;
  rescheduleStart.value = "";
  feedback.value = "Cita reprogramada. Se conservan precio, duración e historial.";
}

function historyAction(entry: AppointmentHistoryEntry): string {
  if (entry.action === "created") return "Reserva creada";
  if (entry.action === "cancelled") return "Cancelada";
  if (entry.action === "rescheduled") return "Reprogramada";
  if (entry.action === "edited") return "Reserva editada";
  if (entry.action === "corrected") return "Corrección explícita";
  return "Estado actualizado";
}

function historyActor(entry: AppointmentHistoryEntry): string {
  if (entry.actor === "patient") return "Paciente";
  if (entry.actor === "staff") {
    const roleLabel =
      entry.actorRole === "administrator"
        ? "Administrador/a"
        : entry.actorRole === "dual"
          ? "Administrador/a y profesional"
          : "Profesional";
    return entry.actorName ? `${entry.actorName} · ${roleLabel}` : roleLabel;
  }
  return "Sistema";
}

const correctionOptions = computed(() =>
  APPOINTMENT_STATUSES.map((status) => ({
    value: status,
    label: APPOINTMENT_STATUS_LABELS[status],
  })),
);

function selectAppointment(appointment: Appointment): void {
  selectedId.value = selectedId.value === appointment.id ? "" : appointment.id;
}

function openClinicalForAppointment(appointment: Appointment): void {
  requestClinicalOpen({
    appointmentId: appointment.id,
    patientRut: appointment.patient.rut,
  });
}
</script>

<template>
  <div data-testid="staff-appointments" class="grid gap-3 text-sm">
    <AppAlert
      v-if="loadError"
      data-testid="staff-appointments-error"
      title="Citas no disponibles"
      tone="warning"
      role="alert"
    >
      {{ loadError }}
    </AppAlert>
    <template v-else>
      <div class="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 class="text-sm font-semibold text-ink">Citas de mi agenda</h3>
          <p class="mt-1 text-xs text-muted">Total: {{ appointments.length }}.</p>
        </div>
        <label class="text-xs text-muted">
          Buscar cita
          <input
            v-model="search"
            data-testid="staff-appointments-search"
            type="search"
            placeholder="Paciente, RUT, fecha o estado"
            class="field mt-1"
          />
        </label>
      </div>

      <p v-if="filtered.length === 0" data-testid="staff-appointments-empty" class="text-xs text-muted">
        No hay citas que coincidan con la búsqueda.
      </p>

      <div v-if="paged.length" class="grid gap-2">
        <div
          v-for="appointment in paged"
          :key="appointment.id"
          :data-testid="'staff-appointment-' + appointment.id"
          class="rounded-lg border border-line bg-canvas p-2"
        >
          <button
            type="button"
            :data-testid="'staff-appointment-open-' + appointment.id"
            class="flex w-full flex-wrap items-center justify-between gap-2 text-left"
            :aria-expanded="selectedId === appointment.id"
            @click="selectAppointment(appointment)"
          >
            <span class="min-w-0">
              <span class="block font-medium text-ink">
                {{ formatWhen(appointment.date, appointment.start) }} · {{ appointment.patient.givenName }}
              </span>
              <span class="block text-xs text-muted">
                {{ appointmentTitle(appointment) }}<template v-if="appointment.specialtyName"> · {{ appointment.specialtyName }}</template> · {{ appointment.variant === "home" ? "Domicilio" : "Consulta" }} ·
                <template v-if="appointment.price.totalClp !== null && appointment.price.totalClp !== undefined">{{ formatClp(appointment.price.totalClp) }} · </template>{{ appointment.price.durationMinutes }} min
              </span>
            </span>
            <span class="flex flex-wrap items-center gap-2">
              <StatusBadge
                v-if="consentIndicators[appointment.id]"
                :data-testid="'staff-appointment-consent-' + appointment.id"
                :label="consentIndicators[appointment.id]!.label"
                :tone="consentIndicators[appointment.id]!.tone"
              />
              <StatusBadge
                :label="APPOINTMENT_STATUS_LABELS[appointment.status]"
                :tone="APPOINTMENT_STATUS_TONES[appointment.status]"
              />
            </span>
          </button>

          <div
            v-if="selectedId === appointment.id"
            :data-testid="'staff-appointment-detail-' + appointment.id"
            class="mt-3 grid gap-3 border-t border-line pt-3"
          >
            <dl class="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
              <dt class="text-muted">Paciente</dt>
              <dd class="text-right text-ink">{{ appointment.patient.givenName }}</dd>
              <dt class="text-muted">RUT</dt>
              <dd class="text-right text-ink">{{ appointment.patient.rut }}</dd>
              <dt class="text-muted">Correo</dt>
              <dd class="break-all text-right text-ink">{{ appointment.patient.email }}</dd>
              <dt class="text-muted">Teléfono</dt>
              <dd class="text-right text-ink">{{ appointment.patient.phone }}</dd>
              <dt class="text-muted">Profesional</dt>
              <dd class="text-right text-ink">{{ appointment.professionalName }}</dd>
              <template v-if="appointment.specialtyName">
                <dt class="text-muted">Especialidad</dt>
                <dd
                  class="text-right text-ink"
                  :data-testid="'staff-appointment-specialty-' + appointment.id"
                >
                  {{ appointment.specialtyName }}
                </dd>
              </template>
              <template v-if="appointment.programName">
                <dt class="text-muted">Programa</dt>
                <dd class="text-right text-ink" :data-testid="'staff-appointment-program-' + appointment.id">
                  {{ appointment.programName }}
                </dd>
              </template>
              <template v-if="appointment.variant === 'home'">
                <dt class="text-muted">Dirección</dt>
                <dd class="break-words text-right text-ink">{{ appointment.price.address }}</dd>
              </template>
            </dl>

            <ConsentStatusAlert
              :practice-id="practiceId"
              :session="session"
              :appointment="appointment"
            />

            <BookingPriceBreakdown
              v-model:open="detailBreakdownOpen"
              :prefix="'staff-' + appointment.id"
              :audience="session.role === 'administrator' || session.role === 'dual' ? 'admin' : 'collaborator'"
              :kind="bookingKind(appointment)"
              :show-prices="true"
              :items="appointmentItems(appointment)"
              :total-clp="appointment.price.totalClp ?? null"
              :subtotal-clp="appointment.price.subtotalClp ?? appointment.price.baseClp ?? null"
              :surcharge-clp="appointment.price.surchargeClp ?? 0"
              :sector-description="appointment.price.sectorDescription ?? null"
              :show-surcharge="appointment.variant === 'home'"
              :total-test-id="'staff-appointment-total-' + appointment.id"
            />

            <p class="text-xs text-muted">
              Código privado para el paciente:
              <code :data-testid="'staff-appointment-token-' + appointment.id" class="break-all rounded bg-surface px-1 py-0.5 text-ink">{{ appointment.privateToken }}</code>
            </p>

            <div class="flex flex-wrap gap-2">
              <AppButton
                v-if="appointment.status === 'CONFIRMED'"
                size="sm"
                variant="secondary"
                :data-testid="'staff-action-inprogress-' + appointment.id"
                @click="changeStatus('IN_PROGRESS')"
              >
                Iniciar atención
              </AppButton>
              <AppButton
                v-if="appointment.status === 'CONFIRMED' || appointment.status === 'IN_PROGRESS'"
                size="sm"
                variant="secondary"
                :data-testid="'staff-action-complete-' + appointment.id"
                @click="changeStatus('COMPLETED')"
              >
                Completar
              </AppButton>
              <AppButton
                v-if="appointment.status === 'CONFIRMED' || appointment.status === 'IN_PROGRESS'"
                size="sm"
                variant="ghost"
                :data-testid="'staff-action-noshow-' + appointment.id"
                @click="changeStatus('NO_SHOW')"
              >
                Marcar no asiste
              </AppButton>
              <AppButton
                v-if="appointment.status === 'CONFIRMED'"
                size="sm"
                variant="ghost"
                :data-testid="'staff-action-cancel-' + appointment.id"
                @click="cancelling = true"
              >
                Cancelar cita
              </AppButton>
              <AppButton
                v-if="canEditAppointment(appointment)"
                size="sm"
                variant="secondary"
                :data-testid="'staff-action-edit-' + appointment.id"
                @click="openEditCurrent"
              >
                Editar reserva
              </AppButton>
              <AppButton
                v-if="appointment.status === 'CONFIRMED'"
                size="sm"
                variant="ghost"
                :data-testid="'staff-action-reschedule-' + appointment.id"
                @click="openReschedule"
              >
                Reprogramar
              </AppButton>
              <AppButton
                size="sm"
                variant="ghost"
                :data-testid="'staff-action-correct-' + appointment.id"
                @click="openCorrection"
              >
                Corregir estado
              </AppButton>
              <AppButton
                v-if="appointment.status === 'COMPLETED'"
                size="sm"
                variant="secondary"
                :data-testid="'staff-open-clinical-' + appointment.id"
                @click="openClinicalForAppointment(appointment)"
              >
                Registrar atención clínica
              </AppButton>
            </div>

            <AppAlert v-if="actionError" data-testid="staff-action-error" title="No se pudo completar la acción" tone="danger" role="alert">
              {{ actionError }}
            </AppAlert>
            <p v-if="feedback" data-testid="staff-action-feedback" role="status" class="text-xs text-primary">
              {{ feedback }}
            </p>

            <div
              v-if="cancelling"
              data-testid="staff-cancel-confirm"
              role="alert"
              class="rounded-lg border border-line bg-surface p-3"
            >
              <p class="font-medium text-ink">¿Confirmas cancelar esta cita?</p>
              <div class="mt-2 flex flex-wrap gap-2">
                <AppButton size="sm" variant="danger" data-testid="staff-cancel-confirm-yes" @click="confirmCancel">
                  Confirmar cancelación
                </AppButton>
                <AppButton size="sm" variant="ghost" data-testid="staff-cancel-confirm-no" @click="cancelling = false">
                  Volver
                </AppButton>
              </div>
            </div>

            <div
              v-if="rescheduling"
              data-testid="staff-reschedule-panel"
              class="grid gap-3 rounded-lg border border-line bg-surface p-3"
            >
              <p class="font-semibold text-ink">Reprogramar cita</p>
              <label class="block text-sm font-medium text-ink">
                Nueva fecha
                <input
                  v-model="rescheduleDate"
                  data-testid="staff-reschedule-date"
                  type="date"
                  :min="today"
                  :max="rescheduleMax"
                  class="field mt-1.5"
                />
              </label>
              <div class="flex flex-wrap items-end justify-between gap-2">
                <p class="text-sm font-semibold text-ink">Horarios disponibles</p>
                <label class="text-xs text-muted">
                  Buscar hora
                  <input
                    v-model="rescheduleQuery"
                    data-testid="staff-reschedule-search"
                    type="search"
                    placeholder="Ej. 09:00"
                    class="field mt-1"
                  />
                </label>
              </div>
              <AppAlert v-if="slotsError" data-testid="staff-reschedule-slots-error" title="Horarios no disponibles" tone="danger" role="alert">
                {{ slotsError }}
              </AppAlert>
              <p
                v-else-if="rescheduleSlotsResult && rescheduleSlotsResult.status === 'valid' && filteredSlots.length === 0"
                class="text-xs text-muted"
              >
                No hay horarios disponibles para esa fecha o búsqueda.
              </p>
              <div v-if="pagedSlots.length" class="grid grid-cols-3 gap-2 sm:grid-cols-5">
                <button
                  v-for="slot in pagedSlots"
                  :key="slot.date + 'T' + slot.start"
                  type="button"
                  :data-testid="'staff-reschedule-slot-' + slot.date + 'T' + slot.start"
                  :aria-pressed="rescheduleStart === slot.start"
                  class="rounded-lg border px-2 py-2 text-sm font-medium"
                  :class="
                    rescheduleStart === slot.start
                      ? 'border-transparent bg-brand text-[var(--ls-primary-ink)]'
                      : 'border-line bg-canvas text-ink hover:tint-primary'
                  "
                  @click="rescheduleStart = slot.start"
                >
                  {{ slot.start }}
                </button>
              </div>
              <ListPager
                v-if="filteredSlots.length > 0"
                prefix="staff-reschedule-slots"
                :page="reschedulePage"
                :page-count="slotPageCount"
                :total="filteredSlots.length"
                :page-size="PAGE_SIZE"
                label="horarios"
                @update:page="reschedulePage = $event"
              />
              <label v-if="qaMode" class="flex items-start gap-2 text-xs text-ink">
                <input
                  v-model="rescheduleConflict"
                  data-testid="staff-reschedule-conflict"
                  type="checkbox"
                  class="mt-0.5 size-4 accent-[var(--ls-brand-primary)]"
                />
                <span>Simular que el nuevo horario se ocupó justo antes de confirmar.</span>
              </label>
              <AppAlert
                v-if="rescheduleError"
                data-testid="staff-reschedule-error"
                title="No se pudo reprogramar"
                tone="danger"
                role="alert"
              >
                {{ rescheduleError }}
              </AppAlert>
              <div class="flex flex-wrap gap-2">
                <AppButton size="sm" data-testid="staff-reschedule-submit" @click="submitReschedule">
                  Confirmar reprogramación
                </AppButton>
                <AppButton size="sm" variant="ghost" data-testid="staff-reschedule-cancel" @click="rescheduling = false">
                  Volver
                </AppButton>
              </div>
            </div>

            <div
              v-if="correcting"
              data-testid="staff-correction-panel"
              class="grid gap-3 rounded-lg border border-line bg-surface p-3"
            >
              <p class="font-semibold text-ink">Corrección explícita de estado</p>
              <AppSelect
                id="staff-correction-status"
                v-model="correctionStatus"
                label="Nuevo estado"
                :options="correctionOptions"
                required
              />
              <label class="block text-sm font-medium text-ink">
                Motivo de la corrección
                <input
                  v-model="correctionReason"
                  data-testid="staff-correction-reason"
                  type="text"
                  maxlength="200"
                  class="field mt-1.5"
                />
              </label>
              <label
                v-if="qaMode && correctionStatus === 'CONFIRMED'"
                class="flex items-start gap-2 text-xs text-ink"
              >
                <input
                  v-model="correctionConflict"
                  data-testid="staff-correction-conflict"
                  type="checkbox"
                  class="mt-0.5 size-4 accent-[var(--ls-brand-primary)]"
                />
                <span>Simular que el horario ya está ocupado por otra reserva al reactivar.</span>
              </label>
              <AppAlert v-if="correctionError" data-testid="staff-correction-error" title="No se pudo corregir" tone="danger" role="alert">
                {{ correctionError }}
              </AppAlert>
              <div class="flex flex-wrap gap-2">
                <AppButton size="sm" data-testid="staff-correction-submit" @click="submitCorrection">
                  Guardar corrección
                </AppButton>
                <AppButton size="sm" variant="ghost" data-testid="staff-correction-cancel" @click="correcting = false">
                  Volver
                </AppButton>
              </div>
            </div>

            <section data-testid="staff-history" class="grid gap-2">
              <p class="text-xs font-semibold text-ink">Historial</p>
              <ol class="grid gap-2">
                <li
                  v-for="entry in appointment.history"
                  :key="entry.id"
                  :data-testid="'staff-history-entry-' + entry.id"
                  class="rounded-lg border border-line bg-surface p-2 text-xs"
                >
                  <p class="font-medium text-ink">{{ historyAction(entry) }} · {{ historyActor(entry) }}</p>
                  <p class="text-muted">
                    {{ new Date(entry.at).toLocaleString("es-CL") }}
                    <template v-if="entry.fromStatus && entry.toStatus">
                      · {{ statusLabel(entry.fromStatus) }} → {{ statusLabel(entry.toStatus) }}
                    </template>
                    <template v-if="entry.fromDate && entry.toDate">
                      · {{ formatWhen(entry.fromDate, entry.fromStart ?? "") }} → {{ formatWhen(entry.toDate, entry.toStart ?? "") }}
                    </template>
                  </p>
                  <p v-if="entry.note" class="break-words text-muted">{{ entry.note }}</p>
                </li>
              </ol>
            </section>
          </div>
        </div>
      </div>

      <ListPager
        v-if="filtered.length > 0"
        prefix="staff-appointments"
        :page="page"
        :page-count="pageCount"
        :total="filtered.length"
        :page-size="PAGE_SIZE"
        label="citas"
        @update:page="page = $event"
      />
    </template>

    <AppModal
      :open="!!editingAppointment"
      title="Editar reserva"
      :description="editingAppointment?.professionalName"
      size="wide"
      @close="editingAppointment = null"
    >
      <div v-if="editingAppointment" class="max-h-[78dvh] overflow-y-auto pr-1">
        <StaffBookingForm
          :practice-id="practiceId"
          :session="session"
          :editing-appointment="editingAppointment"
          @booked="onEdited"
        />
      </div>
      <template #actions>
        <AppButton variant="ghost" data-testid="staff-edit-cancel" @click="editingAppointment = null">
          Cancelar
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.field {
  display: block;
  width: 100%;
  min-width: 0;
  border-radius: 0.5rem;
  border: 1px solid var(--color-line);
  background: var(--color-surface);
  color: var(--color-ink);
  padding: 0.5rem 0.65rem;
  font-size: 0.875rem;
}
</style>
