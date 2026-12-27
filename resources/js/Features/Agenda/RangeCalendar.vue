<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { ChevronLeft, ChevronRight, Eye, LockKeyhole, LockKeyholeOpen } from "lucide-vue-next";
import { WEEKDAY_LABELS, dateKey } from "../../Data/agenda";
import type { AgendaEvent } from "../../Types";
import { contains, describe, minutes, overlaps, time, type Block, type Period } from "./blocks";
import { covers, intersects, rangesFor, type WeekSchedule } from "./weekly";

type SlotAvailability = "full" | "partial" | "none" | "closed";
type Interval = { start: number; end: number };
type FreeFragment = {
  key: string;
  period: Period;
  start: number;
  end: number;
  top: number;
  height: number;
};
const HOUR_HEIGHT = 64;
const HOUR_GAP = 4;
const props = withDefaults(defineProps<{
  events: AgendaEvent[];
  blocks: Block[];
  canBlock: boolean;
  canBook: boolean;
  blockCount: number;
  today: string;
  latest: string;
  week: WeekSchedule;
  booking?: boolean;
  initialView?: "day" | "week";
  initialAnchor?: string;
  testPrefix?: string;
  consentIndicators?: Record<string, { label: string; tone: "warning" | "danger" }>;
}>(), {
  booking: false,
  initialView: "week",
  initialAnchor: "",
  testPrefix: "",
  consentIndicators: () => ({}),
});
const emit = defineEmits<{
  create: [period: Period];
  "open-event": [event: AgendaEvent];
  "open-block": [id: number];
  "open-blocks": [];
  book: [period: Period];
}>();
const views = { day: "Día", week: "Semana", month: "Mes", year: "Año" };
type View = keyof typeof views;
const view = ref<View>(props.initialView);
const anchor = ref(props.initialAnchor || props.today);
const showFree = ref(true);
const grid = ref<HTMLElement>();
const blocking = defineModel<boolean>("blocking", { required: true });
const pointer = ref<number | null>(null);
const first = ref("");
const last = ref("");
const popover = ref<{ key: string; period: Period; top: number; left: number } | null>(null);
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
function subtractIntervals(base: Interval[], occupied: Interval[]): Interval[] {
  let result = base.map((item) => ({ ...item })).sort((a, b) => a.start - b.start);
  for (const busy of occupied) {
    const next: Interval[] = [];
    for (const item of result) {
      if (busy.end <= item.start || busy.start >= item.end) {
        next.push(item);
        continue;
      }
      if (busy.start > item.start) next.push({ start: item.start, end: busy.start });
      if (busy.end < item.end) next.push({ start: busy.end, end: item.end });
    }
    result = next;
  }
  return result.filter((item) => item.start < item.end);
}
// Whole-day blocks describe availability, not opening hours: they must not stretch
// the grid to 00:00–24:00.
const wholeDay = (period: Period | Block) => period.start <= 0 && period.end >= 1440;
const hours = computed(() => {
  if (!hourly.value) return [];
  const points: number[] = [];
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
    const fragments: FreeFragment[] = [];
    if (event) {
      const available = availability
        .map(item => ({ start: Math.max(item.start, range.start), end: Math.min(item.end, range.end) }))
        .filter(item => item.start < item.end);
      const occupied: Interval[] = [];
      for (const item of day.events) {
        const start = minutes(item.start);
        const end = start + item.duration;
        if (start < range.end && end > range.start) {
          occupied.push({ start: Math.max(start, range.start), end: Math.min(end, range.end) });
        }
      }
      for (const item of day.blocks) {
        if (item.from <= day.key && day.key <= item.to && item.start < range.end && item.end > range.start) {
          occupied.push({ start: Math.max(item.start, range.start), end: Math.min(item.end, range.end) });
        }
      }
      for (const piece of subtractIntervals(available, occupied)) {
        fragments.push({
          key: day.key + "T" + time(piece.start),
          period: { from: day.key, to: day.key, start: piece.start, end: piece.end },
          start: piece.start,
          end: piece.end,
          top: ((piece.start - range.start) / 60) * HOUR_HEIGHT,
          height: ((piece.end - piece.start) / 60) * HOUR_HEIGHT,
        });
      }
    }
    return {
      outside: day.key > props.latest,
      hour,
      range,
      key: day.key + "T" + hour,
      event,
      rows: 1,
      block,
      availability: state,
      fragments,
    };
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
  const toDate = view.value === "year" ? monthEnd(to) : to;
  return { from, to: toDate, start: 0, end: 1440 };
}
const marked = computed(() => first.value ? span(first.value, last.value) : null);
function changeDay(key: string, mode: View) {
  if (key) {
    anchor.value = key;
    view.value = mode;
  }
}
function openPopover(event: MouseEvent, key: string, range?: Period) {
  if (!props.canBook && !props.canBlock) return;
  const target = event.currentTarget as HTMLElement | null;
  if (!target) return;
  const box = target.getBoundingClientRect();
  const width = 224;
  const left = Math.min(Math.max(8, box.left), Math.max(8, window.innerWidth - width - 8));
  const below = box.bottom + 6;
  const top = below + 112 > window.innerHeight ? Math.max(8, box.top - 112) : below;
  popover.value = { key, period: range ?? freePeriod(key), top, left };
}
function clickFragment(event: MouseEvent, outside: boolean, fragment: FreeFragment) {
  if (outside || (!props.canBook && !props.canBlock)) return;
  if (props.booking) {
    emit("book", fragment.period);
    return;
  }
  openPopover(event, fragment.key, fragment.period);
}
function clickCell(event: MouseEvent, key: string) {
  if (blocking.value) {
    // A pointer selection is handled on release. Keyboard activation has no pointer event.
    if (!event.detail) emit("create", span(key, key));
    return;
  }
  if (!hourly.value) {
    changeDay(key, view.value === "year" ? "month" : "day");
    return;
  }
  if (key.slice(0, 10) > props.latest) return;
  if (props.booking) {
    emit("book", freePeriod(key));
    return;
  }
  openPopover(event, key);
}
function bookPeriod() {
  if (!popover.value) return;
  emit("book", popover.value.period);
  popover.value = null;
}
function blockPeriod() {
  if (!popover.value) return;
  emit("create", popover.value.period);
  popover.value = null;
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
function yFor(relMinutes: number): number {
  const row = Math.floor(relMinutes / 60);
  const offset = relMinutes - row * 60;
  return row * (HOUR_HEIGHT + HOUR_GAP) + (offset / 60) * HOUR_HEIGHT;
}
function eventGeometry(event: AgendaEvent): { top: number; height: number } | null {
  const slots = hours.value;
  if (!slots.length) return null;
  const total = slots.length * 60;
  const startRel = Math.max(0, minutes(event.start) - minutes(slots[0]!));
  const endRel = Math.min(total, startRel + event.duration);
  const top = yFor(startRel);
  const bottom =
    endRel >= total
      ? (slots.length - 1) * (HOUR_HEIGHT + HOUR_GAP) + HOUR_HEIGHT
      : yFor(endRel);
  return { top, height: bottom - top };
}
function eventStyle(event: AgendaEvent): Record<string, string> {
  const geometry = eventGeometry(event);
  if (!geometry) return {};
  return { top: `${geometry.top}px`, height: `${geometry.height}px` };
}
function compactEvent(event: AgendaEvent): boolean {
  return (eventGeometry(event)?.height ?? 0) < 24;
}
function indicatorFor(event: AgendaEvent): { label: string; tone: "warning" | "danger" } | null {
  return props.consentIndicators?.[event.id] ?? null;
}
function eventLabel(event: AgendaEvent): string {
  const end = time(minutes(event.start) + event.duration);
  const indicator = indicatorFor(event);
  return `${event.start}–${end} · ${event.patient} · ${event.duration} min${indicator ? ` · ${indicator.label}` : ""}`;
}
function onDocumentPointer(event: PointerEvent) {
  if (!popover.value) return;
  const target = event.target as Element | null;
  if (target?.closest("[data-testid='slot-popover']")) return;
  popover.value = null;
}
function onDocumentKey(event: KeyboardEvent) {
  if (event.key === "Escape") popover.value = null;
}
watch(
  () => !!popover.value,
  (open) => {
    if (open) {
      document.addEventListener("pointerdown", onDocumentPointer, true);
      document.addEventListener("keydown", onDocumentKey);
    } else {
      document.removeEventListener("pointerdown", onDocumentPointer, true);
      document.removeEventListener("keydown", onDocumentKey);
    }
  },
);
onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onDocumentPointer, true);
  document.removeEventListener("keydown", onDocumentKey);
});
watch([anchor, view, showFree, blocking], () => {
  popover.value = null;
  cancel();
});
watch(() => props.week, () => {
  popover.value = null;
  cancel();
});
watch(() => props.initialAnchor, (value) => {
  if (value && value !== anchor.value) {
    anchor.value = value;
    popover.value = null;
    cancel();
  }
});
</script>

