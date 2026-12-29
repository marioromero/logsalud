<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppChoice from "../../Components/AppChoice.vue";
import AppDisclosure from "../../Components/AppDisclosure.vue";
import AppField from "../../Components/AppField.vue";
import AppOperationFeedback from "../../Components/AppOperationFeedback.vue";
import AppSelect from "../../Components/AppSelect.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import Timeline from "../../Components/Timeline.vue";
import { useOperationFeedback } from "../../Composables/useOperationFeedback";
import type { TimelineItem } from "../../Types";
import { isQaMode } from "../Identity/qa";
import {
  CONSENT_CHANNEL_LABELS,
  CONSENT_DECLARANT_LABELS,
  CONSENT_DECISION_LABELS,
  CONSENT_PURPOSES,
  CONSENT_PURPOSE_LABELS,
  REPRESENTATIVE_VERIFICATION_CODE,
  VERIFICATION_CODE,
  formatTimestamp,
  marketingLink,
  representativeRelationshipLabel,
  type ConsentChoice,
  type ConsentPurpose,
  type ConsentRequestVerified,
  type ConsentResponseOutcome,
  type ConsentVerificationMethod,
  type PublicConsentRequestStatus,
  type PublicConsentRequestView,
  type SelfBookingConsentContext,
  type VerifyPatientInput,
} from "../Shared/patients";
import { createMockPatientsAdapter } from "./adapters";
import ConsentNotice from "./ConsentNotice.vue";
import { openMarketingRoute } from "./navigation";

const props = withDefaults(
  defineProps<{
    directToken?: string;
    embedded?: boolean;
    selfBookingProofToken?: string;
    selfBookingPracticeName?: string;
  }>(),
  {
    directToken: "",
    embedded: false,
    selfBookingProofToken: "",
    selfBookingPracticeName: "",
  },
);

const selfContext = defineModel<SelfBookingConsentContext | null>("selfContext", {
  default: null,
});
const selfChoices = defineModel<Record<ConsentPurpose, ConsentChoice>>("selfChoices", {
  default: () => ({ care: "", data: "", marketing: "" }),
});

const adapter = createMockPatientsAdapter();
const qaMode = isQaMode();
const { ack, showAck, dismissToast, acknowledge } = useOperationFeedback();
const selfMode = computed(() => Boolean(props.selfBookingProofToken));
const hasVerified = computed(() =>
  Boolean(verified.value || (selfMode.value && selfContext.value)),
);
const verificationVisible = computed(() =>
  selfMode.value
    ? Boolean(props.selfBookingProofToken && !selfContext.value)
    : Boolean(view.value && view.value.status === "verification_required"),
);
const visiblePurposes = computed<ConsentPurpose[]>(() => {
  if (!selfMode.value) {
    return CONSENT_PURPOSES;
  }
  const current = selfContext.value;
  if (!current) {
    return [];
  }
  const needed = new Set<ConsentPurpose>(current.requiredPurposes);
  if (current.optionalMarketing) {
    needed.add("marketing");
  }
  return CONSENT_PURPOSES.filter((purpose) => needed.has(purpose));
});
const noticeAssignedNames = computed(() =>
  selfMode.value
    ? (selfContext.value?.assignedProfessionals ?? [])
    : (verified.value?.assignedProfessionals ?? []),
);
const verifiedName = computed(() =>
  selfMode.value ? (selfContext.value?.patientName ?? "") : (verified.value?.patientName ?? ""),
);
const selfDeclarantLabel = computed(() => {
  const context = selfContext.value;
  if (!context) {
    return "";
  }
  return (
    `Declarante: ${context.declarantName} (${CONSENT_DECLARANT_LABELS[context.declarant]}` +
    (context.representativeRelationship
      ? ` · ${representativeRelationshipLabel(context.representativeRelationship)}`
      : "") +
    ")"
  );
});
const practiceName = computed(() => {
  if (verified.value?.practiceName) {
    return verified.value.practiceName;
  }
  if (selfContext.value?.practiceName) {
    return selfContext.value.practiceName;
  }
  if (props.selfBookingPracticeName) {
    return props.selfBookingPracticeName;
  }
  return view.value?.status === "verification_required" ? view.value.practiceName : "";
});
const privacySummary = computed(() => {
  const consultation = practiceName.value.trim();
  if (!consultation) {
    return "";
  }
  return `${consultation} trata sus datos personales y de salud para gestionar y prestar su atención. El profesional responsable de la consulta actúa como responsable del tratamiento.`;
});
const manualToken = ref("");
const reviewedToken = ref("");
const view = ref<PublicConsentRequestView | null>(null);
const error = ref("");

