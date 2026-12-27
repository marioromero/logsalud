import { bookingLimit, type BookingRules, type LeadTime } from "./booking";
import { reactive } from "vue";
import type { MockSession } from "../Shared/identity";
import type { AgendaEvent } from "../../Types";
import type { AgendaSettings } from "../Shared/agenda";
import { DEFAULT_AGENDA_SETTINGS } from "../Shared/agenda";
import { readCatalogState } from "../Catalog/storage";

export type Period = { from: string; to: string; start: number; end: number };
export type Block = Period & { id: number; target: string; author: string; administrative: boolean; reason: string };
export type Permission = "allow" | "deny";
export type Policy = { mode: "all" | "some" | "none"; ids: string[]; overrides: Record<string, Permission> };
type State = {
  general: LeadTime;
  overrides: Map<string, LeadTime>;
  policy: Policy;
  blocks: Block[];
  custom: string[];
  cutoffHours: number;
  startIntervalMinutes: number;
  requireInProgress: boolean;
  bookingMode: AgendaSettings["bookingMode"];
  showPublicPrices: boolean;
  initialDurationMinutes: number;
  initialClinicEnabled: boolean;
  initialHomeEnabled: boolean;
  initialHomeSurchargeClp: number | null;
  initialBasePriceClp: number | null;
};
export const presets = ["Vacaciones", "Licencia médica", "Permiso especial"];
const profileIds: Record<string, string> = {
  "central/u-admin": "pro-camila", "central/u-pro": "pro-tomas", "central/u-dual": "pro-valentina",
  "norte/u-norte": "pro-ignacio",
};
const SETTINGS_STORAGE_KEY = "logsalud.agenda.settings.v1";
const LEGACY_PRICE_FIXTURES = new Set(["central", "norte"]);

export function activeClinicalProfessionals(practice: string) {
  return readCatalogState(practice).professionals.filter((person) => person.active && !person.deleted);
}

export function initialBookingSpecialtyOptions(practice: string) {
  const catalog = readCatalogState(practice);
  const active = catalog.professionals.filter((person) => person.active && !person.deleted);
  if (active.length <= 1) {
    return { specialties: [], professionals: [] };
  }
  const activeSpecialties = (catalog.specialties ?? []).filter((specialty) => specialty.active);
  const professionals = active.filter((person) =>
    (person.specialtyIds ?? []).some((id) =>
      activeSpecialties.some((specialty) => specialty.id === id),
    ),
  );
  const specialties = activeSpecialties.filter((specialty) =>
    professionals.some((person) => (person.specialtyIds ?? []).includes(specialty.id)),
  );
  return { specialties, professionals };
}

export function initialBookingStaffingIssue(practice: string): string {
  const active = activeClinicalProfessionals(practice);
  if (active.length === 0) {
    return "Agrega al menos un profesional activo para usar Fecha y hora.";
  }
  if (active.length === 1) {
    return "";
  }
  const usable = initialBookingSpecialtyOptions(practice);
  if (!usable.specialties.length || !usable.professionals.length) {
    return "Asigna al menos una especialidad activa a un profesional activo para usar Fecha y hora.";
  }
  return "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function defaultSettingsFor(practice: string): AgendaSettings {
  const active = activeClinicalProfessionals(practice).length;
  const explicitLegacyPrices = LEGACY_PRICE_FIXTURES.has(practice) && active > 1;
  return {
    ...DEFAULT_AGENDA_SETTINGS,
    bookingMode: active === 1 ? "initial" : "catalog",
    showPublicPrices: explicitLegacyPrices,
  };
}

function settingsShapeValid(value: unknown): value is AgendaSettings {
  if (!isRecord(value)) return false;
  return (
    (value.bookingMode === "initial" || value.bookingMode === "catalog") &&
    typeof value.showPublicPrices === "boolean" &&
    Number.isSafeInteger(value.cutoffHours) &&
    (value.cutoffHours as number) >= 1 &&
    (value.cutoffHours as number) <= 168 &&
    Number.isSafeInteger(value.startIntervalMinutes) &&
    (value.startIntervalMinutes as number) >= 5 &&
    (value.startIntervalMinutes as number) <= 240 &&
    (value.startIntervalMinutes as number) % 5 === 0 &&
    (value.requireInProgress === undefined || typeof value.requireInProgress === "boolean") &&
    Number.isSafeInteger(value.initialDurationMinutes) &&
    (value.initialDurationMinutes as number) > 0 &&
    typeof value.initialClinicEnabled === "boolean" &&
    typeof value.initialHomeEnabled === "boolean" &&
    (value.initialClinicEnabled || value.initialHomeEnabled) &&
    (value.initialHomeSurchargeClp === null ||
      (Number.isSafeInteger(value.initialHomeSurchargeClp) &&
        (value.initialHomeSurchargeClp as number) >= 0)) &&
    (!value.initialHomeEnabled || value.initialHomeSurchargeClp !== null) &&
    (value.initialBasePriceClp === null ||
      (Number.isSafeInteger(value.initialBasePriceClp) &&
        (value.initialBasePriceClp as number) >= 0))
  );
}

