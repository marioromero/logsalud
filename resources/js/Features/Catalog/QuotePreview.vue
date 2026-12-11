<script setup lang="ts">
import { computed, ref, watch } from "vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppChoice from "../../Components/AppChoice.vue";
import AppField from "../../Components/AppField.vue";
import AppSelect from "../../Components/AppSelect.vue";
import {
  TREATMENT_VARIANTS,
  VARIANT_LABELS,
  assignedProfessionals,
  formatClp,
  type CatalogState,
  type QuoteSnapshot,
  type TreatmentVariant,
} from "../Shared/catalog";
import { useIdentityPreview } from "../Identity/useIdentityPreview";
import { createMockCatalogAdapter } from "./adapters";

const props = defineProps<{ practiceId: string; catalog: CatalogState }>();

const preview = useIdentityPreview();
const { session } = preview;
const adapter = createMockCatalogAdapter();

const treatmentId = ref("");
const variant = ref<TreatmentVariant | "">("");
const professionalId = ref("");
const sectorId = ref("");
const address = ref("");
const coverageConfirmed = ref(false);
const error = ref("");
const snapshot = ref<QuoteSnapshot | null>(null);

const treatments = computed(() => props.catalog.treatments.filter((treatment) => treatment.active));
const treatment = computed(
  () => treatments.value.find((item) => item.id === treatmentId.value) ?? null,
);
const enabledVariants = computed<TreatmentVariant[]>(() => {
  if (!treatment.value) {
    return [];
  }
  return TREATMENT_VARIANTS.filter((item) => treatment.value![item].enabled);
});
const eligibleProfessionals = computed(() => {
  if (!treatment.value || !variant.value) {
    return [];
  }
  return assignedProfessionals(props.catalog, treatment.value.id, variant.value);
});
const sectors = computed(() => props.catalog.homeCoverage.sectors);
const isHome = computed(() => variant.value === "home");

const treatmentOptions = computed(() =>
  treatments.value.map((item) => ({ value: item.id, label: item.name })),
);
const variantOptions = computed(() =>
  enabledVariants.value.map((item) => ({ value: item, label: VARIANT_LABELS[item] })),
);
const professionalOptions = computed(() =>
  eligibleProfessionals.value.map((item) => ({ value: item.id, label: item.name })),
);
const sectorOptions = computed(() => [
  ...sectors.value.map((sector) => ({
    value: sector.id,
    label: `${sector.description} · ${formatClp(sector.surchargeClp)}`,
  })),
  { value: "outside", label: "Fuera de cobertura / no corresponde" },
]);

watch(treatmentId, () => {
  const enabled = enabledVariants.value;
  if (variant.value && !enabled.includes(variant.value)) {
    variant.value = enabled[0] ?? "";
  } else if (!variant.value) {
    variant.value = enabled[0] ?? "";
  }
  professionalId.value = "";
  sectorId.value = "";
  error.value = "";
});

watch(variant, () => {
  professionalId.value = "";
  sectorId.value = "";
  address.value = "";
  coverageConfirmed.value = false;
  error.value = "";
});

watch([treatmentId, variant], () => {
  if (professionalId.value && !eligibleProfessionals.value.some((item) => item.id === professionalId.value)) {
    professionalId.value = "";
  }
});

watch(sectors, (list) => {
  if (sectorId.value && sectorId.value !== "outside" && !list.some((item) => item.id === sectorId.value)) {
    sectorId.value = "";
  }
});

function generate(): void {
  error.value = "";
  if (!session.value) {
    error.value = "Inicie sesión para calcular la cotización.";
    return;
  }
  if (!treatmentId.value || !variant.value) {
    error.value = "Seleccione tratamiento y variante.";
    return;
  }
  const result = adapter.quote(session.value, props.practiceId, {
    treatmentId: treatmentId.value,
    variant: variant.value,
    professionalId: professionalId.value,
    sectorId: sectorId.value,
    address: address.value,
    coverageConfirmed: coverageConfirmed.value,
  });
  if (result.status !== "valid") {
    snapshot.value = null;
    error.value = result.message;
    return;
  }
  snapshot.value = result.data;
}
</script>

