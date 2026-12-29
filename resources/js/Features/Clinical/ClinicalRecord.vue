<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppDate from "../../Components/AppDate.vue";
import AppDisclosure from "../../Components/AppDisclosure.vue";
import AppField from "../../Components/AppField.vue";
import AppModal from "../../Components/AppModal.vue";
import AppOperationFeedback from "../../Components/AppOperationFeedback.vue";
import AppSelect from "../../Components/AppSelect.vue";
import MediaThumb from "../../Components/MediaThumb.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import { formatClp } from "../../Composables/formatClp";
import { useOperationFeedback } from "../../Composables/useOperationFeedback";
import ListPager from "../Agenda/ListPager.vue";
import { createMockAgendaAdapter } from "../Agenda/appointments";
import { representativeRelationshipLabel } from "../Shared/patients";
import { formatTimestamp, type Patient } from "../Shared/patients";
import type { Appointment } from "../Shared/agenda";
import type { MockSession } from "../Shared/identity";
import {
  CARE_STATUS_LABELS,
  CARE_STATUS_TONES,
  CLINICAL_DOCUMENT_TYPE_OPTIONS,
  CLINICAL_LOCATION_LABELS,
  emptyClinicalIntake,
  rutKey,
  type Attendance,
  type AttendanceMedia,
  type AttendanceSnapshot,
  type ClinicalIntakeInput,
  type ClinicalPatientRecord,
} from "../Shared/clinical";
import { createMockClinicalAdapter } from "./adapters";
import AttendanceForm from "./AttendanceForm.vue";
import ConsentStatusAlert from "../Patients/ConsentStatusAlert.vue";
import { patientsRevision } from "../Patients/storage";

const props = defineProps<{
  practiceId: string;
  patientId: string;
  session: MockSession;
  initialAppointmentId?: string | null;
  refreshToken?: number;
}>();

const emit = defineEmits<{
  (event: "open-programs", attendanceId?: string): void;
  (event: "attendance-changed"): void;
}>();

const adapter = createMockClinicalAdapter();
const agenda = createMockAgendaAdapter();
const PAGE_SIZE = 5;
const { ack, showAck, dismissToast, acknowledge } = useOperationFeedback();

const data = ref<ClinicalPatientRecord | null>(null);
const loadError = ref("");
const refreshError = ref("");
const intakeForm = reactive<ClinicalIntakeInput>(emptyClinicalIntake());
const intakeError = ref("");
const intakeOpen = ref(false);

const attendanceSearch = ref("");
const attendancePage = ref(1);
const expandedId = ref<string | null>(null);
const creating = ref(false);
const createDraft = ref<{
  date?: string;
  time?: string;
  location?: "clinic" | "home" | "";
  treatmentDescription?: string;
  appointmentId?: string | null;
} | undefined>(undefined);
const correctingId = ref<string | null>(null);
const correctionForm = ref<InstanceType<typeof AttendanceForm> | null>(null);
const correctionDirty = ref(false);
const correctionDiscardOpen = ref(false);
const correctionFocusAfterAck = ref<string | null>(null);
const savedPreview = ref<{
  id: string;
  url: string | null;
  text: string;
  error: string;
} | null>(null);
const autoOpenedAppointment = ref(false);

const today = new Date().toISOString().slice(0, 10);

function applyIntakeDefaults(patient: Patient, record: ClinicalPatientRecord["record"]): void {
  const blank = emptyClinicalIntake();
  Object.assign(intakeForm, blank);
  if (record) {
    Object.assign(intakeForm, record.intake);
    return;
  }
  intakeForm.admissionDate = today;
  intakeForm.documentType = "RUT";
  intakeForm.documentNumber = patient.rut;
  if (patient.representative) {
    intakeForm.representativeName = patient.representative.name;
    intakeForm.representativeRelationship = representativeRelationshipLabel(
      patient.representative.relationship,
    );
  }
}

function loadRecord(resetIntake: boolean): void {
  loadError.value = "";
  const result = adapter.loadRecord(props.session, props.practiceId, props.patientId);
  if (result.status !== "valid") {
    if (!resetIntake && data.value) {
      refreshError.value = result.message;
      return;
    }
    refreshError.value = "";
    loadError.value = result.message;
    data.value = null;
    return;
  }
  refreshError.value = "";
  data.value = result.data;
  if (resetIntake) {
    applyIntakeDefaults(result.data.patient, result.data.record);
    intakeError.value = "";
    intakeOpen.value = false;
    attendanceSearch.value = "";
    attendancePage.value = 1;
    expandedId.value = null;
    creating.value = false;
    correctingId.value = null;
    correctionDirty.value = false;
    correctionDiscardOpen.value = false;
    correctionFocusAfterAck.value = null;
    savedPreview.value = null;
    autoOpenedAppointment.value = false;
  }
}

