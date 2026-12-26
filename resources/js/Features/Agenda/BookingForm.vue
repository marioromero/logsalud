<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppAutocomplete from "../../Components/AppAutocomplete.vue";
import AppButton from "../../Components/AppButton.vue";
import AppChoice from "../../Components/AppChoice.vue";
import AppField from "../../Components/AppField.vue";
import AppModal from "../../Components/AppModal.vue";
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
  isValidEmail,
  isValidPhone,
  normalizeRut,
  type BookingInput,
  type BookingPatientInput,
  type PublicBookingView,
} from "../Shared/agenda";
import type {
  BookingConsentContact,
  ConsentChoice,
  ConsentPurpose,
  SelfBookingConsentContext,
} from "../Shared/patients";
import { createMockPatientsAdapter } from "../Patients/adapters";
import ConsentNotice from "../Patients/ConsentNotice.vue";
import InvitationEnrollment from "../Patients/InvitationEnrollment.vue";
import { createMockAgendaAdapter } from "./appointments";
import { bookingHorizon, publicBookingConfiguration } from "./availability";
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
  (event: "booked", appointment: PublicBookingView): void;
}>();

const adapter = createMockAgendaAdapter();
const patientsAdapter = createMockPatientsAdapter();
const preview = useIdentityPreview();
const practiceName = computed(() => preview.activePractice.value.displayName);
const practiceEmail = computed(() => preview.activePractice.value.email.trim());
const practicePhone = computed(() => preview.activePractice.value.phone.trim());
const emailHref = computed(() => `mailto:${practiceEmail.value}`);
const phoneHref = computed(() => `tel:${practicePhone.value.replace(/[^\d+]/g, "")}`);
const qaMode = isQaMode();
const catalog = ref<CatalogState>(readCatalogState(props.practiceId));
const today = dateKey(new Date());
const publicConfig = computed(() => publicBookingConfiguration(props.practiceId));
const initialMode = computed(() => publicConfig.value.mode === "initial");
const initialUnavailable = computed(() => initialMode.value && !publicConfig.value.available);
const showPublicPrices = computed(() => publicConfig.value.showPublicPrices);
const INITIAL_UNAVAILABLE_MESSAGE =
  "No hay horas disponibles para reservar en línea. Contacta a la consulta.";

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
const breakdownOpen = ref(false);
const patient = reactive({ givenName: "", rut: "", email: "", phone: "" });
const consentOpen = ref(false);
const proofToken = ref("");
const proofPracticeName = ref("");
const proofContactKey = ref("");
const proofVerified = ref(false);
const selfBookingContext = ref<SelfBookingConsentContext | null>(null);
const selfBookingChoices = ref<Record<ConsentPurpose, ConsentChoice>>({
  care: "",
  data: "",
  marketing: "",
});
const consentCommitError = ref("");
const consentConfirming = ref(false);
const simulateConsentFailure = ref(false);
const CONSENT_REFUSAL_MESSAGE =
  "Para reservar en línea, se requieren las autorizaciones de atención y datos. Puedes contactar a la consulta.";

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

const variantOptions = computed(() => {
  if (initialMode.value) {
    return (publicConfig.value.modalities ?? []).map((item) => ({
      value: item,
      label: VARIANT_LABELS[item],
    }));
  }
  return allowedVariants.value.map((item) => ({
    value: item,
    label: VARIANT_LABELS[item],
  }));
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
  const available = initialMode.value
    ? (publicConfig.value.modalities ?? [])
    : allowedVariants.value;
  if (next && !available.includes(next)) {
    return;
  }
  variant.value = next;
}

function syncAutoSelections(): void {
  if (initialMode.value) {
    const modalities = publicConfig.value.modalities ?? [];
    if (variant.value && !modalities.includes(variant.value as TreatmentVariant)) {
      variant.value = "";
    }
    if (!variant.value && modalities.length === 1) {
      variant.value = modalities[0]!;
    }
    if (publicConfig.value.professionalId) {
      professionalId.value = publicConfig.value.professionalId;
    }
    return;
  }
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
    label: initialMode.value
      ? sector.description
      : `${sector.description} (+${formatClp(sector.surchargeClp)})`,
  })),
  { value: "outside", label: "Fuera de cobertura" },
]);

