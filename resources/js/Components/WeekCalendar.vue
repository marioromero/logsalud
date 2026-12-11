<script setup lang="ts">
import { computed, ref } from "vue";
import { ChevronLeft, ChevronRight } from "lucide-vue-next";
import type { AgendaEvent, CalendarSlot } from "../Types";
import StatusBadge from "./StatusBadge.vue";

type View = "day" | "week" | "month";

const props = withDefaults(
  defineProps<{ slots: CalendarSlot[]; days: string[]; events?: AgendaEvent[] }>(),
  {
    events: () => [
      {
        id: "e1",
        date: "",
        start: "09:00",
        duration: 45,
        patient: "Paciente sintético A",
        service: "Kinesiología",
        status: "Confirmada",
        tone: "confirmed",
        state: "busy",
      },
      {
        id: "e2",
        date: "",
        start: "11:00",
        duration: 60,
        patient: "Paciente sintético B",
        service: "Rehabilitación",
        status: "Completada",
        tone: "completed",
        state: "busy",
      },
      {
        id: "e3",
        date: "",
        start: "15:00",
        duration: 30,
        patient: "Paciente sintético C",
        service: "Masoterapia",
        status: "No disponible",
        tone: "warning",
        state: "blocked",
      },
    ],
  },
);

const model = defineModel<string | null>({ default: null });

const view = ref<View>("week");
const anchor = ref(new Date());
const availability = ref(true);
const detailId = ref<string | null>(null);

const hours = ["08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00"];
const weekdays = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const viewOptions: View[] = ["day", "week", "month"];

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const anchorKey = computed(() => dateKey(anchor.value));

