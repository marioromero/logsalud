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
};
export const presets = ["Vacaciones", "Licencia médica", "Permiso especial"];
const profileIds: Record<string, string> = {
  "central/u-admin": "pro-camila", "central/u-pro": "pro-tomas", "central/u-dual": "pro-valentina",
  "norte/u-norte": "pro-ignacio",
};

// Shared only across role changes in this preview. No persistence or remote calls.
const practices = new Map<string, State>();
let sequence = 0;

function stateFor(practice: string): State {
  if (!practices.has(practice)) {
    practices.set(
      practice,
      reactive<State>({
        general: { amount: 60, unit: "days" },
        overrides: new Map(),
        policy: { mode: "all", ids: [], overrides: {} },
        blocks: [],
        custom: [],
        cutoffHours: DEFAULT_AGENDA_SETTINGS.cutoffHours,
        startIntervalMinutes: DEFAULT_AGENDA_SETTINGS.startIntervalMinutes,
        requireInProgress: DEFAULT_AGENDA_SETTINGS.requireInProgress,
      }),
    );
  }
  return practices.get(practice)!;
}

/** Public-safe practice settings; no block reasons or patient data live here. */
export function agendaSettingsFor(practice: string): AgendaSettings {
  const state = stateFor(practice);
  return {
    cutoffHours: state.cutoffHours,
    startIntervalMinutes: state.startIntervalMinutes,
    requireInProgress: state.requireInProgress,
  };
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
    return {
      cutoffHours: state.cutoffHours,
      startIntervalMinutes: state.startIntervalMinutes,
      requireInProgress: state.requireInProgress,
    };
  }
  function saveSettings(next: AgendaSettings): boolean {
    if (!admin) return false;
    const cutoffValid =
      Number.isSafeInteger(next.cutoffHours) && next.cutoffHours >= 1 && next.cutoffHours <= 168;
    const intervalValid =
      Number.isSafeInteger(next.startIntervalMinutes) &&
      next.startIntervalMinutes >= 5 &&
      next.startIntervalMinutes <= 240 &&
      next.startIntervalMinutes % 5 === 0;
    if (!cutoffValid || !intervalValid) return false;
    state.cutoffHours = next.cutoffHours;
    state.startIntervalMinutes = next.startIntervalMinutes;
    state.requireInProgress = Boolean(next.requireInProgress);
    return true;
  }
  return { admin, own, bookingRules, generalRule, saveGeneralRules, saveIndividualRules, saveRules,
    allowed, permission, setPermission, blocks, update, check, add, removable, remove, settings, saveSettings,
    policy: (): Policy => ({ mode: state.policy.mode, ids: [...state.policy.ids], overrides: { ...state.policy.overrides } }),
    reasons: () => admin ? [...presets, ...state.custom] : [] };
}
