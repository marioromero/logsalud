<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ChevronLeft, ChevronRight, LockKeyhole, LockKeyholeOpen } from "lucide-vue-next";
import { WEEKDAY_LABELS, dateKey } from "../../Data/agenda";
import type { AgendaEvent } from "../../Types";
import { contains, describe, minutes, overlaps, time, type Block, type Period } from "./blocks";
import { covers, intersects, rangesFor, type WeekSchedule } from "./weekly";

type SlotAvailability = "full" | "partial" | "none" | "closed";
const props = defineProps<{ events: AgendaEvent[]; blocks: Block[]; canBlock: boolean; today: string; latest: string; week: WeekSchedule }>();
const selection = defineModel<Period | null>({ required: true });
const emit = defineEmits<{ create: [period: Period]; inspect: [id: number] }>();
const views = { day: "Día", week: "Semana", month: "Mes", year: "Año" };
type View = keyof typeof views;
const view = ref<View>("week");
const anchor = ref(props.today);
const showFree = ref(true);
const detail = ref("");
const grid = ref<HTMLElement>();
const blocking = defineModel<boolean>('blocking', { required: true });
const pointer = ref<number | null>(null);
const first = ref("");
const last = ref("");
const date = (key: string) => new Date(key + "T12:00:00");
function offset(key: string, days: number) {
  const d = date(key);
  d.setDate(d.getDate() + days);
  return dateKey(d);
}
function monthEnd(key: string) {
  const d = date(key);
  return dateKey(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12));
}
function shift(step: number) {
  if (view.value === "week" || view.value === "day") {
    anchor.value = offset(anchor.value, step * (view.value === "week" ? 7 : 1));
  } else {
    const d = date(anchor.value);
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + step * (view.value === "year" ? 12 : 1));
    d.setDate(Math.min(day, date(monthEnd(dateKey(d))).getDate()));
    anchor.value = dateKey(d);
  }
}
const period = computed(() => {
  const key = anchor.value;
  const d = date(key);
  if (view.value === "year") return { from: key.slice(0, 4) + "-01-01", to: key.slice(0, 4) + "-12-31" };
  if (view.value === "month") return { from: key.slice(0, 7) + "-01", to: monthEnd(key) };
  const from = view.value === "day" ? key : offset(key, -(d.getDay() + 6) % 7);
  return { from, to: view.value === "day" ? key : offset(from, 6) };
});
const caption = computed(() => {
  if (view.value === "year") return anchor.value.slice(0, 4);
  if (view.value === "week") {
    const fmt = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", year: "numeric" });
    return fmt.formatRange(date(period.value.from), date(period.value.to));
  }
  return date(anchor.value).toLocaleDateString("es-CL", { month: "long", year: "numeric",
    day: view.value === "day" ? "numeric" : undefined });
});
const hourly = computed(() => view.value === "day" || view.value === "week");
const days = computed(() => {
  const start = period.value.from;
  const padding = view.value === "month" ? (date(start).getDay() + 6) % 7 : 0;
  const count = view.value === "month" ? 42 : view.value === "year" ? 12 : view.value === "week" ? 7 : 1;
  return Array.from({ length: count }, (_, i) => {
    const year = view.value === "year";
    const key = year ? start.slice(0,5) + String(i+1).padStart(2,"0") + "-01" : offset(start, i-padding);
    const end = year ? monthEnd(key) : key;
    const events = props.events.filter(e => key <= e.date && e.date <= end);
    const blocks = props.blocks.filter(b => b.from <= end && b.to >= key);
    return { key, end, events, blocks, label: year ? date(key).toLocaleDateString("es-CL", { month: "long" }) : date(key).getDate(),
      sessions: events.filter(e => e.state === "busy").length,
      unavailable: blocks.length + events.filter(e => e.state === "blocked").length };
  });
});
function hourPeriod(key: string, hour: string): Period {
  return { from: key, to: key, start: minutes(hour), end: minutes(hour) + 60 };
}
// Whole-day blocks describe availability, not opening hours: they must not stretch
// the grid to 00:00–24:00.
const wholeDay = (period: Period | Block) => period.start <= 0 && period.end >= 1440;
const hours = computed(() => {
  if (!hourly.value) return [];
  const points: number[] = [];
  // The visible grid follows the effective working hours of the displayed days:
  // the earliest opening and the latest closing in weekly view, that day's own
  // schedule in daily view.
  for (const day of days.value) {
    for (const range of rangesFor(props.week, day.key)) points.push(range.start, range.end);
    for (const event of day.events) {
      const start = minutes(event.start);
      points.push(start, start + event.duration);
    }
    for (const block of day.blocks) if (!wholeDay(block)) points.push(block.start, block.end);
  }
  if (!points.length) return [];
  const lower = Math.max(0, Math.floor(Math.min(...points) / 60) * 60);
  const upper = Math.min(1440, Math.ceil(Math.max(...points) / 60) * 60);
  const slots: string[] = [];
  for (let minute = lower; minute < upper; minute += 60) slots.push(time(minute));
  return slots;
});
const columns = computed(() => hourly.value ? days.value.map(day => {
  const availability = rangesFor(props.week, day.key);
  const slots = hours.value.map(hour => {
    const range = hourPeriod(day.key, hour);
    const event = day.events.find(e => minutes(e.start) < range.end && minutes(e.start) + e.duration > range.start);
    const block = event ? undefined : day.blocks.find(b => overlaps(b, range));
    const full = covers(availability, range.start, range.end);
    const state: SlotAvailability = availability.length === 0 ? "closed" :
      full ? "full" : intersects(availability, range.start, range.end) ? "partial" : "none";
    return { outside: day.key > props.latest, hour, range, key: day.key + "T" + hour, event, rows: 1, block, availability: state };
  });
  // Preserve appointment and break rows inside a multi-day block.
  const groups: typeof slots = [];
  for (const slot of slots) {
    const previous = groups.at(-1);
    if (slot.block && previous?.block === slot.block) previous.rows++;
    else groups.push(slot);
  }
  return { ...day, slots: groups, closed: availability.length === 0 };
}) : []);
function freePeriod(key: string): Period {
  const from = key.slice(0, 10);
  const start = minutes(key.slice(11));
  const end = start + 60;
  const clipped = rangesFor(props.week, from)
    .map(range => ({ start: Math.max(range.start, start), end: Math.min(range.end, end) }))
    .filter(range => range.start < range.end);
  return { from, to: from, start: clipped[0]?.start ?? start, end: clipped[0]?.end ?? end };
}
function slotLabel(slot: { availability: SlotAvailability }) {
  if (slot.availability === "closed") return "Cerrado";
  if (slot.availability === "full") return "Libre";
  if (slot.availability === "partial") return "Parcial";
  return "No disponible";
}
function span(a: string, b: string): Period {
  const [from, to] = [a.slice(0,10), b.slice(0,10)].sort();
  if (hourly.value) {
    const hours = [minutes(a.slice(11)), minutes(b.slice(11))];
    return { from, to, start: Math.min(...hours), end: Math.max(...hours) + 60 };
  }
  return { from, to: view.value === "year" ? monthEnd(to) : to, start: 0, end: 1440 };
}
const marked = computed(() => first.value ? span(first.value, last.value) : selection.value);
function changeDay(key: string, mode: View) {
  if (key) {
    anchor.value = key;
    view.value = mode;
  }
}
function clickCell(event: MouseEvent, key: string) {
  if (blocking.value) {
    // A pointer selection is handled on release. Keyboard activation has no pointer event.
    if (!event.detail) emit("create", span(key, key));
    return;
  }
  if (hourly.value && key.slice(0, 10) > props.latest) return;
  if (!hourly.value) changeDay(key, view.value === "year" ? "month" : "day");
  else selection.value = selection.value && overlaps(selection.value, span(key,key)) ? null : freePeriod(key);
}
function cell(element: Element | null) {
  const item = element?.closest<HTMLElement>("[data-period]");
  return item && grid.value?.contains(item) ? item.dataset.period : undefined;
}
function begin(e: PointerEvent) {
  if (!blocking.value) return;
  const key = cell(e.target as Element);
  if (!key || !props.canBlock || !e.isPrimary || e.button !== 0 || pointer.value !== null) return;
  first.value = last.value = key;
  pointer.value = e.pointerId;
  grid.value?.setPointerCapture(e.pointerId);
}
function move(e: PointerEvent) {
  if (pointer.value !== e.pointerId) return;
  const el = document.elementFromPoint(e.clientX, e.clientY);
  const key = cell(el) ?? (el && grid.value?.contains(el) ? el.closest<HTMLElement>("[data-through]")?.dataset.through : null);
  if (key) last.value = key;
  return key;
}
function cancel() {
  pointer.value = null;
  first.value = last.value = "";
}
function swallowClick() {
  // The click synthesized after a pointer release would otherwise land on the
  // dialog backdrop and close the period dialog that release just opened.
  const stop = (event: MouseEvent) => {
    event.stopImmediatePropagation();
    event.preventDefault();
  };
  document.addEventListener("click", stop, { capture: true, once: true });
  window.setTimeout(() => document.removeEventListener("click", stop, true), 0);
}
function finish(e: PointerEvent) {
  if (pointer.value !== e.pointerId) return;
  const a = first.value, b = move(e);
  cancel();
  if (a && b && blocking.value && props.canBlock) {
    swallowClick();
    emit("create", span(a,b));
  }
}
watch([anchor, view, showFree, blocking], () => {
  selection.value = null;
  detail.value = "";
  cancel();
});
watch(() => props.week, () => {
  selection.value = null;
  detail.value = "";
  cancel();
});
</script>

