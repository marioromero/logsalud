<script setup lang="ts">
import { computed, ref } from "vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppField from "../../Components/AppField.vue";
import AppModal from "../../Components/AppModal.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import { CLINICAL_LOCATION_LABELS } from "../Shared/clinical";
import { formatTimestamp } from "../Shared/patients";
import type { MockSession } from "../Shared/identity";
import {
  PROGRAM_DETAILS_READONLY_MESSAGES,
  PROGRAM_STATUS_LABELS,
  PROGRAM_STATUS_TONES,
  programProgress,
  type Program,
  type ProgramStatusAction,
} from "../Shared/programs";
import { createMockProgramsAdapter } from "./adapters";
import PlannedSessionEditor from "./PlannedSessionEditor.vue";
import ProgramHistory from "./ProgramHistory.vue";

const props = defineProps<{
  practiceId: string;
  patientId: string;
  authSession: MockSession;
  program: Program;
}>();

const emit = defineEmits<{
  (event: "updated", program: Program, notice: string): void;
}>();

const adapter = createMockProgramsAdapter();

const name = ref(props.program.name);
const objective = ref(props.program.objective);
const detailsError = ref("");
const capacityInput = ref(String(props.program.plannedSessions));
const capacityError = ref("");
const statusError = ref("");
const pendingAction = ref<Extract<ProgramStatusAction, "complete" | "cancel"> | null>(null);

const editable = computed(
  () => props.program.status === "active" || props.program.status === "paused",
);
const readonlyMessage = computed(() =>
  editable.value ? "" : PROGRAM_DETAILS_READONLY_MESSAGES[props.program.status],
);
const progress = computed(() => programProgress(props.program));

const confirmTitle = computed(() =>
  pendingAction.value === "cancel" ? "Cancelar programa" : "Completar programa",
);
const confirmDescription = computed(() => {
  if (pendingAction.value === "cancel") {
    return "El programa quedará en el historial como Cancelado y no podrá reabrirse desde esta vista.";
  }
  const remaining = progress.value.remaining;
  return remaining > 0
    ? `El programa pasará a Completado con ${remaining} sesión(es) planificada(s) restante(s). Podrá reabrirlo si lo necesita.`
    : "El programa pasará a Completado sin sesiones planificadas restantes. Podrá reabrirlo si lo necesita.";
});

function saveDetails(): void {
  detailsError.value = "";
  const result = adapter.updateProgramDetails(
    props.authSession,
    props.practiceId,
    props.patientId,
    props.program.id,
    { name: name.value, objective: objective.value },
  );
  if (result.status !== "valid") {
    detailsError.value = result.message;
    return;
  }
  emit("updated", result.data, "Datos del programa actualizados.");
}

function saveCapacity(): void {
  capacityError.value = "";
  const previous = props.program.plannedSessions;
  const requested = Number(capacityInput.value);
  const result = adapter.setProgramCapacity(
    props.authSession,
    props.practiceId,
    props.patientId,
    props.program.id,
    requested,
  );
  if (result.status !== "valid") {
    capacityError.value = result.message;
    return;
  }
  capacityInput.value = String(result.data.plannedSessions);
  const notice =
    result.data.plannedSessions === previous
      ? "Capacidad sin cambios."
      : result.data.plannedSessions > previous
        ? `Capacidad ampliada a ${result.data.plannedSessions} sesiones planificadas.`
        : `Capacidad actualizada a ${result.data.plannedSessions} sesiones planificadas.`;
  emit("updated", result.data, notice);
}

function runAction(action: ProgramStatusAction): void {
  statusError.value = "";
  const result = adapter.changeStatus(
    props.authSession,
    props.practiceId,
    props.patientId,
    props.program.id,
    action,
  );
  if (result.status !== "valid") {
    statusError.value = result.message;
    return;
  }
  const remaining = Math.max(
    0,
    result.data.plannedSessions - result.data.attendanceIds.length,
  );
  const notices: Record<ProgramStatusAction, string> = {
    pause: "Programa pausado. Puede reanudarse o completarse.",
    resume: "Programa reanudado y activo.",
    complete: `Programa completado con ${remaining} sesión(es) planificada(s) restante(s).`,
    reopen: "Programa reabierto y activo.",
    cancel: "Programa cancelado; permanece en el historial sin reapertura.",
  };
  emit("updated", result.data, notices[action]);
}

