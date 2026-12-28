<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppAutocomplete from "../../Components/AppAutocomplete.vue";
import AppButton from "../../Components/AppButton.vue";
import AppField from "../../Components/AppField.vue";
import AppMoneyField from "../../Components/AppMoneyField.vue";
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
  bookingKind,
  isValidTime,
  type Appointment,
  type AppointmentPriceItem,
  type BookingInput,
  type BookingItemInput,
  type BookingPatientInput,
  type BookingPatientOption,
  type BookingProgramOption,
  type BookingQuote,
} from "../Shared/agenda";
import type { MockSession } from "../Shared/identity";
import { isQaMode } from "../Identity/qa";
import { createMockPatientsAdapter } from "../Patients/adapters";
import { appointmentEventsFor, createMockAgendaAdapter } from "./appointments";
import { bookingHorizon } from "./availability";
import { agendaAccess, agendaSettingsFor, ownProfile, time } from "./blocks";
import BookingPriceBreakdown from "./BookingPriceBreakdown.vue";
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
    editingAppointment?: Appointment | null;
  }>(),
  {
    initialDate: "",
    initialStart: "",
    initialProfessionalId: "",
    initialPatient: undefined,
    initialPatientId: "",
    patientLocked: false,
    editingAppointment: null,
  },
);

const emit = defineEmits<{
  (event: "booked", appointment: Appointment, updated: boolean): void;
}>();

const adapter = createMockAgendaAdapter();
const patientsAdapter = createMockPatientsAdapter();
const access = agendaAccess(props.session, props.practiceId);
const catalog = ref<CatalogState>(readCatalogState(props.practiceId));
const today = dateKey(new Date());
const qaMode = isQaMode();
const ownProfessionalId = computed(() => ownProfile(props.session) ?? "");
const adminBooking = computed(
  () => props.session.role === "administrator" || props.session.role === "dual",
);
const isEditing = computed(() => !!props.editingAppointment);
const editingInitial = computed(
  () => !!props.editingAppointment && bookingKind(props.editingAppointment) === "initial",
);
const lockedPatient = computed(() => props.patientLocked || isEditing.value);
const emailLocked = computed(
  () =>
    isEditing.value ||
    (props.patientLocked && patientEmail.value.trim().length > 0),
);
const phoneLocked = computed(
  () =>
    isEditing.value ||
    (props.patientLocked && patientPhone.value.trim().length > 0),
);

function emptyAppointmentItems(appointment: Appointment): AppointmentPriceItem[] {
  if (bookingKind(appointment) === "initial") {
    return [];
  }
  const price = appointment.price;
  if (Array.isArray(price.items) && price.items.length) {
    return price.items.map((item) => ({ ...item }));
  }
  return [
    {
      treatmentId: price.treatmentId ?? "",
      treatmentName: price.treatmentName ?? "",
      variant: price.variant,
      durationMinutes: price.durationMinutes,
      catalogPriceClp: price.baseClp ?? 0,
      agreedPriceClp: price.baseClp ?? 0,
      adjustmentClp: 0,
    },
  ];
}

const editingItems = computed(() =>
  props.editingAppointment ? emptyAppointmentItems(props.editingAppointment) : [],
);

const initialPatientSource = computed(() =>
  props.initialPatient
    ? props.initialPatient
    : props.editingAppointment
      ? props.editingAppointment.patient
      : undefined,
);

const patientName = ref(initialPatientSource.value?.givenName ?? "");
const patientRut = ref(initialPatientSource.value?.rut ?? "");
const patientEmail = ref(initialPatientSource.value?.email ?? "");
const patientPhone = ref(initialPatientSource.value?.phone ?? "");
const selectedPatientId = ref(
  props.editingAppointment
    ? props.editingAppointment.patientId ?? ""
    : props.patientLocked
      ? props.initialPatientId
      : "",
);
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
const treatmentIds = ref<string[]>([]);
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
const breakdownOpen = ref(false);
const agreedPrices = reactive<Record<string, number>>({});
const priceFieldErrors = reactive<Record<string, string | null>>({});
const priceReason = ref("");
const priceReasonError = ref("");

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
  catalog.value.treatments.filter((treatment) => {
    if (!treatment.active || !professionalId.value) {
      return false;
    }
    if (variant.value) {
      return isEligible(catalog.value, treatment.id, professionalId.value, variant.value);
    }
    return variantsFor(treatment.id, professionalId.value).length > 0;
  }),
);

