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
import { createMockProgramsAdapter } from "./adapters";
import type { ProgramOpenRequest } from "./navigation";
import PatientDetail from "../Patients/PatientDetail.vue";

const props = withDefaults(
  defineProps<{
    practiceId: string;
    forcedState?: ForcedState;
    initialContext?: ProgramOpenRequest | null;
  }>(),
  { forcedState: "normal", initialContext: null },
);
const emit = defineEmits<{ (event: "retry"): void }>();

const preview = useIdentityPreview();
const { session } = preview;
const adapter = createMockProgramsAdapter();
const qaMode = isQaMode();
const PAGE_SIZE = 5;

const patients = ref<Patient[]>([]);
const loadError = ref("");
const query = ref("");
const page = ref(1);
const selectedPatientId = ref<string | null>(null);
const contextNonce = ref(0);
const contextAttendanceId = ref<string | null>(null);
const contextError = ref("");
const accessProbeResult = ref("");

function loadPatients(): void {
  loadError.value = "";
  if (!session.value) {
    loadError.value = "Inicie sesión para gestionar programas.";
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
    contextAttendanceId.value = null;
    contextError.value = "";
    query.value = "";
    page.value = 1;
    accessProbeResult.value = "";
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

function openFromContext(context: ProgramOpenRequest): void {
  contextError.value = "";
  contextAttendanceId.value = context.attendanceId ?? null;
  const match = context.patientId
    ? patients.value.find((patient) => patient.id === context.patientId)
    : undefined;
  if (match) {
    selectedPatientId.value = match.id;
    contextNonce.value += 1;
    return;
  }
  selectedPatientId.value = null;
  contextError.value =
    context.patientId
      ? "No tiene acceso a los Programas solicitados o el paciente no está disponible para su rol."
      : "No se indicó un paciente autorizado para abrir Programas.";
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
  contextAttendanceId.value = null;
  selectedPatientId.value = patient.id;
  contextNonce.value += 1;
}

const selectedPatient = computed<Patient | null>(
  () => patients.value.find((patient) => patient.id === selectedPatientId.value) ?? null,
);

function applyPatient(patient: Patient): void {
  patients.value = patients.value.map((item) =>
    item.id === patient.id ? patient : item,
  );
}

function backToList(): void {
  selectedPatientId.value = null;
  contextAttendanceId.value = null;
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
  const result = adapter.loadPatientPrograms(
    session.value,
    props.practiceId,
    accessProbeTargetId.value,
  );
  accessProbeResult.value = result.status === "valid" ? "Permitido" : result.message;
}
</script>

<template>
  <div class="space-y-4" data-testid="programs-content">
    <div
      v-if="forcedState === 'loading'"
      data-testid="programs-loading"
      class="rounded-xl border border-line bg-surface p-4"
      role="status"
    >
      <p class="text-sm text-muted">Cargando programas clínicos…</p>
    </div>
    <AppAlert
      v-else-if="forcedState === 'error'"
      data-testid="programs-error"
      title="No fue posible cargar los programas clínicos"
      tone="danger"
      role="alert"
    >
      <p>Ocurrió un error al cargar los programas autorizados. Intente nuevamente.</p>
      <AppButton data-testid="programs-retry" variant="secondary" size="sm" class="mt-2" @click="emit('retry')">
        Reintentar
      </AppButton>
    </AppAlert>
    <AppAlert
      v-else-if="forcedState === 'forbidden'"
      data-testid="programs-forbidden"
      title="Permiso denegado"
      tone="warning"
      role="alert"
    >
      <p>No tiene permisos clínicos para consultar programas.</p>
      <AppButton data-testid="programs-retry" variant="secondary" size="sm" class="mt-2" @click="emit('retry')">
        Reintentar
      </AppButton>
    </AppAlert>
    <AppAlert
      v-else-if="loadError"
      data-testid="programs-load-error"
      title="No fue posible cargar los programas clínicos"
      tone="danger"
      role="alert"
    >
      <p>{{ loadError }}</p>
      <AppButton data-testid="programs-retry" variant="secondary" size="sm" class="mt-2" @click="loadPatients">
        Reintentar
      </AppButton>
    </AppAlert>

    <template v-else>
      <div
        v-if="qaMode && accessProbeTargetId"
        data-testid="programs-qa-probe"
        class="grid gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs"
      >
        <p class="font-medium text-ink">Acceso (QA)</p>
        <div class="flex flex-wrap gap-2">
          <AppButton
            data-testid="programs-access-probe"
            variant="secondary"
            size="sm"
            @click="runAccessProbe"
          >
            Probar programa de paciente no autorizado (QA)
          </AppButton>
        </div>
        <p v-if="accessProbeResult" data-testid="programs-access-probe-result" class="break-words text-muted">
          {{ accessProbeResult }}
        </p>
      </div>

      <AppAlert
        v-if="contextError"
        data-testid="programs-context-denied"
        title="Acceso a Programas no disponible"
        tone="warning"
        role="alert"
      >
        {{ contextError }}
      </AppAlert>

      <template v-if="selectedPatient && session">
        <PatientDetail
          :key="selectedPatient.id + '/' + contextNonce"
          :practice-id="practiceId"
          :session="session"
          :patient="selectedPatient"
          initial-tab="programas"
          :initial-attendance-id="contextAttendanceId"
          source="programs"
          back-test-id="programs-back-to-list"
          @changed="applyPatient"
          @close="backToList"
        />
      </template>

      <template v-else>
        <AppCard title="Pacientes autorizados">
          <div class="grid gap-3">
            <div class="flex flex-wrap items-end justify-between gap-2">
              <div class="min-w-48 flex-1">
                <AppField
                  id="programs-patient-search"
                  v-model="query"
                  label="Buscar paciente"
                  placeholder="Nombre, RUT, correo o teléfono"
                />
              </div>
            </div>

            <ul v-if="pagedPatients.length" data-testid="programs-patient-list" class="divide-y divide-line">
              <li
                v-for="patient in pagedPatients"
                :key="patient.id"
                data-testid="programs-patient-row"
                :data-patient-id="patient.id"
                class="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium text-ink">{{ patient.fullName }}</p>
                  <p class="truncate text-xs text-muted">
                    {{ patient.rut }} · {{ patient.email }} · Verificado
                  </p>
                </div>
                <AppButton data-testid="programs-patient-open" size="sm" variant="secondary" @click="openPatient(patient)">
                  Abrir Programas
                </AppButton>
              </li>
            </ul>
            <p v-else data-testid="programs-patient-empty" class="text-sm text-muted">
              {{
                patients.length
                  ? "Sin resultados para la búsqueda."
                  : "No hay pacientes verificados con participación autorizada en esta consulta."
              }}
            </p>
            <ListPager
              v-if="filtered.length > 0"
              prefix="programs-patients"
              :page="page"
              :page-count="pageCount"
              :total="filtered.length"
              :page-size="PAGE_SIZE"
              label="pacientes"
              @update:page="page = $event"
            />
            <p class="text-xs text-muted">Los pacientes provisionales no tienen Programas.</p>
          </div>
        </AppCard>
      </template>
    </template>
  </div>
</template>
