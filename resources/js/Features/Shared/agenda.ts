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
  | "edited"
  | "cancelled"
  | "rescheduled"
  | "status_changed"
  | "corrected";

export type BookingKind = "initial" | "catalog";
export type BookingMode = "initial" | "catalog";

export interface AgendaSettings {
  /** Minimum notice for patient self-cancellation/rescheduling. */
  cutoffHours: number;
  /** Step between candidate start times, in minutes. */
  startIntervalMinutes: number;
  /** Legacy stored flag; ignored: authorized staff may complete directly. */
  requireInProgress: boolean;
  /** Explicit per-practice public booking mode. */
  bookingMode: BookingMode;
  /** Whether configured public prices are included in public DTOs. */
  showPublicPrices: boolean;
  /** Initial-mode shared duration in whole minutes. */
  initialDurationMinutes: number;
  initialClinicEnabled: boolean;
  initialHomeEnabled: boolean;
  /** Flat home fee; null means not configured. Zero is a configured fee. */
  initialHomeSurchargeClp: number | null;
  /** Optional initial base amount; null means absent, zero is configured. */
  initialBasePriceClp: number | null;
}

export interface BookingPatientInput {
  /** Given name only; public booking never requests surnames or clinical data. */
  givenName: string;
  rut: string;
  email: string;
  phone: string;
}

export interface BookingItemInput {
  treatmentId: string;
  /** Administrator/dual only explicit agreed final price for this item. */
  agreedPriceClp?: number;
}

export interface BookingQuoteInput {
  /** Explicit booking kind; legacy missing value is catalog. */
  kind?: BookingKind;
  /** Legacy single-item identity; multi-item requests also pass `items`. */
  treatmentId?: string;
  items?: BookingItemInput[];
  variant: TreatmentVariant;
  /** Selected active specialty for multi-professional initial mode. */
  specialtyId?: string;
  professionalId: string;
  sectorId: string;
  address: string;
  coverageConfirmed: boolean;
}

export interface AppointmentPriceItem {
  treatmentId: string;
  treatmentName: string;
  variant: TreatmentVariant;
  durationMinutes: number;
  /** Original configured catalog price snapshot for this item. */
  catalogPriceClp: number;
  /** Final agreed price for this item (catalog price unless explicitly adjusted). */
  agreedPriceClp: number;
  adjustmentClp: number;
  adjustmentReason?: string;
  adjustedBy?: string;
  adjustedByName?: string;
  adjustedRole?: string;
  adjustedAt?: string;
}

export interface BookingQuote {
  kind: BookingKind;
  specialtyId?: string;
  specialtyName?: string;
  treatmentId?: string;
  treatmentName?: string;
  variant: TreatmentVariant;
  professionalId: string;
  professionalName: string;
  sectorId: string | null;
  sectorDescription: string | null;
  address: string;
  coverageConfirmed: boolean;
  /** Compatibility subtotal (agreed item prices before the single home surcharge). */
  baseClp?: number | null;
  subtotalClp?: number | null;
  catalogSubtotalClp?: number | null;
  adjustmentClp?: number;
  surchargeClp?: number;
  totalClp?: number | null;
  durationMinutes: number;
  items: AppointmentPriceItem[];
}

/** Immutable reservation price/duration snapshot. */
export interface AppointmentPriceSnapshot {
  kind?: BookingKind;
  specialtyId?: string;
  specialtyName?: string;
  treatmentId?: string;
  treatmentName?: string;
  variant: TreatmentVariant;
  professionalId: string;
  professionalName: string;
  sectorId: string | null;
  sectorDescription: string | null;
  address: string;
  baseClp: number | null;
  subtotalClp: number | null;
  catalogSubtotalClp: number | null;
  adjustmentClp: number;
  surchargeClp: number;
  totalClp: number | null;
  durationMinutes: number;
  quotedAt: string;
  version: number;
  items: AppointmentPriceItem[];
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
  /** Administrator-only reason when an agreed item price differs from catalog. */
  priceReason?: string;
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
  /** Prior immutable snapshot retained on an explicit authorized edit. */
  previousPrice?: AppointmentPriceSnapshot;
  note?: string;
}

