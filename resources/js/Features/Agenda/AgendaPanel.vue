<script setup lang="ts">
import { computed, ref } from "vue";
import AppButton from "../../Components/AppButton.vue";
import AppCard from "../../Components/AppCard.vue";
import WeekCalendar from "../../Components/WeekCalendar.vue";
import { scheduleFor } from "./schedule";

const props = defineProps<{ practiceId: string; userId: string }>();
const selected = ref<string | null>(null);
const calendar = ref<HTMLElement | null>(null);

// The shared calendar owns navigation. Keep a selection only while its slot is shown.
function reconcileSelection() {
  if (selected.value && !calendar.value?.querySelector('button[data-state="selected"]')) {
    selected.value = null;
  }
}

const events = scheduleFor(props.practiceId, props.userId, new Date());
const sessions = events.filter((event) => event.state === "busy").length;
const selectedLabel = computed(() => {
  if (!selected.value) return "";
  const [date, hour] = selected.value.split("T");
  const day = new Date(date + "T12:00:00").toLocaleDateString("es-CL", { dateStyle: "full" });
  return day + " · " + hour;
});
</script>

<template>
  <AppCard accent="primary">
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
      <dl class="flex flex-wrap gap-5 text-sm text-ink" data-testid="agenda-summary">
        <div class="flex items-center gap-2">
          <dt>Sesiones de hoy</dt>
          <dd class="text-xl font-bold text-primary">{{ sessions }}</dd>
        </div>
        <div class="flex items-center gap-2">
          <dt>Bloqueos de hoy</dt>
          <dd class="text-xl font-bold">{{ events.length - sessions }}</dd>
        </div>
      </dl>
      <p class="text-xs text-muted">El total de la vista mensual incluye bloqueos.</p>
    </div>
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-canvas p-3">
      <div role="status">
        <p v-if="selected" data-testid="agenda-selection" class="text-sm font-semibold text-ink">
          {{ selectedLabel }}
        </p>
        <p class="text-xs text-muted">Seleccionar una hora no crea una reserva.</p>
      </div>
      <AppButton v-if="selected" variant="secondary" size="sm" @click="selected = null">
        Limpiar selección
      </AppButton>
    </div>
    <div ref="calendar" class="professional-calendar">
      <WeekCalendar
        v-model="selected"
        :events="events"
        @change="selected = null"
        @vue:updated="reconcileSelection"
      />
    </div>
  </AppCard>
</template>

<style scoped>
.professional-calendar :deep([data-day] p.truncate) {
  white-space: normal;
  overflow-wrap: anywhere;
  overflow: visible;
  text-overflow: clip;
}
</style>
