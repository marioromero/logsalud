import type { AdapterResult, MockSession } from "./identity";
import type { TreatmentVariant } from "./catalog";

/**
 * Synthetic appointment booking and lifecycle contracts.
 *
 * These types are shared by the mock agenda adapter and its UI surfaces. They
 * mirror the information a future authenticated backend adapter will expose;
 * nothing here performs real scheduling, mail delivery or persistence.
 */

export const APPOINTMENT_STATUSES = [
  "CONFIRMED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
] as const;

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  CONFIRMED: "Confirmada",
  IN_PROGRESS: "En curso",
  COMPLETED: "Completada",
  CANCELLED: "Cancelada",
  NO_SHOW: "No asiste",
};

export const APPOINTMENT_STATUS_TONES: Record<
  AppointmentStatus,
  "confirmed" | "info" | "completed" | "danger" | "warning"
> = {
  CONFIRMED: "confirmed",
  IN_PROGRESS: "info",
  COMPLETED: "completed",
  CANCELLED: "danger",
  NO_SHOW: "warning",
};

export type AppointmentActor = "patient" | "staff" | "system";

export type AppointmentHistoryAction =
  | "created"
  | "cancelled"
  | "rescheduled"
  | "status_changed"
  | "corrected";

export interface AgendaSettings {
  /** Minimum notice for patient self-cancellation/rescheduling. */
  cutoffHours: number;
  /** Step between candidate start times, in minutes. */
  startIntervalMinutes: number;
  /** Whether CONFIRMED -> COMPLETED requires IN_PROGRESS first. */
  requireInProgress: boolean;
}

export interface BookingPatientInput {
  /** Given name only; public booking never requests surnames or clinical data. */
  givenName: string;
  rut: string;
  email: string;
  phone: string;
}

export interface BookingQuoteInput {
  treatmentId: string;
  variant: TreatmentVariant;
  professionalId: string;
  sectorId: string;
  address: string;
  coverageConfirmed: boolean;
}

export interface BookingQuote {
  treatmentId: string;
  treatmentName: string;
  variant: TreatmentVariant;
  professionalId: string;
  professionalName: string;
  sectorId: string | null;
  sectorDescription: string | null;
  address: string;
  coverageConfirmed: boolean;
  baseClp: number;
  surchargeClp: number;
  totalClp: number;
  durationMinutes: number;
}

/** Immutable reservation price/duration snapshot. */
export interface AppointmentPriceSnapshot {
  treatmentId: string;
  treatmentName: string;
  variant: TreatmentVariant;
  professionalId: string;
  professionalName: string;
  sectorId: string | null;
  sectorDescription: string | null;
  address: string;
  baseClp: number;
  surchargeClp: number;
  totalClp: number;
  durationMinutes: number;
  quotedAt: string;
}

export interface BookingConsentInput {
  care: boolean;
  data: boolean;
  marketing: boolean;
  declarant: "patient" | "representative";
  representativeName?: string;
  representativeRelationship?: string;
}

export interface BookingInput extends BookingQuoteInput {
  date: string;
  start: string;
  patient: BookingPatientInput;
  /** Internal booking only: linked existing patient/program references. */
  patientId?: string;
  programId?: string;
  /** Public booking only: separate care/data/marketing choices; marketing optional. */
  consent?: BookingConsentInput;
  /** QA-only stale slot simulation. Never creates two bookings for one slot. */
  simulateConflict?: boolean;
}

export interface BookingPatientOption {
  id: string;
  fullName: string;
  rut: string;
  email: string;
  phone: string;
}

export interface BookingProgramOption {
  id: string;
  name: string;
}

export interface AppointmentHistoryEntry {
  id: string;
  at: string;
  actor: AppointmentActor;
  actorId: string;
  actorName?: string;
  actorRole?: string;
  action: AppointmentHistoryAction;
  fromStatus?: AppointmentStatus;
  toStatus?: AppointmentStatus;
  fromDate?: string;
  fromStart?: string;
  toDate?: string;
  toStart?: string;
  note?: string;
}

