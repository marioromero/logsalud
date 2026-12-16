import { isHexColor, normalizeHex } from "../../Composables/useBrand";
import type {
  AccessDecision,
  AdapterResult,
  ForcedState,
  IdentityAdapter,
  IdentityRole,
  IdentitySettingsInput,
  MockSession,
  ModuleCapability,
  ModuleDefinition,
  ModuleId,
  PracticeIdentity,
  SessionFixtureId,
  SignInInput,
} from "../Shared/identity";

/**
 * Deterministic synthetic identity adapter.
 *
 * Every capability check funnels through `resolveAccess`, so the navigation,
 * direct-action simulations and destructive actions share one authorization
 * source of truth. This is mock behaviour only and must never be presented as
 * real security.
 */

export const ROLE_LABELS: Record<IdentityRole, string> = {
  administrator: "Administrador/a",
  professional: "Profesional",
  dual: "Administrador/a y profesional",
};

export const PRACTICE_FIXTURES: Record<string, PracticeIdentity> = {
  central: {
    id: "central",
    slug: "centro-kinesico-central",
    displayName: "Centro Kinésico Central",
    description:
      "Atención kinésica y rehabilitación ambulatoria.",
    email: "contacto@centro-central.test",
    phone: "+56 2 2345 6789",
    plan: "Plan V1",
    provisionedOn: "2026-01-15",
    primaryColor: "#396c91",
    secondaryColor: "#a94f39",
    logo: null,
    darkLogo: null,
    setupComplete: false,
  },
  norte: {
    id: "norte",
    slug: "clinica-norte",
    displayName: "Clínica Norte",
    description:
      "Rehabilitación y terapia física en la zona norte.",
    email: "hola@clinica-norte.test",
    phone: "+56 2 2987 6543",
    plan: "Plan V1",
    provisionedOn: "2026-02-02",
    primaryColor: "#2f6b47",
    secondaryColor: "#b7791f",
    logo: null,
    darkLogo: null,
    setupComplete: true,
  },
};

export function defaultPracticeMap(): Record<string, PracticeIdentity> {
  return {
    central: { ...PRACTICE_FIXTURES.central },
    norte: { ...PRACTICE_FIXTURES.norte },
  };
}

const MODULE_DEFINITIONS: Record<string, ModuleDefinition> = {
  overview: {
    id: "overview",
    label: "Resumen",
    group: "practice",
    availability: "available",
    visibility: "visible",
    roles: ["administrator", "professional", "dual"],
  },
  practice_settings: {
    id: "practice_settings",
    label: "Administrador",
    group: "practice",
    availability: "available",
    visibility: "visible",
    roles: ["administrator", "dual"],
  },
  team: {
    id: "team",
    label: "Equipo",
    group: "practice",
    availability: "available",
    visibility: "visible",
    roles: ["administrator", "dual"],
  },
  services: {
    id: "services",
    label: "Tratamientos",
    group: "practice",
    availability: "available",
    visibility: "visible",
    roles: ["administrator", "dual"],
  },
  agenda: {
    id: "agenda",
    label: "Mi agenda",
    group: "clinical",
    availability: "available",
    visibility: "visible",
    roles: ["administrator", "professional", "dual"],
  },
  patients: {
    id: "patients",
    label: "Pacientes",
    group: "clinical",
    availability: "available",
    visibility: "visible",
    roles: ["professional", "dual"],
  },
  clinical: {
    id: "clinical",
    label: "Atenciones",
    group: "clinical",
    availability: "available",
    visibility: "visible",
    roles: ["professional", "dual"],
  },
  programs: {
    id: "programs" as ModuleId,
    label: "Programas",
    group: "clinical",
    availability: "available",
    visibility: "visible",
    roles: ["professional", "dual"],
  },
  reports: {
    id: "reports",
    label: "Reportes",
    group: "future",
    availability: "unavailable",
    visibility: "visible",
    roles: ["administrator", "professional", "dual"],
  },
  messages: {
    id: "messages",
    label: "Mensajes",
    group: "future",
    availability: "unavailable",
    visibility: "visible",
    roles: ["administrator", "professional", "dual"],
  },
  finance: {
    id: "finance",
    label: "Finanzas",
    group: "restricted",
    availability: "unavailable",
    visibility: "hidden",
    roles: [],
  },
  owner_tools: {
    id: "owner_tools",
    label: "Herramientas de plataforma",
    group: "restricted",
    availability: "unavailable",
    visibility: "hidden",
    roles: [],
  },
};

const NAVIGATION_ORDER: ModuleId[] = [
  "overview",
  "agenda",
  "team",
  "services",
  "patients",
  "clinical",
  "programs" as ModuleId,
  "reports",
  "messages",
  "practice_settings",
];

interface FixtureDefinition {
  id: SessionFixtureId;
  label: string;
  username: string;
  password: string;
  session: Omit<MockSession, "expiresAt">;
}

