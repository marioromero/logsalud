import type { ClinicalState } from "../Shared/clinical";
import { defaultClinicalState } from "./fixtures";

/**
 * Minimal module-scoped in-memory clinical state for the local preview.
 *
 * Nothing is written to browser storage: reloading resets to fixed fixtures,
 * while ordinary preview navigation and sign-out preserve state in memory.
 */

const states = new Map<string, ClinicalState>();

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function readClinicalState(practiceId: string): ClinicalState {
  const stored = states.get(practiceId);
  if (stored) {
    return clone(stored);
  }
  return defaultClinicalState(practiceId);
}

export function writeClinicalState(state: ClinicalState): void {
  states.set(state.practiceId, clone(state));
}
