<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppAutocomplete from "../../Components/AppAutocomplete.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppChoice from "../../Components/AppChoice.vue";
import AppField from "../../Components/AppField.vue";
import AppModal from "../../Components/AppModal.vue";
import AppMoneyField from "../../Components/AppMoneyField.vue";
import AppOperationFeedback from "../../Components/AppOperationFeedback.vue";
import AppSelect from "../../Components/AppSelect.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import { formatClp } from "../../Composables/formatClp";
import { useOperationFeedback } from "../../Composables/useOperationFeedback";
import {
  assignedProfessionals,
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
const { toast, ack, showToast, showAck, dismissToast, acknowledge } = useOperationFeedback();

const query = ref("");
const filterStatus = ref("all");
const sortBy = ref("name-asc");
const page = ref(1);
const PAGE_SIZE = 5;

const editorOpen = ref(false);
const editingId = ref<string | null>(null);
const formError = ref("");
const draft = reactive({
  name: "",
  description: "",
  active: true,
  clinicEnabled: false,
  clinicDuration: "",
  clinicPrice: 0,
  homeEnabled: false,
  homeDuration: "",
  homePrice: 0,
  assignments: { clinic: [] as string[], home: [] as string[] },
});

const coverage = reactive({
  text: "",
  sectors: [] as Array<{ uid: string; id: string; description: string; surcharge: number }>,
});
const coverageError = ref("");
const coverageOpen = ref(false);
const priceErrors = reactive({ clinic: "", home: "" });
const sectorErrors = reactive<Record<string, string>>({});
let sectorCounter = 0;

function nextSectorUid(): string {
  sectorCounter += 1;
  return `sector-draft-${sectorCounter}`;
}

function setSectorError(uid: string, message: string): void {
  if (message) {
    sectorErrors[uid] = message;
  } else {
    delete sectorErrors[uid];
  }
}

function clearPriceErrors(): void {
  priceErrors.clinic = "";
  priceErrors.home = "";
}

const filterOptions = [
  { value: "all", label: "Todos los estados" },
  { value: "active", label: "Activos" },
  { value: "inactive", label: "Inactivos" },
];
const sortOptions = [
  { value: "name-asc", label: "Nombre A–Z" },
  { value: "name-desc", label: "Nombre Z–A" },
];

function load(): void {
  loadError.value = "";
  if (!session.value) {
    loadError.value = "Inicie sesión para gestionar los tratamientos.";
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
    uid: sector.id || nextSectorUid(),
    id: sector.id,
    description: sector.description,
    surcharge: sector.surchargeClp,
  }));
  for (const key of Object.keys(sectorErrors)) {
    delete sectorErrors[key];
  }
}

onMounted(load);

const treatments = computed(() => catalog.value?.treatments ?? []);
const professionals = computed(() => catalog.value?.professionals ?? []);

const filtered = computed(() => {
  const term = query.value.trim().toLowerCase();
  return treatments.value
    .filter((treatment) => {
      if (filterStatus.value === "active" && !treatment.active) {
        return false;
      }
      if (filterStatus.value === "inactive" && treatment.active) {
        return false;
      }
      if (!term) {
        return true;
      }
      return (
        treatment.name.toLowerCase().includes(term) ||
        treatment.description.toLowerCase().includes(term)
      );
    })
    .sort((a, b) =>
      sortBy.value === "name-desc"
        ? b.name.localeCompare(a.name, "es")
        : a.name.localeCompare(b.name, "es"),
    );
});

const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)));
const paged = computed(() => {
  const start = (page.value - 1) * PAGE_SIZE;
  return filtered.value.slice(start, start + PAGE_SIZE);
});

watch([query, filterStatus, sortBy], () => {
  page.value = 1;
});
watch(pageCount, (count) => {
  if (page.value > count) {
    page.value = count;
  }
});

const assignmentOptions = computed(() =>
  professionals.value.map((professional) => ({
    value: professional.id,
    label: professional.name,
    disabled: professional.deleted || !professional.active,
    note: professional.deleted ? "Eliminado" : professional.active ? "" : "Inactivo",
  })),
);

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
  draft.clinicPrice = 0;
  draft.homeEnabled = false;
  draft.homeDuration = "";
  draft.homePrice = 0;
  draft.assignments.clinic = [];
  draft.assignments.home = [];
  clearPriceErrors();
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
  draft.clinicPrice = treatment.clinic.priceClp;
  draft.homeEnabled = treatment.home.enabled;
  draft.homeDuration = String(treatment.home.durationMinutes);
  draft.homePrice = treatment.home.priceClp;
  const assigned = (catalog.value?.assignments ?? []).filter(
    (assignment) => assignment.treatmentId === treatment.id,
  );
  draft.assignments.clinic = assigned
    .filter((assignment) => assignment.variant === "clinic")
    .map((assignment) => assignment.professionalId);
  draft.assignments.home = assigned
    .filter((assignment) => assignment.variant === "home")
    .map((assignment) => assignment.professionalId);
  clearPriceErrors();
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

