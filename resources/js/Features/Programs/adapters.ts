import type { AdapterResult, MockSession, ModuleId } from "../Shared/identity";
import {
  CLINICAL_LOCATIONS,
  CLINICAL_LOCATION_LABELS,
  type AgreedAmountResult,
  type Attendance,
  type ClinicalLocation,
} from "../Shared/clinical";
import { isEligible, type CatalogState, type Treatment } from "../Shared/catalog";
import type { Patient } from "../Shared/patients";
import {
  PROGRAM_DETAILS_READONLY_MESSAGES,
  PROGRAM_STATUS_LABELS,
  type PlannedSession,
  type PlannedSessionItemInput,
  type Program,
  type ProgramCreateInput,
  type ProgramDetailsInput,
  type ProgramHistoryEvent,
  type ProgramMoveOptions,
  type ProgramMoveResult,
  type ProgramPlanItem,
  type ProgramStatus,
  type ProgramStatusAction,
  type ProgramsAdapter,
  type ProgramsPatientRecord,
} from "../Shared/programs";
import { resolveAccess } from "../Identity/adapters";
import { createMockPatientsAdapter } from "../Patients/adapters";
import { readCatalogState } from "../Catalog/storage";
import { ownProfile } from "../Agenda/blocks";
import { readClinicalState } from "../Clinical/storage";
import { formatClp } from "../../Composables/formatClp";
import { readProgramState, writeProgramState } from "./storage";

/**
 * Single synthetic programs adapter. Authorization reuses the shared
 * capability resolver and scoped patient adapter; program state and history
 * stay in memory only. Authoritative lifecycle, membership integrity and
 * transactional counts belong to B-006/I-006.
 */

const patients = createMockPatientsAdapter();
const PROGRAM_MODULE = "programs" as ModuleId;
let sequence = 0;

function nextId(prefix: string): string {
  sequence += 1;
  return `${prefix}-${sequence}`;
}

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

function authorizePrograms(session: MockSession, practiceId: string) {
  return resolveAccess(session, PROGRAM_MODULE, practiceId);
}

function authorizePatient(
  session: MockSession,
  practiceId: string,
  patientId: string,
): { patient: Patient } | { error: AdapterResult<never> } {
  const access = authorizePrograms(session, practiceId);
  if (!access.allowed) {
    return { error: forbidden(access.message) };
  }
  const loaded = patients.loadPatient(session, practiceId, patientId);
  if (loaded.status !== "valid") {
    return { error: loaded as AdapterResult<never> };
  }
  if (loaded.data.status !== "verified") {
    return {
      error: forbidden(
        "Programas permanece bloqueado hasta verificar la identidad y el contacto del paciente.",
      ),
    };
  }
  return { patient: loaded.data };
}

function authorizeProfessional(
  session: MockSession,
  practiceId: string,
  patientId: string,
):
  | { patient: Patient; catalog: CatalogState; professionalId: string; professionalName: string }
  | { error: AdapterResult<never> } {
  const scoped = authorizePatient(session, practiceId, patientId);
  if ("error" in scoped) {
    return scoped;
  }
  const professionalId = ownProfile(session);
  const catalog = readCatalogState(practiceId);
  const professional = catalog.professionals.find(
    (item) => item.id === professionalId && item.active && !item.deleted,
  );
  if (!professional) {
    return {
      error: forbidden(
        "El perfil profesional no está vinculado a un profesional activo de la consulta.",
      ),
    };
  }
  return {
    patient: scoped.patient,
    catalog,
    professionalId: professional.id,
    professionalName: professional.name,
  };
}

function validateAgreedAmount(value: number): string | null {
  if (!Number.isSafeInteger(value) || value < 0) {
    return "Ingrese un monto acordado entero en CLP mayor o igual a 0.";
  }
  return null;
}

function resolveTreatmentForPlan(
  catalog: CatalogState,
  treatmentId: string,
  professionalId: string,
  location: ClinicalLocation,
): { treatment: Treatment; catalogPriceClp: number } | { error: string } {
  const treatment = catalog.treatments.find((item) => item.id === treatmentId);
  if (!treatment) {
    return { error: "El Tratamiento seleccionado ya no está disponible en el catálogo." };
  }
  if (!isEligible(catalog, treatmentId, professionalId, location)) {
    return {
      error:
        "El Tratamiento no está habilitado para este profesional en la modalidad planificada.",
    };
  }
  return { treatment, catalogPriceClp: treatment[location].priceClp };
}

