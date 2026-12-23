<script setup lang="ts">
import { computed, ref } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppModal from "../../Components/AppModal.vue";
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
import InvitationEnrollment from "../Patients/InvitationEnrollment.vue";
import BookingForm from "./BookingForm.vue";
import BookingPriceBreakdown from "./BookingPriceBreakdown.vue";

const props = defineProps<{ practiceId: string }>();

const patientsAdapter = createMockPatientsAdapter();
const created = ref<PublicBookingView | null>(null);
const consent = ref<BookingConsentIssue | null>(null);
const retryError = ref("");
const confirmationBreakdownOpen = ref(false);
const consentModalOpen = ref(false);
const reviewingConsent = ref(false);
const emit = defineEmits<{
  (event: "close"): void;
  (event: "manage", token: string): void;
}>();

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
  confirmationBreakdownOpen.value = false;
  consentModalOpen.value = true;
  reviewingConsent.value = false;
}

const consentSummary = computed(() =>
  created.value ? bookingConsentSummary(props.practiceId, created.value.id) : null,
);

const consentToken = computed(() => consent.value?.request.token ?? "");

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

function closeConsentModal(): void {
  consentModalOpen.value = false;
  reviewingConsent.value = false;
}

function startConsentReview(): void {
  if (!consentToken.value) {
    return;
  }
  retryError.value = "";
  reviewingConsent.value = true;
}

function requestManage(): void {
  if (created.value) {
    emit("manage", created.value.privateToken);
  }
}

function formatWhen(date: string, start: string): string {
  return `${date.split("-").reverse().join("/")} ${start}`;
}
</script>

<template>
  <AppCard data-testid="public-booking">
    <div class="grid gap-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h1 class="text-xl font-bold tracking-tight text-ink">Reservar hora</h1>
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
        <div v-if="consent && !consentModalOpen" class="mt-2 grid gap-2">
          <AppAlert
            v-if="!consent.sent"
            data-testid="booking-consent-error"
            title="No pudimos enviar el enlace."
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
            <p v-if="retryError" data-testid="booking-consent-retry-error" class="mt-1 text-xs" role="alert">
              {{ retryError }}
            </p>
          </AppAlert>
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
        <div class="mt-2 flex flex-wrap items-center gap-2">
          <p class="text-xs text-ink">
            Código privado de gestión:
            <code data-testid="booking-token" class="break-all rounded bg-surface px-1 py-0.5 text-ink">{{ created.privateToken }}</code>
          </p>
          <AppButton
            data-testid="booking-manage"
            size="sm"
            variant="secondary"
            @click="requestManage"
          >
            Gestionar mi reserva
          </AppButton>
        </div>
      </AppAlert>

      <BookingForm
        :practice-id="props.practiceId"
        mode="public"
        @booked="onBooked"
      />
    </div>

    <AppModal
      :open="consentModalOpen"
      title="Consentimientos pendientes"
      @close="closeConsentModal"
    >
      <div class="grid gap-3">
        <template v-if="!reviewingConsent">
          <p data-testid="booking-consent-modal-copy" class="text-sm text-ink">
            Tu reserva está confirmada. Antes de realizar la atención, la consulta debe contar con las autorizaciones que correspondan para la atención y el tratamiento de datos. Puedes aceptar o rechazar cada solicitud. El marketing es opcional.
          </p>
          <p
            v-if="consent && consent.sent"
            data-testid="booking-consent-sent"
            class="text-sm font-medium text-ink"
          >
            Te enviamos un enlace a tu correo.
          </p>
          <template v-else>
            <AppAlert
              data-testid="booking-consent-error"
              title="No pudimos enviar el enlace."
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
              <p v-if="retryError" data-testid="booking-consent-retry-error" class="mt-1 text-xs" role="alert">
                {{ retryError }}
              </p>
            </AppAlert>
          </template>
        </template>
        <InvitationEnrollment
          v-else
          :direct-token="consentToken"
          embedded
        />
      </div>
      <template #actions>
        <template v-if="!reviewingConsent">
          <AppButton
            data-testid="booking-consent-later"
            variant="ghost"
            size="sm"
            @click="closeConsentModal"
          >
            Más tarde
          </AppButton>
          <AppButton
            data-testid="booking-consent-review"
            size="sm"
            :disabled="!consentToken"
            @click="startConsentReview"
          >
            Revisar ahora
          </AppButton>
        </template>
        <AppButton
          v-else
          data-testid="booking-consent-back"
          variant="ghost"
          size="sm"
          @click="closeConsentModal"
        >
          Volver a la reserva
        </AppButton>
      </template>
    </AppModal>
  </AppCard>
</template>