<template>
  <div data-testid="agenda" class="min-w-0 space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-1">
        <button type="button" class="arrow" aria-label="Anterior" data-testid="agenda-prev" @click="shift(-1)"><ChevronLeft class="size-4" /></button>
        <button type="button" class="arrow" aria-label="Siguiente" data-testid="agenda-next" @click="shift(1)"><ChevronRight class="size-4" /></button>
        <button type="button" class="arrow text-xs font-semibold" data-testid="agenda-today" @click="anchor = today">Hoy</button>
        <strong class="ml-1 text-sm capitalize" data-testid="agenda-period">{{ caption }}</strong>
      </div>
      <div class="flex rounded-lg border border-line bg-canvas p-1">
        <button v-for="(label, mode) in views" :key="mode" type="button" :data-testid="'agenda-view-' + mode"
          class="rounded-md px-3 py-1.5 text-xs font-semibold" :aria-pressed="view === mode"
          :class="view === mode ? 'bg-brand text-[var(--ls-primary-ink)]' : 'text-muted'" @click="view = mode">{{ label }}</button>
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-3 text-xs text-muted">
      <input aria-label="Elegir fecha" type="date" :value="anchor" data-testid="agenda-date"
        class="rounded-md border border-line bg-surface px-2 py-1.5 text-ink" @change="changeDay(($event.target as HTMLInputElement).value, view)" />
      <label v-if="hourly && !blocking" class="flex items-center gap-2"><input v-model="showFree" type="checkbox" data-testid="agenda-availability" />Mostrar disponibilidad</label>
      <button v-if="canBlock" type="button" data-testid="block-mode"
        class="ml-auto inline-flex size-9 items-center justify-center rounded-lg border transition-colors"
        :class="blocking ? 'border-transparent bg-brand text-[var(--ls-primary-ink)]' : 'border-line text-muted hover:tint-primary'"
        aria-label="Modo bloqueo" :title="blocking ? 'Salir del modo bloqueo' : 'Activar modo bloqueo'"
        :aria-pressed="blocking" @click="blocking = !blocking">
        <LockKeyhole v-if="blocking" aria-hidden="true" class="size-4" />
        <LockKeyholeOpen v-else aria-hidden="true" class="size-4" />
      </button>
    </div>
    <div v-if="blocking" data-testid="block-guide" class="tint-primary flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 text-xs">
      <div>
        <strong class="text-primary">Modo bloqueo activo</strong>
        <p class="mt-1">Arrastra sobre {{ hourly ? "las horas" : view === "month" ? "los días" : "los meses" }} o toca una sola casilla. Al soltar podrás revisar el período y añadir un motivo.</p>
      </div>
      <button type="button" class="font-semibold text-primary underline underline-offset-2"
        @click="emit('create', { ...period, start: 0, end: 1440 })">
        Bloquear {{ view === "week" ? "semana" : view === "year" ? "año" : view === "day" ? "día" : "mes" }} {{ view === "week" ? "completa" : "completo" }}
      </button>
    </div>
    <div v-if="first && marked" role="status" data-testid="drag-range"
      class="pointer-events-none fixed bottom-5 left-1/2 z-40 max-w-[95vw] -translate-x-1/2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-[var(--ls-primary-ink)] shadow-lg">
      {{ describe(marked) }}
    </div>
    <div ref="grid" class="select-none" :class="{ selectable: blocking }"
      @pointerdown="begin" @pointermove="move" @pointerup="finish" @pointercancel="cancel" @lostpointercapture="cancel" @keydown.esc="cancel">
      <p v-if="view === 'day' && !days[0].events.length && !days[0].blocks.length" data-testid="agenda-empty" class="mb-2 text-xs text-muted">Sin sesiones ni bloqueos para esta fecha.</p>
      <p v-if="hourly && !hours.length" data-testid="agenda-no-hours" class="mb-2 text-xs text-muted">No hay horario de atención para este período.</p>
      <div v-if="hourly" class="grid gap-1.5" :class="view === 'week' ? 'grid-cols-1 lg:grid-cols-7' : 'grid-cols-1'">
        <section v-for="day in columns" :key="day.key" :data-day="day.key" :data-closed="day.closed ? 'true' : 'false'"
          class="column min-w-0" :style="{ gridRow: 'span ' + (hours.length + 1) }">
          <button type="button" class="mb-1.5 w-full rounded-md py-1.5 text-xs font-semibold"
            :class="day.key === today ? 'tint-primary text-primary' : 'bg-canvas text-muted'"
            @click="changeDay(day.key,'day')">
            {{ WEEKDAY_LABELS[(date(day.key).getDay()+6)%7] }} {{ day.label }}
            <span v-if="day.closed" class="ml-1 text-[10px] font-normal opacity-80" :data-testid="'day-closed-' + day.key">Cerrado</span>
          </button>
          <div class="contents">
            <template v-for="slot in day.slots" :key="slot.key">
              <div v-if="slot.event" :data-through="slot.key" :data-testid="'agenda-event-' + slot.event.id" class="event"
                :class="slot.event.state === 'blocked' ? 'busy' : 'tint-primary text-primary'">
                <strong>{{ slot.hour }}</strong>
                <p>{{ slot.event.patient }} · {{ slot.event.duration }} min</p>
                <button type="button" class="underline" :aria-expanded="detail === slot.event.id" :data-testid="'agenda-detail-' + slot.event.id"
                  @click="detail = detail === slot.event.id ? '' : slot.event.id">{{ detail === slot.event.id ? 'Ocultar' : 'Detalle' }}</button>
                <p v-if="detail === slot.event.id" :data-testid="'agenda-readonly-' + slot.event.id">{{ slot.event.service }} · {{ slot.event.state === 'busy' ? 'Ocupado' : 'No disponible' }}</p>
              </div>
              <button v-else-if="slot.block" type="button" class="event busy w-full text-left" :data-testid="'blocked-' + slot.key"
                :style="{ gridRow: 'span ' + slot.rows }" @click="emit('inspect',slot.block.id)">
                <LockKeyhole class="mr-1 inline size-3" />Bloqueado
                <span class="block text-[11px]">{{ time(Math.max(slot.block.start, slot.range.start)) }}–{{ time(Math.min(slot.block.end, slot.range.start + slot.rows * 60)) }}</span>
              </button>
              <button v-else-if="showFree || blocking" type="button" :data-testid="'slot-' + slot.key" :data-period="slot.key"
                :data-availability="slot.availability"
                :disabled="!blocking && (slot.outside || slot.availability === 'closed' || slot.availability === 'none')"
                :aria-pressed="!!selection && overlaps(selection,slot.range)" class="event w-full border border-line text-left"
                :class="marked && overlaps(marked,slot.range) ? 'bg-brand text-[var(--ls-primary-ink)]' :
                  (!slot.outside && slot.availability === 'full') || blocking ? 'text-muted hover:tint-primary' : 'bg-canvas text-muted'"
                @click="clickCell($event, slot.key)">{{ slot.hour }} · {{ slot.outside && (slot.availability === 'full' || slot.availability === 'partial') ? 'Fuera de plazo' : slotLabel(slot) }}</button>
              <div v-else class="event bg-canvas" />
            </template>
          </div>
        </section>
      </div>
      <div v-else class="grid gap-1" :class="view === 'month' ? 'grid-cols-7' : 'grid-cols-3 sm:grid-cols-4'">
        <template v-if="view === 'month'">
          <span v-for="label in WEEKDAY_LABELS" :key="label" class="py-2 text-center text-xs text-muted">{{ label }}</span>
        </template>
        <button v-for="day in days" :key="day.key" type="button" :data-period="day.key"
          :data-testid="view === 'year' ? 'agenda-year-month-' + day.key.slice(0,7) : 'agenda-month-day-' + day.key"
          :data-count="day.sessions + day.unavailable" :aria-label="day.key + ', sesiones: ' + day.sessions + ', bloqueos: ' + day.unavailable"
          class="min-h-20 min-w-0 rounded-lg border border-line px-1 py-2 text-center text-xs"
          :class="[marked && overlaps(marked,{from:day.key,to:day.end,start:0,end:1440}) ? 'bg-brand text-[var(--ls-primary-ink)]' : 'hover:tint-primary',
            contains({from:day.key,to:day.end,start:0,end:1440}, today) ? 'ring-1 ring-inset ring-[var(--ls-brand-primary)]' : '',
            day.key < period.from || day.key > period.to ? 'text-muted' : '']"
          @click="clickCell($event, day.key)">
          <strong class="block capitalize [overflow-wrap:anywhere]">{{ day.label }}</strong>
          <span v-if="day.sessions" class="mt-1 block text-[11px]">● {{ day.sessions }} <span class="hidden lg:inline">ses.</span></span>
          <span v-if="day.unavailable" class="mt-1 block text-[11px]"><LockKeyhole class="inline size-3" /> {{ day.unavailable }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.arrow { border: 1px solid var(--color-line); border-radius: .5rem; padding: .45rem; }
.event { padding: .45rem; font-size: .75rem; line-height: 1.25; border-radius: .5rem; min-height: 2.65rem; overflow-wrap: anywhere; }
.busy { background: var(--ls-status-warning-soft); color: var(--ls-status-warning); }
.column { display: grid; grid-template-rows: subgrid; row-gap: .25rem; }
.selectable [data-period] {
  touch-action: none;
  cursor: crosshair;
  outline: 1px dashed var(--ls-brand-primary);
  outline-offset: -2px;
}
.selectable [data-period]:focus-visible { outline: 2px solid var(--ls-focus); }
</style>