const horizon = computed(() =>
  professionalId.value ? bookingHorizon(props.practiceId, professionalId.value, today) : "",
);
const maxDate = computed(() => horizon.value || today);

const durationMinutes = computed(() => {
  if (initialMode.value) {
    return publicConfig.value.available ? (publicConfig.value.durationMinutes ?? 0) : 0;
  }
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
  if (initialMode.value) {
    const config = publicConfig.value;
    if (!config.available || !variant.value || !config.professionalId) {
      return null;
    }
    return adapter.quote(props.practiceId, {
      kind: "initial",
      variant: variant.value,
      professionalId: config.professionalId,
      sectorId: variant.value === "home" ? sectorId.value : "",
      address: variant.value === "home" ? address.value : "",
      coverageConfirmed: variant.value === "home" ? coverageConfirmed.value : true,
    });
  }
  if (
    compatibilityError.value ||
    !selectedItemIds.value.length ||
    !variant.value ||
    !professionalId.value
  ) {
    return null;
  }
  return adapter.quote(props.practiceId, {
    kind: "catalog",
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

const hasPrerequisites = computed(() => {
  if (initialMode.value) {
    return publicConfig.value.available && Boolean(date.value);
  }
  return (
    !compatibilityError.value &&
    selectedItemIds.value.length > 0 &&
    Boolean(variant.value) &&
    Boolean(professionalId.value)
  );
});

const slotsResult = computed(() => {
  if (!hasPrerequisites.value || !date.value) {
    return null;
  }
  if (initialMode.value) {
    const config = publicConfig.value;
    const effectiveVariant = (variant.value || config.modalities[0]) as TreatmentVariant | undefined;
    if (!config.professionalId || !effectiveVariant) {
      return null;
    }
    return adapter.availableSlots(
      props.practiceId,
      {
        kind: "initial",
        date: date.value,
        variant: effectiveVariant,
        professionalId: config.professionalId,
      },
      new Date(),
    );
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
  if (initialMode.value) {
    return "";
  }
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
  if (initialMode.value) {
    selectedItemIds.value = [];
    variant.value = "";
    professionalId.value = publicConfig.value.professionalId ?? "";
    if (publicConfig.value.available && publicConfig.value.modalities.length === 1) {
      variant.value = publicConfig.value.modalities[0]!;
    }
    if (!date.value) {
      date.value = today;
    }
    clampDate();
    return;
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
    consentOpen.value = false;
    proofToken.value = "";
    proofContactKey.value = "";
    proofVerified.value = false;
    selfBookingContext.value = null;
    selfBookingChoices.value = { care: "", data: "", marketing: "" };
    consentCommitError.value = "";
    simulateConsentFailure.value = false;
    initialize();
  },
);

watch([selectedItemIds, variant], () => {
  if (!initialMode.value) {
    syncAutoSelections();
  }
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

function normalizedContact(): BookingConsentContact {
  return {
    givenName: patient.givenName.trim(),
    rut: normalizeRut(patient.rut) ?? patient.rut.trim().toUpperCase(),
    email: patient.email.trim().toLowerCase(),
    phone: patient.phone.trim(),
  };
}

function contactKey(): string {
  const contact = normalizedContact();
  return [contact.givenName, contact.rut, contact.email, contact.phone].join("|");
}

function validateDraft(): boolean {
  submitError.value = "";
  if (initialMode.value) {
    if (!publicConfig.value.available) {
      submitError.value = INITIAL_UNAVAILABLE_MESSAGE;
      return false;
    }
    if (!variant.value) {
      submitError.value = "Selecciona una modalidad.";
      return false;
    }
    if (!date.value) {
      submitError.value = "Selecciona una fecha.";
      return false;
    }
    if (!selectedStart.value) {
      submitError.value = "Selecciona un horario disponible.";
      return false;
    }
  } else {
    if (!selectedItemIds.value.length || !variant.value || !professionalId.value) {
      submitError.value = "Selecciona tratamiento, modalidad y profesional.";
      return false;
    }
    if (compatibilityError.value) {
      submitError.value = compatibilityError.value;
      return false;
    }
    if (!date.value) {
      submitError.value = "Selecciona una fecha.";
      return false;
    }
    if (!selectedStart.value) {
      submitError.value = "Selecciona un horario disponible.";
      return false;
    }
  }
  const contact = normalizedContact();
  if (contact.givenName.length < 2) {
    submitError.value = "Ingrese el nombre o nombre de pila.";
    return false;
  }
  if (!normalizeRut(patient.rut)) {
    submitError.value = "Ingrese un RUT chileno válido (por ejemplo 12.345.678-5).";
    return false;
  }
  if (!isValidEmail(contact.email)) {
    submitError.value = "Ingrese un correo electrónico válido.";
    return false;
  }
  if (!isValidPhone(contact.phone)) {
    submitError.value = "Ingrese un teléfono de contacto válido.";
    return false;
  }
  if (quoteResult.value && quoteResult.value.status !== "valid") {
    submitError.value = quoteResult.value.message;
    return false;
  }
  return true;
}

function buildBookingInput(): BookingInput {
  const common = {
    variant: variant.value as TreatmentVariant,
    professionalId: initialMode.value
      ? (publicConfig.value.professionalId ?? "")
      : professionalId.value,
    date: date.value,
    start: selectedStart.value,
    sectorId: variant.value === "home" ? sectorId.value : "",
    address: variant.value === "home" ? address.value : "",
    coverageConfirmed: variant.value === "home" ? coverageConfirmed.value : true,
    patient: { ...patient },
    simulateConflict: qaMode && simulateConflict.value,
  };
  if (initialMode.value) {
    return { kind: "initial", ...common };
  }
  return {
    kind: "catalog",
    treatmentId: selectedItemIds.value[0]!,
    items: selectedItemIds.value.map((id) => ({ treatmentId: id })),
    ...common,
  };
}

const initialPriceVisible = computed(() => {
  if (!initialMode.value || !publicConfig.value.available) {
    return false;
  }
  const baseVisible =
    showPublicPrices.value &&
    publicConfig.value.basePriceClp !== null &&
    publicConfig.value.basePriceClp !== undefined;
  const feeVisible =
    variant.value === "home" &&
    publicConfig.value.homeSurchargeClp !== null &&
    publicConfig.value.homeSurchargeClp !== undefined;
  return baseVisible || feeVisible;
});

const initialTotalClp = computed(() => {
  const base = publicConfig.value.basePriceClp;
  if (base === null || base === undefined) {
    return null;
  }
  return base + (variant.value === "home" ? (publicConfig.value.homeSurchargeClp ?? 0) : 0);
});

const hasVisibleQuote = computed(() => {
  if (!quote.value) {
    return false;
  }
  if (initialMode.value) {
    return initialPriceVisible.value;
  }
  return (
    showPublicPrices.value ||
    (variant.value === "home" && quote.value.surchargeClp !== undefined)
  );
});

const consentCanConfirm = computed(() => {
  const context = selfBookingContext.value;
  if (!context) {
    return false;
  }
  if (!context.needsConsent) {
    return true;
  }
  return context.requiredPurposes.every(
    (purpose) => selfBookingChoices.value[purpose] === "accept",
  );
});

const consentHasRefusal = computed(() => {
  const context = selfBookingContext.value;
  if (!context || !context.needsConsent) {
    return false;
  }
  return context.requiredPurposes.some(
    (purpose) => selfBookingChoices.value[purpose] === "decline",
  );
});

function closeConsentModal(): void {
  consentOpen.value = false;
  consentCommitError.value = "";
}

function finalizeBooking(): void {
  if (consentConfirming.value) {
    return;
  }
  if (!proofToken.value || proofContactKey.value !== contactKey()) {
    consentCommitError.value = "La verificación expiró. Intenta nuevamente.";
    return;
  }
  consentConfirming.value = true;
  consentCommitError.value = "";
  const preflight = patientsAdapter.validateSelfBookingProof(
    proofToken.value,
    normalizedContact(),
  );
  if (preflight.status !== "valid") {
    consentConfirming.value = false;
    consentCommitError.value = preflight.message;
    selfBookingContext.value = null;
    selfBookingChoices.value = { care: "", data: "", marketing: "" };
    proofToken.value = "";
    proofContactKey.value = "";
    return;
  }
  if (preflight.data.needsConsent) {
    const requiredAccepted = preflight.data.requiredPurposes.every(
      (purpose) => selfBookingChoices.value[purpose] === "accept",
    );
    if (!requiredAccepted) {
      selfBookingContext.value = preflight.data;
      consentOpen.value = true;
      consentConfirming.value = false;
      return;
    }
  }
  const result = adapter.book(props.practiceId, buildBookingInput(), new Date());
  if (result.status !== "valid") {
    consentConfirming.value = false;
    selfBookingContext.value = preflight.data;
    submitError.value = result.message;
    consentCommitError.value = result.message;
    consentOpen.value = false;
    return;
  }
  const committed = patientsAdapter.commitSelfBookingConsent(proofToken.value, {
    bookingId: result.data.id,
    privateToken: result.data.privateToken,
    professionalId: result.data.professionalId,
    patient: normalizedContact(),
    choices: { ...selfBookingChoices.value },
    simulateFailure: qaMode && simulateConsentFailure.value,
  });
  if (committed.status !== "valid") {
    adapter.rollbackBooking(
      props.practiceId,
      result.data.id,
      result.data.privateToken,
    );
    consentConfirming.value = false;
    submitError.value = committed.message;
    consentCommitError.value = committed.message;
    consentOpen.value = false;
    return;
  }
  consentConfirming.value = false;
  simulateConflict.value = false;
  simulateConsentFailure.value = false;
  selectedStart.value = "";
  consentOpen.value = false;
  consentCommitError.value = "";
  selfBookingContext.value = null;
  selfBookingChoices.value = { care: "", data: "", marketing: "" };
  emit("booked", result.data);
}

function confirmConsent(): void {
  if (!consentCanConfirm.value || consentConfirming.value) {
    return;
  }
  finalizeBooking();
}

function submit(): void {
  if (!validateDraft()) {
    return;
  }
  const key = contactKey();
  if (proofToken.value && proofContactKey.value === key) {
    if (proofVerified.value) {
      const validated = patientsAdapter.validateSelfBookingProof(
        proofToken.value,
        normalizedContact(),
      );
      if (validated.status === "valid") {
        selfBookingContext.value = validated.data;
        proofPracticeName.value = validated.data.practiceName;
        consentCommitError.value = "";
        if (validated.data.needsConsent) {
          consentOpen.value = true;
          return;
        }
        consentOpen.value = false;
        finalizeBooking();
        return;
      }
      proofToken.value = "";
      proofContactKey.value = "";
      proofVerified.value = false;
      selfBookingContext.value = null;
      selfBookingChoices.value = { care: "", data: "", marketing: "" };
    } else {
      consentOpen.value = true;
      return;
    }
  }
  const begun = patientsAdapter.beginSelfBookingVerification(props.practiceId, {
    professionalId: professionalId.value,
    patient: normalizedContact(),
  });
  if (begun.status !== "valid") {
    submitError.value = begun.message;
    return;
  }
  proofToken.value = begun.data.proofToken;
  proofPracticeName.value = begun.data.practiceName;
  proofContactKey.value = key;
  proofVerified.value = Boolean(begun.data.verified);
  selfBookingContext.value = null;
  selfBookingChoices.value = { care: "", data: "", marketing: "" };
  consentCommitError.value = "";
  if (begun.data.verified) {
    const validated = patientsAdapter.validateSelfBookingProof(
      proofToken.value,
      normalizedContact(),
    );
    if (validated.status === "valid") {
      selfBookingContext.value = validated.data;
      if (validated.data.needsConsent) {
        consentOpen.value = true;
        return;
      }
      consentOpen.value = false;
      finalizeBooking();
      return;
    }
    proofVerified.value = false;
  }
  consentOpen.value = true;
}

watch(selfBookingContext, (context) => {
  if (!context) {
    return;
  }
  proofVerified.value = true;
  if (consentOpen.value && !context.needsConsent) {
    finalizeBooking();
  }
});
</script>

<template>
  <form
    data-testid="booking-form"
    class="grid gap-4 text-sm"
    autocomplete="off"
    novalidate
    @submit.prevent="submit"
  >
    <template v-if="initialUnavailable">
      <div
        data-testid="booking-initial-unavailable"
        class="grid gap-2 rounded-lg border border-line bg-canvas p-3 text-sm text-ink"
        role="status"
      >
        <p>{{ INITIAL_UNAVAILABLE_MESSAGE }}</p>
        <p v-if="practiceEmail || practicePhone" class="flex flex-wrap gap-3 text-xs">
          <a
            v-if="practiceEmail"
            :href="emailHref"
            class="break-all text-primary underline underline-offset-2"
          >
            {{ practiceEmail }}
          </a>
          <a
            v-if="practicePhone"
            :href="phoneHref"
            class="text-primary underline underline-offset-2"
          >
            {{ practicePhone }}
          </a>
        </p>
      </div>
    </template>
    <template v-else>
      <template v-if="initialMode">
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

        <fieldset
          v-if="variantOptions.length > 1"
          data-testid="booking-variant"
          class="grid min-w-0 gap-1.5"
        >
          <legend class="text-sm font-medium text-ink">Modalidad</legend>
          <div class="grid grid-cols-2 gap-2">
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
        </fieldset>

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

        <div v-if="initialPriceVisible" data-testid="booking-quote" class="grid gap-2">
          <BookingPriceBreakdown
            prefix="booking"
            audience="patient"
            kind="initial"
            :show-prices="showPublicPrices"
            :items="[]"
            :total-clp="initialTotalClp"
            :subtotal-clp="publicConfig.basePriceClp ?? null"
            :surcharge-clp="publicConfig.homeSurchargeClp ?? 0"
            :show-surcharge="
              variant === 'home' &&
              publicConfig.homeSurchargeClp !== null &&
              publicConfig.homeSurchargeClp !== undefined
            "
            total-test-id="booking-total"
            base-test-id="booking-base"
            surcharge-test-id="booking-surcharge"
          />
        </div>
      </template>

      <template v-else>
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

    <div
      v-if="hasVisibleQuote && quote"
      data-testid="booking-quote"
      class="grid gap-2"
    >
      <BookingPriceBreakdown
        v-model:open="breakdownOpen"
        prefix="booking"
        audience="patient"
        kind="catalog"
        :show-prices="showPublicPrices"
        :items="quote.items"
        :total-clp="quote.totalClp ?? null"
        :subtotal-clp="quote.subtotalClp ?? quote.baseClp ?? null"
        :surcharge-clp="quote.surchargeClp ?? 0"
        :sector-description="quote.sectorDescription ?? null"
        :show-surcharge="quote.variant === 'home' && quote.surchargeClp !== undefined"
        total-test-id="booking-total"
        base-test-id="booking-base"
        surcharge-test-id="booking-surcharge"
      />
    </div>
      </template>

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
    </template>
  </form>

  <AppModal :open="consentOpen" title="Consentimientos" bounded @close="closeConsentModal">
    <div class="grid gap-3">
      <InvitationEnrollment
        v-if="consentOpen"
        embedded
        :self-booking-proof-token="proofToken"
        :self-booking-practice-name="proofPracticeName"
        v-model:self-context="selfBookingContext"
        v-model:self-choices="selfBookingChoices"
      />
      <label
        v-if="qaMode && selfBookingContext"
        class="flex items-start gap-2 rounded-lg border border-line p-3 text-xs text-ink"
      >
        <input
          v-model="simulateConsentFailure"
          data-testid="booking-consent-simulate-failure"
          type="checkbox"
          class="mt-0.5 size-4 accent-[var(--ls-brand-primary)]"
        />
        <span>Simular fallo al guardar el consentimiento (QA)</span>
      </label>
      <p
        v-if="consentHasRefusal"
        data-testid="booking-consent-refusal"
        class="text-xs text-[var(--color-danger)]"
        role="alert"
      >
        {{ CONSENT_REFUSAL_MESSAGE }}
      </p>
      <AppAlert
        v-if="consentCommitError"
        data-testid="booking-consent-confirm-error"
        title="No se pudo confirmar la reserva"
        tone="danger"
        role="alert"
      >
        {{ consentCommitError }}
      </AppAlert>
    </div>
    <template #actions>
      <AppButton
        variant="secondary"
        data-testid="booking-consent-cancel"
        @click="closeConsentModal"
      >
        Cancelar
      </AppButton>
      <AppButton
        v-if="selfBookingContext && selfBookingContext.needsConsent"
        data-testid="booking-consent-confirm"
        :disabled="!consentCanConfirm || consentConfirming"
        :loading="consentConfirming"
        @click="confirmConsent"
      >
        Confirmar reserva
      </AppButton>
    </template>
  </AppModal>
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