const verifyMethod = ref<ConsentVerificationMethod>("email_code");
const verifyMethodModel = computed<string>({
  get: () => verifyMethod.value,
  set: (value) => {
    verifyMethod.value = value === "representative" ? "representative" : "email_code";
  },
});
const verifyCode = ref("");
const repCode = ref("");
const verifyError = ref("");
const verified = ref<ConsentRequestVerified | null>(null);

const choices = reactive<Record<ConsentPurpose, ConsentChoice>>({
  care: "",
  data: "",
  marketing: "",
});
const consentError = ref("");
const consentReceipt = ref<ConsentResponseOutcome | null>(null);
const simulateFailure = ref(false);
const allSelected = computed(() =>
  CONSENT_PURPOSES.every(
    (purpose) => choices[purpose] === "accept" || choices[purpose] === "decline",
  ),
);

const verificationOptions = computed(() =>
  (view.value?.methods ?? []).map((method) => ({
    value: method,
    label:
      method === "email_code"
        ? "Código de verificación por correo"
        : "Código de verificación del representante",
  })),
);

function outcomeLabel(status: PublicConsentRequestStatus): string {
  if (status === "expired") return "Vencido";
  if (status === "revoked") return "Revocado";
  if (status === "responded") return "Ya utilizado";
  return "No válido";
}

function outcomeTone(status: PublicConsentRequestStatus): "warning" | "danger" | "neutral" {
  if (status === "expired") return "warning";
  if (status === "responded") return "neutral";
  return "danger";
}

function outcomeTitle(status: PublicConsentRequestStatus): string {
  if (status === "expired") return "Enlace vencido";
  if (status === "revoked") return "Enlace revocado";
  if (status === "responded") return "Enlace ya utilizado";
  return "Enlace no válido";
}

function outcomeMessage(status: PublicConsentRequestStatus): string {
  if (status === "expired") {
    return "El enlace expiró. Solicita un nuevo enlace a la consulta; no se muestran datos del paciente.";
  }
  if (status === "revoked") {
    return "Un cambio de contacto revocó este enlace. Solicita un nuevo enlace a la consulta; no se muestran datos del paciente.";
  }
  if (status === "responded") {
    return "Este enlace ya fue utilizado para responder y no permite nuevos cambios; no se muestran datos del paciente.";
  }
  return "El enlace no corresponde a una solicitud vigente o fue invalidado. Solicita un nuevo enlace a la consulta; no se muestran datos del paciente.";
}

function resetState(): void {
  verifyError.value = "";
  consentError.value = "";
  consentReceipt.value = null;
  verified.value = null;
  verifyCode.value = "";
  repCode.value = "";
  choices.care = "";
  choices.data = "";
  choices.marketing = "";
  simulateFailure.value = false;
}

function applyVerified(data: ConsentRequestVerified): void {
  verified.value = data;
  view.value = null;
  verifyCode.value = "";
  repCode.value = "";
  choices.care = "";
  choices.data = "";
  choices.marketing = "";
  consentError.value = "";
  consentReceipt.value = null;
}

function reviewWith(raw: string): void {
  error.value = "";
  resetState();
  view.value = null;
  const clean = raw.trim();
  if (!clean) {
    error.value = "Falta el enlace de consentimiento.";
    return;
  }
  const result = adapter.reviewConsentRequest(clean);
  if (result.status !== "valid") {
    error.value = result.message;
    return;
  }
  reviewedToken.value = clean;
  if (result.data.status === "verification_required" && result.data.direct) {
    const direct = adapter.verifyConsentRequest(clean, { method: "direct_email" });
    if (direct.status !== "valid") {
      error.value = direct.message;
      return;
    }
    applyVerified(direct.data);
    return;
  }
  view.value = result.data;
  if (result.data.status === "verification_required") {
    verifyMethod.value = result.data.methods.includes("email_code")
      ? "email_code"
      : (result.data.methods[0] ?? "email_code");
  }
}

