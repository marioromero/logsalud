<script setup lang="ts">
import { computed, ref } from "vue";
import { ChevronLeft, ChevronRight } from "lucide-vue-next";
import type { AgendaEvent } from "../Types";
import {
  AGENDA_HOURS,
  WEEKDAY_LABELS,
  countForDate,
  dateKey,
  eventsForDate,
  formatSlotLabel,
} from "../Data/agenda";
import StatusBadge from "./StatusBadge.vue";

type View = "day" | "week" | "month";

const props = withDefaults(defineProps<{ events?: AgendaEvent[] }>(), {
  events: () => [],
});

const model = defineModel<string | null>({ default: null });

const view = ref<View>("week");
const anchor = ref(startOfDay(new Date()));
const availability = ref(true);
const detailId = ref<string | null>(null);

const viewOptions: View[] = ["day", "week", "month"];

function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(12, 0, 0, 0);
  return copy;
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  copy.setHours(12, 0, 0, 0);
  return copy;
}

function addMonthsClamped(date: Date, delta: number): Date {
  const target = new Date(date.getFullYear(), date.getMonth() + delta, 1, 12, 0, 0, 0);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(date.getDate(), lastDay));
  return target;
}

function startOfWeek(date: Date): Date {
  const copy = startOfDay(date);
  const offset = (copy.getDay() + 6) % 7;
  return addDays(copy, -offset);
}

const anchorKey = computed(() => dateKey(anchor.value));
const todayKey = computed(() => dateKey(new Date()));

const weekDays = computed(() => {
  const start = startOfWeek(anchor.value);
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(start, index);
    const key = dateKey(date);
    return {
      key,
      weekday: WEEKDAY_LABELS[index] ?? "",
      dayNumber: date.getDate(),
      isToday: key === todayKey.value,
      events: eventsForDate(props.events, key),
    };
  });
});

const monthCells = computed(() => {
  const base = anchor.value;
  const first = new Date(base.getFullYear(), base.getMonth(), 1, 12);
  const offset = (first.getDay() + 6) % 7;
  const start = addDays(first, -offset);
  return Array.from({ length: 42 }, (_, index) => {
    const date = addDays(start, index);
    const key = dateKey(date);
    return {
      key,
      day: date.getDate(),
      inMonth: date.getMonth() === base.getMonth(),
      count: countForDate(props.events, key),
      isToday: key === todayKey.value,
    };
  });
});

const dayEvents = computed(() => eventsForDate(props.events, anchorKey.value));

