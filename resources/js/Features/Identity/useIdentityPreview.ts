import { computed, reactive, ref, watch } from "vue";
import type {
  AdapterResult,
  IdentitySettingsInput,
  MockSession,
  ModuleCapability,
  ModuleId,
  PracticeIdentity,
  PreviewMode,
  SessionFixtureId,
  SessionState,
} from "../Shared/identity";
import {
  createMockIdentityAdapter,
  credentialsFor,
  expiredSessionResult,
  ROLE_LABELS,
} from "./adapters";
import {
  clearStoredSession,
  readStoredPractices,
  readStoredSession,
  writeStoredPractices,
  writeStoredSession,
} from "./storage";
import { isQaMode } from "./qa";
import { ownProfile } from "../Agenda/blocks";
import { readCatalogState } from "../Catalog/storage";

const adapter = createMockIdentityAdapter();

const fixtureId = ref("");
const form = reactive({ username: "", password: "" });
const signInError = ref("");
const signInLoading = ref(false);
const logoutNotice = ref("");
const recoveredNotice = ref(false);
const scenarioNotice = ref("");

function expiredMessageText(): string {
  const result = expiredSessionResult();
  return result.status === "expired"
    ? result.message
    : "La sesión expiró. Vuelva a iniciar sesión.";
}

const rawSession = ref<MockSession | null>(null);
/** Presentation session for downstream consumers; only displayName is derived. */
const session = ref<MockSession | null>(null);
const sessionState = ref<SessionState>("signed_out");
const expiredMessage = ref(expiredMessageText());

const practices = ref<Record<string, PracticeIdentity>>(readStoredPractices());
const mode = ref<PreviewMode>("intranet");
const forcedState = ref("normal");
const lastSimulation = ref<{ tone: "info" | "danger"; message: string } | null>(null);

const catalogRevision = ref(0);
let linkedProfileSignature = "";

/**
 * Resolves the same-practice linked professional profile used for presentation
 * only. Missing or deleted linked profiles fall back to the fixture identity.
 */
function readLinkedProfile(current: MockSession): { name: string | null; signature: string } {
  const profileId = ownProfile(current);
  if (!profileId) {
    return {
      name: null,
      signature: `${current.practiceId}/${current.userId}:unlinked`,
    };
  }
  try {
    const catalog = readCatalogState(current.practiceId);
    const professional = catalog.professionals.find((person) => person.id === profileId);
    if (!professional) {
      return {
        name: null,
        signature: `${current.practiceId}/${profileId}:missing`,
      };
    }
    const rawName = typeof professional.name === "string" ? professional.name : "";
    const name = professional.deleted ? null : rawName.trim() || null;
    return {
      name,
      signature: `${current.practiceId}/${profileId}:${professional.deleted ? "deleted" : "active"}:${rawName}`,
    };
  } catch {
    return {
      name: null,
      signature: `${current.practiceId}/${profileId}:unavailable`,
    };
  }
}

const staffName = computed(() => {
  const current = rawSession.value;
  if (!current) {
    return "";
  }
  // Catalog writes are persisted without a reactive bus; the lightweight
  // refresh below bumps this revision when the linked profile changes.
  void catalogRevision.value;
  return readLinkedProfile(current).name ?? current.displayName;
});

/**
 * Keeps the raw fixture/auth session untouched while exposing a derived
 * presentation copy whose displayName follows the same-practice linked profile.
 * Updating displayName in place refreshes consumers without replacing the
 * session reference (which would look like a new sign-in to route watchers).
 */
function replaceSession(next: MockSession | null): void {
  rawSession.value = next;
  session.value = next
    ? { ...next, displayName: staffName.value || next.displayName }
    : null;
  linkedProfileSignature = next ? readLinkedProfile(next).signature : "";
}

function refreshStaffIdentity(): void {
  const current = rawSession.value;
  const signature = current ? readLinkedProfile(current).signature : "";
  if (signature !== linkedProfileSignature) {
    linkedProfileSignature = signature;
    catalogRevision.value += 1;
    const presentation = session.value;
    if (current && presentation) {
      const displayName = staffName.value || current.displayName;
      if (presentation.displayName !== displayName) {
        presentation.displayName = displayName;
      }
    }
  }
}

const storedSession = readStoredSession();
if (storedSession) {
  const restored = adapter.restoreSession(storedSession.fixture, storedSession.expiresAt);
  if (restored.status === "valid") {
    replaceSession(restored.data);
    sessionState.value = "signed_in";
    fixtureId.value = restored.data.fixture;
  } else if (restored.status === "expired") {
    // Never renew silently: surface the existing recovery state.
    clearStoredSession();
    sessionState.value = "expired";
    expiredMessage.value = restored.message;
    resetSignInCredentials();
  } else {
    clearStoredSession();
    resetSignInCredentials();
  }
}

