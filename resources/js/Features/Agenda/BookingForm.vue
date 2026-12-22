<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppAutocomplete from "../../Components/AppAutocomplete.vue";
import AppButton from "../../Components/AppButton.vue";
import AppChoice from "../../Components/AppChoice.vue";
import AppField from "../../Components/AppField.vue";
import AppSelect from "../../Components/AppSelect.vue";
import { formatClp } from "../../Composables/formatClp";
import { dateKey } from "../../Data/agenda";
import { readCatalogState } from "../Catalog/storage";
import {
  TREATMENT_VARIANTS,
  VARIANT_LABELS,
  isEligible,
  type CatalogState,
  type Treatment,
  type TreatmentVariant,
} from "../Shared/catalog";
import type { BookingInput, BookingPatientInput, PublicBookingView } from "../Shared/agenda";
import type { BookingConsentIssue } from "../Shared/patients";
import { createMockPatientsAdapter } from "../Patients/adapters";
import ConsentNotice from "../Patients/ConsentNotice.vue";
import { createMockAgendaAdapter } from "./appointments";
import { bookingHorizon } from "./availability";
import { isQaMode } from "../Identity/qa";
import { useIdentityPreview } from "../Identity/useIdentityPreview";
import BookingPriceBreakdown from "./BookingPriceBreakdown.vue";

const props = withDefaults(
  defineProps<{
    practiceId: string;
    mode?: "public";
    initialPatient?: BookingPatientInput;
  }>(),
  {
    mode: "public",
    initialPatient: undefined,
  },
);

const emit = defineEmits<{
  (event: "booked", appointment: PublicBookingView, consent: BookingConsentIssue | null): void;
}>();

const adapter = createMockAgendaAdapter();
const patientsAdapter = createMockPatientsAdapter();
const preview = useIdentityPreview();
const practiceName = computed(() => preview.activePractice.value.displayName);
const qaMode = isQaMode();
const catalog = ref<CatalogState>(readCatalogState(props.practiceId));
const today = dateKey(new Date());

const selectedItemIds = ref<string[]>([]);
const variant = ref<TreatmentVariant | "">("");
const professionalId = ref("");
const date = ref("");
const selectedStart = ref("");
const address = ref("");
const sectorId = ref("");
const coverageConfirmed = ref(false);
const simulateConflict = ref(false);
const submitError = ref("");
const simulateConsentFailure = ref(false);
const breakdownOpen = ref(false);
const patient = reactive({ givenName: "", rut: "", email: "", phone: "" });

function activeProfessionals() {
  return catalog.value.professionals.filter((item) => item.active && !item.deleted);
}

function candidatesFor(items: string[], selectedVariant: TreatmentVariant | "") {
  if (!items.length || !selectedVariant) {
    return [];
  }
  return activeProfessionals().filter((person) =>
    items.every((id) => isEligible(catalog.value, id, person.id, selectedVariant)),
  );
}

function allowedVariantsFor(items: string[]): TreatmentVariant[] {
  if (!items.length) {
    return [];
  }
  return TREATMENT_VARIANTS.filter((item) => candidatesFor(items, item).length > 0);
}

function treatmentDurationLabel(treatment: Treatment): string {
  if (variant.value) {
    const candidateProfessionals = activeProfessionals();
    const eligible = candidateProfessionals.find((person) =>
      isEligible(catalog.value, treatment.id, person.id, variant.value as TreatmentVariant),
    );
    if (eligible) {
      return `${treatment.name} - ${treatment[variant.value].durationMinutes} min`;
    }
  }
  const variants = TREATMENT_VARIANTS.filter((item) =>
    activeProfessionals().some((person) => isEligible(catalog.value, treatment.id, person.id, item)),
  );
  if (!variants.length) {
    return treatment.name;
  }
  const durations = variants.map((item) => ({
    variant: item,
    duration: treatment[item].durationMinutes,
  }));
  const first = durations[0]!.duration;
  if (durations.length === 1 || durations.every((item) => item.duration === first)) {
    return `${treatment.name} - ${first} min`;
  }
  return (
    `${treatment.name} - ` +
    durations
      .map((item) => `${VARIANT_LABELS[item.variant]} ${item.duration} min`)
      .join(" / ")
  );
}

