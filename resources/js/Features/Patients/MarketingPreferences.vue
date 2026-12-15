<script setup lang="ts">
import { ref } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppModal from "../../Components/AppModal.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import {
  TRANSACTIONAL_DETAIL,
  TRANSACTIONAL_LABEL,
  consentPreferenceLabel,
  type MarketingPreferenceView,
} from "../Shared/patients";
import { createMockPatientsAdapter } from "./adapters";

const adapter = createMockPatientsAdapter();

const token = ref("");
const reviewedToken = ref("");
const preference = ref<MarketingPreferenceView | null>(null);
const error = ref("");
const feedback = ref("");
const confirmOpen = ref(false);

const SCOPE_LABELS: Record<MarketingPreferenceView["scope"], string> = {
  patient: "Paciente",
  public_booking: "Reserva pública",
};

function review(): void {
  error.value = "";
  feedback.value = "";
  preference.value = null;
  const clean = token.value.trim();
  if (!clean) {
    error.value = "Ingresa el código de baja de marketing.";
    return;
  }
  const result = adapter.reviewMarketingToken(clean);
  if (result.status !== "valid") {
    error.value = result.message;
    return;
  }
  reviewedToken.value = clean;
  preference.value = result.data;
  if (result.data.alreadyWithdrawn) {
    feedback.value =
      "Respuesta idempotente: este código ya fue dado de baja y no tiene comunicaciones de marketing activas.";
  } else if (!result.data.canWithdraw) {
    feedback.value =
      "No hay comunicaciones de marketing activas para este código. Las comunicaciones necesarias de reserva y atención se mantienen.";
  }
}

function openConfirm(): void {
  if (!preference.value?.canWithdraw) {
    return;
  }
  error.value = "";
  confirmOpen.value = true;
}

function cancelConfirm(): void {
  confirmOpen.value = false;
}

function confirmWithdraw(): void {
  confirmOpen.value = false;
  error.value = "";
  feedback.value = "";
  const result = adapter.withdrawMarketing(reviewedToken.value);
  if (result.status !== "valid") {
    preference.value = null;
    error.value = result.message;
    return;
  }
  preference.value = result.data.preference;
  if (result.data.alreadyWithdrawn) {
    feedback.value =
      "Este código ya no tiene comunicaciones de marketing activas (respuesta idempotente; no se registró un nuevo cambio).";
  } else if (result.data.preference.marketing === "withdrawn") {
    feedback.value =
      "Baja de comunicaciones de marketing registrada. Solo se detienen las comunicaciones opcionales; las comunicaciones necesarias de la reserva y la atención se mantienen.";
  } else {
    feedback.value =
      "También puedes consultar la preferencia. No hay comunicaciones de marketing activas para dar de baja.";
  }
}

function preferenceTone(decision: MarketingPreferenceView["marketing"]): "success" | "warning" | "danger" | "neutral" {
  if (decision === "granted") {
    return "success";
  }
  if (decision === "declined") {
    return "warning";
  }
  if (decision === "withdrawn") {
    return "danger";
  }
  return "neutral";
}
</script>

<template>
  <AppCard
    title="Preferencias de marketing y baja"
    caption="Gestión acotada por código. No muestra datos del paciente ni abre un portal clínico."
    data-testid="marketing-preferences"
  >
    <div class="grid gap-4">
      <form class="flex flex-wrap items-end gap-2" @submit.prevent="review">
        <label class="min-w-0 flex-1 text-sm font-medium text-ink">
          Código de baja de marketing
          <input
            v-model="token"
            data-testid="marketing-token-input"
            type="text"
            autocomplete="off"
            placeholder="baja-…"
            class="field mt-1.5"
          />
        </label>
        <AppButton data-testid="marketing-review" type="submit" size="sm" variant="secondary">
          Consultar preferencia
        </AppButton>
      </form>

      <p data-testid="marketing-transactional-note" class="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-muted">
        {{ TRANSACTIONAL_LABEL }}. {{ TRANSACTIONAL_DETAIL }} La baja solo afecta al marketing.
      </p>

      <AppAlert v-if="error" data-testid="marketing-error" title="Código no válido" tone="danger" role="alert">
        {{ error }}
      </AppAlert>

      <section
        v-if="preference"
        data-testid="marketing-preference"
        class="grid gap-3 rounded-lg border border-line bg-canvas p-3"
      >
        <dl class="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
          <div>
            <dt class="text-xs text-muted">Alcance del código</dt>
            <dd data-testid="marketing-scope" class="text-ink">
              {{ SCOPE_LABELS[preference.scope] }} · consulta {{ preference.practiceId }}
            </dd>
          </div>
          <div>
            <dt class="text-xs text-muted">Preferencia actual de marketing</dt>
            <dd class="mt-1 flex items-center gap-2">
              <StatusBadge
                data-testid="marketing-current"
                :label="consentPreferenceLabel(preference.marketing)"
                :tone="preferenceTone(preference.marketing)"
              />
            </dd>
          </div>
        </dl>
        <p v-if="preference.canWithdraw" data-testid="marketing-withdraw-note" class="text-xs text-muted">
          Hay comunicaciones de marketing activas. La baja requiere confirmación explícita y no
          modifica las comunicaciones necesarias de la reserva ni la atención.
        </p>
        <p v-else-if="preference.alreadyWithdrawn" data-testid="marketing-withdraw-note" class="text-xs text-muted">
          Este código ya fue dado de baja. Repetir la baja entrega la misma respuesta sin duplicar
          registros.
        </p>
        <p v-else data-testid="marketing-withdraw-note" class="text-xs text-muted">
          No hay comunicaciones de marketing activas para este código. Las comunicaciones
          necesarias se mantienen.
        </p>
        <div class="flex flex-wrap gap-2">
          <AppButton
            v-if="preference.canWithdraw"
            data-testid="marketing-withdraw-open"
            size="sm"
            variant="danger"
            @click="openConfirm"
          >
            Dar de baja comunicaciones de marketing
          </AppButton>
        </div>
      </section>

      <p v-if="feedback" data-testid="marketing-feedback" class="text-xs text-primary" role="status">
        {{ feedback }}
      </p>

      <AppModal
        :open="confirmOpen"
        title="Confirmar baja de comunicaciones de marketing"
        description="Solo se detendrán las comunicaciones opcionales de marketing."
        tone="danger"
        @close="cancelConfirm"
      >
        <p class="text-sm text-ink">
          Confirma que deseas dar de baja las comunicaciones de marketing asociadas a este código.
          Las comunicaciones necesarias de la reserva y la atención no se modifican y este código no
          habilita acceso a un portal ni a datos clínicos.
        </p>
        <template #actions>
          <AppButton data-testid="marketing-withdraw-cancel" variant="ghost" size="sm" @click="cancelConfirm">
            Cancelar
          </AppButton>
          <AppButton data-testid="marketing-withdraw-confirm" variant="danger" size="sm" @click="confirmWithdraw">
            Confirmar baja
          </AppButton>
        </template>
      </AppModal>

      <p class="text-xs text-muted" data-testid="marketing-no-campaigns">
        Sin campañas reales, correos reales ni URLs externas en este entorno de evaluación. La
        preferencia queda registrada como evidencia local solo en memoria mientras esta vista siga
        abierta y se reinicia al recargar; los códigos fijos de la consulta permiten repetir el
        flujo.
      </p>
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
</style>
