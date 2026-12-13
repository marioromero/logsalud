import { dateKey } from "../../Data/agenda";
import type { AgendaEvent } from "../../Types";

// Each preview profile has its own sample day. Unknown pairs have no entries.
const profiles: Record<string, [string, string]> = {
  "central/u-pro": ["Camila R.", "10:00"],
  "central/u-dual": ["Elisa M.", "11:00"],
  "norte/u-norte": ["Nicolás V.", "15:00"],
};

export function scheduleFor(practiceId: string, userId: string, today: Date): AgendaEvent[] {
  const profile = profiles[practiceId + "/" + userId];
  if (!profile) return [];
  const [patient, start] = profile;
  const date = dateKey(today);
  return [
    {
      id: "consultation", date, start, duration: 45, patient,
      service: "Kinesiología", status: "Confirmada", tone: "confirmed", state: "busy",
    },
    {
      id: "break", date, start: "13:00", duration: 60, patient: "Pausa",
      service: "Almuerzo", status: "Bloqueado", tone: "warning", state: "blocked",
    },
  ];
}