function saveTreatment(): void {
  formError.value = "";
  if (priceErrors.clinic || priceErrors.home) {
    formError.value = "Corrija los montos ingresados antes de guardar.";
    return;
  }
  if (!session.value) {
    formError.value = "Inicie sesión para guardar.";
    return;
  }
  const wasEditing = Boolean(editingId.value);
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
        priceClp: draft.clinicPrice,
      },
      home: {
        enabled: draft.homeEnabled,
        durationMinutes: toInteger(draft.homeDuration),
        priceClp: draft.homePrice,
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
  editorOpen.value = false;
  editingId.value = null;
  showAck({
    title: wasEditing ? "Tratamiento actualizado" : "Tratamiento creado",
    message: wasEditing ? "Tratamiento actualizado." : "Tratamiento creado.",
  });
}

function toggleTreatment(treatment: Treatment): void {
  if (!session.value) {
    return;
  }
  const result = adapter.setTreatmentActive(
    session.value,
    props.practiceId,
    treatment.id,
    !treatment.active,
  );
  if (result.status !== "valid") {
    loadError.value = result.message;
    return;
  }
  refreshCatalog();
  showToast(
    result.data.active
      ? "Tratamiento reactivado."
      : "Tratamiento desactivado. Las asignaciones guardadas se conservan.",
  );
}

function openCoverage(): void {
  if (catalog.value) {
    syncCoverage(catalog.value.homeCoverage);
  }
  coverageError.value = "";
  coverageOpen.value = true;
}

function cancelCoverage(): void {
  if (catalog.value) {
    syncCoverage(catalog.value.homeCoverage);
  }
  coverageError.value = "";
  coverageOpen.value = false;
}

function addSector(): void {
  coverage.sectors.push({
    uid: nextSectorUid(),
    id: "",
    description: "",
    surcharge: 0,
  });
}

function removeSector(index: number): void {
  const removed = coverage.sectors.splice(index, 1)[0];
  if (removed) {
    delete sectorErrors[removed.uid];
  }
}

