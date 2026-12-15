<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppField from "../../Components/AppField.vue";
import FormSection from "../../Components/FormSection.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import ListPager from "../Agenda/ListPager.vue";
import type { ForcedState } from "../Shared/identity";
import {
  INVITATION_STATUS_LABELS,
  INVITATION_STATUS_TONES,
  PATIENT_STATUS_LABELS,
  PATIENT_STATUS_TONES,
  type Patient,
  type PatientsState,
} from "../Shared/patients";
import { isQaMode } from "../Identity/qa";
import { useIdentityPreview } from "../Identity/useIdentityPreview";
import { createMockPatientsAdapter } from "./adapters";
import { PATIENT_SCOPE_FIXTURES } from "./fixtures";
import PatientDetail from "./PatientDetail.vue";

const props = withDefaults(
  defineProps<{ practiceId: string; forcedState?: ForcedState }>(),
  { forcedState: "normal" },
);
const emit = defineEmits<{ (event: "retry"): void }>();

const preview = useIdentityPreview();
const { session } = preview;
const adapter = createMockPatientsAdapter();
const qaMode = isQaMode();

const state = ref<PatientsState | null>(null);
const loadError = ref("");
const query = ref("");
const page = ref(1);
const PAGE_SIZE = 5;
const notice = ref("");

const formOpen = ref(false);
const form = reactive({ fullName: "", rut: "", email: "", phone: "" });
const formError = ref("");
const conflictPatientId = ref<string | null>(null);

const selectedId = ref<string | null>(null);

function load(): void {
  loadError.value = "";
  if (!session.value) {
    loadError.value = "Inicie sesión para gestionar pacientes.";
    return;
  }
  const result = adapter.load(session.value, props.practiceId);
  if (result.status === "valid") {
    state.value = result.data;
    return;
  }
  loadError.value = result.message;
}

onMounted(load);

watch(
  () => props.practiceId,
  () => {
    selectedId.value = null;
    formOpen.value = false;
    query.value = "";
    page.value = 1;
    notice.value = "";
    load();
  },
);

const patients = computed(() => state.value?.patients ?? []);

const filtered = computed(() => {
  const term = query.value.trim().toLowerCase();
  if (!term) {
    return patients.value;
  }
  const termDigits = term.replace(/[^0-9k]/g, "");
  return patients.value.filter((patient) => {
    const rutCompact = patient.rut.replace(/[^0-9k]/g, "");
    return (
      patient.fullName.toLowerCase().includes(term) ||
      patient.email.toLowerCase().includes(term) ||
      patient.phone.toLowerCase().includes(term) ||
      patient.rut.toLowerCase().includes(term) ||
      (termDigits.length > 0 && rutCompact.includes(termDigits))
    );
  });
});

const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)));
const pagedPatients = computed(() => {
  const start = (page.value - 1) * PAGE_SIZE;
  return filtered.value.slice(start, start + PAGE_SIZE);
});

watch(query, () => {
  page.value = 1;
});
watch(pageCount, (count) => {
  if (page.value > count) {
    page.value = count;
  }
});

const selectedPatient = computed<Patient | null>(
  () => patients.value.find((patient) => patient.id === selectedId.value) ?? null,
);

function startCreate(): void {
  form.fullName = "";
  form.rut = "";
  form.email = "";
  form.phone = "";
  formError.value = "";
  conflictPatientId.value = null;
  notice.value = "";
  formOpen.value = true;
}

function cancelForm(): void {
  formOpen.value = false;
  formError.value = "";
  conflictPatientId.value = null;
}

function save(): void {
  formError.value = "";
  conflictPatientId.value = null;
  notice.value = "";
  if (!session.value) {
    formError.value = "Inicie sesión para inscribir pacientes.";
    return;
  }
  const result = adapter.createPatient(session.value, props.practiceId, {
    fullName: form.fullName,
    rut: form.rut,
    email: form.email,
    phone: form.phone,
  });
  if (result.status === "conflict") {
    formError.value = result.message;
    conflictPatientId.value = result.existingPatientId;
    return;
  }
  if (result.status !== "valid") {
    formError.value = result.message;
    return;
  }
  formOpen.value = false;
  load();
  selectedId.value = result.data.id;
  notice.value =
    "Paciente inscrito en estado provisional. No se registra consentimiento automático ni se solicitan datos clínicos.";
}