export interface Appointment {
  id: string;
  practiceId: string;
  professionalId: string;
  professionalName: string;
  treatmentId: string;
  treatmentName: string;
  variant: TreatmentVariant;
  date: string;
  start: string;
  status: AppointmentStatus;
  patient: BookingPatientInput;
  /** Optional internal-booking references; old records remain compatible. */
  patientId?: string;
  programId?: string;
  programName?: string;
  price: AppointmentPriceSnapshot;
  /** Opaque appointment-specific token for the private management flow. */
  privateToken: string;
  history: AppointmentHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface AvailableSlot {
  date: string;
  start: string;
}

export interface AvailabilityRequest {
  date: string;
  treatmentId: string;
  variant: TreatmentVariant;
  professionalId: string;
  /** Optional duration override used when offering slots for a reschedule. */
  durationMinutes?: number;
  /** Appointment being rescheduled; its own slot is not treated as occupied. */
  excludeAppointmentId?: string;
}

export interface PatientAppointmentView extends Appointment {
  cutoffHours: number;
  canModify: boolean;
  cutoffMessage: string;
}

export interface RescheduleInput {
  date: string;
  start: string;
  /** QA-only stale slot simulation for failed reschedules. */
  simulateConflict?: boolean;
}

export interface StatusChangeInput {
  status: AppointmentStatus;
  /** Explicit correction of a mistaken or closed status; requires reason. */
  correction?: boolean;
  reason?: string;
  /** QA-only synthetic conflict simulation when reactivating to CONFIRMED. */
  simulateConflict?: boolean;
}

export interface AgendaAdapter {
  quote(practiceId: string, input: BookingQuoteInput): AdapterResult<BookingQuote>;
  lookupBookingPatients(
    session: MockSession,
    practiceId: string,
    query: string,
  ): Promise<AdapterResult<BookingPatientOption[]>>;
  lookupBookingPrograms(
    session: MockSession,
    practiceId: string,
    patientId: string,
  ): Promise<AdapterResult<BookingProgramOption[]>>;
  availableSlots(
    practiceId: string,
    request: AvailabilityRequest,
    now?: Date,
  ): AdapterResult<AvailableSlot[]>;
  book(practiceId: string, input: BookingInput, now?: Date): AdapterResult<Appointment>;
  bookAsStaff(
    session: MockSession,
    practiceId: string,
    input: BookingInput,
    now?: Date,
  ): AdapterResult<Appointment>;
  patientView(token: string, now?: Date): AdapterResult<PatientAppointmentView>;
  cancelAsPatient(token: string, now?: Date): AdapterResult<PatientAppointmentView>;
  rescheduleAsPatient(
    token: string,
    input: RescheduleInput,
    now?: Date,
  ): AdapterResult<PatientAppointmentView>;
  listForStaff(session: MockSession, practiceId: string): AdapterResult<Appointment[]>;
  changeStatus(
    session: MockSession,
    practiceId: string,
    appointmentId: string,
    input: StatusChangeInput,
    now?: Date,
  ): AdapterResult<Appointment>;
  cancelAsStaff(
    session: MockSession,
    practiceId: string,
    appointmentId: string,
    now?: Date,
  ): AdapterResult<Appointment>;
  rescheduleAsStaff(
    session: MockSession,
    practiceId: string,
    appointmentId: string,
    input: RescheduleInput,
    now?: Date,
  ): AdapterResult<Appointment>;
}

export const DEFAULT_AGENDA_SETTINGS: AgendaSettings = {
  cutoffHours: 3,
  startIntervalMinutes: 15,
  requireInProgress: false,
};

/**
 * Normalize a Chilean RUT (with or without dots/hyphen) and validate its
 * modulo-11 check digit. Returns canonical `12345678-5` form or null.
 */
export function normalizeRut(input: string): string | null {
  const compact = input.replace(/[.\s]/g, "").toUpperCase();
  const match = /^(\d{1,8})-?([0-9K])$/.exec(compact);
  if (!match) {
    return null;
  }
  const body = match[1].replace(/^0+/, "") || "0";
  const digit = match[2];
  let sum = 0;
  let multiplier = 2;
  for (let index = body.length - 1; index >= 0; index -= 1) {
    sum += Number(body[index]) * multiplier;
    multiplier = multiplier === 7 ? 2 : multiplier + 1;
  }
  const remainder = 11 - (sum % 11);
  const expected = remainder === 11 ? "0" : remainder === 10 ? "K" : String(remainder);
  return expected === digit ? `${body}-${digit}` : null;
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function isValidPhone(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return /^[+\d\s()-]+$/.test(value.trim()) && digits.length >= 8 && digits.length <= 15;
}

export function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T12:00:00`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}
