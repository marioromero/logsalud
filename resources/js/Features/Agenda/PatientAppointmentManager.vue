<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import AppAlert from "../../Components/AppAlert.vue";
import AppButton from "../../Components/AppButton.vue";
import AppDisclosure from "../../Components/AppDisclosure.vue";
import StatusBadge from "../../Components/StatusBadge.vue";
import { formatClp } from "../../Composables/formatClp";
import { dateKey } from "../../Data/agenda";
import {
  APPOINTMENT_STATUS_LABELS,
  APPOINTMENT_STATUS_TONES,
  bookingKind,
  type AppointmentPriceItem,
  type PatientAppointmentView,
  type PublicAppointment,
  type PublicAppointmentHistoryEntry,
} from "../Shared/agenda";
import { createMockAgendaAdapter } from "./appointments";
import { isQaMode } from "../Identity/qa";
import { bookingHorizon } from "./availability";
import BookingPriceBreakdown from "./BookingPriceBreakdown.vue";
import BookingSlotGrid from "./BookingSlotGrid.vue";
import ListPager from "./ListPager.vue";

const props = defineProps<{ token: string }>();
const emit = defineEmits<{
  (event: "updated", payload: { token: string; appointment: PatientAppointmentView }): void;
  (event: "change-token"): void;
}>();
const adapter = createMockAgendaAdapter();
const qaMode = isQaMode();
const PAGE_SIZE = 5;
const root = ref<HTMLElement | null>(null);

const appointment = ref<PatientAppointmentView | null>(null);
const loadError = ref("");
const feedback = ref("");
const actionError = ref("");
const now = () => new Date();
const today = dateKey(now());

const cancelling = ref(false);
const rescheduling = ref(false);
const rescheduleDate = ref("");
const rescheduleStart = ref("");
const rescheduleConflict = ref(false);
const rescheduleError = ref("");
const historyQuery = ref("");
const historyPage = ref(1);
const breakdownOpen = ref(false);

const isInitial = computed(
  () => !!appointment.value && bookingKind(appointment.value) === "initial",
);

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

function hasVisiblePrice(appointment: PublicAppointment): boolean {
  return (
    appointment.price.totalClp !== undefined ||
    (appointment.variant === "home" && appointment.price.surchargeClp !== undefined)
  );
}

function focusManageTestId(testId: string): void {
  void nextTick(() => {
    root.value?.querySelector<HTMLElement>(`[data-testid="${testId}"]`)?.focus();
  });
}

function refresh(): void {
  const result = adapter.patientView(props.token, now());
  feedback.value = "";
  actionError.value = "";
  if (result.status === "valid") {
    appointment.value = result.data;
    loadError.value = "";
  } else {
    appointment.value = null;
    loadError.value = result.message;
  }
}

function defaultRescheduleDate(): string {
  if (!appointment.value) {
    return today;
  }
  const limit = bookingHorizon(appointment.value.practiceId, appointment.value.professionalId, today);
  const booked = appointment.value.date;
  if (booked >= today && (!limit || booked <= limit)) {
    return booked;
  }
  return limit && limit >= today ? limit : today;
}

watch(
  () => props.token,
  () => {
    cancelling.value = false;
    rescheduling.value = false;
    rescheduleStart.value = "";
    rescheduleError.value = "";
    historyQuery.value = "";
    historyPage.value = 1;
    breakdownOpen.value = false;
    refresh();
  },
  { immediate: true },
);

const rescheduleMax = computed(() =>
  appointment.value
    ? bookingHorizon(appointment.value.practiceId, appointment.value.professionalId, today) || today
    : today,
);