<template>
  <AppCard
    title="Cotización de demostración"
    caption="Cálculo sintético sin reserva, pago ni agenda real."
  >
    <div class="grid gap-3 sm:grid-cols-2">
      <AppSelect
        id="quote-treatment"
        v-model="treatmentId"
        label="Tratamiento"
        :options="treatmentOptions"
        placeholder="Elegir tratamiento"
      />
      <AppSelect
        id="quote-variant"
        v-model="variant"
        label="Variante"
        :options="variantOptions"
        placeholder="Elegir variante"
        :disabled="!treatmentId"
      />
      <AppSelect
        id="quote-professional"
        v-model="professionalId"
        label="Profesional elegible"
        :options="professionalOptions"
        :placeholder="professionalOptions.length ? 'Elegir profesional' : 'Sin profesional elegible'"
        :disabled="!professionalOptions.length"
      />
      <template v-if="isHome && sectors.length">
        <AppSelect
          id="quote-sector"
          v-model="sectorId"
          label="Sector de cobertura"
          :options="sectorOptions"
          placeholder="Elegir sector"
        />
      </template>
      <AppField
        v-if="isHome"
        id="quote-address"
        v-model="address"
        label="Dirección de atención"
        placeholder="Calle y número (sintético)"
      />
    </div>

    <p v-if="isHome" data-testid="quote-coverage-text" class="text-xs text-muted">
      Cobertura configurada: {{ catalog.homeCoverage.text }}
    </p>

    <AppChoice
      v-if="isHome"
      id="quote-coverage"
      v-model="coverageConfirmed"
      kind="checkbox"
      label="Confirmo que la dirección está dentro de la cobertura HOME"
      help="Sin confirmación no se genera una cotización válida."
    />

    <p v-if="isHome && !sectors.length" data-testid="quote-flat-note" class="text-xs text-muted">
      Sin sectores configurados: la cotización usa el precio base sin recargo.
    </p>

    <div class="mt-3 flex flex-wrap items-center gap-2">
      <AppButton data-testid="quote-generate" size="sm" @click="generate">
        Calcular cotización
      </AppButton>
      <span class="text-xs text-muted">No crea una reserva.</span>
    </div>

    <p v-if="error" data-testid="quote-error" class="mt-2 text-xs text-[var(--color-danger)]" role="alert">
      {{ error }}
    </p>

    <div v-if="snapshot" data-testid="quote-snapshot" class="mt-4 space-y-2 rounded-lg border border-line bg-canvas p-3">
      <p class="text-xs font-semibold uppercase tracking-wide text-primary">Cotización sintética guardada</p>
      <p data-testid="quote-snapshot-treatment" class="text-sm font-medium text-ink">
        {{ snapshot.treatmentName }} · {{ VARIANT_LABELS[snapshot.variant] }}
      </p>
      <dl class="grid gap-1 text-sm text-ink sm:grid-cols-2">
        <div class="flex justify-between gap-2">
          <dt class="text-muted">Precio base</dt>
          <dd data-testid="quote-base">{{ formatClp(snapshot.baseClp) }}</dd>
        </div>
        <div class="flex justify-between gap-2">
          <dt class="text-muted">Recargo sector</dt>
          <dd data-testid="quote-surcharge">{{ formatClp(snapshot.surchargeClp) }}</dd>
        </div>
        <div class="flex justify-between gap-2 font-semibold">
          <dt>Total final</dt>
          <dd data-testid="quote-total">{{ formatClp(snapshot.totalClp) }}</dd>
        </div>
        <div class="flex justify-between gap-2">
          <dt class="text-muted">Duración reservada</dt>
          <dd data-testid="quote-duration">{{ snapshot.durationMinutes }} min</dd>
        </div>
      </dl>
      <p data-testid="quote-professional-name" class="text-xs text-muted">
        Profesional: {{ snapshot.professionalName }}
      </p>
      <p v-if="snapshot.sectorDescription" data-testid="quote-sector-name" class="text-xs text-muted">
        Sector: {{ snapshot.sectorDescription }}
      </p>
      <p data-testid="quote-snapshot-total" class="text-xs text-muted">
        Snapshot estable: {{ formatClp(snapshot.totalClp) }} · {{ snapshot.durationMinutes }} min.
      </p>
      <p class="text-xs text-muted">La cotización no se convierte en reserva; eso corresponde a F-003.</p>
    </div>
    <p v-else class="mt-3 text-xs text-muted" data-testid="quote-empty">
      Genere una cotización para ver el desglose sintético.
    </p>
    <p data-testid="quote-no-booking" class="mt-2 text-xs text-muted">
      Sin reserva, pago ni agenda real en esta vista.
    </p>
  </AppCard>
</template>