const treatmentOptions = computed(() => {
  const options = eligibleTreatments.value.map((treatment) => ({
    value: treatment.id,
    label: treatmentLabel(treatment),
  }));
  const selected = new Set(treatmentIds.value);
  for (const id of treatmentIds.value) {
    if (options.some((option) => option.value === id)) {
      continue;
    }
    const treatment = catalog.value.treatments.find((item) => item.id === id);
    if (treatment && selected.has(id)) {
      options.push({ value: id, label: `${treatment.name} · No disponible` });
    }
  }
  return options;
});

const variantsForSelection = computed(() =>
  treatmentIds.value.length && professionalId.value
    ? TREATMENT_VARIANTS.filter((item) =>
        treatmentIds.value.every((id) =>
          isEligible(catalog.value, id, professionalId.value, item),
        ),
      )
    : [],
);

const variantOptions = computed(() => {
  if (editingInitial.value) {
    const settings = agendaSettingsFor(props.practiceId);
    const original = props.editingAppointment?.variant;
    return TREATMENT_VARIANTS.filter(
      (item) =>
        item === original ||
        item === variant.value ||
        (item === "clinic" ? settings.initialClinicEnabled : settings.initialHomeEnabled),
    ).map((item) => ({ value: item, label: VARIANT_LABELS[item] }));
  }
  const options = variantsForSelection.value.map((item) => ({
    value: item,
    label: VARIANT_LABELS[item],
  }));
  if (variant.value && !variantsForSelection.value.includes(variant.value)) {
    options.push({
      value: variant.value,
      label: `${VARIANT_LABELS[variant.value]} · No disponible`,
    });
  }
  return options;
});

const incompatibleTreatmentIds = computed(() =>
  treatmentIds.value.filter((id) => {
    if (!professionalId.value) {
      return true;
    }
    if (!variant.value) {
      return variantsFor(id, professionalId.value).length === 0;
    }
    return !isEligible(catalog.value, id, professionalId.value, variant.value);
  }),
);

const compatibilityError = computed(() => {
  if (editingInitial.value || !professionalId.value || !treatmentIds.value.length) {
    return "";
  }
  if (variantsForSelection.value.length === 0) {
    return "Sin modalidad común para los tratamientos seleccionados.";
  }
  if (incompatibleTreatmentIds.value.length) {
    const names = incompatibleTreatmentIds.value
      .map((id) => catalog.value.treatments.find((item) => item.id === id)?.name ?? id)
      .join(", ");
    return `Revisa: ${names}. La modalidad seleccionada no es compatible.`;
  }
  return "";
});

const selectedConfigs = computed(() => {
  if (!professionalId.value || !variant.value) {
    return [];
  }
  const result: { treatment: Treatment; duration: number; price: number }[] = [];
  for (const id of treatmentIds.value) {
    const treatment = catalog.value.treatments.find((item) => item.id === id);
    if (!treatment || !isEligible(catalog.value, id, professionalId.value, variant.value)) {
      return [];
    }
    const old = editingItems.value.find(
      (item) => item.treatmentId === id && item.variant === variant.value,
    );
    result.push({
      treatment,
      duration: old ? old.durationMinutes : treatment[variant.value].durationMinutes,
      price: old ? old.catalogPriceClp : treatment[variant.value].priceClp,
    });
  }
  return result;
});

const durationMinutes = computed(() => {
  if (editingInitial.value) {
    return props.editingAppointment?.price.durationMinutes ?? 0;
  }
  return selectedConfigs.value.reduce((total, item) => total + item.duration, 0);
});

/** Initial default only: never silently replaces an already chosen modality. */
function initializeVariantDefault(): void {
  if (variant.value) {
    return;
  }
  const variants = variantsForSelection.value;
  if (variants.length === 1) {
    variant.value = variants[0]!;
  }
}

