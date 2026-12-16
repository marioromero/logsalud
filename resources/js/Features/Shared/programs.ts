import type { AdapterResult, MockSession } from "./identity";
import type { AgreedAmountResult, Attendance, ClinicalLocation } from "./clinical";
import type { Patient } from "./patients";

/**
 * Synthetic programs (treatment plans) and session grouping contracts.
 *
 * These types describe the frontend preview workflow only. Authoritative
 * lifecycle, membership integrity, pricing rules, history and transactional
 * counts belong to the backend/integration phases (B-006/I-006).
 */

export const PROGRAM_STATUSES = ["active", "paused", "completed", "cancelled"] as const;
export type ProgramStatus = (typeof PROGRAM_STATUSES)[number];

export const PROGRAM_STATUS_LABELS: Record<ProgramStatus, string> = {
  active: "Activo",
  paused: "En pausa",
  completed: "Completado",
  cancelled: "Cancelado",
};

export const PROGRAM_STATUS_TONES: Record<
  ProgramStatus,
  "active" | "warning" | "success" | "neutral"
> = {
  active: "active",
  paused: "warning",
  completed: "success",
  cancelled: "neutral",
};

export const PROGRAM_DETAILS_READONLY_MESSAGES: Record<ProgramStatus, string> = {
  active: "",
  paused: "",
  completed: "El programa está completado; reábralo para editarlo o reasignar atenciones.",
  cancelled:
    "El programa está cancelado y permanece como historial; no admite edición ni reapertura en esta vista.",
};

export interface ProgramPlanItem {
  id: string;
  treatmentId: string;
  treatmentName: string;
  /** Recorded catalog/default amount at planning time. */
  catalogPriceClp: number;
  /** Explicitly agreed integer CLP amount for this planned item. */
  agreedAmountClp: number;
}

export interface PlannedSession {
  id: string;
  sessionNumber: number;
  items: ProgramPlanItem[];
}

export interface ProgramHistoryEvent {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  action: string;
  detail: string;
}

export interface Program {
  id: string;
  practiceId: string;
  patientId: string;
  name: string;
  objective: string;
  /** Planned session capacity. Never below completed attendance count. */
  plannedSessions: number;
  status: ProgramStatus;
  location: ClinicalLocation;
  /** Treating professional; preserved separately from the acting user. */
  professionalId: string;
  professionalName: string;
  createdAt: string;
  createdBy: string;
  createdByName: string;
  updatedAt: string;
  updatedBy: string;
  updatedByName: string;
  /** Planned session compositions, one per planned session slot. */
  sessions: PlannedSession[];
  /** Existing F-005 attendance ids grouped here; each contributes once. */
  attendanceIds: string[];
  /** Newest first. */
  history: ProgramHistoryEvent[];
}

export interface ProgramState {
  version: 1;
  practiceId: string;
  programs: Program[];
}

export interface ProgramsPatientRecord {
  patient: Patient;
  programs: Program[];
  /** Current F-005 attendance records for this patient (no duplicates). */
  attendances: Attendance[];
}

export interface ProgramCreateInput {
  name: string;
  objective: string;
  plannedSessions: number;
  location: ClinicalLocation;
}

export interface ProgramDetailsInput {
  name: string;
  objective: string;
}

export interface PlannedSessionItemInput {
  /** Existing planned item id; preserved when editing recorded snapshots. */
  id?: string;
  treatmentId: string;
  agreedAmountClp: number;
}

export interface PlannedSessionSaveInput {
  items: PlannedSessionItemInput[];
  simulateFailure?: boolean;
}

export interface ProgramAmountInput {
  programId: string;
  sessionId?: string;
  itemId?: string;
  treatmentId: string;
  agreedAmountClp: number;
  simulateDenied?: boolean;
}

export interface ProgramMoveOptions {
  simulateFailure?: boolean;
}

export interface ProgramMoveResult {
  programs: Program[];
  attendanceId: string;
  destinationProgramId: string | null;
  message: string;
}

export type ProgramStatusAction = "pause" | "resume" | "complete" | "reopen" | "cancel";

export interface ProgramsAdapter {
  listPatients(session: MockSession, practiceId: string): AdapterResult<Patient[]>;
  loadPatientPrograms(
    session: MockSession,
    practiceId: string,
    patientId: string,
  ): AdapterResult<ProgramsPatientRecord>;
  createProgram(
    session: MockSession,
    practiceId: string,
    patientId: string,
    input: ProgramCreateInput,
  ): AdapterResult<Program>;
  updateProgramDetails(
    session: MockSession,
    practiceId: string,
    patientId: string,
    programId: string,
    input: ProgramDetailsInput,
  ): AdapterResult<Program>;
  setProgramCapacity(
    session: MockSession,
    practiceId: string,
    patientId: string,
    programId: string,
    plannedSessions: number,
  ): AdapterResult<Program>;
  savePlannedSession(
    session: MockSession,
    practiceId: string,
    patientId: string,
    programId: string,
    sessionId: string,
    input: PlannedSessionSaveInput,
  ): AdapterResult<Program>;
  repeatPlannedSession(
    session: MockSession,
    practiceId: string,
    patientId: string,
    programId: string,
    sourceSessionId: string,
  ): AdapterResult<Program>;
  checkPlannedAmount(
    session: MockSession,
    practiceId: string,
    patientId: string,
    input: ProgramAmountInput,
  ): AdapterResult<AgreedAmountResult>;
  moveAttendance(
    session: MockSession,
    practiceId: string,
    patientId: string,
    attendanceId: string,
    targetProgramId: string | null,
    options?: ProgramMoveOptions,
  ): AdapterResult<ProgramMoveResult>;
  changeStatus(
    session: MockSession,
    practiceId: string,
    patientId: string,
    programId: string,
    action: ProgramStatusAction,
  ): AdapterResult<Program>;
}

export function programTotalClp(program: Program): number {
  return program.sessions.reduce(
    (programTotal, session) =>
      programTotal +
      session.items.reduce((sessionTotal, item) => sessionTotal + item.agreedAmountClp, 0),
    0,
  );
}

export function programProgress(program: Program): {
  completed: number;
  remaining: number;
  percentage: number;
} {
  const completed = program.attendanceIds.length;
  const remaining = Math.max(0, program.plannedSessions - completed);
  const percentage =
    program.plannedSessions > 0
      ? Math.min(100, Math.round((completed / program.plannedSessions) * 100))
      : 0;
  return { completed, remaining, percentage };
}
