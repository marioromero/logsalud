<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppField from "../../Components/AppField.vue";
import ListPager from "../Agenda/ListPager.vue";
import type { ForcedState } from "../Shared/identity";
import type { Patient } from "../Shared/patients";
import { PATIENT_SCOPE_FIXTURES } from "../Patients/fixtures";
import { isQaMode } from "../Identity/qa";
import { useIdentityPreview } from "../Identity/useIdentityPreview";
import { createMockClinicalAdapter } from "./adapters";
import { SYNTHETIC_PNG_MEDIA } from "./fixtures";
import ClinicalRecord from "./ClinicalRecord.vue";
import type { ClinicalOpenRequest } from "./navigation";

const props = withDefaults(
  defineProps<{
    practiceId: string;
    forcedState?: ForcedState;
    initialContext?: ClinicalOpenRequest | null;
  }>(),
  { forcedState: "normal", initialContext: null },
);
const emit = defineEmits<{ (event: "retry"): void }>();

const preview = useIdentityPreview();
const { session } = preview;
const adapter = createMockClinicalAdapter();
const qaMode = isQaMode();
const PAGE_SIZE = 5;

const patients = ref<Patient[]>([]);
const loadError = ref("");
const query = ref("");
const page = ref(1);
const selectedPatientId = ref<string | null>(null);
const contextNonce = ref(0);
const contextAppointmentId = ref<string | null>(null);
const contextError = ref("");

const accessProbeResult = ref("");
const mediaProbeResult = ref("");

function loadPatients(): void {
  loadError.value = "";
  if (!session.value) {
    loadError.value = "Inicie sesión para gestionar atenciones clínicas.";
    patients.value = [];
    return;
  }
  const result = adapter.listPatients(session.value, props.practiceId);
  if (result.status !== "valid") {
    loadError.value = result.message;
    patients.value = [];
    return;
  }
  patients.value = result.data;
}

onMounted(() => {
  loadPatients();
  if (props.initialContext) {
    openFromContext(props.initialContext);
  }
});

watch(
  () => props.practiceId,
  () => {
    selectedPatientId.value = null;
    contextAppointmentId.value = null;
    contextError.value = "";
    query.value = "";
    page.value = 1;
    accessProbeResult.value = "";
    mediaProbeResult.value = "";
    loadPatients();
  },
);

watch(
  () => props.initialContext,
  (context) => {
    if (context) {
      openFromContext(context);
    }
  },
);

function openFromContext(context: ClinicalOpenRequest): void {
  contextError.value = "";
  contextAppointmentId.value = context.appointmentId ?? null;
  if (context.patientId) {
    selectedPatientId.value = context.patientId;
    contextNonce.value += 1;
    return;
  }
  if (context.patientRut) {
    const key = context.patientRut.replace(/[^0-9k]/gi, "").toLowerCase();
    const match = patients.value.find(
      (patient) => patient.rut.replace(/[^0-9k]/gi, "").toLowerCase() === key,
    );
    if (match) {
      selectedPatientId.value = match.id;
      contextNonce.value += 1;
      return;
    }
    selectedPatientId.value = null;
    contextError.value =
      "No tiene acceso a la ficha clínica solicitada desde esa cita o no está disponible para su rol.";
  }
}

const filtered = computed(() => {
  const term = query.value.trim().toLowerCase();
  if (!term) {
    return patients.value;
  }
  const digits = term.replace(/[^0-9k]/g, "");
  return patients.value.filter((patient) => {
    const rutDigits = patient.rut.replace(/[^0-9k]/gi, "").toLowerCase();
    return (
      patient.fullName.toLowerCase().includes(term) ||
      patient.rut.toLowerCase().includes(term) ||
      patient.email.toLowerCase().includes(term) ||
      patient.phone.toLowerCase().includes(term) ||
      (digits.length > 0 && rutDigits.includes(digits))
    );
  });
});

const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)));
const pagedPatients = computed(() =>
  filtered.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE),
);

watch(query, () => {
  page.value = 1;
});
watch(pageCount, (count) => {
  if (page.value > count) {
    page.value = count;
  }
});

function openPatient(patient: Patient): void {
  contextError.value = "";
  contextAppointmentId.value = null;
  selectedPatientId.value = patient.id;
  contextNonce.value += 1;
}

function backToList(): void {
  selectedPatientId.value = null;
  contextAppointmentId.value = null;
  contextError.value = "";
}

const accessProbeTargetId = computed(() => {
  if (!session.value) {
    return "";
  }
  for (const [patientId, scope] of Object.entries(PATIENT_SCOPE_FIXTURES)) {
    if (
      scope.practiceId === props.practiceId &&
      !scope.professionalIds.includes(session.value.userId)
    ) {
      return patientId;
    }
  }
  return "";
});

function runAccessProbe(): void {
  accessProbeResult.value = "";
  if (!session.value || !accessProbeTargetId.value) {
    return;
  }
  const result = adapter.loadRecord(session.value, props.practiceId, accessProbeTargetId.value);
  accessProbeResult.value =
    result.status === "valid"
      ? `allowed:${result.data.patient.id}`
      : `denied:${result.status}:${result.message}`;
}

function runMediaProbe(): void {
  mediaProbeResult.value = "";
  if (!session.value || !accessProbeTargetId.value) {
    return;
  }
  const result = adapter.previewMedia(
    session.value,
    props.practiceId,
    accessProbeTargetId.value,
    SYNTHETIC_PNG_MEDIA,
  );
  mediaProbeResult.value =
    result.status === "valid"
      ? `allowed:${result.data.name}`
      : `denied:${result.status}:${result.message}`;
}
</script>