const periodLabel = computed(() => {
  const formatter = new Intl.DateTimeFormat("es-CL", {
    weekday: view.value === "week" ? "short" : undefined,
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  if (view.value === "month") {
    return new Intl.DateTimeFormat("es-CL", { month: "long", year: "numeric" }).format(anchor.value);
  }
  return formatter.format(anchor.value);
});

const groups = computed(() =>
  props.days.map((day) => ({
    day,
    slots: props.slots.filter((slot) => slot.day === day),
  })),
);

const monthCells = computed(() => {
  const base = anchor.value;
  const first = new Date(base.getFullYear(), base.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(first);
  start.setDate(first.getDate() - offset);
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return {
      key: dateKey(date),
      day: date.getDate(),
      inMonth: date.getMonth() === base.getMonth(),
      count: (date.getDate() + index) % 4 === 0 ? 1 : 0,
    };
  });
});

function eventsAt(hour: string): AgendaEvent[] {
  return props.events.filter((event) => event.start.slice(0, 2) === hour.slice(0, 2));
}

function shift(delta: number): void {
  const date = new Date(anchor.value);
  if (view.value === "month") {
    date.setMonth(date.getMonth() + delta);
  } else if (view.value === "week") {
    date.setDate(date.getDate() + delta * 7);
  } else {
    date.setDate(date.getDate() + delta);
  }
  anchor.value = date;
}

function goToday(): void {
  anchor.value = new Date();
}

function onDateInput(event: Event): void {
  const value = (event.target as HTMLInputElement).value;
  if (value) {
    anchor.value = new Date(`${value}T12:00:00`);
  }
}

function openDay(key: string): void {
  anchor.value = new Date(`${key}T12:00:00`);
  view.value = "day";
}

function isSelected(slot: CalendarSlot): boolean {
  return model.value === slot.id;
}

function select(slot: CalendarSlot): void {
  if (slot.state !== "free") {
    return;
  }
  model.value = isSelected(slot) ? null : slot.id;
}

function stateLabel(slot: CalendarSlot): string {
  if (slot.state === "free") {
    return isSelected(slot) ? "Seleccionado" : "Libre";
  }
  return slot.state === "busy" ? "Ocupado" : "No disponible";
}

function slotLabel(slot: CalendarSlot): string {
  return `${slot.day} ${slot.time} ${stateLabel(slot)}`;
}

function toggleDetail(id: string): void {
  detailId.value = detailId.value === id ? null : id;
}

function eventClasses(event: AgendaEvent): string {
  if (event.state === "blocked") {
    return "border-line bg-canvas text-muted";
  }
  return event.state === "busy"
    ? "border-[var(--ls-status-confirmed-line)] bg-[var(--ls-status-confirmed-soft)] text-[var(--ls-status-confirmed)]"
    : "border-line bg-surface text-ink";
}
</script>

<template>
  <div class="space-y-3" data-testid="agenda">
    <div class="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-canvas p-2">
      <div class="flex rounded-lg border border-line bg-surface p-0.5" role="group" aria-label="Vista de la agenda">
        <button
          v-for="option in viewOptions"
          :key="option"
          type="button"
          :data-testid="'agenda-view-' + option"
          :aria-pressed="view === option"
          class="rounded-md px-2.5 py-1 text-xs font-medium"
          :class="view === option ? 'bg-brand text-[var(--ls-primary-ink)]' : 'text-muted hover:text-ink'"
          @click="view = option"
        >
          {{ option === "day" ? "Día" : option === "week" ? "Semana" : "Mes" }}
        </button>
      </div>
      <button type="button" data-testid="agenda-prev" class="rounded-lg border border-line bg-surface p-1.5 text-ink" aria-label="Período anterior" @click="shift(-1)">
        <ChevronLeft class="size-4" aria-hidden="true" />
      </button>
      <button type="button" data-testid="agenda-next" class="rounded-lg border border-line bg-surface p-1.5 text-ink" aria-label="Período siguiente" @click="shift(1)">
        <ChevronRight class="size-4" aria-hidden="true" />
      </button>
      <button type="button" data-testid="agenda-today" class="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink" @click="goToday">Hoy</button>
      <input
        data-testid="agenda-date"
        type="date"
        aria-label="Elegir fecha"
        class="rounded-lg border border-line bg-surface px-2 py-1.5 text-xs text-ink"
        :value="anchorKey"
        @change="onDateInput"
      />
      <label class="ml-auto flex min-h-9 items-center gap-2 text-xs text-ink">
        <input v-model="availability" data-testid="agenda-availability" type="checkbox" class="size-4 accent-[var(--ls-brand-primary)]" />
        Mostrar disponibilidad
      </label>
      <span class="text-xs text-muted" data-testid="agenda-period">{{ periodLabel }}</span>
    </div>

    <div v-if="view === 'week'" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      <section
        v-for="group in groups"
        :key="group.day"
        :data-day="group.day"
        class="space-y-2"
        :aria-label="'Agenda del ' + group.day"
      >
        <h4 class="text-xs font-semibold uppercase tracking-wide text-muted">{{ group.day }}</h4>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-1">
          <div v-for="slot in group.slots" :key="slot.id" class="min-w-0 space-y-1">
            <button
              v-if="availability || slot.state !== 'free'"
              type="button"
              :data-testid="'slot-' + slot.id"
              :data-state="slot.state"
              :disabled="slot.state !== 'free'"
              :aria-pressed="slot.state === 'free' ? isSelected(slot) : undefined"
              :aria-label="slotLabel(slot)"
              class="w-full rounded-lg border px-2 py-3 text-left text-xs disabled:cursor-not-allowed"
              :class="[
                slot.state === 'free'
                  ? isSelected(slot)
                    ? 'border-brand bg-brand text-[var(--ls-primary-ink)]'
                    : 'border-line bg-surface text-ink hover:tint-primary'
                  : '',
                slot.state === 'busy' ? 'border-[var(--ls-status-confirmed-line)] bg-[var(--ls-status-confirmed-soft)] text-[var(--ls-status-confirmed)]' : '',
                slot.state === 'blocked' ? 'border-line bg-canvas text-muted line-through opacity-70' : '',
              ]"
              @click="select(slot)"
            >
              <span class="block font-semibold">{{ slot.time }} · {{ stateLabel(slot) }}</span>
            </button>
            <button
              v-if="slot.state !== 'free'"
              type="button"
              :data-testid="'agenda-detail-' + slot.id"
              class="w-full rounded border border-line bg-surface px-2 py-1 text-left text-[11px] text-muted hover:text-ink"
              :aria-expanded="detailId === slot.id"
              @click="toggleDetail(slot.id)"
            >
              {{ detailId === slot.id ? "Ocultar detalle" : "Ver detalle (solo lectura)" }}
            </button>
            <p
              v-if="detailId === slot.id"
              :data-testid="'agenda-readonly-' + slot.id"
              class="rounded border border-line bg-canvas px-2 py-1 text-[11px] leading-5 text-muted"
            >
              {{ slot.day }} · {{ slot.time }} · {{ slot.state === "busy" ? "Ocupado" : "No disponible" }}. Solo lectura, no reservable.
            </p>
          </div>
        </div>
      </section>
    </div>

    <div v-else-if="view === 'day'" class="overflow-x-auto rounded-xl border border-line">
      <div class="min-w-[320px] divide-y divide-line">
        <div v-for="hour in hours" :key="hour" class="grid grid-cols-[56px_1fr] gap-2 px-2 py-1.5">
          <span class="pt-1 text-xs tabular-nums text-muted">{{ hour }}</span>
          <div class="space-y-1">
            <div
              v-for="event in eventsAt(hour)"
              :key="event.id"
              :data-testid="'agenda-event-' + event.id"
              class="rounded-lg border p-2 text-xs"
              :class="eventClasses(event)"
            >
              <div class="flex flex-wrap items-center justify-between gap-1">
                <strong>{{ event.start }} · {{ event.duration }} min</strong>
                <StatusBadge :label="event.status" :tone="event.tone" />
              </div>
              <p class="truncate">{{ event.patient }} · {{ event.service }}</p>
              <button
                type="button"
                :data-testid="'agenda-event-detail-' + event.id"
                class="mt-1 underline underline-offset-2"
                :aria-expanded="detailId === event.id"
                @click="toggleDetail(event.id)"
              >
                {{ detailId === event.id ? "Ocultar" : "Detalle" }}
              </button>
              <div v-if="detailId === event.id" :data-testid="'agenda-event-panel-' + event.id" class="mt-1 border-t border-current/20 pt-1 leading-5">
                <p>{{ event.patient }} · {{ event.service }}</p>
                <p>{{ event.start }} · {{ event.duration }} min · {{ event.state === "blocked" ? "No disponible" : "Ocupado" }}</p>
                <p>Solo lectura: bloque confirmado de la agenda.</p>
              </div>
            </div>
            <p v-if="!eventsAt(hour).length" class="pt-1 text-xs text-muted">Disponible</p>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="overflow-x-auto rounded-xl border border-line">
      <div class="min-w-[560px]">
        <div class="grid grid-cols-7 border-b border-line bg-canvas">
          <span v-for="day in weekdays" :key="day" class="px-2 py-1.5 text-center text-xs font-semibold uppercase tracking-wide text-muted">{{ day }}</span>
        </div>
        <div class="grid grid-cols-7">
          <button
            v-for="cell in monthCells"
            :key="cell.key"
            type="button"
            :data-testid="'agenda-month-day-' + cell.key"
            class="min-h-16 border-b border-r border-line p-1.5 text-left text-xs"
            :class="cell.inMonth ? 'bg-surface text-ink hover:tint-primary' : 'bg-canvas text-muted'"
            @click="openDay(cell.key)"
          >
            <span class="font-semibold">{{ cell.day }}</span>
            <span v-if="cell.count" class="mt-1 block size-1.5 rounded-full bg-brand" aria-hidden="true" />
            <span v-if="cell.count" class="sr-only">tiene sesiones</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