const rescheduleSlotsResult = computed(() => {
  if (!appointment.value || !rescheduleDate.value) {
    return null;
  }
  if (bookingKind(appointment.value) === "initial") {
    return adapter.availableSlots(
      appointment.value.practiceId,
      {
        kind: "initial",
        date: rescheduleDate.value,
        variant: appointment.value.variant,
        professionalId: appointment.value.professionalId,
        durationMinutes: appointment.value.price.durationMinutes,
        excludeAppointmentId: appointment.value.id,
      },
      now(),
    );
  }
  const items = appointmentItems(appointment.value).map((item) => ({
    treatmentId: item.treatmentId,
  }));
  return adapter.availableSlots(
    appointment.value.practiceId,
    {
      date: rescheduleDate.value,
      treatmentId: items[0]?.treatmentId ?? appointment.value.treatmentId,
      items,
      variant: appointment.value.variant,
      professionalId: appointment.value.professionalId,
      durationMinutes: appointment.value.price.durationMinutes,
      excludeAppointmentId: appointment.value.id,
    },
    now(),
  );
});

const allSlots = computed(() => {
  if (rescheduleSlotsResult.value?.status !== "valid") {
    return [];
  }
  const booked = appointment.value;
  return rescheduleSlotsResult.value.data
    .filter((slot) => !(booked && slot.date === booked.date && slot.start === booked.start))
    .slice()
    .sort((a, b) => a.start.localeCompare(b.start));
});
const slotsError = computed(() =>
  rescheduleSlotsResult.value && rescheduleSlotsResult.value.status !== "valid"
    ? rescheduleSlotsResult.value.message
    : "",
);
const rescheduleSlots = computed(() => rescheduleSlotsResult.value?.status === "valid" ? allSlots.value : null);
const rescheduleCanSubmit = computed(() => {
  const booked = appointment.value;
  return (
    Boolean(booked) &&
    Boolean(rescheduleDate.value) &&
    Boolean(rescheduleStart.value) &&
    !(rescheduleDate.value === booked!.date && rescheduleStart.value === booked!.start)
  );
});

watch(rescheduleDate, () => {
  rescheduleStart.value = "";
  rescheduleError.value = "";
});

function openReschedule(): void {
  feedback.value = "";
  actionError.value = "";
  rescheduleError.value = "";
  rescheduleStart.value = "";
  cancelling.value = false;
  rescheduleDate.value = defaultRescheduleDate();
  rescheduling.value = true;
  focusManageTestId("manage-date");
}

function closeReschedule(): void {
  rescheduling.value = false;
  rescheduleError.value = "";
  focusManageTestId("manage-reschedule-open");
}

function openCancel(): void {
  feedback.value = "";
  actionError.value = "";
  rescheduling.value = false;
  cancelling.value = true;
  focusManageTestId("manage-cancel-heading");
}

function closeCancel(): void {
  cancelling.value = false;
  focusManageTestId("manage-cancel");
}

function confirmCancel(): void {
  const result = adapter.cancelAsPatient(props.token, now());
  if (result.status !== "valid") {
    actionError.value = result.message;
    focusManageTestId("manage-error");
    return;
  }
  cancelling.value = false;
  appointment.value = result.data;
  feedback.value = "";
  emit("updated", { token: props.token, appointment: result.data });
  focusManageTestId("manage-summary");
}

function submitReschedule(): void {
  rescheduleError.value = "";
  if (!rescheduleDate.value || !rescheduleStart.value) {
    rescheduleError.value = "Selecciona una fecha y un nuevo horario.";
    focusManageTestId("manage-reschedule-error");
    return;
  }
  if (
    appointment.value &&
    rescheduleDate.value === appointment.value.date &&
    rescheduleStart.value === appointment.value.start
  ) {
    rescheduleError.value = "Elige un horario diferente al actual.";
    focusManageTestId("manage-reschedule-error");
    return;
  }
  const result = adapter.rescheduleAsPatient(
    props.token,
    {
      date: rescheduleDate.value,
      start: rescheduleStart.value,
      simulateConflict: qaMode && rescheduleConflict.value,
    },
    now(),
  );
  if (result.status !== "valid") {
    rescheduleError.value = result.message;
    const current = adapter.patientView(props.token, now());
    if (current.status === "valid") {
      appointment.value = current.data;
    }
    focusManageTestId("manage-reschedule-error");
    return;
  }
  rescheduleConflict.value = false;
  rescheduling.value = false;
  rescheduleStart.value = "";
  appointment.value = result.data;
  feedback.value = "Reserva reprogramada.";
  emit("updated", { token: props.token, appointment: result.data });
  focusManageTestId("manage-summary");
}

