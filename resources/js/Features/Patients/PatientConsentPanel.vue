<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import AppButton from "../../Components/AppButton.vue";
import AppDisclosure from "../../Components/AppDisclosure.vue";
import AppSelect from "../../Components/AppSelect.vue";
import CopyCode from "../../Components/CopyCode.vue";
import FormSection from "../../Components/FormSection.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import Timeline from "../../Components/Timeline.vue";
import type { TimelineItem } from "../../Types";
import type { MockSession } from "../Shared/identity";
import {
  CONSENT_CHANNEL_LABELS,
  CONSENT_DECLARANT_LABELS,
  CONSENT_DECISION_LABELS,
  CONSENT_DECISION_TONES,
  CONSENT_PURPOSES,
  CONSENT_PURPOSE_LABELS,
  CONSENT_PURPOSE_SHORT_LABELS,
  CONSENT_RECORDER_LABELS,
  consentPreferenceLabel,
  currentConsentPreference,
  formatTimestamp,
  representativeRelationshipLabel,
  type ConsentDeclarant,
  type ConsentDecision,
  type ConsentPurpose,
  type Patient,
} from "../Shared/patients";
import { createMockPatientsAdapter } from "./adapters";
import ConsentNotice from "./ConsentNotice.vue";

const props = defineProps<{
  practiceId: string;
  session: MockSession;
  patient: Patient;
}>();

const emit = defineEmits<{
  (event: "changed", patient: Patient, notice: string): void;
}>();

const adapter = createMockPatientsAdapter();

const consentForm = reactive<{
  purpose: ConsentPurpose;
  decision: ConsentDecision | "";
  declarant: ConsentDeclarant;
}>({
  purpose: "care",
  decision: "",
  declarant: "patient",
});
const formOpen = ref(false);
const consentError = ref("");
const consentNotice = ref("");

const purposeModel = computed<string>({
  get: () => consentForm.purpose,
  set: (value) => {
    consentForm.purpose = CONSENT_PURPOSES.includes(value as ConsentPurpose)
      ? (value as ConsentPurpose)
      : "care";
  },
});
const decisionModel = computed<string>({
  get: () => consentForm.decision,
  set: (value) => {
    consentForm.decision =
      value === "granted" || value === "declined" || value === "withdrawn"
        ? value
        : "";
  },
});
const declarantModel = computed<string>({
  get: () => consentForm.declarant,
  set: (value) => {
    consentForm.declarant = value === "representative" ? "representative" : "patient";
  },
});

const purposeOptions = CONSENT_PURPOSES.map((purpose) => ({
  value: purpose,
  label: CONSENT_PURPOSE_LABELS[purpose],
}));

const decisionOptions = [
  { value: "granted", label: CONSENT_DECISION_LABELS.granted },
  { value: "declined", label: CONSENT_DECISION_LABELS.declined },
  { value: "withdrawn", label: CONSENT_DECISION_LABELS.withdrawn },
];

const declarantOptions = [
  { value: "patient", label: CONSENT_DECLARANT_LABELS.patient },
  { value: "representative", label: CONSENT_DECLARANT_LABELS.representative },
];

const currentPreferences = computed(() =>
  CONSENT_PURPOSES.map((purpose) => {
    const decision = currentConsentPreference(props.patient.consent, purpose);
    return {
      purpose,
      label: CONSENT_PURPOSE_SHORT_LABELS[purpose],
      decision,
      decisionLabel: consentPreferenceLabel(decision),
      tone:
        decision === "undeclared"
          ? "neutral"
          : CONSENT_DECISION_TONES[decision],
    };
  }),
);

const consentTimeline = computed<TimelineItem[]>(() =>
  props.patient.consent.map((event) => ({
    id: event.id,
    action: `${CONSENT_PURPOSE_LABELS[event.purpose]} · ${CONSENT_DECISION_LABELS[event.decision]}`,
    date: formatTimestamp(event.at),
    user:
      `Declarante: ${event.declarantName} (${CONSENT_DECLARANT_LABELS[event.declarant]}` +
      (event.representativeRelationship
        ? ` · ${representativeRelationshipLabel(event.representativeRelationship)}`
        : "") +
      `) · Registra: ${event.recorderName} (${CONSENT_RECORDER_LABELS[event.recorder]})`,
    status: `${CONSENT_CHANNEL_LABELS[event.channel]} · ${event.noticeVersion}`,
  })),
);

function resetForm(): void {
  consentForm.purpose = "care";
  consentForm.decision = "";
  consentForm.declarant = "patient";
  consentError.value = "";
}

function openForm(): void {
  resetForm();
  formOpen.value = true;
}

