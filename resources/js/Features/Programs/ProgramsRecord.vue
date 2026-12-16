<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppChoice from "../../Components/AppChoice.vue";
import AppField from "../../Components/AppField.vue";
import AppSelect from "../../Components/AppSelect.vue";
import FormSection from "../../Components/FormSection.vue";
import PlanCard from "../../Components/PlanCard.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import ListPager from "../Agenda/ListPager.vue";
import { formatClp } from "../../Composables/formatClp";
import {
  CLINICAL_LOCATIONS,
  CLINICAL_LOCATION_LABELS,
  type ClinicalLocation,
} from "../Shared/clinical";
import type { MockSession } from "../Shared/identity";
import {
  PROGRAM_STATUS_LABELS,
  PROGRAM_STATUS_TONES,
  programProgress,
  programTotalClp,
  type Program,
  type ProgramsPatientRecord,
} from "../Shared/programs";
import { isQaMode } from "../Identity/qa";
import { createMockProgramsAdapter } from "./adapters";
import ProgramBoard from "./ProgramBoard.vue";
import ProgramComposer from "./ProgramComposer.vue";

const props = defineProps<{
  practiceId: string;
  patientId: string;
  authSession: MockSession;
  initialAttendanceId?: string | null;
}>();

const adapter = createMockProgramsAdapter();
const qaMode = isQaMode();
const PAGE_SIZE = 5;

const data = ref<ProgramsPatientRecord | null>(null);
const loadError = ref("");
const programSearch = ref("");
const programPage = ref(1);
const selectedProgramId = ref<string | null>(null);
const creating = ref(false);
const createError = ref("");
const createForm = reactive<{
  name: string;
  objective: string;
  plannedSessions: string;
  location: ClinicalLocation;
}>({
  name: "",
  objective: "",
  plannedSessions: "4",
  location: "clinic",
});

const notice = ref("");
const boardNotice = ref("");
const boardError = ref("");
const simulateMoveFailure = ref(false);

const locationOptions = CLINICAL_LOCATIONS.map((value) => ({
  value,
  label: CLINICAL_LOCATION_LABELS[value],
}));

function resetCreateForm(): void {
  createForm.name = "";
  createForm.objective = "";
  createForm.plannedSessions = "4";
  createForm.location = "clinic";
}

function load(resetSelection: boolean): void {
  loadError.value = "";
  const result = adapter.loadPatientPrograms(
    props.authSession,
    props.practiceId,
    props.patientId,
  );
  if (result.status !== "valid") {
    loadError.value = result.message;
    data.value = null;
    return;
  }
  data.value = result.data;
  if (resetSelection) {
    programSearch.value = "";
    programPage.value = 1;
    creating.value = false;
    createError.value = "";
    resetCreateForm();
    notice.value = "";
    boardNotice.value = "";
    boardError.value = "";
    selectedProgramId.value = result.data.programs[0]?.id ?? null;
    return;
  }
  if (
    !selectedProgramId.value ||
    !result.data.programs.some((program) => program.id === selectedProgramId.value)
  ) {
    selectedProgramId.value = result.data.programs[0]?.id ?? null;
  }
}

onMounted(() => load(true));
watch(
  () => [props.practiceId, props.patientId] as const,
  () => load(true),
);

const patient = computed(() => data.value?.patient ?? null);
const programs = computed(() => data.value?.programs ?? []);

const filteredPrograms = computed<Program[]>(() => {
  const list = [...programs.value].sort(
    (a, b) =>
      b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
  );
  const term = programSearch.value.trim().toLowerCase();
  if (!term) {
    return list;
  }
  return list.filter((program) => {
    const text = [
      program.name,
      program.objective,
      PROGRAM_STATUS_LABELS[program.status],
      program.professionalName,
      CLINICAL_LOCATION_LABELS[program.location],
      ...program.sessions.flatMap((session) =>
        session.items.map((item) => item.treatmentName),
      ),
    ]
      .join(" ")
      .toLowerCase();
    return text.includes(term);
  });
});

const programPageCount = computed(() =>
  Math.max(1, Math.ceil(filteredPrograms.value.length / PAGE_SIZE)),
);
const pagedPrograms = computed(() =>
  filteredPrograms.value.slice(
    (programPage.value - 1) * PAGE_SIZE,
    programPage.value * PAGE_SIZE,
  ),
);

watch(programSearch, () => {
  programPage.value = 1;
});
watch(programPageCount, (count) => {
  if (programPage.value > count) {
    programPage.value = count;
  }
});

const selectedProgram = computed<Program | null>(
  () =>
    programs.value.find((program) => program.id === selectedProgramId.value) ?? null,
);

function selectProgram(id: string): void {
  selectedProgramId.value = id;
}

