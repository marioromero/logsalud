import { reactive } from "vue";
import type { AdapterResult, MockSession } from "../Shared/identity";
import type { AgendaEvent } from "../../Types";
import {
  APPOINTMENT_STATUSES,
  APPOINTMENT_STATUS_LABELS,
  APPOINTMENT_STATUS_TONES,
  bookingKind,
  isValidDateKey,
  isValidEmail,
  isValidPhone,
  isValidTime,
  normalizeRut,
  type AgendaAdapter,
  type AgendaSettings,
  type Appointment,
  type AppointmentHistoryEntry,
  type AppointmentPriceItem,
  type AppointmentPriceSnapshot,
  type AppointmentStatus,
  type BookingInput,
  type BookingItemInput,
  type BookingPatientInput,
  type BookingPatientOption,
  type BookingProgramOption,
  type BookingQuote,
  type PatientAppointmentView,
  type PublicAppointment,
  type PublicAppointmentHistoryEntry,
  type PublicAppointmentPriceItem,
  type PublicAppointmentPriceSnapshot,
  type PublicBookingView,
  type RescheduleInput,
  type StatusChangeInput,
} from "../Shared/agenda";
import { resolveAccess } from "../Identity/adapters";
import { formatClp } from "../../Composables/formatClp";
import { readPatientsState } from "../Patients/storage";
import { readProgramState } from "../Programs/storage";
import { readCatalogState } from "../Catalog/storage";
import {
  agendaSettingsFor,
  ownProfile,
} from "./blocks";
import {
  computeBookingQuote,
  computeSlots,
  dateWithinHorizon,
  eligibleSelections,
  minuteSlotIsAvailable,
  resolveHomeCharges,
  slotIsAvailable,
} from "./availability";

/**
 * Single synthetic in-memory agenda adapter.
 *
 * All records live only in memory for this browser session. Authorization,
 * validation, availability rechecks, immutable snapshots and status history
 * are centralized here; UI components only render and call these methods.
 */

const records = reactive<Appointment[]>([]);
let appointmentCounter = 0;
let historyCounter = 0;
let tokenCounter = 0;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function invalid<T = never>(message: string, field?: string): AdapterResult<T> {
  return field
    ? ({ status: "invalid", message, field } as AdapterResult<T>)
    : ({ status: "invalid", message } as AdapterResult<T>);
}

function forbidden<T = never>(message: string): AdapterResult<T> {
  return { status: "forbidden", message } as AdapterResult<T>;
}

function nextId(prefix: string): string {
  const id = `${prefix}-${appointmentCounter + 1}`;
  appointmentCounter += 1;
  return id;
}

function nextHistoryId(): string {
  historyCounter += 1;
  return `history-${historyCounter}`;
}

function nextToken(practiceId: string): string {
  tokenCounter += 1;
  const random = Math.random().toString(36).slice(2, 10);
  return `gestion-${practiceId}-${tokenCounter}-${random}`;
}

function startDate(date: string, start: string): Date {
  return new Date(`${date}T${start}:00`);
}

function appointmentStart(appointment: Appointment): Date {
  return startDate(appointment.date, appointment.start);
}

function authorizeStaff(
  session: MockSession,
  practiceId: string,
): { own: string; adminBooking: boolean } | { error: AdapterResult<never> } {
  const decision = resolveAccess(session, "agenda", practiceId);
  if (!decision.allowed) {
    return { error: forbidden(decision.message) };
  }
  if (session.practiceId !== practiceId) {
    return { error: forbidden("No tiene acceso a datos de otra consulta.") };
  }
  const own = ownProfile(session);
  if (!own) {
    return {
      error: forbidden("El perfil profesional no está vinculado a un profesional de la consulta."),
    };
  }
  return { own, adminBooking: session.role === "administrator" || session.role === "dual" };
}

function normalizeLookupText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

function normalizedRutKey(value: string): string {
  return value.replace(/[^0-9k]/gi, "").toLowerCase();
}

function mockLookupDelay<T>(value: T): Promise<T> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(value), 20);
  });
}

function linkedProgramFor(
  practiceId: string,
  patientId: string,
  programId: string,
): { id: string; name: string } | null {
  const program = readProgramState(practiceId).programs.find(
    (item) =>
      item.id === programId &&
      item.practiceId === practiceId &&
      item.patientId === patientId &&
      item.status === "active",
  );
  return program ? { id: program.id, name: program.name } : null;
}

function validatePatient(
  input: BookingPatientInput,
): { patient: BookingPatientInput } | { error: string; field: string } {
  const givenName = input.givenName.trim();
  if (givenName.length < 2) {
    return { error: "Ingrese el nombre o nombre de pila.", field: "givenName" };
  }
  const rut = normalizeRut(input.rut);
  if (!rut) {
    return { error: "Ingrese un RUT chileno válido (por ejemplo 12.345.678-5).", field: "rut" };
  }
  const email = input.email.trim().toLowerCase();
  if (!EMAIL.test(email) || !isValidEmail(email)) {
    return { error: "Ingrese un correo electrónico válido.", field: "email" };
  }
  const phone = input.phone.trim();
  if (!isValidPhone(phone)) {
    return { error: "Ingrese un teléfono de contacto válido.", field: "phone" };
  }
  return { patient: { givenName, rut, email, phone } };
}

function snapshotFromQuote(
  quote: BookingQuote,
  now: Date,
  version = 1,
): AppointmentPriceSnapshot {
  const kind = bookingKind(quote);
  const initialBase = quote.baseClp ?? quote.subtotalClp ?? null;
  return {
    kind,
    ...(kind === "initial" && quote.specialtyId
      ? {
          specialtyId: quote.specialtyId,
          specialtyName: quote.specialtyName,
        }
      : {}),
    ...(kind === "catalog"
      ? {
          treatmentId: quote.treatmentId ?? "",
          treatmentName: quote.treatmentName ?? "",
        }
      : {}),
    variant: quote.variant,
    professionalId: quote.professionalId,
    professionalName: quote.professionalName,
    sectorId: quote.sectorId,
    sectorDescription: quote.sectorDescription,
    address: quote.address,
    baseClp: kind === "initial" ? initialBase : (quote.subtotalClp ?? quote.baseClp ?? 0),
    subtotalClp: kind === "initial" ? initialBase : (quote.subtotalClp ?? quote.baseClp ?? 0),
    catalogSubtotalClp:
      kind === "initial" ? null : (quote.catalogSubtotalClp ?? quote.subtotalClp ?? 0),
    adjustmentClp: quote.adjustmentClp ?? 0,
    surchargeClp: quote.surchargeClp ?? 0,
    totalClp: kind === "initial" ? (quote.totalClp ?? null) : (quote.totalClp ?? 0),
    durationMinutes: quote.durationMinutes,
    quotedAt: now.toISOString(),
    version,
    items: kind === "initial" ? [] : clone(quote.items),
  };
}

function normalizedPriceItems(price: AppointmentPriceSnapshot): AppointmentPriceItem[] {
  if (price.kind === "initial") {
    return [];
  }
  if (Array.isArray(price.items) && price.items.length) {
    return clone(price.items);
  }
  const amount = Number.isInteger(price.baseClp) ? (price.baseClp as number) : 0;
  return [
    {
      treatmentId: price.treatmentId ?? "",
      treatmentName: price.treatmentName ?? "",
      variant: price.variant,
      durationMinutes: price.durationMinutes,
      catalogPriceClp: amount,
      agreedPriceClp: amount,
      adjustmentClp: 0,
    },
  ];
}

function requestedItems(input: BookingInput): BookingItemInput[] {
  if (bookingKind(input) === "initial") {
    return [];
  }
  return input.items?.length
    ? input.items
    : [{ treatmentId: input.treatmentId ?? "" }];
}

function hasPriceOverride(input: BookingInput): boolean {
  return (
    input.priceReason !== undefined ||
    requestedItems(input).some((item) => item.agreedPriceClp !== undefined)
  );
}

