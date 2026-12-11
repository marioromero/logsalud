export type StatusTone = "neutral" | "info" | "success" | "warning" | "danger";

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
