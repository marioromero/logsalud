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
import {
  REPRESENTATIVE_RELATIONSHIPS,
  TRANSACTIONAL_DETAIL,
  TRANSACTIONAL_LABEL,
  type PublicConsentReceipt,
} from "../Shared/patients";
import { createMockPatientsAdapter } from "../Patients/adapters";
import ConsentNotice from "../Patients/ConsentNotice.vue";
import { createMockAgendaAdapter } from "./appointments";
import { bookingHorizon } from "./availability";
import { isQaMode } from "../Identity/qa";
import BookingPriceBreakdown from "./BookingPriceBreakdown.vue";
import ListPager from "./ListPager.vue";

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
  (event: "booked", appointment: PublicBookingView, receipt: PublicConsentReceipt | null): void;
}>();

const adapter = createMockAgendaAdapter();
const patientsAdapter = createMockPatientsAdapter();
const qaMode = isQaMode();
const relationshipOptions = REPRESENTATIVE_RELATIONSHIPS.map((option) => ({
  value: option.value,
  label: option.label,
}));
const consent = reactive({
  care: false,
  data: false,
  marketing: false,
  representative: false,
  representativeName: "",
  representativeRelationship: "",
});
const catalog = ref<CatalogState>(readCatalogState(props.practiceId));
const today = dateKey(new Date());
const PAGE_SIZE = 5;

const selectedItemIds = ref<string[]>([]);
const variant = ref<TreatmentVariant | "">("clinic");
const professionalId = ref("");
const date = ref("");
const selectedStart = ref("");
const address = ref("");
const sectorId = ref("");
const coverageConfirmed = ref(false);
const simulateConflict = ref(false);
const slotQuery = ref("");
const slotPage = ref(1);
const submitError = ref("");
const submitted = ref(false);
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

function variantsForTreatment(treatmentIdValue: string, professionalIdValue: string): TreatmentVariant[] {
  if (!treatmentIdValue || !professionalIdValue) {
    return [];
  }
  return TREATMENT_VARIANTS.filter((item) =>
    isEligible(catalog.value, treatmentIdValue, professionalIdValue, item),
  );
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

const variantOptions = computed(() => {
  const options = allowedVariants.value.map((item) => ({
    value: item,
    label: VARIANT_LABELS[item],
  }));
  if (variant.value && !allowedVariants.value.includes(variant.value)) {
    options.push({
      value: variant.value,
      label: `${VARIANT_LABELS[variant.value]} · No disponible`,
    });
  }
  return options;
});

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

const variantModel = computed({
  get: () => variant.value,
  set: (value: string) => {
    variant.value = value === "clinic" || value === "home" ? value : "";
  },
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
    slotQuery.value = "";
    slotPage.value = 1;
  },
});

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

const slotsResult = computed(() => {
  if (
    compatibilityError.value ||
    !selectedItemIds.value.length ||
    !variant.value ||
    !professionalId.value ||
    !date.value
  ) {
    return null;
  }
  return adapter.availableSlots(
    props.practiceId,
    {
      date: date.value,
      treatmentId: selectedItemIds.value[0]!,
      items: selectedItemIds.value.map((id) => ({ treatmentId: id })),
      variant: variant.value,
      professionalId: professionalId.value,
    },
    new Date(),
  );
});
const allSlots = computed(() => (slotsResult.value?.status === "valid" ? slotsResult.value.data : []));
const slotsError = computed(() =>
  slotsResult.value && slotsResult.value.status !== "valid" ? slotsResult.value.message : "",
);

const filteredSlots = computed(() => {
  const term = slotQuery.value.trim();
  if (!term) {
    return allSlots.value;
  }
  return allSlots.value.filter((slot) => slot.start.includes(term));
});
const slotPageCount = computed(() => Math.max(1, Math.ceil(filteredSlots.value.length / PAGE_SIZE)));
const pagedSlots = computed(() =>
  filteredSlots.value.slice((slotPage.value - 1) * PAGE_SIZE, slotPage.value * PAGE_SIZE),
);