function resetAgreedPricesToCatalog(): void {
  for (const id of Object.keys(agreedPrices)) {
    delete agreedPrices[id];
    delete priceFieldErrors[id];
  }
  for (const id of treatmentIds.value) {
    const treatment = catalog.value.treatments.find((item) => item.id === id);
    if (!treatment || !variant.value || !professionalId.value) {
      continue;
    }
    if (isEligible(catalog.value, id, professionalId.value, variant.value)) {
      agreedPrices[id] = treatment[variant.value].priceClp;
      priceFieldErrors[id] = null;
    }
  }
  priceReasonError.value = "";
}

function ensureAgreedPrices(): void {
  if (!adminBooking.value) {
    return;
  }
  for (const id of treatmentIds.value) {
    if (typeof agreedPrices[id] === "number") {
      continue;
    }
    const treatment = catalog.value.treatments.find((item) => item.id === id);
    if (!treatment || !variant.value || !professionalId.value) {
      continue;
    }
    if (isEligible(catalog.value, id, professionalId.value, variant.value)) {
      agreedPrices[id] = treatment[variant.value].priceClp;
      priceFieldErrors[id] = null;
    }
  }
}

const professionalSelection = computed<string[]>({
  get: () => (professionalId.value ? [professionalId.value] : []),
  set: (ids) => {
    const next = ids[0] ?? "";
    if (next === professionalId.value) {
      return;
    }
    professionalId.value = next;
    initializeVariantDefault();
    submitError.value = "";
    ensureAgreedPrices();
    clampDate();
  },
});

const treatmentSelection = computed<string[]>({
  get: () => treatmentIds.value,
  set: (ids) => {
    const unique = [...new Set(ids)];
    if (unique.join("|") === treatmentIds.value.join("|")) {
      return;
    }
    for (const removed of treatmentIds.value.filter((id) => !unique.includes(id))) {
      delete agreedPrices[removed];
      delete priceFieldErrors[removed];
    }
    treatmentIds.value = unique;
    initializeVariantDefault();
    submitError.value = "";
    priceReasonError.value = "";
    ensureAgreedPrices();
  },
});