function openConflict(): void {
  if (!conflictPatientId.value) {
    return;
  }
  const target = conflictPatientId.value;
  formOpen.value = false;
  formError.value = "";
  conflictPatientId.value = null;
  selectedId.value = target;
}

function applyPatient(patient: Patient): void {
  if (!state.value) {
    return;
  }
  state.value = {
    ...state.value,
    patients: state.value.patients.map((item) =>
      item.id === patient.id ? patient : item,
    ),
  };
}

function openPatient(patient: Patient): void {
  notice.value = "";
  selectedId.value = patient.id;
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

const accessProbeResult = ref("");

function runAccessProbe(): void {
  accessProbeResult.value = "";
  if (!session.value || !accessProbeTargetId.value) {
    return;
  }
  const result = adapter.loadPatient(
    session.value,
    props.practiceId,
    accessProbeTargetId.value,
  );
  accessProbeResult.value =
    result.status === "valid"
      ? `allowed:${result.data.id}`
      : `denied:${result.status}:${result.message}`;
}
</script>

<template>
  <div class="space-y-4" data-testid="patients-content">
    <div
      v-if="forcedState === 'loading'"
      data-testid="patients-loading"
      class="rounded-xl border border-line bg-surface p-4"
      role="status"
    >
      <p class="text-sm text-muted">Cargando pacientes…</p>
    </div>
    <AppAlert
      v-else-if="forcedState === 'error'"
      data-testid="patients-error"
      title="No fue posible cargar los pacientes"
      tone="danger"
      role="alert"
    >
      <p>Ocurrió un error al cargar el directorio. Intente nuevamente.</p>
      <AppButton data-testid="patients-retry" variant="secondary" size="sm" class="mt-2" @click="emit('retry')">
        Reintentar
      </AppButton>
    </AppAlert>
    <AppAlert
      v-else-if="forcedState === 'forbidden'"
      data-testid="patients-forbidden"
      title="Permiso denegado"
      tone="warning"
      role="alert"
    >
      <p>No tiene permisos para gestionar pacientes de esta consulta.</p>
      <AppButton data-testid="patients-retry" variant="secondary" size="sm" class="mt-2" @click="emit('retry')">
        Reintentar
      </AppButton>
    </AppAlert>
    <AppAlert v-else-if="loadError" data-testid="patients-error" title="No fue posible cargar los pacientes" tone="danger" role="alert">
      <p>{{ loadError }}</p>
      <AppButton data-testid="patients-retry" variant="secondary" size="sm" class="mt-2" @click="load">
        Reintentar
      </AppButton>
    </AppAlert>

    <template v-else>
      <p data-testid="patients-synthetic-note" class="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-muted">
        Directorio de evaluación local en memoria: los registros y consentimientos se reinician al
        recargar y no se guardan en el navegador. Registros de prueba con contactos .test, sin datos
        reales, sin antecedentes clínicos y sin envío de correos.
      </p>

      <div
        v-if="qaMode && accessProbeTargetId"
        data-testid="patients-qa-probe"
        class="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2"
      >
        <AppButton
          data-testid="patients-access-probe"
          variant="secondary"
          size="sm"
          @click="runAccessProbe"
        >
          Probar acceso a ficha no autorizada (QA)
        </AppButton>
        <span
          v-if="accessProbeResult"
          data-testid="patients-access-probe-result"
          class="break-words text-xs text-muted"
        >
          {{ accessProbeResult }}
        </span>
      </div>

      <PatientDetail
        v-if="selectedPatient && session"
        :key="selectedPatient.id"
        :practice-id="practiceId"
        :session="session"
        :patient="selectedPatient"
        @changed="applyPatient"
        @close="selectedId = null"
      />

      <template v-else>
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div class="min-w-0 flex-1">
            <AppField
              id="patients-search"
              v-model="query"
              label="Buscar paciente"
              placeholder="Nombre, RUT, correo o teléfono"
            />
          </div>
          <AppButton data-testid="patients-create" size="sm" @click="startCreate">
            Inscribir paciente
          </AppButton>
        </div>

        <FormSection
          v-if="formOpen"
          legend="Inscribir paciente"
          description="Datos mínimos de identificación y contacto. No se asume consentimiento ni se solicitan datos clínicos."
        >
          <div class="grid gap-3 sm:grid-cols-2">
            <AppField id="patient-full-name" v-model="form.fullName" label="Nombre completo" required />
            <AppField
              id="patient-rut"
              v-model="form.rut"
              label="RUT"
              help="Formato chileno con dígito verificador, por ejemplo 12.345.678-5."
              required
            />
            <AppField id="patient-email" v-model="form.email" label="Correo electrónico" type="email" required />
            <AppField id="patient-phone" v-model="form.phone" label="Teléfono" type="tel" required />
          </div>
          <p v-if="formError" data-testid="patients-form-error" class="text-xs text-[var(--color-danger)]" role="alert">
            {{ formError }}
          </p>
          <div v-if="conflictPatientId" class="grid gap-2">
            <AppButton data-testid="patients-open-conflict" size="sm" variant="secondary" @click="openConflict">
              Abrir ficha existente sin sobrescribir
            </AppButton>
          </div>
          <div class="flex flex-wrap gap-2">
            <AppButton data-testid="patients-save" size="sm" @click="save">
              Guardar paciente
            </AppButton>
            <AppButton data-testid="patients-cancel" variant="ghost" size="sm" @click="cancelForm">
              Cancelar
            </AppButton>
          </div>
        </FormSection>

        <p v-if="notice" data-testid="patients-notice" class="text-xs text-primary" role="status">
          {{ notice }}
        </p>

        <AppCard title="Directorio de pacientes" caption="Listado acotado a cinco registros por página (D-054).">
          <ul v-if="pagedPatients.length" class="divide-y divide-line" data-testid="patients-list">
            <li
              v-for="patient in pagedPatients"
              :key="patient.id"
              data-testid="patients-row"
              :data-patient-id="patient.id"
              class="flex flex-wrap items-center justify-between gap-2 py-2"
            >
              <div class="min-w-0">
                <p data-testid="patients-row-name" class="truncate text-sm font-medium text-ink">
                  {{ patient.fullName }}
                </p>
                <p data-testid="patients-row-meta" class="truncate text-xs text-muted">
                  {{ patient.rut }} · {{ patient.email }} · {{ patient.phone }}
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <StatusBadge
                  data-testid="patients-row-patient-status"
                  :label="PATIENT_STATUS_LABELS[patient.status]"
                  :tone="PATIENT_STATUS_TONES[patient.status]"
                />
                <StatusBadge
                  v-if="patient.invitation"
                  data-testid="patients-row-invitation-status"
                  :label="INVITATION_STATUS_LABELS[patient.invitation.status]"
                  :tone="INVITATION_STATUS_TONES[patient.invitation.status]"
                />
                <StatusBadge
                  v-else
                  data-testid="patients-row-invitation-status"
                  label="Sin invitación"
                  tone="neutral"
                />
                <AppButton data-testid="patients-open" variant="secondary" size="sm" @click="openPatient(patient)">
                  Abrir ficha
                </AppButton>
              </div>
            </li>
          </ul>
          <p v-else data-testid="patients-empty" class="text-sm text-muted">
            {{
              patients.length
                ? "Sin resultados para la búsqueda."
                : "Aún no hay pacientes inscritos en esta consulta."
            }}
          </p>
          <div class="mt-3">
            <ListPager
              :page="page"
              :page-count="pageCount"
              :total="filtered.length"
              :page-size="PAGE_SIZE"
              prefix="patients"
              label="pacientes"
              @update:page="page = $event"
            />
          </div>
          <p class="mt-3 text-xs text-muted" data-testid="patients-no-clinical">
            Esta sección no muestra ni registra antecedentes clínicos; la ficha clínica y el portal
            del paciente pertenecen a fases posteriores.
          </p>
        </AppCard>
      </template>
    </template>
  </div>
</template>
