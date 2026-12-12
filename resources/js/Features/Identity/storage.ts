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
  expiresAt: string;
}

interface StoredPractices {
  version: 1;
  practices: Record<string, PracticeIdentity>;
}

export interface StoredSessionRecord {
  fixture: SessionFixtureId;
  expiresAt: string;
}

const PRACTICE_STRING_FIELDS = [
  "slug",
  "displayName",
  "description",
  "email",
  "phone",
  "plan",
  "provisionedOn",
  "primaryColor",
  "secondaryColor",
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLogoAsset(value: unknown): value is PracticeIdentity["logo"] {
  return (
    isRecord(value) &&
    typeof value.dataUrl === "string" &&
    typeof value.mime === "string" &&
    typeof value.name === "string" &&
    typeof value.size === "number"
  );
}

function isPracticeRecord(value: unknown): value is PracticeIdentity {
  if (!isRecord(value) || typeof value.id !== "string") {
    return false;
  }
  if (!PRACTICE_STRING_FIELDS.every((field) => typeof value[field] === "string")) {
    return false;
  }
  if (typeof value.setupComplete !== "boolean") {
    return false;
  }
  if (value.logo !== null && !isLogoAsset(value.logo)) {
    return false;
  }
  // Legacy records had no darkLogo; accept and normalize to null on read.
  if (value.darkLogo !== undefined && value.darkLogo !== null && !isLogoAsset(value.darkLogo)) {
    return false;
  }
  return true;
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

export function readStoredSession(): StoredSessionRecord | null {
  const stored = readJson<unknown>(SESSION_KEY);
  if (!isRecord(stored) || stored.version !== 1) {
    return null;
  }
  if (typeof stored.fixture !== "string" || stored.fixture.length === 0) {
    return null;
  }
  if (typeof stored.expiresAt !== "string" || stored.expiresAt.length === 0) {
    return null;
  }
  return {
    fixture: stored.fixture as SessionFixtureId,
    expiresAt: stored.expiresAt,
  };
}

export function writeStoredSession(fixture: SessionFixtureId, expiresAt: string): void {
  writeJson(SESSION_KEY, { version: 1, fixture, expiresAt } satisfies StoredSession);
}

export function clearStoredSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage failures in the synthetic preview.
  }
}

export function readStoredPractices(): Record<string, PracticeIdentity> {
  const practices = defaultPracticeMap();
  const stored = readJson<unknown>(PRACTICES_KEY);
  if (!isRecord(stored) || stored.version !== 1) {
    return practices;
  }
  const snapshot = stored.practices;
  if (!isRecord(snapshot)) {
    return practices;
  }
  for (const [id, candidate] of Object.entries(snapshot)) {
    // Only merge known synthetic practices; never create unknown ones.
    if (!Object.prototype.hasOwnProperty.call(practices, id)) {
      continue;
    }
    if (!isPracticeRecord(candidate) || candidate.id !== id) {
      continue;
    }
    practices[id] = {
      ...practices[id],
      ...candidate,
      id,
      darkLogo: candidate.darkLogo ?? null,
    };
  }
  return practices;
}

export function writeStoredPractices(practices: Record<string, PracticeIdentity>): void {
  writeJson(PRACTICES_KEY, { version: 1, practices } satisfies StoredPractices);
}
