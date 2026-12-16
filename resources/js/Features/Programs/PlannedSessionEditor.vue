<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import AppAutocomplete from "../../Components/AppAutocomplete.vue";
import AppButton from "../../Components/AppButton.vue";
import AppChoice from "../../Components/AppChoice.vue";
import AppMoneyField from "../../Components/AppMoneyField.vue";
import { formatClp } from "../../Composables/formatClp";
import { readCatalogState } from "../Catalog/storage";
import { isEligible, type Treatment } from "../Shared/catalog";
import { CLINICAL_LOCATION_LABELS } from "../Shared/clinical";
import type { MockSession } from "../Shared/identity";
import {
  PROGRAM_DETAILS_READONLY_MESSAGES,
  type PlannedSession,
  type Program,
} from "../Shared/programs";
import { isQaMode } from "../Identity/qa";
import { createMockProgramsAdapter } from "./adapters";

interface PlanRow {
  id?: string;
  treatmentId: string;
  treatmentName: string;
  catalogPriceClp: number;
  agreedAmountClp: number;
  recorded: boolean;
}

const props = defineProps<{
  practiceId: string;
  patientId: string;
  authSession: MockSession;
  program: Program;
  planned: PlannedSession;
}>();

const emit = defineEmits<{
  (event: "updated", program: Program, notice: string): void;
}>();

const adapter = createMockProgramsAdapter();
const qaMode = isQaMode();
const catalog = readCatalogState(props.practiceId);
const prefix = computed(() => `program-session-${props.planned.sessionNumber}`);
const canEdit = computed(
  () => props.program.status === "active" || props.program.status === "paused",
);
const readonlyMessage = computed(() =>
  canEdit.value ? "" : PROGRAM_DETAILS_READONLY_MESSAGES[props.program.status],
);

const itemRows = ref<PlanRow[]>(
  props.planned.items.map((item) => ({
    id: item.id,
    treatmentId: item.treatmentId,
    treatmentName: item.treatmentName,
    catalogPriceClp: item.catalogPriceClp,
    agreedAmountClp: item.agreedAmountClp,
    recorded: true,
  })),
);
const selectedTreatmentIds = ref<string[]>(
  itemRows.value.map((row) => row.treatmentId),
);
const amountDrafts = reactive<Record<string, number>>({});
const itemMessages = reactive<Record<string, { tone: "ok" | "error"; text: string }>>({});
for (const row of itemRows.value) {
  amountDrafts[row.treatmentId] = row.agreedAmountClp;
}

const simulateDeniedAmount = ref(false);
const simulateSaveFailure = ref(false);
const submitError = ref("");

function eligibleTreatments(): Treatment[] {
  return catalog.treatments.filter((treatment) =>
    isEligible(
      catalog,
      treatment.id,
      props.program.professionalId,
      props.program.location,
    ),
  );
}

const treatmentOptions = computed<
  { value: string; label: string; note?: string }[]
>(() => {
  const options: { value: string; label: string; note?: string }[] = [];
  const listed = new Set<string>();
  for (const row of itemRows.value) {
    listed.add(row.treatmentId);
    options.push({
      value: row.treatmentId,
      label: row.treatmentName,
      note: row.recorded
        ? `Registrado · catálogo ${formatClp(row.catalogPriceClp)}`
        : formatClp(row.catalogPriceClp),
    });
  }
  for (const treatment of eligibleTreatments()) {
    if (listed.has(treatment.id)) {
      continue;
    }
    options.push({
      value: treatment.id,
      label: treatment.name,
      note: formatClp(treatment[props.program.location].priceClp),
    });
  }
  return options;
});

const treatmentHelp = computed(() => {
  if (!canEdit.value) {
    return readonlyMessage.value;
  }
  const hasNewOptions = eligibleTreatments().some(
    (treatment) => !itemRows.value.some((row) => row.treatmentId === treatment.id),
  );
  if (!hasNewOptions) {
    return "No hay Tratamientos nuevos del catálogo actual elegibles para esta modalidad; los ítems planificados ya registrados se conservan.";
  }
  return "Selección predictiva con teclado; puede agregar uno o más Tratamientos individuales. Los ítems ya planificados conservan su nombre y monto de catálogo registrados; los nuevos usan el catálogo elegible actual.";
});