export interface Appointment {
  id: string;
  practiceId: string;
  professionalId: string;
  professionalName: string;
  /** Explicit kind; legacy missing records are catalog bookings. */
  kind?: BookingKind;
  specialtyId?: string;
  specialtyName?: string;
  treatmentId?: string;
  treatmentName?: string;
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
  kind?: BookingKind;
  date: string;
  treatmentId?: string;
  items?: { treatmentId: string }[];
  variant: TreatmentVariant;
  specialtyId?: string;
  professionalId: string;
  /** Optional total-duration override used when preserving a reschedule snapshot. */
  durationMinutes?: number;
  /** Appointment being rescheduled/edited; its own slot is not treated as occupied. */
  excludeAppointmentId?: string;
}

/** Minimal public-safe projection of an item; no authorization metadata. */
export interface PublicAppointmentPriceItem {
  treatmentId: string;
  treatmentName: string;
  variant: TreatmentVariant;
  durationMinutes: number;
  catalogPriceClp?: number;
  agreedPriceClp?: number;
  adjustmentClp?: number;
}

/** Minimal public-safe price snapshot; monetary fields are omitted when hidden. */
export interface PublicAppointmentPriceSnapshot {
  treatmentId?: string;
  treatmentName?: string;
  variant: TreatmentVariant;
  sectorDescription?: string | null;
  address?: string;
  baseClp?: number;
  subtotalClp?: number;
  surchargeClp?: number;
  totalClp?: number;
  durationMinutes: number;
  items?: PublicAppointmentPriceItem[];
}

/** Public-safe history entry: safe action, time, status and schedule changes only. */
export interface PublicAppointmentHistoryEntry {
  id: string;
  at: string;
  actor: AppointmentActor;
  action: AppointmentHistoryAction;
  fromStatus?: AppointmentStatus;
  toStatus?: AppointmentStatus;
  fromDate?: string;
  fromStart?: string;
  toDate?: string;
  toStart?: string;
}

/** Allowlisted public appointment projection shared by booking and token flows. */
export interface PublicAppointment {
  id: string;
  practiceId: string;
  professionalId: string;
  professionalName: string;
  kind?: BookingKind;
  specialtyId?: string;
  specialtyName?: string;
  treatmentId?: string;
  treatmentName?: string;
  variant: TreatmentVariant;
  date: string;
  start: string;
  status: AppointmentStatus;
  patient: BookingPatientInput;
  programName?: string;
  price: PublicAppointmentPriceSnapshot;
  history: PublicAppointmentHistoryEntry[];
}

export interface PatientAppointmentView extends PublicAppointment {
  cutoffHours: number;
  canModify: boolean;
  cutoffMessage: string;
}

export interface PublicBookingView extends PublicAppointment {
  privateToken: string;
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
  quote(
    practiceId: string,
    input: BookingQuoteInput,
    audience?: "public" | "staff",
  ): AdapterResult<BookingQuote>;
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
  book(practiceId: string, input: BookingInput, now?: Date): AdapterResult<PublicBookingView>;
  rollbackBooking(
    practiceId: string,
    bookingId: string,
    privateToken: string,
  ): AdapterResult<true>;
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
  getForStaff(
    session: MockSession,
    practiceId: string,
    appointmentId: string,
  ): AdapterResult<Appointment>;
  updateAsStaff(
    session: MockSession,
    practiceId: string,
    appointmentId: string,
    input: BookingInput,
    now?: Date,
  ): AdapterResult<Appointment>;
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
  bookingMode: "catalog",
  showPublicPrices: false,
  initialDurationMinutes: 60,
  initialClinicEnabled: true,
  initialHomeEnabled: false,
  initialHomeSurchargeClp: null,
  initialBasePriceClp: null,
};

export function bookingKind(value: { kind?: BookingKind } | null | undefined): BookingKind {
  return value?.kind === "initial" ? "initial" : "catalog";
}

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