function cancelForm(): void {
  formOpen.value = false;
  resetForm();
}

function recordConsent(): void {
  consentError.value = "";
  consentNotice.value = "";
  const decision = consentForm.decision;
  if (!decision) {
    consentError.value =
      "Seleccione de forma explícita si el consentimiento es otorgado, rechazado o retirado.";
    return;
  }
  const result = adapter.recordConsent(
    props.session,
    props.practiceId,
    props.patient.id,
    {
      purpose: consentForm.purpose,
      decision,
      declarant: consentForm.declarant,
    },
  );
  if (result.status !== "valid") {
    consentError.value = result.message;
    return;
  }
  const text = `Declaración registrada: ${CONSENT_PURPOSE_LABELS[consentForm.purpose]} · ${CONSENT_DECISION_LABELS[decision]} · declarante ${CONSENT_DECLARANT_LABELS[consentForm.declarant]}.`;
  consentNotice.value = text;
  emit("changed", result.data, text);
}
</script>

<template>
  <div class="grid gap-4 text-sm" data-testid="patient-consent-panel">
    <div data-testid="patient-consent-current" class="grid gap-2">
      <p class="text-sm font-semibold text-ink">Preferencias actuales</p>
      <ul class="flex flex-wrap gap-2">
        <li
          v-for="item in currentPreferences"
          :key="item.purpose"
          :data-testid="'patient-preference-' + item.purpose"
          class="inline-flex items-center gap-2 rounded-lg border border-line px-2 py-1 text-xs text-ink"
        >
          <span>{{ item.label }}:</span>
          <StatusBadge :label="item.decisionLabel" :tone="item.tone" />
        </li>
      </ul>
      <p class="text-xs text-muted">
        Atención y datos son decisiones separadas; marketing es opcional.
      </p>
      <div v-if="patient.unsubscribeToken" data-testid="patient-unsubscribe-code">
        <CopyCode
          :value="patient.unsubscribeToken"
          label="Código de baja de marketing"
        />
      </div>
    </div>

    <ConsentNotice id="patient-privacy" :initially-open="false" />

    <div class="grid gap-2">
      <div v-if="!formOpen">
        <AppButton data-testid="patient-consent-open" size="sm" variant="secondary" @click="openForm">
          Registrar declaración
        </AppButton>
      </div>
      <FormSection v-else legend="Registrar declaración">
        <div class="grid gap-3 sm:grid-cols-3">
          <AppSelect
            id="patient-consent-purpose"
            v-model="purposeModel"
            label="Propósito"
            :options="purposeOptions"
            required
          />
          <AppSelect
            id="patient-consent-decision"
            v-model="decisionModel"
            label="Decisión"
            :options="decisionOptions"
            placeholder="Seleccionar decisión"
            required
          />
          <AppSelect
            id="patient-consent-declarant"
            v-model="declarantModel"
            label="Quién declara"
            :options="declarantOptions"
            required
          />
        </div>
        <p data-testid="patient-consent-declarant-note" class="text-xs text-muted">
          <template v-if="patient.representative">
            Representante verificado: {{ patient.representative.name }} ·
            {{ representativeRelationshipLabel(patient.representative.relationship) }}.
          </template>
          <template v-else>
            Sin representante verificado: solo puede declarar el paciente. Se rechazará una
            declaración de representante no verificado.
          </template>
        </p>
        <p data-testid="patient-consent-recorder-note" class="text-xs text-muted">
          Registrado por: {{ session.displayName }} · presencial · aviso vigente.
        </p>
        <p v-if="consentError" data-testid="patient-consent-error" class="text-xs text-[var(--color-danger)]" role="alert">
          {{ consentError }}
        </p>
        <div class="flex flex-wrap gap-2">
          <AppButton data-testid="patient-consent-save" size="sm" @click="recordConsent">
            Guardar
          </AppButton>
          <AppButton data-testid="patient-consent-cancel" variant="ghost" size="sm" @click="cancelForm">
            Cancelar
          </AppButton>
        </div>
      </FormSection>
      <p v-if="consentNotice" data-testid="patient-consent-notice" class="text-xs text-primary" role="status">
        {{ consentNotice }}
      </p>
    </div>

    <AppDisclosure
      id="patient-consent-history-disclosure"
      title="Historial"
      :initially-open="false"
    >
      <div v-if="patient.consent.length" data-testid="patient-consent-history">
        <Timeline :items="consentTimeline" />
      </div>
      <p v-else data-testid="patient-consent-empty" class="text-sm text-muted">
        Sin declaraciones de consentimiento registradas para este paciente.
      </p>
    </AppDisclosure>
  </div>
</template>
