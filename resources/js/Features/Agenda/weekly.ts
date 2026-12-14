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

// Shared only across role changes and navigation in this preview. No persistence
// or remote calls: a page reload restores the synthetic default week.
const store = reactive<Record<string, Record<string, WeekSchedule>>>({});

export function defaultWeek(): WeekSchedule {
  return Array.from({ length: 7 }, () => [{ ...DEFAULT_RANGE }]);
}

export function cloneWeek(week: WeekSchedule): WeekSchedule {
  return week.map((day) => day.map((range) => ({ ...range })));
}

export function readWeek(practice: string, professional: string): WeekSchedule {
  const saved = store[practice]?.[professional];
  return saved ? cloneWeek(saved) : defaultWeek();
}

export function writeWeek(practice: string, professional: string, week: WeekSchedule): void {
  if (!store[practice]) store[practice] = {};
  store[practice][professional] = cloneWeek(week);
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

export function validateWeek(week: WeekSchedule): string {
  for (let day = 0; day < week.length; day += 1) {
    const ranges = week[day];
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