function readStoredSettings(practice: string, fallback: AgendaSettings): AgendaSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.practices)) {
      return fallback;
    }
    const value = parsed.practices[practice];
    return settingsShapeValid(value)
      ? { ...value, requireInProgress: false }
      : fallback;
  } catch {
    return fallback;
  }
}

function writeStoredSettings(practice: string, value: AgendaSettings): void {
  try {
    let practices: Record<string, unknown> = {};
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (isRecord(parsed) && parsed.version === 1 && isRecord(parsed.practices)) {
        practices = { ...parsed.practices };
      }
    }
    practices[practice] = { ...value };
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ version: 1, practices }));
  } catch {
    // The synthetic preview still works in memory if storage is unavailable.
  }
}

// Shared only across role changes in this preview; saved settings also persist reload.
const practices = new Map<string, State>();
let sequence = 0;

function stateFor(practice: string): State {
  if (!practices.has(practice)) {
    const settings = readStoredSettings(practice, defaultSettingsFor(practice));
    practices.set(
      practice,
      reactive<State>({
        general: { amount: 60, unit: "days" },
        overrides: new Map(),
        policy: { mode: "all", ids: [], overrides: {} },
        blocks: [],
        custom: [],
        cutoffHours: settings.cutoffHours,
        startIntervalMinutes: settings.startIntervalMinutes,
        requireInProgress: false,
        bookingMode: settings.bookingMode,
        showPublicPrices: settings.showPublicPrices,
        initialDurationMinutes: settings.initialDurationMinutes,
        initialClinicEnabled: settings.initialClinicEnabled,
        initialHomeEnabled: settings.initialHomeEnabled,
        initialHomeSurchargeClp: settings.initialHomeSurchargeClp,
        initialBasePriceClp: settings.initialBasePriceClp,
      }),
    );
  }
  return practices.get(practice)!;
}

function settingsFromState(state: State): AgendaSettings {
  return {
    cutoffHours: state.cutoffHours,
    startIntervalMinutes: state.startIntervalMinutes,
    requireInProgress: false,
    bookingMode: state.bookingMode,
    showPublicPrices: state.showPublicPrices,
    initialDurationMinutes: state.initialDurationMinutes,
    initialClinicEnabled: state.initialClinicEnabled,
    initialHomeEnabled: state.initialHomeEnabled,
    initialHomeSurchargeClp: state.initialHomeSurchargeClp,
    initialBasePriceClp: state.initialBasePriceClp,
  };
}

/** Public-safe practice settings; no block reasons or patient data live here. */
export function agendaSettingsFor(practice: string): AgendaSettings {
  return settingsFromState(stateFor(practice));
}

export interface AgendaSettingsValidation {
  ok: boolean;
  field?: string;
  message?: string;
  data?: AgendaSettings;
}

