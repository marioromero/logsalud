<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppChoice from "../../Components/AppChoice.vue";
import AppDisclosure from "../../Components/AppDisclosure.vue";
import AppField from "../../Components/AppField.vue";
import AppSelect from "../../Components/AppSelect.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import Timeline from "../../Components/Timeline.vue";
import type { TimelineItem } from "../../Types";
import { isQaMode } from "../Identity/qa";
import {
  CONSENT_CHANNEL_LABELS,
  CONSENT_DECLARANT_LABELS,
  CONSENT_DECISION_LABELS,
  CONSENT_PURPOSES,
  CONSENT_PURPOSE_LABELS,
  REPRESENTATIVE_RELATIONSHIPS,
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
  type VerifyPatientInput,
} from "../Shared/patients";
import { createMockPatientsAdapter } from "./adapters";
import ConsentNotice from "./ConsentNotice.vue";
import { openMarketingRoute } from "./navigation";

const props = withDefaults(
  defineProps<{
    directToken?: string;
  }>(),
  { directToken: "" },
);

const adapter = createMockPatientsAdapter();
const qaMode = isQaMode();
const practiceName = computed(
  () =>
    verified.value?.practiceName ||
    (view.value?.status === "verification_required" ? view.value.practiceName : ""),
);
const privacySummary = computed(() => {
  const consultation = practiceName.value.trim();
  if (!consultation) {
    return "";
  }
  return `${consultation} trata sus datos personales y de salud para gestionar y prestar su atención. El profesional responsable de la consulta actúa como responsable del tratamiento.`;
});
const relationshipOptions = REPRESENTATIVE_RELATIONSHIPS.map((option) => ({
  value: option.value,
  label: option.label,
}));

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
const repName = ref("");
const repRelationship = ref("");
const repCode = ref("");
const repDeclaration = ref(false);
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

