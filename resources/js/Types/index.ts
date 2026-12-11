export type StatusTone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "confirmed"
  | "completed"
  | "active";

export interface TableColumn {
  key: string;
  label: string;
}

export interface TableRow {
  id: string;
  [key: string]: string;
}

export interface TimelineItem {
  id: string;
  date: string;
  user: string;
  action: string;
  status: string;
}

export interface CalendarSlot {
  id: string;
  day: string;
  time: string;
  state: "free" | "busy" | "blocked";
  now?: boolean;
}

export interface PlanSummary {
  id: string;
  name: string;
  sessions: number;
  progress: number;
}

export interface TabItem {
  id: string;
  label: string;
  disabled?: boolean;
}

export type AgendaView = "day" | "week" | "month";
export type AgendaSlotState = "free" | "busy" | "blocked";

export interface AgendaEvent {
  id: string;
  date: string;
  start: string;
  duration: number;
  patient: string;
  service: string;
  status: string;
  tone: StatusTone;
  state: AgendaSlotState;
}

export interface PlanGroup {
  id: string;
  name: string;
}

export interface SessionCard {
  id: string;
  title: string;
  planId: string | null;
  status: string;
  tone: StatusTone;
  duration: number;
}