function tomorrowKey(): string {
  const base = new Date(`${today}T12:00:00`);
  base.setDate(base.getDate() + 1);
  return dateKey(base);
}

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
  const activeTreatments = catalog.value.treatments.filter((treatment) => treatment.active);
  const first = activeTreatments.find((treatment) =>
    TREATMENT_VARIANTS.some((item) =>
      activeProfessionals().some((person) =>
        isEligible(catalog.value, treatment.id, person.id, item),
      ),
    ),
  );
  if (first) {
    selectedItemIds.value = [first.id];
    const firstVariant =
      TREATMENT_VARIANTS.find((item) =>
        activeProfessionals().some((person) =>
          isEligible(catalog.value, first.id, person.id, item),
        ),
      ) ?? "clinic";
    variant.value = firstVariant;
    const firstProfessional = activeProfessionals().find((person) =>
      isEligible(catalog.value, first.id, person.id, firstVariant),
    );
    professionalId.value = firstProfessional?.id ?? "";
  }
  if (!date.value) {
    const initial = tomorrowKey();
    date.value = initial >= today && (!maxDate.value || initial <= maxDate.value) ? initial : today;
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
    initialize();
  },
);

watch(variant, () => {
  sectorId.value = "";
  coverageConfirmed.value = false;
  submitError.value = "";
  const people = candidatesFor(selectedItemIds.value, variant.value);
  if (!people.some((person) => person.id === professionalId.value)) {
    professionalId.value = people[0]?.id ?? "";
  }
  slotPage.value = 1;
});

watch(professionalId, () => {
  slotPage.value = 1;
  clampDate();
});

watch(date, () => {
  slotPage.value = 1;
});