const periodLabel = computed(() => {
  if (view.value === "month") {
    return new Intl.DateTimeFormat("es-CL", { month: "long", year: "numeric" }).format(anchor.value);
  }
  if (view.value === "week") {
    const start = startOfWeek(anchor.value);
    const end = addDays(start, 6);
    const short = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short" });
    return `${short.format(start)} – ${short.format(end)} · ${end.getFullYear()}`;
  }
  return new Intl.DateTimeFormat("es-CL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(anchor.value);
});

function eventsAt(key: string, hour: string): AgendaEvent[] {
  return eventsForDate(props.events, key).filter((event) => event.start.slice(0, 2) === hour.slice(0, 2));
}

function isSelected(key: string): boolean {
  return model.value === key;
}

function selectFree(key: string): void {
  model.value = isSelected(key) ? null : key;
}

function shift(delta: number): void {
  if (view.value === "month") {
    anchor.value = addMonthsClamped(anchor.value, delta);
  } else if (view.value === "week") {
    anchor.value = addDays(anchor.value, delta * 7);
  } else {
    anchor.value = addDays(anchor.value, delta);
  }
}

function goToday(): void {
  anchor.value = startOfDay(new Date());
}

function onDateInput(event: Event): void {
  const value = (event.target as HTMLInputElement).value;
  if (value) {
    anchor.value = startOfDay(new Date(`${value}T12:00:00`));
  }
}

function openDay(key: string): void {
  anchor.value = startOfDay(new Date(`${key}T12:00:00`));
  view.value = "day";
}

function toggleDetail(id: string): void {
  detailId.value = detailId.value === id ? null : id;
}

function toneClasses(event: AgendaEvent): string {
  if (event.state === "blocked") {
    return "border-[var(--ls-status-warning-line)] bg-[var(--ls-status-warning-soft)] text-[var(--ls-status-warning)]";
  }
  if (event.tone === "completed") {
    return "border-[var(--ls-status-completed-line)] bg-[var(--ls-status-completed-soft)] text-[var(--ls-status-completed)]";
  }
  return "border-[var(--ls-status-confirmed-line)] bg-[var(--ls-status-confirmed-soft)] text-[var(--ls-status-confirmed)]";
}

function slotLabel(key: string): string {
  return `${formatSlotLabel(key)} · Libre`;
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

    <div v-if="view === 'week'" class="grid gap-3 lg:grid-cols-7">
      <section
        v-for="day in weekDays"
        :key="day.key"
        :data-day="day.key"
        class="min-w-0 space-y-2 rounded-lg border border-line bg-surface p-2"
        :aria-label="'Agenda del ' + day.key"
      >
        <header class="border-b border-line pb-1">
          <button
            type="button"
            :data-testid="'agenda-open-day-' + day.key"
            class="flex w-full items-baseline justify-between gap-1 text-left text-xs font-semibold"
            :class="day.isToday ? 'text-primary' : 'text-ink'"
            @click="openDay(day.key)"
          >
            <span>{{ day.weekday }}</span>
            <span class="tabular-nums">{{ day.dayNumber }}</span>
          </button>
        </header>
        <p v-if="!day.events.length" :data-testid="'agenda-empty-day-' + day.key" class="text-[11px] text-muted">Sin sesiones</p>
        <div class="space-y-1">
          <template v-for="hour in AGENDA_HOURS" :key="hour">
            <div
              v-for="event in eventsAt(day.key, hour)"
              :key="event.id"
              :data-testid="'agenda-event-' + event.id"
              class="min-h-12 rounded-md border p-1.5 text-[11px] leading-4"
              :class="toneClasses(event)"
            >
              <div class="flex flex-wrap items-center justify-between gap-1">
                <strong>{{ event.start }}</strong>
                <StatusBadge :label="event.status" :tone="event.tone" />
              </div>
              <p class="truncate">{{ event.patient }} · {{ event.duration }} min</p>
              <button
                type="button"
                :data-testid="'agenda-detail-' + event.id"
                class="underline underline-offset-2"
                :aria-expanded="detailId === event.id"
                @click="toggleDetail(event.id)"
              >
                {{ detailId === event.id ? "Ocultar" : "Detalle" }}
              </button>
              <div v-if="detailId === event.id" :data-testid="'agenda-readonly-' + event.id" class="mt-1 border-t border-current/20 pt-1">
                <p>{{ event.service }} · {{ event.state === "blocked" ? "No disponible" : "Ocupado" }}</p>
                <p>Solo lectura: no reservable.</p>
              </div>
            </div>
            <button
              v-if="availability && !eventsAt(day.key, hour).length"
              type="button"
              :data-testid="'slot-' + day.key + 'T' + hour"
              :data-state="isSelected(day.key + 'T' + hour) ? 'selected' : 'free'"
              :aria-pressed="isSelected(day.key + 'T' + hour)"
              :aria-label="slotLabel(day.key + 'T' + hour)"
              class="min-h-8 w-full rounded-md border px-1.5 text-left text-[11px]"
              :class="isSelected(day.key + 'T' + hour) ? 'border-brand bg-brand text-[var(--ls-primary-ink)]' : 'border-line bg-surface text-muted hover:tint-primary hover:text-ink'"
              @click="selectFree(day.key + 'T' + hour)"
            >
              {{ hour }} · Libre
            </button>
          </template>
        </div>
      </section>
    </div>

    <div v-else-if="view === 'day'" class="overflow-x-auto rounded-xl border border-line">
      <div class="min-w-[320px]">
        <p v-if="!dayEvents.length" data-testid="agenda-empty" class="border-b border-line bg-canvas px-3 py-2 text-xs text-muted">
          No hay sesiones sintéticas para esta fecha.
        </p>
        <div v-for="hour in AGENDA_HOURS" :key="hour" class="grid grid-cols-[56px_1fr] gap-2 border-b border-line px-2 py-1.5 last:border-0">
          <span class="pt-1 text-xs tabular-nums text-muted">{{ hour }}</span>
          <div class="space-y-1">
            <div
              v-for="event in eventsAt(anchorKey, hour)"
              :key="event.id"
              :data-testid="'agenda-event-' + event.id"
              class="rounded-lg border p-2 text-xs"
              :class="toneClasses(event)"
            >
              <div class="flex flex-wrap items-center justify-between gap-1">
                <strong>{{ event.start }} · {{ event.duration }} min</strong>
                <StatusBadge :label="event.status" :tone="event.tone" />
              </div>
              <p class="truncate">{{ event.patient }} · {{ event.service }}</p>
              <button
                type="button"
                :data-testid="'agenda-detail-' + event.id"
                class="mt-1 underline underline-offset-2"
                :aria-expanded="detailId === event.id"
                @click="toggleDetail(event.id)"
              >
                {{ detailId === event.id ? "Ocultar" : "Detalle" }}
              </button>
              <div v-if="detailId === event.id" :data-testid="'agenda-readonly-' + event.id" class="mt-1 border-t border-current/20 pt-1 leading-5">
                <p>{{ event.patient }} · {{ event.service }}</p>
                <p>{{ event.start }} · {{ event.duration }} min · {{ event.state === "blocked" ? "No disponible" : "Ocupado" }}</p>
                <p>Solo lectura: bloque confirmado de la agenda.</p>
              </div>
            </div>
            <button
              v-if="availability && !eventsAt(anchorKey, hour).length"
              type="button"
              :data-testid="'slot-' + anchorKey + 'T' + hour"
              :data-state="isSelected(anchorKey + 'T' + hour) ? 'selected' : 'free'"
              :aria-pressed="isSelected(anchorKey + 'T' + hour)"
              :aria-label="slotLabel(anchorKey + 'T' + hour)"
              class="min-h-8 w-full rounded-md border px-2 text-left text-xs"
              :class="isSelected(anchorKey + 'T' + hour) ? 'border-brand bg-brand text-[var(--ls-primary-ink)]' : 'border-line bg-surface text-muted hover:tint-primary hover:text-ink'"
              @click="selectFree(anchorKey + 'T' + hour)"
            >
              Disponible
            </button>
            <p v-else-if="!eventsAt(anchorKey, hour).length" class="pt-1 text-xs text-muted">—</p>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="overflow-x-auto rounded-xl border border-line">
      <div class="min-w-[560px]">
        <div class="grid grid-cols-7 border-b border-line bg-canvas">
          <span v-for="day in WEEKDAY_LABELS" :key="day" class="px-2 py-1.5 text-center text-xs font-semibold uppercase tracking-wide text-muted">{{ day }}</span>
        </div>
        <div class="grid grid-cols-7">
          <button
            v-for="cell in monthCells"
            :key="cell.key"
            type="button"
            :data-testid="'agenda-month-day-' + cell.key"
            :data-count="cell.count"
            class="min-h-16 border-b border-r border-line p-1.5 text-left text-xs"
            :class="[
              cell.inMonth ? 'bg-surface text-ink hover:tint-primary' : 'bg-canvas text-muted',
              cell.isToday ? 'ring-1 ring-inset ring-[var(--ls-focus)]' : '',
            ]"
            @click="openDay(cell.key)"
          >
            <span class="font-semibold">{{ cell.day }}</span>
            <span v-if="cell.count" class="mt-1 block rounded-full tint-primary px-1.5 py-0.5 text-[10px] font-medium text-primary">{{ cell.count }} sesiones</span>
            <span v-else class="mt-1 block text-[10px] text-muted">Sin sesiones</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