watch(
  selectedTreatmentIds,
  (ids) => {
    const selected = new Set(ids);
    const kept = itemRows.value.filter((row) => selected.has(row.treatmentId));
    if (kept.length !== itemRows.value.length) {
      for (const row of itemRows.value) {
        if (!selected.has(row.treatmentId)) {
          delete amountDrafts[row.treatmentId];
          delete itemMessages[row.treatmentId];
        }
      }
      itemRows.value = kept;
    }
    for (const id of ids) {
      if (itemRows.value.some((row) => row.treatmentId === id)) {
        continue;
      }
      const treatment = eligibleTreatments().find((item) => item.id === id);
      if (!treatment) {
        selectedTreatmentIds.value = selectedTreatmentIds.value.filter(
          (value) => value !== id,
        );
        continue;
      }
      const price = treatment[props.program.location].priceClp;
      itemRows.value = [
        ...itemRows.value,
        {
          treatmentId: id,
          treatmentName: treatment.name,
          catalogPriceClp: price,
          agreedAmountClp: price,
          recorded: false,
        },
      ];
      amountDrafts[id] = price;
      delete itemMessages[id];
    }
  },
  { deep: true },
);

const totalClp = computed(() =>
  itemRows.value.reduce(
    (sum, row) =>
      sum + (Number.isSafeInteger(row.agreedAmountClp) ? row.agreedAmountClp : 0),
    0,
  ),
);

function applyAmount(row: PlanRow): void {
  if (!canEdit.value) {
    return;
  }
  const treatmentId = row.treatmentId;
  const requested = amountDrafts[treatmentId];
  const result = adapter.checkPlannedAmount(
    props.authSession,
    props.practiceId,
    props.patientId,
    {
      programId: props.program.id,
      sessionId: props.planned.id,
      itemId: row.recorded ? row.id : undefined,
      treatmentId: row.treatmentId,
      agreedAmountClp:
        typeof requested === "number" && Number.isFinite(requested)
          ? requested
          : row.agreedAmountClp,
      simulateDenied: qaMode && simulateDeniedAmount.value,
    },
  );
  if (result.status === "valid") {
    itemRows.value = itemRows.value.map((item) =>
      item.treatmentId === treatmentId
        ? {
            ...item,
            treatmentName: result.data.treatmentName,
            catalogPriceClp: result.data.catalogPriceClp,
            agreedAmountClp: result.data.agreedAmountClp,
          }
        : item,
    );
    amountDrafts[treatmentId] = result.data.agreedAmountClp;
    itemMessages[treatmentId] = { tone: "ok", text: result.data.message };
    return;
  }
  const previous = row.agreedAmountClp;
  amountDrafts[treatmentId] = previous;
  itemMessages[treatmentId] = {
    tone: "error",
    text: `${result.message} Se conserva el monto acordado ${formatClp(previous)}.`,
  };
}

function save(): void {
  submitError.value = "";
  if (!canEdit.value) {
    submitError.value = readonlyMessage.value;
    return;
  }
  const result = adapter.savePlannedSession(
    props.authSession,
    props.practiceId,
    props.patientId,
    props.program.id,
    props.planned.id,
    {
      items: itemRows.value.map((row) => ({
        id: row.id,
        treatmentId: row.treatmentId,
        agreedAmountClp: row.agreedAmountClp,
      })),
      simulateFailure: qaMode && simulateSaveFailure.value,
    },
  );
  if (result.status !== "valid") {
    submitError.value = result.message;
    return;
  }
  emit(
    "updated",
    result.data,
    `Composición de la sesión planificada ${props.planned.sessionNumber} guardada.`,
  );
}

function repeat(): void {
  submitError.value = "";
  if (!canEdit.value) {
    submitError.value = readonlyMessage.value;
    return;
  }
  const result = adapter.repeatPlannedSession(
    props.authSession,
    props.practiceId,
    props.patientId,
    props.program.id,
    props.planned.id,
  );
  if (result.status !== "valid") {
    submitError.value = result.message;
    return;
  }
  emit(
    "updated",
    result.data,
    `Composición de la sesión ${props.planned.sessionNumber} repetida en ${result.data.sessions.length} sesiones planificadas.`,
  );
}
</script>

