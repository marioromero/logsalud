<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppDisclosure from "../../Components/AppDisclosure.vue";
import AppModal from "../../Components/AppModal.vue";
import AppOperationFeedback from "../../Components/AppOperationFeedback.vue";
import AppSelect from "../../Components/AppSelect.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import { formatClp } from "../../Composables/formatClp";
import { useOperationFeedback } from "../../Composables/useOperationFeedback";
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
import { createMockClinicalAdapter } from "../Clinical/adapters";
import {
  CLINICAL_CONTEXT_DENIED_MESSAGE,
  requestClinicalOpen,
  resolveAuthorizedClinicalPatientForAppointment,
} from "../Clinical/navigation";
import { patientsRevision } from "../Patients/storage";
import { minutes, time } from "./blocks";
import BookingPriceBreakdown from "./BookingPriceBreakdown.vue";
import BookingSlotGrid from "./BookingSlotGrid.vue";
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
const { ack, toast, showAck, showToast, dismissToast, acknowledge } = useOperationFeedback();
const reopenAfterAckId = ref("");
const actionError = ref("");
const cancelling = ref(false);
const rescheduling = ref(false);
const rescheduleDate = ref("");
const rescheduleStart = ref("");
const rescheduleConflict = ref(false);
const rescheduleError = ref("");
const correcting = ref(false);
const correctionStatus = ref<AppointmentStatus>("CONFIRMED");
const correctionReason = ref("");
const correctionConflict = ref(false);
const correctionError = ref("");
const editingAppointment = ref<Appointment | null>(null);
const returnDetailId = ref("");
const detailBreakdownOpen = ref(false);
const originElement = ref<HTMLElement | null>(null);
const originTestId = ref("");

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

function focusStaffTestId(testId: string, afterModalTransition = false): void {
  const run = () => {
    const target = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
    if (target && target.getClientRects().length > 0) {
      target.focus();
      return;
    }
    document.querySelector<HTMLElement>('[data-testid="staff-detail-summary"]')?.focus();
  };
  if (afterModalTransition) {
    void nextTick(() => void nextTick(run));
  } else {
    void nextTick(run);
  }
}

function returnFromAction(action: "cancel" | "reschedule" | "correct" | "edit"): void {
  const id = selected.value?.id;
  if (!id) {
    focusStaffTestId("staff-detail-summary");
    return;
  }
  focusStaffTestId(`staff-action-${action}-${id}`);
}

function acknowledgeOperation(): void {
  acknowledge();
  const reopen = reopenAfterAckId.value;
  reopenAfterAckId.value = "";
  if (reopen) {
    selectedId.value = reopen;
    focusStaffTestId("staff-detail-summary", true);
  }
}

function closeDetailForAck(title: string, message: string, reopenId: string): void {
  selectedId.value = "";
  editingAppointment.value = null;
  reopenAfterAckId.value = reopenId;
  actionError.value = "";
  showAck({ title, message });
}

function openEditCurrent(): void {
  if (!selected.value || !canEditAppointment(selected.value)) {
    return;
  }
  actionError.value = "";
  returnDetailId.value = selected.value.id;
  editingAppointment.value = selected.value;
  selectedId.value = "";
}

function onEdited(appointment: Appointment): void {
  const detailId = returnDetailId.value || appointment.id;
  returnDetailId.value = "";
  editingAppointment.value = null;
  reopenAfterAckId.value = detailId;
  showAck({ title: "Reserva actualizada", message: "Reserva actualizada." });
}

function cancelEdit(): void {
  const detailId = returnDetailId.value;
  editingAppointment.value = null;
  returnDetailId.value = "";
  actionError.value = "";
  if (detailId) {
    selectedId.value = detailId;
    focusStaffTestId(`staff-action-edit-${detailId}`, true);
  }
}

