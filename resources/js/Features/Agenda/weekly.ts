import { reactive } from "vue";
import type { AgendaEvent } from "../../Types";
import { minutes } from "./blocks";

export type TimeRange = { start: number; end: number };
/** Monday-first recurring week. Each day contains zero (closed) or more ranges. */
export type WeekSchedule = TimeRange[][];

export const WEEKDAY_NAMES = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
];

const DEFAULT_RANGE: TimeRange = { start: 8 * 60, end: 18 * 60 };

/** Practice-wide default week plus the professionals that customized it. */
type PracticeSchedules = { general: WeekSchedule; overrides: Record<string, WeekSchedule> };

// Shared only across role changes and navigation in this preview. No persistence
// or remote calls: a page reload restores the synthetic default week.
const store = reactive<Record<string, PracticeSchedules>>({});

function state(practice: string): PracticeSchedules {
  if (!store[practice]) store[practice] = { general: defaultWeek(), overrides: {} };
  return store[practice];
}

export function defaultWeek(): WeekSchedule {
  return Array.from({ length: 7 }, () => [{ ...DEFAULT_RANGE }]);
}

export function cloneWeek(week: WeekSchedule): WeekSchedule {
  return week.map((day) => day.map((range) => ({ ...range })));
}

/** Compact description of an effective week for summary rows. */
export function weekSummary(week: WeekSchedule): string {
  const open = week.filter((day) => day.length).length;
  const standard = week.every(
    (day) => day.length === 1 && day[0].start === 8 * 60 && day[0].end === 18 * 60,
  );
  if (!open) return "Todos los días cerrados";
  if (standard) return "08:00–18:00 todos los días";
  return open === 1 ? "1 día con atención" : `${open} días con atención`;
}

/** Practice-wide default that every professional inherits unless they override it. */
export function practiceWeek(practice: string): WeekSchedule {
  const saved = store[practice]?.general;
  return saved ? cloneWeek(saved) : defaultWeek();
}

export function inheritsWeek(practice: string, professional: string): boolean {
  return !store[practice]?.overrides[professional];
}

/** Effective week: the individual override or, when absent, the latest practice default. */
export function readWeek(practice: string, professional: string): WeekSchedule {
  const saved = store[practice]?.overrides[professional] ?? store[practice]?.general;
  return saved ? cloneWeek(saved) : defaultWeek();
}

/** Individual override. Self-edit and administrator edits both land here. */
export function writeWeek(practice: string, professional: string, week: WeekSchedule): void {
  state(practice).overrides[professional] = cloneWeek(week);
}

/** Practice default. Individual overrides are preserved. */
export function writePracticeWeek(practice: string, week: WeekSchedule): void {
  state(practice).general = cloneWeek(week);
}

/** Drop the override so the professional inherits the practice default again. */
export function clearWeek(practice: string, professional: string): void {
  const current = store[practice];
  if (current) delete current.overrides[professional];
}

export function weekdayIndex(key: string): number {
  const day = new Date(key + "T12:00:00").getDay();
  return (day + 6) % 7;
}

export function rangesFor(week: WeekSchedule, key: string): TimeRange[] {
  return week[weekdayIndex(key)] ?? [];
}

/** Treat adjacent ranges as a single continuous window. */
export function covers(ranges: TimeRange[], start: number, end: number): boolean {
  let merged: TimeRange | null = null;
  for (const range of [...ranges].sort((a, b) => a.start - b.start)) {
    if (!merged) {
      merged = { ...range };
    } else if (range.start <= merged.end) {
      merged.end = Math.max(merged.end, range.end);
    } else {
      if (merged.start <= start && merged.end >= end) return true;
      merged = { ...range };
    }
  }
  return !!merged && merged.start <= start && merged.end >= end;
}

export function intersects(ranges: TimeRange[], start: number, end: number): boolean {
  return ranges.some((range) => range.start < end && range.end > start);
}

export function validateDay(day: number, ranges: TimeRange[]): string {
  for (let index = 0; index < ranges.length; index += 1) {
    const range = ranges[index];
    if (
      !Number.isInteger(range.start) ||
      !Number.isInteger(range.end) ||
      range.start < 0 ||
      range.end > 1440 ||
      range.start >= range.end
    ) {
      return `Revisa el ${WEEKDAY_NAMES[day]}: cada tramo debe tener inicio menor que fin, entre 00:00 y 24:00.`;
    }
    if (range.start % 15 !== 0 || range.end % 15 !== 0) {
      return `Revisa el ${WEEKDAY_NAMES[day]}: usa pasos de 15 minutos.`;
    }
    if (index > 0 && range.start < ranges[index - 1].end) {
      return `Revisa el ${WEEKDAY_NAMES[day]}: los tramos deben ir en orden y no superponerse.`;
    }
  }
  return "";
}

export function validateWeek(week: WeekSchedule): string {
  for (let day = 0; day < week.length; day += 1) {
    const error = validateDay(day, week[day]);
    if (error) return error;
  }
  return "";
}

/** Appointments that would stop fitting inside the proposed recurring week. */
export function affectedAppointments(
  week: WeekSchedule,
  events: AgendaEvent[],
  today: string,
): AgendaEvent[] {
  return events.filter((event) => {
    if (event.state !== "busy" || event.date < today) return false;
    const start = minutes(event.start);
    return !covers(rangesFor(week, event.date), start, start + event.duration);
  });
}