const variantModel = computed<string>({
  get: () => variant.value,
  set: (value) => {
    const next = value === "clinic" || value === "home" ? value : "";
    if (next === variant.value) {
      return;
    }
    variant.value = next;
    submitError.value = "";
    priceReasonError.value = "";
    if (adminBooking.value) {
      resetAgreedPricesToCatalog();
    }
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
  if (editingInitial.value) {
    return null;
  }
  if (compatibilityError.value) {
    return null;
  }
  if (!treatmentIds.value.length || !variant.value || !professionalId.value) {
    return null;
  }
  return adapter.quote(
    props.practiceId,
    {
      kind: "catalog",
      treatmentId: treatmentIds.value[0]!,
      items: treatmentIds.value.map((id) => ({ treatmentId: id })),
      variant: variant.value,
      professionalId: professionalId.value,
      sectorId: variant.value === "home" ? sectorId.value : "",
      address: variant.value === "home" ? address.value : "",
      coverageConfirmed: variant.value === "home" ? coverageConfirmed.value : true,
    },
    "staff",
  );
});
const quoteError = computed(() => {
  if (variant.value !== "home" || !quoteResult.value || quoteResult.value.status === "valid") {
    return "";
  }
  if (address.value.trim().length === 0 && !coverageConfirmed.value && !sectorId.value) {
    return "";
  }
  return quoteResult.value.message;
});

const preservedHomeSurcharge = computed(() => {
  const appointment = props.editingAppointment;
  if (!appointment || variant.value !== appointment.variant || variant.value !== "home") {
    return null;
  }
  if (address.value.trim() !== (appointment.price.address ?? "").trim()) {
    return null;
  }
  if (sectorId.value !== (appointment.price.sectorId ?? "")) {
    return null;
  }
  return {
    surchargeClp: appointment.price.surchargeClp ?? 0,
    sectorDescription: appointment.price.sectorDescription ?? null,
  };
});

const displayQuote = computed<BookingQuote | null>(() => {
  if (editingInitial.value) {
    const appointment = props.editingAppointment;
    if (!appointment) {
      return null;
    }
    const settings = agendaSettingsFor(props.practiceId);
    const fee =
      variant.value !== "home"
        ? 0
        : variant.value !== appointment.variant
          ? (settings.initialHomeSurchargeClp ?? 0)
          : (appointment.price.surchargeClp ?? 0);
    const baseClp = appointment.price.baseClp ?? null;
    const sector =
      variant.value === "home"
        ? catalog.value.homeCoverage.sectors.find((item) => item.id === sectorId.value)
        : null;
    return {
      kind: "initial",
      variant: variant.value || appointment.variant,
      professionalId: professionalId.value || appointment.professionalId,
      professionalName:
        professionalOptions.value.find((item) => item.value === professionalId.value)?.label ??
        appointment.professionalName,
      sectorId: variant.value === "home" ? sectorId.value || null : null,
      sectorDescription:
        variant.value === "home"
          ? (sector?.description ?? appointment.price.sectorDescription ?? null)
          : null,
      address: variant.value === "home" ? address.value : "",
      coverageConfirmed: variant.value === "home" ? coverageConfirmed.value : true,
      baseClp,
      subtotalClp: baseClp,
      catalogSubtotalClp: null,
      adjustmentClp: 0,
      surchargeClp: fee,
      totalClp: baseClp === null ? null : baseClp + fee,
      durationMinutes: appointment.price.durationMinutes,
      items: [],
    };
  }
  if (compatibilityError.value) {
    return null;
  }
  const base = quoteResult.value?.status === "valid" ? quoteResult.value.data : null;
  if (!base) {
    return null;
  }
  const oldItems = editingItems.value;
  const items = base.items.map((item) => {
    const old = oldItems.find(
      (candidate) => candidate.treatmentId === item.treatmentId && candidate.variant === variant.value,
    );
    const next: AppointmentPriceItem = old
      ? { ...old, treatmentName: item.treatmentName, variant: item.variant }
      : { ...item };
    if (adminBooking.value) {
      const draft = agreedPrices[item.treatmentId];
      if (typeof draft === "number" && Number.isFinite(draft) && draft >= 0) {
        next.agreedPriceClp = draft;
        next.adjustmentClp = draft - next.catalogPriceClp;
        if (old && draft === old.agreedPriceClp) {
          next.adjustmentReason = old.adjustmentReason;
          next.adjustedBy = old.adjustedBy;
          next.adjustedByName = old.adjustedByName;
          next.adjustedRole = old.adjustedRole;
          next.adjustedAt = old.adjustedAt;
        } else if (old || draft !== item.catalogPriceClp) {
          next.adjustmentReason = priceReason.value.trim() || undefined;
          next.adjustedBy = props.session.userId;
          next.adjustedByName = props.session.displayName;
          next.adjustedRole = props.session.role;
        } else {
          delete next.adjustmentReason;
          delete next.adjustedBy;
          delete next.adjustedByName;
          delete next.adjustedRole;
          delete next.adjustedAt;
        }
      }
    }
    return next;
  });
  const subtotalClp = items.reduce((total, item) => total + item.agreedPriceClp, 0);
  const catalogSubtotalClp = items.reduce((total, item) => total + item.catalogPriceClp, 0);
  const duration = items.reduce((total, item) => total + item.durationMinutes, 0);
  const surchargeClp = preservedHomeSurcharge.value
    ? preservedHomeSurcharge.value.surchargeClp
    : (base.surchargeClp ?? 0);
  const sectorDescription = preservedHomeSurcharge.value
    ? preservedHomeSurcharge.value.sectorDescription
    : (base.sectorDescription ?? null);
  return {
    ...base,
    kind: "catalog",
    treatmentId: items[0]!.treatmentId,
    treatmentName: items[0]!.treatmentName,
    items,
    subtotalClp,
    catalogSubtotalClp,
    adjustmentClp: subtotalClp - catalogSubtotalClp,
    baseClp: subtotalClp,
    surchargeClp,
    sectorDescription,
    totalClp: subtotalClp + surchargeClp,
    durationMinutes: duration,
  };
});

const sectors = computed(() => catalog.value.homeCoverage.sectors);
const sectorOptions = computed(() => [
  ...sectors.value.map((sector) => ({
    value: sector.id,
    label: `${sector.description} (+${formatClp(sector.surchargeClp)})`,
  })),
  { value: "outside", label: "Fuera de cobertura" },
]);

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
  if (lockedPatient.value) {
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

async function loadPrograms(patientIdValue: string, keepProgramId = ""): Promise<void> {
  const sequence = ++programSequence;
  programId.value = keepProgramId;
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
  if (keepProgramId && !result.data.some((item) => item.id === keepProgramId)) {
    programId.value = "";
  }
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
  if (lockedPatient.value) {
    return;
  }
  patientName.value = (event.target as HTMLInputElement).value;
  clearPatientLink();
  submitError.value = "";
  void searchPatients(patientName.value);
}

function onPatientRutInput(event: Event): void {
  if (lockedPatient.value) {
    return;
  }
  patientRut.value = (event.target as HTMLInputElement).value;
  clearPatientLink();
  submitError.value = "";
  void searchPatients(patientRut.value);
}

function onPatientNameFocus(): void {
  if (!lockedPatient.value && patientName.value.trim() && !selectedPatientId.value) {
    void searchPatients(patientName.value);
  }
}

function onPatientRutFocus(): void {
  if (!lockedPatient.value && patientRut.value.trim() && !selectedPatientId.value) {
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
  if (lockedPatient.value) {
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
  const activeIds = professionalOptions.value.map((item) => item.value);
  if (props.editingAppointment) {
    const appointment = props.editingAppointment;
    simulateConflict.value = false;
    selectedPatientId.value = appointment.patientId ?? "";
    if (appointment.patientId) {
      void loadPrograms(appointment.patientId, appointment.programId ?? "");
    } else {
      programId.value = appointment.programId ?? "";
    }
    professionalId.value = activeIds.includes(appointment.professionalId)
      ? appointment.professionalId
      : activeIds.includes(ownProfessionalId.value)
        ? ownProfessionalId.value
        : activeIds[0] ?? "";
    treatmentIds.value = editingItems.value.map((item) => item.treatmentId);
    variant.value = appointment.variant;
    date.value = appointment.date;
    selectedStart.value = appointment.start;
    address.value = appointment.price.address ?? "";
    sectorId.value = appointment.price.sectorId ?? "";
    coverageConfirmed.value = appointment.variant === "home";
    if (adminBooking.value && !editingInitial.value) {
      for (const item of editingItems.value) {
        agreedPrices[item.treatmentId] = item.agreedPriceClp;
        priceFieldErrors[item.treatmentId] = null;
      }
      ensureAgreedPrices();
    }
    clampDate();
    return;
  }
  if (props.initialPatient) {
    patientName.value = props.initialPatient.givenName;
    patientRut.value = props.initialPatient.rut;
    patientEmail.value = props.initialPatient.email;
    patientPhone.value = props.initialPatient.phone;
  }
  const requested = activeIds.includes(props.initialProfessionalId)
    ? props.initialProfessionalId
    : "";
  professionalId.value =
    requested ||
    (activeIds.includes(ownProfessionalId.value) ? ownProfessionalId.value : activeIds[0] ?? "");
  treatmentIds.value =
    eligibleTreatments.value.length === 1 ? [eligibleTreatments.value[0]!.id] : [];
  initializeVariantDefault();
  ensureAgreedPrices();
  const requestedDate = props.initialDate && props.initialDate >= today ? props.initialDate : "";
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

function onPriceValidation(treatmentId: string, error: string | null): void {
  priceFieldErrors[treatmentId] = error;
  if (error) {
    submitError.value = "";
  }
}

function setAgreedPrice(treatmentId: string, value: number): void {
  agreedPrices[treatmentId] = value;
  submitError.value = "";
}

function focusPriceField(field: string | undefined): void {
  const target =
    field === "priceReason"
      ? "booking-price-reason"
      : field && field.startsWith("price:")
        ? `booking-price-${field.slice("price:".length)}`
        : "";
  if (target) {
    document.getElementById(target)?.focus();
  }
}

async function failSubmit(message: string): Promise<void> {
  submitError.value = message;
  await nextTick();
  document.getElementById("staff-booking-error")?.focus();
}

async function handleSubmitError(field: string | undefined, message: string): Promise<void> {
  submitError.value = message;
  if (field === "priceReason") {
    breakdownOpen.value = true;
    priceReasonError.value = message;
    await nextTick();
    focusPriceField(field);
    return;
  }
  if (field && field.startsWith("price:")) {
    breakdownOpen.value = true;
    await nextTick();
    focusPriceField(field);
    return;
  }
  await failSubmit(message);
}

async function submit(): Promise<void> {
  submitError.value = "";
  priceReasonError.value = "";
  if (!professionalId.value) {
    await failSubmit("Selecciona un profesional.");
    return;
  }
  if (!editingInitial.value && !treatmentIds.value.length) {
    await failSubmit("Selecciona al menos un tratamiento.");
    return;
  }
  if (!editingInitial.value && compatibilityError.value) {
    await failSubmit(compatibilityError.value);
    return;
  }
  if (!variant.value) {
    await failSubmit("Selecciona una modalidad.");
    return;
  }
  if (!date.value) {
    await failSubmit("Selecciona una fecha.");
    return;
  }
  if (!selectedStart.value) {
    await failSubmit("Selecciona un horario.");
    return;
  }
  if (adminBooking.value && !editingInitial.value) {
    const invalidId = Object.entries(priceFieldErrors).find(([, error]) => !!error)?.[0];
    if (invalidId) {
      breakdownOpen.value = true;
      submitError.value = "Corrige los precios acordados.";
      await nextTick();
      focusPriceField(`price:${invalidId}`);
      return;
    }
  }
  const items: BookingItemInput[] = editingInitial.value
    ? []
    : treatmentIds.value.map((id) => {
        const item: BookingItemInput = { treatmentId: id };
        if (adminBooking.value) {
          const price = agreedPrices[id];
          if (typeof price === "number") {
            item.agreedPriceClp = price;
          }
        }
        return item;
      });
  const patientInput = {
    givenName: patientName.value,
    rut: patientRut.value,
    email: patientEmail.value,
    phone: patientPhone.value,
  };
  const input: BookingInput = editingInitial.value
    ? {
        kind: "initial",
        variant: variant.value,
        professionalId: professionalId.value,
        date: date.value,
        start: selectedStart.value,
        sectorId: variant.value === "home" ? sectorId.value : "",
        address: variant.value === "home" ? address.value : "",
        coverageConfirmed: variant.value === "home" ? coverageConfirmed.value : true,
        patient: patientInput,
        patientId: selectedPatientId.value || undefined,
        programId: selectedPatientId.value && programId.value ? programId.value : undefined,
        ...(qaMode && !isEditing.value ? { simulateConflict: simulateConflict.value } : {}),
      }
    : {
        kind: "catalog",
        treatmentId: items[0]!.treatmentId,
        items,
        variant: variant.value,
        professionalId: professionalId.value,
        date: date.value,
        start: selectedStart.value,
        sectorId: variant.value === "home" ? sectorId.value : "",
        address: variant.value === "home" ? address.value : "",
        coverageConfirmed: variant.value === "home" ? coverageConfirmed.value : true,
        patient: patientInput,
        patientId: lockedPatient.value ? selectedPatientId.value || undefined : selectedPatientId.value || undefined,
        programId: selectedPatientId.value && programId.value ? programId.value : undefined,
        ...(adminBooking.value ? { priceReason: priceReason.value } : {}),
        ...(qaMode && !isEditing.value ? { simulateConflict: simulateConflict.value } : {}),
      };
  const result = props.editingAppointment
    ? adapter.updateAsStaff(
        props.session,
        props.practiceId,
        props.editingAppointment.id,
        input,
        new Date(),
      )
    : adapter.bookAsStaff(props.session, props.practiceId, input, new Date());
  if (result.status !== "valid") {
    await handleSubmitError(result.field, result.message);
    return;
  }
  if (!result.data.patientId) {
    patientsAdapter.registerBookingContext(props.practiceId, {
      id: result.data.id,
      privateToken: result.data.privateToken,
      professionalId: result.data.professionalId,
      patient: result.data.patient,
    });
  }
  simulateConflict.value = false;
  emit("booked", result.data, isEditing.value);
}
</script>

<template>
  <form
    id="staff-booking-form"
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
            :disabled="lockedPatient"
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
            :disabled="lockedPatient"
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
          :disabled="emailLocked"
          required
        />
        <AppField
          id="booking-phone"
          v-model="patientPhone"
          label="Teléfono"
          type="tel"
          autocomplete="tel"
          :disabled="phoneLocked"
          required
        />
        <ul
          v-if="patientLookupOpen && !lockedPatient"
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
        v-if="!editingInitial"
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
        :required="true"
      />
      <p
        v-if="!editingInitial && professionalId && !treatmentOptions.length"
        data-testid="booking-no-treatments"
        class="text-xs text-muted sm:col-span-2"
      >
        Sin tratamientos disponibles.
      </p>
      <p
        v-else-if="!editingInitial && treatmentIds.length && !variantOptions.length"
        data-testid="booking-no-modalities"
        class="text-xs text-muted sm:col-span-2"
      >
        Sin modalidades disponibles.
      </p>
      <p
        v-if="compatibilityError"
        data-testid="booking-incompatibility"
        role="alert"
        class="text-xs text-[var(--color-danger)] sm:col-span-2"
      >
        {{ compatibilityError }}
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

    <p
      v-if="!editingInitial && treatmentIds.length > 1 && durationMinutes > 0"
      class="text-xs text-muted"
    >
      Duración total:
      <span data-testid="booking-duration" class="font-medium text-ink">{{ durationMinutes }} min</span>
    </p>

    <div v-if="displayQuote" data-testid="booking-quote" class="grid gap-2">
      <BookingPriceBreakdown
        v-model:open="breakdownOpen"
        prefix="booking"
        :audience="adminBooking ? 'admin' : 'collaborator'"
        :kind="displayQuote.kind ?? 'catalog'"
        :show-prices="true"
        :items="displayQuote.items"
        :total-clp="displayQuote.totalClp ?? null"
        :subtotal-clp="displayQuote.subtotalClp ?? null"
        :surcharge-clp="displayQuote.surchargeClp ?? 0"
        :sector-description="displayQuote.sectorDescription ?? null"
        :show-surcharge="displayQuote.variant === 'home'"
        :duration-minutes="editingInitial ? durationMinutes : 0"
        total-test-id="booking-total"
        base-test-id="booking-base"
        surcharge-test-id="booking-surcharge"
        duration-test-id="booking-duration"
      >
        <template v-if="adminBooking && !editingInitial" #item-extra="{ item }">
          <AppMoneyField
            :id="'booking-price-' + item.treatmentId"
            :model-value="agreedPrices[item.treatmentId] ?? item.catalogPriceClp"
            label="Precio acordado"
            :error="priceFieldErrors[item.treatmentId] || undefined"
            @update:model-value="setAgreedPrice(item.treatmentId, $event)"
            @validation="onPriceValidation(item.treatmentId, $event)"
          />
        </template>
        <template v-if="adminBooking && !editingInitial" #editor>
          <AppField
            id="booking-price-reason"
            v-model="priceReason"
            label="Motivo del precio acordado"
            :error="priceReasonError"
            @update:model-value="priceReasonError = ''"
          />
        </template>
      </BookingPriceBreakdown>
      <p
        v-if="
          isEditing &&
          editingAppointment &&
          editingAppointment.price.totalClp !== null &&
          displayQuote.totalClp !== null &&
          displayQuote.totalClp !== editingAppointment.price.totalClp
        "
        data-testid="booking-total-change"
        class="text-xs text-muted"
      >
        Total anterior {{ formatClp(editingAppointment.price.totalClp ?? 0) }} →
        {{ formatClp(displayQuote.totalClp ?? 0) }}
      </p>
    </div>

    <div class="grid gap-4 lg:grid-cols-[minmax(260px,1fr)_minmax(0,1.35fr)]">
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
          v-if="qaMode && !isEditing"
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
          id="staff-booking-error"
          data-testid="booking-error"
          title="No se pudo confirmar la reserva"
          tone="danger"
          role="alert"
          tabindex="-1"
        >
          {{ submitError }}
        </AppAlert>
      </div>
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
