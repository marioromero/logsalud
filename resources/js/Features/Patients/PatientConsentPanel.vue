<script setup lang="ts">
import { computed, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppChoice from "../../Components/AppChoice.vue";
import AppDisclosure from "../../Components/AppDisclosure.vue";
import AppSelect from "../../Components/AppSelect.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import Timeline from "../../Components/Timeline.vue";
import type { TimelineItem } from "../../Types";
import { isQaMode } from "../Identity/qa";
import { useIdentityPreview } from "../Identity/useIdentityPreview";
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
  CONSENT_REQUEST_STATUS_LABELS,
  CONSENT_REQUEST_STATUS_TONES,
  consentPreferenceLabel,
  currentConsentPreference,
  effectiveConsentRequestStatus,
  formatTimestamp,
  latestConsentEvent,
  maskEmail,
  representativeRelationshipLabel,
  representativeVerifiedContact,
  type ConsentRecipientKind,
  type Patient,
} from "../Shared/patients";
import { createMockPatientsAdapter } from "./adapters";
import { assignedProfessionalNames } from "./consentStatus";
import ConsentNotice from "./ConsentNotice.vue";
import { patientsRevision } from "./storage";

const props = defineProps<{
  practiceId: string;
  session: MockSession;
  patient: Patient;
}>();

const emit = defineEmits<{
  (event: "changed", patient: Patient, notice: string): void;
}>();

const preview = useIdentityPreview();
const adapter = createMockPatientsAdapter();
const qaMode = isQaMode();
const practiceName = computed(() => preview.activePractice.value.displayName);

const currentPatient = ref<Patient>(props.patient);
watch(
  () => props.patient,
  (patient) => {
    currentPatient.value = patient;
  },
);

const recipient = ref<ConsentRecipientKind>("patient");
const simulateFailure = ref(false);
const sending = ref(false);
const copying = ref(false);
const sendError = ref("");
const retryable = ref(false);
const feedback = ref("");

const hasRepresentative = computed(() => currentPatient.value.representative !== null);
const verifiedRepresentativeContact = computed(() =>
  representativeVerifiedContact(currentPatient.value),
);
const hasVerifiedRepresentative = computed(() => verifiedRepresentativeContact.value !== null);
const recipientOptions = computed(() => {
  const options = [{ value: "patient", label: "Paciente" }];
  if (currentPatient.value.representative && hasVerifiedRepresentative.value) {
    options.push({
      value: "representative",
      label: `Representante · ${currentPatient.value.representative.name}`,
    });
  }
  return options;
});

watch(
  hasVerifiedRepresentative,
  (available) => {
    if (!available && recipient.value === "representative") {
      recipient.value = "patient";
    }
  },
);

const assignedNames = computed(() => {
  if (currentPatient.value.status !== "verified") {
    return [];
  }
  return assignedProfessionalNames(
    props.practiceId,
    currentPatient.value.authorizedProfessionalIds,
  );
});

const lastRequest = computed(
  () => currentPatient.value.consentRequests[currentPatient.value.consentRequests.length - 1] ?? null,
);
const lastStatus = computed(() => effectiveConsentRequestStatus(lastRequest.value));
const lastStatusLabel = computed(() => CONSENT_REQUEST_STATUS_LABELS[lastStatus.value]);
const lastStatusTone = computed(() => CONSENT_REQUEST_STATUS_TONES[lastStatus.value]);

const latestFailedAttempt = computed(() => {
  const request = lastRequest.value;
  if (!request) {
    return null;
  }
  const attempt = request.deliveryAttempts[request.deliveryAttempts.length - 1];
  return attempt && !attempt.success && Boolean(request.sentAt) ? attempt : null;
});

const requestMeta = computed(() => {
  const request = lastRequest.value;
  if (!request) {
    return "";
  }
  if (request.status === "responded") {
    const date = request.respondedAt ?? request.sentAt ?? request.createdAt;
    const channel =
      request.deliveryChannel === "email"
        ? `Correo · ${maskEmail(request.recipientEmail)}`
        : "Enlace";
    return `${formatTimestamp(date)} · ${channel}`;
  }
  if (request.sentAt) {
    return `${formatTimestamp(request.sentAt)} · Correo · ${maskEmail(request.recipientEmail)}`;
  }
  if (request.status === "send_error" || request.lastAttemptAt) {
    return `${formatTimestamp(request.lastAttemptAt ?? request.createdAt)} · Correo · ${maskEmail(request.recipientEmail)}`;
  }
  return `${formatTimestamp(request.createdAt)} · Enlace`;
});