function publicModeMismatch(
  practiceId: string,
  input: { kind?: BookingInput["kind"] },
): string {
  const requested = bookingKind(input);
  const current = agendaSettingsFor(practiceId).bookingMode;
  return requested === current
    ? ""
    : "La forma de reserva seleccionada ya no está disponible.";
}

function publicQuoteProjection(practiceId: string, quote: BookingQuote): BookingQuote {
  const showPrices = agendaSettingsFor(practiceId).showPublicPrices;
  const kind = bookingKind(quote);
  if (kind === "initial") {
    const result: BookingQuote = {
      kind: "initial",
      ...(quote.specialtyId
        ? { specialtyId: quote.specialtyId, specialtyName: quote.specialtyName }
        : {}),
      variant: quote.variant,
      professionalId: quote.professionalId,
      professionalName: quote.professionalName,
      sectorId: quote.sectorId,
      sectorDescription: quote.sectorDescription,
      address: quote.address,
      coverageConfirmed: quote.coverageConfirmed,
      durationMinutes: quote.durationMinutes,
      items: [],
    };
    const includeBase =
      showPrices && quote.baseClp !== null && quote.baseClp !== undefined;
    if (includeBase) {
      result.baseClp = quote.baseClp;
      result.subtotalClp = quote.subtotalClp ?? quote.baseClp;
      if (quote.totalClp !== null && quote.totalClp !== undefined) {
        result.totalClp = quote.totalClp;
      }
    }
    if (quote.variant === "home") {
      result.surchargeClp = quote.surchargeClp ?? 0;
    }
    return result;
  }
  const items = showPrices
    ? quote.items
    : quote.items.map((item) => {
        const { catalogPriceClp, agreedPriceClp, adjustmentClp, ...rest } = item;
        void catalogPriceClp;
        void agreedPriceClp;
        void adjustmentClp;
        return rest as unknown as AppointmentPriceItem;
      });
  const result: BookingQuote = {
    kind: "catalog",
    treatmentId: quote.treatmentId,
    treatmentName: quote.treatmentName,
    variant: quote.variant,
    professionalId: quote.professionalId,
    professionalName: quote.professionalName,
    sectorId: quote.sectorId,
    sectorDescription: quote.sectorDescription,
    address: quote.address,
    coverageConfirmed: quote.coverageConfirmed,
    durationMinutes: quote.durationMinutes,
    items,
  };
  if (showPrices) {
    result.baseClp = quote.baseClp ?? 0;
    result.subtotalClp = quote.subtotalClp ?? quote.baseClp ?? 0;
    result.catalogSubtotalClp = quote.catalogSubtotalClp ?? 0;
    result.adjustmentClp = quote.adjustmentClp ?? 0;
    result.surchargeClp = quote.surchargeClp ?? 0;
    result.totalClp = quote.totalClp ?? 0;
  } else if (quote.variant === "home") {
    result.surchargeClp = quote.surchargeClp ?? 0;
  }
  return result;
}