function editableStatusMessage(status: ProgramStatus): string | null {
  return PROGRAM_DETAILS_READONLY_MESSAGES[status] || null;
}

function findProgram(
  state: ReturnType<typeof readProgramState>,
  practiceId: string,
  patientId: string,
  programId: string,
): Program | undefined {
  return state.programs.find(
    (item) =>
      item.id === programId &&
      item.practiceId === practiceId &&
      item.patientId === patientId,
  );
}

function newHistoryEvent(
  session: MockSession,
  action: string,
  detail: string,
): ProgramHistoryEvent {
  return {
    id: nextId("plan-hist"),
    at: new Date().toISOString(),
    actorId: session.userId,
    actorName: session.displayName,
    action,
    detail,
  };
}

function newPlannedSession(sessionNumber: number): PlannedSession {
  return {
    id: nextId("plan-session"),
    sessionNumber,
    items: [],
  };
}

function buildProgramSessions(count: number): PlannedSession[] {
  return Array.from({ length: count }, (_value, index) => newPlannedSession(index + 1));
}

function displayDate(value: string): string {
  return value.split("-").reverse().join("/");
}

function attendanceLabel(attendance: Attendance): string {
  return `${displayDate(attendance.current.date)} ${attendance.current.time} · ${attendance.current.treatmentDescription} · ${attendance.current.professionalName}`;
}

function patientPrograms(
  state: ReturnType<typeof readProgramState>,
  practiceId: string,
  patientId: string,
): Program[] {
  return state.programs.filter(
    (program) => program.practiceId === practiceId && program.patientId === patientId,
  );
}

function validateProgramText(input: ProgramDetailsInput): string | null {
  if (input.name.trim().length < 2) {
    return "Ingrese el nombre del programa.";
  }
  if (input.objective.trim().length < 2) {
    return "Ingrese el objetivo del programa.";
  }
  return null;
}

function validatePlannedCount(count: number): string | null {
  if (!Number.isSafeInteger(count) || count < 1) {
    return "Ingrese una cantidad de sesiones planificadas mayor o igual a 1.";
  }
  if (count > 100) {
    return "La cantidad de sesiones planificadas debe estar entre 1 y 100 en esta vista.";
  }
  return null;
}

function transitionMessages(
  action: ProgramStatusAction,
  program: Program,
): {
  allowed: boolean;
  from: ProgramStatus[];
  to: ProgramStatus;
  actionLabel: string;
  detail: string;
} {
  const remaining = Math.max(0, program.plannedSessions - program.attendanceIds.length);
  if (action === "pause") {
    return {
      allowed: program.status === "active",
      from: ["active"],
      to: "paused",
      actionLabel: "Programa en pausa",
      detail: "El programa quedó en pausa; puede reanudarse o completarse.",
    };
  }
  if (action === "resume") {
    return {
      allowed: program.status === "paused",
      from: ["paused"],
      to: "active",
      actionLabel: "Programa reanudado",
      detail: "El programa volvió a estado Activo.",
    };
  }
  if (action === "complete") {
    return {
      allowed: program.status === "active" || program.status === "paused",
      from: ["active", "paused"],
      to: "completed",
      actionLabel: "Programa completado",
      detail:
        remaining > 0
          ? `Completado con ${remaining} sesión(es) planificada(s) restante(s).`
          : "Completado sin sesiones planificadas restantes.",
    };
  }
  if (action === "reopen") {
    return {
      allowed: program.status === "completed",
      from: ["completed"],
      to: "active",
      actionLabel: "Programa reabierto",
      detail: "El programa completado se reabrió para continuar su planificación y agrupación.",
    };
  }
  return {
    allowed: program.status === "active" || program.status === "paused",
    from: ["active", "paused"],
    to: "cancelled",
    actionLabel: "Programa cancelado",
    detail:
      "El programa queda en el historial como Cancelado; no admite reapertura desde esta vista.",
  };
}

function transitionErrorMessage(
  action: ProgramStatusAction,
  program: Program,
): string {
  const label = PROGRAM_STATUS_LABELS[program.status];
  if (action === "reopen" && program.status === "cancelled") {
    return "El programa está cancelado y permanece como historial; no se reabre en esta vista.";
  }
  if (action === "reopen") {
    return `Solo un programa Completado puede reabrirse (estado actual: ${label}).`;
  }
  return `La acción solicitada no está disponible para un programa en estado ${label}.`;
}