<template>
  <section
    :data-testid="prefix"
    :data-session-number="planned.sessionNumber"
    class="grid gap-2 rounded-lg border border-line bg-canvas p-3"
  >
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div>
        <p class="text-sm font-semibold text-ink">
          Sesión planificada {{ planned.sessionNumber }}
        </p>
        <p class="text-xs text-muted">
          {{ program.professionalName }} · {{ CLINICAL_LOCATION_LABELS[program.location] }} ·
          Composición planificada (no es una atención completada)
        </p>
      </div>
      <p :data-testid="prefix + '-total'" class="text-xs font-semibold text-ink">
        Total planificado: {{ formatClp(totalClp) }}
      </p>
    </div>

    <p v-if="!canEdit" :data-testid="prefix + '-readonly'" class="text-xs text-muted">
      {{ readonlyMessage }}
    </p>

    <AppAutocomplete
      :id="prefix + '-treatments'"
      v-model="selectedTreatmentIds"
      label="Tratamientos elegibles"
      :options="treatmentOptions"
      :help="treatmentHelp"
      :disabled="!canEdit"
      placeholder="Buscar Tratamiento del catálogo…"
    />

    <div v-if="itemRows.length" class="grid gap-2">
      <div
        v-for="row in itemRows"
        :key="row.treatmentId"
        :data-testid="prefix + '-item-' + row.treatmentId"
        class="grid gap-2 rounded-lg border border-line bg-surface p-2"
      >
        <p
          v-if="row.recorded"
          :data-testid="prefix + '-item-recorded-' + row.treatmentId"
          class="text-xs text-muted"
        >
          Ítem planificado registrado · se conserva el nombre y el catálogo originales salvo
          edición explícita.
        </p>
        <div class="flex flex-wrap items-baseline justify-between gap-2 text-xs">
          <span class="font-medium text-ink">{{ row.treatmentName }}</span>
          <span class="text-muted">
            {{
              row.recorded
                ? "Catálogo registrado"
                : `Catálogo (${CLINICAL_LOCATION_LABELS[program.location]})`
            }}:
            <span :data-testid="prefix + '-item-catalog-' + row.treatmentId">
              {{ formatClp(row.catalogPriceClp) }}
            </span>
          </span>
        </div>
        <div class="flex flex-wrap items-end gap-2">
          <div class="min-w-48 flex-1">
            <AppMoneyField
              :id="prefix + '-item-agreed-' + row.treatmentId"
              v-model="amountDrafts[row.treatmentId]"
              label="Monto acordado autorizado (CLP)"
              :help="'Monto registrado actualmente: ' + formatClp(row.agreedAmountClp)"
              :disabled="!canEdit"
            />
          </div>
          <AppButton
            size="sm"
            variant="secondary"
            :disabled="!canEdit"
            :data-testid="prefix + '-item-apply-' + row.treatmentId"
            @click="applyAmount(row)"
          >
            Aplicar monto acordado
          </AppButton>
        </div>
        <p
          v-if="itemMessages[row.treatmentId]"
          :data-testid="prefix + '-item-response-' + row.treatmentId"
          class="text-xs"
          :class="
            itemMessages[row.treatmentId]!.tone === 'ok'
              ? 'text-primary'
              : 'text-[var(--color-danger)]'
          "
          :role="itemMessages[row.treatmentId]!.tone === 'ok' ? 'status' : 'alert'"
        >
          {{ itemMessages[row.treatmentId]!.text }}
        </p>
      </div>
    </div>
    <p v-else :data-testid="prefix + '-empty'" class="text-xs text-muted">
      Sin Tratamientos en la composición planificada de esta sesión.
    </p>

    <AppChoice
      v-if="qaMode && canEdit"
      :id="prefix + '-simulate-denied-amount'"
      v-model="simulateDeniedAmount"
      label="Simular rechazo de cambio de monto (solo QA)"
      help="La respuesta denegada conserva el monto acordado anterior y el total no cambia."
    />
    <AppChoice
      v-if="qaMode && canEdit"
      :id="prefix + '-simulate-save-failure'"
      v-model="simulateSaveFailure"
      label="Simular fallo al guardar composición (solo QA)"
      help="El adaptador rechaza el guardado y el borrador local se conserva para reintentar."
    />

    <p
      v-if="submitError"
      :data-testid="prefix + '-error'"
      class="text-xs text-[var(--color-danger)]"
      role="alert"
    >
      {{ submitError }}
    </p>

    <div v-if="canEdit" class="flex flex-wrap gap-2">
      <AppButton size="sm" :data-testid="prefix + '-save'" @click="save">
        Guardar composición planificada
      </AppButton>
      <AppButton
        v-if="program.sessions.length > 1"
        size="sm"
        variant="secondary"
        :data-testid="prefix + '-repeat'"
        @click="repeat"
      >
        Repetir en las {{ program.sessions.length }} sesiones planificadas
      </AppButton>
    </div>
  </section>
</template>