onMounted(() => loadRecord(true));
watch(
  () => [props.practiceId, props.patientId] as const,
  () => loadRecord(true),
);
watch(
  () => props.refreshToken,
  () => {
    if (data.value) {
      loadRecord(false);
    }
  },
);
watch(patientsRevision, () => {
  if (data.value) {
    loadRecord(false);
  }
});

const patient = computed(() => data.value?.patient ?? null);
const record = computed(() => data.value?.record ?? null);

const completedAppointments = computed<Appointment[]>(() => {
  if (!data.value) {
    return [];
  }
  const result = agenda.listForStaff(props.session, props.practiceId);
  if (result.status !== "valid") {
    return [];
  }
  const key = rutKey(data.value.patient.rut);
  return result.data.filter(
    (appointment) =>
      appointment.status === "COMPLETED" && rutKey(appointment.patient.rut) === key,
  );
});

watch(
  [data, completedAppointments, () => props.initialAppointmentId],
  () => {
    if (autoOpenedAppointment.value || !data.value || !props.initialAppointmentId) {
      return;
    }
    const appointment = completedAppointments.value.find(
      (item) => item.id === props.initialAppointmentId,
    );
    if (!appointment) {
      return;
    }
    autoOpenedAppointment.value = true;
    createDraft.value = {
      date: appointment.date,
      time: appointment.start,
      location: appointment.variant,
      treatmentDescription: appointment.treatmentName ?? "",
      appointmentId: appointment.id,
    };
    creating.value = true;
    correctingId.value = null;
    correctionDirty.value = false;
    correctionDiscardOpen.value = false;
  },
  { immediate: true },
);

const careEvents = computed(() => data.value?.careEvents ?? []);

const sortedAttendances = computed<Attendance[]>(() =>
  [...(data.value?.attendances ?? [])].sort(
    (a, b) =>
      `${b.current.date}T${b.current.time}`.localeCompare(
        `${a.current.date}T${a.current.time}`,
      ) || b.createdAt.localeCompare(a.createdAt),
  ),
);

const filteredAttendances = computed(() => {
  const term = attendanceSearch.value.trim().toLowerCase();
  if (!term) {
    return sortedAttendances.value;
  }
  return sortedAttendances.value.filter((attendance) => {
    const current = attendance.current;
    const text = [
      current.date,
      current.time,
      CLINICAL_LOCATION_LABELS[current.location],
      current.professionalName,
      current.treatmentDescription,
      current.internalNotes,
      current.patientVisibleNotes,
      current.instructions,
      current.programReference,
      ...current.items.map((item) => item.treatmentName),
      ...attendance.corrections.map((correction) => correction.reason),
    ]
      .join(" ")
      .toLowerCase();
    return text.includes(term);
  });
});

const attendancePageCount = computed(() =>
  Math.max(1, Math.ceil(filteredAttendances.value.length / PAGE_SIZE)),
);
const pagedAttendances = computed(() =>
  filteredAttendances.value.slice(
    (attendancePage.value - 1) * PAGE_SIZE,
    attendancePage.value * PAGE_SIZE,
  ),
);

watch(attendanceSearch, () => {
  attendancePage.value = 1;
  expandedId.value = null;
});
watch(attendancePageCount, (count) => {
  if (attendancePage.value > count) {
    attendancePage.value = count;
  }
});

function attendanceTotal(attendance: Attendance): number {
  return attendance.current.items.reduce(
    (sum, item) => sum + item.agreedAmountClp,
    0,
  );
}

function snapshotTotal(snapshot: AttendanceSnapshot): number {
  return snapshot.items.reduce((sum, item) => sum + item.agreedAmountClp, 0);
}

function toggleAttendance(id: string): void {
  expandedId.value = expandedId.value === id ? null : id;
  savedPreview.value = null;
}

const correctingAttendance = computed<Attendance | null>(
  () => sortedAttendances.value.find((attendance) => attendance.id === correctingId.value) ?? null,
);

function openCreate(): void {
  createDraft.value = undefined;
  creating.value = true;
  correctingId.value = null;
  correctionDirty.value = false;
  correctionDiscardOpen.value = false;
}

function openCorrection(id: string): void {
  correctingId.value = id;
  creating.value = false;
  correctionDirty.value = false;
  correctionDiscardOpen.value = false;
  correctionFocusAfterAck.value = null;
}

function focusCorrectionEntry(attendanceId: string): void {
  void nextTick(() => {
    window.setTimeout(() => {
      const button = document.querySelector<HTMLElement>(
        `[data-testid="clinical-attendance-correct-${attendanceId}"]`,
      );
      const fallback = document.querySelector<HTMLElement>(
        `[data-testid="clinical-attendance-row"][data-attendance-id="${attendanceId}"] [data-testid^="clinical-attendance-toggle-"]`,
      );
      (button ?? fallback)?.focus();
    }, 0);
  });
}