function requestAction(action: ProgramStatusAction): void {
  statusError.value = "";
  if (action === "complete" || action === "cancel") {
    pendingAction.value = action;
    return;
  }
  runAction(action);
}

function confirmAction(): void {
  const action = pendingAction.value;
  pendingAction.value = null;
  if (action) {
    runAction(action);
  }
}

function onSessionUpdated(program: Program, notice: string): void {
  emit("updated", program, notice);
}
</script>

<template>
  <AppCard
    :title="program.name"
    :caption="`Profesional tratante: ${program.professionalName} · Modalidad: ${CLINICAL_LOCATION_LABELS[program.location]}`"
    data-testid="program-detail"
  >
    <div class="grid gap-4">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
          <StatusBadge
            data-testid="program-detail-status"
            :label="PROGRAM_STATUS_LABELS[program.status]"
            :tone="PROGRAM_STATUS_TONES[program.status]"
          />
          <span data-testid="program-detail-counts">
            {{ progress.completed }} completadas de {{ program.plannedSessions }} planificadas ·
            {{ progress.remaining }} restantes
          </span>
          <span>· Creado {{ formatTimestamp(program.createdAt) }} por {{ program.createdByName }}</span>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <AppButton
            v-if="program.status === 'active'"
            size="sm"
            variant="secondary"
            data-testid="program-status-pause"
            @click="requestAction('pause')"
          >
            Pausar
          </AppButton>
          <AppButton
            v-if="program.status === 'paused'"
            size="sm"
            variant="secondary"
            data-testid="program-status-resume"
            @click="requestAction('resume')"
          >
            Reanudar
          </AppButton>
          <AppButton
            v-if="program.status === 'active' || program.status === 'paused'"
            size="sm"
            variant="secondary"
            data-testid="program-status-complete"
            @click="requestAction('complete')"
          >
            Completar
          </AppButton>
          <AppButton
            v-if="program.status === 'completed'"
            size="sm"
            variant="secondary"
            data-testid="program-status-reopen"
            @click="requestAction('reopen')"
          >
            Reabrir
          </AppButton>
          <AppButton
            v-if="program.status === 'active' || program.status === 'paused'"
            size="sm"
            variant="danger"
            data-testid="program-status-cancel"
            @click="requestAction('cancel')"
          >
            Cancelar programa
          </AppButton>
        </div>
      </div>

      <p v-if="!editable" data-testid="program-readonly" class="rounded-lg border border-line bg-canvas p-2 text-xs text-muted">
        {{ readonlyMessage }}
      </p>
      <p
        v-if="statusError"
        data-testid="program-status-error"
        class="text-xs text-[var(--color-danger)]"
        role="alert"
      >
        {{ statusError }}
      </p>

      <div class="grid gap-2">
        <div
          class="h-2 overflow-hidden rounded-full bg-canvas"
          role="progressbar"
          :aria-valuenow="progress.percentage"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-label="'Progreso de ' + program.name"
        >
          <div class="h-full bg-brand" :style="{ width: progress.percentage + '%' }" />
        </div>
        <p class="text-xs text-muted">
          Progreso independiente: cada atención completada cuenta una vez, sin importar la cantidad
          de Tratamientos. Las sesiones planificadas y su composición no crean atenciones clínicas.
        </p>
      </div>

      <section class="grid gap-2 rounded-lg border border-line bg-canvas p-3">
        <p class="text-sm font-semibold text-ink">Datos del programa</p>
        <div class="grid gap-3 sm:grid-cols-2">
          <AppField
            id="program-details-name"
            v-model="name"
            label="Nombre del programa"
            :disabled="!editable"
            required
          />
          <AppField
            id="program-details-objective"
            v-model="objective"
            label="Objetivo"
            :disabled="!editable"
            required
          />
        </div>
        <p
          v-if="detailsError"
          data-testid="program-details-error"
          class="text-xs text-[var(--color-danger)]"
          role="alert"
        >
          {{ detailsError }}
        </p>
        <div>
          <AppButton
            size="sm"
            :disabled="!editable"
            data-testid="program-details-save"
            @click="saveDetails"
          >
            Guardar datos del programa
          </AppButton>
        </div>
      </section>

      <section class="grid gap-2 rounded-lg border border-line bg-canvas p-3">
        <p class="text-sm font-semibold text-ink">Capacidad de sesiones planificadas</p>
        <p class="text-xs text-muted">
          La capacidad debe ser al menos igual a las atenciones completadas. Amplíela de forma
          explícita para recibir nuevas atenciones; reducir por debajo de lo completado o de una
          sesión con composición se rechaza sin alterar el programa.
        </p>
        <div class="flex flex-wrap items-end gap-2">
          <div class="w-48">
            <AppField
              id="program-capacity-input"
              v-model="capacityInput"
              type="number"
              label="Sesiones planificadas"
              :disabled="!editable"
              required
            />
          </div>
          <AppButton
            size="sm"
            variant="secondary"
            :disabled="!editable"
            data-testid="program-capacity-save"
            @click="saveCapacity"
          >
            Actualizar capacidad
          </AppButton>
        </div>
        <p
          v-if="capacityError"
          data-testid="program-capacity-error"
          class="text-xs text-[var(--color-danger)]"
          role="alert"
        >
          {{ capacityError }}
        </p>
      </section>

      <section data-testid="program-composition" class="grid gap-3">
        <div>
          <p class="text-sm font-semibold text-ink">Composición planificada y Tratamientos recurrentes</p>
          <p class="text-xs text-muted">
            Cada sesión planificada agrupa uno o más Tratamientos individuales con su catálogo y
            monto acordado registrados por separado. Puede repetir la composición de una sesión en
            todas las sesiones planificadas; los Tratamientos recurrentes no duplican atenciones
            completadas.
          </p>
        </div>
        <div v-if="program.sessions.length" class="grid gap-3">
          <PlannedSessionEditor
            v-for="planned in program.sessions"
            :key="planned.id + ':' + planned.items.map((item) => item.id).join(',')"
            :practice-id="practiceId"
            :patient-id="patientId"
            :auth-session="authSession"
            :program="program"
            :planned="planned"
            @updated="onSessionUpdated"
          />
        </div>
        <p v-else class="text-xs text-muted">
          Sin sesiones planificadas configuradas.
        </p>
      </section>

      <section class="grid gap-2 rounded-lg border border-line bg-canvas p-3">
        <div>
          <p class="text-sm font-semibold text-ink">Historial cronológico del programa</p>
          <p class="text-xs text-muted">
            Lista independiente acotada a cinco eventos por página; conserva asociaciones previas y
            cambios atribuidos.
          </p>
        </div>
        <ProgramHistory :key="program.id + '-history'" :program="program" />
      </section>
    </div>

    <AppModal
      :open="pendingAction !== null"
      :title="confirmTitle"
      :description="confirmDescription"
      :tone="pendingAction === 'cancel' ? 'danger' : 'default'"
      @close="pendingAction = null"
    >
      <template #actions>
        <AppButton variant="ghost" size="sm" data-testid="program-status-confirm-dismiss" @click="pendingAction = null">
          Volver
        </AppButton>
        <AppButton
          size="sm"
          :variant="pendingAction === 'cancel' ? 'danger' : 'primary'"
          data-testid="program-status-confirm"
          @click="confirmAction"
        >
          {{ pendingAction === "cancel" ? "Confirmar cancelación" : "Confirmar finalización" }}
        </AppButton>
      </template>
    </AppModal>
  </AppCard>
</template>