function review(): void {
  reviewWith(manualToken.value);
}

watch(
  () => props.directToken,
  (token) => {
    if (token) {
      reviewWith(token);
    }
  },
  { immediate: true },
);

function submitVerification(): void {
  verifyError.value = "";
  if (selfMode.value) {
    const result = adapter.verifySelfBookingRecipient(
      props.selfBookingProofToken,
      verifyCode.value,
    );
    if (result.status !== "valid") {
      verifyError.value = result.message;
      return;
    }
    verifyCode.value = "";
    selfContext.value = result.data;
    selfChoices.value = {
      care: selfChoices.value?.care ?? "",
      data: selfChoices.value?.data ?? "",
      marketing: selfChoices.value?.marketing ?? "",
    };
    return;
  }
  const input: VerifyPatientInput =
    verifyMethod.value === "email_code"
      ? { method: "email_code", code: verifyCode.value }
      : { method: "representative", code: repCode.value };
  const result = adapter.verifyConsentRequest(reviewedToken.value, input);
  if (result.status !== "valid") {
    verifyError.value = result.message;
    return;
  }
  applyVerified(result.data);
}

function choiceValue(purpose: ConsentPurpose): ConsentChoice {
  return selfMode.value ? selfChoices.value[purpose] : choices[purpose];
}

function setChoice(purpose: ConsentPurpose, value: ConsentChoice): void {
  if (selfMode.value) {
    selfChoices.value = { ...selfChoices.value, [purpose]: value };
    return;
  }
  choices[purpose] = value;
}

watch(
  () => props.selfBookingProofToken,
  () => {
    verifyError.value = "";
    verifyCode.value = "";
  },
);

function submitConsent(): void {
  consentError.value = "";
  if (!verified.value) {
    return;
  }
  if (!allSelected.value) {
    consentError.value = "Selecciona una opción para cada consentimiento.";
    return;
  }
  const result = adapter.recordConsentResponse(reviewedToken.value, {
    care: choices.care,
    data: choices.data,
    marketing: choices.marketing,
    simulateFailure: qaMode && simulateFailure.value,
  });
  if (result.status !== "valid") {
    consentError.value = result.message;
    return;
  }
  simulateFailure.value = false;
  consentReceipt.value = result.data;
  verified.value = {
    ...verified.value,
    current: result.data.current,
    history: [...verified.value.history, ...result.data.events],
  };
  showAck({
    title: "Decisiones guardadas",
    message: "Tus decisiones de consentimiento fueron guardadas.",
    details: [
      ...sortedPurposes.map(
        (purpose) =>
          `${CONSENT_PURPOSE_LABELS[purpose]}: ${CONSENT_DECISION_LABELS[result.data.choices[purpose]]}`,
      ),
      `Declarante: ${result.data.declarantName} (${CONSENT_DECLARANT_LABELS[result.data.declarant]}).`,
      `Fecha: ${formatTimestamp(result.data.respondedAt)} · Versión: ${result.data.noticeVersion}`,
    ],
  });
}

const historyTimeline = computed<TimelineItem[]>(() => {
  const events = selfMode.value
    ? (selfContext.value?.history ?? [])
    : (verified.value?.history ?? []);
  return events.map((event) => ({
    id: event.id,
    action: `${CONSENT_PURPOSE_LABELS[event.purpose]} · ${CONSENT_DECISION_LABELS[event.decision]}`,
    date: formatTimestamp(event.at),
    user:
      `Declarante: ${event.declarantName} (${CONSENT_DECLARANT_LABELS[event.declarant]}` +
      (event.representativeRelationship
        ? ` · ${representativeRelationshipLabel(event.representativeRelationship)}`
        : "") +
      ")",
    status: `${CONSENT_CHANNEL_LABELS[event.channel]} · ${event.noticeVersion}`,
  }));
});

const sortedPurposes = CONSENT_PURPOSES;
</script>