const treatmentOptions = computed(() => {
  const selected = new Set(selectedItemIds.value);
  const options: { value: string; label: string }[] = [];
  for (const treatment of catalog.value.treatments) {
    if (!treatment.active) {
      continue;
    }
    const eligible = variant.value
      ? candidatesFor([...selectedItemIds.value, treatment.id], variant.value).length > 0
      : allowedVariantsFor([...selectedItemIds.value, treatment.id]).length > 0;
    if (eligible || selected.has(treatment.id)) {
      options.push({ value: treatment.id, label: treatmentDurationLabel(treatment) });
    }
  }
  return options;
});

const allowedVariants = computed(() => allowedVariantsFor(selectedItemIds.value));

const variantOptions = computed(() =>
  allowedVariants.value.map((item) => ({
    value: item,
    label: VARIANT_LABELS[item],
  })),
);

const professionalOptions = computed(() => {
  const candidates = candidatesFor(selectedItemIds.value, variant.value);
  const options = candidates.map((person) => ({
    value: person.id,
    label: person.name,
  }));
  if (professionalId.value && !candidates.some((person) => person.id === professionalId.value)) {
    const current = activeProfessionals().find((person) => person.id === professionalId.value);
    if (current) {
      options.push({ value: current.id, label: `${current.name} · No disponible` });
    }
  }
  return options;
});

const professionalSelection = computed<string[]>({
  get: () => (professionalId.value ? [professionalId.value] : []),
  set: (ids) => {
    professionalId.value = ids[0] ?? "";
  },
});

const incompatibleTreatmentIds = computed(() => {
  const selectedVariant = variant.value;
  const selectedProfessional = professionalId.value;
  if (!selectedProfessional || !selectedVariant) {
    return [];
  }
  return selectedItemIds.value.filter(
    (id) => !isEligible(catalog.value, id, selectedProfessional, selectedVariant),
  );
});

const compatibilityError = computed(() => {
  if (!selectedItemIds.value.length) {
    return "";
  }
  if (variant.value && !allowedVariants.value.includes(variant.value)) {
    return "La modalidad seleccionada no es compatible con los tratamientos elegidos.";
  }
  if (professionalId.value && incompatibleTreatmentIds.value.length) {
    const names = incompatibleTreatmentIds.value
      .map((id) => catalog.value.treatments.find((item) => item.id === id)?.name ?? id)
      .join(", ");
    return `Revisa: ${names}. El profesional seleccionado no es compatible con la modalidad y los tratamientos.`;
  }
  return "";
});

const treatmentSelection = computed<string[]>({
  get: () => selectedItemIds.value,
  set: (ids) => {
    const unique = [...new Set(ids)];
    if (unique.join("|") === selectedItemIds.value.join("|")) {
      return;
    }
    selectedItemIds.value = unique;
    submitError.value = "";
  },
});

function setVariant(value: string | boolean): void {
  const next = value === "clinic" || value === "home" ? value : "";
  if (next && !allowedVariants.value.includes(next)) {
    return;
  }
  variant.value = next;
}

function syncAutoSelections(): void {
  const variants = allowedVariants.value;
  if (!variant.value && variants.length === 1) {
    variant.value = variants[0]!;
  }
  const candidates = candidatesFor(selectedItemIds.value, variant.value);
  if (!professionalId.value && candidates.length === 1) {
    professionalId.value = candidates[0]!.id;
  }
}

const sectors = computed(() => catalog.value.homeCoverage.sectors);
const sectorOptions = computed(() => [
  ...sectors.value.map((sector) => ({
    value: sector.id,
    label: `${sector.description} (+${formatClp(sector.surchargeClp)})`,
  })),
  { value: "outside", label: "Fuera de cobertura" },
]);