const currentPreferences = computed(() =>
  CONSENT_PURPOSES.map((purpose) => {
    const decision = currentConsentPreference(currentPatient.value.consent, purpose);
    const event = latestConsentEvent(currentPatient.value.consent, purpose);
    return {
      purpose,
      label: CONSENT_PURPOSE_SHORT_LABELS[purpose],
      decision,
      decisionLabel: consentPreferenceLabel(decision),
      tone: decision === "undeclared" ? "neutral" : CONSENT_DECISION_TONES[decision],
      date: event ? formatTimestamp(event.at) : "",
      version: event?.noticeVersion ?? "",
    };
  }),
);

const consentTimeline = computed<TimelineItem[]>(() =>
  currentPatient.value.consent.map((event) => ({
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

const requestTimeline = computed<TimelineItem[]>(() => {
  const items: TimelineItem[] = [];
  for (const request of currentPatient.value.consentRequests.slice().reverse()) {
    const target = `${request.recipient === "representative" ? "Representante autorizado/a" : "Paciente"} · ${maskEmail(request.recipientEmail)}`;
    if (request.respondedAt) {
      items.push({
        id: `${request.id}-response`,
        action: "Solicitud · Respondida",
        date: formatTimestamp(request.respondedAt),
        user: target,
        status: request.deliveryChannel === "email" ? "Correo" : "Enlace",
      });
    }
    for (const attempt of request.deliveryAttempts.slice().reverse()) {
      items.push({
        id: attempt.id,
        action: attempt.success
          ? "Solicitud · Enviada"
          : "Solicitud · Error de envío",
        date: formatTimestamp(attempt.at),
        user: target,
        status: attempt.success ? "Correo" : "Correo · Error de envío",
      });
    }
    items.push({
      id: `${request.id}-created`,
      action: "Solicitud · Enlace generado",
      date: formatTimestamp(request.createdAt),
      user: target,
      status: "Enlace",
    });
  }
  return items;
});

function refreshPatient(): void {
  const loaded = adapter.loadPatient(props.session, props.practiceId, props.patient.id);
  if (loaded.status === "valid") {
    currentPatient.value = loaded.data;
    emit("changed", loaded.data, "");
  }
}

watch(patientsRevision, () => {
  refreshPatient();
});

function resetMessages(): void {
  sendError.value = "";
  retryable.value = false;
  feedback.value = "";
}

async function send(): Promise<void> {
  if (sending.value) {
    return;
  }
  resetMessages();
  sending.value = true;
  const result = adapter.sendConsentRequest(
    props.session,
    props.practiceId,
    props.patient.id,
    {
      recipient: recipient.value,
      simulateFailure: qaMode && simulateFailure.value,
    },
  );
  sending.value = false;
  if (result.status !== "valid") {
    sendError.value = result.message || "No se pudo enviar el correo.";
    retryable.value = true;
    refreshPatient();
    return;
  }
  simulateFailure.value = false;
  currentPatient.value = result.data.patient;
  feedback.value = "Solicitud enviada.";
  emit("changed", result.data.patient, feedback.value);
}

function retrySend(): void {
  simulateFailure.value = false;
  void send();
}

async function copy(): Promise<void> {
  if (copying.value) {
    return;
  }
  resetMessages();
  copying.value = true;
  const result = adapter.copyConsentLink(
    props.session,
    props.practiceId,
    props.patient.id,
    { recipient: recipient.value },
  );
  if (result.status !== "valid") {
    copying.value = false;
    sendError.value = result.message;
    retryable.value = false;
    refreshPatient();
    return;
  }
  currentPatient.value = result.data.patient;
  emit("changed", result.data.patient, "");
  try {
    await navigator.clipboard.writeText(result.data.link);
    feedback.value = "Enlace copiado.";
  } catch {
    sendError.value = "No se pudo copiar el enlace.";
    retryable.value = false;
  } finally {
    copying.value = false;
  }
}
</script>

<template>
  <div class="grid gap-4 text-sm" data-testid="patient-consent-panel">
    <header class="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-start">
      <h3 class="text-base font-semibold text-ink">Consentimientos</h3>
      <div class="flex flex-wrap items-end gap-2 sm:justify-end">
        <AppSelect
          v-if="hasVerifiedRepresentative"
          id="patient-consent-recipient"
          v-model="recipient"
          label="Destinatario"
          :options="recipientOptions"
          class="w-full sm:w-56"
        />
        <AppButton
          data-testid="patient-consent-send"
          size="sm"
          :loading="sending"
          @click="send"
        >
          {{ currentPatient.consentRequests.length ? "Reenviar correo" : "Enviar por correo" }}
        </AppButton>
        <AppButton
          data-testid="patient-consent-copy"
          size="sm"
          variant="secondary"
          :loading="copying"
          @click="copy"
        >
          Copiar enlace
        </AppButton>
      </div>
    </header>
    <p
      v-if="hasRepresentative && !hasVerifiedRepresentative"
      data-testid="patient-consent-recipient-note"
      class="text-xs text-muted"
    >
      Representante sin contacto verificado.
    </p>

    <AppChoice
      v-if="qaMode"
      id="patient-consent-simulate-failure"
      v-model="simulateFailure"
      label="Simular fallo de envío (solo QA)"
    />

    <div
      data-testid="patient-consent-request"
      class="grid gap-1 rounded-lg border border-line bg-canvas p-3"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="text-sm font-semibold text-ink">Última solicitud</p>
        <StatusBadge
          data-testid="patient-consent-request-status"
          :label="lastStatusLabel"
          :tone="lastStatusTone"
        />
      </div>
      <p
        v-if="requestMeta"
        data-testid="patient-consent-request-meta"
        class="text-xs text-muted"
      >
        {{ requestMeta }}
      </p>
      <p
        v-if="latestFailedAttempt"
        data-testid="patient-consent-latest-attempt-error"
        class="text-xs text-[var(--color-danger)]"
      >
        Último intento: {{ formatTimestamp(latestFailedAttempt.at) }} · Correo ·
        {{ maskEmail(lastRequest?.recipientEmail ?? "") }} · Error de envío
      </p>
    </div>

    <AppAlert
      v-if="sendError"
      data-testid="patient-consent-error"
      :title="sendError"
      tone="danger"
      role="alert"
    >
      <AppButton
        v-if="retryable"
        data-testid="patient-consent-retry"
        size="sm"
        variant="secondary"
        class="mt-2"
        @click="retrySend"
      >
        Reintentar envío
      </AppButton>
    </AppAlert>
    <p
      v-if="feedback"
      data-testid="patient-consent-feedback"
      class="text-xs text-primary"
      role="status"
    >
      {{ feedback }}
    </p>

    <section data-testid="patient-consent-decisions" class="rounded-lg border border-line bg-surface px-3 py-1">
      <div
        v-for="item in currentPreferences"
        :key="item.purpose"
        :data-testid="'patient-preference-' + item.purpose"
        class="grid grid-cols-1 gap-1 border-b border-line py-2 last:border-0 sm:grid-cols-[1.4fr_auto_auto] sm:items-center sm:gap-3"
      >
        <span class="text-sm font-medium text-ink">{{ item.label }}</span>
        <StatusBadge :label="item.decisionLabel" :tone="item.tone" />
        <span v-if="item.date" class="text-xs text-muted">
          {{ item.date }} · {{ item.version }}
        </span>
      </div>
    </section>

    <ConsentNotice
      id="patient-privacy"
      :initially-open="false"
      :practice-name="practiceName"
      :assigned-names="assignedNames"
    />

    <AppDisclosure
      id="patient-consent-history-disclosure"
      title="Historial"
      :initially-open="false"
    >
      <div class="grid gap-3">
        <div v-if="currentPatient.consent.length" data-testid="patient-consent-history">
          <Timeline :items="consentTimeline" />
        </div>
        <p v-else data-testid="patient-consent-empty" class="text-sm text-muted">
          Sin declaraciones de consentimiento registradas para este paciente.
        </p>
        <div
          v-if="requestTimeline.length"
          data-testid="patient-consent-request-history"
          class="grid gap-2"
        >
          <p class="text-xs font-semibold text-ink">Solicitudes</p>
          <Timeline :items="requestTimeline" />
        </div>
      </div>
    </AppDisclosure>
  </div>
</template>