function formatWhen(date: string, start: string): string {
  return `${date.split("-").reverse().join("/")} ${start}`;
}

function historyAction(entry: PublicAppointmentHistoryEntry): string {
  if (entry.action === "created") return "Reserva creada";
  if (entry.action === "edited") return "Reserva editada";
  if (entry.action === "cancelled") return "Cancelada";
  if (entry.action === "rescheduled") return "Reprogramada";
  if (entry.action === "corrected") return "Corrección explícita";
  return "Estado actualizado";
}

function historyActor(entry: PublicAppointmentHistoryEntry): string {
  if (entry.actor === "patient") return "Paciente";
  if (entry.actor === "staff") return "Profesional";
  return "Sistema";
}

const filteredHistory = computed(() => {
  const list = appointment.value?.history ?? [];
  const term = historyQuery.value.trim().toLowerCase();
  if (!term) {
    return list;
  }
  return list.filter((entry) => {
    const text = [
      historyAction(entry),
      historyActor(entry),
      entry.fromStatus ? APPOINTMENT_STATUS_LABELS[entry.fromStatus] : "",
      entry.toStatus ? APPOINTMENT_STATUS_LABELS[entry.toStatus] : "",
      entry.fromDate ?? "",
      entry.toDate ?? "",
    ]
      .join(" ")
      .toLowerCase();
    return text.includes(term);
  });
});
const historyNeedsTools = computed(
  () =>
    (appointment.value?.history.length ?? 0) > PAGE_SIZE || historyQuery.value.trim().length > 0,
);
const historyPageCount = computed(() => Math.max(1, Math.ceil(filteredHistory.value.length / PAGE_SIZE)));
const pagedHistory = computed(() =>
  filteredHistory.value.slice((historyPage.value - 1) * PAGE_SIZE, historyPage.value * PAGE_SIZE),
);
watch(historyQuery, () => {
  historyPage.value = 1;
});
watch(historyPageCount, (count) => {
  if (historyPage.value > count) {
    historyPage.value = count;
  }
});
watch(filteredHistory, () => {
  if (historyPage.value > historyPageCount.value) {
    historyPage.value = historyPageCount.value;
  }
});
</script>