export function validateAgendaSettings(
  practice: string,
  next: AgendaSettings,
): AgendaSettingsValidation {
  const cutoffValid =
    Number.isSafeInteger(next.cutoffHours) && next.cutoffHours >= 1 && next.cutoffHours <= 168;
  const intervalValid =
    Number.isSafeInteger(next.startIntervalMinutes) &&
    next.startIntervalMinutes >= 5 &&
    next.startIntervalMinutes <= 240 &&
    next.startIntervalMinutes % 5 === 0;
  if (!cutoffValid || !intervalValid) {
    return {
      ok: false,
      field: "schedule",
      message:
        "Revisa los valores: anticipación entre 1 y 168 horas e intervalo entre 5 y 240 minutos en pasos de 5.",
    };
  }
  if (next.bookingMode !== "initial" && next.bookingMode !== "catalog") {
    return { ok: false, field: "bookingMode", message: "Selecciona una forma de reserva." };
  }
  if (next.bookingMode === "initial") {
    const staffingIssue = initialBookingStaffingIssue(practice);
    if (staffingIssue) {
      return {
        ok: false,
        field: "bookingMode",
        message: staffingIssue,
      };
    }
  }
  if (typeof next.showPublicPrices !== "boolean") {
    return {
      ok: false,
      field: "showPublicPrices",
      message: "Selecciona si se muestran los precios públicos.",
    };
  }
  if (!Number.isSafeInteger(next.initialDurationMinutes) || next.initialDurationMinutes <= 0) {
    return {
      ok: false,
      field: "initialDurationMinutes",
      message: "Ingresa una duración en minutos entera y mayor que 0.",
    };
  }
  if (!next.initialClinicEnabled && !next.initialHomeEnabled) {
    return {
      ok: false,
      field: "initialModalities",
      message: "Selecciona al menos una modalidad.",
    };
  }
  if (
    next.initialHomeEnabled &&
    (next.initialHomeSurchargeClp === null ||
      !Number.isSafeInteger(next.initialHomeSurchargeClp) ||
      next.initialHomeSurchargeClp < 0)
  ) {
    return {
      ok: false,
      field: "initialHomeSurchargeClp",
      message: "Ingresa el recargo a domicilio en CLP (entero mayor o igual a 0).",
    };
  }
  if (
    next.initialHomeSurchargeClp !== null &&
    (!Number.isSafeInteger(next.initialHomeSurchargeClp) || next.initialHomeSurchargeClp < 0)
  ) {
    return {
      ok: false,
      field: "initialHomeSurchargeClp",
      message: "Ingresa el recargo a domicilio en CLP (entero mayor o igual a 0).",
    };
  }
  if (
    next.initialBasePriceClp !== null &&
    (!Number.isSafeInteger(next.initialBasePriceClp) || next.initialBasePriceClp < 0)
  ) {
    return {
      ok: false,
      field: "initialBasePriceClp",
      message: "Ingresa un precio de consulta en CLP válido (entero mayor o igual a 0).",
    };
  }
  const data: AgendaSettings = {
    ...DEFAULT_AGENDA_SETTINGS,
    ...next,
    requireInProgress: false,
    showPublicPrices: Boolean(next.showPublicPrices),
    initialClinicEnabled: Boolean(next.initialClinicEnabled),
    initialHomeEnabled: Boolean(next.initialHomeEnabled),
    initialHomeSurchargeClp: next.initialHomeEnabled ? next.initialHomeSurchargeClp : null,
    initialBasePriceClp: next.initialBasePriceClp,
  };
  return { ok: true, data };
}

/** Effective booking horizon for a professional regardless of viewer role. */
export function effectiveBookingRules(practice: string, target: string): BookingRules {
  const state = stateFor(practice);
  const override = state.overrides.get(target);
  return {
    general: { ...state.general },
    individual: override ? { ...override } : null,
  };
}

/** Public-safe unavailable periods: reasons are intentionally stripped. */
export function unavailablePeriodsFor(practice: string, target: string): Period[] {
  const state = stateFor(practice);
  return state.blocks
    .filter((block) => block.target === target)
    .map((block) => ({
      from: block.from,
      to: block.to,
      start: block.start,
      end: block.end,
    }));
}
export function ownProfile(session: MockSession) {
  return profileIds[session.practiceId + "/" + session.userId];
}

export function team(practice: string) {
  return readCatalogState(practice).professionals.filter(p => !p.deleted);
}