/** Mock sessions live for one hour; the expiry is generated at sign-in time. */
const SESSION_TTL_MS = 60 * 60 * 1000;

function freshSessionExpiry(now: number = Date.now()): string {
  return new Date(now + SESSION_TTL_MS).toISOString();
}

export const SESSION_FIXTURES: FixtureDefinition[] = [
  {
    id: "admin",
    label: "Administrador · Centro Central",
    username: "admin",
    password: "demo-admin",
    session: {
      fixture: "admin",
      token: "mock-token-admin",
      userId: "u-admin",
      username: "admin",
      displayName: "Camila Rojas",
      role: "administrator",
      practiceId: "central",
      practiceIds: ["central"],
    },
  },
  {
    id: "professional",
    label: "Profesional · Centro Central",
    username: "pro",
    password: "demo-pro",
    session: {
      fixture: "professional",
      token: "mock-token-pro",
      userId: "u-pro",
      username: "pro",
      displayName: "Tomás Pérez",
      role: "professional",
      practiceId: "central",
      practiceIds: ["central"],
    },
  },
  {
    id: "dual",
    label: "Doble rol · Centro Central",
    username: "dual",
    password: "demo-dual",
    session: {
      fixture: "dual",
      token: "mock-token-dual",
      userId: "u-dual",
      username: "dual",
      displayName: "Valentina Soto",
      role: "dual",
      practiceId: "central",
      practiceIds: ["central"],
    },
  },
  {
    id: "second_practice",
    label: "Profesional · Clínica Norte",
    username: "norte",
    password: "demo-norte",
    session: {
      fixture: "second_practice",
      token: "mock-token-norte",
      userId: "u-norte",
      username: "norte",
      displayName: "Ignacio Fuentes",
      role: "professional",
      practiceId: "norte",
      practiceIds: ["norte"],
    },
  },
];

export function credentialsFor(fixtureId: SessionFixtureId): {
  username: string;
  password: string;
} | null {
  const fixture = SESSION_FIXTURES.find((item) => item.id === fixtureId);
  return fixture ? { username: fixture.username, password: fixture.password } : null;
}

function forbidden(message: string): AccessDecision {
  return { allowed: false, message };
}

function roleDeniedMessage(module: string): string {
  if (module === "clinical" || module === "programs") {
    return "El rol administrativo no puede acceder al área clínica. Se requiere rol profesional.";
  }
  if (module === "practice_settings" || module === "team" || module === "services") {
    return "Solo el rol administrativo puede gestionar la consulta, su equipo y sus tratamientos.";
  }
  return "Su rol no permite acceder a esta sección.";
}

/**
 * Single source of truth for synthetic permissions. Never call role checks
 * directly from UI components.
 */
export function resolveAccess(
  session: MockSession | null,
  module: ModuleId,
  targetPracticeId?: string,
): AccessDecision {
  if (!session) {
    return forbidden("Inicie sesión para continuar.");
  }

  if (targetPracticeId && !session.practiceIds.includes(targetPracticeId)) {
    return forbidden(
      "No tiene acceso a datos de otra consulta. La sesión está limitada a su consulta asignada.",
    );
  }

  const definition = MODULE_DEFINITIONS[module];

  if (definition.visibility === "hidden") {
    return forbidden("Este módulo no está disponible en esta vista previa.");
  }

  if (!definition.roles.includes(session.role)) {
    return forbidden(roleDeniedMessage(module));
  }

  return {
    allowed: true,
    capability: {
      id: definition.id,
      label: module === "agenda" && session.role !== "professional" ? "Agendas del equipo" : definition.label,
      availability: definition.availability,
    },
  };
}

function capabilityFor(
  session: MockSession,
  module: ModuleId,
  targetPracticeId?: string,
): AdapterResult<ModuleCapability> {
  const decision = resolveAccess(session, module, targetPracticeId);
  if (!decision.allowed) {
    return { status: "forbidden", message: decision.message };
  }
  return { status: "valid", data: decision.capability };
}

