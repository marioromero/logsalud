import { dateKey } from "../../Data/agenda";

export type LeadTime = { amount: number; unit: "days" | "weeks" | "months" };
export type BookingRules = { general: LeadTime; individual: LeadTime | null };

// Inclusive local calendar date. Clamp the 29th–31st to the last day of the target month.
export function bookingLimit(today: string, rule: LeadTime): string {
  const date = new Date(today + "T12:00:00");
  const { amount, unit } = rule;
  if (!Number.isSafeInteger(amount) || amount < 1) return "";
  if (unit === "months") {
    const day = date.getDate();
    date.setMonth(date.getMonth() + amount, 1);
    const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(day, last));
  } else if (unit === "days" || unit === "weeks") {
    date.setDate(date.getDate() + amount * (unit === "weeks" ? 7 : 1));
  } else return "";
  return Number.isFinite(date.getTime()) && date.getFullYear() <= 9999 ? dateKey(date) : "";
}
