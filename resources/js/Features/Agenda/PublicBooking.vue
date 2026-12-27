<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import {
  APPOINTMENT_STATUS_LABELS,
  bookingKind,
  type AppointmentPriceItem,
  type PatientAppointmentView,
  type PublicAppointment,
  type PublicBookingView,
} from "../Shared/agenda";
import BookingForm from "./BookingForm.vue";
import BookingPriceBreakdown from "./BookingPriceBreakdown.vue";

const props = withDefaults(
  defineProps<{
    practiceId: string;
    managedUpdate?: {
      token: string;
      appointment: PatientAppointmentView;
      nonce: number;
    } | null;
  }>(),
  { managedUpdate: null },
);

const created = ref<PublicBookingView | null>(null);
const confirmationBreakdownOpen = ref(false);
const confirmationOutcome = ref<"booked" | "rescheduled" | "cancelled">("booked");
const confirmation = ref<InstanceType<typeof AppAlert> | null>(null);
let confirmationFocusSequence = 0;
const emit = defineEmits<{
  (event: "close"): void;
  (event: "manage", token: string): void;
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

function confirmationTitle(appointment: PublicAppointment): string {
  if (bookingKind(appointment) === "initial") {
    return "Reserva inicial";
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

const confirmationHeading = computed(() =>
  confirmationOutcome.value === "cancelled"
    ? "Reserva cancelada"
    : confirmationOutcome.value === "rescheduled"
      ? "Reserva reprogramada"
      : "Reserva confirmada",
);
const confirmationTone = computed<"success" | "danger">(() =>
  confirmationOutcome.value === "cancelled" ? "danger" : "success",
);

function publicBookingFromManaged(
  current: PublicBookingView,
  update: PatientAppointmentView,
): PublicBookingView {
  const kind = bookingKind(update);
  return {
    id: update.id,
    practiceId: update.practiceId,
    professionalId: update.professionalId,
    professionalName: update.professionalName,
    kind,
    ...(kind === "initial" && update.specialtyId
      ? {
          specialtyId: update.specialtyId,
          specialtyName: update.specialtyName,
        }
      : {}),
    ...(kind === "catalog"
      ? {
          treatmentId: update.treatmentId ?? "",
          treatmentName: update.treatmentName ?? "",
        }
      : {}),
    variant: update.variant,
    date: update.date,
    start: update.start,
    status: update.status,
    patient: { ...update.patient },
    ...(update.programName ? { programName: update.programName } : {}),
    price: {
      ...update.price,
      ...(update.price.items
        ? { items: update.price.items.map((item) => ({ ...item })) }
        : {}),
    },
    history: update.history.map((entry) => ({ ...entry })),
    privateToken: current.privateToken,
  };
}

watch(
  () => props.managedUpdate,
  (update) => {
    if (!update || !created.value) {
      return;
    }
    if (
      update.token !== created.value.privateToken ||
      update.appointment.id !== created.value.id
    ) {
      return;
    }
    const next = publicBookingFromManaged(created.value, update.appointment);
    created.value = next;
    if (next.status === "CANCELLED") {
      confirmationOutcome.value = "cancelled";
    } else if (next.status === "CONFIRMED") {
      confirmationOutcome.value = "rescheduled";
    }
  },
);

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
  confirmationOutcome.value = "booked";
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
        :title="confirmationHeading"
        :tone="confirmationTone"
        role="status"
        tabindex="-1"
      >
        <p data-testid="booking-confirmation-summary">
          {{ formatWhen(created.date, created.start) }} · {{ confirmationTitle(created) }} ·
          <template v-if="bookingKind(created) === 'initial' && created.specialtyName">
            {{ created.specialtyName }} ·
          </template>
          {{ created.variant === "home" ? "Domicilio" : "Consulta" }} ·
          {{ created.professionalName }} ·
          <template v-if="bookingKind(created) !== 'initial'">
            {{ created.price.durationMinutes }} min ·
          </template>
          {{ APPOINTMENT_STATUS_LABELS[created.status] }}
        </p>
        <div v-if="hasVisiblePrice(created)" class="mt-2">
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
