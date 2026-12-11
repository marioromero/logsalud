import type { PracticeIdentity, SessionFixtureId } from "../Shared/identity";
import { defaultPracticeMap } from "./adapters";

/**
 * Versioned synthetic persistence. Only demo identity/session data lives here;
 * no real account, credential or patient information is stored.
 */

const SESSION_KEY = "logsalud.identity.preview.v1.session";
const PRACTICES_KEY = "logsalud.identity.preview.v1.practices";

interface StoredSession {
  version: 1;
  fixture: SessionFixtureId;
}

interface StoredPractices {
  version: 1;
  practices: Record<string, PracticeIdentity>;
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Synthetic preview keeps working in memory when storage is unavailable.
  }
}

export function readStoredSession(): SessionFixtureId | null {
  const stored = readJson<StoredSession>(SESSION_KEY);
  return stored && stored.version === 1 ? stored.fixture : null;
}

export function writeStoredSession(fixture: SessionFixtureId): void {
  writeJson(SESSION_KEY, { version: 1, fixture } satisfies StoredSession);
}

export function clearStoredSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage failures in the synthetic preview.
  }
}

export function readStoredPractices(): Record<string, PracticeIdentity> {
  const stored = readJson<StoredPractices>(PRACTICES_KEY);
  const practices = defaultPracticeMap();
  if (!stored || stored.version !== 1 || typeof stored.practices !== "object") {
    return practices;
  }
  for (const [id, practice] of Object.entries(stored.practices)) {
    if (practice && typeof practice === "object" && typeof practice.id === "string") {
      practices[id] = { ...practices[id], ...practice, id };
    }
  }
  return practices;
}

export function writeStoredPractices(practices: Record<string, PracticeIdentity>): void {
  writeJson(PRACTICES_KEY, { version: 1, practices } satisfies StoredPractices);
}