if (typeof window !== "undefined") {
  window.setInterval(refreshStaffIdentity, 200);
  window.addEventListener("focus", refreshStaffIdentity);
  window.addEventListener("storage", refreshStaffIdentity);
}

/** QA may preselect demo credentials; normal product screens never do. */
function applyScenarioCredentials(): void {
  if (!isQaMode() || !fixtureId.value) {
    form.username = "";
    form.password = "";
    return;
  }
  const credentials = credentialsFor(fixtureId.value as SessionFixtureId);
  form.username = credentials?.username ?? "";
  form.password = credentials?.password ?? "";
}

function resetSignInCredentials(): void {
  form.username = "";
  form.password = "";
  applyScenarioCredentials();
}

watch(fixtureId, (next) => {
  if (!next) {
    return;
  }
  applyScenarioCredentials();
  scenarioNotice.value = session.value
    ? "Cierre la sesión para cambiar de escenario."
    : "";
  signInError.value = "";
});

const activePracticeId = computed(() => session.value?.practiceId ?? "central");
const activePractice = computed<PracticeIdentity>(() => {
  return practices.value[activePracticeId.value] ?? practices.value.central!;
});
const roleLabel = computed(() => (session.value ? ROLE_LABELS[session.value.role] : ""));

const navigation = computed<ModuleCapability[]>(() =>
  session.value ? adapter.listNavigation(session.value) : [],
);

function persistPractices(): void {
  writeStoredPractices(practices.value);
}

function resetFlowNotices(): void {
  signInError.value = "";
  logoutNotice.value = "";
  recoveredNotice.value = false;
  scenarioNotice.value = "";
  lastSimulation.value = null;
}

function signIn(): void {
  signInError.value = "";
  logoutNotice.value = "";
  recoveredNotice.value = false;
  signInLoading.value = true;

  const result = adapter.signIn({ username: form.username, password: form.password });
  signInLoading.value = false;

  if (result.status !== "valid") {
    signInError.value = result.message;
    return;
  }

  replaceSession(result.data);
  sessionState.value = "signed_in";
  fixtureId.value = result.data.fixture;
  writeStoredSession(result.data.fixture, result.data.expiresAt);
  mode.value = "intranet";
  lastSimulation.value = null;
}

function expireSession(): void {
  clearStoredSession();
  replaceSession(null);
  sessionState.value = "expired";
  expiredMessage.value = expiredMessageText();
  mode.value = "intranet";
  lastSimulation.value = null;
  resetSignInCredentials();
}

function recoverSession(): void {
  sessionState.value = "signed_out";
  recoveredNotice.value = true;
  signInError.value = "";
  resetSignInCredentials();
}

function signOut(): void {
  clearStoredSession();
  replaceSession(null);
  sessionState.value = "signed_out";
  mode.value = "intranet";
  forcedState.value = "normal";
  logoutNotice.value =
    "Sesión cerrada. Puede volver a ingresar con sus credenciales.";
  recoveredNotice.value = false;
  signInError.value = "";
  lastSimulation.value = null;
  resetSignInCredentials();
}

function attemptModule(
  module: ModuleId,
  targetPracticeId?: string,
): AdapterResult<ModuleCapability> {
  if (!session.value) {
    return { status: "forbidden", message: "Inicie sesión para continuar." };
  }
  return adapter.attemptModule(session.value, module, targetPracticeId);
}

function simulate(module: ModuleId, targetPracticeId?: string): void {
  const result = attemptModule(module, targetPracticeId);
  if (result.status === "valid") {
    lastSimulation.value = {
      tone: "info",
      message: `Permitido para su rol: ${result.data.label}.`,
    };
    return;
  }
  lastSimulation.value = {
    tone: "danger",
    message: result.status === "loading" ? "Cargando…" : result.message,
  };
}

function savePractice(input: IdentitySettingsInput): AdapterResult<PracticeIdentity> {
  if (!session.value) {
    return { status: "forbidden", message: "Inicie sesión para guardar cambios." };
  }
  const result = adapter.savePractice(session.value, session.value.practiceId, input);
  if (result.status === "valid") {
    practices.value = {
      ...practices.value,
      [result.data.id]: result.data,
    };
    persistPractices();
  }
  return result;
}

function setMode(next: PreviewMode): void {
  mode.value = next;
  if (next === "public") {
    lastSimulation.value = null;
  }
}

export function useIdentityPreview() {
  return {
    adapter,
    fixtureId,
    form,
    signInError,
    signInLoading,
    logoutNotice,
    recoveredNotice,
    scenarioNotice,
    session,
    staffName,
    sessionState,
    expiredMessage,
    practices,
    activePractice,
    activePracticeId,
    roleLabel,
    navigation,
    mode,
    forcedState,
    lastSimulation,
    signIn,
    expireSession,
    recoverSession,
    signOut,
    attemptModule,
    simulate,
    savePractice,
    setMode,
    resetFlowNotices,
  };
}
