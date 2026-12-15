<script setup lang="ts">
import { ref } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import { formatClp } from "../../Composables/formatClp";
import { APPOINTMENT_STATUS_LABELS, type Appointment } from "../Shared/agenda";
import type { PublicConsentReceipt } from "../Shared/patients";
import BookingForm from "./BookingForm.vue";
import PatientAppointmentManager from "./PatientAppointmentManager.vue";

const props = defineProps<{ practiceId: string }>();

const created = ref<Appointment | null>(null);
const receipt = ref<PublicConsentReceipt | null>(null);
const manageToken = ref("");
const tokenInput = ref("");
const tokenError = ref("");
const showForm = ref(true);
const emit = defineEmits<{ (event: "close"): void }>();

function onBooked(appointment: Appointment, consentReceipt: PublicConsentReceipt | null): void {
  created.value = appointment;
  receipt.value = consentReceipt;
  manageToken.value = appointment.privateToken;
  tokenInput.value = appointment.privateToken;
  tokenError.value = "";
}

function openToken(): void {
  const token = tokenInput.value.trim();
  if (!token) {
    tokenError.value = "Ingresa el código de gestión de tu reserva.";
    return;
  }
  tokenError.value = "";
  manageToken.value = token;
}

function clearBooking(): void {
  created.value = null;
  receipt.value = null;
  manageToken.value = "";
  tokenInput.value = "";
  tokenError.value = "";
}

function formatWhen(date: string, start: string): string {
  return `${date.split("-").reverse().join("/")} ${start}`;
}
</script>

<template>
  <AppCard
    accent="primary"
    title="Reservar hora"
    caption="Reserva en línea con confirmación inmediata. Sin pagos, correos ni datos clínicos."
    data-testid="public-booking"
  >
    <div class="grid gap-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap gap-2">
          <AppButton
            size="sm"
            :variant="showForm ? 'primary' : 'secondary'"
            data-testid="booking-form-tab"
            :aria-pressed="showForm"
            @click="showForm = true"
          >
            Nueva reserva
          </AppButton>
          <AppButton
            v-if="created"
            size="sm"
            variant="ghost"
            data-testid="booking-clear"
            @click="clearBooking"
          >
            Limpiar confirmación
          </AppButton>
        </div>
        <AppButton size="sm" variant="ghost" data-testid="booking-close" @click="emit('close')">
          Cerrar
        </AppButton>
      </div>

      <AppAlert
        v-if="created"
        data-testid="booking-confirmation"
        title="Reserva confirmada"
        tone="success"
        role="status"
      >
        <p data-testid="booking-confirmation-summary">
          {{ formatWhen(created.date, created.start) }} · {{ created.treatmentName }} ·
          {{ created.variant === "home" ? "Domicilio" : "Consulta" }} ·
          {{ created.professionalName }} ·
          {{ formatClp(created.price.totalClp) }} · {{ created.price.durationMinutes }} min ·
          {{ APPOINTMENT_STATUS_LABELS[created.status] }}
        </p>
        <p class="mt-1">
          Código privado de gestión:
          <code data-testid="booking-token" class="break-all rounded bg-surface px-1 py-0.5 text-ink">{{ created.privateToken }}</code>
        </p>
        <p class="mt-1">
          Conserva este código: solo con él se accede a la gestión de esta reserva.
        </p>
        <p v-if="receipt" data-testid="booking-consent-confirmation" class="mt-1">
          Consentimientos registrados ({{ receipt.noticeVersion }}): atención otorgada · datos
          personales otorgados · marketing
          {{ receipt.choices.marketing === "granted" ? "otorgado" : "rechazado" }}.
        </p>
        <p v-if="receipt?.unsubscribeToken" class="mt-1">
          Código de baja de marketing (opcional):
          <code data-testid="booking-unsubscribe-token" class="break-all rounded bg-surface px-1 py-0.5 text-ink">{{ receipt.unsubscribeToken }}</code>
        </p>
        <p v-if="receipt?.unsubscribeToken" class="mt-1">
          Este código solo gestiona comunicaciones de marketing; no muestra datos clínicos ni
          habilita un portal.
        </p>
        <p v-else-if="receipt" data-testid="booking-marketing-declined-note" class="mt-1">
          Sin comunicaciones de marketing: la reserva y sus comunicaciones necesarias se mantienen.
        </p>
      </AppAlert>

      <BookingForm
        v-if="showForm"
        :practice-id="props.practiceId"
        mode="public"
        @booked="onBooked"
      />

      <section class="grid gap-3 rounded-lg border border-line bg-canvas p-3">
        <div>
          <h3 class="text-sm font-semibold text-ink">Gestionar una reserva</h3>
          <p class="mt-1 text-xs text-muted">
            Ingresa el código privado de tu reserva para cancelar o reprogramar antes del plazo
            configurado. No buscamos reservas por RUT ni mostramos datos de otras personas.
          </p>
        </div>
        <div class="flex flex-wrap items-end gap-2">
          <label class="min-w-0 flex-1 text-sm font-medium text-ink">
            Código de gestión
            <input
              v-model="tokenInput"
              data-testid="manage-token-input"
              type="text"
              autocomplete="off"
              placeholder="gestion-…"
              class="field mt-1.5"
            />
          </label>
          <AppButton size="sm" variant="secondary" data-testid="manage-token-open" @click="openToken">
            Abrir gestión
          </AppButton>
        </div>
        <p v-if="tokenError" data-testid="manage-token-error" role="alert" class="text-xs text-[var(--color-danger)]">
          {{ tokenError }}
        </p>
        <PatientAppointmentManager v-if="manageToken" :key="manageToken" :token="manageToken" />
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
</style>
