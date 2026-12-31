<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppChoice from "../../Components/AppChoice.vue";
import AppDisclosure from "../../Components/AppDisclosure.vue";
import AppOperationFeedback from "../../Components/AppOperationFeedback.vue";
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
  formatTimestamp,
  marketingLink,
  representativeRelationshipLabel,
  type ConsentChoice,
  type ConsentPurpose,
  type ConsentRequestVerified,
  type ConsentResponseOutcome,
  type PublicConsentRequestStatus,
  type PublicConsentRequestView,
} from "../Shared/patients";
import { createMockPatientsAdapter } from "./adapters";
import ConsentNotice from "./ConsentNotice.vue";
import { openMarketingRoute } from "./navigation";

const props = withDefaults(
  defineProps<{
    directToken?: string;
    embedded?: boolean;
  }>(),
  {
    directToken: "",
    embedded: false,
  },
);

const adapter = createMockPatientsAdapter();
const qaMode = isQaMode();
const { ack, showAck, dismissToast, acknowledge } = useOperationFeedback();

const reviewedToken = ref("");
const view = ref<PublicConsentRequestView | null>(null);
const error = ref("");
const verified = ref<ConsentRequestVerified | null>(null);
const requesting = ref(false);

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

function setChoice(purpose: ConsentPurpose, value: ConsentChoice): void {
  choices[purpose] = value;
}

const hasVerified = computed(() => Boolean(verified.value));
const requestOnly = computed(
  () =>
    view.value !== null &&
    (view.value.status === "request_only" || view.value.status === "link_expired"),
);
const outcomeStatus = computed<PublicConsentRequestStatus | null>(() => {
  const current = view.value?.status;
  return current === "invalid" ||
    current === "expired" ||
    current === "revoked" ||
    current === "responded"
    ? current
    : null;
});
const verifiedName = computed(() => verified.value?.patientName ?? "");
const noticeAssignedNames = computed(() => verified.value?.assignedProfessionals ?? []);
const practiceName = computed(
  () => verified.value?.practiceName ?? view.value?.practiceName ?? "",
);
const privacySummary = computed(() => {
  const consultation = practiceName.value.trim();
  if (!consultation) {
    return "";
  }
  return `${consultation} trata sus datos personales y de salud para gestionar y prestar su atención. El profesional responsable de la consulta actúa como responsable del tratamiento.`;
});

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
  consentError.value = "";
  consentReceipt.value = null;
  verified.value = null;
  choices.care = "";
  choices.data = "";
  choices.marketing = "";
  simulateFailure.value = false;
}

function applyVerified(data: ConsentRequestVerified): void {
  verified.value = data;
  view.value = null;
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
  if (result.data.status === "ready") {
    const direct = adapter.verifyConsentRequest(clean);
    if (direct.status !== "valid") {
      const refreshed = adapter.reviewConsentRequest(clean);
      if (refreshed.status === "valid" && refreshed.data.status !== "ready") {
        view.value = refreshed.data;
      } else {
        error.value = direct.message;
      }
      return;
    }
    applyVerified(direct.data);
    return;
  }
  view.value = result.data;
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

async function requestEmail(): Promise<void> {
  if (requesting.value || !reviewedToken.value) {
    return;
  }
  requesting.value = true;
  const result = adapter.requestConsentEmail(reviewedToken.value);
  requesting.value = false;
  if (result.status !== "valid") {
    showAck({
      title: "No se pudo solicitar el enlace",
      message: result.message,
      tone: "danger",
    });
    reviewWith(reviewedToken.value);
    return;
  }
  showAck({
    title: "Solicitud recibida",
    message: result.data.message,
  });
}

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
      ...CONSENT_PURPOSES.map(
        (purpose) =>
          `${CONSENT_PURPOSE_LABELS[purpose]}: ${CONSENT_DECISION_LABELS[result.data.choices[purpose]]}`,
      ),
      `Declarante: ${result.data.declarantName} (${CONSENT_DECLARANT_LABELS[result.data.declarant]}).`,
      `Fecha: ${formatTimestamp(result.data.respondedAt)} · Versión: ${result.data.noticeVersion}`,
    ],
  });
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
        v-if="outcomeStatus && view"
        data-testid="invitation-outcome"
        :data-status="outcomeStatus"
        class="grid gap-2"
      >
        <div class="flex flex-wrap items-center gap-2">
          <StatusBadge :label="outcomeLabel(outcomeStatus)" :tone="outcomeTone(outcomeStatus)" />
          <p data-testid="invitation-outcome-title" class="text-sm font-semibold text-ink">
            {{ outcomeTitle(outcomeStatus) }}
          </p>
        </div>
        <p data-testid="invitation-outcome-message" class="text-xs text-muted">
          {{ outcomeMessage(outcomeStatus) }}
        </p>
      </section>

      <section
        v-if="requestOnly && view"
        data-testid="invitation-request-only"
        :data-status="view.status"
        class="grid gap-3"
      >
        <p data-testid="invitation-request-only-message" class="text-sm text-ink">
          {{
            view.status === "link_expired"
              ? "El enlace de este correo expiró. Puedes solicitar uno nuevo a tu correo."
              : "Puedes solicitar un nuevo enlace de consentimiento a tu correo."
          }}
        </p>
        <div>
          <AppButton
            data-testid="invitation-request-email"
            size="sm"
            :loading="requesting"
            @click="requestEmail"
          >
            Enviar enlace a mi correo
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

        <div v-if="!consentReceipt" class="grid gap-3">
          <fieldset
            v-for="purpose in CONSENT_PURPOSES"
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
                :model-value="choices[purpose]"
                label="Acepto"
                @update:model-value="setChoice(purpose, $event as ConsentChoice)"
              />
              <AppChoice
                :id="'invitation-consent-' + purpose + '-decline'"
                kind="radio"
                variant="segmented"
                :name="'invitation-consent-' + purpose"
                value="decline"
                :model-value="choices[purpose]"
                label="No acepto"
                @update:model-value="setChoice(purpose, $event as ConsentChoice)"
              />
            </div>
          </fieldset>
        </div>

        <AppChoice
          v-if="qaMode && !consentReceipt"
          id="invitation-consent-simulate-failure"
          v-model="simulateFailure"
          label="Simular fallo al guardar (solo QA)"
        />

        <p
          v-if="consentError"
          data-testid="invitation-consent-error"
          class="text-xs text-[var(--color-danger)]"
          role="alert"
        >
          {{ consentError }}
        </p>
        <div v-if="!consentReceipt">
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
          v-if="consentReceipt"
          data-testid="invitation-consent-confirmation"
          class="grid gap-2 text-xs text-muted"
        >
          <p class="text-sm font-semibold text-ink">Resumen de tus decisiones</p>
          <ul class="grid gap-1">
            <li
              v-for="purpose in CONSENT_PURPOSES"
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

      <AppOperationFeedback
        :ack="ack"
        @dismiss-toast="dismissToast"
        @acknowledge="acknowledge"
      />
    </div>
  </component>
</template>