<template>
  <div class="space-y-4" data-testid="clinical-content">
    <div
      v-if="forcedState === 'loading'"
      data-testid="clinical-loading"
      class="rounded-xl border border-line bg-surface p-4"
      role="status"
    >
      <p class="text-sm text-muted">Cargando atenciones clínicas…</p>
    </div>
    <AppAlert
      v-else-if="forcedState === 'error'"
      data-testid="clinical-error"
      title="No fue posible cargar las atenciones clínicas"
      tone="danger"
      role="alert"
    >
      <p>Ocurrió un error al cargar las fichas autorizadas. Intente nuevamente.</p>
      <AppButton data-testid="clinical-retry" variant="secondary" size="sm" class="mt-2" @click="emit('retry')">
        Reintentar
      </AppButton>
    </AppAlert>
    <AppAlert
      v-else-if="forcedState === 'forbidden'"
      data-testid="clinical-forbidden"
      title="Permiso denegado"
      tone="warning"
      role="alert"
    >
      <p>No tiene permisos clínicos para esta consulta.</p>
      <AppButton data-testid="clinical-retry" variant="secondary" size="sm" class="mt-2" @click="emit('retry')">
        Reintentar
      </AppButton>
    </AppAlert>
    <AppAlert
      v-else-if="loadError"
      data-testid="clinical-load-error"
      title="No fue posible cargar las atenciones clínicas"
      tone="danger"
      role="alert"
    >
      <p>{{ loadError }}</p>
      <AppButton data-testid="clinical-retry" variant="secondary" size="sm" class="mt-2" @click="loadPatients">
        Reintentar
      </AppButton>
    </AppAlert>

    <template v-else>
      <p data-testid="clinical-synthetic-note" class="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-muted">
        Atenciones clínicas de evaluación local en memoria: fichas, atenciones, adjuntos y acuerdos
        de monto se reinician al recargar y no se guardan en el navegador. Datos sintéticos sin
        datos reales; sin backend, portal del paciente ni URLs privadas reales.
      </p>

      <div
        v-if="qaMode && accessProbeTargetId"
        data-testid="clinical-qa-probe"
        class="grid gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs"
      >
        <p class="font-medium text-ink">Sondeos de acceso sintético (QA)</p>
        <div class="flex flex-wrap gap-2">
          <AppButton
            data-testid="clinical-access-probe"
            variant="secondary"
            size="sm"
            @click="runAccessProbe"
          >
            Probar ficha no autorizada (QA)
          </AppButton>
          <AppButton
            data-testid="clinical-media-probe"
            variant="secondary"
            size="sm"
            @click="runMediaProbe"
          >
            Probar adjunto no autorizado (QA)
          </AppButton>
        </div>
        <p v-if="accessProbeResult" data-testid="clinical-access-probe-result" class="break-words text-muted">
          {{ accessProbeResult }}
        </p>
        <p v-if="mediaProbeResult" data-testid="clinical-media-probe-result" class="break-words text-muted">
          {{ mediaProbeResult }}
        </p>
      </div>

      <AppAlert
        v-if="contextError"
        data-testid="clinical-context-denied"
        title="Acceso clínico no disponible"
        tone="warning"
        role="alert"
      >
        {{ contextError }}
      </AppAlert>

      <template v-if="selectedPatientId && session">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <AppButton data-testid="clinical-back-to-list" variant="ghost" size="sm" @click="backToList">
            ← Volver a pacientes autorizados
          </AppButton>
          <p class="text-xs text-muted">
            Solo se muestran pacientes verificados dentro de la participación autorizada en esta consulta.
          </p>
        </div>
        <ClinicalRecord
          :key="selectedPatientId + '/' + contextNonce"
          :practice-id="practiceId"
          :patient-id="selectedPatientId"
          :session="session"
          :initial-appointment-id="contextAppointmentId"
        />
      </template>

      <template v-else>
        <AppCard title="Pacientes autorizados" caption="Listado acotado a cinco registros por página (D-054).">
          <div class="grid gap-3">
            <div class="flex flex-wrap items-end justify-between gap-2">
              <div class="min-w-48 flex-1">
                <AppField
                  id="clinical-patient-search"
                  v-model="query"
                  label="Buscar paciente"
                  placeholder="Nombre, RUT, correo o teléfono"
                />
              </div>
            </div>

            <ul v-if="pagedPatients.length" data-testid="clinical-patient-list" class="divide-y divide-line">
              <li
                v-for="patient in pagedPatients"
                :key="patient.id"
                data-testid="clinical-patient-row"
                :data-patient-id="patient.id"
                class="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium text-ink">{{ patient.fullName }}</p>
                  <p class="truncate text-xs text-muted">
                    {{ patient.rut }} · {{ patient.email }} · Verificado
                  </p>
                </div>
                <AppButton data-testid="clinical-patient-open" size="sm" variant="secondary" @click="openPatient(patient)">
                  Abrir ficha clínica
                </AppButton>
              </li>
            </ul>
            <p v-else data-testid="clinical-patient-empty" class="text-sm text-muted">
              {{
                patients.length
                  ? "Sin resultados para la búsqueda."
                  : "No hay pacientes verificados con participación autorizada en esta consulta."
              }}
            </p>
            <ListPager
              v-if="filtered.length > 0"
              prefix="clinical-patients"
              :page="page"
              :page-count="pageCount"
              :total="filtered.length"
              :page-size="PAGE_SIZE"
              label="pacientes"
              @update:page="page = $event"
            />
            <p class="text-xs text-muted">
              Los pacientes provisionales permanecen bloqueados para el historial clínico hasta
              completar la verificación de identidad/contacto.
            </p>
          </div>
        </AppCard>
      </template>
    </template>
  </div>
</template>
