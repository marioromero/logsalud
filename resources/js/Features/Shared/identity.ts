/**
 * Synthetic identity contracts shared by the local/testing identity preview.
 *
 * These types mirror the shape a future real identity/practice adapter would
 * expose. Nothing here performs authentication, persistence of real data or
 * authorization beyond deterministic mock responses.
 */

export type AdapterStatus =
  | "valid"
  | "invalid"
  | "expired"
  | "forbidden"
  | "error"
  | "loading";

export type AdapterResult<T> =
  | { status: "valid"; data: T }
  | { status: Exclude<AdapterStatus, "valid">; message: string; field?: string };

export type IdentityRole = "administrator" | "professional" | "dual";

export type SessionFixtureId =
  | "admin"
  | "professional"
  | "dual"
  | "second_practice";

export type PreviewMode = "intranet" | "public";

export type ForcedState = "normal" | "loading" | "error" | "forbidden";

export type SessionState = "signed_out" | "signed_in" | "expired";

export type ModuleId =
  | "overview"
  | "practice_settings"
  | "team"
  | "services"
  | "agenda"
  | "patients"
  | "clinical"
  | "reports"
  | "messages"
  | "finance"
  | "owner_tools";

export type ModuleGroup = "practice" | "clinical" | "future" | "restricted";

export type ModuleAvailability = "available" | "unavailable";

export type ModuleVisibility = "visible" | "hidden";

export interface ModuleDefinition {
  id: ModuleId;
  label: string;
  group: ModuleGroup;
  availability: ModuleAvailability;
  visibility: ModuleVisibility;
  roles: readonly IdentityRole[];
}

export interface ModuleCapability {
  id: ModuleId;
  label: string;
  availability: ModuleAvailability;
}

export type AccessDecision =
  | { allowed: true; capability: ModuleCapability }
  | { allowed: false; message: string };

export interface LogoAsset {
  dataUrl: string;
  mime: string;
  name: string;
  size: number;
}

export interface PracticeIdentity {
  id: string;
  slug: string;
  displayName: string;
  description: string;
  email: string;
  phone: string;
  plan: string;
  provisionedOn: string;
  primaryColor: string;
  secondaryColor: string;
  logo: LogoAsset | null;
  /** Optional logo variant used on dark themes; null falls back to `logo`. */
  darkLogo: LogoAsset | null;
  setupComplete: boolean;
}

export interface IdentitySettingsInput {
  displayName: string;
  description: string;
  email: string;
  phone: string;
  primaryColor: string;
  secondaryColor: string;
  logo: LogoAsset | null;
  darkLogo: LogoAsset | null;
}

export interface MockSession {
  fixture: SessionFixtureId;
  token: string;
  userId: string;
  username: string;
  displayName: string;
  role: IdentityRole;
  practiceId: string;
  practiceIds: readonly string[];
  expiresAt: string;
}

export interface SignInInput {
  username: string;
  password: string;
}

export interface IdentityAdapter {
  signIn(input: SignInInput): AdapterResult<MockSession>;
  restoreSession(
    fixture: SessionFixtureId,
    expiresAt: string,
  ): AdapterResult<MockSession>;
  listNavigation(session: MockSession): ModuleCapability[];
  evaluateCapability(
    session: MockSession,
    module: ModuleId,
    targetPracticeId?: string,
  ): AdapterResult<ModuleCapability>;
  attemptModule(
    session: MockSession,
    module: ModuleId,
    targetPracticeId?: string,
  ): AdapterResult<ModuleCapability>;
  loadPractice(session: MockSession, practiceId: string): AdapterResult<PracticeIdentity>;
  savePractice(
    session: MockSession,
    practiceId: string,
    input: IdentitySettingsInput,
  ): AdapterResult<PracticeIdentity>;
}
