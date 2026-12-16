<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppChoice from "../../Components/AppChoice.vue";
import AppField from "../../Components/AppField.vue";
import AppSelect from "../../Components/AppSelect.vue";
import { formatClp } from "../../Composables/formatClp";
import { dateKey } from "../../Data/agenda";
import { readCatalogState } from "../Catalog/storage";
import { assignedProfessionals, VARIANT_LABELS, type CatalogState, type TreatmentVariant } from "../Shared/catalog";
import { isValidTime, type Appointment, type BookingInput, type BookingPatientInput } from "../Shared/agenda";
import type { MockSession } from "../Shared/identity";
import {
  REPRESENTATIVE_RELATIONSHIPS,
  TRANSACTIONAL_DETAIL,
  TRANSACTIONAL_LABEL,
  type PublicConsentReceipt,
} from "../Shared/patients";
import { createMockPatientsAdapter } from "../Patients/adapters";
import ConsentNotice from "../Patients/ConsentNotice.vue";
import { createMockAgendaAdapter } from "./appointments";
import { isQaMode } from "../Identity/qa";
import { agendaSettingsFor, minutes, ownProfile, time } from "./blocks";
import { bookingHorizon } from "./availability";
import { rangesFor, readWeek } from "./weekly";
import ListPager from "./ListPager.vue";

const props = withDefaults(
  defineProps<{
    practiceId: string;
    mode?: "public" | "staff";
    session?: MockSession;
    initialDate?: string;
    initialStart?: string;
    initialPatient?: BookingPatientInput;
    patientLocked?: boolean;
  }>(),
  {
    mode: "public",
    session: undefined,
    initialDate: "",
    initialStart: "",
    initialPatient: undefined,
    patientLocked: false,
  },
);

const emit = defineEmits<{
  (event: "booked", appointment: Appointment, receipt: PublicConsentReceipt | null): void;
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

const ownProfessionalId = computed(() => {
  if (props.mode !== "staff" || !props.session) {
    return "";
  }
  return ownProfile(props.session) ?? "";
});

const treatmentId = ref("");
const variant = ref<TreatmentVariant | "">("");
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
const patient = reactive({ givenName: "", rut: "", email: "", phone: "" });
const suggestionsOpen = ref(false);
const activeSuggestion = ref(-1);

const variantModel = computed({
  get: () => variant.value,
  set: (value: string) => {
    variant.value = value === "clinic" || value === "home" ? value : "";
  },
});

function professionalsFor(treatment: string, selected: TreatmentVariant | "") {
  if (!treatment || !selected) {
    return [];
  }
  const list = assignedProfessionals(catalog.value, treatment, selected);
  if (props.mode === "staff") {
    return list.filter((person) => person.id === ownProfessionalId.value);
  }
  return list;
}

function variantsFor(treatment: string): TreatmentVariant[] {
  if (!treatment) {
    return [];
  }
  return (["clinic", "home"] as const).filter((item) => professionalsFor(treatment, item).length > 0);
}

const treatmentOptions = computed(() =>
  catalog.value.treatments
    .filter((treatment) => treatment.active && variantsFor(treatment.id).length > 0)
    .map((treatment) => ({ value: treatment.id, label: treatment.name })),
);

const variantOptions = computed(() =>
  variantsFor(treatmentId.value).map((value) => ({ value, label: VARIANT_LABELS[value] })),
);

const professionalOptions = computed(() =>
  professionalsFor(treatmentId.value, variant.value).map((person) => ({
    value: person.id,
    label: person.name,
  })),
);

const selectedTreatment = computed(() =>
  catalog.value.treatments.find((item) => item.id === treatmentId.value) ?? null,
);

const selectedVariantConfig = computed(() => {
  if (!selectedTreatment.value || !variant.value) {
    return null;
  }
  return selectedTreatment.value[variant.value];
});

const durationMinutes = computed(() => selectedVariantConfig.value?.durationMinutes ?? 0);
const sectors = computed(() => catalog.value.homeCoverage.sectors);
const sectorOptions = computed(() => [
  ...sectors.value.map((sector) => ({
    value: sector.id,
    label: `${sector.description} (+${formatClp(sector.surchargeClp)})`,
  })),
  { value: "outside", label: "Mi dirección está fuera de cobertura" },
]);

const horizon = computed(() =>
  professionalId.value ? bookingHorizon(props.practiceId, professionalId.value, today) : "",
);
const maxDate = computed(() => horizon.value || today);
const startInterval = computed(() => agendaSettingsFor(props.practiceId).startIntervalMinutes);

function tenMinuteCandidates(): string[] {
  if (props.mode !== "staff" || !date.value || !professionalId.value) {
    return [];
  }
  const ranges = rangesFor(readWeek(props.practiceId, professionalId.value), date.value);
  const result: string[] = [];
  for (const range of ranges) {
    for (let minute = Math.ceil(range.start / 10) * 10; minute <= range.end; minute += 10) {
      if (minute + durationMinutes.value <= range.end || durationMinutes.value === 0) {
        result.push(time(minute));
      }
    }
  }
  return [...new Set(result)];
}

const staffSuggestions = computed(() => {
  if (props.mode !== "staff") {
    return [];
  }
  const candidates = tenMinuteCandidates();
  const raw = selectedStart.value.trim();
  if (raw && !isValidTime(raw) && /^\d{1,2}:?\d{0,2}$/.test(raw)) {
    const compact = raw.replace(":", "");
    return candidates
      .filter((item) => item.startsWith(raw) || item.replace(":", "").startsWith(compact))
      .slice(0, 12);
  }
  const anchor = isValidTime(raw)
    ? minutes(raw)
    : isValidTime(props.initialStart)
      ? minutes(props.initialStart)
      : candidates.length
        ? minutes(candidates[0])
        : 0;
  return candidates
    .filter((item) => {
      const value = minutes(item);
      return value >= anchor - 20 && value <= anchor + 90;
    })
    .slice(0, 12);
});

const staffEndTime = computed(() => {
  if (props.mode !== "staff" || !isValidTime(selectedStart.value) || durationMinutes.value <= 0) {
    return "";
  }
  const end = minutes(selectedStart.value) + durationMinutes.value;
  return end <= 1440 ? time(end) : "";
});

const activeSuggestionId = computed(() =>
  activeSuggestion.value >= 0 ? `staff-time-option-${activeSuggestion.value}` : undefined,
);

function onTimeInput(): void {
  suggestionsOpen.value = true;
  activeSuggestion.value = -1;
  submitError.value = "";
}

function chooseSuggestion(value: string): void {
  selectedStart.value = value;
  suggestionsOpen.value = false;
  activeSuggestion.value = -1;
  submitError.value = "";
}

function onTimeKeydown(event: KeyboardEvent): void {
  if (!staffSuggestions.value.length) {
    return;
  }
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    suggestionsOpen.value = true;
    if (event.key === "ArrowDown") {
      activeSuggestion.value =
        activeSuggestion.value < staffSuggestions.value.length - 1
          ? activeSuggestion.value + 1
          : 0;
    } else {
      activeSuggestion.value =
        activeSuggestion.value > 0
          ? activeSuggestion.value - 1
          : staffSuggestions.value.length - 1;
    }
    return;
  }
  if (event.key === "Enter" && suggestionsOpen.value && activeSuggestion.value >= 0) {
    event.preventDefault();
    chooseSuggestion(staffSuggestions.value[activeSuggestion.value]!);
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    suggestionsOpen.value = false;
    activeSuggestion.value = -1;
  }
}