function openCreate(): void {
  resetCreateForm();
  createError.value = "";
  notice.value = "";
  creating.value = true;
}

function cancelCreate(): void {
  creating.value = false;
  createError.value = "";
  resetCreateForm();
}

function createProgram(): void {
  createError.value = "";
  notice.value = "";
  const result = adapter.createProgram(
    props.authSession,
    props.practiceId,
    props.patientId,
    {
      name: createForm.name,
      objective: createForm.objective,
      plannedSessions: Number(createForm.plannedSessions),
      location: createForm.location,
    },
  );
  if (result.status !== "valid") {
    createError.value = result.message;
    return;
  }
  creating.value = false;
  resetCreateForm();
  selectedProgramId.value = result.data.id;
  programSearch.value = "";
  programPage.value = 1;
  notice.value = `Programa "${result.data.name}" creado con ${result.data.plannedSessions} sesiones planificadas.`;
  load(false);
}

function applyProgramUpdate(program: Program, noticeText: string): void {
  if (data.value) {
    data.value = {
      ...data.value,
      programs: data.value.programs.map((item) =>
        item.id === program.id ? program : item,
      ),
    };
  }
  notice.value = noticeText;
}

function moveAttendance(attendanceId: string, targetProgramId: string | null): void {
  boardNotice.value = "";
  boardError.value = "";
  if (!data.value) {
    return;
  }
  const result = adapter.moveAttendance(
    props.authSession,
    props.practiceId,
    props.patientId,
    attendanceId,
    targetProgramId,
    { simulateFailure: qaMode && simulateMoveFailure.value },
  );
  if (result.status !== "valid") {
    boardError.value = result.message;
    return;
  }
  data.value = { ...data.value, programs: result.data.programs };
  boardNotice.value = result.data.message;
}
</script>