<template>
  <component
    :is="props.embedded ? 'div' : AppCard"
    data-testid="invitation-enrollment"
    :class="props.embedded ? 'grid gap-4' : ''"
  >
    <div class="grid gap-4">
      <div class="grid gap-2">
        <h2 v-if="!props.embedded" class="text-lg font-semibold text-ink">Consentimientos</h2>
        <p v-if="practiceName" data-testid="invitation-practice-name" class="text-xs text-muted">
          {{ practiceName }}
        </p>
        <p
          v-if="privacySummary"
          data-testid="invitation-privacy-summary"
          class="text-xs text-muted"
        >
          {{ privacySummary }}
        </p>
        <ConsentNotice
          v-if="practiceName"
          :id="hasVerified ? 'invitation-privacy' : 'invitation-privacy-pre'"
          :practice-name="practiceName"
          :assigned-names="noticeAssignedNames"
          :initially-open="false"
        />
      </div>

      <form
        v-if="qaMode && !directToken && !selfMode"
        class="flex flex-wrap items-end gap-2"
        @submit.prevent="review"
      >
        <label class="min-w-0 flex-1 text-sm font-medium text-ink">
          Código de enlace (QA)
          <input
            v-model="manualToken"
            data-testid="invitation-token-input"
            type="text"
            autocomplete="off"
            placeholder="consent-…"
            class="field mt-1.5"
          />
        </label>
        <AppButton data-testid="invitation-review" type="submit" size="sm" variant="secondary">
          Revisar
        </AppButton>
      </form>

      <AppDisclosure
        v-if="qaMode && !directToken && !selfMode"
        id="invitation-examples"
        title="Enlaces fijos de prueba"
        :initially-open="false"
      >
        <ul class="space-y-1 text-xs text-muted" data-testid="invitation-fixture-codes">
          <li>
            <code class="rounded bg-canvas px-1 py-0.5 text-ink">direct-central-pac-central-002-1</code>
            · Paciente verificado (directo)
          </li>
          <li>
            <code class="rounded bg-canvas px-1 py-0.5 text-ink">direct-central-pac-central-003-1</code>
            · Representante verificado (directo)
          </li>
          <li>
            <code class="rounded bg-canvas px-1 py-0.5 text-ink">consent-central-pac-central-003-1</code>
            · Representante manual (código 739148)
          </li>
          <li>
            <code class="rounded bg-canvas px-1 py-0.5 text-ink">consent-norte-pac-norte-002-1</code>
            · Provisional manual (código 482913)
          </li>
          <li>
            <code class="rounded bg-canvas px-1 py-0.5 text-ink">consent-central-pac-central-004-1</code>
            · Vencido
          </li>
          <li>
            <code class="rounded bg-canvas px-1 py-0.5 text-ink">consent-central-revocada-001</code>
            · Revocado
          </li>
        </ul>
      </AppDisclosure>

      <AppAlert
        v-if="error"
        data-testid="invitation-error"
        title="No se pudo revisar el enlace"
        tone="danger"
        role="alert"
      >
        {{ error }}
      </AppAlert>

      <section
        v-if="!selfMode && view && view.status !== 'verification_required'"
        data-testid="invitation-outcome"
        :data-status="view.status"
        class="grid gap-2"
      >
        <div class="flex flex-wrap items-center gap-2">
          <StatusBadge :label="outcomeLabel(view.status)" :tone="outcomeTone(view.status)" />
          <p data-testid="invitation-outcome-title" class="text-sm font-semibold text-ink">
            {{ outcomeTitle(view.status) }}
          </p>
        </div>
        <p data-testid="invitation-outcome-message" class="text-xs text-muted">
          {{ outcomeMessage(view.status) }}
        </p>
      </section>

      <section
        v-if="verificationVisible"
        data-testid="invitation-pending"
        data-status="verification_required"
        class="grid gap-3"
      >
        <AppSelect
          v-if="!selfMode && view && view.methods.length > 1"
          id="invitation-verify-method"
          v-model="verifyMethodModel"
          label="Método de verificación"
          :options="verificationOptions"
        />
        <template v-if="selfMode || verifyMethod === 'email_code'">
          <AppField
            id="invitation-verify-code"
            v-model="verifyCode"
            label="Código de verificación"
          />
          <p v-if="qaMode" data-testid="invitation-verify-code-hint" class="text-xs text-muted">
            Código QA: {{ VERIFICATION_CODE }}.
          </p>
        </template>
        <template v-else>
          <AppField
            id="invitation-rep-code"
            v-model="repCode"
            label="Código de verificación"
            required
          />
          <p v-if="qaMode" data-testid="invitation-rep-code-hint" class="text-xs text-muted">
            Código QA: {{ REPRESENTATIVE_VERIFICATION_CODE }}.
          </p>
        </template>
        <p v-if="verifyError" data-testid="invitation-verify-error" class="text-xs text-[var(--color-danger)]" role="alert">
          {{ verifyError }}
        </p>
        <div>
          <AppButton data-testid="invitation-verify-submit" size="sm" @click="submitVerification">
            Verificar
          </AppButton>
        </div>
      </section>

      <section
        v-if="hasVerified"
        data-testid="invitation-verified"
        class="grid gap-3"
      >
        <p data-testid="invitation-verified-name" class="text-sm font-medium text-ink">
          {{ verifiedName }}
        </p>
        <p
          v-if="selfMode"
          data-testid="invitation-self-declarant"
          class="text-xs text-muted"
        >
          {{ selfDeclarantLabel }}
        </p>

        <div v-if="selfMode || !consentReceipt" class="grid gap-3">
          <fieldset
            v-for="purpose in visiblePurposes"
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
                :model-value="choiceValue(purpose)"
                label="Acepto"
                @update:model-value="setChoice(purpose, $event as ConsentChoice)"
              />
              <AppChoice
                :id="'invitation-consent-' + purpose + '-decline'"
                kind="radio"
                variant="segmented"
                :name="'invitation-consent-' + purpose"
                value="decline"
                :model-value="choiceValue(purpose)"
                label="No acepto"
                @update:model-value="setChoice(purpose, $event as ConsentChoice)"
              />
            </div>
          </fieldset>
        </div>

        <AppChoice
          v-if="!selfMode && qaMode && !consentReceipt"
          id="invitation-consent-simulate-failure"
          v-model="simulateFailure"
          label="Simular fallo al guardar (solo QA)"
        />

        <p v-if="!selfMode && consentError" data-testid="invitation-consent-error" class="text-xs text-[var(--color-danger)]" role="alert">
          {{ consentError }}
        </p>
        <div v-if="!selfMode && !consentReceipt">
          <AppButton
            data-testid="invitation-consent-submit"
            size="sm"
            :disabled="!allSelected"
            @click="submitConsent"
          >
            Guardar mis decisiones
          </AppButton>
        </div>

        <div
          v-if="!selfMode && consentReceipt"
          data-testid="invitation-consent-confirmation"
          class="grid gap-2 text-xs text-muted"
        >
          <p class="text-sm font-semibold text-ink">Resumen de tus decisiones</p>
          <ul class="grid gap-1">
            <li
              v-for="purpose in sortedPurposes"
              :key="purpose"
              :data-testid="'invitation-saved-' + purpose"
            >
              {{ CONSENT_PURPOSE_LABELS[purpose] }}: {{ CONSENT_DECISION_LABELS[consentReceipt.choices[purpose]] }}
            </li>
          </ul>
          <p data-testid="invitation-consent-declarant-summary">
            Declarante: {{ consentReceipt.declarantName }} ({{ CONSENT_DECLARANT_LABELS[consentReceipt.declarant] }}).
          </p>
          <p data-testid="invitation-consent-date">
            Fecha: {{ formatTimestamp(consentReceipt.respondedAt) }}
          </p>
          <p data-testid="invitation-consent-version">
            Versión del aviso: {{ consentReceipt.noticeVersion }}
          </p>
          <div v-if="consentReceipt.unsubscribeToken">
            <a
              :href="marketingLink(consentReceipt.unsubscribeToken)"
              data-testid="invitation-unsubscribe-link"
              class="font-medium text-primary underline underline-offset-2"
              @click.prevent="openMarketingRoute(consentReceipt.unsubscribeToken)"
            >
              Gestionar baja de marketing
            </a>
          </div>
          <p data-testid="invitation-no-portal">Sin portal clínico ni historial clínico.</p>
        </div>

        <AppDisclosure
          v-if="historyTimeline.length"
          id="invitation-history"
          title="Historial"
          :initially-open="false"
        >
          <div data-testid="invitation-history">
            <Timeline :items="historyTimeline" />
          </div>
        </AppDisclosure>
      </section>
    </div>

    <AppOperationFeedback :ack="ack" @dismiss-toast="dismissToast" @acknowledge="acknowledge" />
  </component>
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
