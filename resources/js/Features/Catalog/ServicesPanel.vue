<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppChoice from "../../Components/AppChoice.vue";
import AppField from "../../Components/AppField.vue";
import AppModal from "../../Components/AppModal.vue";
import FormSection from "../../Components/FormSection.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import {
  assignedProfessionals,
  formatClp,
  type CatalogState,
  type HomeCoverage,
  type SectorRow,
  type Treatment,
  type TreatmentVariant,
} from "../Shared/catalog";
import type { ForcedState } from "../Shared/identity";
import { useIdentityPreview } from "../Identity/useIdentityPreview";
import { createMockCatalogAdapter } from "./adapters";
import QuotePreview from "./QuotePreview.vue";

const props = withDefaults(
  defineProps<{ practiceId: string; forcedState?: ForcedState }>(),
  { forcedState: "normal" },
);
const emit = defineEmits<{ (event: "retry"): void }>();

const preview = useIdentityPreview();
const { session } = preview;
const adapter = createMockCatalogAdapter();

const catalog = ref<CatalogState | null>(null);
const loadError = ref("");
const query = ref("");
const notice = ref("");

const editorOpen = ref(false);
const editingId = ref<string | null>(null);
const formError = ref("");
const draft = reactive({
  name: "",
  description: "",
  active: true,
  clinicEnabled: false,
  clinicDuration: "",
  clinicPrice: "",
  homeEnabled: false,
  homeDuration: "",
  homePrice: "",
  assignments: { clinic: [] as string[], home: [] as string[] },
});

const coverage = reactive({
  text: "",
  sectors: [] as Array<{ id: string; description: string; surcharge: string }>,
});
const coverageError = ref("");
const coverageNotice = ref("");

const confirmTarget = ref<Treatment | null>(null);

function load(): void {
  loadError.value = "";
  if (!session.value) {
    loadError.value = "Inicie sesión para gestionar los servicios.";
    return;
  }
  const result = adapter.load(session.value, props.practiceId, "services");
  if (result.status !== "valid") {
    loadError.value = result.message;
    return;
  }
  catalog.value = result.data;
  syncCoverage(result.data.homeCoverage);
}

function syncCoverage(source: HomeCoverage): void {
  coverage.text = source.text;
  coverage.sectors = source.sectors.map((sector) => ({
    id: sector.id,
    description: sector.description,
    surcharge: String(sector.surchargeClp),
  }));
}

onMounted(load);

const treatments = computed(() => catalog.value?.treatments ?? []);
const professionals = computed(() => catalog.value?.professionals ?? []);
const filtered = computed(() => {
  const term = query.value.trim().toLowerCase();
  if (!term) {
    return treatments.value;
  }
  return treatments.value.filter(
    (treatment) =>
      treatment.name.toLowerCase().includes(term) ||
      treatment.description.toLowerCase().includes(term),
  );
});

function refreshCatalog(): void {
  if (!session.value) {
    return;
  }
  const result = adapter.load(session.value, props.practiceId, "services");
  if (result.status !== "valid") {
    loadError.value = result.message;
    return;
  }
  catalog.value = result.data;
  syncCoverage(result.data.homeCoverage);
}

function resetDraft(): void {
  draft.name = "";
  draft.description = "";
  draft.active = true;
  draft.clinicEnabled = false;
  draft.clinicDuration = "";
  draft.clinicPrice = "";
  draft.homeEnabled = false;
  draft.homeDuration = "";
  draft.homePrice = "";
  draft.assignments.clinic = [];
  draft.assignments.home = [];
}

function startCreate(): void {
  editingId.value = null;
  resetDraft();
  formError.value = "";
  editorOpen.value = true;
}