export function createMockProgramsAdapter(): ProgramsAdapter {
  return {
    listPatients(session, practiceId) {
      const access = authorizePrograms(session, practiceId);
      if (!access.allowed) {
        return forbidden(access.message);
      }
      const loaded = patients.load(session, practiceId);
      if (loaded.status !== "valid") {
        return loaded as AdapterResult<Patient[]>;
      }
      const visible = loaded.data.patients.filter(
        (patient) => patient.status === "verified",
      );
      return { status: "valid", data: clone(visible) };
    },

    loadPatientPrograms(session, practiceId, patientId) {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const programState = readProgramState(practiceId);
      const clinicalState = readClinicalState(practiceId);
      const attendances = clinicalState.attendances.filter(
        (item) => item.practiceId === practiceId && item.patientId === patientId,
      );
      const data: ProgramsPatientRecord = {
        patient: clone(scoped.patient),
        programs: clone(patientPrograms(programState, practiceId, patientId)),
        attendances: clone(attendances),
      };
      return { status: "valid", data };
    },

    createProgram(session, practiceId, patientId, input) {
      const scoped = authorizeProfessional(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const textError = validateProgramText(input);
      if (textError) {
        return invalid(textError);
      }
      const countError = validatePlannedCount(input.plannedSessions);
      if (countError) {
        return invalid(countError, "plannedSessions");
      }
      if (!CLINICAL_LOCATIONS.includes(input.location)) {
        return invalid(
          "Seleccione la modalidad planificada: Consulta o Domicilio.",
          "location",
        );
      }
      const state = readProgramState(practiceId);
      const at = new Date().toISOString();
      const name = input.name.trim();
      const objective = input.objective.trim();
      const created: Program = {
        id: nextId("prog"),
        practiceId,
        patientId,
        name,
        objective,
        plannedSessions: input.plannedSessions,
        status: "active",
        location: input.location,
        professionalId: scoped.professionalId,
        professionalName: scoped.professionalName,
        createdAt: at,
        createdBy: session.userId,
        createdByName: session.displayName,
        updatedAt: at,
        updatedBy: session.userId,
        updatedByName: session.displayName,
        sessions: buildProgramSessions(input.plannedSessions),
        attendanceIds: [],
        history: [
          newHistoryEvent(
            session,
            "Programa creado",
            `${name} · ${input.plannedSessions} sesiones planificadas · ${CLINICAL_LOCATION_LABELS[input.location]}`,
          ),
        ],
      };
      state.programs.push(created);
      writeProgramState(state);
      return { status: "valid", data: clone(created) };
    },

    updateProgramDetails(session, practiceId, patientId, programId, input) {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const state = readProgramState(practiceId);
      const program = findProgram(state, practiceId, patientId, programId);
      if (!program) {
        return { status: "error", message: "El programa ya no está disponible." };
      }
      const readonly = editableStatusMessage(program.status);
      if (readonly) {
        return invalid(readonly);
      }
      const textError = validateProgramText(input);
      if (textError) {
        return invalid(textError);
      }
      const name = input.name.trim();
      const objective = input.objective.trim();
      if (name !== program.name || objective !== program.objective) {
        program.name = name;
        program.objective = objective;
        program.updatedAt = new Date().toISOString();
        program.updatedBy = session.userId;
        program.updatedByName = session.displayName;
        program.history.unshift(
          newHistoryEvent(
            session,
            "Datos del programa actualizados",
            `${name} · ${objective}`,
          ),
        );
        writeProgramState(state);
      }
      return { status: "valid", data: clone(program) };
    },

    setProgramCapacity(session, practiceId, patientId, programId, plannedSessions) {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const state = readProgramState(practiceId);
      const program = findProgram(state, practiceId, patientId, programId);
      if (!program) {
        return { status: "error", message: "El programa ya no está disponible." };
      }
      const readonly = editableStatusMessage(program.status);
      if (readonly) {
        return invalid(readonly);
      }
      const countError = validatePlannedCount(plannedSessions);
      if (countError) {
        return invalid(countError, "plannedSessions");
      }
      const completed = program.attendanceIds.length;
      if (plannedSessions < completed) {
        return invalid(
          `No es posible reducir las sesiones planificadas a ${plannedSessions}: el programa ya tiene ${completed} atención(es) completada(s). Se conserva la capacidad actual de ${program.plannedSessions}.`,
          "plannedSessions",
        );
      }
      const previous = program.plannedSessions;
      if (plannedSessions === previous) {
        return { status: "valid", data: clone(program) };
      }
      if (plannedSessions > previous) {
        const additions: PlannedSession[] = [];
        for (let index = program.sessions.length; index < plannedSessions; index += 1) {
          additions.push(newPlannedSession(index + 1));
        }
        program.sessions = [...program.sessions, ...additions];
        program.plannedSessions = plannedSessions;
        program.updatedAt = new Date().toISOString();
        program.updatedBy = session.userId;
        program.updatedByName = session.displayName;
        program.history.unshift(
          newHistoryEvent(
            session,
            "Capacidad ampliada",
            `Sesiones planificadas: ${previous} → ${plannedSessions}.`,
          ),
        );
        writeProgramState(state);
        return { status: "valid", data: clone(program) };
      }
      const removed = program.sessions.filter((item) => item.sessionNumber > plannedSessions);
      const withComposition = removed.filter((item) => item.items.length > 0);
      if (withComposition.length > 0) {
        const numbers = withComposition.map((item) => item.sessionNumber).join(", ");
        return invalid(
          `No es posible reducir a ${plannedSessions} sesiones planificadas: las sesiones ${numbers} tienen composición. Quite esa composición de forma explícita antes de reducir. Se conserva la capacidad actual de ${previous}.`,
          "plannedSessions",
        );
      }
      program.sessions = program.sessions.filter(
        (item) => item.sessionNumber <= plannedSessions,
      );
      program.plannedSessions = plannedSessions;
      program.updatedAt = new Date().toISOString();
      program.updatedBy = session.userId;
      program.updatedByName = session.displayName;
      program.history.unshift(
        newHistoryEvent(
          session,
          "Capacidad reducida",
          `Sesiones planificadas: ${previous} → ${plannedSessions} (sin composición eliminada).`,
        ),
      );
      writeProgramState(state);
      return { status: "valid", data: clone(program) };
    },

    savePlannedSession(session, practiceId, patientId, programId, sessionId, input) {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const state = readProgramState(practiceId);
      const program = findProgram(state, practiceId, patientId, programId);
      if (!program) {
        return { status: "error", message: "El programa ya no está disponible." };
      }
      const readonly = editableStatusMessage(program.status);
      if (readonly) {
        return invalid(readonly);
      }
      const planned = program.sessions.find((item) => item.id === sessionId);
      if (!planned) {
        return { status: "error", message: "La sesión planificada ya no está disponible." };
      }
      if (!input.items || input.items.length === 0) {
        return invalid(
          "Agregue al menos un Tratamiento individual a la composición planificada.",
          "items",
        );
      }
      const catalog = readCatalogState(practiceId);
      const recordedMap = new Map(planned.items.map((item) => [item.id, item]));
      const built: ProgramPlanItem[] = [];
      const seenTreatments = new Set<string>();
      for (const candidate of input.items) {
        const amountError = validateAgreedAmount(candidate.agreedAmountClp);
        if (amountError) {
          return invalid(amountError, "items");
        }
        if (candidate.id) {
          const recorded = recordedMap.get(candidate.id);
          if (!recorded) {
            return invalid(
              "El ítem planificado indicado ya no está disponible en esta sesión.",
              "items",
            );
          }
          if (seenTreatments.has(recorded.treatmentId)) {
            return invalid(
              `El Tratamiento "${recorded.treatmentName}" está repetido en la misma sesión planificada.`,
              "items",
            );
          }
          seenTreatments.add(recorded.treatmentId);
          built.push({ ...recorded, agreedAmountClp: candidate.agreedAmountClp });
          continue;
        }
        const resolved = resolveTreatmentForPlan(
          catalog,
          candidate.treatmentId,
          program.professionalId,
          program.location,
        );
        if ("error" in resolved) {
          return invalid(resolved.error, "items");
        }
        if (seenTreatments.has(resolved.treatment.id)) {
          return invalid(
            `El Tratamiento "${resolved.treatment.name}" está repetido en la misma sesión planificada.`,
            "items",
          );
        }
        seenTreatments.add(resolved.treatment.id);
        built.push({
          id: nextId("plan-item"),
          treatmentId: resolved.treatment.id,
          treatmentName: resolved.treatment.name,
          catalogPriceClp: resolved.catalogPriceClp,
          agreedAmountClp: candidate.agreedAmountClp,
        });
      }
      if (input.simulateFailure) {
        return {
          status: "error",
          message:
            "No se pudo guardar la composición planificada (fallo simulado). El borrador y el historial previo se conservan.",
        };
      }
      planned.items = built;
      program.updatedAt = new Date().toISOString();
      program.updatedBy = session.userId;
      program.updatedByName = session.displayName;
      const names = built.map((item) => item.treatmentName).join(", ");
      const total = built.reduce((sum, item) => sum + item.agreedAmountClp, 0);
      program.history.unshift(
        newHistoryEvent(
          session,
          "Composición planificada actualizada",
          `Sesión planificada ${planned.sessionNumber}: ${names} · Total ${formatClp(total)}.`,
        ),
      );
      writeProgramState(state);
      return { status: "valid", data: clone(program) };
    },

    repeatPlannedSession(session, practiceId, patientId, programId, sourceSessionId) {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const state = readProgramState(practiceId);
      const program = findProgram(state, practiceId, patientId, programId);
      if (!program) {
        return { status: "error", message: "El programa ya no está disponible." };
      }
      const readonly = editableStatusMessage(program.status);
      if (readonly) {
        return invalid(readonly);
      }
      const source = program.sessions.find((item) => item.id === sourceSessionId);
      if (!source) {
        return { status: "error", message: "La sesión planificada ya no está disponible." };
      }
      if (source.items.length === 0) {
        return invalid(
          "Defina primero al menos un Tratamiento en la sesión de origen antes de repetirla.",
        );
      }
      if (program.sessions.length < 2) {
        return invalid(
          "El programa tiene una sola sesión planificada; no hay otras sesiones para repetir la composición.",
        );
      }
      for (const target of program.sessions) {
        if (target.id === source.id) {
          continue;
        }
        target.items = source.items.map((item) => ({
          ...item,
          id: nextId("plan-item"),
        }));
      }
      program.updatedAt = new Date().toISOString();
      program.updatedBy = session.userId;
      program.updatedByName = session.displayName;
      program.history.unshift(
        newHistoryEvent(
          session,
          "Composición repetida en sesiones planificadas",
          `Composición de la sesión ${source.sessionNumber} repetida en ${program.sessions.length} sesiones planificadas.`,
        ),
      );
      writeProgramState(state);
      return { status: "valid", data: clone(program) };
    },

    checkPlannedAmount(session, practiceId, patientId, input) {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const state = readProgramState(practiceId);
      const program = findProgram(state, practiceId, patientId, input.programId);
      if (!program) {
        return { status: "error", message: "El programa ya no está disponible." };
      }
      const amountError = validateAgreedAmount(input.agreedAmountClp);
      if (amountError) {
        return invalid(amountError, "agreedAmountClp");
      }
      let treatmentId = input.treatmentId;
      let treatmentName = "";
      let catalogPriceClp = 0;
      let resolvedRecorded = false;
      if (input.sessionId && input.itemId) {
        const planned = program.sessions.find((item) => item.id === input.sessionId);
        const recorded = planned?.items.find((item) => item.id === input.itemId);
        if (recorded) {
          treatmentId = recorded.treatmentId;
          treatmentName = recorded.treatmentName;
          catalogPriceClp = recorded.catalogPriceClp;
          resolvedRecorded = true;
        }
      }
      if (!resolvedRecorded) {
        const catalog = readCatalogState(practiceId);
        const resolved = resolveTreatmentForPlan(
          catalog,
          input.treatmentId,
          program.professionalId,
          program.location,
        );
        if ("error" in resolved) {
          return forbidden(resolved.error);
        }
        treatmentId = resolved.treatment.id;
        treatmentName = resolved.treatment.name;
        catalogPriceClp = resolved.catalogPriceClp;
      }
      if (input.simulateDenied) {
        return forbidden(
          "Cambio de monto denegado por el servidor simulado; se conserva el monto acordado anterior.",
        );
      }
      const data: AgreedAmountResult = {
        treatmentId,
        treatmentName,
        catalogPriceClp,
        agreedAmountClp: input.agreedAmountClp,
        changedFromCatalog: input.agreedAmountClp !== catalogPriceClp,
        message: `Monto acordado permitido: ${formatClp(input.agreedAmountClp)} (catálogo ${formatClp(catalogPriceClp)}).`,
      };
      return { status: "valid", data };
    },

    moveAttendance(
      session,
      practiceId,
      patientId,
      attendanceId,
      targetProgramId,
      options?: ProgramMoveOptions,
    ) {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const clinicalState = readClinicalState(practiceId);
      const attendance = clinicalState.attendances.find(
        (item) =>
          item.id === attendanceId &&
          item.practiceId === practiceId &&
          item.patientId === patientId,
      );
      if (!attendance) {
        return { status: "error", message: "La atención ya no está disponible." };
      }
      const state = readProgramState(practiceId);
      const programs = patientPrograms(state, practiceId, patientId);
      const target = targetProgramId
        ? programs.find((item) => item.id === targetProgramId)
        : null;
      if (targetProgramId && !target) {
        return forbidden(
          "El programa destino no pertenece a este paciente o no está disponible en esta consulta.",
        );
      }
      if (target) {
        const readonly = editableStatusMessage(target.status);
        if (readonly) {
          return invalid(
            `No se pueden asignar atenciones al programa "${target.name}". ${readonly}`,
          );
        }
      }
      const sources = programs.filter((item) =>
        item.attendanceIds.includes(attendanceId),
      );
      for (const source of sources) {
        const readonly = editableStatusMessage(source.status);
        if (readonly) {
          return invalid(
            `No se puede modificar la pertenencia del programa "${source.name}". ${readonly}`,
          );
        }
      }
      const currentId = sources[0]?.id ?? null;
      if (currentId === (target?.id ?? null)) {
        const destination = target ? `"${target.name}"` : "Sin programa";
        return {
          status: "valid",
          data: {
            programs: clone(programs),
            attendanceId,
            destinationProgramId: target?.id ?? null,
            message: `La atención ya pertenece a ${destination}.`,
          },
        };
      }
      if (target && target.attendanceIds.length >= target.plannedSessions) {
        return invalid(
          `Capacidad completa: "${target.name}" tiene ${target.attendanceIds.length} de ${target.plannedSessions} sesiones planificadas completadas. Amplíe la capacidad explícitamente o quite una atención antes de asignar. Se conserva la pertenencia original.`,
        );
      }
      if (options?.simulateFailure) {
        return {
          status: "error",
          message:
            "Movimiento rechazado por el servidor simulado; se conserva la pertenencia original y los conteos.",
        };
      }
      const label = attendanceLabel(attendance);
      const destinationName = target ? target.name : "Sin programa";
      const at = new Date().toISOString();
      if (sources.length === 0 && !target) {
        return {
          status: "valid",
          data: {
            programs: clone(programs),
            attendanceId,
            destinationProgramId: null,
            message: `La atención ya estaba en Sin programa.`,
          },
        };
      }
      for (const source of sources) {
        source.attendanceIds = source.attendanceIds.filter((id) => id !== attendanceId);
        source.updatedAt = at;
        source.updatedBy = session.userId;
        source.updatedByName = session.displayName;
        source.history.unshift(
          newHistoryEvent(
            session,
            target ? "Atención retirada" : "Atención desagrupada",
            `${label} · movida a ${target ? `"${target.name}"` : "Sin programa"}.`,
          ),
        );
      }
      if (target) {
        target.attendanceIds = [...target.attendanceIds, attendanceId];
        target.updatedAt = at;
        target.updatedBy = session.userId;
        target.updatedByName = session.displayName;
        const origin = sources[0] ? ` (desde "${sources[0].name}")` : "";
        target.history.unshift(
          newHistoryEvent(
            session,
            "Atención agrupada",
            `${label}${origin}`,
          ),
        );
      }
      writeProgramState(state);
      const message = target
        ? sources.length > 0
          ? `Atención "${attendance.current.treatmentDescription}" movida a "${target.name}".`
          : `Atención "${attendance.current.treatmentDescription}" asignada a "${target.name}".`
        : `Atención "${attendance.current.treatmentDescription}" quitada de ${sources[0] ? `"${sources[0].name}"` : "su programa"} y enviada a Sin programa.`;
      const result: ProgramMoveResult = {
        programs: clone(patientPrograms(state, practiceId, patientId)),
        attendanceId,
        destinationProgramId: target?.id ?? null,
        message,
      };
      return { status: "valid", data: result };
    },

    changeStatus(session, practiceId, patientId, programId, action) {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const state = readProgramState(practiceId);
      const program = findProgram(state, practiceId, patientId, programId);
      if (!program) {
        return { status: "error", message: "El programa ya no está disponible." };
      }
      const transition = transitionMessages(action, program);
      if (!transition.allowed) {
        return invalid(transitionErrorMessage(action, program));
      }
      program.status = transition.to;
      program.updatedAt = new Date().toISOString();
      program.updatedBy = session.userId;
      program.updatedByName = session.displayName;
      program.history.unshift(
        newHistoryEvent(session, transition.actionLabel, transition.detail),
      );
      writeProgramState(state);
      return { status: "valid", data: clone(program) };
    },
  };
}
