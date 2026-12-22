import { ref } from "vue";
import type { PatientsState } from "../Shared/patients";
import { defaultPatientsState } from "./fixtures";

/**
 * Minimal module-scoped in-memory patient/consent state for the local preview.
 *
 * Nothing is written to browser storage: reloading resets to fixed fixtures,
 * while ordinary navigation and sign-out within the same page preserve state.
 */

const states = new Map<string, PatientsState>();

/** Reactive revision lets mounted views refresh after same-runtime responses. */
export const patientsRevision = ref(0);

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function readPatientsState(practiceId: string): PatientsState {
  const stored = states.get(practiceId);
  if (stored) {
    return clone(stored);
  }
  return defaultPatientsState(practiceId);
}

export function writePatientsState(state: PatientsState): void {
  states.set(state.practiceId, clone(state));
  patientsRevision.value += 1;
}

/** Read every known practice state for scoped token lookups. */
export function readAllPatientsStates(): PatientsState[] {
  const practiceIds = new Set<string>(["central", "norte", ...states.keys()]);
  return Array.from(practiceIds).map((practiceId) => readPatientsState(practiceId));
}
