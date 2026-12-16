import type { ProgramState } from "../Shared/programs";
import { defaultProgramState } from "./fixtures";

/**
 * Minimal module-scoped in-memory program state for the local preview.
 *
 * Nothing is written to browser storage: reloading resets to fixed fixtures,
 * while ordinary preview navigation and sign-out preserve state in memory.
 */

const states = new Map<string, ProgramState>();

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function readProgramState(practiceId: string): ProgramState {
  const stored = states.get(practiceId);
  if (stored) {
    return clone(stored);
  }
  return defaultProgramState(practiceId);
}

export function writeProgramState(state: ProgramState): void {
  states.set(state.practiceId, clone(state));
}
