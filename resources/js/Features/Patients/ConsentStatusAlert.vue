<script setup lang="ts">
import { computed, ref } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import type { MockSession } from "../Shared/identity";
import {
  CONSENT_PURPOSE_SHORT_LABELS,
  type Patient,
} from "../Shared/patients";
import { createMockPatientsAdapter } from "./adapters";
import {
  resolveAppointmentConsent,
  resolvePatientConsentView,
  type AppointmentConsentTarget,
} from "./consentStatus";

const props = withDefaults(
  defineProps<{
    practiceId: string;
    session: MockSession;
    patient?: Patient | null;
    appointment?: (AppointmentConsentTarget & { patientId?: string }) | null;
    allowActions?: boolean;
  }>(),
  { patient: null, appointment: null, allowActions: true },
);

const adapter = createMockPatientsAdapter();
const sending = ref(false);
const copying = ref(false);
const feedback = ref("");
const error = ref("");

const view = computed(() => {
  if (props.patient) {
    return resolvePatientConsentView(
      props.session,
      props.practiceId,
      props.patient.id,
    );
  }
  if (props.appointment) {
    return resolveAppointmentConsent(
      props.session,
      props.practiceId,
      props.appointment,
    );
  }
  return null;
});

const summary = computed(() => view.value?.summary ?? null);
const visible = computed(() => Boolean(summary.value && summary.value.status !== "none"));
const purposeText = computed(() => {
  const current = summary.value;
  if (!current) {
    return "";
  }
  const parts: string[] = [];
  if (current.pendingPurposes.length) {
    parts.push(
      `Pendiente: ${current.pendingPurposes
        .map((purpose) => CONSENT_PURPOSE_SHORT_LABELS[purpose])
        .join(", ")}`,
    );
  }
  if (current.rejectedPurposes.length) {
    parts.push(
      `Por revisar: ${current.rejectedPurposes
        .map((purpose) => CONSENT_PURPOSE_SHORT_LABELS[purpose])
        .join(", ")}`,
    );
  }
  return parts.join(" · ");
});

function clearMessages(): void {
  feedback.value = "";
  error.value = "";
}

async function send(): Promise<void> {
  const current = view.value;
  if (!current || sending.value) {
    return;
  }
  clearMessages();
  sending.value = true;
  if (current.owner === "patient" && current.patientId) {
    const result = adapter.sendConsentRequest(
      props.session,
      props.practiceId,
      current.patientId,
    );
    sending.value = false;
    if (result.status !== "valid") {
      error.value = result.message;
      return;
    }
    feedback.value = "Solicitud enviada.";
    return;
  }
  if (current.owner === "booking" && current.bookingId) {
    const result = adapter.sendBookingConsentRequest(
      props.session,
      props.practiceId,
      current.bookingId,
    );
    sending.value = false;
    if (result.status !== "valid") {
      error.value = result.message;
      return;
    }
    if (!result.data.sent) {
      error.value = "No se pudo enviar el correo.";
      return;
    }
    feedback.value = "Solicitud enviada.";
  }
  sending.value = false;
}

function retrySend(): void {
  void send();
}

async function copy(): Promise<void> {
  const current = view.value;
  if (!current || copying.value) {
    return;
  }
  clearMessages();
  copying.value = true;
  let link = "";
  if (current.owner === "patient" && current.patientId) {
    const result = adapter.copyConsentLink(
      props.session,
      props.practiceId,
      current.patientId,
    );
    if (result.status !== "valid") {
      copying.value = false;
      error.value = result.message;
      return;
    }
    link = result.data.link;
  } else if (current.owner === "booking" && current.bookingId) {
    const result = adapter.copyBookingConsentLink(
      props.session,
      props.practiceId,
      current.bookingId,
    );
    if (result.status !== "valid") {
      copying.value = false;
      error.value = result.message;
      return;
    }
    link = result.data.link;
  }
  if (!link) {
    copying.value = false;
    return;
  }
  try {
    await navigator.clipboard.writeText(link);
    feedback.value = "Enlace copiado.";
  } catch {
    error.value = "No se pudo copiar el enlace.";
  } finally {
    copying.value = false;
  }
}
</script>

<template>
  <div v-if="visible && summary" data-testid="consent-status-alert" class="grid gap-2">
    <AppAlert
      :title="summary.label"
      :tone="summary.status === 'review' ? 'danger' : 'warning'"
      role="status"
    >
      <p data-testid="consent-status-purposes">{{ purposeText }}</p>
      <div v-if="allowActions" class="mt-2 flex flex-wrap gap-2">
        <AppButton
          data-testid="consent-status-send"
          size="sm"
          variant="secondary"
          :loading="sending"
          @click="send"
        >
          Enviar enlace
        </AppButton>
        <AppButton
          data-testid="consent-status-copy"
          size="sm"
          variant="ghost"
          :loading="copying"
          @click="copy"
        >
          Copiar enlace
        </AppButton>
      </div>
      <div v-if="error" class="mt-2 grid gap-2">
        <p data-testid="consent-status-error" class="text-xs" role="alert">{{ error }}</p>
        <div>
          <AppButton
            data-testid="consent-status-retry"
            size="sm"
            variant="secondary"
            @click="retrySend"
          >
            Reintentar
          </AppButton>
        </div>
      </div>
      <p v-if="feedback" data-testid="consent-status-feedback" class="mt-2 text-xs" role="status">
        {{ feedback }}
      </p>
    </AppAlert>
  </div>
</template>
