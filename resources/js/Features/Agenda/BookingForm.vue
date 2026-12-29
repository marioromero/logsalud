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
import {
  CONSENT_PURPOSES,
  CONSENT_PURPOSE_LABELS,
  VERIFICATION_CODE,
  type BookingConsentContact,
  type ConsentChoice,
  type ConsentPurpose,
  type SelfBookingConsentContext,
} from "../Shared/patients";
import { createMockPatientsAdapter } from "../Patients/adapters";
import ConsentNotice from "../Patients/ConsentNotice.vue";
import { createMockAgendaAdapter } from "./appointments";
import { bookingHorizon, publicBookingConfiguration } from "./availability";
import { isQaMode } from "../Identity/qa";
import { useIdentityPreview } from "../Identity/useIdentityPreview";
import BookingPriceBreakdown from "./BookingPriceBreakdown.vue";
import BookingSlotGrid from "./BookingSlotGrid.vue";
import {
  sendBookingConfirmationEmail,
  type BookingEmailOutcome,
} from "./bookingNotifications";

const props = withDefaults(
  defineProps<{
    practiceId: string;
    mode?: "public";
    initialPatient?: BookingPatientInput;
    returning?: boolean;
  }>(),
  {
    mode: "public",
    initialPatient: undefined,
    returning: false,
  },
);

const emit = defineEmits<{
  (event: "booked", appointment: PublicBookingView, email: BookingEmailOutcome): void;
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
const initialRequiresSelection = computed(
  () => initialMode.value && publicConfig.value.requiresSelection,
);
const showPublicPrices = computed(() => publicConfig.value.showPublicPrices);
const specialtyOptions = computed(() =>
  publicConfig.value.specialties.map((specialty) => ({
    value: specialty.id,
    label: specialty.name,
  })),
);
const initialProfessionalCandidates = computed(() => {
  if (!initialRequiresSelection.value || !specialtyId.value) {
    return [];
  }
  return publicConfig.value.professionals.filter((professional) =>
    professional.specialtyIds.includes(specialtyId.value),
  );
});
const initialProfessionalOptions = computed(() =>
  initialProfessionalCandidates.value.map((professional) => ({
    value: professional.id,
    label: professional.name,
  })),
);
const INITIAL_UNAVAILABLE_MESSAGE =
  "No hay horas disponibles para reservar en línea. Contacta a la consulta.";

const selectedItemIds = ref<string[]>([]);
const variant = ref<TreatmentVariant | "">("");
const specialtyId = ref("");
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
const proofContactKey = ref("");
const proofVerified = ref(false);
const consentProofCode = ref("");
const consentProofError = ref("");
const selfBookingContext = ref<SelfBookingConsentContext | null>(null);
const selfBookingChoices = ref<Record<ConsentPurpose, ConsentChoice>>({
  care: "",
  data: "",
  marketing: "",
});
const consentCommitError = ref("");
const consentConfirming = ref(false);
const simulateConsentFailure = ref(false);
const simulateEmailFailure = ref(false);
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
  if (!allowedVariants.value.length) {
    return "Los tratamientos seleccionados no tienen una modalidad disponible. Ajusta los tratamientos.";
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
  if (
    variant.value &&
    !professionalId.value &&
    candidatesFor(selectedItemIds.value, variant.value).length === 0
  ) {
    return "No hay profesionales disponibles para la modalidad y los tratamientos seleccionados.";
  }
  return "";
});

const initialReadyForScheduling = computed(() => {
  if (!initialMode.value || !publicConfig.value.available || !professionalId.value) {
    return false;
  }
  if (!initialRequiresSelection.value) {
    return true;
  }
  return (
    Boolean(specialtyId.value) &&
    initialProfessionalCandidates.value.some((person) => person.id === professionalId.value)
  );
});

const catalogReadyForScheduling = computed(
  () =>
    !initialMode.value &&
    selectedItemIds.value.length > 0 &&
    Boolean(variant.value) &&
    Boolean(professionalId.value) &&
    !compatibilityError.value,
);