function startEdit(treatment: Treatment): void {
  editingId.value = treatment.id;
  draft.name = treatment.name;
  draft.description = treatment.description;
  draft.active = treatment.active;
  draft.clinicEnabled = treatment.clinic.enabled;
  draft.clinicDuration = String(treatment.clinic.durationMinutes);
  draft.clinicPrice = String(treatment.clinic.priceClp);
  draft.homeEnabled = treatment.home.enabled;
  draft.homeDuration = String(treatment.home.durationMinutes);
  draft.homePrice = String(treatment.home.priceClp);
  const assigned = (catalog.value?.assignments ?? []).filter(
    (assignment) => assignment.treatmentId === treatment.id,
  );
  draft.assignments.clinic = assigned
    .filter((assignment) => assignment.variant === "clinic")
    .map((assignment) => assignment.professionalId);
  draft.assignments.home = assigned
    .filter((assignment) => assignment.variant === "home")
    .map((assignment) => assignment.professionalId);
  formError.value = "";
  editorOpen.value = true;
}

function cancelForm(): void {
  editorOpen.value = false;
  editingId.value = null;
  formError.value = "";
}

function toInteger(value: string | number): number {
  if (typeof value === "number") {
    return value;
  }
  return value.trim() === "" ? Number.NaN : Number(value);
}

function toggleAssignment(variant: TreatmentVariant, professionalId: string, checked: boolean): void {
  const current = new Set(draft.assignments[variant]);
  if (checked) {
    current.add(professionalId);
  } else {
    current.delete(professionalId);
  }
  draft.assignments[variant] = Array.from(current);
}

function saveTreatment(): void {
  formError.value = "";
  notice.value = "";
  if (!session.value) {
    formError.value = "Inicie sesión para guardar.";
    return;
  }
  const result = adapter.saveTreatment(
    session.value,
    props.practiceId,
    {
      name: draft.name,
      description: draft.description,
      active: draft.active,
      clinic: {
        enabled: draft.clinicEnabled,
        durationMinutes: toInteger(draft.clinicDuration),
        priceClp: toInteger(draft.clinicPrice),
      },
      home: {
        enabled: draft.homeEnabled,
        durationMinutes: toInteger(draft.homeDuration),
        priceClp: toInteger(draft.homePrice),
      },
      assignments: {
        clinic: [...draft.assignments.clinic],
        home: [...draft.assignments.home],
      },
    },
    editingId.value ?? undefined,
  );
  if (result.status !== "valid") {
    formError.value = result.message;
    return;
  }
  refreshCatalog();
  notice.value = editingId.value
    ? "Tratamiento actualizado (sintético)."
    : "Tratamiento creado (sintético).";
  editorOpen.value = false;
  editingId.value = null;
}

function requestToggle(treatment: Treatment): void {
  confirmTarget.value = treatment;
}

function cancelToggle(): void {
  confirmTarget.value = null;
}

function confirmToggle(): void {
  const target = confirmTarget.value;
  if (!target || !session.value) {
    return;
  }
  const result = adapter.setTreatmentActive(
    session.value,
    props.practiceId,
    target.id,
    !target.active,
  );
  confirmTarget.value = null;
  if (result.status !== "valid") {
    loadError.value = result.message;
    return;
  }
  refreshCatalog();
  notice.value = result.data.active
    ? "Tratamiento reactivado (sintético)."
    : "Tratamiento desactivado (sintético). Las asignaciones guardadas se conservan.";
}

function addSector(): void {
  coverage.sectors.push({ id: "", description: "", surcharge: "0" });
}

function removeSector(index: number): void {
  coverage.sectors.splice(index, 1);
}

function saveCoverage(): void {
  coverageError.value = "";
  coverageNotice.value = "";
  if (!session.value) {
    coverageError.value = "Inicie sesión para guardar.";
    return;
  }
  const sectors: SectorRow[] = coverage.sectors.map((sector) => ({
    id: sector.id,
    description: sector.description,
    surchargeClp: toInteger(sector.surcharge),
  }));
  const result = adapter.saveCoverage(session.value, props.practiceId, {
    text: coverage.text,
    sectors,
  });
  if (result.status !== "valid") {
    coverageError.value = result.message;
    return;
  }
  refreshCatalog();
  syncCoverage(result.data);
  coverageNotice.value = "Cobertura HOME guardada (sintética).";
}