const listResult = computed(() => adapter.listForStaff(props.session, props.practiceId));
const appointments = computed(() =>
  listResult.value.status === "valid" ? listResult.value.data : [],
);
const showListSearch = computed(
  () => appointments.value.length > PAGE_SIZE || search.value.trim().length > 0,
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

function appointmentEnd(appointment: Appointment): string {
  return time(minutes(appointment.start) + appointment.price.durationMinutes);
}

function formatWhenRange(appointment: Appointment): string {
  return `${formatWhen(appointment.date, appointment.start)}–${appointmentEnd(appointment)}`;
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

const clinicalAdapter = createMockClinicalAdapter();
function loadAuthorizedClinicalPatients() {
  void patientsRevision.value;
  const result = clinicalAdapter.listPatients(props.session, props.practiceId);
  return result.status === "valid" ? result.data : [];
}
const authorizedClinicalPatients = computed(() => loadAuthorizedClinicalPatients());
const selected = computed(() => appointments.value.find((item) => item.id === selectedId.value) ?? null);
const selectedClinicalPatient = computed(() =>
  selected.value && selected.value.status === "COMPLETED"
    ? resolveAuthorizedClinicalPatientForAppointment(
        props.session,
        props.practiceId,
        selected.value,
        authorizedClinicalPatients.value,
      )
    : null,
);

watch(selectedId, () => {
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
const allSlots = computed(() => {
  if (rescheduleSlotsResult.value?.status !== "valid") {
    return [];
  }
  const current = selected.value;
  return rescheduleSlotsResult.value.data
    .filter((slot) => !(current && slot.date === current.date && slot.start === current.start))
    .slice()
    .sort((a, b) => a.start.localeCompare(b.start));
});
const rescheduleSlots = computed(() => rescheduleSlotsResult.value?.status === "valid" ? allSlots.value : null);
const slotsError = computed(() =>
  rescheduleSlotsResult.value && rescheduleSlotsResult.value.status !== "valid"
    ? rescheduleSlotsResult.value.message
    : "",
);
const rescheduleCanSubmit = computed(() => {
  const current = selected.value;
  return (
    Boolean(current) &&
    Boolean(rescheduleDate.value) &&
    Boolean(rescheduleStart.value) &&
    !(rescheduleDate.value === current!.date && rescheduleStart.value === current!.start)
  );
});
watch(rescheduleDate, () => {
  rescheduleStart.value = "";
  rescheduleError.value = "";
});

function defaultRescheduleDate(): string {
  if (!selected.value) {
    return today;
  }
  const limit = bookingHorizon(selected.value.practiceId, selected.value.professionalId, today);
  const booked = selected.value.date;
  if (booked >= today && (!limit || booked <= limit)) {
    return booked;
  }
  return limit && limit >= today ? limit : today;
}

function openReschedule(): void {
  actionError.value = "";
  rescheduleError.value = "";
  rescheduleStart.value = "";
  cancelling.value = false;
  correcting.value = false;
  rescheduleDate.value = defaultRescheduleDate();
  rescheduling.value = true;
  focusStaffTestId("staff-reschedule-date");
}

function closeRescheduleSubtask(): void {
  rescheduling.value = false;
  rescheduleError.value = "";
  returnFromAction("reschedule");
}

function openCancel(): void {
  actionError.value = "";
  rescheduling.value = false;
  correcting.value = false;
  cancelling.value = true;
  focusStaffTestId("staff-cancel-heading");
}

function closeCancelSubtask(): void {
  cancelling.value = false;
  returnFromAction("cancel");
}

function openCorrection(): void {
  if (!selected.value) {
    return;
  }
  actionError.value = "";
  correctionError.value = "";
  correctionReason.value = "";
  correctionConflict.value = false;
  correctionStatus.value = selected.value.status;
  cancelling.value = false;
  rescheduling.value = false;
  correcting.value = true;
  focusStaffTestId("staff-correction-heading");
}

function closeCorrectionSubtask(): void {
  correcting.value = false;
  correctionError.value = "";
  returnFromAction("correct");
}

function changeStatus(status: AppointmentStatus): void {
  if (!selected.value) {
    return;
  }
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
    focusStaffTestId("staff-action-error");
    return;
  }
  showToast(`Estado actualizado a ${statusLabel(result.data.status)}.`);
  focusStaffTestId("staff-detail-summary");
}

function submitCorrection(): void {
  if (!selected.value) {
    return;
  }
  correctionError.value = "";
  actionError.value = "";
  const detailId = selected.value.id;
  const result = adapter.changeStatus(
    props.session,
    props.practiceId,
    detailId,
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
    focusStaffTestId("staff-correction-error");
    return;
  }
  correctionConflict.value = false;
  correcting.value = false;
  closeDetailForAck(
    "Corrección registrada",
    "Corrección explícita registrada en el historial.",
    detailId,
  );
}

function confirmCancel(): void {
  if (!selected.value) {
    return;
  }
  actionError.value = "";
  const detailId = selected.value.id;
  const result = adapter.cancelAsStaff(props.session, props.practiceId, detailId, now());
  if (result.status !== "valid") {
    actionError.value = result.message;
    focusStaffTestId("staff-action-error");
    return;
  }
  cancelling.value = false;
  closeDetailForAck("Cita cancelada", "Cita cancelada. El historial se mantiene.", detailId);
}

function submitReschedule(): void {
  if (!selected.value) {
    return;
  }
  rescheduleError.value = "";
  actionError.value = "";
  if (!rescheduleDate.value || !rescheduleStart.value) {
    rescheduleError.value = "Selecciona una fecha y un nuevo horario.";
    focusStaffTestId("staff-reschedule-error");
    return;
  }
  const detailId = selected.value.id;
  const result = adapter.rescheduleAsStaff(
    props.session,
    props.practiceId,
    detailId,
    {
      date: rescheduleDate.value,
      start: rescheduleStart.value,
      simulateConflict: qaMode && rescheduleConflict.value,
    },
    now(),
  );
  if (result.status !== "valid") {
    rescheduleError.value = result.message;
    focusStaffTestId("staff-reschedule-error");
    return;
  }
  rescheduleConflict.value = false;
  rescheduling.value = false;
  rescheduleStart.value = "";
  closeDetailForAck("Cita reprogramada", "Cita reprogramada.", detailId);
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

function rememberOrigin(trigger?: HTMLElement | null): void {
  const target =
    trigger ??
    (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  originElement.value = target;
  originTestId.value = target?.getAttribute("data-testid") ?? "";
}

function selectAppointment(appointment: Appointment, event?: MouseEvent): void {
  actionError.value = "";
  rememberOrigin(
    event?.currentTarget instanceof HTMLElement ? event.currentTarget : null,
  );
  selectedId.value = appointment.id;
}

function openAppointment(appointmentId: string, trigger?: HTMLElement | null): boolean {
  const appointment = appointments.value.find((item) => item.id === appointmentId);
  if (!appointment) {
    return false;
  }
  actionError.value = "";
  rememberOrigin(trigger ?? null);
  selectedId.value = appointmentId;
  return true;
}

async function closeDetail(): Promise<void> {
  const appointmentId = selectedId.value;
  const target = originElement.value;
  const testId = originTestId.value;
  selectedId.value = "";
  await nextTick();
  if (target && document.contains(target)) {
    target.focus();
    return;
  }
  const fallback =
    (testId ? document.querySelector<HTMLElement>(`[data-testid="${testId}"]`) : null) ??
    document.querySelector<HTMLElement>(`[data-testid="agenda-detail-${appointmentId}"]`) ??
    document.querySelector<HTMLElement>(`[data-testid="staff-appointment-open-${appointmentId}"]`);
  fallback?.focus();
}

defineExpose({ openAppointment });

function openClinicalForAppointment(appointment: Appointment): void {
  const patient =
    appointment.status === "COMPLETED"
      ? resolveAuthorizedClinicalPatientForAppointment(
          props.session,
          props.practiceId,
          appointment,
          loadAuthorizedClinicalPatients(),
        )
      : null;
  if (!patient) {
    actionError.value = CLINICAL_CONTEXT_DENIED_MESSAGE;
    focusStaffTestId("staff-action-error");
    return;
  }
  actionError.value = "";
  selectedId.value = "";
  requestClinicalOpen({
    appointmentId: appointment.id,
    patientId: patient.id,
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
        <h3 class="text-sm font-semibold text-ink">Mis citas</h3>
        <label v-if="showListSearch" class="text-xs text-muted">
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
        {{
          appointments.length === 0
            ? "Aún no hay citas."
            : "No hay citas que coincidan con la búsqueda."
        }}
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
            aria-haspopup="dialog"
            @click="selectAppointment(appointment, $event)"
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

        </div>
      </div>

      <ListPager
        v-if="pageCount > 1"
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
      :open="!!selected"
      title="Detalle de la cita"
      size="wide"
      @close="closeDetail"
    >
      <div
        v-if="selected"
        :data-testid="'staff-appointment-detail-' + selected.id"
        class="grid gap-3 text-sm"
      >
        <div
          data-testid="staff-detail-summary"
          tabindex="-1"
          aria-label="Detalle de la cita"
          class="flex flex-wrap items-start justify-between gap-2 rounded-lg outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ls-focus)]"
        >
          <div class="min-w-0">
            <p data-testid="staff-detail-when" class="font-semibold text-ink">
              {{ formatWhenRange(selected) }}
            </p>
            <p
              v-if="bookingKind(selected) === 'initial'"
              :data-testid="'staff-appointment-kind-' + selected.id"
              class="text-xs font-medium text-muted"
            >
              Reserva inicial
            </p>
          </div>
          <StatusBadge
            data-testid="staff-detail-status"
            :label="APPOINTMENT_STATUS_LABELS[selected.status]"
            :tone="APPOINTMENT_STATUS_TONES[selected.status]"
          />
        </div>

        <dl class="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          <dt class="text-muted">Paciente</dt>
          <dd class="text-right text-ink">{{ selected.patient.givenName }}</dd>
          <dt class="text-muted">RUT</dt>
          <dd class="text-right text-ink">{{ selected.patient.rut }}</dd>
          <dt class="text-muted">Correo</dt>
          <dd class="break-all text-right text-ink">{{ selected.patient.email }}</dd>
          <dt class="text-muted">Teléfono</dt>
          <dd class="text-right text-ink">{{ selected.patient.phone }}</dd>
          <dt class="text-muted">Profesional</dt>
          <dd class="text-right text-ink">{{ selected.professionalName }}</dd>
          <template v-if="bookingKind(selected) !== 'initial'">
            <dt class="text-muted">Tratamiento</dt>
            <dd
              class="text-right text-ink"
              :data-testid="'staff-appointment-treatments-' + selected.id"
            >
              {{ appointmentItems(selected).map((item) => item.treatmentName).join(" + ") }}
            </dd>
          </template>
          <dt class="text-muted">Modalidad</dt>
          <dd
            class="text-right text-ink"
            :data-testid="'staff-appointment-modality-' + selected.id"
          >
            {{ selected.variant === "home" ? "Domicilio" : "Consulta" }}
          </dd>
          <dt class="text-muted">Duración</dt>
          <dd
            class="text-right text-ink"
            :data-testid="'staff-appointment-duration-' + selected.id"
          >
            {{ selected.price.durationMinutes }} min
          </dd>
          <template v-if="selected.specialtyName">
            <dt class="text-muted">Especialidad</dt>
            <dd
              class="text-right text-ink"
              :data-testid="'staff-appointment-specialty-' + selected.id"
            >
              {{ selected.specialtyName }}
            </dd>
          </template>
          <template v-if="selected.programName">
            <dt class="text-muted">Programa</dt>
            <dd class="text-right text-ink" :data-testid="'staff-appointment-program-' + selected.id">
              {{ selected.programName }}
            </dd>
          </template>
          <template v-if="selected.variant === 'home'">
            <dt class="text-muted">Dirección</dt>
            <dd class="break-words text-right text-ink">{{ selected.price.address }}</dd>
          </template>
        </dl>

        <ConsentStatusAlert
          :practice-id="practiceId"
          :session="session"
          :appointment="selected"
        />

        <BookingPriceBreakdown
          v-model:open="detailBreakdownOpen"
          :prefix="'staff-' + selected.id"
          :audience="session.role === 'administrator' || session.role === 'dual' ? 'admin' : 'collaborator'"
          :kind="bookingKind(selected)"
          :show-prices="true"
          :items="appointmentItems(selected)"
          :total-clp="selected.price.totalClp ?? null"
          :subtotal-clp="selected.price.subtotalClp ?? selected.price.baseClp ?? null"
          :surcharge-clp="selected.price.surchargeClp ?? 0"
          :sector-description="selected.price.sectorDescription ?? null"
          :show-surcharge="selected.variant === 'home'"
          :total-test-id="'staff-appointment-total-' + selected.id"
        />

        <AppAlert v-if="actionError" data-testid="staff-action-error" title="No se pudo completar la acción" tone="danger" role="alert" tabindex="-1">
          {{ actionError }}
        </AppAlert>

        <div
          v-if="!cancelling && !rescheduling && !correcting"
          class="flex flex-wrap gap-2"
        >
          <AppButton
            v-if="selected.status === 'CONFIRMED' || selected.status === 'IN_PROGRESS'"
            size="sm"
            :data-testid="'staff-action-complete-' + selected.id"
            @click="changeStatus('COMPLETED')"
          >
            Completar
          </AppButton>
          <AppButton
            v-if="selected.status === 'CONFIRMED'"
            size="sm"
            variant="secondary"
            :data-testid="'staff-action-inprogress-' + selected.id"
            @click="changeStatus('IN_PROGRESS')"
          >
            Marcar en curso
          </AppButton>
          <AppButton
            v-if="selected.status === 'CONFIRMED' || selected.status === 'IN_PROGRESS'"
            size="sm"
            variant="ghost"
            :data-testid="'staff-action-noshow-' + selected.id"
            @click="changeStatus('NO_SHOW')"
          >
            Marcar inasistencia
          </AppButton>
          <AppButton
            v-if="canEditAppointment(selected)"
            size="sm"
            variant="ghost"
            :data-testid="'staff-action-cancel-' + selected.id"
            @click="openCancel"
          >
            Cancelar cita
          </AppButton>
          <AppButton
            v-if="canEditAppointment(selected)"
            size="sm"
            variant="secondary"
            :data-testid="'staff-action-edit-' + selected.id"
            @click="openEditCurrent"
          >
            Editar reserva
          </AppButton>
          <AppButton
            v-if="canEditAppointment(selected)"
            size="sm"
            variant="ghost"
            :data-testid="'staff-action-reschedule-' + selected.id"
            @click="openReschedule"
          >
            Reprogramar
          </AppButton>
          <AppButton
            v-if="selectedClinicalPatient"
            size="sm"
            variant="secondary"
            :data-testid="'staff-open-clinical-' + selected.id"
            @click="openClinicalForAppointment(selected)"
          >
            Registrar atención clínica
          </AppButton>
        </div>

        <div
          v-if="cancelling"
          data-testid="staff-cancel-confirm"
          role="alert"
          class="rounded-lg border border-line bg-surface p-3"
        >
          <p
            data-testid="staff-cancel-heading"
            tabindex="-1"
            class="font-medium text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ls-focus)]"
          >
            ¿Cancelar esta cita?
          </p>
          <div class="mt-2 flex flex-wrap gap-2">
            <AppButton size="sm" variant="danger" data-testid="staff-cancel-confirm-yes" @click="confirmCancel">
              Confirmar cancelación
            </AppButton>
            <AppButton size="sm" variant="ghost" data-testid="staff-cancel-confirm-no" @click="closeCancelSubtask">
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
          <div class="grid gap-2">
            <p class="text-sm font-semibold text-ink">Horarios disponibles</p>
            <AppAlert v-if="slotsError" data-testid="staff-reschedule-slots-error" title="Horarios no disponibles" tone="danger" role="alert">
              {{ slotsError }}
            </AppAlert>
            <p
              v-else-if="rescheduleSlots && rescheduleSlots.length === 0"
              data-testid="staff-reschedule-no-slots"
              class="text-xs text-muted"
            >
              No hay horarios para esta fecha. Elige otra.
            </p>
            <BookingSlotGrid
              v-else-if="rescheduleSlots"
              :slots="rescheduleSlots"
              :selected-start="rescheduleStart"
              prefix="staff-reschedule-slot-"
              @select="rescheduleStart = $event"
            />
          </div>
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
            tabindex="-1"
          >
            {{ rescheduleError }}
          </AppAlert>
          <div class="flex flex-wrap gap-2">
            <AppButton
              size="sm"
              data-testid="staff-reschedule-submit"
              :disabled="!rescheduleCanSubmit"
              @click="submitReschedule"
            >
              Confirmar reprogramación
            </AppButton>
            <AppButton size="sm" variant="ghost" data-testid="staff-reschedule-cancel" @click="closeRescheduleSubtask">
              Volver
            </AppButton>
          </div>
        </div>

        <AppDisclosure
          v-show="!cancelling && !rescheduling && !correcting"
          id="staff-correction-disclosure"
          title="Corrección de estado"
          :initially-open="false"
        >
          <div class="grid gap-2">
            <AppButton
              v-if="!correcting && !cancelling && !rescheduling"
              size="sm"
              variant="ghost"
              :data-testid="'staff-action-correct-' + selected.id"
              @click="openCorrection"
            >
              Corregir estado
            </AppButton>
          </div>
        </AppDisclosure>

        <div
          v-if="correcting"
          data-testid="staff-correction-panel"
          class="grid gap-3 rounded-lg border border-line bg-surface p-3"
        >
          <p
            data-testid="staff-correction-heading"
            tabindex="-1"
            class="font-semibold text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ls-focus)]"
          >
            Corrección explícita de estado
          </p>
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
          <AppAlert v-if="correctionError" data-testid="staff-correction-error" title="No se pudo corregir" tone="danger" role="alert" tabindex="-1">
            {{ correctionError }}
          </AppAlert>
          <div class="flex flex-wrap gap-2">
            <AppButton size="sm" data-testid="staff-correction-submit" @click="submitCorrection">
              Guardar corrección
            </AppButton>
            <AppButton size="sm" variant="ghost" data-testid="staff-correction-cancel" @click="closeCorrectionSubtask">
              Volver
            </AppButton>
          </div>
        </div>

        <section v-show="!cancelling && !rescheduling && !correcting" data-testid="staff-history">
          <AppDisclosure id="staff-history-disclosure" title="Historial" :initially-open="false">
            <ol class="grid gap-2">
              <li
                v-for="entry in selected.history"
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
          </AppDisclosure>
        </section>
      </div>
    </AppModal>

    <AppModal
      :open="!!editingAppointment"
      title="Editar reserva"
      size="wide"
      @close="cancelEdit"
    >
      <StaffBookingForm
        v-if="editingAppointment"
        :practice-id="practiceId"
        :session="session"
        :editing-appointment="editingAppointment"
        @booked="onEdited"
      />
      <template #actions>
        <AppButton variant="ghost" data-testid="staff-edit-cancel" @click="cancelEdit">
          Cancelar
        </AppButton>
        <AppButton type="submit" form="staff-booking-form" data-testid="booking-submit">
          Guardar reserva
        </AppButton>
      </template>
    </AppModal>

    <AppOperationFeedback
      :toast="toast"
      :ack="ack"
      @dismiss-toast="dismissToast"
      @acknowledge="acknowledgeOperation"
    />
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
