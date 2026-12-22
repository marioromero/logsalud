<script setup lang="ts">
import { computed, ref } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import {
  APPOINTMENT_STATUS_LABELS,
  type PublicAppointment,
  type PublicAppointmentPriceItem,
  type PublicBookingView,
} from "../Shared/agenda";
import type { BookingConsentIssue } from "../Shared/patients";
import { createMockPatientsAdapter } from "../Patients/adapters";
import { bookingConsentSummary } from "../Patients/consentStatus";
import { openConsentRoute } from "../Patients/navigation";
import BookingForm from "./BookingForm.vue";
import BookingPriceBreakdown from "./BookingPriceBreakdown.vue";
import PatientAppointmentManager from "./PatientAppointmentManager.vue";

const props = defineProps<{ practiceId: string }>();

const patientsAdapter = createMockPatientsAdapter();
const created = ref<PublicBookingView | null>(null);
const consent = ref<BookingConsentIssue | null>(null);
const retryError = ref("");
const manageToken = ref("");
const tokenInput = ref("");
const tokenError = ref("");
const showForm = ref(true);
const confirmationBreakdownOpen = ref(false);
const emit = defineEmits<{ (event: "close"): void }>();

function appointmentItems(appointment: PublicAppointment): PublicAppointmentPriceItem[] {
  const price = appointment.price;
  if (Array.isArray(price.items) && price.items.length) {
    return price.items;
  }
  return [
    {
      treatmentId: price.treatmentId,
      treatmentName: price.treatmentName,
      variant: price.variant,
      durationMinutes: price.durationMinutes,
      catalogPriceClp: price.baseClp,
      agreedPriceClp: price.baseClp,
      adjustmentClp: 0,
    },
  ];
}

function confirmationTitle(appointment: PublicAppointment): string {
  return appointmentItems(appointment)
    .map((item) => item.treatmentName)
    .join(" + ");
}

function onBooked(appointment: PublicBookingView, issue: BookingConsentIssue | null): void {
  created.value = appointment;
  consent.value = issue;
  retryError.value = "";
  manageToken.value = appointment.privateToken;
  tokenInput.value = appointment.privateToken;
  tokenError.value = "";
  confirmationBreakdownOpen.value = false;
}

const consentSummary = computed(() =>
  created.value ? bookingConsentSummary(props.practiceId, created.value.id) : null,
);

function retryConsentSend(): void {
  if (!created.value) {
    return;
  }
  retryError.value = "";
  const result = patientsAdapter.retryBookingConsentSend(
    props.practiceId,
    created.value.id,
    created.value.privateToken,
  );
  if (result.status !== "valid") {
    retryError.value = result.message;
    return;
  }
  consent.value = result.data;
}

function openConsent(link: string): void {
  const token = new URL(link, window.location.origin).searchParams.get("consent") ?? "";
  if (token) {
    openConsentRoute(token);
  }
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
  consent.value = null;
  retryError.value = "";
  manageToken.value = "";
  tokenInput.value = "";
  tokenError.value = "";
  confirmationBreakdownOpen.value = false;
}

function formatWhen(date: string, start: string): string {
  return `${date.split("-").reverse().join("/")} ${start}`;
}
</script>

<template>
  <AppCard accent="primary" title="Reservar hora" data-testid="public-booking">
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
          {{ formatWhen(created.date, created.start) }} · {{ confirmationTitle(created) }} ·
          {{ created.variant === "home" ? "Domicilio" : "Consulta" }} ·
          {{ created.professionalName }} ·
          {{ created.price.durationMinutes }} min ·
          {{ APPOINTMENT_STATUS_LABELS[created.status] }}
        </p>
        <div class="mt-2">
          <BookingPriceBreakdown
            v-model:open="confirmationBreakdownOpen"
            prefix="confirmation"
            audience="patient"
            :items="appointmentItems(created)"
            :total-clp="created.price.totalClp"
            :subtotal-clp="created.price.subtotalClp ?? created.price.baseClp"
            :surcharge-clp="created.price.surchargeClp"
            :sector-description="created.price.sectorDescription"
            :show-surcharge="created.variant === 'home'"
          />
        </div>
        <div
          v-if="consentSummary && consentSummary.status !== 'none'"
          class="mt-2 flex flex-wrap items-center gap-2"
        >
          <StatusBadge
            data-testid="booking-consent-status"
            :label="consentSummary.label"
            :tone="consentSummary.status === 'review' ? 'danger' : 'warning'"
          />
        </div>
        <div v-if="consent" class="mt-2 grid gap-2">
          <AppAlert
            v-if="!consent.sent"
            data-testid="booking-consent-error"
            title="No se pudo enviar el enlace"
            tone="warning"
            role="alert"
          >
            <AppButton
              data-testid="booking-consent-retry"
              size="sm"
              variant="secondary"
              class="mt-1"
              @click="retryConsentSend"
            >
              Reintentar envío
            </AppButton>
          </AppAlert>
          <p v-if="retryError" data-testid="booking-consent-retry-error" class="text-xs text-[var(--color-danger)]" role="alert">
            {{ retryError }}
          </p>
          <a
            v-if="consent.sent"
            :href="consent.link"
            data-testid="booking-consent-link"
            class="text-xs font-medium text-primary underline underline-offset-2"
            @click.prevent="openConsent(consent.link)"
          >
            Abrir enlace de consentimiento
          </a>
        </div>
        <p class="mt-2">
          Código privado de gestión:
          <code data-testid="booking-token" class="break-all rounded bg-surface px-1 py-0.5 text-ink">{{ created.privateToken }}</code>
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