function eligibleCount(treatment: Treatment, variant: TreatmentVariant): number {
  if (!catalog.value) {
    return 0;
  }
  return assignedProfessionals(catalog.value, treatment.id, variant).length;
}

function variantSummary(treatment: Treatment, variant: TreatmentVariant): string {
  const config = treatment[variant];
  if (!config.enabled) {
    return variant === "clinic" ? "CLINIC deshabilitada" : "HOME deshabilitado";
  }
  return `${variant === "clinic" ? "CLINIC" : "HOME"} · ${config.durationMinutes} min · ${formatClp(config.priceClp)}`;
}
</script>

<template>
  <div class="space-y-4" data-testid="services-content">
    <div
      v-if="forcedState === 'loading'"
      data-testid="services-loading"
      class="rounded-xl border border-line bg-surface p-4"
      role="status"
    >
      <p class="text-sm text-muted">Cargando servicios sintéticos…</p>
    </div>
    <AppAlert
      v-else-if="forcedState === 'error'"
      data-testid="services-error"
      title="No fue posible cargar los servicios"
      tone="danger"
      role="alert"
    >
      <p>Fallo de adaptador simulado en esta vista previa.</p>
      <AppButton data-testid="services-retry" variant="secondary" size="sm" class="mt-2" @click="emit('retry')">
        Reintentar
      </AppButton>
    </AppAlert>
    <AppAlert
      v-else-if="forcedState === 'forbidden'"
      data-testid="services-forbidden"
      title="Permiso denegado"
      tone="warning"
      role="alert"
    >
      <p>El adaptador sintético denegó la lectura de servicios para esta vista.</p>
      <AppButton data-testid="services-retry" variant="secondary" size="sm" class="mt-2" @click="emit('retry')">
        Reintentar
      </AppButton>
    </AppAlert>
    <AppAlert v-else-if="loadError" data-testid="services-error" title="No fue posible cargar los servicios" tone="danger">
      <p>{{ loadError }}</p>
      <AppButton data-testid="services-retry" variant="secondary" size="sm" class="mt-2" @click="load">
        Reintentar
      </AppButton>
    </AppAlert>

    <template v-else>
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div class="min-w-0 flex-1">
          <AppField
            id="svc-search"
            v-model="query"
            label="Buscar tratamiento"
            placeholder="Nombre o descripción"
          />
        </div>
        <AppButton data-testid="svc-create" size="sm" @click="startCreate">
          Nuevo tratamiento
        </AppButton>
      </div>

      <FormSection
        v-if="editorOpen"
        legend="Ficha de tratamiento"
        description="Una ficha por tratamiento con variantes CLINIC y HOME independientes. Datos sintéticos."
      >
        <div class="grid gap-3 sm:grid-cols-2">
          <AppField id="svc-name" v-model="draft.name" label="Nombre" required />
          <AppChoice id="svc-active" v-model="draft.active" kind="switch" label="Tratamiento habilitado" />
        </div>
        <AppField id="svc-description" v-model="draft.description" label="Descripción" multiline />

        <div class="grid gap-4 sm:grid-cols-2">
          <div class="space-y-2 rounded-lg border border-line p-3">
            <AppChoice id="svc-clinic-enabled" v-model="draft.clinicEnabled" kind="switch" label="Habilitar variante CLINIC" />
            <AppField id="svc-clinic-duration" v-model="draft.clinicDuration" label="Minutos reservados CLINIC" type="number" />
            <AppField id="svc-clinic-price" v-model="draft.clinicPrice" label="Precio final CLINIC (CLP)" type="number" />
            <p class="text-xs font-medium text-ink">Profesionales asignados a CLINIC</p>
            <AppChoice
              v-for="professional in professionals"
              :id="`svc-assign-clinic-${professional.id}`"
              :model-value="draft.assignments.clinic.includes(professional.id)"
              :label="`${professional.name}${professional.active ? '' : ' (inactivo)'}`"
              kind="checkbox"
              :disabled="!draft.clinicEnabled || !professional.active"
              @update:model-value="toggleAssignment('clinic', professional.id, Boolean($event))"
            />
            <p v-if="!draft.clinicEnabled" class="text-xs text-muted">
              Variante deshabilitada: las asignaciones guardadas se conservan pero no son elegibles.
            </p>
          </div>

          <div class="space-y-2 rounded-lg border border-line p-3">
            <AppChoice id="svc-home-enabled" v-model="draft.homeEnabled" kind="switch" label="Habilitar variante HOME" />
            <AppField id="svc-home-duration" v-model="draft.homeDuration" label="Minutos reservados HOME (incluye traslado)" type="number" />
            <AppField id="svc-home-price" v-model="draft.homePrice" label="Precio final HOME (CLP)" type="number" />
            <p class="text-xs font-medium text-ink">Profesionales asignados a HOME</p>
            <AppChoice
              v-for="professional in professionals"
              :id="`svc-assign-home-${professional.id}`"
              :model-value="draft.assignments.home.includes(professional.id)"
              :label="`${professional.name}${professional.active ? '' : ' (inactivo)'}`"
              kind="checkbox"
              :disabled="!draft.homeEnabled || !professional.active"
              @update:model-value="toggleAssignment('home', professional.id, Boolean($event))"
            />
            <p v-if="!draft.homeEnabled" class="text-xs text-muted">
              Variante deshabilitada: las asignaciones guardadas se conservan pero no son elegibles.
            </p>
          </div>
        </div>

        <p v-if="formError" data-testid="svc-form-error" class="text-xs text-[var(--color-danger)]" role="alert">
          {{ formError }}
        </p>
        <div class="flex flex-wrap gap-2">
          <AppButton data-testid="svc-save" size="sm" @click="saveTreatment">Guardar tratamiento</AppButton>
          <AppButton data-testid="svc-cancel" variant="ghost" size="sm" @click="cancelForm">Cancelar</AppButton>
        </div>
      </FormSection>

      <p v-if="notice" data-testid="svc-notice" class="text-xs text-[var(--color-success)]" role="status">
        {{ notice }}
      </p>

      <AppCard title="Tratamientos y servicios" caption="Precios finales CLP sintéticos; sin reserva ni agenda.">
        <ul v-if="filtered.length" class="divide-y divide-line" data-testid="services-list">
          <li
            v-for="treatment in filtered"
            :key="treatment.id"
            data-testid="service-row"
            :data-treatment-id="treatment.id"
            :data-active="treatment.active ? 'true' : 'false'"
            class="flex flex-wrap items-start justify-between gap-2 py-3"
          >
            <div class="min-w-0 flex-1">
              <p data-testid="service-row-name" class="text-sm font-medium text-ink">{{ treatment.name }}</p>
              <p class="text-xs text-muted">{{ treatment.description }}</p>
              <div class="mt-1 flex flex-wrap gap-2 text-xs">
                <span
                  data-testid="service-clinic-state"
                  :data-enabled="treatment.clinic.enabled ? 'true' : 'false'"
                  class="rounded-md border border-line bg-canvas px-2 py-0.5"
                >
                  {{ variantSummary(treatment, "clinic") }}
                </span>
                <span
                  data-testid="service-home-state"
                  :data-enabled="treatment.home.enabled ? 'true' : 'false'"
                  class="rounded-md border border-line bg-canvas px-2 py-0.5"
                >
                  {{ variantSummary(treatment, "home") }}
                </span>
              </div>
              <p class="mt-1 text-xs text-muted" data-testid="service-eligible-counts">
                Elegibles: CLINIC {{ eligibleCount(treatment, "clinic") }} · HOME
                {{ eligibleCount(treatment, "home") }}
              </p>
              <p
                v-if="!treatment.active"
                data-testid="service-inactive-note"
                class="mt-1 text-xs text-muted"
              >
                Tratamiento inactivo: sin combinaciones elegibles hasta reactivarlo.
              </p>
              <p
                v-else-if="treatment.clinic.enabled && eligibleCount(treatment, 'clinic') === 0"
                data-testid="service-clinic-unassigned"
                class="mt-1 text-xs text-muted"
              >
                CLINIC habilitada sin profesionales elegibles.
              </p>
              <p
                v-if="treatment.active && treatment.home.enabled && eligibleCount(treatment, 'home') === 0"
                data-testid="service-home-unassigned"
                class="mt-1 text-xs text-muted"
              >
                HOME habilitada sin profesionales elegibles.
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <StatusBadge
                :label="treatment.active ? 'Activo' : 'Inactivo'"
                :tone="treatment.active ? 'active' : 'neutral'"
                data-testid="service-status"
              />
              <AppButton data-testid="svc-edit" variant="secondary" size="sm" @click="startEdit(treatment)">
                Editar
              </AppButton>
              <AppButton data-testid="svc-toggle" variant="ghost" size="sm" @click="requestToggle(treatment)">
                {{ treatment.active ? "Desactivar" : "Reactivar" }}
              </AppButton>
            </div>
          </li>
        </ul>
        <p v-else data-testid="svc-empty" class="text-sm text-muted">
          {{ treatments.length ? "Sin resultados para la búsqueda." : "Aún no hay tratamientos sintéticos." }}
        </p>
        <p class="mt-3 text-xs text-muted" data-testid="svc-no-delete">
          No existe borrado definitivo: los tratamientos referenciados solo se desactivan y sus
          asignaciones guardadas se conservan.
        </p>
      </AppCard>

      <AppCard
        title="Cobertura HOME"
        caption="Texto y sectores sintéticos con recargo CLP. Sin sectores, la cotización es el precio base."
      >
        <AppField id="svc-coverage-text" v-model="coverage.text" label="Texto de cobertura" multiline />
        <div class="space-y-2">
          <div
            v-for="(sector, index) in coverage.sectors"
            :key="sector.id || index"
            data-testid="svc-sector-row"
            class="grid items-end gap-2 rounded-lg border border-line p-2 sm:grid-cols-[1fr_10rem_auto]"
          >
            <AppField
              :id="`svc-sector-desc-${index}`"
              v-model="sector.description"
              label="Descripción del sector"
            />
            <AppField
              :id="`svc-sector-surcharge-${index}`"
              v-model="sector.surcharge"
              label="Recargo CLP"
              type="number"
            />
            <AppButton
              :data-testid="`svc-sector-remove-${index}`"
              variant="ghost"
              size="sm"
              @click="removeSector(index)"
            >
              Quitar
            </AppButton>
          </div>
        </div>
        <div class="mt-2 flex flex-wrap gap-2">
          <AppButton data-testid="svc-sector-add" variant="secondary" size="sm" @click="addSector">
            Agregar sector
          </AppButton>
          <AppButton data-testid="coverage-save" size="sm" @click="saveCoverage">
            Guardar cobertura
          </AppButton>
        </div>
        <p v-if="coverageError" data-testid="coverage-error" class="mt-2 text-xs text-[var(--color-danger)]" role="alert">
          {{ coverageError }}
        </p>
        <p v-if="coverageNotice" data-testid="coverage-notice" class="mt-2 text-xs text-[var(--color-success)]" role="status">
          {{ coverageNotice }}
        </p>
      </AppCard>

      <QuotePreview v-if="catalog" :practice-id="practiceId" :catalog="catalog" />
    </template>

    <AppModal
      :open="confirmTarget !== null"
      title="Confirmar cambio de estado"
      :description="
        confirmTarget
          ? `${confirmTarget.name}: ${confirmTarget.active ? 'se desactivará' : 'se reactivará'} en el catálogo sintético.`
          : ''
      "
      @close="cancelToggle"
    >
      <p class="text-sm text-ink">
        Los registros no se eliminan. Las asignaciones guardadas y las cotizaciones anteriores se
        conservan; el tratamiento inactivo deja de ser cotizable.
      </p>
      <template #actions>
        <AppButton data-testid="svc-cancel-confirm" variant="ghost" size="sm" @click="cancelToggle">
          Cancelar
        </AppButton>
        <AppButton data-testid="svc-confirm" variant="danger" size="sm" @click="confirmToggle">
          Confirmar
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>