function requestCorrectionClose(): void {
  if (!correctingId.value) {
    return;
  }
  if (correctionDirty.value) {
    correctionDiscardOpen.value = true;
    return;
  }
  closeCorrection();
}

function closeCorrection(focus = true): void {
  const attendanceId = correctingId.value;
  correctionDiscardOpen.value = false;
  correctionDirty.value = false;
  correctingId.value = null;
  if (focus && attendanceId) {
    focusCorrectionEntry(attendanceId);
  }
}

function keepCorrectionEditing(): void {
  correctionDiscardOpen.value = false;
}

function discardCorrectionDraft(): void {
  closeCorrection();
}

function saveCorrection(): void {
  correctionForm.value?.submit();
}

function acknowledgeClinicalFeedback(): void {
  acknowledge();
  const attendanceId = correctionFocusAfterAck.value;
  correctionFocusAfterAck.value = null;
  if (attendanceId) {
    focusCorrectionEntry(attendanceId);
  }
}

function openIntakeEdit(): void {
  applyIntakeDefaults(patient.value!, record.value);
  intakeError.value = "";
  intakeOpen.value = true;
}

function onAttendanceSaved(notice: string): void {
  creating.value = false;
  correctingId.value = null;
  correctionDirty.value = false;
  correctionDiscardOpen.value = false;
  correctionFocusAfterAck.value = null;
  createDraft.value = undefined;
  attendanceSearch.value = "";
  attendancePage.value = 1;
  reloadAfterAttendanceChange();
  showAck({ title: "Atención registrada", message: notice });
  emit("attendance-changed");
}

function onCorrectionSaved(notice: string): void {
  const attendanceId = correctingId.value;
  correctionDiscardOpen.value = false;
  correctionDirty.value = false;
  correctingId.value = null;
  correctionFocusAfterAck.value = attendanceId;
  reloadAfterAttendanceChange();
  showAck({ title: "Corrección registrada", message: notice });
  emit("attendance-changed");
}

function reloadAfterAttendanceChange(): void {
  loadRecord(false);
}

function saveIntake(): void {
  intakeError.value = "";
  if (!data.value) {
    intakeError.value = "No fue posible cargar la ficha clínica.";
    return;
  }
  const result = adapter.saveIntake(
    props.session,
    props.practiceId,
    props.patientId,
    intakeForm,
  );
  if (result.status !== "valid") {
    intakeError.value = result.message;
    return;
  }
  if (data.value) {
    data.value = { ...data.value, record: result.data };
  }
  Object.assign(intakeForm, result.data.intake);
  intakeOpen.value = false;
  showAck({
    title: "Ficha de ingreso guardada",
    message: `Ficha de ingreso guardada · Identificador ${result.data.id}.`,
  });
}

function openPrograms(): void {
  emit("open-programs", expandedId.value ?? undefined);
}

function previewBelongs(attendance: Attendance): boolean {
  return Boolean(
    savedPreview.value &&
      attendance.current.media.some((item) => item.id === savedPreview.value?.id),
  );
}

function previewSavedMedia(attendance: Attendance, media: AttendanceMedia): void {
  savedPreview.value = null;
  const result = adapter.previewMedia(
    props.session,
    props.practiceId,
    props.patientId,
    media,
  );
  if (result.status !== "valid") {
    savedPreview.value = {
      id: media.id,
      url: null,
      text: "",
      error: result.message,
    };
    return;
  }
  savedPreview.value = {
    id: media.id,
    url: result.data.url,
    text: `${result.data.message} ${result.data.name} · ${result.data.visibility === "shared" ? "Compartido con el paciente" : "Privado"}.`,
    error: "",
  };
}
</script>