const horizon = computed(() =>
  professionalId.value ? bookingHorizon(props.practiceId, professionalId.value, today) : "",
);
const maxDate = computed(() => horizon.value || today);

const durationMinutes = computed(() => {
  if (!variant.value || !professionalId.value || !selectedItemIds.value.length) {
    return 0;
  }
  let total = 0;
  for (const id of selectedItemIds.value) {
    if (!isEligible(catalog.value, id, professionalId.value, variant.value)) {
      return 0;
    }
    const treatment = catalog.value.treatments.find((item) => item.id === id);
    if (!treatment) {
      return 0;
    }
    total += treatment[variant.value].durationMinutes;
  }
  return total;
});

const quoteResult = computed(() => {
  if (
    compatibilityError.value ||
    !selectedItemIds.value.length ||
    !variant.value ||
    !professionalId.value
  ) {
    return null;
  }
  return adapter.quote(props.practiceId, {
    treatmentId: selectedItemIds.value[0]!,
    items: selectedItemIds.value.map((id) => ({ treatmentId: id })),
    variant: variant.value,
    professionalId: professionalId.value,
    sectorId: variant.value === "home" ? sectorId.value : "",
    address: variant.value === "home" ? address.value : "",
    coverageConfirmed: variant.value === "home" ? coverageConfirmed.value : true,
  });
});
const quote = computed(() =>
  quoteResult.value?.status === "valid" ? quoteResult.value.data : null,
);
const quoteError = computed(() => {
  if (variant.value !== "home" || !quoteResult.value || quoteResult.value.status === "valid") {
    return "";
  }
  if (address.value.trim().length === 0 && !coverageConfirmed.value && !sectorId.value) {
    return "";
  }
  return quoteResult.value.message;
});

const hasPrerequisites = computed(
  () =>
    !compatibilityError.value &&
    selectedItemIds.value.length > 0 &&
    Boolean(variant.value) &&
    Boolean(professionalId.value),
);

const slotsResult = computed(() => {
  if (!hasPrerequisites.value || !date.value) {
    return null;
  }
  return adapter.availableSlots(
    props.practiceId,
    {
      date: date.value,
      treatmentId: selectedItemIds.value[0]!,
      items: selectedItemIds.value.map((id) => ({ treatmentId: id })),
      variant: variant.value as TreatmentVariant,
      professionalId: professionalId.value,
    },
    new Date(),
  );
});
const allSlots = computed(() => {
  if (slotsResult.value?.status !== "valid") {
    return [];
  }
  return [...slotsResult.value.data].sort((a, b) => a.start.localeCompare(b.start));
});
const morningSlots = computed(() => allSlots.value.filter((slot) => slot.start < "12:00"));
const afternoonSlots = computed(() => allSlots.value.filter((slot) => slot.start >= "12:00"));
const slotsError = computed(() =>
  slotsResult.value && slotsResult.value.status !== "valid" ? slotsResult.value.message : "",
);
const slotsHint = computed(() => {
  if (compatibilityError.value) {
    return "";
  }
  if (!selectedItemIds.value.length) {
    return "Selecciona un tratamiento.";
  }
  if (!variant.value) {
    return "Selecciona una modalidad.";
  }
  if (!professionalId.value) {
    return "Selecciona un profesional.";
  }
  return "";
});

function clampDate(): void {
  if (!date.value || date.value < today) {
    date.value = today;
  }
  if (maxDate.value && date.value > maxDate.value) {
    date.value = maxDate.value;
  }
}

function initialize(): void {
  catalog.value = readCatalogState(props.practiceId);
  if (props.initialPatient) {
    patient.givenName = props.initialPatient.givenName;
    patient.rut = props.initialPatient.rut;
    patient.email = props.initialPatient.email;
    patient.phone = props.initialPatient.phone;
  }
  const eligibleTreatments = catalog.value.treatments.filter(
    (treatment) => treatment.active && allowedVariantsFor([treatment.id]).length > 0,
  );
  if (eligibleTreatments.length === 1) {
    selectedItemIds.value = [eligibleTreatments[0]!.id];
  }
  syncAutoSelections();
  if (!date.value) {
    date.value = today;
  }
  clampDate();
}

