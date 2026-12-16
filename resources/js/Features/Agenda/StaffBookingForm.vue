<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppAutocomplete from "../../Components/AppAutocomplete.vue";
import AppButton from "../../Components/AppButton.vue";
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
import {
  isValidTime,
  type Appointment,
  type BookingInput,
  type BookingPatientInput,
  type BookingPatientOption,
  type BookingProgramOption,
} from "../Shared/agenda";
import type { MockSession } from "../Shared/identity";
import { isQaMode } from "../Identity/qa";
import { appointmentEventsFor, createMockAgendaAdapter } from "./appointments";
import { bookingHorizon } from "./availability";
import { agendaAccess, ownProfile, time } from "./blocks";
import RangeCalendar from "./RangeCalendar.vue";
import { scheduleFor } from "./schedule";
import { rangesFor, readWeek } from "./weekly";

const props = withDefaults(
  defineProps<{
    practiceId: string;
    session: MockSession;
    initialDate?: string;
    initialStart?: string;
    initialProfessionalId?: string;
    initialPatient?: BookingPatientInput;
    initialPatientId?: string;
    patientLocked?: boolean;
  }>(),
  {
    initialDate: "",
    initialStart: "",
    initialProfessionalId: "",
    initialPatient: undefined,
    initialPatientId: "",
    patientLocked: false,
  },
);

const emit = defineEmits<{ (event: "booked", appointment: Appointment): void }>();

const adapter = createMockAgendaAdapter();
const access = agendaAccess(props.session, props.practiceId);
const catalog = ref<CatalogState>(readCatalogState(props.practiceId));
const today = dateKey(new Date());
const qaMode = isQaMode();
const ownProfessionalId = computed(() => ownProfile(props.session) ?? "");
const adminBooking = computed(
  () => props.session.role === "administrator" || props.session.role === "dual",
);

const patientName = ref(props.initialPatient?.givenName ?? "");
const patientRut = ref(props.initialPatient?.rut ?? "");
const patientEmail = ref(props.initialPatient?.email ?? "");
const patientPhone = ref(props.initialPatient?.phone ?? "");
const selectedPatientId = ref(props.patientLocked ? props.initialPatientId : "");
const patientLookupRoot = ref<HTMLElement | null>(null);
const patientOptions = ref<BookingPatientOption[]>([]);
const patientLookupOpen = ref(false);
const patientLookupLoading = ref(false);
const patientLookupError = ref("");
const patientActiveIndex = ref(-1);
let patientLookupSequence = 0;

const programs = ref<BookingProgramOption[]>([]);
const programId = ref("");
const programsLoading = ref(false);
const programsError = ref("");
let programSequence = 0;

const professionalId = ref("");
const treatmentId = ref("");
const variant = ref<TreatmentVariant | "">("");
const date = ref("");
const selectedStart = ref("");
const address = ref("");
const sectorId = ref("");
const coverageConfirmed = ref(false);
const simulateConflict = ref(false);
const submitError = ref("");
const suggestionsOpen = ref(false);
const activeSuggestion = ref(-1);
const blocking = ref(false);

function variantsFor(treatment: string, professional: string): TreatmentVariant[] {
  if (!treatment || !professional) {
    return [];
  }
  return TREATMENT_VARIANTS.filter((item) =>
    isEligible(catalog.value, treatment, professional, item),
  );
}

const professionalOptions = computed(() => {
  const active = catalog.value.professionals.filter((person) => person.active && !person.deleted);
  const scoped = adminBooking.value
    ? active
    : active.filter((person) => person.id === ownProfessionalId.value);
  return scoped.map((person) => ({ value: person.id, label: person.name }));
});

