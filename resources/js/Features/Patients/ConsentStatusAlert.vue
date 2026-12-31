<script setup lang="ts">
import { computed, ref } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppOperationFeedback from "../../Components/AppOperationFeedback.vue";
import { useOperationFeedback } from "../../Composables/useOperationFeedback";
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
const { toast, ack, showToast, showAck, dismissToast, acknowledge } = useOperationFeedback();
const sending = ref(false);
const copying = ref(false);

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

async function send(): Promise<void> {
  const current = view.value;
  if (!current || sending.value) {
    return;
  }
  sending.value = true;
  if (current.owner === "patient" && current.patientId) {
    const result = adapter.sendConsentRequest(
      props.session,
      props.practiceId,
      current.patientId,
    );
    sending.value = false;
    if (result.status !== "valid") {
      showAck({ title: "No se pudo enviar la solicitud", message: result.message, tone: "danger" });
      return;
    }
    showAck({
      title: "Solicitud de consentimiento simulada",
      message: "Solicitud de consentimiento simulada.",
    });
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
      showAck({ title: "No se pudo enviar la solicitud", message: result.message, tone: "danger" });
      return;
    }
    if (!result.data.sent) {
      showAck({
        title: "No se pudo enviar la solicitud",
        message: "No se pudo enviar el correo.",
        tone: "danger",
      });
      return;
    }
    showAck({
      title: "Solicitud de consentimiento simulada",
      message: "Solicitud de consentimiento simulada.",
    });
  }
  sending.value = false;
}

async function copy(): Promise<void> {
  const current = view.value;
  if (!current || copying.value) {
    return;
  }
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
      showAck({ title: "No se pudo copiar el enlace", message: result.message, tone: "danger" });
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
      showAck({ title: "No se pudo copiar el enlace", message: result.message, tone: "danger" });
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
    showToast("Enlace copiado.");
  } catch {
    showAck({
      title: "No se pudo copiar el enlace",
      message: "No se pudo copiar el enlace.",
      tone: "danger",
    });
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
    </AppAlert>
    <AppOperationFeedback
      :toast="toast"
      :ack="ack"
      @dismiss-toast="dismissToast"
      @acknowledge="acknowledge"
    />
  </div>
</template>