function validAgreedPrice(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function recomputeQuoteTotals(
  quote: BookingQuote,
  items: AppointmentPriceItem[],
  charges: {
    surchargeClp: number;
    address: string;
    sectorId: string | null;
    sectorDescription: string | null;
    coverageConfirmed: boolean;
  },
): BookingQuote {
  const durationMinutes = items.reduce((total, item) => total + item.durationMinutes, 0);
  const subtotalClp = items.reduce((total, item) => total + item.agreedPriceClp, 0);
  const catalogSubtotalClp = items.reduce((total, item) => total + item.catalogPriceClp, 0);
  const totalClp = subtotalClp + charges.surchargeClp;
  return {
    ...quote,
    kind: "catalog",
    treatmentId: items[0]?.treatmentId,
    treatmentName: items[0]?.treatmentName,
    sectorId: charges.sectorId,
    sectorDescription: charges.sectorDescription,
    address: charges.address,
    coverageConfirmed: charges.coverageConfirmed,
    baseClp: subtotalClp,
    subtotalClp,
    catalogSubtotalClp,
    adjustmentClp: subtotalClp - catalogSubtotalClp,
    surchargeClp: charges.surchargeClp,
    totalClp,
    durationMinutes,
    items,
  };
}

function applyAgreedPricesOnCreate(
  quote: BookingQuote,
  input: BookingInput,
  session: MockSession,
  now: Date,
): AdapterResult<BookingQuote> {
  const requested = new Map(requestedItems(input).map((item) => [item.treatmentId, item]));
  const reason = (input.priceReason ?? "").trim();
  const items = quote.items.map((item) => ({ ...item }));
  const adjustedIds: string[] = [];
  for (const item of items) {
    const requestedItem = requested.get(item.treatmentId);
    if (!requestedItem || requestedItem.agreedPriceClp === undefined) {
      continue;
    }
    if (!validAgreedPrice(requestedItem.agreedPriceClp)) {
      return invalid(
        "Ingrese un monto acordado entero en CLP mayor o igual a 0.",
        `price:${item.treatmentId}`,
      );
    }
    if (requestedItem.agreedPriceClp !== item.catalogPriceClp) {
      item.agreedPriceClp = requestedItem.agreedPriceClp;
      item.adjustmentClp = item.agreedPriceClp - item.catalogPriceClp;
      adjustedIds.push(item.treatmentId);
    }
  }
  if (adjustedIds.length) {
    if (reason.length < 3) {
      return invalid("Indique el motivo del precio acordado (mínimo 3 caracteres).", "priceReason");
    }
    const at = now.toISOString();
    for (const item of items) {
      if (adjustedIds.includes(item.treatmentId)) {
        item.adjustmentReason = reason;
        item.adjustedBy = session.userId;
        item.adjustedByName = session.displayName;
        item.adjustedRole = session.role;
        item.adjustedAt = at;
      }
    }
  }
  return {
    status: "valid",
    data: recomputeQuoteTotals(quote, items, {
      surchargeClp: quote.surchargeClp ?? 0,
      address: quote.address,
      sectorId: quote.sectorId,
      sectorDescription: quote.sectorDescription,
      coverageConfirmed: quote.coverageConfirmed,
    }),
  };
}

function makeHistory(
  entry: Omit<AppointmentHistoryEntry, "id">,
): AppointmentHistoryEntry {
  return { id: nextHistoryId(), ...entry };
}

function conflictMessage(action: "book" | "reschedule"): string {
  return action === "book"
    ? "El horario seleccionado ya no está disponible. Elige otro horario."
    : "El nuevo horario ya no está disponible. La reserva original se mantiene.";
}

function cutoffState(
  appointment: Appointment,
  now: Date,
): { canModify: boolean; message: string } {
  const settings = agendaSettingsFor(appointment.practiceId);
  if (appointment.status !== "CONFIRMED") {
    return {
      canModify: false,
      message: "Solo las reservas confirmadas futuras se pueden cancelar o reprogramar.",
    };
  }
  const start = appointmentStart(appointment);
  if (start.getTime() <= now.getTime()) {
    return {
      canModify: false,
      message: "La cita ya comenzó o pasó. Contacta a la consulta para cambios.",
    };
  }
  const noticeMs = settings.cutoffHours * 60 * 60 * 1000;
  if (start.getTime() - now.getTime() < noticeMs) {
    return {
      canModify: false,
      message: `Faltan menos de ${settings.cutoffHours} ${
        settings.cutoffHours === 1 ? "hora" : "horas"
      } para la cita. Para cancelar o reprogramar, contacta a la consulta.`,
    };
  }
  return { canModify: true, message: "" };
}

function publicPriceItem(
  item: AppointmentPriceItem,
  showPrices: boolean,
): PublicAppointmentPriceItem {
  const base: PublicAppointmentPriceItem = {
    treatmentId: item.treatmentId,
    treatmentName: item.treatmentName,
    variant: item.variant,
    durationMinutes: item.durationMinutes,
  };
  if (!showPrices) {
    return base;
  }
  return {
    ...base,
    catalogPriceClp: item.catalogPriceClp,
    agreedPriceClp: item.agreedPriceClp,
    adjustmentClp: item.adjustmentClp,
  };
}

function publicPriceSnapshot(
  price: AppointmentPriceSnapshot,
  practiceId: string,
): PublicAppointmentPriceSnapshot {
  const showPrices = agendaSettingsFor(practiceId).showPublicPrices;
  const kind = price.kind === "initial" ? "initial" : "catalog";
  if (kind === "initial") {
    const snapshot: PublicAppointmentPriceSnapshot = {
      variant: price.variant,
      sectorDescription: price.sectorDescription ?? null,
      address: price.address ?? "",
      durationMinutes: price.durationMinutes,
    };
    const includeBase =
      showPrices && price.baseClp !== null && price.baseClp !== undefined;
    if (includeBase) {
      snapshot.baseClp = price.baseClp!;
      snapshot.subtotalClp = price.subtotalClp ?? price.baseClp!;
      if (price.totalClp !== null && price.totalClp !== undefined) {
        snapshot.totalClp = price.totalClp;
      }
    }
    if (price.variant === "home") {
      snapshot.surchargeClp = price.surchargeClp ?? 0;
    }
    return snapshot;
  }
  const snapshot: PublicAppointmentPriceSnapshot = {
    treatmentId: price.treatmentId,
    treatmentName: price.treatmentName,
    variant: price.variant,
    sectorDescription: price.sectorDescription ?? null,
    address: price.address ?? "",
    durationMinutes: price.durationMinutes,
    items: normalizedPriceItems(price).map((item) => publicPriceItem(item, showPrices)),
  };
  if (showPrices) {
    snapshot.baseClp = price.baseClp ?? 0;
    snapshot.subtotalClp = price.subtotalClp ?? price.baseClp ?? 0;
    snapshot.surchargeClp = price.surchargeClp ?? 0;
    snapshot.totalClp = price.totalClp ?? 0;
  } else if (price.variant === "home") {
    snapshot.surchargeClp = price.surchargeClp ?? 0;
  }
  return snapshot;
}

function publicHistoryEntry(entry: AppointmentHistoryEntry): PublicAppointmentHistoryEntry {
  return {
    id: entry.id,
    at: entry.at,
    actor: entry.actor,
    action: entry.action,
    ...(entry.fromStatus ? { fromStatus: entry.fromStatus } : {}),
    ...(entry.toStatus ? { toStatus: entry.toStatus } : {}),
    ...(entry.fromDate ? { fromDate: entry.fromDate } : {}),
    ...(entry.fromStart ? { fromStart: entry.fromStart } : {}),
    ...(entry.toDate ? { toDate: entry.toDate } : {}),
    ...(entry.toStart ? { toStart: entry.toStart } : {}),
  };
}

/** Explicit allowlist projection: never spread internal staff, price or note metadata. */
function publicAppointment(appointment: Appointment): PublicAppointment {
  const kind = bookingKind(appointment);
  return {
    id: appointment.id,
    practiceId: appointment.practiceId,
    professionalId: appointment.professionalId,
    professionalName: appointment.professionalName,
    kind,
    ...(kind === "initial" && appointment.specialtyId
      ? {
          specialtyId: appointment.specialtyId,
          specialtyName: appointment.specialtyName,
        }
      : {}),
    ...(kind === "catalog"
      ? {
          treatmentId: appointment.treatmentId ?? "",
          treatmentName: appointment.treatmentName ?? "",
        }
      : {}),
    variant: appointment.variant,
    date: appointment.date,
    start: appointment.start,
    status: appointment.status,
    patient: { ...appointment.patient },
    ...(appointment.programName ? { programName: appointment.programName } : {}),
    price: publicPriceSnapshot(appointment.price, appointment.practiceId),
    history: appointment.history.map(publicHistoryEntry),
  };
}

function patientView(appointment: Appointment, now: Date): PatientAppointmentView {
  const state = cutoffState(appointment, now);
  return {
    ...publicAppointment(appointment),
    cutoffHours: agendaSettingsFor(appointment.practiceId).cutoffHours,
    canModify: state.canModify,
    cutoffMessage: state.message,
  };
}

function publicBookingView(appointment: Appointment): PublicBookingView {
  return {
    ...publicAppointment(appointment),
    privateToken: appointment.privateToken,
  };
}

function findByToken(token: string): Appointment | undefined {
  const clean = token.trim();
  if (!clean) {
    return undefined;
  }
  return records.find((record) => record.privateToken === clean);
}

/**
 * Synthetic capability check for consent capture on an issued public
 * reservation. No record or patient details leave the agenda boundary.
 */
export function matchesPublicBookingConsentCapability(
  practiceId: string,
  bookingId: string,
  privateToken: string,
  professionalId: string,
  patient: BookingPatientInput,
): boolean {
  if (!practiceId || !bookingId || !privateToken) return false;
  const normalized = validatePatient(patient);
  if ("error" in normalized) return false;
  const record = records.find(
    (item) =>
      item.practiceId === practiceId &&
      item.id === bookingId &&
      item.privateToken === privateToken,
  );
  const created = record?.history[0];
  return Boolean(
    record &&
    record.status === "CONFIRMED" &&
    !record.patientId &&
    record.professionalId === professionalId &&
    created?.action === "created" &&
    created.actor === "patient" &&
    created.actorId === "public" &&
    record.patient.givenName === normalized.patient.givenName &&
    record.patient.rut === normalized.patient.rut &&
    record.patient.email === normalized.patient.email &&
    record.patient.phone === normalized.patient.phone,
  );
}

function insertCompetitor(
  practiceId: string,
  price: AppointmentPriceSnapshot,
  date: string,
  start: string,
  now: Date,
  note: string,
): void {
  const id = nextId("cita-conflicto");
  const at = now.toISOString();
  const history = makeHistory({
    at,
    actor: "system",
    actorId: "system",
    action: "created",
    toStatus: "CONFIRMED",
    note,
  });
  const kind = bookingKind(price);
  records.push({
    id,
    practiceId,
    professionalId: price.professionalId,
    professionalName: price.professionalName,
    kind,
    ...(kind === "initial" && price.specialtyId
      ? { specialtyId: price.specialtyId, specialtyName: price.specialtyName }
      : {}),
    ...(kind === "catalog"
      ? {
          treatmentId: price.treatmentId,
          treatmentName: price.treatmentName,
        }
      : {}),
    variant: price.variant,
    date,
    start,
    status: "CONFIRMED",
    patient: {
      givenName: "Reserva concurrente",
      rut: "11.111.111-1",
      email: "concurrente@demo.test",
      phone: "+56 9 0000 0000",
    },
    price: { ...price },
    privateToken: nextToken(practiceId),
    history: [history],
    createdAt: at,
    updatedAt: at,
  });
}

function appointmentItemsForAvailability(
  appointment: Appointment,
): { treatmentId: string }[] {
  if (bookingKind(appointment) === "initial") {
    return [];
  }
  return normalizedPriceItems(appointment.price).map((item) => ({
    treatmentId: item.treatmentId,
  }));
}

function slotRequestFor(appointment: Appointment, date: string) {
  if (bookingKind(appointment) === "initial") {
    return {
      kind: "initial" as const,
      date,
      variant: appointment.variant,
      professionalId: appointment.professionalId,
      durationMinutes: appointment.price.durationMinutes,
      excludeAppointmentId: appointment.id,
    };
  }
  const items = appointmentItemsForAvailability(appointment);
  return {
    date,
    treatmentId: items[0]?.treatmentId ?? appointment.treatmentId,
    items,
    variant: appointment.variant,
    professionalId: appointment.professionalId,
    durationMinutes: appointment.price.durationMinutes,
    excludeAppointmentId: appointment.id,
  };
}

function validateNewSlot(
  appointment: Appointment,
  next: { date: string; start: string },
  now: Date,
  excludeId: string,
): AdapterResult<true> {
  if (!isValidDateKey(next.date) || !isValidTime(next.start)) {
    return invalid("Seleccione una fecha y un horario válidos.");
  }
  const horizon = dateWithinHorizon(
    appointment.practiceId,
    appointment.professionalId,
    next.date,
    now,
  );
  if (!horizon.ok) {
    return invalid(horizon.message);
  }
  if (bookingKind(appointment) === "initial") {
    const slots = computeSlots(
      appointment.practiceId,
      {
        kind: "initial",
        date: next.date,
        variant: appointment.variant,
        professionalId: appointment.professionalId,
        durationMinutes: appointment.price.durationMinutes,
        excludeAppointmentId: excludeId,
      },
      records,
      now,
    );
    if (slots.status !== "valid") {
      return slots;
    }
    if (!slots.data.some((slot) => slot.date === next.date && slot.start === next.start)) {
      return invalid(conflictMessage("reschedule"), "slot");
    }
    return { status: "valid", data: true };
  }
  const items = appointmentItemsForAvailability(appointment);
  const selection = eligibleSelections(
    appointment.practiceId,
    items.map((item) => item.treatmentId),
    appointment.variant,
    appointment.professionalId,
  );
  if (selection.status !== "valid") {
    return selection;
  }
  const slots = computeSlots(
    appointment.practiceId,
    {
      date: next.date,
      treatmentId: items[0]?.treatmentId ?? appointment.treatmentId,
      items,
      variant: appointment.variant,
      professionalId: appointment.professionalId,
      durationMinutes: appointment.price.durationMinutes,
      excludeAppointmentId: excludeId,
    },
    records,
    now,
  );
  if (slots.status !== "valid") {
    return slots;
  }
  if (!slots.data.some((slot) => slot.date === next.date && slot.start === next.start)) {
    return invalid(conflictMessage("reschedule"), "slot");
  }
  return { status: "valid", data: true };
}

function changeStatusInternal(
  record: Appointment,
  input: StatusChangeInput,
  actor: "patient" | "staff",
  actorId: string,
  now: Date,
  actorInfo: { actorName?: string; actorRole?: string } = {},
): AdapterResult<Appointment> {
  if (!APPOINTMENT_STATUSES.includes(input.status)) {
    return invalid("Seleccione un estado válido.");
  }
  if (record.status === input.status) {
    return invalid("La cita ya está en ese estado.");
  }
  const oldStatus = record.status;
  const nextStatus = input.status;
  const at = now.toISOString();

  if (input.correction) {
    const reason = (input.reason ?? "").trim();
    if (reason.length < 3) {
      return invalid("Indica el motivo de la corrección (mínimo 3 caracteres).", "reason");
    }
    if (input.simulateConflict && nextStatus === "CONFIRMED") {
      insertCompetitor(
        record.practiceId,
        { ...record.price },
        record.date,
        record.start,
        now,
        "Simulación de conflicto al reactivar la cita en el mismo horario.",
      );
      return invalid(
        "No se puede reactivar la cita: el horario ya está ocupado por otra reserva. El estado y el historial se mantienen.",
      );
    }
    record.status = nextStatus;
    record.updatedAt = at;
    record.history.push(
      makeHistory({
        at,
        actor,
        actorId,
        actorName: actorInfo.actorName,
        actorRole: actorInfo.actorRole,
        action: "corrected",
        fromStatus: oldStatus,
        toStatus: nextStatus,
        note: reason,
      }),
    );
    return { status: "valid", data: clone(record) };
  }

  if (oldStatus === "CANCELLED") {
    return invalid("La cita está cancelada. Usa una corrección explícita con motivo para cambiarla.");
  }
  if (oldStatus === "COMPLETED" || oldStatus === "NO_SHOW") {
    return invalid("La cita está cerrada. Usa una corrección explícita con motivo para cambiarla.");
  }
  if (nextStatus === "CANCELLED") {
    return invalid("Usa la acción Cancelar cita para cancelar una reserva confirmada.");
  }
  if (oldStatus === "CONFIRMED") {
    if (nextStatus !== "IN_PROGRESS" && nextStatus !== "COMPLETED" && nextStatus !== "NO_SHOW") {
      return invalid("Ese cambio de estado no está permitido.");
    }
  } else if (oldStatus === "IN_PROGRESS") {
    if (nextStatus === "CONFIRMED") {
      return invalid("Usa una corrección explícita con motivo para volver a Confirmada.");
    }
    if (nextStatus !== "COMPLETED" && nextStatus !== "NO_SHOW") {
      return invalid("Ese cambio de estado no está permitido.");
    }
  } else {
    return invalid("Ese cambio de estado no está permitido.");
  }

  record.status = nextStatus;
  record.updatedAt = at;
  record.history.push(
    makeHistory({
      at,
      actor,
      actorId,
      actorName: actorInfo.actorName,
      actorRole: actorInfo.actorRole,
      action: "status_changed",
      fromStatus: oldStatus,
      toStatus: nextStatus,
    }),
  );
  return { status: "valid", data: clone(record) };
}

function createRecord(
  practiceId: string,
  input: BookingInput,
  quote: BookingQuote,
  patient: BookingPatientInput,
  actor: "patient" | "staff",
  actorId: string,
  now: Date,
  actorInfo: { actorName?: string; actorRole?: string } = {},
  linkedProgram: { id: string; name: string } | null = null,
): Appointment {
  const id = nextId("cita");
  const at = now.toISOString();
  const kind = bookingKind(quote);
  const record: Appointment = {
    id,
    practiceId,
    professionalId: quote.professionalId,
    professionalName: quote.professionalName,
    kind,
    ...(kind === "initial" && quote.specialtyId
      ? { specialtyId: quote.specialtyId, specialtyName: quote.specialtyName }
      : {}),
    ...(kind === "catalog"
      ? {
          treatmentId: quote.treatmentId ?? "",
          treatmentName: quote.treatmentName ?? "",
        }
      : {}),
    variant: quote.variant,
    date: input.date,
    start: input.start,
    status: "CONFIRMED",
    patient: { ...patient },
    ...(input.patientId ? { patientId: input.patientId } : {}),
    ...(linkedProgram ? { programId: linkedProgram.id, programName: linkedProgram.name } : {}),
    price: snapshotFromQuote(quote, now),
    privateToken: nextToken(practiceId),
    history: [
      makeHistory({
        at,
        actor,
        actorId,
        actorName: actorInfo.actorName,
        actorRole: actorInfo.actorRole,
        action: "created",
        toStatus: "CONFIRMED",
        note: actor === "staff" ? "Reserva creada por profesional." : "Reserva creada en línea.",
      }),
    ],
    createdAt: at,
    updatedAt: at,
  };
  records.push(record);
  return clone(record);
}

function bookInternal(
  practiceId: string,
  input: BookingInput,
  actor: "patient" | "staff",
  actorId: string,
  now: Date,
  actorInfo: { actorName?: string; actorRole?: string } = {},
  session?: MockSession,
): AdapterResult<Appointment> {
  if (actor === "patient") {
    const mismatch = publicModeMismatch(practiceId, input);
    if (mismatch) {
      return invalid(mismatch);
    }
  }
  const patientResult = validatePatient(input.patient);
  if ("error" in patientResult) {
    return invalid(patientResult.error, patientResult.field);
  }
  const horizon = dateWithinHorizon(practiceId, input.professionalId, input.date, now);
  if (!horizon.ok) {
    return invalid(horizon.message);
  }
  if (!isValidTime(input.start)) {
    return invalid("Selecciona un horario válido.", "slot");
  }
  let linkedProgram: { id: string; name: string } | null = null;
  if (actor === "staff") {
    const patientsState = readPatientsState(practiceId);
    if (input.patientId) {
      const existing = patientsState.patients.find(
        (item) => item.id === input.patientId && item.practiceId === practiceId,
      );
      if (!existing) {
        return invalid("El paciente seleccionado ya no está disponible.", "patientId");
      }
      const adminBooking = session?.role === "administrator" || session?.role === "dual";
      if (!adminBooking && session && !existing.authorizedProfessionalIds.includes(session.userId)) {
        return forbidden("No tiene acceso al paciente seleccionado.");
      }
    }
    if (input.programId) {
      if (!input.patientId) {
        return invalid("Seleccione un paciente para vincular el programa.", "programId");
      }
      linkedProgram = linkedProgramFor(practiceId, input.patientId, input.programId);
      if (!linkedProgram) {
        return invalid("El programa seleccionado ya no está disponible.", "programId");
      }
    }
  }
  const adminBooking = session?.role === "administrator" || session?.role === "dual";
  if (actor === "patient" && hasPriceOverride(input)) {
    return forbidden("La reserva pública no admite precios acordados.");
  }
  if (actor === "staff" && !adminBooking && hasPriceOverride(input)) {
    return forbidden("Solo administración puede fijar precios acordados.");
  }
  const quote = computeBookingQuote(practiceId, input);
  if (quote.status !== "valid") {
    return quote;
  }
  let finalQuote = quote.data;
  if (bookingKind(finalQuote) === "initial" && hasPriceOverride(input)) {
    return forbidden("La reserva inicial no admite precios acordados.");
  }
  if (
    actor === "staff" &&
    adminBooking &&
    session &&
    bookingKind(finalQuote) === "catalog"
  ) {
    const priced = applyAgreedPricesOnCreate(quote.data, input, session, now);
    if (priced.status !== "valid") {
      return priced;
    }
    finalQuote = priced.data;
  }
  const kind = bookingKind(input);
  const items = requestedItems(input).map((item) => ({ treatmentId: item.treatmentId }));
  const slotRequest =
    kind === "initial"
      ? {
          kind: "initial" as const,
          date: input.date,
          variant: input.variant,
          specialtyId: finalQuote.specialtyId,
          professionalId: input.professionalId,
          durationMinutes: finalQuote.durationMinutes,
        }
      : {
          date: input.date,
          treatmentId: items[0]?.treatmentId ?? input.treatmentId,
          items,
          variant: input.variant,
          professionalId: input.professionalId,
        };
  const available =
    actor === "staff"
      ? minuteSlotIsAvailable(practiceId, slotRequest, input.start, records, now)
      : slotIsAvailable(practiceId, slotRequest, input.start, records, now);
  if (!available) {
    return invalid(conflictMessage("book"), "slot");
  }
  if (input.simulateConflict) {
    insertCompetitor(
      practiceId,
      snapshotFromQuote(finalQuote, now),
      input.date,
      input.start,
      now,
      "Simulación de reserva simultánea sobre el mismo cupo.",
    );
    return invalid(conflictMessage("book"), "slot");
  }
  return {
    status: "valid",
    data: createRecord(
      practiceId,
      input,
      finalQuote,
      patientResult.patient,
      actor,
      actorId,
      now,
      actorInfo,
      linkedProgram,
    ),
  };
}

function rescheduleInternal(
  record: Appointment,
  input: RescheduleInput,
  actor: "patient" | "staff",
  actorId: string,
  now: Date,
  actorInfo: { actorName?: string; actorRole?: string } = {},
): AdapterResult<Appointment> {
  if (record.date === input.date && record.start === input.start) {
    return invalid("Elige un horario diferente al actual.", "slot");
  }
  const validation = validateNewSlot(record, input, now, record.id);
  if (validation.status !== "valid") {
    return validation;
  }
  if (input.simulateConflict) {
    insertCompetitor(
      record.practiceId,
      { ...record.price },
      input.date,
      input.start,
      now,
      "Simulación de reserva simultánea durante la reprogramación.",
    );
    return invalid(conflictMessage("reschedule"), "slot");
  }
  const fromDate = record.date;
  const fromStart = record.start;
  const at = now.toISOString();
  record.date = input.date;
  record.start = input.start;
  record.updatedAt = at;
  record.history.push(
    makeHistory({
      at,
      actor,
      actorId,
      actorName: actorInfo.actorName,
      actorRole: actorInfo.actorRole,
      action: "rescheduled",
      fromStatus: "CONFIRMED",
      toStatus: "CONFIRMED",
      fromDate,
      fromStart,
      toDate: input.date,
      toStart: input.start,
      note: actor === "staff" ? "Reprogramada por profesional." : "Reprogramada en línea.",
    }),
  );
  return { status: "valid", data: clone(record) };
}

/** Single representative scope rule for operational staff management. */
function canManageStaffRecord(
  auth: { own: string; adminBooking: boolean },
  record: Appointment,
): boolean {
  return auth.adminBooking || record.professionalId === auth.own;
}

function findPracticeRecord(practiceId: string, appointmentId: string): Appointment | undefined {
  return records.find(
    (record) => record.practiceId === practiceId && record.id === appointmentId,
  );
}

function buildEditedQuote(
  practiceId: string,
  record: Appointment,
  input: BookingInput,
  session: MockSession,
  adminBooking: boolean,
  now: Date,
): AdapterResult<{ quote: BookingQuote; linkedProgram: { id: string; name: string } | null }> {
  if (!adminBooking && hasPriceOverride(input)) {
    return forbidden("Solo administración puede fijar precios acordados.");
  }
  if (bookingKind(record) === "initial") {
    if (input.variant !== "clinic" && input.variant !== "home") {
      return invalid("Seleccione una modalidad válida.", "variant");
    }
    const catalog = readCatalogState(practiceId);
    const professional = catalog.professionals.find(
      (item) => item.id === input.professionalId && item.active && !item.deleted,
    );
    if (!professional) {
      return invalid("Seleccione un profesional activo de la consulta.", "professionalId");
    }
    const previous = record.price;
    const modalityChanged = input.variant !== record.variant;
    let fee = 0;
    let address = "";
    let sectorId: string | null = null;
    let sectorDescription: string | null = null;
    let coverageConfirmed = true;
    if (input.variant === "home") {
      const resolved = resolveHomeCharges(
        practiceId,
        "home",
        input.sectorId,
        input.address,
        input.coverageConfirmed,
      );
      if (resolved.status !== "valid") {
        return resolved;
      }
      address = resolved.data.address;
      sectorId = resolved.data.sectorId;
      sectorDescription = resolved.data.sectorDescription;
      coverageConfirmed = resolved.data.coverageConfirmed;
      if (modalityChanged) {
        const settings = agendaSettingsFor(practiceId);
        if (
          !settings.initialHomeEnabled ||
          settings.initialHomeSurchargeClp === null ||
          !Number.isSafeInteger(settings.initialHomeSurchargeClp) ||
          settings.initialHomeSurchargeClp < 0
        ) {
          return invalid(
            "Configure el recargo a domicilio antes de cambiar la modalidad.",
            "initialHomeSurchargeClp",
          );
        }
        fee = settings.initialHomeSurchargeClp;
      } else {
        fee = previous.surchargeClp ?? 0;
      }
    } else if (modalityChanged) {
      const settings = agendaSettingsFor(practiceId);
      if (!settings.initialClinicEnabled) {
        return invalid("La modalidad Consulta no está disponible.", "variant");
      }
    }
    const baseClp = previous.baseClp ?? null;
    const subtotalClp = baseClp;
    const totalClp = baseClp === null ? null : baseClp + fee;
    const quote: BookingQuote = {
      kind: "initial",
      ...(record.specialtyId
        ? { specialtyId: record.specialtyId, specialtyName: record.specialtyName }
        : {}),
      variant: input.variant,
      professionalId: professional.id,
      professionalName: professional.name,
      sectorId,
      sectorDescription,
      address,
      coverageConfirmed,
      baseClp,
      subtotalClp,
      catalogSubtotalClp: null,
      adjustmentClp: 0,
      surchargeClp: fee,
      totalClp,
      durationMinutes: previous.durationMinutes,
      items: [],
    };
    let linkedProgram: { id: string; name: string } | null = null;
    if (input.programId) {
      if (!input.patientId) {
        return invalid("Seleccione un paciente para vincular el programa.", "programId");
      }
      linkedProgram = linkedProgramFor(practiceId, input.patientId, input.programId);
      if (!linkedProgram) {
        return invalid("El programa seleccionado ya no está disponible.", "programId");
      }
    }
    return { status: "valid", data: { quote, linkedProgram } };
  }
  const requested = requestedItems(input);
  const ids = requested.map((item) => item.treatmentId);
  const existing = normalizedPriceItems(record.price);
  const oldByTreatment = new Map(existing.map((item) => [item.treatmentId, item]));
  const requestedByTreatment = new Map(requested.map((item) => [item.treatmentId, item]));
  const selection = eligibleSelections(practiceId, ids, input.variant, input.professionalId);
  if (selection.status !== "valid") {
    return selection;
  }
  const selectionById = new Map(
    selection.data.items.map((item) => [item.treatment.id, item]),
  );
  if (!adminBooking) {
    for (const old of existing) {
      if (old.adjustmentClp !== 0 && !requestedByTreatment.has(old.treatmentId)) {
        return invalid(
          "No se puede quitar un tratamiento con precio acordado.",
          `price:${old.treatmentId}`,
        );
      }
    }
  }
  const reason = (input.priceReason ?? "").trim();
  const reasonRequiredIds: string[] = [];
  const nextItems: AppointmentPriceItem[] = [];
  for (const item of requested) {
    const current = selectionById.get(item.treatmentId)!;
    const old = oldByTreatment.get(item.treatmentId);
    const sameVariant = !!old && old.variant === input.variant;
    if (!adminBooking && old && old.adjustmentClp !== 0 && !sameVariant) {
      return invalid(
        "Un tratamiento con precio acordado requiere revisión administrativa.",
        `price:${item.treatmentId}`,
      );
    }
    if (old && sameVariant) {
      let agreed = old.agreedPriceClp;
      let explicitChange = false;
      if (adminBooking && item.agreedPriceClp !== undefined) {
        if (!validAgreedPrice(item.agreedPriceClp)) {
          return invalid(
            "Ingrese un monto acordado entero en CLP mayor o igual a 0.",
            `price:${item.treatmentId}`,
          );
        }
        if (item.agreedPriceClp !== old.agreedPriceClp) {
          agreed = item.agreedPriceClp;
          explicitChange = true;
        }
      }
      if (!explicitChange) {
        nextItems.push(clone(old));
      } else {
        const catalog = old.catalogPriceClp;
        const next: AppointmentPriceItem = {
          treatmentId: old.treatmentId,
          treatmentName: current.treatment.name,
          variant: input.variant,
          durationMinutes: old.durationMinutes,
          catalogPriceClp: catalog,
          agreedPriceClp: agreed,
          adjustmentClp: agreed - catalog,
        };
        // Any explicit agreed-price edit requires a reason, even restoring catalog price.
        reasonRequiredIds.push(next.treatmentId);
        nextItems.push(next);
      }
    } else {
      const catalog = current.catalogPriceClp;
      let agreed = catalog;
      if (adminBooking && item.agreedPriceClp !== undefined) {
        if (!validAgreedPrice(item.agreedPriceClp)) {
          return invalid(
            "Ingrese un monto acordado entero en CLP mayor o igual a 0.",
            `price:${item.treatmentId}`,
          );
        }
        agreed = item.agreedPriceClp;
      }
      const next: AppointmentPriceItem = {
        treatmentId: item.treatmentId,
        treatmentName: current.treatment.name,
        variant: input.variant,
        durationMinutes: current.durationMinutes,
        catalogPriceClp: catalog,
        agreedPriceClp: agreed,
        adjustmentClp: agreed - catalog,
      };
      if (adminBooking && agreed !== catalog) {
        reasonRequiredIds.push(next.treatmentId);
      }
      nextItems.push(next);
    }
  }
  if (reasonRequiredIds.length) {
    if (reason.length < 3) {
      return invalid(
        "Indique el motivo del precio acordado (mínimo 3 caracteres).",
        "priceReason",
      );
    }
    const at = now.toISOString();
    for (const item of nextItems) {
      if (reasonRequiredIds.includes(item.treatmentId)) {
        item.adjustmentReason = reason;
        item.adjustedBy = session.userId;
        item.adjustedByName = session.displayName;
        item.adjustedRole = session.role;
        item.adjustedAt = at;
      }
    }
  }
  // Preserve the recorded home surcharge snapshot unless destination/modality changes.
  const sameHomeAddress = (input.address ?? "").trim() === (record.price.address ?? "").trim();
  const sameSector = (input.sectorId ?? "") === (record.price.sectorId ?? "");
  const preserveRecordedCharges =
    input.variant === record.variant &&
    (input.variant !== "home" || (sameHomeAddress && sameSector));
  const charges = preserveRecordedCharges
    ? input.variant === "home" && !input.coverageConfirmed
      ? resolveHomeCharges(
          practiceId,
          input.variant,
          input.sectorId,
          input.address,
          input.coverageConfirmed,
        )
      : {
          status: "valid" as const,
          data: {
            address: record.price.address ?? "",
            sectorId: record.price.sectorId ?? null,
            sectorDescription: record.price.sectorDescription ?? null,
            surchargeClp: record.price.surchargeClp ?? 0,
            coverageConfirmed: input.variant === "home",
          },
        }
    : resolveHomeCharges(
        practiceId,
        input.variant,
        input.sectorId,
        input.address,
        input.coverageConfirmed,
      );
  if (charges.status !== "valid") {
    return charges;
  }
  let linkedProgram: { id: string; name: string } | null = null;
  if (input.programId) {
    if (!input.patientId) {
      return invalid("Seleccione un paciente para vincular el programa.", "programId");
    }
    linkedProgram = linkedProgramFor(practiceId, input.patientId, input.programId);
    if (!linkedProgram) {
      return invalid("El programa seleccionado ya no está disponible.", "programId");
    }
  }
  const first = nextItems[0]!;
  const baseQuote: BookingQuote = {
    kind: "catalog",
    treatmentId: first.treatmentId,
    treatmentName: first.treatmentName,
    variant: input.variant,
    professionalId: selection.data.professional.id,
    professionalName: selection.data.professional.name,
    sectorId: charges.data.sectorId,
    sectorDescription: charges.data.sectorDescription,
    address: charges.data.address,
    coverageConfirmed: charges.data.coverageConfirmed,
    baseClp: 0,
    subtotalClp: 0,
    catalogSubtotalClp: 0,
    adjustmentClp: 0,
    surchargeClp: charges.data.surchargeClp,
    totalClp: 0,
    durationMinutes: 0,
    items: nextItems,
  };
  const quote = recomputeQuoteTotals(baseQuote, nextItems, charges.data);
  return { status: "valid", data: { quote, linkedProgram } };
}

export function createMockAgendaAdapter(): AgendaAdapter {
  return {
    quote(practiceId, input, audience = "public") {
      if (audience !== "staff") {
        const mismatch = publicModeMismatch(practiceId, input);
        if (mismatch) {
          return invalid(mismatch);
        }
      }
      const result = computeBookingQuote(practiceId, input);
      if (result.status !== "valid" || audience === "staff") {
        return result;
      }
      return { status: "valid", data: publicQuoteProjection(practiceId, result.data) };
    },

    async lookupBookingPatients(session, practiceId, query) {
      const access = resolveAccess(session, "agenda", practiceId);
      if (!access.allowed) {
        return mockLookupDelay(forbidden(access.message) as AdapterResult<BookingPatientOption[]>);
      }
      const term = query.trim();
      if (!term) {
        return mockLookupDelay({ status: "valid", data: [] } as AdapterResult<BookingPatientOption[]>);
      }
      const adminBooking = session.role === "administrator" || session.role === "dual";
      const state = readPatientsState(practiceId);
      const nameTerm = normalizeLookupText(term);
      const rutTerm = normalizedRutKey(term);
      const matches = state.patients
        .filter((patient) => adminBooking || patient.authorizedProfessionalIds.includes(session.userId))
        .filter((patient) => {
          const nameMatch = normalizeLookupText(patient.fullName).includes(nameTerm);
          const rutMatch = rutTerm.length > 0 && normalizedRutKey(patient.rut).includes(rutTerm);
          return nameMatch || rutMatch;
        })
        .slice(0, 8)
        .map((patient) => ({
          id: patient.id,
          fullName: patient.fullName,
          rut: patient.rut,
          email: patient.email,
          phone: patient.phone,
        }));
      return mockLookupDelay({ status: "valid", data: matches } as AdapterResult<BookingPatientOption[]>);
    },

    async lookupBookingPrograms(session, practiceId, patientId) {
      const access = resolveAccess(session, "agenda", practiceId);
      if (!access.allowed) {
        return mockLookupDelay(forbidden(access.message) as AdapterResult<BookingProgramOption[]>);
      }
      const adminBooking = session.role === "administrator" || session.role === "dual";
      const patient = readPatientsState(practiceId).patients.find(
        (item) => item.id === patientId && item.practiceId === practiceId,
      );
      if (!patient) {
        return mockLookupDelay({ status: "valid", data: [] } as AdapterResult<BookingProgramOption[]>);
      }
      if (!adminBooking && !patient.authorizedProfessionalIds.includes(session.userId)) {
        return mockLookupDelay(forbidden("No tiene acceso al paciente seleccionado.") as AdapterResult<BookingProgramOption[]>);
      }
      const programs = readProgramState(practiceId).programs
        .filter(
          (program) =>
            program.practiceId === practiceId &&
            program.patientId === patientId &&
            program.status === "active",
        )
        .map((program) => ({ id: program.id, name: program.name }));
      return mockLookupDelay({ status: "valid", data: programs } as AdapterResult<BookingProgramOption[]>);
    },

    availableSlots(practiceId, request, now = new Date()) {
      if (!request.excludeAppointmentId) {
        const mismatch = publicModeMismatch(practiceId, request);
        if (mismatch) {
          return invalid(mismatch);
        }
      }
      return computeSlots(practiceId, request, records, now);
    },

    book(practiceId, input, now = new Date()) {
      const result = bookInternal(practiceId, input, "patient", "public", now, {
        actorName: "Paciente público",
        actorRole: "patient",
      });
      if (result.status !== "valid") {
        return result;
      }
      return { status: "valid", data: publicBookingView(result.data) };
    },

    rollbackBooking(practiceId, bookingId, privateToken) {
      const index = records.findIndex(
        (record) => record.practiceId === practiceId && record.id === bookingId,
      );
      if (index < 0) {
        return { status: "valid", data: true };
      }
      const record = records[index]!;
      if (record.privateToken !== privateToken) {
        return invalid("No se puede revertir esta reserva.");
      }
      const created = record.history.length === 1 ? record.history[0] : undefined;
      if (
        record.status !== "CONFIRMED" ||
        !created ||
        created.action !== "created" ||
        created.actor !== "patient"
      ) {
        return invalid("La reserva ya fue modificada; no se puede revertir.");
      }
      records.splice(index, 1);
      return { status: "valid", data: true };
    },

    bookAsStaff(session, practiceId, input, now = new Date()) {
      const auth = authorizeStaff(session, practiceId);
      if ("error" in auth) {
        return auth.error;
      }
      if (!auth.adminBooking && input.professionalId !== auth.own) {
        return forbidden("Solo puede reservar en su propia agenda.");
      }
      if (auth.adminBooking) {
        const catalog = readCatalogState(practiceId);
        const professional = catalog.professionals.find(
          (item) => item.id === input.professionalId && item.active && !item.deleted,
        );
        if (!professional) {
          return forbidden("Seleccione un profesional activo de la consulta.");
        }
      }
      return bookInternal(
        practiceId,
        input,
        "staff",
        session.userId,
        now,
        { actorName: session.displayName, actorRole: session.role },
        session,
      );
    },

    patientView(token, now = new Date()) {
      const record = findByToken(token);
      if (!record) {
        return invalid("No encontramos una reserva para este enlace.");
      }
      return { status: "valid", data: patientView(record, now) };
    },

    cancelAsPatient(token, now = new Date()) {
      const record = findByToken(token);
      if (!record) {
        return invalid("No encontramos una reserva para este enlace.");
      }
      const cutoff = cutoffState(record, now);
      if (!cutoff.canModify) {
        return invalid(cutoff.message);
      }
      const at = now.toISOString();
      record.status = "CANCELLED";
      record.updatedAt = at;
      record.history.push(
        makeHistory({
          at,
          actor: "patient",
          actorId: "patient",
          actorName: "Paciente público",
          actorRole: "patient",
          action: "cancelled",
          fromStatus: "CONFIRMED",
          toStatus: "CANCELLED",
          note: "Cancelada en línea.",
        }),
      );
      return { status: "valid", data: patientView(record, now) };
    },

    rescheduleAsPatient(token, input, now = new Date()) {
      const record = findByToken(token);
      if (!record) {
        return invalid("No encontramos una reserva para este enlace.");
      }
      const cutoff = cutoffState(record, now);
      if (!cutoff.canModify) {
        return invalid(cutoff.message);
      }
      const result = rescheduleInternal(record, input, "patient", "patient", now, {
        actorName: "Paciente público",
        actorRole: "patient",
      });
      if (result.status !== "valid") {
        return result;
      }
      return { status: "valid", data: patientView(record, now) };
    },

    listForStaff(session, practiceId) {
      const auth = authorizeStaff(session, practiceId);
      if ("error" in auth) {
        return auth.error;
      }
      const own = auth.own;
      const list = records
        .filter(
          (record) => record.practiceId === practiceId && record.professionalId === own,
        )
        .slice()
        .sort(
          (a, b) =>
            `${a.date}T${a.start}`.localeCompare(`${b.date}T${b.start}`) ||
            a.id.localeCompare(b.id),
        )
        .map((record) => clone(record));
      return { status: "valid", data: list };
    },

    getForStaff(session, practiceId, appointmentId) {
      const auth = authorizeStaff(session, practiceId);
      if ("error" in auth) {
        return auth.error;
      }
      const record = findPracticeRecord(practiceId, appointmentId);
      if (!record) {
        return { status: "error", message: "La cita ya no está disponible." };
      }
      if (!canManageStaffRecord(auth, record)) {
        return forbidden("No tiene acceso a esta reserva.");
      }
      return { status: "valid", data: clone(record) };
    },

    updateAsStaff(session, practiceId, appointmentId, input, now = new Date()) {
      const auth = authorizeStaff(session, practiceId);
      if ("error" in auth) {
        return auth.error;
      }
      if (!auth.adminBooking && input.professionalId !== auth.own) {
        return forbidden("Solo puede reservar en su propia agenda.");
      }
      const record = findPracticeRecord(practiceId, appointmentId);
      if (!record) {
        return { status: "error", message: "La cita ya no está disponible." };
      }
      if (!canManageStaffRecord(auth, record)) {
        return forbidden("No tiene acceso a esta reserva.");
      }
      if (record.status !== "CONFIRMED") {
        return invalid("Solo se pueden editar reservas confirmadas.");
      }
      if (appointmentStart(record).getTime() <= now.getTime()) {
        return invalid("Solo se pueden editar reservas futuras.");
      }
      if (auth.adminBooking) {
        const catalog = readCatalogState(practiceId);
        const professional = catalog.professionals.find(
          (item) => item.id === input.professionalId && item.active && !item.deleted,
        );
        if (!professional) {
          return forbidden("Seleccione un profesional activo de la consulta.");
        }
      }
      const patientResult = validatePatient(input.patient);
      if ("error" in patientResult) {
        return invalid(patientResult.error, patientResult.field);
      }
      if ((record.patientId ?? "") !== (input.patientId ?? "")) {
        return invalid("No se puede cambiar el paciente de una reserva existente.", "patient");
      }
      if (
        record.patient.givenName !== patientResult.patient.givenName ||
        record.patient.rut !== patientResult.patient.rut ||
        record.patient.email !== patientResult.patient.email ||
        record.patient.phone !== patientResult.patient.phone
      ) {
        return invalid("No se puede cambiar el paciente de una reserva existente.", "patient");
      }
      if (!isValidDateKey(input.date) || !isValidTime(input.start)) {
        return invalid("Seleccione una fecha y un horario válidos.");
      }
      const horizon = dateWithinHorizon(practiceId, input.professionalId, input.date, now);
      if (!horizon.ok) {
        return invalid(horizon.message);
      }
      const built = buildEditedQuote(
        practiceId,
        record,
        input,
        session,
        auth.adminBooking,
        now,
      );
      if (built.status !== "valid") {
        return built;
      }
      const kind = bookingKind(built.data.quote);
      const items = built.data.quote.items.map((item) => ({
        treatmentId: item.treatmentId,
      }));
      const slotRequest: Parameters<typeof minuteSlotIsAvailable>[1] =
        kind === "initial"
          ? {
              kind: "initial",
              date: input.date,
              variant: input.variant,
              specialtyId: built.data.quote.specialtyId,
              professionalId: input.professionalId,
              durationMinutes: built.data.quote.durationMinutes,
              excludeAppointmentId: record.id,
            }
          : {
              date: input.date,
              treatmentId: items[0]?.treatmentId,
              items,
              variant: input.variant,
              professionalId: input.professionalId,
              durationMinutes: built.data.quote.durationMinutes,
              excludeAppointmentId: record.id,
            };
      if (!minuteSlotIsAvailable(practiceId, slotRequest, input.start, records, now)) {
        return invalid(
          "El horario seleccionado ya no está disponible. La reserva original se mantiene.",
          "slot",
        );
      }
      const at = now.toISOString();
      const previousPrice = clone(record.price);
      const fromDate = record.date;
      const fromStart = record.start;
      const newPrice = snapshotFromQuote(
        built.data.quote,
        now,
        (record.price.version ?? 1) + 1,
      );
      record.kind = kind;
      record.professionalId = built.data.quote.professionalId;
      record.professionalName = built.data.quote.professionalName;
      if (kind === "catalog") {
        record.treatmentId = built.data.quote.treatmentId ?? "";
        record.treatmentName = built.data.quote.treatmentName ?? "";
        delete record.specialtyId;
        delete record.specialtyName;
      } else {
        delete record.treatmentId;
        delete record.treatmentName;
        if (built.data.quote.specialtyId) {
          record.specialtyId = built.data.quote.specialtyId;
          record.specialtyName = built.data.quote.specialtyName;
        } else {
          delete record.specialtyId;
          delete record.specialtyName;
        }
      }
      record.variant = built.data.quote.variant;
      record.date = input.date;
      record.start = input.start;
      record.price = newPrice;
      if (built.data.linkedProgram) {
        record.programId = built.data.linkedProgram.id;
        record.programName = built.data.linkedProgram.name;
      } else {
        delete record.programId;
        delete record.programName;
      }
      record.updatedAt = at;
      const previousTotal = previousPrice.totalClp;
      const nextTotal = newPrice.totalClp;
      record.history.push(
        makeHistory({
          at,
          actor: "staff",
          actorId: session.userId,
          actorName: session.displayName,
          actorRole: session.role,
          action: "edited",
          fromDate,
          fromStart,
          toDate: input.date,
          toStart: input.start,
          previousPrice,
          note:
            previousTotal !== null &&
            previousTotal !== undefined &&
            nextTotal !== null &&
            nextTotal !== undefined
              ? `Reserva editada · Total ${formatClp(previousTotal)} → ${formatClp(nextTotal)}.`
              : "Reserva editada.",
        }),
      );
      return { status: "valid", data: clone(record) };
    },

    changeStatus(session, practiceId, appointmentId, input, now = new Date()) {
      const auth = authorizeStaff(session, practiceId);
      if ("error" in auth) {
        return auth.error;
      }
      const record = findPracticeRecord(practiceId, appointmentId);
      if (!record) {
        return { status: "error", message: "La cita ya no está disponible en tu agenda." };
      }
      if (record.professionalId !== auth.own) {
        return forbidden("Solo el profesional tratante puede gestionar el estado clínico de esta cita.");
      }
      return changeStatusInternal(record, input, "staff", session.userId, now, {
        actorName: session.displayName,
        actorRole: session.role,
      });
    },

    cancelAsStaff(session, practiceId, appointmentId, now = new Date()) {
      const auth = authorizeStaff(session, practiceId);
      if ("error" in auth) {
        return auth.error;
      }
      const record = findPracticeRecord(practiceId, appointmentId);
      if (!record) {
        return { status: "error", message: "La cita ya no está disponible en tu agenda." };
      }
      if (!canManageStaffRecord(auth, record)) {
        return forbidden("No tiene acceso a esta reserva.");
      }
      if (record.status !== "CONFIRMED") {
        return invalid("Solo se pueden cancelar citas confirmadas.");
      }
      if (appointmentStart(record).getTime() <= now.getTime()) {
        return invalid("Solo se pueden cancelar citas futuras.");
      }
      const at = now.toISOString();
      record.status = "CANCELLED";
      record.updatedAt = at;
      record.history.push(
        makeHistory({
          at,
          actor: "staff",
          actorId: session.userId,
          actorName: session.displayName,
          actorRole: session.role,
          action: "cancelled",
          fromStatus: "CONFIRMED",
          toStatus: "CANCELLED",
          note: "Cancelada por profesional.",
        }),
      );
      return { status: "valid", data: clone(record) };
    },

    rescheduleAsStaff(session, practiceId, appointmentId, input, now = new Date()) {
      const auth = authorizeStaff(session, practiceId);
      if ("error" in auth) {
        return auth.error;
      }
      const record = findPracticeRecord(practiceId, appointmentId);
      if (!record) {
        return { status: "error", message: "La cita ya no está disponible en tu agenda." };
      }
      if (!canManageStaffRecord(auth, record)) {
        return forbidden("No tiene acceso a esta reserva.");
      }
      if (record.status !== "CONFIRMED") {
        return invalid("Solo se pueden reprogramar citas confirmadas.");
      }
      if (appointmentStart(record).getTime() <= now.getTime()) {
        return invalid("Solo se pueden reprogramar citas futuras.");
      }
      return rescheduleInternal(record, input, "staff", session.userId, now, {
        actorName: session.displayName,
        actorRole: session.role,
      });
    },
  };
}

/**
 * Calendar events for booked appointments. Administrative viewers receive
 * redacted labels and never patient names.
 */
export function appointmentEventsFor(
  practiceId: string,
  professionalId: string,
  redact = false,
): AgendaEvent[] {
  return records
    .filter(
      (record) =>
        record.practiceId === practiceId &&
        record.professionalId === professionalId &&
        record.status !== "CANCELLED" &&
        record.status !== "NO_SHOW",
    )
    .map((record) => ({
      id: record.id,
      date: record.date,
      start: record.start,
      duration: record.price.durationMinutes,
      patient: redact ? "Cita" : record.patient.givenName,
      service: redact
        ? "Atención"
        : bookingKind(record) === "initial"
          ? "Reserva inicial"
          : (record.treatmentName ?? ""),
      status: APPOINTMENT_STATUS_LABELS[record.status],
      tone: APPOINTMENT_STATUS_TONES[record.status],
      state: "busy" as const,
    }));
}

/** Reactive read for tests/UI helpers that only need scoped clinic aggregates. */
export function appointmentCountFor(
  practiceId: string,
  professionalId: string,
): number {
  return records.filter(
    (record) =>
      record.practiceId === practiceId &&
      record.professionalId === professionalId &&
      record.status === "CONFIRMED",
  ).length;
}

export type { AgendaSettings, AppointmentStatus };