function saveCoverage(): void {
  coverageError.value = "";
  const hasSectorErrors = coverage.sectors.some((sector) =>
    Boolean(sectorErrors[sector.uid]),
  );
  if (hasSectorErrors) {
    coverageError.value = "Corrija los recargos ingresados antes de guardar.";
    return;
  }
  if (!session.value) {
    coverageError.value = "Inicie sesión para guardar.";
    return;
  }
  const sectors: SectorRow[] = coverage.sectors.map((sector) => ({
    id: sector.id,
    description: sector.description,
    surchargeClp: sector.surcharge,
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
  coverageOpen.value = false;
  showAck({ title: "Cobertura guardada", message: "Cobertura a domicilio guardada." });
}

function eligibleCount(treatment: Treatment, variant: TreatmentVariant): number {
  if (!catalog.value) {
    return 0;
  }
  return assignedProfessionals(catalog.value, treatment.id, variant).length;
}

function variantSummary(treatment: Treatment, variant: TreatmentVariant): string {
  const config = treatment[variant];
  const label = variant === "clinic" ? "Consulta" : "Domicilio";
  if (!config.enabled) {
    return `${label} deshabilitada`;
  }
  return `${label} · ${config.durationMinutes} min · ${formatClp(config.priceClp)}`;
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
      <p class="text-sm text-muted">Cargando tratamientos…</p>
    </div>
    <AppAlert
      v-else-if="forcedState === 'error'"
      data-testid="services-error"
      title="No fue posible cargar los tratamientos"
      tone="danger"
      role="alert"
    >
      <p>Ocurrió un error al cargar los tratamientos. Intente nuevamente.</p>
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
      <p>No tiene permisos para gestionar los tratamientos de esta consulta.</p>
      <AppButton data-testid="services-retry" variant="secondary" size="sm" class="mt-2" @click="emit('retry')">
        Reintentar
      </AppButton>
    </AppAlert>
    <AppAlert v-else-if="loadError" data-testid="services-error" title="No fue posible cargar los tratamientos" tone="danger">
      <p>{{ loadError }}</p>
      <AppButton data-testid="services-retry" variant="secondary" size="sm" class="mt-2" @click="load">
        Reintentar
      </AppButton>
    </AppAlert>

    <template v-else>
      <div class="flex flex-wrap items-center justify-end gap-2">
        <AppButton data-testid="svc-create" size="sm" @click="startCreate">
          Nuevo tratamiento
        </AppButton>
      </div>

      <AppCard>
        <div class="grid gap-2 sm:grid-cols-[1fr_10rem_10rem]">
          <AppField
            id="svc-search"
            v-model="query"
            label="Buscar tratamiento"
            placeholder="Nombre o descripción"
          />
          <AppSelect id="svc-filter" v-model="filterStatus" label="Estado" :options="filterOptions" />
          <AppSelect id="svc-sort" v-model="sortBy" label="Ordenar por" :options="sortOptions" />
        </div>

        <ul v-if="paged.length" class="mt-3 divide-y divide-line" data-testid="services-list">
          <li
            v-for="treatment in paged"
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
                Elegibles: Consulta {{ eligibleCount(treatment, "clinic") }} · Domicilio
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
                Consulta habilitada sin profesionales elegibles.
              </p>
              <p
                v-if="treatment.active && treatment.home.enabled && eligibleCount(treatment, 'home') === 0"
                data-testid="service-home-unassigned"
                class="mt-1 text-xs text-muted"
              >
                Domicilio habilitado sin profesionales elegibles.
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
              <AppButton data-testid="svc-toggle" variant="ghost" size="sm" @click="toggleTreatment(treatment)">
                {{ treatment.active ? "Desactivar" : "Reactivar" }}
              </AppButton>
            </div>
          </li>
        </ul>
        <p v-else data-testid="svc-empty" class="mt-3 text-sm text-muted">
          {{ treatments.length ? "Sin resultados para la búsqueda o filtro." : "Aún no hay tratamientos." }}
        </p>
        <div class="mt-3 flex flex-wrap items-center gap-2">
          <AppButton
            data-testid="svc-page-prev"
            variant="ghost"
            size="sm"
            :disabled="page <= 1"
            @click="page -= 1"
          >
            Anterior
          </AppButton>
          <span data-testid="svc-page-status" class="text-xs text-muted">
            Página {{ page }} de {{ pageCount }} · {{ filtered.length }} tratamiento(s)
          </span>
          <AppButton
            data-testid="svc-page-next"
            variant="ghost"
            size="sm"
            :disabled="page >= pageCount"
            @click="page += 1"
          >
            Siguiente
          </AppButton>
        </div>
      </AppCard>

      <AppCard title="Cobertura a domicilio" data-testid="svc-coverage">
        <dl class="grid gap-2 text-sm">
          <div>
            <dt class="text-xs text-muted">Texto de cobertura</dt>
            <dd data-testid="coverage-summary-text" class="break-words text-ink">
              {{ catalog?.homeCoverage.text || "Sin texto configurado." }}
            </dd>
          </div>
          <div>
            <dt class="text-xs text-muted">Sectores</dt>
            <dd>
              <ul v-if="catalog?.homeCoverage.sectors.length" class="grid gap-1 text-xs text-ink">
                <li
                  v-for="sector in catalog.homeCoverage.sectors"
                  :key="sector.id || sector.description"
                  data-testid="coverage-summary-sector"
                >
                  {{ sector.description }} · +{{ formatClp(sector.surchargeClp) }}
                </li>
              </ul>
              <span v-else class="text-xs text-muted">Sin sectores configurados.</span>
            </dd>
          </div>
        </dl>
        <div class="mt-3">
          <AppButton data-testid="coverage-edit" variant="secondary" size="sm" @click="openCoverage">
            Editar cobertura
          </AppButton>
        </div>
      </AppCard>

      <QuotePreview v-if="catalog" :practice-id="practiceId" :catalog="catalog" />
    </template>

    <AppModal
      :open="editorOpen"
      :title="editingId ? 'Editar tratamiento' : 'Nuevo tratamiento'"
      bounded
      @close="cancelForm"
    >
      <div v-if="editorOpen" data-testid="svc-editor" class="grid gap-3">
        <div class="grid gap-3 sm:grid-cols-2">
          <AppField id="svc-name" v-model="draft.name" label="Nombre" required />
          <AppChoice id="svc-active" v-model="draft.active" kind="switch" label="Tratamiento habilitado" />
        </div>
        <AppField id="svc-description" v-model="draft.description" label="Descripción" multiline />

        <div class="grid gap-4 sm:grid-cols-2">
          <section data-testid="svc-clinic-section" class="space-y-2 rounded-lg border border-line p-2">
            <p class="text-sm font-medium text-ink">Consulta</p>
            <AppChoice id="svc-clinic-enabled" v-model="draft.clinicEnabled" kind="switch" label="Habilitar Consulta" />
            <AppField id="svc-clinic-duration" v-model="draft.clinicDuration" label="Minutos reservados" type="number" />
            <AppMoneyField id="svc-clinic-price" v-model="draft.clinicPrice" label="Precio final" :error="priceErrors.clinic" @validation="priceErrors.clinic = $event ?? ''" />
            <AppAutocomplete
              id="svc-assign-clinic"
              v-model="draft.assignments.clinic"
              label="Profesionales de Consulta"
              :options="assignmentOptions"
              :disabled="!draft.clinicEnabled"
              placeholder="Buscar profesional"
            />
            <p v-if="!draft.clinicEnabled" class="text-xs text-muted">
              Variante deshabilitada: las asignaciones guardadas se conservan y no son elegibles.
            </p>
          </section>

          <section data-testid="svc-home-section" class="space-y-2 rounded-lg border border-line p-2">
            <p class="text-sm font-medium text-ink">Domicilio</p>
            <AppChoice id="svc-home-enabled" v-model="draft.homeEnabled" kind="switch" label="Habilitar Domicilio" />
            <AppField id="svc-home-duration" v-model="draft.homeDuration" label="Minutos reservados (incluye traslado)" type="number" />
            <AppMoneyField id="svc-home-price" v-model="draft.homePrice" label="Precio final" :error="priceErrors.home" @validation="priceErrors.home = $event ?? ''" />
            <AppAutocomplete
              id="svc-assign-home"
              v-model="draft.assignments.home"
              label="Profesionales de Domicilio"
              :options="assignmentOptions"
              :disabled="!draft.homeEnabled"
              placeholder="Buscar profesional"
            />
            <p v-if="!draft.homeEnabled" class="text-xs text-muted">
              Variante deshabilitada: las asignaciones guardadas se conservan y no son elegibles.
            </p>
          </section>
        </div>

        <p v-if="formError" data-testid="svc-form-error" class="text-xs text-[var(--color-danger)]" role="alert">
          {{ formError }}
        </p>
      </div>
      <template #actions>
        <AppButton data-testid="svc-cancel" variant="ghost" size="sm" @click="cancelForm">Cancelar</AppButton>
        <AppButton data-testid="svc-save" size="sm" @click="saveTreatment">Guardar tratamiento</AppButton>
      </template>
    </AppModal>

    <AppModal
      :open="coverageOpen"
      title="Editar cobertura a domicilio"
      bounded
      @close="cancelCoverage"
    >
      <div v-if="coverageOpen" data-testid="coverage-editor" class="grid gap-3">
        <AppField id="svc-coverage-text" v-model="coverage.text" label="Texto de cobertura" multiline />
        <div class="space-y-2">
          <div
            v-for="(sector, index) in coverage.sectors"
            :key="sector.uid"
            data-testid="svc-sector-row"
            class="grid items-end gap-2 rounded-lg border border-line p-2 sm:grid-cols-[1fr_12rem_auto]"
          >
            <AppField
              :id="`svc-sector-desc-${index}`"
              v-model="sector.description"
              label="Descripción del sector"
            />
            <AppMoneyField
              :id="`svc-sector-surcharge-${index}`"
              v-model="sector.surcharge"
              label="Recargo"
              :error="sectorErrors[sector.uid] ?? ''"
              @validation="setSectorError(sector.uid, $event ?? '')"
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
        <div>
          <AppButton data-testid="svc-sector-add" variant="secondary" size="sm" @click="addSector">
            Agregar sector
          </AppButton>
        </div>
        <p v-if="coverageError" data-testid="coverage-error" class="text-xs text-[var(--color-danger)]" role="alert">
          {{ coverageError }}
        </p>
      </div>
      <template #actions>
        <AppButton data-testid="coverage-cancel" variant="ghost" size="sm" @click="cancelCoverage">
          Cancelar
        </AppButton>
        <AppButton data-testid="coverage-save" size="sm" @click="saveCoverage">
          Guardar cobertura
        </AppButton>
      </template>
    </AppModal>

    <AppOperationFeedback
      :toast="toast"
      :ack="ack"
      @dismiss-toast="dismissToast"
      @acknowledge="acknowledge"
    />
  </div>
</template>
