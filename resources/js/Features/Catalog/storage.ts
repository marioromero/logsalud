import type { CatalogState } from "../Shared/catalog";
import { professionalSpecialtyIds } from "../Shared/catalog";
import { defaultCatalogState } from "./fixtures";

/**
 * Versioned synthetic catalog persistence. Only demo professional/service data
 * lives here; nothing is sent to a backend.
 */

const STORAGE_KEY = "logsalud.catalog.preview.v1";

interface StoredCatalog {
  version: 1;
  practices: Record<string, CatalogState>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidState(value: unknown, practiceId: string): value is CatalogState {
  if (!isRecord(value)) {
    return false;
  }
  return (
    value.version === 1 &&
    value.practiceId === practiceId &&
    (value.specialties === undefined || Array.isArray(value.specialties)) &&
    Array.isArray(value.professionals) &&
    Array.isArray(value.treatments) &&
    Array.isArray(value.assignments) &&
    isRecord(value.homeCoverage) &&
    typeof value.homeCoverage.text === "string" &&
    Array.isArray(value.homeCoverage.sectors)
  );
}

function normalizeStoredState(value: CatalogState): CatalogState {
  const cloned = clone(value);
  return {
    ...cloned,
    specialties: Array.isArray(cloned.specialties) ? cloned.specialties : [],
    professionals: cloned.professionals.map((professional) => ({
      ...professional,
      specialtyIds: professionalSpecialtyIds(professional),
    })),
  };
}

function readStore(): StoredCatalog {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { version: 1, practices: {} };
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.practices)) {
      return { version: 1, practices: {} };
    }
    return { version: 1, practices: parsed.practices as Record<string, CatalogState> };
  } catch {
    return { version: 1, practices: {} };
  }
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function readCatalogState(practiceId: string): CatalogState {
  const stored = readStore().practices[practiceId];
  if (isValidState(stored, practiceId)) {
    return normalizeStoredState(stored);
  }
  return normalizeStoredState(defaultCatalogState(practiceId));
}

export function writeCatalogState(state: CatalogState): void {
  try {
    const store = readStore();
    store.practices[state.practiceId] = clone(state);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // The demo keeps working in memory when storage is unavailable.
  }
}