const schedulingReady = computed(() =>
  initialMode.value ? initialReadyForScheduling.value : catalogReadyForScheduling.value,
);

const selectedVariantReady = computed(() =>
  initialMode.value ? Boolean(variant.value) : Boolean(variant.value) && Boolean(professionalId.value),
);

const homeFieldsVisible = computed(
  () =>
    variant.value === "home" &&
    (initialMode.value ? initialReadyForScheduling.value : catalogReadyForScheduling.value),
);

const showIdentityAndAction = computed(
  () =>
    schedulingReady.value &&
    selectedVariantReady.value &&
    Boolean(selectedStart.value) &&
    quoteResult.value?.status === "valid" &&
    (initialMode.value || !compatibilityError.value),
);

const directBookingReady = computed(() => {
  const context = selfBookingContext.value;
  return Boolean(
    proofVerified.value &&
      context &&
      !context.needsConsent &&
      proofContactKey.value === contactKey(),
  );
});

const returningMode = computed(() => Boolean(props.returning));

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
    if (!initialRequiresSelection.value && publicConfig.value.professionalId) {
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
const maxDate = computed(() => {
  if (initialRequiresSelection.value && !professionalId.value) {
    return "";
  }
  return horizon.value || today;
});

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
    if (
      !config.available ||
      !variant.value ||
      !professionalId.value ||
      (initialRequiresSelection.value && !specialtyId.value)
    ) {
      return null;
    }
    return adapter.quote(props.practiceId, {
      kind: "initial",
      ...(initialRequiresSelection.value ? { specialtyId: specialtyId.value } : {}),
      variant: variant.value,
      professionalId: professionalId.value,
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

const hasPrerequisites = computed(() => schedulingReady.value);

const slotsResult = computed(() => {
  if (!hasPrerequisites.value || !date.value) {
    return null;
  }
  if (initialMode.value) {
    const config = publicConfig.value;
    const effectiveVariant = (variant.value || config.modalities[0]) as TreatmentVariant | undefined;
    if (!professionalId.value || !effectiveVariant) {
      return null;
    }
    return adapter.availableSlots(
      props.practiceId,
      {
        kind: "initial",
        ...(initialRequiresSelection.value ? { specialtyId: specialtyId.value } : {}),
        date: date.value,
        variant: effectiveVariant,
        professionalId: professionalId.value,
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
    specialtyId.value = "";
    professionalId.value = initialRequiresSelection.value
      ? ""
      : (publicConfig.value.professionalId ?? "");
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
    specialtyId.value = "";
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
    consentProofCode.value = "";
    consentProofError.value = "";
    selfBookingContext.value = null;
    selfBookingChoices.value = { care: "", data: "", marketing: "" };
    consentCommitError.value = "";
    simulateConsentFailure.value = false;
    simulateEmailFailure.value = false;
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

watch(specialtyId, () => {
  submitError.value = "";
  if (!initialRequiresSelection.value) {
    return;
  }
  const valid = initialProfessionalCandidates.value.some(
    (professional) => professional.id === professionalId.value,
  );
  if (!valid) {
    professionalId.value = "";
    selectedStart.value = "";
  }
});

watch(professionalId, (next, previous) => {
  if (next !== previous) {
    selectedStart.value = "";
    submitError.value = "";
  }
  clampDate();
});

function clearStaleProof(): void {
  if (!proofToken.value && !proofVerified.value && !selfBookingContext.value) {
    return;
  }
  proofToken.value = "";
  proofContactKey.value = "";
  proofVerified.value = false;
  consentProofCode.value = "";
  consentProofError.value = "";
  selfBookingContext.value = null;
  selfBookingChoices.value = { care: "", data: "", marketing: "" };
  consentCommitError.value = "";
}

watch(
  () => contactKey(),
  (key) => {
    if (!proofContactKey.value || proofContactKey.value === key) {
      return;
    }
    clearStaleProof();
  },
);

watch(
  () => [professionalId.value, specialtyId.value, selectedItemIds.value.join("|"), variant.value],
  () => {
    clearStaleProof();
  },
);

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
    if (initialRequiresSelection.value && !specialtyId.value) {
      submitError.value = "Selecciona una especialidad.";
      return false;
    }
    if (!professionalId.value) {
      submitError.value = "Selecciona un profesional.";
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
    professionalId: professionalId.value,
    date: date.value,
    start: selectedStart.value,
    sectorId: variant.value === "home" ? sectorId.value : "",
    address: variant.value === "home" ? address.value : "",
    coverageConfirmed: variant.value === "home" ? coverageConfirmed.value : true,
    patient: { ...patient },
    simulateConflict: qaMode && simulateConflict.value,
  };
  if (initialMode.value) {
    return {
      kind: "initial",
      ...(initialRequiresSelection.value ? { specialtyId: specialtyId.value } : {}),
      ...common,
    };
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

const consentRequiredPurposes = computed<ConsentPurpose[]>(() => {
  const context = selfBookingContext.value;
  return context ? [...context.requiredPurposes] : ["care", "data"];
});

const visibleConsentPurposes = computed<ConsentPurpose[]>(() => {
  const context = selfBookingContext.value;
  if (!context) {
    return CONSENT_PURPOSES;
  }
  const needed = new Set<ConsentPurpose>(context.requiredPurposes);
  if (context.optionalMarketing) {
    needed.add("marketing");
  }
  return CONSENT_PURPOSES.filter((purpose) => needed.has(purpose));
});

const reuseProofPending = computed(
  () =>
    Boolean(
      proofToken.value &&
        proofContactKey.value === contactKey() &&
        !proofVerified.value &&
        !selfBookingContext.value,
    ),
);

const consentCanConfirm = computed(() => {
  if (reuseProofPending.value) {
    return false;
  }
  const required = consentRequiredPurposes.value;
  return required.every(
    (purpose) => selfBookingChoices.value[purpose] === "accept",
  );
});

const consentHasRefusal = computed(() =>
  consentRequiredPurposes.value.some(
    (purpose) => selfBookingChoices.value[purpose] === "decline",
  ),
);

function setConsentChoice(purpose: ConsentPurpose, value: string | boolean): void {
  selfBookingChoices.value[purpose] =
    value === "accept" || value === "decline" ? value : "";
}

function resetProofChallenge(): void {
  proofToken.value = "";
  proofContactKey.value = "";
  proofVerified.value = false;
  consentProofCode.value = "";
  consentProofError.value = "";
}

function resetConsentState(): void {
  resetProofChallenge();
  selfBookingContext.value = null;
  selfBookingChoices.value = { care: "", data: "", marketing: "" };
  consentCommitError.value = "";
}

function applyReuseContext(context: SelfBookingConsentContext): void {
  selfBookingContext.value = context;
  proofVerified.value = true;
  consentProofCode.value = "";
  consentProofError.value = "";
  selfBookingChoices.value = { care: "", data: "", marketing: "" };
  consentCommitError.value = "";
  // Proof never commits by itself: if no missing decisions remain, return to the
  // form where the patient explicitly presses Confirmar reserva.
  if (!context.needsConsent) {
    consentOpen.value = false;
  }
}

function openFreshConsent(resetChoices = true): void {
  resetProofChallenge();
  selfBookingContext.value = null;
  if (resetChoices) {
    selfBookingChoices.value = { care: "", data: "", marketing: "" };
  }
  consentCommitError.value = "";
  consentProofError.value = "";
  consentOpen.value = true;
}

function startReturningVerification(): void {
  if (consentConfirming.value) {
    return;
  }
  if (!validateDraft()) {
    return;
  }
  consentProofError.value = "";
  consentCommitError.value = "";
  submitError.value = "";
  const key = contactKey();
  const begun = patientsAdapter.beginSelfBookingVerification(props.practiceId, {
    professionalId: professionalId.value,
    patient: normalizedContact(),
  });
  if (begun.status !== "valid") {
    consentProofError.value = begun.message;
    consentOpen.value = true;
    return;
  }
  proofToken.value = begun.data.proofToken;
  proofContactKey.value = key;
  proofVerified.value = Boolean(begun.data.verified);
  selfBookingContext.value = null;
  consentProofCode.value = "";
  if (begun.data.verified) {
    const validated = patientsAdapter.validateSelfBookingProof(
      proofToken.value,
      normalizedContact(),
    );
    if (validated.status !== "valid") {
      resetProofChallenge();
      submitError.value = validated.message;
      openFreshConsent();
      return;
    }
    applyReuseContext(validated.data);
    return;
  }
  consentOpen.value = true;
}

function verifyConsentProof(): void {
  if (!proofToken.value || proofContactKey.value !== contactKey()) {
    consentProofError.value = "La verificación expiró. Intenta nuevamente.";
    return;
  }
  consentProofError.value = "";
  const result = patientsAdapter.verifySelfBookingRecipient(
    proofToken.value,
    consentProofCode.value,
  );
  if (result.status !== "valid") {
    consentProofError.value = result.message;
    return;
  }
  applyReuseContext(result.data);
}

function useFreshConsent(): void {
  resetProofChallenge();
  selfBookingContext.value = null;
  selfBookingChoices.value = { care: "", data: "", marketing: "" };
  consentCommitError.value = "";
  consentProofError.value = "";
  consentOpen.value = true;
}

function closeConsentModal(): void {
  consentOpen.value = false;
  consentCommitError.value = "";
  if (!proofVerified.value) {
    resetProofChallenge();
  }
}

function finalizeBooking(): void {
  if (consentConfirming.value) {
    return;
  }
  const key = contactKey();
  const usingProof = Boolean(
    proofVerified.value &&
      selfBookingContext.value &&
      proofToken.value &&
      proofContactKey.value === key,
  );
  let preflightContext: SelfBookingConsentContext | null = null;
  if (usingProof) {
    const preflight = patientsAdapter.validateSelfBookingProof(
      proofToken.value,
      normalizedContact(),
    );
    if (preflight.status !== "valid") {
      resetConsentState();
      consentOpen.value = true;
      consentCommitError.value = preflight.message;
      return;
    }
    preflightContext = preflight.data;
    selfBookingContext.value = preflight.data;
    if (preflight.data.needsConsent) {
      const requiredAccepted = preflight.data.requiredPurposes.every(
        (purpose) => selfBookingChoices.value[purpose] === "accept",
      );
      if (!requiredAccepted) {
        consentOpen.value = true;
        consentConfirming.value = false;
        return;
      }
    }
  } else if (!consentCanConfirm.value) {
    consentOpen.value = true;
    return;
  }
  consentConfirming.value = true;
  consentCommitError.value = "";
  const result = adapter.book(props.practiceId, buildBookingInput(), new Date());
  if (result.status !== "valid") {
    consentConfirming.value = false;
    if (usingProof) {
      selfBookingContext.value = preflightContext;
    }
    submitError.value = result.message;
    consentCommitError.value = result.message;
    consentOpen.value = false;
    return;
  }
  const commitInput = {
    bookingId: result.data.id,
    privateToken: result.data.privateToken,
    professionalId: result.data.professionalId,
    patient: normalizedContact(),
    choices: { ...selfBookingChoices.value },
    simulateFailure: qaMode && simulateConsentFailure.value,
  };
  const committed = usingProof
    ? patientsAdapter.commitSelfBookingConsent(proofToken.value, commitInput)
    : patientsAdapter.commitProvisionalSelfBookingConsent(props.practiceId, commitInput);
  if (committed.status !== "valid") {
    adapter.rollbackBooking(
      props.practiceId,
      result.data.id,
      result.data.privateToken,
    );
    consentConfirming.value = false;
    if (usingProof) {
      selfBookingContext.value = preflightContext;
    }
    submitError.value = committed.message;
    consentCommitError.value = committed.message;
    consentOpen.value = false;
    return;
  }
  const email = sendBookingConfirmationEmail({
    practiceId: props.practiceId,
    bookingId: result.data.id,
    recipientEmail: normalizedContact().email,
    token: result.data.privateToken,
    simulateFailure: qaMode && simulateEmailFailure.value,
  });
  consentConfirming.value = false;
  simulateConflict.value = false;
  simulateConsentFailure.value = false;
  simulateEmailFailure.value = false;
  selectedStart.value = "";
  consentOpen.value = false;
  resetConsentState();
  emit("booked", result.data, email);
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
  if (proofVerified.value && selfBookingContext.value && proofToken.value && proofContactKey.value === key) {
    const validated = patientsAdapter.validateSelfBookingProof(
      proofToken.value,
      normalizedContact(),
    );
    if (validated.status === "valid") {
      selfBookingContext.value = validated.data;
      consentCommitError.value = "";
      if (validated.data.needsConsent) {
        consentOpen.value = true;
        return;
      }
      consentOpen.value = false;
      finalizeBooking();
      return;
    }
    resetConsentState();
    consentOpen.value = true;
    consentCommitError.value = validated.message;
    return;
  }
  // Any explicit path without a valid scoped proof enters the fresh three-choice
  // consent flow; typed contact data is never used for automatic lookup.
  // Reopening after cancel/conflict keeps the already chosen draft decisions.
  openFreshConsent(false);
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
        <template v-if="initialRequiresSelection">
          <AppSelect
            id="booking-specialty"
            v-model="specialtyId"
            label="Especialidad"
            :options="specialtyOptions"
            placeholder="Seleccionar especialidad"
            required
          />
          <AppSelect
            id="booking-professional"
            v-model="professionalId"
            label="Profesional"
            :options="initialProfessionalOptions"
            placeholder="Seleccionar profesional"
            :disabled="!specialtyId"
            required
          />
        </template>
        <template v-if="initialReadyForScheduling">
          <label class="block text-sm font-medium text-ink">
            Fecha
            <input
              id="booking-date"
              v-model="date"
              data-testid="booking-date"
              type="date"
              required
              :min="today"
              :max="maxDate || undefined"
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
              No hay horarios para esta fecha. Elige otra.
            </p>
            <BookingSlotGrid
              v-else
              :slots="allSlots"
              :selected-start="selectedStart"
              prefix="booking-slot-"
              @select="selectedStart = $event"
            />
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
            v-if="homeFieldsVisible"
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

          <div
            v-if="selectedVariantReady && initialPriceVisible"
            data-testid="booking-quote"
            class="grid gap-2"
          >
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

        <fieldset
          v-if="selectedItemIds.length && variantOptions.length"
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

        <AppAutocomplete
          v-if="selectedItemIds.length && variant && (professionalOptions.length > 0 || professionalId)"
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
          v-if="homeFieldsVisible"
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
          v-if="selectedItemIds.length > 1 && durationMinutes > 0"
          class="text-xs text-muted"
        >
          Duración total:
          <span data-testid="booking-duration" class="font-medium text-ink">{{ durationMinutes }} min</span>
        </p>

        <template v-if="catalogReadyForScheduling">
          <label class="block text-sm font-medium text-ink">
            Fecha
            <input
              id="booking-date"
              v-model="date"
              data-testid="booking-date"
              type="date"
              required
              :min="today"
              :max="maxDate || undefined"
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
              No hay horarios para esta fecha. Elige otra.
            </p>
            <BookingSlotGrid
              v-else
              :slots="allSlots"
              :selected-start="selectedStart"
              prefix="booking-slot-"
              @select="selectedStart = $event"
            />
          </section>

          <div
            v-if="quote && hasVisibleQuote"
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
      </template>

    <div
      v-if="showIdentityAndAction"
      data-testid="booking-consent"
      class="grid gap-3 rounded-lg border border-line bg-canvas p-3"
    >
      <h2 class="text-sm font-semibold text-ink">Tus datos</h2>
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
    </div>

    <AppAlert v-if="submitError" data-testid="booking-error" title="No se pudo confirmar la reserva" tone="danger" role="alert">
      {{ submitError }}
    </AppAlert>

    <template v-if="showIdentityAndAction">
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
      <label
        v-if="qaMode"
        class="flex items-start gap-2 rounded-lg border border-line p-3 text-xs text-ink"
      >
        <input
          v-model="simulateEmailFailure"
          data-testid="booking-simulate-email-failure"
          type="checkbox"
          class="mt-0.5 size-4 accent-[var(--ls-brand-primary)]"
        />
        <span>Simular fallo del correo de confirmación (QA)</span>
      </label>
      <div v-if="returningMode && !directBookingReady" class="flex flex-wrap items-center gap-2">
        <AppButton data-testid="booking-returning-verify" @click="startReturningVerification">
          Verificar identidad
        </AppButton>
        <AppButton data-testid="booking-submit" type="submit" variant="secondary">
          Continuar sin verificar
        </AppButton>
      </div>
      <div v-else class="flex flex-wrap items-center gap-2">
        <AppButton data-testid="booking-submit" type="submit" :loading="false">
          {{ directBookingReady ? "Confirmar reserva" : "Continuar" }}
        </AppButton>
      </div>
    </template>
    </template>
  </form>

  <AppModal
    :open="consentOpen"
    :title="reuseProofPending ? 'Verificar identidad' : 'Consentimientos'"
    bounded
    @close="closeConsentModal"
  >
    <div class="grid gap-3">
      <ConsentNotice
        id="invitation-privacy"
        :practice-name="practiceName"
        :initially-open="false"
      />
      <template v-if="reuseProofPending">
        <div
          data-testid="invitation-pending"
          data-status="verification_required"
          class="grid gap-3"
        >
          <p data-testid="returning-verification-hint" class="text-xs text-muted">
            Ingresa el código de verificación para confirmar tu identidad. También puedes
            continuar sin verificar y completar tus decisiones nuevas.
          </p>
          <AppField
            id="invitation-verify-code"
            v-model="consentProofCode"
            label="Código de verificación"
          />
          <p v-if="qaMode" data-testid="invitation-verify-code-hint" class="text-xs text-muted">
            Código QA: {{ VERIFICATION_CODE }}.
          </p>
          <p
            v-if="consentProofError"
            data-testid="invitation-verify-error"
            class="text-xs text-[var(--color-danger)]"
            role="alert"
          >
            {{ consentProofError }}
          </p>
          <div class="flex flex-wrap gap-2">
            <AppButton
              data-testid="invitation-verify-submit"
              size="sm"
              @click="verifyConsentProof"
            >
              Verificar
            </AppButton>
            <AppButton
              data-testid="booking-consent-fresh"
              size="sm"
              variant="ghost"
              @click="useFreshConsent"
            >
              Continuar sin verificar
            </AppButton>
          </div>
        </div>
      </template>
      <template v-else>
        <div
          v-if="visibleConsentPurposes.length"
          data-testid="booking-consent-choices"
          class="grid gap-3"
        >
          <fieldset
            v-for="purpose in visibleConsentPurposes"
            :key="purpose"
            :data-testid="'invitation-choice-group-' + purpose"
            class="grid gap-1.5"
          >
            <legend class="text-sm font-medium text-ink">
              {{ CONSENT_PURPOSE_LABELS[purpose] }}
            </legend>
            <div class="grid grid-cols-2 gap-2">
              <AppChoice
                :id="'invitation-consent-' + purpose + '-accept'"
                kind="radio"
                variant="segmented"
                :name="'invitation-consent-' + purpose"
                value="accept"
                :model-value="selfBookingChoices[purpose]"
                label="Acepto"
                @update:model-value="setConsentChoice(purpose, $event)"
              />
              <AppChoice
                :id="'invitation-consent-' + purpose + '-decline'"
                kind="radio"
                variant="segmented"
                :name="'invitation-consent-' + purpose"
                value="decline"
                :model-value="selfBookingChoices[purpose]"
                label="No acepto"
                @update:model-value="setConsentChoice(purpose, $event)"
              />
            </div>
          </fieldset>
        </div>
      </template>
      <label
        v-if="qaMode && !reuseProofPending"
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
        v-if="!reuseProofPending"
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
