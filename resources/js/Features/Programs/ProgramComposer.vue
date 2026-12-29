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
  (
    event: "updated",
    program: Program,
    notice: string,
    mode?: "ack" | "toast",
  ): void;
}>();

const adapter = createMockProgramsAdapter();

const name = ref(props.program.name);
const objective = ref(props.program.objective);
const detailsError = ref("");
const detailsOpen = ref(false);
const capacityInput = ref(String(props.program.plannedSessions));
const capacityError = ref("");
const capacityOpen = ref(false);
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

function openDetails(): void {
  name.value = props.program.name;
  objective.value = props.program.objective;
  detailsError.value = "";
  detailsOpen.value = true;
}

function cancelDetails(): void {
  name.value = props.program.name;
  objective.value = props.program.objective;
  detailsError.value = "";
  detailsOpen.value = false;
}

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
  detailsOpen.value = false;
  emit("updated", result.data, "Datos del programa actualizados.", "ack");
}

function openCapacity(): void {
  capacityInput.value = String(props.program.plannedSessions);
  capacityError.value = "";
  capacityOpen.value = true;
}

function cancelCapacity(): void {
  capacityInput.value = String(props.program.plannedSessions);
  capacityError.value = "";
  capacityOpen.value = false;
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
  capacityOpen.value = false;
  const notice =
    result.data.plannedSessions === previous
      ? "Capacidad sin cambios."
      : result.data.plannedSessions > previous
        ? `Capacidad ampliada a ${result.data.plannedSessions} sesiones planificadas.`
        : `Capacidad actualizada a ${result.data.plannedSessions} sesiones planificadas.`;
  emit("updated", result.data, notice, "ack");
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
  emit("updated", result.data, notices[action], "toast");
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

function onSessionUpdated(
  program: Program,
  notice: string,
  mode: "ack" | "toast" = "ack",
): void {
  emit("updated", program, notice, mode);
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
      </div>

      <section class="grid gap-2 rounded-lg border border-line bg-canvas p-3">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0">
            <p class="text-sm font-semibold text-ink">Datos del programa</p>
            <p data-testid="program-details-name-value" class="text-sm text-ink">{{ program.name }}</p>
            <p data-testid="program-details-objective-value" class="break-words text-xs text-muted">
              {{ program.objective }}
            </p>
          </div>
          <AppButton
            size="sm"
            variant="secondary"
            :disabled="!editable"
            data-testid="program-details-edit"
            @click="openDetails"
          >
            Editar datos
          </AppButton>
        </div>
      </section>

      <section class="grid gap-2 rounded-lg border border-line bg-canvas p-3">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p class="text-sm font-semibold text-ink">Capacidad de sesiones planificadas</p>
            <p data-testid="program-capacity-value" class="text-sm text-ink">
              {{ program.plannedSessions }} sesiones planificadas
            </p>
          </div>
          <AppButton
            size="sm"
            variant="secondary"
            :disabled="!editable"
            data-testid="program-capacity-edit"
            @click="openCapacity"
          >
            Editar capacidad
          </AppButton>
        </div>
      </section>

      <section data-testid="program-composition" class="grid gap-3">
        <div>
          <p class="text-sm font-semibold text-ink">Composición planificada y Tratamientos recurrentes</p>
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
        </div>
        <ProgramHistory :key="program.id + '-history'" :program="program" />
      </section>
    </div>

    <AppModal
      :open="detailsOpen"
      title="Editar datos del programa"
      bounded
      @close="cancelDetails"
    >
      <div v-if="detailsOpen" class="grid gap-3">
        <AppField
          id="program-details-name"
          v-model="name"
          label="Nombre del programa"
          required
        />
        <AppField
          id="program-details-objective"
          v-model="objective"
          label="Objetivo"
          required
        />
        <p
          v-if="detailsError"
          data-testid="program-details-error"
          class="text-xs text-[var(--color-danger)]"
          role="alert"
        >
          {{ detailsError }}
        </p>
      </div>
      <template #actions>
        <AppButton size="sm" variant="ghost" data-testid="program-details-cancel" @click="cancelDetails">
          Cancelar
        </AppButton>
        <AppButton size="sm" data-testid="program-details-save" @click="saveDetails">
          Guardar datos del programa
        </AppButton>
      </template>
    </AppModal>

    <AppModal
      :open="capacityOpen"
      title="Editar capacidad de sesiones"
      bounded
      @close="cancelCapacity"
    >
      <div v-if="capacityOpen" class="grid gap-3">
        <AppField
          id="program-capacity-input"
          v-model="capacityInput"
          type="number"
          label="Sesiones planificadas"
          required
        />
        <p
          v-if="capacityError"
          data-testid="program-capacity-error"
          class="text-xs text-[var(--color-danger)]"
          role="alert"
        >
          {{ capacityError }}
        </p>
      </div>
      <template #actions>
        <AppButton size="sm" variant="ghost" data-testid="program-capacity-cancel" @click="cancelCapacity">
          Cancelar
        </AppButton>
        <AppButton size="sm" data-testid="program-capacity-save" @click="saveCapacity">
          Actualizar capacidad
        </AppButton>
      </template>
    </AppModal>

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
