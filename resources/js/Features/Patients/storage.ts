import type { PatientsState } from "../Shared/patients";
import { defaultPatientsState } from "./fixtures";

/**
 * Versioned synthetic patient/consent persistence. Only demo records live
 * here; nothing is sent to a backend or real mail service.
 */

const STORAGE_KEY = "logsalud.patients.preview.v1";

interface StoredPatients {
  version: 1;
  practices: Record<string, PatientsState>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidState(value: unknown, practiceId: string): value is PatientsState {
  if (!isRecord(value)) {
    return false;
  }
  return (
    value.version === 1 &&
    value.practiceId === practiceId &&
    Array.isArray(value.patients) &&
    Array.isArray(value.receipts) &&
    Array.isArray(value.revokedTokens)
  );
}

function readStore(): StoredPatients {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { version: 1, practices: {} };
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.practices)) {
      return { version: 1, practices: {} };
    }
    return { version: 1, practices: parsed.practices as Record<string, PatientsState> };
  } catch {
    return { version: 1, practices: {} };
  }
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function readPatientsState(practiceId: string): PatientsState {
  const stored = readStore().practices[practiceId];
  if (isValidState(stored, practiceId)) {
    return clone(stored);
  }
  return defaultPatientsState(practiceId);
}

export function writePatientsState(state: PatientsState): void {
  try {
    const store = readStore();
    store.practices[state.practiceId] = clone(state);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // The demo keeps working in memory when storage is unavailable.
  }
}

/** Read every known practice state for scoped token lookups. */
export function readAllPatientsStates(): PatientsState[] {
  const store = readStore();
  const states: PatientsState[] = [];
  for (const practiceId of ["central", "norte"]) {
    const stored = store.practices[practiceId];
    states.push(
      isValidState(stored, practiceId)
        ? clone(stored)
        : defaultPatientsState(practiceId),
    );
  }
  for (const [practiceId, stored] of Object.entries(store.practices)) {
    if (practiceId === "central" || practiceId === "norte") {
      continue;
    }
    if (isValidState(stored, practiceId)) {
      states.push(clone(stored));
    }
  }
  return states;
}