const verificationOptions = computed(() =>
  (view.value?.methods ?? []).map((method) => ({
    value: method,
    label:
      method === "email_code"
        ? "Código de verificación por correo"
        : "Código y autoridad de representante",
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
    return "Este enlace ya fue utilizado para responder. Solicita un nuevo enlace a la consulta si necesitas actualizar tus decisiones; no se muestran datos del paciente.";
  }
  return "El enlace no corresponde a una solicitud vigente o fue invalidado. Solicita un nuevo enlace a la consulta; no se muestran datos del paciente.";
}

function resetState(): void {
  verifyError.value = "";
  consentError.value = "";
  consentReceipt.value = null;
  verified.value = null;
  verifyCode.value = "";
  repName.value = "";
  repRelationship.value = "";
  repCode.value = "";
  repDeclaration.value = false;
  choices.care = "";
  choices.data = "";
  choices.marketing = "";
  simulateFailure.value = false;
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
  const input: VerifyPatientInput =
    verifyMethod.value === "email_code"
      ? { method: "email_code", code: verifyCode.value }
      : {
          method: "representative",
          code: repCode.value,
          representativeName: repName.value,
          representativeRelationship: repRelationship.value,
          declaration: repDeclaration.value,
        };
  const result = adapter.verifyConsentRequest(reviewedToken.value, input);
  if (result.status !== "valid") {
    verifyError.value = result.message;
    return;
  }
  verified.value = result.data;
  view.value = null;
  verifyCode.value = "";
  repCode.value = "";
  repDeclaration.value = false;
  choices.care = "";
  choices.data = "";
  choices.marketing = "";
  consentError.value = "";
  consentReceipt.value = null;
}

function submitConsent(): void {
  consentError.value = "";
  if (!verified.value) {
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
}

const historyTimeline = computed<TimelineItem[]>(() => {
  const events = verified.value?.history ?? [];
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
  <AppCard data-testid="invitation-enrollment">
    <div class="grid gap-4">
      <div class="grid gap-2">
        <h2 class="text-lg font-semibold text-ink">Consentimientos</h2>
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
          :id="verified ? 'invitation-privacy' : 'invitation-privacy-pre'"
          :practice-name="practiceName"
          :assigned-names="verified?.assignedProfessionals ?? []"
          :initially-open="false"
        />
      </div>

      <form
        v-if="qaMode && !directToken"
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
        v-if="qaMode && !directToken"
        id="invitation-examples"
        title="Enlaces fijos de prueba"
        :initially-open="false"
      >
        <ul class="space-y-1 text-xs text-muted" data-testid="invitation-fixture-codes">
          <li>
            <code class="rounded bg-canvas px-1 py-0.5 text-ink">consent-central-pac-central-003-1</code>
            · Representante verificado (código 739148)
          </li>
          <li>
            <code class="rounded bg-canvas px-1 py-0.5 text-ink">consent-central-pac-central-004-1</code>
            · Vencido
          </li>
          <li>
            <code class="rounded bg-canvas px-1 py-0.5 text-ink">consent-central-revocada-001</code>
            · Revocado
          </li>
          <li>
            <code class="rounded bg-canvas px-1 py-0.5 text-ink">consent-norte-pac-norte-002-1</code>
            · Paciente (código 482913)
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
        v-if="view && view.status !== 'verification_required'"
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
        v-if="view && view.status === 'verification_required'"
        data-testid="invitation-pending"
        data-status="verification_required"
        class="grid gap-3"
      >
        <AppSelect
          v-if="view.methods.length > 1"
          id="invitation-verify-method"
          v-model="verifyMethodModel"
          label="Método de verificación"
          :options="verificationOptions"
        />
        <template v-if="verifyMethod === 'email_code'">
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
          <div class="grid gap-3 sm:grid-cols-2">
            <AppField
              id="invitation-rep-name"
              v-model="repName"
              label="Nombre de la persona representante"
              required
            />
            <AppSelect
              id="invitation-rep-relationship"
              v-model="repRelationship"
              label="Vínculo o autoridad"
              :options="relationshipOptions"
              placeholder="Seleccionar vínculo"
              required
            />
          </div>
          <AppField
            id="invitation-rep-code"
            v-model="repCode"
            label="Código de verificación"
            required
          />
          <p v-if="qaMode" data-testid="invitation-rep-code-hint" class="text-xs text-muted">
            Código QA: {{ REPRESENTATIVE_VERIFICATION_CODE }}.
          </p>
          <AppChoice
            id="invitation-rep-declaration"
            v-model="repDeclaration"
            label="Declaro que cuento con autoridad verificable para representar al paciente."
          />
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
        v-if="verified"
        data-testid="invitation-verified"
        class="grid gap-3"
      >
        <p data-testid="invitation-verified-name" class="text-sm font-medium text-ink">
          {{ verified.patientName }}
        </p>

        <div class="grid gap-3">
          <fieldset
            v-for="purpose in sortedPurposes"
            :key="purpose"
            :data-testid="'invitation-choice-group-' + purpose"
            class="grid gap-1"
          >
            <legend class="text-sm font-medium text-ink">
              {{ CONSENT_PURPOSE_LABELS[purpose] }}
            </legend>
            <AppChoice
              :id="'invitation-consent-' + purpose + '-accept'"
              class="choice-row"
              kind="radio"
              :name="'invitation-consent-' + purpose"
              value="accept"
              :model-value="choices[purpose]"
              label="Acepto"
              @update:model-value="choices[purpose] = $event as ConsentChoice"
            />
            <AppChoice
              :id="'invitation-consent-' + purpose + '-decline'"
              class="choice-row"
              kind="radio"
              :name="'invitation-consent-' + purpose"
              value="decline"
              :model-value="choices[purpose]"
              label="No acepto"
              @update:model-value="choices[purpose] = $event as ConsentChoice"
            />
          </fieldset>
        </div>

        <AppChoice
          v-if="qaMode"
          id="invitation-consent-simulate-failure"
          v-model="simulateFailure"
          label="Simular fallo al guardar (solo QA)"
        />

        <p v-if="consentError" data-testid="invitation-consent-error" class="text-xs text-[var(--color-danger)]" role="alert">
          {{ consentError }}
        </p>
        <div>
          <AppButton data-testid="invitation-consent-submit" size="sm" @click="submitConsent">
            Guardar mis decisiones
          </AppButton>
        </div>

        <div
          v-if="consentReceipt"
          data-testid="invitation-consent-confirmation"
          class="grid gap-2 text-xs text-muted"
        >
          <p class="text-sm font-semibold text-ink">Decisiones guardadas</p>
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
  </AppCard>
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
:deep(input[type="radio"]:focus-visible) {
  outline: 2px solid var(--ls-focus);
  outline-offset: 2px;
}
:deep(.choice-row:has(input[type="radio"]:focus-visible)) {
  border-radius: 0.5rem;
  outline: 2px solid var(--ls-focus);
  outline-offset: 2px;
}
</style>