<template>
  <div ref="root" data-testid="patient-management" class="grid gap-3 text-sm">
    <AppAlert
      v-if="loadError"
      data-testid="manage-not-found"
      title="Reserva no encontrada"
      tone="warning"
      role="alert"
      tabindex="-1"
    >
      {{ loadError }}
    </AppAlert>

    <template v-else-if="appointment">
      <div
        data-testid="manage-summary"
        tabindex="-1"
        aria-label="Detalle de la reserva"
        class="rounded-lg border border-line bg-canvas p-3 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ls-focus)]"
      >
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0">
            <p data-testid="manage-summary-when" class="font-semibold text-ink">
              {{ formatWhen(appointment.date, appointment.start) }}
            </p>
            <p class="text-xs text-muted">{{ appointment.professionalName }}</p>
            <p class="text-xs text-muted">
              <template v-if="!isInitial">
                {{ appointmentItems(appointment).map((item) => item.treatmentName).join(" + ") }} ·
                {{ appointment.price.durationMinutes }} min ·
              </template>
              <template v-else-if="appointment.specialtyName">
                {{ appointment.specialtyName }} ·
              </template>
              {{ appointment.variant === "home" ? "Domicilio" : "Consulta" }} · {{ appointment.patient.givenName }}
            </p>
            <p v-if="appointment.programName" data-testid="manage-program" class="text-xs text-muted">
              {{ appointment.programName }}
            </p>
          </div>
          <StatusBadge
            data-testid="manage-status"
            :label="APPOINTMENT_STATUS_LABELS[appointment.status]"
            :tone="APPOINTMENT_STATUS_TONES[appointment.status]"
          />
        </div>
        <p v-if="appointment.variant === 'home'" data-testid="manage-address" class="mt-2 break-words text-xs text-muted">
          {{ appointment.price.address }}
        </p>
        <div v-if="hasVisiblePrice(appointment)" class="mt-3">
          <BookingPriceBreakdown
            v-model:open="breakdownOpen"
            prefix="manage"
            audience="patient"
            :kind="bookingKind(appointment)"
            :show-prices="appointment.price.totalClp !== undefined"
            :items="appointmentItems(appointment)"
            :total-clp="appointment.price.totalClp ?? null"
            :subtotal-clp="appointment.price.subtotalClp ?? appointment.price.baseClp ?? null"
            :surcharge-clp="appointment.price.surchargeClp ?? 0"
            :sector-description="appointment.price.sectorDescription ?? null"
            :show-surcharge="appointment.variant === 'home' && appointment.price.surchargeClp !== undefined"
            total-test-id="manage-total"
            base-test-id="manage-base"
            surcharge-test-id="manage-surcharge"
          />
        </div>
      </div>

      <p v-if="feedback" data-testid="manage-feedback" role="status" class="text-xs text-primary">
        {{ feedback }}
      </p>
      <AppAlert v-if="actionError" data-testid="manage-error" title="No se pudo completar la acción" tone="danger" role="alert" tabindex="-1">
        {{ actionError }}
      </AppAlert>

      <div
        v-if="appointment.canModify && !rescheduling && !cancelling"
        class="flex flex-wrap gap-2"
      >
        <AppButton size="sm" variant="secondary" data-testid="manage-reschedule-open" @click="openReschedule">
          Reprogramar
        </AppButton>
        <AppButton size="sm" variant="danger" data-testid="manage-cancel" @click="openCancel">
          Cancelar cita
        </AppButton>
      </div>
      <AppAlert
        v-else-if="appointment.status === 'CONFIRMED' && !appointment.canModify && !rescheduling && !cancelling"
        data-testid="manage-cutoff"
        title="Cambios en línea no disponibles"
        tone="warning"
        role="status"
      >
        {{ appointment.cutoffMessage }}
      </AppAlert>

      <div
        v-if="cancelling && appointment.canModify"
        data-testid="manage-cancel-confirm"
        role="alert"
        class="rounded-lg border border-line bg-canvas p-3"
      >
        <p
          data-testid="manage-cancel-heading"
          tabindex="-1"
          class="font-medium text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ls-focus)]"
        >
          ¿Cancelar esta cita?
        </p>
        <div class="mt-2 flex flex-wrap gap-2">
          <AppButton size="sm" variant="danger" data-testid="manage-cancel-confirm-yes" @click="confirmCancel">
            Confirmar cancelación
          </AppButton>
          <AppButton size="sm" variant="ghost" data-testid="manage-cancel-confirm-no" @click="closeCancel">
            Volver
          </AppButton>
        </div>
      </div>

      <div
        v-if="rescheduling && appointment.canModify"
        data-testid="manage-reschedule-panel"
        class="grid gap-3 rounded-lg border border-line bg-canvas p-3"
      >
        <p class="font-semibold text-ink">Reprogramar cita</p>
        <label class="block text-sm font-medium text-ink">
          Nueva fecha
          <input
            v-model="rescheduleDate"
            data-testid="manage-date"
            type="date"
            :min="today"
            :max="rescheduleMax"
            class="field mt-1.5"
          />
        </label>
        <div class="grid gap-2">
          <p class="text-sm font-semibold text-ink">Horarios disponibles</p>
          <AppAlert v-if="slotsError" data-testid="manage-slots-error" title="Horarios no disponibles" tone="danger" role="alert">
            {{ slotsError }}
          </AppAlert>
          <p
            v-else-if="rescheduleSlots && rescheduleSlots.length === 0"
            data-testid="manage-no-slots"
            class="text-xs text-muted"
          >
            No hay horarios para esta fecha. Elige otra.
          </p>
          <BookingSlotGrid
            v-else-if="rescheduleSlots"
            :slots="rescheduleSlots"
            :selected-start="rescheduleStart"
            prefix="manage-slot-"
            @select="rescheduleStart = $event"
          />
        </div>
        <label v-if="qaMode" class="flex items-start gap-2 text-xs text-ink">
          <input
            v-model="rescheduleConflict"
            data-testid="manage-simulate-conflict"
            type="checkbox"
            class="mt-0.5 size-4 accent-[var(--ls-brand-primary)]"
          />
          <span>Simular que el nuevo horario se ocupó justo antes de confirmar.</span>
        </label>
        <AppAlert
          v-if="rescheduleError"
          data-testid="manage-reschedule-error"
          title="No se pudo reprogramar"
          tone="danger"
          role="alert"
          tabindex="-1"
        >
          {{ rescheduleError }}
        </AppAlert>
        <div class="flex flex-wrap gap-2">
          <AppButton
            size="sm"
            data-testid="manage-reschedule-submit"
            :disabled="!rescheduleCanSubmit"
            @click="submitReschedule"
          >
            Confirmar reprogramación
          </AppButton>
          <AppButton size="sm" variant="ghost" data-testid="manage-reschedule-cancel" @click="closeReschedule">
            Volver
          </AppButton>
        </div>
      </div>

      <div v-if="!rescheduling && !cancelling" class="flex flex-wrap gap-2">
        <AppButton
          size="sm"
          variant="secondary"
          data-testid="manage-back-entry"
          @click="emit('change-token')"
        >
          Gestionar otra reserva
        </AppButton>
      </div>

      <section
        v-if="!rescheduling && !cancelling"
        data-testid="manage-history"
        class="grid gap-2"
      >
        <AppDisclosure id="manage-history" title="Historial de la reserva" :initially-open="false">
          <div v-if="historyNeedsTools" class="flex flex-wrap items-end justify-between gap-2">
            <label class="text-xs text-muted">
              Buscar en historial
              <input
                v-model="historyQuery"
                data-testid="manage-history-search"
                type="search"
                placeholder="Estado o acción"
                class="field mt-1"
              />
            </label>
          </div>
          <p v-if="historyNeedsTools && filteredHistory.length === 0" class="text-xs text-muted">
            No hay registros para esa búsqueda.
          </p>
          <ol class="grid gap-2">
            <li
              v-for="entry in pagedHistory"
              :key="entry.id"
              :data-testid="'manage-history-entry-' + entry.id"
              class="rounded-lg border border-line bg-canvas p-2 text-xs"
            >
              <p class="font-medium text-ink">{{ historyAction(entry) }} · {{ historyActor(entry) }}</p>
              <p class="text-muted">
                {{ new Date(entry.at).toLocaleString("es-CL") }}
                <template v-if="entry.fromStatus && entry.toStatus">
                  · {{ APPOINTMENT_STATUS_LABELS[entry.fromStatus] }} → {{ APPOINTMENT_STATUS_LABELS[entry.toStatus] }}
                </template>
                <template v-if="entry.fromDate && entry.toDate">
                  · {{ formatWhen(entry.fromDate, entry.fromStart ?? "") }} → {{ formatWhen(entry.toDate, entry.toStart ?? "") }}
                </template>
              </p>
            </li>
          </ol>
          <ListPager
            v-if="filteredHistory.length > PAGE_SIZE"
            prefix="manage-history"
            :page="historyPage"
            :page-count="historyPageCount"
            :total="filteredHistory.length"
            :page-size="PAGE_SIZE"
            label="registros"
            @update:page="historyPage = $event"
          />
        </AppDisclosure>
      </section>
    </template>
  </div>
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
