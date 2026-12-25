<script setup lang="ts">
import { nextTick, ref } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import {
  APPOINTMENT_STATUS_LABELS,
  type PublicAppointment,
  type PublicAppointmentPriceItem,
  type PublicBookingView,
} from "../Shared/agenda";
import BookingForm from "./BookingForm.vue";
import BookingPriceBreakdown from "./BookingPriceBreakdown.vue";

const props = defineProps<{ practiceId: string }>();

const created = ref<PublicBookingView | null>(null);
const confirmationBreakdownOpen = ref(false);
const confirmation = ref<InstanceType<typeof AppAlert> | null>(null);
let confirmationFocusSequence = 0;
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

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

async function revealConfirmation(): Promise<void> {
  const sequence = ++confirmationFocusSequence;
  // AppModal restores focus to its trigger after the close render and one next tick.
  await nextTick();
  await nextTick();
  if (sequence !== confirmationFocusSequence) {
    return;
  }
  const target = confirmation.value?.$el;
  if (!(target instanceof HTMLElement)) {
    return;
  }
  target.focus({ preventScroll: true });
  const header = document.querySelector<HTMLElement>("header.sticky");
  const headerOffset = header ? Math.ceil(header.getBoundingClientRect().height) + 16 : 16;
  const top = target.getBoundingClientRect().top + window.scrollY - headerOffset;
  window.scrollTo({ top: Math.max(0, top), behavior: prefersReducedMotion() ? "auto" : "smooth" });
}

function onBooked(appointment: PublicBookingView): void {
  created.value = appointment;
  confirmationBreakdownOpen.value = false;
  void revealConfirmation();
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
        ref="confirmation"
        data-testid="booking-confirmation"
        class="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ls-focus)]"
        title="Reserva confirmada"
        tone="success"
        role="status"
        tabindex="-1"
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
  </AppCard>
</template>