<template>
  <div data-testid="clinical-record" class="grid gap-4 text-sm">
    <AppAlert
      v-if="loadError"
      data-testid="clinical-record-error"
      title="Ficha clínica no disponible"
      tone="danger"
      role="alert"
    >
      {{ loadError }}
    </AppAlert>

    <template v-else-if="data && patient">
      <AppAlert
        v-if="refreshError"
        data-testid="clinical-refresh-error"
        title="No se pudo actualizar la ficha clínica"
        tone="danger"
        role="alert"
      >
        <p>{{ refreshError }}</p>
        <AppButton
          data-testid="clinical-refresh-retry"
          variant="secondary"
          size="sm"
          class="mt-2"
          @click="loadRecord(false)"
        >
          Reintentar
        </AppButton>
      </AppAlert>

      <AppCard data-testid="clinical-intake-card" title="Ficha de ingreso y evaluación clínica">
        <div class="grid gap-3">
          <div data-testid="clinical-identity-card" class="grid gap-2 rounded-lg border border-line bg-canvas p-3 text-xs">
            <p data-testid="clinical-intake-meta" class="text-muted">
              <template v-if="record">
                Identificador:
                <span data-testid="clinical-record-id" class="font-medium text-ink">{{ record.id }}</span>
                ·
                <span data-testid="clinical-record-attribution">
                  Creada: {{ formatTimestamp(record.createdAt) }} por {{ record.createdByName }} ·
                  Última actualización: {{ formatTimestamp(record.updatedAt) }} por {{ record.updatedByName }}
                </span>.
              </template>
              <span v-else data-testid="clinical-record-id">Identificador pendiente de guardar</span>
            </p>

            <div class="flex flex-wrap gap-x-4 gap-y-1 text-muted">
              <p>
                Correo:
                <span data-testid="clinical-identity-email" class="break-all text-ink">{{ patient.email }}</span>
              </p>
              <p>
                Teléfono:
                <span data-testid="clinical-identity-phone" class="text-ink">{{ patient.phone }}</span>
              </p>
            </div>

            <section data-testid="clinical-care-panel" class="grid gap-2">
              <p class="font-semibold text-ink">Participación en la atención</p>
              <ul v-if="careEvents.length" class="flex flex-wrap gap-2">
                <li
                  v-for="event in careEvents"
                  :key="event.id"
                  class="inline-flex items-center gap-2 rounded-md border border-line bg-surface px-2 py-1"
                >
                  <span class="font-medium text-ink">{{ event.professionalName }}</span>
                  <StatusBadge
                    :data-testid="'clinical-care-status-' + event.id"
                    :label="CARE_STATUS_LABELS[event.status]"
                    :tone="CARE_STATUS_TONES[event.status]"
                  />
                </li>
              </ul>
              <p v-else class="text-muted">
                Sin eventos de participación informados para este paciente.
              </p>
              <AppDisclosure
                v-if="careEvents.length"
                id="clinical-care-detail"
                title="Detalle de participación"
                :initially-open="false"
              >
                <ul class="grid gap-2">
                  <li
                    v-for="event in careEvents"
                    :key="event.id"
                    data-testid="clinical-care-event"
                    class="grid gap-1 rounded-md border border-line bg-surface p-2"
                  >
                    <span class="font-medium text-ink">{{ event.professionalName }}</span>
                    <span class="text-muted">
                      {{ event.reason }}
                      · Asignada: {{ formatTimestamp(event.assignedAt) }} por {{ event.assignedByName }}
                      <template v-if="event.status === 'revoked' && event.revokedAt">
                        · Revocada: {{ formatTimestamp(event.revokedAt) }} por {{ event.revokedByName }}
                      </template>
                    </span>
                  </li>
                </ul>
              </AppDisclosure>
            </section>
          </div>

          <template v-if="record">
            <div data-testid="clinical-intake-summary" class="grid gap-2 rounded-lg border border-line bg-canvas p-3 text-xs">
              <p class="text-sm font-semibold text-ink">Ficha de ingreso registrada</p>
              <dl class="grid gap-2 sm:grid-cols-2">
                <div>
                  <dt class="text-muted">Documento</dt>
                  <dd class="break-words text-ink">{{ record.intake.documentNumber || "—" }} · {{ record.intake.admissionDate || "—" }}</dd>
                </div>
                <div>
                  <dt class="text-muted">Diagnóstico</dt>
                  <dd class="whitespace-pre-wrap break-words text-ink">{{ record.intake.diagnosis || "—" }}</dd>
                </div>
                <div class="sm:col-span-2">
                  <dt class="text-muted">Evaluación</dt>
                  <dd class="whitespace-pre-wrap break-words text-ink">{{ record.intake.evaluation || "—" }}</dd>
                </div>
              </dl>
              <div>
                <AppButton
                  size="sm"
                  variant="secondary"
                  data-testid="clinical-intake-edit"
                  @click="openIntakeEdit"
                >
                  Editar ficha de ingreso
                </AppButton>
              </div>
            </div>
          </template>

          <template v-else>
            <AppDisclosure id="clinical-intake-identification" title="Identificación, contacto y representante" :initially-open="false">
              <div class="grid gap-3 sm:grid-cols-2">
                <AppSelect
                  id="clinical-document-type"
                  v-model="intakeForm.documentType"
                  label="Tipo de documento"
                  :options="CLINICAL_DOCUMENT_TYPE_OPTIONS"
                  placeholder="Seleccionar tipo"
                />
                <AppField
                  id="clinical-document-number"
                  v-model="intakeForm.documentNumber"
                  label="Número de documento"
                />
                <AppField
                  id="clinical-address"
                  v-model="intakeForm.address"
                  label="Domicilio"
                />
                <AppDate
                  id="clinical-admission-date"
                  v-model="intakeForm.admissionDate"
                  label="Fecha de ingreso"
                  required
                />
                <AppDate
                  id="clinical-birth-date"
                  v-model="intakeForm.birthDate"
                  label="Fecha de nacimiento"
                />
                <AppField
                  id="clinical-sex"
                  v-model="intakeForm.sex"
                  label="Sexo"
                />
                <AppField
                  id="clinical-occupation"
                  v-model="intakeForm.occupation"
                  label="Ocupación"
                />
                <AppField
                  id="clinical-health-system"
                  v-model="intakeForm.healthSystem"
                  label="Sistema de salud"
                />
                <AppField
                  id="clinical-rep-name"
                  v-model="intakeForm.representativeName"
                  label="Representante o agente (si aplica)"
                />
                <AppField
                  id="clinical-rep-relationship"
                  v-model="intakeForm.representativeRelationship"
                  label="Vínculo o autoridad del representante"
                />
              </div>
            </AppDisclosure>

            <AppDisclosure id="clinical-intake-evaluation" title="Evaluación clínica" :initially-open="true">
              <div class="grid gap-3 sm:grid-cols-2">
                <AppField id="clinical-diagnosis" v-model="intakeForm.diagnosis" label="Diagnóstico" multiline />
                <AppField id="clinical-evaluation" v-model="intakeForm.evaluation" label="Evaluación" multiline />
                <AppField id="clinical-anthropometry" v-model="intakeForm.anthropometry" label="Antropometría" multiline />
                <AppField id="clinical-physical-exam" v-model="intakeForm.physicalExamination" label="Exploración física" multiline />
                <AppField id="clinical-special-tests" v-model="intakeForm.specialTests" label="Pruebas especiales" multiline />
                <AppField id="clinical-exams-images" v-model="intakeForm.examsImages" label="Exámenes e imágenes" multiline />
                <AppField id="clinical-symptoms" v-model="intakeForm.symptoms" label="Sintomatología" multiline />
                <AppField id="clinical-therapy-objective" v-model="intakeForm.therapyObjective" label="Objetivo de la terapia" multiline />
                <div class="sm:col-span-2">
                  <AppField id="clinical-observations" v-model="intakeForm.observations" label="Observaciones" multiline />
                </div>
              </div>
            </AppDisclosure>

            <AppAlert
              v-if="intakeError"
              data-testid="clinical-intake-error"
              title="No se pudo guardar la ficha de ingreso"
              tone="danger"
              role="alert"
            >
              {{ intakeError }}
            </AppAlert>
            <div>
              <AppButton size="sm" data-testid="clinical-intake-save" @click="saveIntake">
                Guardar ficha de ingreso
              </AppButton>
            </div>
          </template>
        </div>
      </AppCard>

      <AppModal
        :open="intakeOpen"
        title="Editar ficha de ingreso"
        size="wide"
        bounded
        @close="intakeOpen = false"
      >
        <div v-if="intakeOpen" class="grid gap-3">
          <AppDisclosure id="clinical-intake-edit-identification" title="Identificación, contacto y representante" :initially-open="false">
            <div class="grid gap-3 sm:grid-cols-2">
              <AppSelect
                id="clinical-document-type"
                v-model="intakeForm.documentType"
                label="Tipo de documento"
                :options="CLINICAL_DOCUMENT_TYPE_OPTIONS"
                placeholder="Seleccionar tipo"
              />
              <AppField id="clinical-document-number" v-model="intakeForm.documentNumber" label="Número de documento" />
              <AppField id="clinical-address" v-model="intakeForm.address" label="Domicilio" />
              <AppDate id="clinical-admission-date" v-model="intakeForm.admissionDate" label="Fecha de ingreso" required />
              <AppDate id="clinical-birth-date" v-model="intakeForm.birthDate" label="Fecha de nacimiento" />
              <AppField id="clinical-sex" v-model="intakeForm.sex" label="Sexo" />
              <AppField id="clinical-occupation" v-model="intakeForm.occupation" label="Ocupación" />
              <AppField id="clinical-health-system" v-model="intakeForm.healthSystem" label="Sistema de salud" />
              <AppField id="clinical-rep-name" v-model="intakeForm.representativeName" label="Representante o agente (si aplica)" />
              <AppField id="clinical-rep-relationship" v-model="intakeForm.representativeRelationship" label="Vínculo o autoridad del representante" />
            </div>
          </AppDisclosure>
          <AppDisclosure id="clinical-intake-edit-evaluation" title="Evaluación clínica" :initially-open="true">
            <div class="grid gap-3 sm:grid-cols-2">
              <AppField id="clinical-diagnosis" v-model="intakeForm.diagnosis" label="Diagnóstico" multiline />
              <AppField id="clinical-evaluation" v-model="intakeForm.evaluation" label="Evaluación" multiline />
              <AppField id="clinical-anthropometry" v-model="intakeForm.anthropometry" label="Antropometría" multiline />
              <AppField id="clinical-physical-exam" v-model="intakeForm.physicalExamination" label="Exploración física" multiline />
              <AppField id="clinical-special-tests" v-model="intakeForm.specialTests" label="Pruebas especiales" multiline />
              <AppField id="clinical-exams-images" v-model="intakeForm.examsImages" label="Exámenes e imágenes" multiline />
              <AppField id="clinical-symptoms" v-model="intakeForm.symptoms" label="Sintomatología" multiline />
              <AppField id="clinical-therapy-objective" v-model="intakeForm.therapyObjective" label="Objetivo de la terapia" multiline />
              <div class="sm:col-span-2">
                <AppField id="clinical-observations" v-model="intakeForm.observations" label="Observaciones" multiline />
              </div>
            </div>
          </AppDisclosure>
          <AppAlert
            v-if="intakeError"
            data-testid="clinical-intake-error"
            title="No se pudo guardar la ficha de ingreso"
            tone="danger"
            role="alert"
          >
            {{ intakeError }}
          </AppAlert>
        </div>
        <template #actions>
          <AppButton variant="ghost" data-testid="clinical-intake-cancel" @click="intakeOpen = false">
            Cancelar
          </AppButton>
          <AppButton data-testid="clinical-intake-save" @click="saveIntake">
            Guardar ficha de ingreso
          </AppButton>
        </template>
      </AppModal>

      <AppCard data-testid="clinical-attendance-card" title="Atenciones completadas">
        <div class="grid gap-3">
          <ConsentStatusAlert
            :practice-id="practiceId"
            :session="session"
            :patient="patient"
          />
          <div class="flex flex-wrap items-end justify-between gap-2">
            <div class="min-w-48 flex-1">
              <AppField
                id="clinical-attendance-search"
                v-model="attendanceSearch"
                label="Buscar atención"
                placeholder="Descripción, profesional, Tratamiento, fecha o nota"
              />
            </div>
            <div class="flex flex-wrap gap-2">
              <AppButton size="sm" data-testid="clinical-attendance-new" @click="openCreate">
                Registrar atención
              </AppButton>
              <AppButton
                size="sm"
                variant="secondary"
                data-testid="clinical-open-programs"
                @click="openPrograms"
              >
                Abrir Programas
              </AppButton>
            </div>
          </div>

          <div class="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-muted">
            <p data-testid="clinical-attendance-count" class="font-medium text-ink">
              Atenciones completadas: {{ sortedAttendances.length }}
            </p>
          </div>

          <AttendanceForm
            v-if="creating"
            mode="create"
            :practice-id="practiceId"
            :patient-id="patientId"
            :session="session"
            :patient="patient"
            :initial-draft="createDraft"
            :completed-appointments="completedAppointments"
            @saved="onAttendanceSaved"
            @cancel="creating = false; createDraft = undefined"
          />

          <p v-if="!filteredAttendances.length" data-testid="clinical-attendance-empty" class="text-xs text-muted">
            {{ sortedAttendances.length
              ? "Sin atenciones para la búsqueda."
              : "Aún no hay atenciones completadas para este paciente." }}
          </p>

          <ul v-if="pagedAttendances.length" data-testid="clinical-attendance-history" class="grid gap-2">
            <li
              v-for="attendance in pagedAttendances"
              :key="attendance.id"
              data-testid="clinical-attendance-row"
              :data-attendance-id="attendance.id"
              class="rounded-lg border border-line bg-canvas p-2"
            >
              <button
                type="button"
                :data-testid="'clinical-attendance-toggle-' + attendance.id"
                class="flex w-full flex-wrap items-center justify-between gap-2 text-left"
                :aria-expanded="expandedId === attendance.id"
                @click="toggleAttendance(attendance.id)"
              >
                <span class="min-w-0">
                  <span class="block font-medium text-ink">
                    {{ attendance.current.date.split("-").reverse().join("/") }}
                    {{ attendance.current.time }} · {{ CLINICAL_LOCATION_LABELS[attendance.current.location] }}
                    · {{ attendance.current.professionalName }}
                  </span>
                  <span class="block text-xs text-muted">
                    {{ attendance.current.treatmentDescription }} ·
                    {{ attendance.current.items.length }}
                    {{ attendance.current.items.length === 1 ? "Tratamiento" : "Tratamientos" }} ·
                    {{ formatClp(attendanceTotal(attendance)) }}
                    <template v-if="attendance.appointmentId">
                      · Cita {{ attendance.appointmentId }}
                    </template>
                  </span>
                </span>
                <StatusBadge
                  :data-testid="'clinical-attendance-status-' + attendance.id"
                  :label="attendance.corrections.length ? 'Corregida' : 'Completada'"
                  :tone="attendance.corrections.length ? 'warning' : 'success'"
                />
              </button>

              <div
                v-if="expandedId === attendance.id"
                :data-testid="'clinical-attendance-detail-' + attendance.id"
                class="mt-3 grid gap-3 border-t border-line pt-3"
              >
                <dl class="grid gap-2 text-xs sm:grid-cols-2">
                  <div class="sm:col-span-2">
                    <dt class="text-muted">Descripción de la atención</dt>
                    <dd class="whitespace-pre-wrap break-words text-ink">{{ attendance.current.treatmentDescription }}</dd>
                  </div>
                  <div>
                    <dt class="text-muted">Notas clínicas internas (no visibles en el portal)</dt>
                    <dd class="whitespace-pre-wrap break-words text-ink">{{ attendance.current.internalNotes || "—" }}</dd>
                  </div>
                  <div>
                    <dt class="text-muted">Observaciones visibles para el paciente</dt>
                    <dd class="whitespace-pre-wrap break-words text-ink">{{ attendance.current.patientVisibleNotes || "—" }}</dd>
                  </div>
                  <div>
                    <dt class="text-muted">Indicaciones o recomendaciones</dt>
                    <dd class="whitespace-pre-wrap break-words text-ink">{{ attendance.current.instructions || "—" }}</dd>
                  </div>
                  <div>
                    <dt class="text-muted">Programa</dt>
                    <dd class="break-words text-ink">{{ attendance.current.programReference || "—" }}</dd>
                  </div>
                </dl>

                <section class="grid gap-1 rounded-lg border border-line bg-surface p-2 text-xs">
                  <p class="font-semibold text-ink">Tratamientos y montos registrados</p>
                  <ul v-if="attendance.current.items.length" class="grid gap-1">
                    <li
                      v-for="item in attendance.current.items"
                      :key="item.id"
                      :data-testid="'clinical-attendance-item-' + item.id"
                      class="flex flex-wrap justify-between gap-2"
                    >
                      <span class="text-ink">{{ item.treatmentName }}</span>
                      <span class="text-muted">
                        Catálogo: {{ formatClp(item.catalogPriceClp) }} · Acordado:
                        <span class="font-medium text-ink">{{ formatClp(item.agreedAmountClp) }}</span>
                      </span>
                    </li>
                  </ul>
                  <p v-else class="text-muted">Sin Tratamientos individuales registrados.</p>
                  <p :data-testid="'clinical-attendance-detail-total-' + attendance.id" class="font-semibold text-ink">
                    Total registrado: {{ formatClp(attendanceTotal(attendance)) }}
                  </p>
                </section>

                <section v-if="attendance.current.media.length" class="grid gap-2 rounded-lg border border-line bg-surface p-2">
                  <p class="text-xs font-semibold text-ink">Fotos y documentos privados</p>
                  <div class="grid gap-2 sm:grid-cols-2">
                    <div
                      v-for="media in attendance.current.media"
                      :key="media.id"
                      :data-testid="'clinical-saved-media-' + media.id"
                      class="grid gap-2 rounded-lg border border-line bg-canvas p-2"
                    >
                      <MediaThumb
                        :name="media.name"
                        :kind="media.kind"
                        :shared="media.visibility === 'shared'"
                      />
                      <p class="text-xs text-muted">
                        Visibilidad explícita:
                        {{ media.visibility === "shared" ? "Compartido con el paciente" : "Privado" }}
                      </p>
                      <div>
                        <AppButton
                          size="sm"
                          variant="secondary"
                          :data-testid="'clinical-saved-media-preview-' + media.id"
                          @click="previewSavedMedia(attendance, media)"
                        >
                          Vista previa autorizada
                        </AppButton>
                      </div>
                    </div>
                  </div>
                  <div
                    v-if="previewBelongs(attendance)"
                    :data-testid="'clinical-saved-media-result-' + (savedPreview?.id ?? 'none')"
                    class="rounded-lg border border-line bg-surface p-2"
                  >
                    <AppAlert v-if="savedPreview?.error" title="Vista previa denegada" tone="danger" role="alert">
                      {{ savedPreview.error }}
                    </AppAlert>
                    <template v-else-if="savedPreview">
                      <p class="text-xs text-primary" role="status">{{ savedPreview.text }}</p>
                      <img
                        v-if="savedPreview.url"
                        :src="savedPreview.url"
                        alt="Vista previa del adjunto clínico"
                        class="mt-2 max-h-32 rounded border border-line"
                      />
                    </template>
                  </div>
                </section>

                <section
                  v-if="attendance.corrections.length"
                  :data-testid="'clinical-attendance-corrections-' + attendance.id"
                  class="grid gap-2 rounded-lg border border-line bg-surface p-2 text-xs"
                >
                  <p class="font-semibold text-ink">Historial de correcciones</p>
                  <article
                    v-for="correction in attendance.corrections"
                    :key="correction.id"
                    :data-testid="'clinical-attendance-correction-' + correction.id"
                    class="grid gap-1 rounded-md border border-line bg-canvas p-2"
                  >
                    <p class="font-medium text-ink">
                      {{ correction.reason }}
                    </p>
                    <p class="text-muted">
                      {{ formatTimestamp(correction.correctedAt) }} · {{ correction.correctedByName }}
                    </p>
                    <p class="text-muted">
                      Versión anterior:
                      {{ correction.previous.date.split("-").reverse().join("/") }}
                      {{ correction.previous.time }} ·
                      {{ CLINICAL_LOCATION_LABELS[correction.previous.location] }} ·
                      {{ correction.previous.professionalName }} ·
                      {{ correction.previous.treatmentDescription }} ·
                      Total {{ formatClp(snapshotTotal(correction.previous)) }}
                    </p>
                    <p class="text-muted">
                      Notas internas anteriores: {{ correction.previous.internalNotes || "—" }} ·
                      Visibles anteriores: {{ correction.previous.patientVisibleNotes || "—" }} ·
                      Indicaciones anteriores: {{ correction.previous.instructions || "—" }}
                    </p>
                    <ul v-if="correction.previous.items.length" class="grid gap-1">
                      <li
                        v-for="item in correction.previous.items"
                        :key="item.id"
                        class="flex flex-wrap justify-between gap-2 text-muted"
                      >
                        <span>{{ item.treatmentName }}</span>
                        <span>
                          Catálogo: {{ formatClp(item.catalogPriceClp) }} · Acordado:
                          {{ formatClp(item.agreedAmountClp) }}
                        </span>
                      </li>
                    </ul>
                  </article>
                </section>

                <div class="flex flex-wrap gap-2">
                  <AppButton
                    size="sm"
                    variant="secondary"
                    :data-testid="'clinical-attendance-correct-' + attendance.id"
                    @click="openCorrection(attendance.id)"
                  >
                    Corregir atención con motivo
                  </AppButton>
                </div>
              </div>
            </li>
          </ul>

          <ListPager
            v-if="filteredAttendances.length > 0"
            prefix="clinical-attendances"
            :page="attendancePage"
            :page-count="attendancePageCount"
            :total="filteredAttendances.length"
            :page-size="PAGE_SIZE"
            label="atenciones"
            @update:page="attendancePage = $event"
          />
        </div>
      </AppCard>
    </template>

    <AppModal
      :open="Boolean(correctingId && correctingAttendance)"
      title="Corregir atención con motivo"
      size="wide"
      bounded
      @close="requestCorrectionClose"
    >
      <AttendanceForm
        v-if="correctingId && correctingAttendance && patient"
        ref="correctionForm"
        :key="correctingId"
        mode="correct"
        :practice-id="practiceId"
        :patient-id="patientId"
        :session="session"
        :patient="patient"
        :attendance-id="correctingId"
        :initial-snapshot="correctingAttendance.current"
        :linked-appointment-id="correctingAttendance.appointmentId"
        :completed-appointments="completedAppointments"
        @dirty="correctionDirty = $event"
        @saved="onCorrectionSaved"
        @cancel="requestCorrectionClose"
      />
      <template #actions>
        <AppButton
          size="sm"
          variant="ghost"
          data-testid="clinical-correction-cancel"
          @click="requestCorrectionClose"
        >
          Cancelar
        </AppButton>
        <AppButton size="sm" data-testid="clinical-correction-save" @click="saveCorrection">
          Guardar corrección
        </AppButton>
      </template>
    </AppModal>

    <AppModal
      :open="correctionDiscardOpen"
      title="Cambios sin guardar"
      @close="keepCorrectionEditing"
    >
      <div data-testid="clinical-unsaved-confirm" role="alert" class="text-sm text-ink">
        Hay cambios sin guardar. Si continúas, se descartan.
      </div>
      <template #actions>
        <AppButton
          size="sm"
          variant="ghost"
          data-testid="clinical-unsaved-keep"
          @click="keepCorrectionEditing"
        >
          Seguir editando
        </AppButton>
        <AppButton
          size="sm"
          data-testid="clinical-unsaved-discard"
          @click="discardCorrectionDraft"
        >
          Descartar y continuar
        </AppButton>
      </template>
    </AppModal>

    <AppOperationFeedback
      :ack="ack"
      @dismiss-toast="dismissToast"
      @acknowledge="acknowledgeClinicalFeedback"
    />
  </div>
</template>