function treatmentLabel(treatment: Treatment): string {
  const variants = variantsFor(treatment.id, professionalId.value);
  if (!variants.length) {
    return treatment.name;
  }
  if (variant.value && variants.includes(variant.value)) {
    return `${treatment.name} - ${treatment[variant.value].durationMinutes} min`;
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

const eligibleTreatments = computed(() =>
  catalog.value.treatments.filter(
    (treatment) =>
      treatment.active &&
      !!professionalId.value &&
      variantsFor(treatment.id, professionalId.value).length > 0,
  ),
);

const treatmentOptions = computed(() =>
  eligibleTreatments.value.map((treatment) => ({
    value: treatment.id,
    label: treatmentLabel(treatment),
  })),
);

const variantOptions = computed(() => {
  if (!treatmentId.value || !professionalId.value) {
    return [];
  }
  return variantsFor(treatmentId.value, professionalId.value).map((item) => ({
    value: item,
    label: VARIANT_LABELS[item],
  }));
});

const selectedTreatment = computed(
  () => catalog.value.treatments.find((item) => item.id === treatmentId.value) ?? null,
);
const selectedVariantConfig = computed(() => {
  if (!selectedTreatment.value || !variant.value) {
    return null;
  }
  if (!isEligible(catalog.value, selectedTreatment.value.id, professionalId.value, variant.value)) {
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
  { value: "outside", label: "Fuera de cobertura" },
]);

function syncVariant(): void {
  if (!treatmentId.value || !professionalId.value) {
    variant.value = "";
    return;
  }
  const variants = variantsFor(treatmentId.value, professionalId.value);
  if (variant.value && variants.includes(variant.value)) {
    return;
  }
  variant.value = variants.length === 1 ? variants[0]! : "";
}

function syncTreatmentSelection(): void {
  const eligible = eligibleTreatments.value;
  if (!eligible.some((item) => item.id === treatmentId.value)) {
    treatmentId.value = eligible[0]?.id ?? "";
  }
  syncVariant();
}

const professionalSelection = computed<string[]>({
  get: () => (professionalId.value ? [professionalId.value] : []),
  set: (ids) => {
    const next = ids[0] ?? "";
    if (next === professionalId.value) {
      return;
    }
    professionalId.value = next;
    submitError.value = "";
    syncTreatmentSelection();
    clampDate();
  },
});

const treatmentSelection = computed<string[]>({
  get: () => (treatmentId.value ? [treatmentId.value] : []),
  set: (ids) => {
    const next = ids[0] ?? "";
    if (next === treatmentId.value) {
      return;
    }
    treatmentId.value = next;
    variant.value = "";
    submitError.value = "";
    syncVariant();
  },
});

const variantModel = computed<string>({
  get: () => variant.value,
  set: (value) => {
    variant.value = value === "clinic" || value === "home" ? value : "";
    submitError.value = "";
  },
});

const horizon = computed(() =>
  professionalId.value ? bookingHorizon(props.practiceId, professionalId.value, today) : "",
);
const maxDate = computed(() => horizon.value || today);
const latest = computed(() => horizon.value);

const week = computed(() =>
  professionalId.value ? readWeek(props.practiceId, professionalId.value) : [],
);
const bookingBlocks = computed(() =>
  professionalId.value ? access.blocks(professionalId.value) : [],
);
const bookingEvents = computed(() => {
  if (!professionalId.value) {
    return [];
  }
  const now = new Date();
  return [
    ...scheduleFor(props.practiceId, professionalId.value, now),
    ...appointmentEventsFor(props.practiceId, professionalId.value, true),
  ].map((event) => ({
    ...event,
    patient: event.state === "blocked" ? "No disponible" : "Ocupado",
    service: event.state === "blocked" ? "Bloqueado" : "Ocupado",
  }));
});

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

function tenMinuteCandidates(): string[] {
  if (!date.value || !professionalId.value) {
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
  const candidates = tenMinuteCandidates();
  const raw = selectedStart.value.trim();
  if (raw && !isValidTime(raw) && /^\d{1,2}:?\d{0,2}$/.test(raw)) {
    const compact = raw.replace(":", "");
    return candidates
      .filter((item) => item.startsWith(raw) || item.replace(":", "").startsWith(compact))
      .slice(0, 12);
  }
  const anchor = isValidTime(raw)
    ? Number(raw.slice(0, 2)) * 60 + Number(raw.slice(3, 5))
    : isValidTime(props.initialStart)
      ? Number(props.initialStart.slice(0, 2)) * 60 + Number(props.initialStart.slice(3, 5))
      : candidates.length
        ? Number(candidates[0]!.slice(0, 2)) * 60 + Number(candidates[0]!.slice(3, 5))
        : 0;
  return candidates
    .filter((item) => {
      const value = Number(item.slice(0, 2)) * 60 + Number(item.slice(3, 5));
      return value >= anchor - 20 && value <= anchor + 90;
    })
    .slice(0, 12);
});

const staffEndTime = computed(() => {
  if (!isValidTime(selectedStart.value) || durationMinutes.value <= 0) {
    return "";
  }
  const end =
    Number(selectedStart.value.slice(0, 2)) * 60 +
    Number(selectedStart.value.slice(3, 5)) +
    durationMinutes.value;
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

function normalizeLookup(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

function clearPatientLink(): void {
  if (!selectedPatientId.value) {
    return;
  }
  selectedPatientId.value = "";
  programSequence += 1;
  programId.value = "";
  programs.value = [];
  programsError.value = "";
  programsLoading.value = false;
}

async function searchPatients(raw: string): Promise<void> {
  if (props.patientLocked) {
    return;
  }
  const term = raw.trim();
  const sequence = ++patientLookupSequence;
  patientLookupError.value = "";
  if (!term) {
    patientOptions.value = [];
    patientLookupOpen.value = false;
    patientLookupLoading.value = false;
    patientActiveIndex.value = -1;
    return;
  }
  patientLookupOpen.value = true;
  patientLookupLoading.value = true;
  const result = await adapter.lookupBookingPatients(props.session, props.practiceId, term);
  if (sequence !== patientLookupSequence) {
    return;
  }
  patientLookupLoading.value = false;
  if (result.status !== "valid") {
    patientOptions.value = [];
    patientActiveIndex.value = -1;
    patientLookupError.value = result.message;
    return;
  }
  patientOptions.value = result.data.slice(0, 8);
  patientActiveIndex.value = patientOptions.value.length ? 0 : -1;
}

async function loadPrograms(patientIdValue: string): Promise<void> {
  const sequence = ++programSequence;
  programId.value = "";
  programs.value = [];
  programsError.value = "";
  if (!patientIdValue) {
    programsLoading.value = false;
    return;
  }
  programsLoading.value = true;
  const result = await adapter.lookupBookingPrograms(
    props.session,
    props.practiceId,
    patientIdValue,
  );
  if (sequence !== programSequence) {
    return;
  }
  programsLoading.value = false;
  if (result.status !== "valid") {
    programsError.value = result.message;
    return;
  }
  programs.value = result.data;
}

function selectPatient(option: BookingPatientOption): void {
  selectedPatientId.value = option.id;
  patientName.value = option.fullName;
  patientRut.value = option.rut;
  patientEmail.value = option.email;
  patientPhone.value = option.phone;
  patientLookupOpen.value = false;
  patientLookupLoading.value = false;
  patientLookupError.value = "";
  patientOptions.value = [];
  patientActiveIndex.value = -1;
  submitError.value = "";
  void loadPrograms(option.id);
}

function onPatientNameInput(event: Event): void {
  patientName.value = (event.target as HTMLInputElement).value;
  clearPatientLink();
  submitError.value = "";
  void searchPatients(patientName.value);
}

function onPatientRutInput(event: Event): void {
  patientRut.value = (event.target as HTMLInputElement).value;
  clearPatientLink();
  submitError.value = "";
  void searchPatients(patientRut.value);
}

function onPatientNameFocus(): void {
  if (!props.patientLocked && patientName.value.trim() && !selectedPatientId.value) {
    void searchPatients(patientName.value);
  }
}

function onPatientRutFocus(): void {
  if (!props.patientLocked && patientRut.value.trim() && !selectedPatientId.value) {
    void searchPatients(patientRut.value);
  }
}

function onPatientBlur(): void {
  patientLookupSequence += 1;
  patientLookupOpen.value = false;
  patientLookupLoading.value = false;
  patientActiveIndex.value = -1;
}

function onPatientKeydown(event: KeyboardEvent): void {
  if (props.patientLocked) {
    return;
  }
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    if (!patientLookupOpen.value) {
      const raw = patientName.value.trim() ? patientName.value : patientRut.value;
      void searchPatients(raw);
      return;
    }
    if (!patientOptions.value.length) {
      return;
    }
    if (event.key === "ArrowDown") {
      patientActiveIndex.value =
        patientActiveIndex.value < patientOptions.value.length - 1
          ? patientActiveIndex.value + 1
          : 0;
    } else {
      patientActiveIndex.value =
        patientActiveIndex.value > 0
          ? patientActiveIndex.value - 1
          : patientOptions.value.length - 1;
    }
    return;
  }
  if (event.key === "Enter") {
    const active = patientOptions.value[patientActiveIndex.value];
    if (patientLookupOpen.value && active) {
      event.preventDefault();
      selectPatient(active);
    }
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    patientLookupOpen.value = false;
    patientActiveIndex.value = -1;
  }
}

function onDocumentPointerDown(event: PointerEvent): void {
  const target = event.target as Node | null;
  if (target && patientLookupRoot.value?.contains(target)) {
    return;
  }
  patientLookupOpen.value = false;
}

onMounted(() => document.addEventListener("pointerdown", onDocumentPointerDown));
onBeforeUnmount(() => document.removeEventListener("pointerdown", onDocumentPointerDown));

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

function onCalendarBook(period: { from: string; start: number }): void {
  if (!period.from) {
    return;
  }
  date.value = period.from;
  selectedStart.value = time(period.start);
  submitError.value = "";
  suggestionsOpen.value = false;
  activeSuggestion.value = -1;
}

function initialize(): void {
  catalog.value = readCatalogState(props.practiceId);
  if (props.initialPatient) {
    patientName.value = props.initialPatient.givenName;
    patientRut.value = props.initialPatient.rut;
    patientEmail.value = props.initialPatient.email;
    patientPhone.value = props.initialPatient.phone;
  }
  const activeIds = professionalOptions.value.map((item) => item.value);
  const requested = activeIds.includes(props.initialProfessionalId)
    ? props.initialProfessionalId
    : "";
  professionalId.value =
    requested ||
    (activeIds.includes(ownProfessionalId.value) ? ownProfessionalId.value : activeIds[0] ?? "");
  syncTreatmentSelection();
  const requestedDate =
    props.initialDate && props.initialDate >= today ? props.initialDate : "";
  const fallback = requestedDate || tomorrowKey();
  date.value =
    fallback >= today && (!maxDate.value || fallback <= maxDate.value) ? fallback : today;
  clampDate();
  if (props.initialStart && isValidTime(props.initialStart)) {
    selectedStart.value = props.initialStart;
  }
  if (props.patientLocked && props.initialPatientId) {
    selectedPatientId.value = props.initialPatientId;
    void loadPrograms(props.initialPatientId);
  }
}

initialize();

function submit(): void {
  submitError.value = "";
  if (!professionalId.value) {
    submitError.value = "Selecciona un profesional.";
    return;
  }
  if (!treatmentId.value) {
    submitError.value = "Selecciona un tratamiento.";
    return;
  }
  if (!variant.value) {
    submitError.value = "Selecciona una modalidad.";
    return;
  }
  if (!date.value) {
    submitError.value = "Selecciona una fecha.";
    return;
  }
  if (!selectedStart.value) {
    submitError.value = "Selecciona un horario.";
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
    patient: {
      givenName: patientName.value,
      rut: patientRut.value,
      email: patientEmail.value,
      phone: patientPhone.value,
    },
    patientId: selectedPatientId.value || undefined,
    programId: selectedPatientId.value && programId.value ? programId.value : undefined,
    simulateConflict: qaMode && simulateConflict.value,
  };
  const result = adapter.bookAsStaff(props.session, props.practiceId, input, new Date());
  if (result.status !== "valid") {
    submitError.value = result.message;
    return;
  }
  simulateConflict.value = false;
  emit("booked", result.data);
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
    <section class="grid gap-3">
      <div ref="patientLookupRoot" class="relative grid gap-3 sm:grid-cols-2">
        <div class="space-y-1.5">
          <label for="booking-given-name" class="block text-sm font-medium text-ink">Nombre</label>
          <input
            id="booking-given-name"
            :value="patientName"
            type="text"
            role="combobox"
            aria-autocomplete="list"
            :aria-expanded="patientLookupOpen"
            aria-controls="booking-patient-listbox"
            :aria-activedescendant="
              patientLookupOpen && patientOptions[patientActiveIndex]
                ? 'booking-patient-option-' + patientOptions[patientActiveIndex]!.id
                : undefined
            "
            :disabled="patientLocked"
            class="field"
            @input="onPatientNameInput"
            @focus="onPatientNameFocus"
            @blur="onPatientBlur"
            @keydown="onPatientKeydown"
          />
        </div>
        <div class="space-y-1.5">
          <label for="booking-rut" class="block text-sm font-medium text-ink">RUT</label>
          <input
            id="booking-rut"
            :value="patientRut"
            type="text"
            role="combobox"
            aria-autocomplete="list"
            :aria-expanded="patientLookupOpen"
            aria-controls="booking-patient-listbox"
            :aria-activedescendant="
              patientLookupOpen && patientOptions[patientActiveIndex]
                ? 'booking-patient-option-' + patientOptions[patientActiveIndex]!.id
                : undefined
            "
            :disabled="patientLocked"
            class="field"
            @input="onPatientRutInput"
            @focus="onPatientRutFocus"
            @blur="onPatientBlur"
            @keydown="onPatientKeydown"
          />
        </div>
        <AppField
          id="booking-email"
          v-model="patientEmail"
          label="Correo electrónico"
          type="email"
          autocomplete="email"
          :disabled="patientLocked && patientEmail.trim().length > 0"
          required
        />
        <AppField
          id="booking-phone"
          v-model="patientPhone"
          label="Teléfono"
          type="tel"
          autocomplete="tel"
          :disabled="patientLocked && patientPhone.trim().length > 0"
          required
        />
        <ul
          v-if="patientLookupOpen && !patientLocked"
          id="booking-patient-listbox"
          data-testid="booking-patient-listbox"
          role="listbox"
          class="absolute left-0 right-0 top-full z-30 mt-1 max-h-52 overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-lg"
        >
          <li
            v-if="patientLookupLoading"
            data-testid="booking-patient-loading"
            role="status"
            class="px-2 py-1.5 text-xs text-muted"
          >
            Cargando…
          </li>
          <li
            v-else-if="patientLookupError"
            data-testid="booking-patient-error"
            role="alert"
            class="px-2 py-1.5 text-xs text-[var(--color-danger)]"
          >
            {{ patientLookupError }}
          </li>
          <li
            v-else-if="!patientOptions.length"
            data-testid="booking-patient-empty"
            class="px-2 py-1.5 text-xs text-muted"
          >
            Sin coincidencias.
          </li>
          <template v-else>
            <li
              v-for="(option, index) in patientOptions"
              :id="'booking-patient-option-' + option.id"
              :key="option.id"
              role="option"
              :aria-selected="index === patientActiveIndex"
              :data-testid="'booking-patient-option-' + option.id"
              class="cursor-pointer rounded-md px-2 py-1.5 text-sm"
              :class="index === patientActiveIndex ? 'tint-primary text-primary' : 'text-ink hover:tint-primary'"
              @mousedown.prevent="selectPatient(option)"
              @click="selectPatient(option)"
            >
              {{ option.fullName }} · {{ option.rut }}
            </li>
          </template>
        </ul>
      </div>

      <fieldset
        v-if="selectedPatientId"
        data-testid="booking-programs"
        class="grid gap-2 rounded-lg border border-line bg-canvas p-3"
      >
        <legend class="px-1 text-sm font-medium text-ink">Programa</legend>
        <p v-if="programsLoading" data-testid="booking-programs-loading" role="status" class="text-xs text-muted">
          Cargando…
        </p>
        <p
          v-else-if="programsError"
          data-testid="booking-programs-error"
          role="alert"
          class="text-xs text-[var(--color-danger)]"
        >
          {{ programsError }}
        </p>
        <div class="flex flex-wrap gap-x-4 gap-y-2">
          <label class="flex items-center gap-2 text-sm text-ink">
            <input
              v-model="programId"
              data-testid="booking-program-none"
              type="radio"
              name="booking-program"
              value=""
            />
            Sin programa
          </label>
          <label
            v-for="program in programs"
            :key="program.id"
            class="flex items-center gap-2 text-sm text-ink"
          >
            <input
              v-model="programId"
              :data-testid="'booking-program-' + program.id"
              type="radio"
              name="booking-program"
              :value="program.id"
            />
            {{ program.name }}
          </label>
        </div>
      </fieldset>
    </section>

    <section class="grid gap-3 sm:grid-cols-2">
      <AppAutocomplete
        id="booking-professional"
        v-model="professionalSelection"
        label="Profesional"
        :options="professionalOptions"
        :multiple="false"
        placeholder="Buscar profesional"
      />
      <AppAutocomplete
        id="booking-treatment"
        v-model="treatmentSelection"
        label="Tratamiento"
        :options="treatmentOptions"
        :multiple="false"
        placeholder="Buscar tratamiento"
      />
      <AppSelect
        id="booking-variant"
        v-model="variantModel"
        label="Modalidad"
        :options="variantOptions"
        placeholder="Seleccionar modalidad"
        :required="true"
      />
      <div class="flex items-end">
        <span
          v-if="durationMinutes"
          data-testid="booking-duration"
          class="rounded-lg border border-line bg-canvas px-3 py-2 text-sm font-medium text-ink"
        >
          {{ durationMinutes }} min
        </span>
      </div>
      <p
        v-if="professionalId && !treatmentOptions.length"
        data-testid="booking-no-treatments"
        class="text-xs text-muted sm:col-span-2"
      >
        Sin tratamientos disponibles.
      </p>
      <p
        v-else-if="treatmentId && !variantOptions.length"
        data-testid="booking-no-modalities"
        class="text-xs text-muted sm:col-span-2"
      >
        Sin modalidades disponibles.
      </p>
    </section>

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

    <div
      v-if="quote"
      data-testid="booking-quote"
      class="rounded-lg border border-line bg-canvas p-3"
    >
      <dl class="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        <dt class="text-muted">Precio base</dt>
        <dd data-testid="booking-base" class="text-right text-ink">{{ formatClp(quote.baseClp) }}</dd>
        <template v-if="quote.variant === 'home'">
          <dt class="text-muted">
            Recargo{{ quote.sectorDescription ? ` (${quote.sectorDescription})` : "" }}
          </dt>
          <dd data-testid="booking-surcharge" class="text-right text-ink">
            {{ formatClp(quote.surchargeClp) }}
          </dd>
        </template>
        <dt class="font-semibold text-ink">Total</dt>
        <dd data-testid="booking-total" class="text-right font-semibold text-ink">
          {{ formatClp(quote.totalClp) }}
        </dd>
      </dl>
    </div>

    <div class="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(260px,1fr)]">
      <div v-if="professionalId" class="min-w-0 rounded-lg border border-line p-2">
        <RangeCalendar
          :key="professionalId"
          booking
          test-prefix="booking-"
          initial-view="day"
          :initial-anchor="date || today"
          :events="bookingEvents"
          :blocks="bookingBlocks"
          :can-block="false"
          :can-book="true"
          :block-count="bookingBlocks.length"
          :today="today"
          :latest="latest"
          :week="week"
          v-model:blocking="blocking"
          @book="onCalendarBook"
        />
      </div>
      <div class="grid content-start gap-3">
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
              class="absolute bottom-full z-20 mb-1 max-h-48 w-full overflow-y-auto rounded-lg border border-line bg-surface p-1 text-sm shadow-lg"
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
            {{ selectedStart }}–{{ staffEndTime }}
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
        <AppAlert
          v-if="submitError"
          data-testid="booking-error"
          title="No se pudo confirmar la reserva"
          tone="danger"
          role="alert"
        >
          {{ submitError }}
        </AppAlert>
        <div class="flex flex-wrap items-center gap-2">
          <AppButton data-testid="booking-submit" type="submit" :loading="false">
            Confirmar reserva
          </AppButton>
        </div>
      </div>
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