initialize();

watch(
  () => props.practiceId,
  () => {
    selectedItemIds.value = [];
    variant.value = "";
    professionalId.value = "";
    date.value = "";
    selectedStart.value = "";
    address.value = "";
    sectorId.value = "";
    coverageConfirmed.value = false;
    submitError.value = "";
    initialize();
  },
);

watch([selectedItemIds, variant], () => {
  syncAutoSelections();
});

watch(variant, () => {
  sectorId.value = "";
  coverageConfirmed.value = false;
  submitError.value = "";
});

watch(professionalId, () => {
  clampDate();
});

watch(slotsResult, (result) => {
  if (!result || result.status !== "valid") {
    selectedStart.value = "";
    return;
  }
  if (
    selectedStart.value &&
    !result.data.some((slot) => slot.date === date.value && slot.start === selectedStart.value)
  ) {
    selectedStart.value = "";
  }
});

function submit(): void {
  submitError.value = "";
  if (!selectedItemIds.value.length || !variant.value || !professionalId.value) {
    submitError.value = "Selecciona tratamiento, modalidad y profesional.";
    return;
  }
  if (compatibilityError.value) {
    submitError.value = compatibilityError.value;
    return;
  }
  if (!date.value) {
    submitError.value = "Selecciona una fecha.";
    return;
  }
  if (!selectedStart.value) {
    submitError.value = "Selecciona un horario disponible.";
    return;
  }
  const input: BookingInput = {
    treatmentId: selectedItemIds.value[0]!,
    items: selectedItemIds.value.map((id) => ({ treatmentId: id })),
    variant: variant.value,
    professionalId: professionalId.value,
    date: date.value,
    start: selectedStart.value,
    sectorId: variant.value === "home" ? sectorId.value : "",
    address: variant.value === "home" ? address.value : "",
    coverageConfirmed: variant.value === "home" ? coverageConfirmed.value : true,
    patient: { ...patient },
    simulateConflict: qaMode && simulateConflict.value,
  };
  const result = adapter.book(props.practiceId, input, new Date());
  if (result.status !== "valid") {
    submitError.value = result.message;
    return;
  }
  const consentResult = patientsAdapter.createBookingConsentRequest(
    props.practiceId,
    {
      id: result.data.id,
      privateToken: result.data.privateToken,
      professionalId: result.data.professionalId,
      patient: result.data.patient,
    },
    { simulateFailure: qaMode && simulateConsentFailure.value },
  );
  simulateConflict.value = false;
  simulateConsentFailure.value = false;
  selectedStart.value = "";
  emit(
    "booked",
    result.data,
    consentResult.status === "valid" ? consentResult.data : null,
  );
}
</script>