<template>
  <div :data-testid="testPrefix + 'agenda'" class="min-w-0 space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-1">
        <button type="button" class="arrow" aria-label="Anterior" :data-testid="testPrefix + 'agenda-prev'" @click="shift(-1)"><ChevronLeft class="size-4" /></button>
        <button type="button" class="arrow" aria-label="Siguiente" :data-testid="testPrefix + 'agenda-next'" @click="shift(1)"><ChevronRight class="size-4" /></button>
        <button type="button" class="arrow text-xs font-semibold" :data-testid="testPrefix + 'agenda-today'" @click="anchor = today">Hoy</button>
        <strong class="ml-1 text-sm capitalize" :data-testid="testPrefix + 'agenda-period'">{{ caption }}</strong>
      </div>
      <div class="flex rounded-lg border border-line bg-canvas p-1">
        <button v-for="(label, mode) in views" :key="mode" type="button" :data-testid="testPrefix + 'agenda-view-' + mode"
          class="rounded-md px-3 py-1.5 text-xs font-semibold" :aria-pressed="view === mode"
          :class="view === mode ? 'bg-brand text-[var(--ls-primary-ink)]' : 'text-muted'" @click="view = mode">{{ label }}</button>
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-3 text-xs text-muted">
      <input v-if="!booking" aria-label="Elegir fecha" type="date" :value="anchor" :data-testid="testPrefix + 'agenda-date'"
        class="rounded-md border border-line bg-surface px-2 py-1.5 text-ink" @change="changeDay(($event.target as HTMLInputElement).value, view)" />
      <label v-if="hourly && !blocking && !booking" class="flex items-center gap-2"><input v-model="showFree" type="checkbox" :data-testid="testPrefix + 'agenda-availability'" />Mostrar disponibilidad</label>
      <div v-if="!booking" class="ml-auto flex items-center gap-2">
        <span class="text-[11px] font-medium">Bloqueos</span>
        <div class="flex items-center gap-1">
          <button v-if="canBlock" type="button" :data-testid="testPrefix + 'block-mode'"
            class="inline-flex size-9 items-center justify-center rounded-lg border transition-colors"
            :class="blocking ? 'border-transparent bg-brand text-[var(--ls-primary-ink)]' : 'border-line text-muted hover:tint-primary'"
            aria-label="Modo bloqueo" :title="blocking ? 'Salir del modo bloqueo' : 'Activar modo bloqueo'"
            :aria-pressed="blocking" @click="blocking = !blocking">
            <LockKeyhole v-if="blocking" aria-hidden="true" class="size-4" />
            <LockKeyholeOpen v-else aria-hidden="true" class="size-4" />
          </button>
          <button type="button" :data-testid="testPrefix + 'open-blocks'"
            class="inline-flex size-9 items-center justify-center rounded-lg border border-line text-muted hover:tint-primary"
            :aria-label="'Ver bloqueos (' + blockCount + ')'" title="Ver bloqueos" @click="emit('open-blocks')">
            <Eye aria-hidden="true" class="size-4" />
          </button>
        </div>
      </div>
    </div>
    <div v-if="blocking" :data-testid="testPrefix + 'block-guide'" class="pointer-events-none fixed bottom-5 left-1/2 z-40 flex max-w-[95vw] -translate-x-1/2 flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-2 text-xs shadow-lg">
      <strong class="text-primary">Modo bloqueo</strong>
      <span>Arrastra o toca una casilla.</span>
      <button type="button" class="pointer-events-auto font-semibold text-primary underline underline-offset-2"
        @click="emit('create', { ...period, start: 0, end: 1440 })">
        Bloquear {{ view === "week" ? "semana" : view === "year" ? "año" : view === "day" ? "día" : "mes" }} {{ view === "week" ? "completa" : "completo" }}
      </button>
    </div>
    <div v-if="first && marked" role="status" :data-testid="testPrefix + 'drag-range'"
      class="pointer-events-none fixed bottom-20 left-1/2 z-40 max-w-[95vw] -translate-x-1/2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-[var(--ls-primary-ink)] shadow-lg">
      {{ describe(marked) }}
    </div>
    <div ref="grid" class="select-none" :class="{ selectable: blocking }"
      @pointerdown="begin" @pointermove="move" @pointerup="finish" @pointercancel="cancel" @lostpointercapture="cancel" @keydown.esc="cancel">
      <p v-if="!booking && view === 'day' && !days[0].events.length && !days[0].blocks.length" :data-testid="testPrefix + 'agenda-empty'" class="mb-2 text-xs text-muted">Sin sesiones ni bloqueos para esta fecha.</p>
      <p v-if="hourly && !hours.length" :data-testid="testPrefix + 'agenda-no-hours'" class="mb-2 text-xs text-muted">No hay horario de atención para este período.</p>
      <div v-if="hourly" class="grid gap-1.5" :class="view === 'week' ? 'grid-cols-1 lg:grid-cols-7' : 'grid-cols-1'">
        <section v-for="day in columns" :key="day.key" :data-day="day.key" :data-closed="day.closed ? 'true' : 'false'"
          class="min-w-0">
          <button type="button" class="mb-1.5 w-full rounded-md py-1.5 text-xs font-semibold"
            :class="day.key === today ? 'tint-primary text-primary' : 'bg-canvas text-muted'"
            @click="changeDay(day.key,'day')">
            {{ WEEKDAY_LABELS[(date(day.key).getDay()+6)%7] }} {{ day.label }}
            <span v-if="day.closed" class="ml-1 text-[10px] font-normal opacity-80" :data-testid="testPrefix + 'day-closed-' + day.key">Cerrado</span>
          </button>
          <div class="relative grid gap-1" :style="{ gridTemplateRows: 'repeat(' + hours.length + ', ' + HOUR_HEIGHT + 'px)' }">
            <template v-for="slot in day.slots" :key="slot.key">
              <template v-if="slot.event">
                <div v-if="!blocking && showFree && slot.fragments.length" :data-through="slot.key" class="hour-cell relative">
                  <button
                    v-for="fragment in slot.fragments"
                    :key="fragment.key"
                    type="button"
                    class="free-fragment absolute left-0 right-0 w-full border border-line text-left"
                    :style="{ top: fragment.top + 'px', height: fragment.height + 'px' }"
                    :data-testid="testPrefix + 'free-' + fragment.key"
                    :data-period="slot.key"
                    :data-availability="slot.availability"
                    :aria-label="time(fragment.start) + '–' + time(fragment.end) + ' · ' + (slot.outside ? 'Fuera de plazo' : slotLabel(slot))"
                    :aria-expanded="popover?.key === fragment.key"
                    aria-haspopup="dialog"
                    :disabled="slot.outside || (!canBook && !canBlock)"
                    :class="[slot.outside ? 'bg-canvas text-muted' : 'text-muted hover:tint-primary',
                      first && marked && overlaps(marked, fragment.period) ? 'bg-brand text-[var(--ls-primary-ink)]' : '',
                      popover?.key === fragment.key ? 'ring-2 ring-[var(--ls-focus)]' : '']"
                    @click="clickFragment($event, slot.outside, fragment)"
                  >{{ time(fragment.start) }} · {{ slot.outside ? 'Fuera de plazo' : slotLabel(slot) }}</button>
                </div>
                <div v-else :data-through="slot.key" class="hour-cell event" aria-hidden="true" />
              </template>
              <button v-else-if="slot.block" type="button" class="event busy w-full text-left" :data-testid="testPrefix + 'blocked-' + slot.key"
                :style="{ gridRow: 'span ' + slot.rows, minHeight: (slot.rows * HOUR_HEIGHT + (slot.rows - 1) * HOUR_GAP) + 'px' }"
                @click="emit('open-block', slot.block.id)">
                <LockKeyhole class="mr-1 inline size-3" />Bloqueado
                <span class="block text-[11px]">{{ time(Math.max(slot.block.start, slot.range.start)) }}–{{ time(Math.min(slot.block.end, slot.range.start + slot.rows * 60)) }}</span>
              </button>
              <button v-else-if="showFree || blocking" type="button" :data-testid="testPrefix + 'slot-' + slot.key" :data-period="slot.key"
                :data-availability="slot.availability"
                :disabled="!blocking && (slot.outside || slot.availability === 'closed' || slot.availability === 'none' || (!canBook && !canBlock))"
                :aria-expanded="booking ? undefined : popover?.key === slot.key"
                :aria-haspopup="booking ? undefined : 'dialog'"
                class="event hour-cell w-full border border-line text-left"
                :class="[first && marked && overlaps(marked,slot.range) ? 'bg-brand text-[var(--ls-primary-ink)]' :
                  (!slot.outside && slot.availability === 'full') || blocking ? 'text-muted hover:tint-primary' : 'bg-canvas text-muted',
                  popover?.key === slot.key ? 'ring-2 ring-[var(--ls-focus)]' : '']"
                @click="clickCell($event, slot.key)">{{ slot.hour }} · {{ slot.outside && (slot.availability === 'full' || slot.availability === 'partial') ? 'Fuera de plazo' : slotLabel(slot) }}</button>
              <div v-else class="hour-cell event bg-canvas" />
            </template>
            <div class="pointer-events-none absolute inset-0 z-10">
              <button
                v-for="event in day.events"
                :key="event.id"
                type="button"
                class="appointment absolute left-0 right-0 w-full overflow-hidden text-left"
                :class="[event.state === 'blocked' ? 'busy' : 'tint-primary text-primary', compactEvent(event) ? 'compact' : '', blocking ? 'pointer-events-none' : 'pointer-events-auto']"
                :style="eventStyle(event)"
                :aria-label="eventLabel(event)"
                :data-testid="testPrefix + 'agenda-detail-' + event.id"
                @click="!booking && emit('open-event', event)"
              >
                <span v-if="compactEvent(event)" :data-testid="testPrefix + 'agenda-event-' + event.id" class="sr-only">
                  {{ eventLabel(event) }}
                </span>
                <span v-else :data-testid="testPrefix + 'agenda-event-' + event.id" class="block">
                  <strong>{{ event.start }}</strong>
                  <p>{{ event.patient }} · {{ event.duration }} min</p>
                </span>
                <span
                  v-if="indicatorFor(event)"
                  :data-testid="testPrefix + 'consent-indicator-' + event.id"
                  :title="indicatorFor(event)!.label"
                  :aria-label="indicatorFor(event)!.label"
                  role="img"
                  class="consent-indicator"
                  :class="indicatorFor(event)!.tone === 'danger' ? 'bg-[var(--color-danger)]' : 'bg-[var(--color-warning)]'"
                />
              </button>
            </div>
          </div>
        </section>
      </div>
      <div v-else class="grid gap-1" :class="view === 'month' ? 'grid-cols-7' : 'grid-cols-3 sm:grid-cols-4'">
        <template v-if="view === 'month'">
          <span v-for="label in WEEKDAY_LABELS" :key="label" class="py-2 text-center text-xs text-muted">{{ label }}</span>
        </template>
        <button v-for="day in days" :key="day.key" type="button" :data-period="day.key"
          :data-testid="testPrefix + (view === 'year' ? 'agenda-year-month-' + day.key.slice(0,7) : 'agenda-month-day-' + day.key)"
          :data-count="day.sessions + day.unavailable" :aria-label="day.key + ', sesiones: ' + day.sessions + ', bloqueos: ' + day.unavailable"
          class="min-h-20 min-w-0 rounded-lg border border-line px-1 py-2 text-center text-xs"
          :class="[first && marked && overlaps(marked,{from:day.key,to:day.end,start:0,end:1440}) ? 'bg-brand text-[var(--ls-primary-ink)]' : 'hover:tint-primary',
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
  <Teleport to="body">
    <div
      v-if="popover"
      data-testid="slot-popover"
      role="dialog"
      aria-label="Acciones para el horario"
      class="fixed z-50 w-56 rounded-xl border border-line bg-surface p-3 shadow-xl"
      :style="{ top: popover.top + 'px', left: popover.left + 'px' }"
      @keydown.esc.stop="popover = null"
    >
      <p class="text-xs font-semibold text-ink">{{ time(popover.period.start) }}–{{ time(popover.period.end) }}</p>
      <div class="mt-2 flex flex-wrap gap-2">
        <button
          v-if="canBook"
          type="button"
          data-testid="slot-popover-book"
          class="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-[var(--ls-primary-ink)]"
          @click="bookPeriod"
        >
          Agendar
        </button>
        <button
          v-if="canBlock"
          type="button"
          data-testid="slot-popover-block"
          class="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink hover:tint-primary"
          @click="blockPeriod"
        >
          Bloquear
        </button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.arrow { border: 1px solid var(--color-line); border-radius: .5rem; padding: .45rem; }
.event { padding: .3rem .4rem; font-size: .72rem; line-height: 1.15; border-radius: .5rem; min-height: 2.65rem; overflow-wrap: anywhere; }
.appointment { padding: 0 .35rem; font-size: .72rem; line-height: 1.15; border-radius: .45rem; overflow-wrap: anywhere; }
.appointment.compact { padding: 0; border-radius: .35rem; }
.consent-indicator { position: absolute; right: 2px; top: 2px; width: .4rem; height: .4rem; border-radius: 999px; box-shadow: 0 0 0 1px var(--ls-surface); pointer-events: none; }
.hour-cell { height: 64px; min-height: 64px; overflow: hidden; }
.free-fragment { border-radius: .5rem; padding: .15rem .4rem; font-size: .72rem; line-height: 1.15; overflow: hidden; overflow-wrap: anywhere; }
.busy { background: var(--ls-status-warning-soft); color: var(--ls-status-warning); }
.selectable [data-period] {
  touch-action: none;
  cursor: crosshair;
  outline: 1px dashed var(--ls-brand-primary);
  outline-offset: -2px;
}
.selectable [data-period]:focus-visible { outline: 2px solid var(--ls-focus); }
</style>
