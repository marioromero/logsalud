<script setup lang="ts">
import { computed, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppModal from "../../Components/AppModal.vue";
import AppOperationFeedback from "../../Components/AppOperationFeedback.vue";
import AppTabs from "../../Components/AppTabs.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import { useOperationFeedback } from "../../Composables/useOperationFeedback";
import type { TabItem } from "../../Types";
import type { MockSession, ModuleId } from "../Shared/identity";
import {
  INVITATION_STATUS_LABELS,
  INVITATION_STATUS_TONES,
  PATIENT_STATUS_LABELS,
  PATIENT_STATUS_TONES,
  type Patient,
} from "../Shared/patients";
import { useIdentityPreview } from "../Identity/useIdentityPreview";
import StaffBookingForm from "../Agenda/StaffBookingForm.vue";
import { ownProfile } from "../Agenda/blocks";
import type { Appointment } from "../Shared/agenda";
import ClinicalRecord from "../Clinical/ClinicalRecord.vue";
import ProgramsRecord from "../Programs/ProgramsRecord.vue";
import PatientConsentPanel from "./PatientConsentPanel.vue";
import PatientProfilePanel from "./PatientProfilePanel.vue";

type WorkspaceTab = "ficha" | "consentimientos" | "atenciones" | "programas";

const PROGRAMS_VIEW = "programs" as ModuleId;

const props = withDefaults(
  defineProps<{
    practiceId: string;
    session: MockSession;
    patient: Patient;
    initialTab?: WorkspaceTab;
    initialAppointmentId?: string | null;
    initialAttendanceId?: string | null;
    source?: "patients" | "clinical" | "programs";
    backTestId?: string;
  }>(),
  {
    initialTab: "ficha",
    initialAppointmentId: null,
    initialAttendanceId: null,
    source: "patients",
    backTestId: "patient-back",
  },
);

const emit = defineEmits<{
  (event: "changed", patient: Patient, notice: string): void;
  (event: "close"): void;
}>();

const preview = useIdentityPreview();
const currentPatient = ref<Patient>(props.patient);
watch(
  () => props.patient,
  (patient) => {
    currentPatient.value = patient;
  },
);

const canPatientDetail = computed(
  () => preview.attemptModule("patients", props.practiceId).status === "valid",
);
const canClinical = computed(
  () => preview.attemptModule("clinical", props.practiceId).status === "valid",
);
const canPrograms = computed(
  () => preview.attemptModule(PROGRAMS_VIEW, props.practiceId).status === "valid",
);

function availableTabs(): WorkspaceTab[] {
  const list: WorkspaceTab[] = [];
  if (canPatientDetail.value) {
    list.push("ficha", "consentimientos");
  }
  if (currentPatient.value.status === "verified") {
    if (canClinical.value) {
      list.push("atenciones");
    }
    if (canPrograms.value) {
      list.push("programas");
    }
  }
  return list;
}

const tabs = computed<TabItem[]>(() => {
  const labels: Record<WorkspaceTab, string> = {
    ficha: "Ficha",
    consentimientos: "Consentimientos",
    atenciones: "Atenciones",
    programas: "Programas",
  };
  return availableTabs().map((id) => ({ id, label: labels[id] }));
});

function resolveInitialTab(): WorkspaceTab {
  const allowed = availableTabs();
  return allowed.includes(props.initialTab) ? props.initialTab : (allowed[0] ?? "ficha");
}

const activeTab = ref<WorkspaceTab>(resolveInitialTab());
const programAttendanceId = ref<string | null>(props.initialAttendanceId ?? null);
const clinicalRefreshToken = ref(0);
const programsRefreshToken = ref(0);
const clinicalStale = ref(false);
const programsStale = ref(false);

watch(tabs, () => {
  const allowed = availableTabs();
  if (!allowed.includes(activeTab.value)) {
    activeTab.value = allowed[0] ?? "ficha";
  }
});

watch(activeTab, (tab) => {
  if (tab === "programas" && programsStale.value) {
    programsStale.value = false;
    programsRefreshToken.value += 1;
  } else if (tab === "atenciones" && clinicalStale.value) {
    clinicalStale.value = false;
    clinicalRefreshToken.value += 1;
  }
});

watch(
  () => [props.patient.id, props.practiceId, props.session.userId, props.initialTab] as const,
  (next, previous) => {
    currentPatient.value = props.patient;
    if (
      !previous ||
      next.some((value, index) => value !== previous[index])
    ) {
      activeTab.value = resolveInitialTab();
      programAttendanceId.value = props.initialAttendanceId ?? null;
      clinicalRefreshToken.value = 0;
      programsRefreshToken.value = 0;
      clinicalStale.value = false;
      programsStale.value = false;
    }
  },
);

const backLabel = computed(() =>
  props.source === "patients" ? "← Volver al directorio" : "← Volver a pacientes autorizados",
);

const canBook = computed(
  () =>
    props.session.practiceId === props.practiceId &&
    !!ownProfile(props.session),
);
const { ack, showAck, dismissToast, acknowledge } = useOperationFeedback();
const bookingOpen = ref(false);
const bookingPatient = computed(() => ({
  givenName: currentPatient.value.fullName,
  rut: currentPatient.value.rut,
  email: currentPatient.value.email,
  phone: currentPatient.value.phone,
}));

function openBooking(): void {
  bookingOpen.value = true;
}

function onBooked(appointment: Appointment): void {
  bookingOpen.value = false;
  showAck({
    title: "Reserva confirmada",
    message:
      `Reserva confirmada: ${appointment.date.split("-").reverse().join("/")} ` +
      `${appointment.start} · ${appointment.price.durationMinutes} min` +
      `${appointment.programName ? " · " + appointment.programName : ""}.`,
  });
}

function onPatientChanged(patient: Patient, notice = ""): void {
  currentPatient.value = patient;
  emit("changed", patient, notice);
}

function openProgramsTab(attendanceId?: string): void {
  if (attendanceId) {
    programAttendanceId.value = attendanceId;
  }
  if (availableTabs().includes("programas")) {
    activeTab.value = "programas";
  }
}

function onClinicalAttendanceChanged(): void {
  programsStale.value = true;
}

function onProgramsChanged(kind?: "program" | "membership"): void {
  if (kind === "membership") {
    clinicalStale.value = true;
  }
}

const workspaceKey = computed(
  () => `${currentPatient.value.id}/${props.practiceId}/${props.session.userId}`,
);
const clinicalPanelKey = computed(
  () =>
    `${workspaceKey.value}/${currentPatient.value.status}/${currentPatient.value.updatedAt}/${props.initialAppointmentId ?? ""}`,
);
const programsPanelKey = computed(
  () =>
    `${workspaceKey.value}/${currentPatient.value.status}/${currentPatient.value.updatedAt}/${programAttendanceId.value ?? ""}`,
);
</script>

<template>
  <div class="space-y-4" data-testid="patient-detail">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0">
        <AppButton :data-testid="backTestId" variant="ghost" size="sm" @click="emit('close')">
          {{ backLabel }}
        </AppButton>
        <h2 data-testid="patient-detail-name" class="mt-2 text-xl font-bold tracking-tight text-ink">
          {{ currentPatient.fullName }}
        </h2>
        <p class="mt-1 text-sm text-muted">RUT {{ currentPatient.rut }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <span class="inline-flex items-center gap-1 text-xs text-muted">
          <span>Paciente</span>
          <StatusBadge
            data-testid="patient-detail-status"
            :label="PATIENT_STATUS_LABELS[currentPatient.status]"
            :tone="PATIENT_STATUS_TONES[currentPatient.status]"
          />
        </span>
        <span
          v-if="currentPatient.invitation"
          class="inline-flex items-center gap-1 text-xs text-muted"
        >
          <span>Invitación</span>
          <StatusBadge
            data-testid="patient-detail-invitation-status"
            :label="INVITATION_STATUS_LABELS[currentPatient.invitation.status]"
            :tone="INVITATION_STATUS_TONES[currentPatient.invitation.status]"
          />
        </span>
        <AppButton
          v-if="canBook"
          data-testid="patient-book-appointment"
          variant="secondary"
          size="sm"
          @click="openBooking"
        >
          Agendar hora
        </AppButton>
      </div>
    </div>

    <AppAlert
      v-if="currentPatient.status === 'provisional'"
      data-testid="patient-clinical-status"
      title="Historial clínico bloqueado"
      tone="warning"
      role="status"
    >
      Verifica la identidad y el contacto para habilitarlo.
    </AppAlert>

    <AppTabs v-model="activeTab" :tabs="tabs" label="Categorías del paciente">
      <template #default="{ active }">
        <KeepAlive>
          <PatientProfilePanel
            v-if="active === 'ficha'"
            :key="'ficha-' + workspaceKey"
            :practice-id="practiceId"
            :session="session"
            :patient="currentPatient"
            @changed="onPatientChanged"
          />
          <PatientConsentPanel
            v-else-if="active === 'consentimientos'"
            :key="'consentimientos-' + workspaceKey"
            :practice-id="practiceId"
            :session="session"
            :patient="currentPatient"
            @changed="onPatientChanged"
          />
          <ClinicalRecord
            v-else-if="active === 'atenciones'"
            :key="'atenciones-' + clinicalPanelKey"
            :practice-id="practiceId"
            :patient-id="currentPatient.id"
            :session="session"
            :initial-appointment-id="initialAppointmentId"
            :refresh-token="clinicalRefreshToken"
            @open-programs="openProgramsTab"
            @attendance-changed="onClinicalAttendanceChanged"
          />
          <ProgramsRecord
            v-else-if="active === 'programas'"
            :key="'programas-' + programsPanelKey"
            :practice-id="practiceId"
            :patient-id="currentPatient.id"
            :auth-session="session"
            :initial-attendance-id="programAttendanceId"
            :refresh-token="programsRefreshToken"
            @programs-changed="onProgramsChanged"
          />
        </KeepAlive>
      </template>
    </AppTabs>

    <AppModal :open="bookingOpen" title="Agendar hora" size="wide" @close="bookingOpen = false">
      <StaffBookingForm
        v-if="bookingOpen"
        :practice-id="practiceId"
        :session="session"
        :initial-patient="bookingPatient"
        :initial-patient-id="currentPatient.id"
        patient-locked
        @booked="onBooked"
      />
      <template #actions>
        <AppButton variant="ghost" data-testid="patient-booking-cancel" @click="bookingOpen = false">
          Cancelar
        </AppButton>
        <AppButton type="submit" form="staff-booking-form" data-testid="booking-submit">
          Confirmar reserva
        </AppButton>
      </template>
    </AppModal>

    <AppOperationFeedback :ack="ack" @dismiss-toast="dismissToast" @acknowledge="acknowledge" />
  </div>
</template>
