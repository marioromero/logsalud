import { reactive } from "vue";
import type { AdapterResult, MockSession } from "../Shared/identity";
import type { AgendaEvent } from "../../Types";
import {
  APPOINTMENT_STATUSES,
  APPOINTMENT_STATUS_LABELS,
  APPOINTMENT_STATUS_TONES,
  isValidDateKey,
  isValidEmail,
  isValidPhone,
  isValidTime,
  normalizeRut,
  type AgendaAdapter,
  type AgendaSettings,
  type Appointment,
  type AppointmentHistoryEntry,
  type AppointmentPriceSnapshot,
  type AppointmentStatus,
  type BookingInput,
  type BookingPatientInput,
  type BookingPatientOption,
  type BookingProgramOption,
  type BookingQuote,
  type PatientAppointmentView,
  type RescheduleInput,
  type StatusChangeInput,
} from "../Shared/agenda";
import { resolveAccess } from "../Identity/adapters";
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
  eligibleSelection,
  minuteSlotIsAvailable,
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

function snapshotFromQuote(quote: BookingQuote, now: Date): AppointmentPriceSnapshot {
  return {
    treatmentId: quote.treatmentId,
    treatmentName: quote.treatmentName,
    variant: quote.variant,
    professionalId: quote.professionalId,
    professionalName: quote.professionalName,
    sectorId: quote.sectorId,
    sectorDescription: quote.sectorDescription,
    address: quote.address,
    baseClp: quote.baseClp,
    surchargeClp: quote.surchargeClp,
    totalClp: quote.totalClp,
    durationMinutes: quote.durationMinutes,
    quotedAt: now.toISOString(),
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

function patientView(appointment: Appointment, now: Date): PatientAppointmentView {
  const state = cutoffState(appointment, now);
  return {
    ...clone(appointment),
    cutoffHours: agendaSettingsFor(appointment.practiceId).cutoffHours,
    canModify: state.canModify,
    cutoffMessage: state.message,
  };
}

function findByToken(token: string): Appointment | undefined {
  const clean = token.trim();
  if (!clean) {
    return undefined;
  }
  return records.find((record) => record.privateToken === clean);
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
  records.push({
    id,
    practiceId,
    professionalId: price.professionalId,
    professionalName: price.professionalName,
    treatmentId: price.treatmentId,
    treatmentName: price.treatmentName,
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

function slotRequestFor(appointment: Appointment, date: string) {
  return {
    date,
    treatmentId: appointment.treatmentId,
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
  const selection = eligibleSelection(
    appointment.practiceId,
    appointment.treatmentId,
    appointment.variant,
    appointment.professionalId,
    appointment.price.durationMinutes,
  );
  if (selection.status !== "valid") {
    return selection;
  }
  const slots = computeSlots(
    appointment.practiceId,
    {
      date: next.date,
      treatmentId: appointment.treatmentId,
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
    if (nextStatus === "COMPLETED" && agendaSettingsFor(record.practiceId).requireInProgress) {
      return invalid("Esta consulta exige marcar la cita como En curso antes de completarla.");
    }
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
  const record: Appointment = {
    id,
    practiceId,
    professionalId: quote.professionalId,
    professionalName: quote.professionalName,
    treatmentId: quote.treatmentId,
    treatmentName: quote.treatmentName,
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
  const quote = computeBookingQuote(practiceId, input);
  if (quote.status !== "valid") {
    return quote;
  }
  const slotRequest = {
    date: input.date,
    treatmentId: input.treatmentId,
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
      snapshotFromQuote(quote.data, now),
      input.date,
      input.start,
      now,
      "Simulación de reserva simultánea sobre el mismo cupo.",
    );
    return invalid(conflictMessage("book"), "slot");
  }
  if (actor === "patient") {
    const consent = input.consent;
    if (!consent || !consent.care || !consent.data) {
      return invalid(
        "Debes aceptar de forma separada los consentimientos de atención y tratamiento de datos para confirmar la reserva. El marketing es opcional.",
        "consent",
      );
    }
    if (consent.declarant === "representative") {
      if (!consent.representativeName || consent.representativeName.trim().length < 2) {
        return invalid("Ingresa el nombre de la persona representante.", "consent");
      }
      if (
        !consent.representativeRelationship ||
        !consent.representativeRelationship.trim()
      ) {
        return invalid("Selecciona el vínculo o autoridad del representante.", "consent");
      }
    }
  }
  return {
    status: "valid",
    data: createRecord(
      practiceId,
      input,
      quote.data,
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

function findStaffRecord(
  practiceId: string,
  own: string,
  appointmentId: string,
): Appointment | undefined {
  return records.find(
    (record) =>
      record.practiceId === practiceId &&
      record.professionalId === own &&
      record.id === appointmentId,
  );
}

export function createMockAgendaAdapter(): AgendaAdapter {
  return {
    quote(practiceId, input) {
      return computeBookingQuote(practiceId, input);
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
      return computeSlots(practiceId, request, records, now);
    },

    book(practiceId, input, now = new Date()) {
      return bookInternal(practiceId, input, "patient", "public", now, {
        actorName: "Paciente público",
        actorRole: "patient",
      });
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

    changeStatus(session, practiceId, appointmentId, input, now = new Date()) {
      const auth = authorizeStaff(session, practiceId);
      if ("error" in auth) {
        return auth.error;
      }
      const record = findStaffRecord(practiceId, auth.own, appointmentId);
      if (!record) {
        return { status: "error", message: "La cita ya no está disponible en tu agenda." };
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
      const record = findStaffRecord(practiceId, auth.own, appointmentId);
      if (!record) {
        return { status: "error", message: "La cita ya no está disponible en tu agenda." };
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
      const record = findStaffRecord(practiceId, auth.own, appointmentId);
      if (!record) {
        return { status: "error", message: "La cita ya no está disponible en tu agenda." };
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
      service: redact ? "Atención" : record.treatmentName,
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