watch(slotQuery, () => {
  slotPage.value = 1;
});
watch(slotPageCount, (count) => {
  if (slotPage.value > count) {
    slotPage.value = count;
  }
});
watch(filteredSlots, () => {
  if (slotPage.value > slotPageCount.value) {
    slotPage.value = slotPageCount.value;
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
    consent: {
      care: consent.care,
      data: consent.data,
      marketing: consent.marketing,
      declarant: consent.representative ? "representative" : "patient",
      representativeName: consent.representativeName,
      representativeRelationship: consent.representativeRelationship,
    },
    simulateConflict: qaMode && simulateConflict.value,
  };
  const result = adapter.book(props.practiceId, input, new Date());
  if (result.status !== "valid") {
    submitError.value = result.message;
    return;
  }
  const consentResult = patientsAdapter.recordPublicConsent(props.practiceId, result.data.id, {
    patientName: result.data.patient.givenName,
    care: consent.care,
    data: consent.data,
    marketing: consent.marketing,
    declarant: consent.representative ? "representative" : "patient",
    representativeName: consent.representativeName,
    representativeRelationship: consent.representativeRelationship,
  });
  if (consentResult.status !== "valid") {
    submitError.value = consentResult.message;
    return;
  }
  submitted.value = true;
  simulateConflict.value = false;
  selectedStart.value = "";
  emit("booked", result.data, consentResult.data);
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
    <div class="grid gap-3 sm:grid-cols-2">
      <AppAutocomplete
        id="booking-treatment"
        v-model="treatmentSelection"
        label="Tratamientos"
        :options="treatmentOptions"
        :multiple="true"
        placeholder="Buscar tratamiento"
      />
      <AppSelect
        id="booking-variant"
        v-model="variantModel"
        label="Modalidad"
        :options="variantOptions"
        placeholder="Seleccionar modalidad"
        required
      />
      <AppSelect
        id="booking-professional"
        v-model="professionalId"
        label="Profesional"
        :options="professionalOptions"
        placeholder="Seleccionar profesional"
        required
      />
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
    </div>

    <p
      v-if="compatibilityError"
      data-testid="booking-incompatibility"
      role="alert"
      class="text-xs text-[var(--color-danger)]"
    >
      {{ compatibilityError }}
    </p>

    <p v-if="durationMinutes" class="text-xs text-muted">
      Duración <span data-testid="booking-duration">{{ durationMinutes }} min</span>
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

    <div class="grid gap-2">
      <div class="flex flex-wrap items-end justify-between gap-2">
        <p class="text-sm font-semibold text-ink">Horarios disponibles</p>
        <label class="text-xs text-muted">
          Buscar hora
          <input
            v-model="slotQuery"
            data-testid="booking-slot-search"
            type="search"
            inputmode="search"
            placeholder="Ej. 09:00"
            class="field mt-1"
          />
        </label>
      </div>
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
        v-else-if="slotsResult && slotsResult.status === 'valid' && filteredSlots.length === 0"
        data-testid="booking-no-slots"
        class="rounded-lg border border-line bg-canvas p-3 text-xs text-muted"
      >
        No hay horarios disponibles.
      </p>
      <div v-if="pagedSlots.length" class="grid grid-cols-3 gap-2 sm:grid-cols-5">
        <button
          v-for="slot in pagedSlots"
          :key="slot.date + 'T' + slot.start"
          type="button"
          :data-testid="'booking-slot-' + slot.date + 'T' + slot.start"
          :aria-pressed="selectedStart === slot.start"
          class="rounded-lg border px-2 py-2 text-sm font-medium transition"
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
      <ListPager
        v-if="filteredSlots.length > 0"
        prefix="booking-slots"
        :page="slotPage"
        :page-count="slotPageCount"
        :total="filteredSlots.length"
        :page-size="PAGE_SIZE"
        label="horarios"
        @update:page="slotPage = $event"
      />
    </div>

    <div class="grid gap-3 sm:grid-cols-2">
      <AppField
        id="booking-given-name"
        v-model="patient.givenName"
        label="Nombre o nombre de pila"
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

    <section
      data-testid="booking-consent"
      class="grid gap-3 rounded-lg border border-line bg-canvas p-3"
    >
      <ConsentNotice id="booking-privacy" />
      <p data-testid="booking-transactional-note" class="text-xs text-muted">
        <span class="font-medium text-ink">{{ TRANSACTIONAL_LABEL }}.</span>
        {{ TRANSACTIONAL_DETAIL }}
      </p>
      <div class="grid gap-2">
        <AppChoice
          id="booking-consent-care"
          v-model="consent.care"
          label="Consentimiento para la atención (necesario)"
          help="Acepto la atención y sus condiciones."
        />
        <AppChoice
          id="booking-consent-data"
          v-model="consent.data"
          label="Tratamiento de datos personales (necesario)"
          help="Acepto el tratamiento de mis datos para gestionar la reserva y la atención."
        />
        <AppChoice
          id="booking-consent-marketing"
          v-model="consent.marketing"
          label="Comunicaciones de marketing (opcional)"
          help="Opcional; rechazarlo no impide reservar ni recibir atención."
        />
        <AppChoice
          id="booking-consent-representative"
          v-model="consent.representative"
          label="Declaro en calidad de representante autorizado/a"
          help="Marca solo si declaras por otra persona."
        />
      </div>
      <div v-if="consent.representative" class="grid gap-3 sm:grid-cols-2">
        <AppField
          id="booking-representative-name"
          v-model="consent.representativeName"
          label="Nombre de la persona representante"
          required
        />
        <AppSelect
          id="booking-representative-relationship"
          v-model="consent.representativeRelationship"
          label="Vínculo o autoridad"
          :options="relationshipOptions"
          placeholder="Seleccionar vínculo"
          required
        />
      </div>
      <p data-testid="booking-consent-note" class="text-xs text-muted">
        Cada decisión se registra por separado con la versión del aviso.
      </p>
    </section>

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
    <p v-if="submitted" data-testid="booking-submit-feedback" class="text-xs text-primary" role="status">
      Reserva procesada correctamente.
    </p>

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