<template>
  <div
    data-testid="programs-record"
    :data-initial-attendance-id="initialAttendanceId ?? undefined"
    class="grid gap-4 text-sm"
  >
    <AppAlert
      v-if="loadError"
      data-testid="programs-record-error"
      title="Programas no disponibles"
      tone="danger"
      role="alert"
    >
      {{ loadError }}
    </AppAlert>

    <template v-else-if="data && patient">
      <AppCard
        data-testid="programs-patient-card"
        :title="patient.fullName"
        caption="Programas clínicos del paciente · cada atención completada se agrupa una sola vez."
      >
        <div class="grid gap-3">
          <div class="grid gap-1 text-xs text-muted sm:grid-cols-2">
            <p data-testid="programs-patient-name" class="text-base font-semibold text-ink">
              {{ patient.fullName }}
            </p>
            <p class="sm:text-right">RUT {{ patient.rut }} · {{ patient.email }}</p>
            <p class="sm:col-span-2">
              Programas y composiciones planificadas de evaluación en memoria; no crean atenciones
              clínicas ficticias ni se guardan en el navegador. Las atenciones completadas provienen
              de Atenciones (F-005) y conservan su profesional, Tratamientos y montos registrados.
            </p>
          </div>

          <div class="flex flex-wrap items-end justify-between gap-2">
            <div class="min-w-48 flex-1">
              <AppField
                id="programs-search"
                v-model="programSearch"
                label="Buscar programa"
                placeholder="Nombre, objetivo, estado o Tratamiento"
              />
            </div>
            <AppButton size="sm" data-testid="programs-create" @click="openCreate">
              Crear programa
            </AppButton>
          </div>

          <FormSection
            v-if="creating"
            legend="Crear programa"
            description="Nombre, objetivo, sesiones planificadas y modalidad. La composición detallada se edita después en cada sesión planificada."
          >
            <div class="grid gap-3 sm:grid-cols-2">
              <AppField
                id="programs-create-name"
                v-model="createForm.name"
                label="Nombre del programa"
                required
              />
              <AppField
                id="programs-create-objective"
                v-model="createForm.objective"
                label="Objetivo"
                required
              />
              <AppField
                id="programs-create-count"
                v-model="createForm.plannedSessions"
                type="number"
                label="Sesiones planificadas"
                required
              />
              <AppSelect
                id="programs-create-location"
                v-model="createForm.location"
                label="Modalidad planificada"
                :options="locationOptions"
                required
              />
            </div>
            <p
              v-if="createError"
              data-testid="programs-create-error"
              class="text-xs text-[var(--color-danger)]"
              role="alert"
            >
              {{ createError }}
            </p>
            <div class="flex flex-wrap gap-2">
              <AppButton size="sm" data-testid="programs-create-save" @click="createProgram">
                Guardar programa
              </AppButton>
              <AppButton size="sm" variant="ghost" data-testid="programs-create-cancel" @click="cancelCreate">
                Cancelar
              </AppButton>
            </div>
          </FormSection>

          <p
            v-if="notice"
            data-testid="programs-notice"
            class="text-xs text-primary"
            role="status"
          >
            {{ notice }}
          </p>

          <div class="grid gap-2">
            <p class="text-sm font-semibold text-ink">Programas del paciente</p>
            <p class="text-xs text-muted">
              Tarjetas de programa buscables, acotadas a cinco por página; el tablero de agrupación
              muestra todos los programas sin paginar.
            </p>
            <div
              v-if="pagedPrograms.length"
              data-testid="programs-cards"
              class="grid gap-3 sm:grid-cols-2"
            >
              <article
                v-for="program in pagedPrograms"
                :key="program.id"
                data-testid="program-card"
                :data-program-id="program.id"
                class="grid gap-2 rounded-xl border border-line bg-canvas p-2"
                :class="selectedProgramId === program.id ? 'border-[var(--ls-focus)]' : ''"
              >
                <PlanCard
                  :plan="{
                    id: program.id,
                    name: program.name,
                    sessions: program.plannedSessions,
                    progress: programProgress(program).percentage,
                  }"
                />
                <div class="grid gap-1 px-1 text-xs">
                  <div class="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      :data-testid="'program-card-status-' + program.id"
                      :label="PROGRAM_STATUS_LABELS[program.status]"
                      :tone="PROGRAM_STATUS_TONES[program.status]"
                    />
                    <span class="text-muted">
                      {{ CLINICAL_LOCATION_LABELS[program.location] }} · {{ program.professionalName }}
                    </span>
                  </div>
                  <p class="break-words text-muted">{{ program.objective }}</p>
                  <p :data-testid="'program-card-counts-' + program.id" class="text-ink">
                    {{ programProgress(program).completed }} completadas ·
                    {{ programProgress(program).remaining }} restantes ·
                    {{ program.plannedSessions }} planificadas
                  </p>
                  <p class="text-muted">
                    Total planificado: {{ formatClp(programTotalClp(program)) }}
                  </p>
                  <div>
                    <AppButton
                      size="sm"
                      variant="secondary"
                      :data-testid="'program-select-' + program.id"
                      @click="selectProgram(program.id)"
                    >
                      Gestionar programa
                    </AppButton>
                  </div>
                </div>
              </article>
            </div>
            <p v-else data-testid="programs-empty" class="text-xs text-muted">
              {{
                programs.length
                  ? "Sin programas para la búsqueda."
                  : "Aún no hay programas para este paciente. Cree el primero para agrupar sus atenciones."
              }}
            </p>
            <ListPager
              v-if="filteredPrograms.length > 0"
              prefix="programs-cards"
              :page="programPage"
              :page-count="programPageCount"
              :total="filteredPrograms.length"
              :page-size="PAGE_SIZE"
              label="programas"
              @update:page="programPage = $event"
            />
          </div>
        </div>
      </AppCard>

      <AppCard
        data-testid="programs-board-card"
        title="Agrupación de atenciones completadas"
        caption="Arrastre una atención o use el selector accesible para asignarla, moverla o quitarla de un programa. Cada atención completada cuenta una vez."
      >
        <div class="grid gap-3">
          <p class="text-xs text-muted">
            Las atenciones listadas son los registros clínicos completados del paciente en
            Atenciones. Mover una atención no duplica ni modifica su registro clínico, sus
            Tratamientos, su profesional tratante ni sus montos históricos.
          </p>
          <AppChoice
            v-if="qaMode"
            id="programs-simulate-move-failure"
            v-model="simulateMoveFailure"
            label="Simular rechazo al mover atención (solo QA)"
            help="El adaptador rechaza el movimiento y conserva la pertenencia y los conteos originales."
          />
          <p
            v-if="boardNotice"
            data-testid="programs-board-notice"
            class="text-xs text-primary"
            role="status"
          >
            {{ boardNotice }}
          </p>
          <p
            v-if="boardError"
            data-testid="programs-board-error"
            class="text-xs text-[var(--color-danger)]"
            role="alert"
          >
            {{ boardError }}
          </p>
          <ProgramBoard
            :programs="programs"
            :attendances="data.attendances"
            @move="moveAttendance"
          />
        </div>
      </AppCard>

      <template v-if="selectedProgram">
        <ProgramComposer
          :key="selectedProgram.id"
          :practice-id="practiceId"
          :patient-id="patientId"
          :auth-session="authSession"
          :program="selectedProgram"
          @updated="applyProgramUpdate"
        />
      </template>
      <p v-else data-testid="programs-no-selection" class="text-xs text-muted">
        Seleccione o cree un programa para gestionar su composición, estado e historial.
      </p>
    </template>
  </div>
</template>