const quoteResult = computed(() => {
  if (!treatmentId.value || !variant.value || !professionalId.value) {
    return null;
  }
  return adapter.quote(props.practiceId, {
    treatmentId: treatmentId.value,
    variant: variant.value,
    professionalId: professionalId.value,
    sectorId: variant.value === "home" ? sectorId.value : "",
    address: variant.value === "home" ? address.value : "",
    coverageConfirmed: variant.value === "home" ? coverageConfirmed.value : true,
  });
});

const quote = computed(() => (quoteResult.value?.status === "valid" ? quoteResult.value.data : null));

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
  if (!treatmentId.value || !variant.value || !professionalId.value || !date.value) {
    return null;
  }
  return adapter.availableSlots(
    props.practiceId,
    {
      date: date.value,
      treatmentId: treatmentId.value,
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

function resetVariantAndProfessional(): void {
  const variants = variantsFor(treatmentId.value);
  if (!variant.value || !variants.includes(variant.value)) {
    variant.value = variants[0] ?? "";
  }
  const people = professionalsFor(treatmentId.value, variant.value);
  if (!people.some((person) => person.id === professionalId.value)) {
    professionalId.value =
      props.mode === "staff"
        ? ownProfessionalId.value
        : people[0]?.id ?? "";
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
  if (!treatmentOptions.value.some((option) => option.value === treatmentId.value)) {
    treatmentId.value = treatmentOptions.value[0]?.value ?? "";
  }
  resetVariantAndProfessional();
  if (!date.value) {
    const requested = props.initialDate && props.initialDate >= today ? props.initialDate : "";
    const initial = requested || tomorrowKey();
    date.value = initial >= today && (!maxDate.value || initial <= maxDate.value) ? initial : today;
  }
  clampDate();
  if (props.mode === "staff" && props.initialStart && isValidTime(props.initialStart)) {
    selectedStart.value = props.initialStart;
  }
}

initialize();

watch(
  () => props.practiceId,
  () => {
    treatmentId.value = "";
    variant.value = "";
    professionalId.value = "";
    date.value = "";
    initialize();
  },
);

watch(treatmentId, () => {
  variant.value = "";
  professionalId.value = "";
  if (props.mode !== "staff") {
    selectedStart.value = "";
  }
  slotQuery.value = "";
  slotPage.value = 1;
  submitError.value = "";
  resetVariantAndProfessional();
  clampDate();
});

watch(variant, () => {
  if (props.mode !== "staff") {
    selectedStart.value = "";
  }
  sectorId.value = "";
  coverageConfirmed.value = false;
  submitError.value = "";
  const people = professionalsFor(treatmentId.value, variant.value);
  if (!people.some((person) => person.id === professionalId.value)) {
    professionalId.value =
      props.mode === "staff"
        ? ownProfessionalId.value
        : people[0]?.id ?? "";
  }
  slotPage.value = 1;
});

watch(professionalId, () => {
  if (props.mode !== "staff") {
    selectedStart.value = "";
  }
  slotPage.value = 1;
  clampDate();
});

watch(date, () => {
  if (props.mode !== "staff") {
    selectedStart.value = "";
  }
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
  if (!treatmentId.value || !variant.value || !professionalId.value) {
    submitError.value = "Selecciona tratamiento, modalidad y profesional.";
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
    treatmentId: treatmentId.value,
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
  if (props.mode === "public") {
    input.consent = {
      care: consent.care,
      data: consent.data,
      marketing: consent.marketing,
      declarant: consent.representative ? "representative" : "patient",
      representativeName: consent.representativeName,
      representativeRelationship: consent.representativeRelationship,
    };
  }
  const result =
    props.mode === "staff" && props.session
      ? adapter.bookAsStaff(props.session, props.practiceId, input, new Date())
      : adapter.book(props.practiceId, input, new Date());
  if (result.status !== "valid") {
    submitError.value = result.message;
    if (result.field === "slot" && props.mode !== "staff") {
      selectedStart.value = "";
    }
    return;
  }
  let receipt: PublicConsentReceipt | null = null;
  if (props.mode === "public") {
    const consentResult = patientsAdapter.recordPublicConsent(
      props.practiceId,
      result.data.id,
      {
        patientName: result.data.patient.givenName,
        care: consent.care,
        data: consent.data,
        marketing: consent.marketing,
        declarant: consent.representative ? "representative" : "patient",
        representativeName: consent.representativeName,
        representativeRelationship: consent.representativeRelationship,
      },
    );
    if (consentResult.status !== "valid") {
      submitError.value = consentResult.message;
      return;
    }
    receipt = consentResult.data;
  }
  submitted.value = true;
  simulateConflict.value = false;
  selectedStart.value = "";
  emit("booked", result.data, receipt);
}
</script>

<template>
  <form
    v-if="mode === 'public' || ownProfessionalId"
    data-testid="booking-form"
    class="grid gap-4 text-sm"
    autocomplete="off"
    novalidate
    @submit.prevent="submit"
  >
    <div class="grid gap-3 sm:grid-cols-2">
      <AppSelect
        id="booking-treatment"
        v-model="treatmentId"
        label="Tratamiento"
        :options="treatmentOptions"
        placeholder="Seleccionar tratamiento"
        required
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
        :disabled="mode === 'staff'"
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
        />
      </label>
    </div>

    <p class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      <span data-testid="booking-duration">Duración reservada: {{ durationMinutes }} min</span>
      <span data-testid="booking-interval">Inicio cada {{ startInterval }} min</span>
      <span v-if="horizon" data-testid="booking-horizon">
        Reservas hasta el {{ horizon.split("-").reverse().join("/") }} inclusive.
      </span>
    </p>

    <div
      v-if="variant === 'home'"
      data-testid="booking-home-fields"
      class="grid gap-3 rounded-lg border border-line bg-canvas p-3"
    >
      <p data-testid="booking-coverage-text" class="text-xs text-muted">
        {{ catalog.homeCoverage.text || "Consulta la cobertura a domicilio antes de confirmar." }}
      </p>
      <AppField
        id="booking-address"
        v-model="address"
        label="Dirección para atención a domicilio"
        help="Solo dirección; sin antecedentes clínicos."
        required
      />
      <AppSelect
        v-if="sectors.length > 0"
        id="booking-sector"
        v-model="sectorId"
        label="Sector de cobertura"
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
        <span>
          Confirmo que la dirección está dentro de la cobertura informada. Si no lo está, la
          consulta contactará para coordinar.
        </span>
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

    <div
      v-if="quote"
      data-testid="booking-quote"
      class="rounded-lg border border-line bg-canvas p-3"
    >
      <p class="font-semibold text-ink">Valor de la reserva</p>
      <dl class="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        <dt class="text-muted">Precio base</dt>
        <dd data-testid="booking-base" class="text-right text-ink">{{ formatClp(quote.baseClp) }}</dd>
        <template v-if="quote.variant === 'home'">
          <dt class="text-muted">
            Recargo de sector{{ quote.sectorDescription ? ` (${quote.sectorDescription})` : "" }}
          </dt>
          <dd data-testid="booking-surcharge" class="text-right text-ink">
            {{ formatClp(quote.surchargeClp) }}
          </dd>
        </template>
        <dt class="font-semibold text-ink">Total CLP</dt>
        <dd data-testid="booking-total" class="text-right font-semibold text-ink">
          {{ formatClp(quote.totalClp) }}
        </dd>
      </dl>
      <p class="mt-2 text-xs text-muted">Precio y duración quedan fijos en la reserva.</p>
    </div>

    <div class="grid gap-2">
      <template v-if="mode === 'staff'">
        <div class="grid gap-2">
          <label for="booking-staff-start" class="block text-sm font-medium text-ink">Hora de inicio</label>
          <div class="relative">
            <input
              id="booking-staff-start"
              v-model="selectedStart"
              data-testid="staff-booking-time"
              type="text"
              inputmode="numeric"
              autocomplete="off"
              placeholder="HH:mm"
              role="combobox"
              aria-autocomplete="list"
              aria-controls="staff-time-suggestions"
              :aria-expanded="suggestionsOpen && !!staffSuggestions.length"
              :aria-activedescendant="activeSuggestionId"
              class="field"
              @focus="suggestionsOpen = true"
              @click="suggestionsOpen = true"
              @input="onTimeInput"
              @keydown="onTimeKeydown"
              @blur="suggestionsOpen = false"
            />
            <ul
              v-if="suggestionsOpen && staffSuggestions.length"
              id="staff-time-suggestions"
              data-testid="staff-time-suggestions"
              role="listbox"
              class="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-line bg-surface p-1 text-sm shadow-lg"
            >
              <li
                v-for="(suggestion, index) in staffSuggestions"
                :id="'staff-time-option-' + index"
                :key="suggestion"
                role="option"
                :aria-selected="activeSuggestion === index"
                :data-testid="'staff-time-suggestion-' + suggestion"
                class="cursor-pointer rounded px-2 py-1.5"
                :class="activeSuggestion === index ? 'bg-brand text-[var(--ls-primary-ink)]' : 'text-ink hover:tint-primary'"
                @mousedown.prevent="chooseSuggestion(suggestion)"
                @click="chooseSuggestion(suggestion)"
              >
                {{ suggestion }}
              </li>
            </ul>
          </div>
          <p v-if="staffEndTime" data-testid="staff-booking-span" class="text-xs text-muted">
            Inicio {{ selectedStart }} · Término {{ staffEndTime }} · {{ durationMinutes }} min
          </p>
          <p class="text-xs text-muted">Sugerencias cada 10 min</p>
        </div>
      </template>
      <template v-else>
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
        <p v-if="selectedStart" data-testid="booking-selected-slot" class="text-xs font-medium text-primary">
          Horario seleccionado: {{ date.split("-").reverse().join("/") }} a las {{ selectedStart }}
        </p>
      </template>
    </div>

    <div
      v-if="mode === 'staff' && patientLocked && initialPatient"
      data-testid="staff-booking-patient-locked"
      class="rounded-lg border border-line bg-canvas p-3 text-sm"
    >
      <p class="font-medium text-ink">{{ initialPatient.givenName }}</p>
      <p class="mt-1 text-xs text-muted">
        {{ initialPatient.rut }} · {{ initialPatient.email }} · {{ initialPatient.phone }}
      </p>
    </div>
    <div v-else class="grid gap-3 sm:grid-cols-2">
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
        help="Ej. 12.345.678-5"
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
      v-if="mode === 'public'"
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

    <div class="grid gap-2 rounded-lg border border-line bg-canvas p-3 text-xs text-muted">
      <p data-testid="booking-privacy-note">No se solicita información clínica; sin correos ni pagos en línea.</p>
      <p data-testid="booking-identity-note">
        El RUT solo valida los datos ingresados; no consultamos reservas ni registros previos.
      </p>
    </div>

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
  <AppAlert
    v-else
    data-testid="booking-no-professional"
    title="Reserva no disponible para este usuario"
    tone="warning"
    role="alert"
  >
    Solo disponible para el profesional titular.
  </AppAlert>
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
