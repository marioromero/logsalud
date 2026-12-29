<script setup lang="ts">
import { ref } from "vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import AppModal from "../../Components/AppModal.vue";
import {
  bookingKind,
  type AppointmentPriceItem,
  type PublicAppointment,
  type PublicBookingView,
} from "../Shared/agenda";
import BookingForm from "./BookingForm.vue";
import BookingPriceBreakdown from "./BookingPriceBreakdown.vue";
import {
  retryBookingConfirmationEmail,
  type BookingEmailOutcome,
} from "./bookingNotifications";

const props = withDefaults(
  defineProps<{
    practiceId: string;
    returning?: boolean;
  }>(),
  { returning: false },
);

const created = ref<PublicBookingView | null>(null);
const emailOutcome = ref<BookingEmailOutcome | null>(null);
const confirmationBreakdownOpen = ref(false);
const emit = defineEmits<{
  (event: "close"): void;
}>();

function appointmentItems(appointment: PublicAppointment): AppointmentPriceItem[] {
  if (bookingKind(appointment) === "initial") {
    return [];
  }
  const price = appointment.price;
  if (Array.isArray(price.items) && price.items.length) {
    return price.items.map((item) => ({
      treatmentId: item.treatmentId,
      treatmentName: item.treatmentName,
      variant: item.variant,
      durationMinutes: item.durationMinutes,
      catalogPriceClp: item.catalogPriceClp ?? 0,
      agreedPriceClp: item.agreedPriceClp ?? 0,
      adjustmentClp: item.adjustmentClp ?? 0,
    }));
  }
  return [
    {
      treatmentId: price.treatmentId ?? "",
      treatmentName: price.treatmentName ?? "",
      variant: price.variant,
      durationMinutes: price.durationMinutes,
      catalogPriceClp: price.baseClp ?? 0,
      agreedPriceClp: price.baseClp ?? 0,
      adjustmentClp: 0,
    },
  ];
}

function confirmationTreatmentNames(appointment: PublicAppointment): string {
  if (bookingKind(appointment) === "initial") {
    return "";
  }
  return appointmentItems(appointment)
    .map((item) => item.treatmentName)
    .join(" + ");
}

function hasVisiblePrice(appointment: PublicAppointment): boolean {
  return (
    appointment.price.totalClp !== undefined ||
    (appointment.variant === "home" && appointment.price.surchargeClp !== undefined)
  );
}

function onBooked(appointment: PublicBookingView, email: BookingEmailOutcome): void {
  created.value = appointment;
  emailOutcome.value = email;
  confirmationBreakdownOpen.value = false;
}

function retryEmail(): void {
  if (!created.value || emailOutcome.value?.status === "sent") {
    return;
  }
  const outcome = retryBookingConfirmationEmail(created.value.id);
  if (outcome) {
    emailOutcome.value = outcome;
  }
}

function acceptReceipt(): void {
  created.value = null;
  emailOutcome.value = null;
  confirmationBreakdownOpen.value = false;
  emit("close");
}

function formatWhen(date: string, start: string): string {
  return `${date.split("-").reverse().join("/")} ${start}`;
}
</script>

<template>
  <AppCard data-testid="public-booking">
    <div v-if="!created" class="grid gap-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h1 class="text-xl font-bold tracking-tight text-ink">Reservar hora</h1>
        <AppButton size="sm" variant="ghost" data-testid="booking-close" @click="emit('close')">
          Cerrar
        </AppButton>
      </div>

      <BookingForm
        :practice-id="props.practiceId"
        :returning="props.returning"
        mode="public"
        @booked="onBooked"
      />
    </div>

    <AppModal
      :open="Boolean(created)"
      title="Reserva confirmada"
      size="wide"
      bounded
      @close="acceptReceipt"
    >
      <section
        v-if="created"
        data-testid="booking-confirmation"
        class="grid gap-4 outline-none"
      >
        <p data-testid="booking-confirmation-summary" class="grid gap-1 text-sm text-ink">
          <strong data-testid="booking-confirmation-when" class="text-base font-semibold text-ink">
            {{ formatWhen(created.date, created.start) }}
          </strong>
          <span data-testid="booking-confirmation-professional">{{ created.professionalName }}</span>
          <span
            v-if="bookingKind(created) === 'initial' && created.specialtyName"
            data-testid="booking-confirmation-specialty"
          >
            {{ created.specialtyName }}
          </span>
          <template v-if="bookingKind(created) !== 'initial'">
            <span data-testid="booking-confirmation-treatments">
              {{ confirmationTreatmentNames(created) }}
            </span>
            <span data-testid="booking-confirmation-duration">
              {{ created.price.durationMinutes }} min
            </span>
          </template>
          <span data-testid="booking-confirmation-modality">
            {{ created.variant === "home" ? "Domicilio" : "Consulta" }}
          </span>
          <span
            v-if="created.variant === 'home' && created.price.address"
            data-testid="booking-confirmation-address"
            class="break-words"
          >
            {{ created.price.address }}
          </span>
        </p>

        <div v-if="hasVisiblePrice(created)">
          <BookingPriceBreakdown
            v-model:open="confirmationBreakdownOpen"
            prefix="confirmation"
            audience="patient"
            :kind="bookingKind(created)"
            :show-prices="created.price.totalClp !== undefined"
            :items="appointmentItems(created)"
            :total-clp="created.price.totalClp ?? null"
            :subtotal-clp="created.price.subtotalClp ?? created.price.baseClp ?? null"
            :surcharge-clp="created.price.surchargeClp ?? 0"
            :sector-description="created.price.sectorDescription ?? null"
            :show-surcharge="created.variant === 'home' && created.price.surchargeClp !== undefined"
          />
        </div>

        <div
          v-if="emailOutcome"
          data-testid="booking-confirmation-email"
          :data-status="emailOutcome.status"
          class="grid gap-2 rounded-lg border border-line bg-canvas p-3 text-sm text-ink"
        >
          <p data-testid="booking-confirmation-email-message">{{ emailOutcome.message }}</p>
          <div v-if="emailOutcome.status === 'failed'">
            <AppButton data-testid="booking-email-retry" size="sm" variant="secondary" @click="retryEmail">
              Reintentar envío de correo
            </AppButton>
          </div>
        </div>
      </section>
      <template #actions>
        <AppButton data-testid="booking-confirmation-accept" @click="acceptReceipt">
          Aceptar
        </AppButton>
      </template>
    </AppModal>
  </AppCard>
</template>