function invalid(message: string, field?: string): AdapterResult<never> {
  return field ? { status: "invalid", message, field } : { status: "invalid", message };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateIdentityInput(
  input: IdentitySettingsInput,
): Partial<Record<keyof IdentitySettingsInput, string>> {
  const errors: Partial<Record<keyof IdentitySettingsInput, string>> = {};

  if (input.displayName.trim().length < 2) {
    errors.displayName = "Indique el nombre visible de la consulta.";
  }
  if (!EMAIL.test(input.email.trim())) {
    errors.email = "Ingrese un correo de contacto válido.";
  }
  if (input.phone.trim().length < 6) {
    errors.phone = "Ingrese un teléfono de contacto.";
  }
  if (!isHexColor(input.primaryColor)) {
    errors.primaryColor = "Use un HEX de 6 dígitos, por ejemplo #396c91.";
  }
  if (!isHexColor(input.secondaryColor)) {
    errors.secondaryColor = "Use un HEX de 6 dígitos, por ejemplo #a94f39.";
  }

  return errors;
}

export function forcedAdapterResult<T>(
  state: Exclude<ForcedState, "normal">,
): AdapterResult<T> {
  if (state === "loading") {
    return { status: "loading", message: "Cargando datos sintéticos…" };
  }
  if (state === "error") {
    return {
      status: "error",
      message: "No fue posible cargar la identidad sintética (fallo de adaptador simulado).",
    };
  }
  return {
    status: "forbidden",
    message: "El adaptador sintético denegó la lectura (simulación de permisos).",
  };
}

export function expiredSessionResult(): AdapterResult<MockSession> {
  return {
    status: "expired",
    message:
      "La sesión expiró. Vuelva a iniciar sesión con sus credenciales.",
  };
}

function findByUsername(username: string): FixtureDefinition | undefined {
  const normalized = username.trim().toLowerCase();
  return SESSION_FIXTURES.find((fixture) => fixture.username === normalized);
}

export function createMockIdentityAdapter(): IdentityAdapter {
  return {
    signIn(input: SignInInput): AdapterResult<MockSession> {
      const fixture = findByUsername(input.username);
      if (!fixture || fixture.password !== input.password) {
        return invalid(
          "Usuario o contraseña incorrectos. Revise sus credenciales.",
        );
      }
      return {
        status: "valid",
        data: { ...fixture.session, expiresAt: freshSessionExpiry() },
      };
    },

    restoreSession(
      fixtureId: SessionFixtureId,
      expiresAt: string,
    ): AdapterResult<MockSession> {
      const fixture = SESSION_FIXTURES.find((item) => item.id === fixtureId);
      if (!fixture) {
        return {
          status: "error",
          message: "La sesión guardada ya no existe. Vuelva a iniciar sesión.",
        };
      }
      const expiry = typeof expiresAt === "string" ? Date.parse(expiresAt) : Number.NaN;
      if (!Number.isFinite(expiry) || expiry <= Date.now()) {
        // Never renew silently: a past or malformed expiry is an expired session.
        return expiredSessionResult();
      }
      return { status: "valid", data: { ...fixture.session, expiresAt } };
    },

    listNavigation(session: MockSession): ModuleCapability[] {
      return NAVIGATION_ORDER.flatMap((module) => {
        if (MODULE_DEFINITIONS[module].visibility === "hidden") {
          return [];
        }
        const result = capabilityFor(session, module);
        return result.status === "valid" ? [result.data] : [];
      });
    },

    evaluateCapability(
      session: MockSession,
      module: ModuleId,
      targetPracticeId?: string,
    ): AdapterResult<ModuleCapability> {
      return capabilityFor(session, module, targetPracticeId);
    },

    attemptModule(
      session: MockSession,
      module: ModuleId,
      targetPracticeId?: string,
    ): AdapterResult<ModuleCapability> {
      const result = capabilityFor(session, module, targetPracticeId);
      if (result.status !== "valid") {
        return result;
      }
      if (result.data.availability === "unavailable") {
        return {
          status: "forbidden",
          message: `${result.data.label}: próximamente.`,
        };
      }
      return result;
    },

    loadPractice(session: MockSession, practiceId: string): AdapterResult<PracticeIdentity> {
      const access = resolveAccess(session, "overview", practiceId);
      if (!access.allowed) {
        return { status: "forbidden", message: access.message };
      }
      const practice = PRACTICE_FIXTURES[practiceId];
      if (!practice) {
        return { status: "error", message: "Consulta no encontrada." };
      }
      return { status: "valid", data: { ...practice } };
    },

    savePractice(
      session: MockSession,
      practiceId: string,
      input: IdentitySettingsInput,
    ): AdapterResult<PracticeIdentity> {
      const access = resolveAccess(session, "practice_settings", practiceId);
      if (!access.allowed) {
        return { status: "forbidden", message: access.message };
      }
      const practice = PRACTICE_FIXTURES[practiceId];
      if (!practice) {
        return { status: "error", message: "Consulta no encontrada." };
      }

      const errors = validateIdentityInput(input);
      const firstError = Object.entries(errors)[0];
      if (firstError) {
        return invalid(firstError[1], firstError[0]);
      }

      return {
        status: "valid",
        data: {
          ...practice,
          displayName: input.displayName.trim(),
          description: input.description.trim(),
          email: input.email.trim(),
          phone: input.phone.trim(),
          primaryColor: normalizeHex(input.primaryColor) ?? practice.primaryColor,
          secondaryColor: normalizeHex(input.secondaryColor) ?? practice.secondaryColor,
          logo: input.logo,
          darkLogo: input.darkLogo,
          setupComplete: true,
        },
      };
    },
  };
}