export function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function time(n: number) {
  return String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");
}
export function minutes(value: string) {
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + minute;
}
export function contains(p: Period, day: string) {
  return p.from <= day && day <= p.to;
}
export function overlaps(a: Period, b: Period) {
  return a.from <= b.to && b.from <= a.to && a.start < b.end && b.start < a.end;
}
export function conflicts(p: Period, events: AgendaEvent[]) {
  return events.filter(e => e.state === "busy" && contains(p, e.date) &&
    minutes(e.start) < p.end && minutes(e.start) + e.duration > p.start);
}
export function describe(p: Period) {
  const label = (key: string) => key.split("-").reverse().join("/");
  const dates = p.from === p.to ? label(p.from) : label(p.from) + " al " + label(p.to);
  return dates + " · " + (p.start === 0 && p.end === 1440 ? "Todo el día" :
    time(p.start) + "–" + time(p.end) + (p.from === p.to ? "" : " cada día"));
}
export function agendaAccess(session: MockSession, practice: string) {
  const scoped = session.practiceId === practice && session.practiceIds.includes(practice);
  const admin = scoped && (session.role === "administrator" || session.role === "dual");
  if (!scoped) throw new Error("Consulta no disponible");
  const state = stateFor(practice);
  const own = ownProfile(session);
  function bookingRules(target: string): BookingRules {
    const rule = admin || target === own ? state.overrides.get(target) : undefined;
    return { general: { ...state.general }, individual: rule ? { ...rule } : null };
  }
  function generalRule(): LeadTime {
    return { ...state.general };
  }
  function saveGeneralRules(rule: LeadTime, today: string) {
    if (!admin || !bookingLimit(today, rule)) return false;
    state.general = { ...rule };
    return true;
  }
  function saveIndividualRules(target: string, rule: LeadTime | null, today: string) {
    if (!admin || !team(practice).some(p => p.id === target)) return false;
    if (rule && !bookingLimit(today, rule)) return false;
    if (rule) state.overrides.set(target, { ...rule });
    else state.overrides.delete(target);
    return true;
  }
  function saveRules(target: string, rules: BookingRules, today: string) {
    if (!admin || !team(practice).some(p => p.id === target)) return false;
    if (!bookingLimit(today, rules.general) || (rules.individual && !bookingLimit(today, rules.individual))) return false;
    state.general = { ...rules.general };
    saveIndividualRules(target, rules.individual, today);
    return true;
  }
  function permission(target: string): Permission | "inherit" {
    return state.policy.overrides[target] ?? "inherit";
  }
  function setPermission(target: string, value: Permission | "inherit") {
    if (!admin || !team(practice).some(p => p.id === target)) return false;
    if (value === "inherit") delete state.policy.overrides[target];
    else state.policy.overrides[target] = value;
    return true;
  }
  function allowed(target: string) {
    if (admin) return true;
    if (session.role !== "professional" || !own || own !== target) return false;
    const override = state.policy.overrides[target];
    if (override) return override === "allow";
    return state.policy.mode === "all" || (state.policy.mode === "some" && state.policy.ids.includes(target));
  }
  function update(policy: Policy) {
    if (!admin) return;
    const people = team(practice);
    const overrides: Record<string, Permission> = {};
    for (const [id, value] of Object.entries(policy.overrides ?? {})) {
      if (people.some(p => p.id === id)) overrides[id] = value;
    }
    state.policy = {
      mode: policy.mode,
      ids: policy.ids.filter(id => people.some(p => p.id === id)),
      overrides,
    };
  }
  function blocks(target: string) {
    if (!admin && (!own || target !== own)) return [];
    return state.blocks.filter(b => b.target === target);
  }
  function check(target: string, p: Period, reason: string) {
    if (!allowed(target)) return "No tienes permiso para bloquear esta agenda.";
    if (!p.from || !p.to || p.from > p.to || !(p.start >= 0 && p.start < p.end && p.end <= 1440))
      return "Revisa las fechas y las horas del período.";
    if (!admin && presets.some(label => normalize(label) === normalize(reason)))
      return "Este motivo está reservado a la administración. Escribe otro o deja el campo vacío.";
    if (blocks(target).some(b => overlaps(b, p))) return "Ya hay un bloqueo en ese período. Ajusta el rango o libera el anterior.";
    return "";
  }
  function add(target: string, p: Period, reason: string, events: AgendaEvent[], accepted: boolean) {
    const error = check(target, p, reason);
    if (error) return error;
    if (!team(practice).some(person => person.id === target)) return "Este profesional ya no pertenece a la consulta.";
    if (conflicts(p, events).length && !accepted) return "Confirma que mantendrás las citas existentes.";
    const options = [...presets, ...state.custom];
    const match = options.find(label => normalize(label) === normalize(reason));
    if (admin && reason.trim() && !match) state.custom.push(reason.trim());
    state.blocks.push({ ...p, id: ++sequence, target, author: session.userId, administrative: admin,
      reason: admin && match ? match : reason.trim() });
    return "";
  }
  function removable(b: Block) {
    return admin || (allowed(b.target) && !b.administrative && b.author === session.userId);
  }
  function remove(id: number) {
    const index = state.blocks.findIndex(b => b.id === id);
    if (index >= 0 && removable(state.blocks[index])) state.blocks.splice(index, 1);
  }
  function settings(): AgendaSettings {
    return settingsFromState(state);
  }
  function saveSettings(next: AgendaSettings): AgendaSettingsValidation {
    if (!admin) {
      return { ok: false, field: "permission", message: "Solo administración puede guardar estos ajustes." };
    }
    const validated = validateAgendaSettings(practice, next);
    if (!validated.ok) return validated;
    const data = validated.data!;
    state.cutoffHours = data.cutoffHours;
    state.startIntervalMinutes = data.startIntervalMinutes;
    state.requireInProgress = false;
    state.bookingMode = data.bookingMode;
    state.showPublicPrices = data.showPublicPrices;
    state.initialDurationMinutes = data.initialDurationMinutes;
    state.initialClinicEnabled = data.initialClinicEnabled;
    state.initialHomeEnabled = data.initialHomeEnabled;
    state.initialHomeSurchargeClp = data.initialHomeSurchargeClp;
    state.initialBasePriceClp = data.initialBasePriceClp;
    writeStoredSettings(practice, data);
    return { ok: true, data: { ...data } };
  }
  return { admin, own, bookingRules, generalRule, saveGeneralRules, saveIndividualRules, saveRules,
    allowed, permission, setPermission, blocks, update, check, add, removable, remove, settings, saveSettings,
    policy: (): Policy => ({ mode: state.policy.mode, ids: [...state.policy.ids], overrides: { ...state.policy.overrides } }),
    reasons: () => admin ? [...presets, ...state.custom] : [] };
}
