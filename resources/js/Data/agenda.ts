import type { AgendaEvent } from "../Types";

/**
 * Fixtures sintéticas compartidas, indexadas por fecha real.
 * Viven fuera de WeekCalendar para que el componente sea reutilizable
 * y todas las vistas (día/semana/mes) deriven de la misma fuente.
 * Las fechas se calculan relativas al día actual para no fijar el calendario.
 */
export const AGENDA_HOURS = [
  "08:00",
  "09:00",
  "10:00",
  "11:00",
  "12:00",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
  "17:00",
];

export const WEEKDAY_LABELS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

export function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function relativeDate(days: number): string {
  const base = new Date();
  base.setHours(12, 0, 0, 0);
  base.setDate(base.getDate() + days);
  return dateKey(base);
}

function lastDayOfCurrentMonth(): string {
  const base = new Date();
  return dateKey(new Date(base.getFullYear(), base.getMonth() + 1, 0, 12));
}

const TODAY = relativeDate(0);

export const agendaEvents: AgendaEvent[] = [
  {
    id: "e1",
    date: TODAY,
    start: "10:00",
    duration: 45,
    patient: "Paciente sintético A",
    service: "Kinesiología",
    status: "Confirmada",
    tone: "confirmed",
    state: "busy",
  },
  {
    id: "e2",
    date: TODAY,
    start: "14:00",
    duration: 30,
    patient: "Paciente sintético C",
    service: "Masoterapia",
    status: "No disponible",
    tone: "warning",
    state: "blocked",
  },
  {
    id: "e3",
    date: TODAY,
    start: "11:00",
    duration: 60,
    patient: "Paciente sintético B",
    service: "Rehabilitación",
    status: "Completada",
    tone: "completed",
    state: "busy",
  },
  {
    id: "e4",
    date: relativeDate(3),
    start: "09:00",
    duration: 45,
    patient: "Paciente sintético D",
    service: "Kinesiología",
    status: "Confirmada",
    tone: "confirmed",
    state: "busy",
  },
  {
    id: "e5",
    date: relativeDate(5),
    start: "15:00",
    duration: 60,
    patient: "Paciente sintético E",
    service: "Rehabilitación",
    status: "Completada",
    tone: "completed",
    state: "busy",
  },
  {
    id: "e6",
    date: relativeDate(-2),
    start: "16:00",
    duration: 30,
    patient: "Paciente sintético F",
    service: "Masoterapia",
    status: "Confirmada",
    tone: "confirmed",
    state: "busy",
  },
  {
    id: "e7",
    date: lastDayOfCurrentMonth(),
    start: "12:00",
    duration: 45,
    patient: "Paciente sintético G",
    service: "Kinesiología",
    status: "Completada",
    tone: "completed",
    state: "busy",
  },
];

export function eventsForDate(events: AgendaEvent[], key: string): AgendaEvent[] {
  return events
    .filter((event) => event.date === key)
    .slice()
    .sort((a, b) => a.start.localeCompare(b.start));
}

export function countForDate(events: AgendaEvent[], key: string): number {
  return events.filter((event) => event.date === key).length;
}

export function formatSlotLabel(key: string): string {
  const [date, time] = key.split("T");
  if (!date || !time) {
    return "Ninguno";
  }
  const parsed = new Date(`${date}T12:00:00`);
  const weekday = WEEKDAY_LABELS[(parsed.getDay() + 6) % 7] ?? "";
  return `${weekday} ${parsed.getDate()} · ${time}`;
}