<template>
  <form
    data-testid="booking-form"
    class="grid gap-4 text-sm"
    autocomplete="off"
    novalidate
    @submit.prevent="submit"
  >
    <AppAutocomplete
      id="booking-treatment"
      v-model="treatmentSelection"
      label="Tratamientos"
      :options="treatmentOptions"
      :multiple="true"
      placeholder="Buscar tratamiento"
    />

    <fieldset data-testid="booking-variant" class="grid min-w-0 gap-1.5">
      <legend class="text-sm font-medium text-ink">Modalidad</legend>
      <div v-if="variantOptions.length" class="grid grid-cols-2 gap-2">
        <AppChoice
          v-for="option in variantOptions"
          :id="'booking-variant-' + option.value"
          :key="option.value"
          kind="radio"
          variant="segmented"
          name="booking-variant"
          :value="option.value"
          :model-value="variant"
          :label="option.label"
          @update:model-value="setVariant"
        />
      </div>
      <p
        v-else-if="selectedItemIds.length"
        data-testid="booking-no-modalities"
        class="text-xs text-muted"
      >
        Sin modalidades disponibles.
      </p>
    </fieldset>

    <AppAutocomplete
      id="booking-professional"
      v-model="professionalSelection"
      label="Profesional"
      :options="professionalOptions"
      :multiple="false"
      placeholder="Buscar profesional"
    />

    <p
      v-if="compatibilityError"
      data-testid="booking-incompatibility"
      role="alert"
      class="text-xs text-[var(--color-danger)]"
    >
      {{ compatibilityError }}
    </p>

    <div
      v-if="variant === 'home'"
      data-testid="booking-home-fields"
      class="grid gap-3 rounded-lg border border-line bg-canvas p-3"
    >
      <p class="text-sm font-semibold text-ink">Información domiciliaria</p>
      <AppField id="booking-address" v-model="address" label="Dirección" required />
      <AppSelect
        v-if="sectors.length > 0"
        id="booking-sector"
        v-model="sectorId"
        label="Sector"
        :options="sectorOptions"
        placeholder="Seleccionar sector"
        required
      />
      <p v-else data-testid="booking-flat-note" class="text-xs text-muted">Sin recargos por sector.</p>
      <label class="flex items-start gap-2 text-sm text-ink">
        <input
          id="booking-coverage-confirm"
          v-model="coverageConfirmed"
          data-testid="booking-coverage-confirm"
          type="checkbox"
          class="mt-0.5 size-4 accent-[var(--ls-brand-primary)]"
        />
        <span>Dirección dentro de la cobertura.</span>
      </label>
      <AppAlert
        v-if="quoteError"
        data-testid="booking-quote-error"
        title="Cobertura no confirmada"
        tone="warning"
        role="alert"
      >
        {{ quoteError }}
      </AppAlert>
    </div>

    <label class="block text-sm font-medium text-ink">
      Fecha
      <input
        id="booking-date"
        v-model="date"
        data-testid="booking-date"
        type="date"
        required
        :min="today"
        :max="maxDate"
        class="field mt-1.5"
        @change="clampDate"
      />
    </label>

    <section data-testid="booking-slots" class="grid gap-2">
      <h2 class="text-sm font-semibold text-ink">Horarios disponibles</h2>
      <AppAlert
        v-if="slotsError"
        data-testid="booking-slots-error"
        title="No se pudieron cargar horarios"
        tone="danger"
        role="alert"
      >
        {{ slotsError }}
      </AppAlert>
      <p
        v-else-if="slotsHint"
        data-testid="booking-slots-hint"
        class="rounded-lg border border-line bg-canvas p-3 text-xs text-muted"
      >
        {{ slotsHint }}
      </p>
      <p
        v-else-if="slotsResult && slotsResult.status === 'valid' && allSlots.length === 0"
        data-testid="booking-no-slots"
        class="rounded-lg border border-line bg-canvas p-3 text-xs text-muted"
      >
        No hay horarios disponibles.
      </p>
      <fieldset v-if="morningSlots.length" class="grid min-w-0 gap-2">
        <legend class="text-xs font-medium text-muted">Mañana</legend>
        <div class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
          <button
            v-for="slot in morningSlots"
            :key="slot.date + 'T' + slot.start"
            type="button"
            :data-testid="'booking-slot-' + slot.date + 'T' + slot.start"
            :aria-pressed="selectedStart === slot.start"
            class="rounded-lg border px-2 py-2 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ls-focus)]"
            :class="
              selectedStart === slot.start
                ? 'border-transparent bg-brand text-[var(--ls-primary-ink)]'
                : 'border-line bg-surface text-ink hover:tint-primary'
            "
            @click="selectedStart = slot.start"
          >
            {{ slot.start }}
          </button>
        </div>
      </fieldset>
      <fieldset v-if="afternoonSlots.length" class="grid min-w-0 gap-2">
        <legend class="text-xs font-medium text-muted">Tarde</legend>
        <div class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
          <button
            v-for="slot in afternoonSlots"
            :key="slot.date + 'T' + slot.start"
            type="button"
            :data-testid="'booking-slot-' + slot.date + 'T' + slot.start"
            :aria-pressed="selectedStart === slot.start"
            class="rounded-lg border px-2 py-2 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ls-focus)]"
            :class="
              selectedStart === slot.start
                ? 'border-transparent bg-brand text-[var(--ls-primary-ink)]'
                : 'border-line bg-surface text-ink hover:tint-primary'
            "
            @click="selectedStart = slot.start"
          >
            {{ slot.start }}
          </button>
        </div>
      </fieldset>
    </section>

    <p v-if="durationMinutes" class="text-xs text-muted">
      Duración <span data-testid="booking-duration">{{ durationMinutes }} min</span>
    </p>

    <div v-if="quote" data-testid="booking-quote" class="grid gap-2">
      <BookingPriceBreakdown
        v-model:open="breakdownOpen"
        prefix="booking"
        audience="patient"
        :items="quote.items"
        :total-clp="quote.totalClp"
        :subtotal-clp="quote.subtotalClp"
        :surcharge-clp="quote.surchargeClp"
        :sector-description="quote.sectorDescription"
        :show-surcharge="quote.variant === 'home'"
        total-test-id="booking-total"
        base-test-id="booking-base"
        surcharge-test-id="booking-surcharge"
      />
    </div>

    <section
      data-testid="booking-consent"
      class="grid gap-3 rounded-lg border border-line bg-canvas p-3"
    >
      <h2 class="text-sm font-semibold text-ink">Tus datos</h2>
      <ConsentNotice id="booking-privacy" :practice-name="practiceName" />
      <div class="grid gap-3 sm:grid-cols-2">
        <AppField
          id="booking-given-name"
          v-model="patient.givenName"
          label="Nombre"
          required
          autocomplete="given-name"
        />
        <AppField
          id="booking-rut"
          v-model="patient.rut"
          label="RUT"
          required
        />
        <AppField
          id="booking-email"
          v-model="patient.email"
          label="Correo electrónico"
          type="email"
          required
          autocomplete="email"
        />
        <AppField
          id="booking-phone"
          v-model="patient.phone"
          label="Teléfono"
          type="tel"
          required
          autocomplete="tel"
        />
      </div>
    </section>

    <label
      v-if="qaMode"
      class="flex items-start gap-2 rounded-lg border border-line p-3 text-xs text-ink"
    >
      <input
        v-model="simulateConsentFailure"
        data-testid="booking-consent-simulate-failure"
        type="checkbox"
        class="mt-0.5 size-4 accent-[var(--ls-brand-primary)]"
      />
      <span>Simular fallo de envío del enlace de consentimiento (QA)</span>
    </label>

    <label
      v-if="qaMode"
      class="flex items-start gap-2 rounded-lg border border-line p-3 text-xs text-ink"
    >
      <input
        v-model="simulateConflict"
        data-testid="booking-simulate-conflict"
        type="checkbox"
        class="mt-0.5 size-4 accent-[var(--ls-brand-primary)]"
      />
      <span>Simular conflicto de horario (QA)</span>
    </label>

    <AppAlert v-if="submitError" data-testid="booking-error" title="No se pudo confirmar la reserva" tone="danger" role="alert">
      {{ submitError }}
    </AppAlert>
    <div class="flex flex-wrap items-center gap-2">
      <AppButton data-testid="booking-submit" type="submit" :loading="false">
        Confirmar reserva
      </AppButton>
    </div>
  </form>
</template>

<style scoped>
.field {
  display: block;
  width: 100%;
  min-width: 0;
  border-radius: 0.5rem;
  border: 1px solid var(--color-line);
  background: var(--color-surface);
  color: var(--color-ink);
  padding: 0.5rem 0.65rem;
  font-size: 0.875rem;
}
</style>
