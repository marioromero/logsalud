import type { AdapterResult } from "../Shared/identity";
import type {
  Appointment,
  AvailabilityRequest,
  AvailableSlot,
  BookingQuote,
  BookingQuoteInput,
} from "../Shared/agenda";
import { isValidDateKey, isValidTime } from "../Shared/agenda";
import type {
  Professional,
  Specialty,
  Treatment,
  TreatmentVariant,
  TreatmentVariantConfig,
} from "../Shared/catalog";
import {
  TREATMENT_VARIANTS,
  isEligible,
  isSpecialtyEligible,
  professionalSpecialtyIds,
  sortSpanishByName,
} from "../Shared/catalog";
import { readCatalogState } from "../Catalog/storage";
import { dateKey } from "../../Data/agenda";
import {
  activeClinicalProfessionals,
  agendaSettingsFor,
  effectiveBookingRules,
  initialBookingSpecialtyOptions,
  initialBookingStaffingIssue,
  minutes,
  time,
  unavailablePeriodsFor,
} from "./blocks";
import { bookingLimit } from "./booking";
import { scheduleFor } from "./schedule";
import { rangesFor, readWeek } from "./weekly";

const OUTSIDE_SECTOR = "outside";
const OUTSIDE_MESSAGE =
  "La dirección o el sector están fuera de la cobertura. Contacte a la consulta; no se generó una reserva válida.";

function invalid<T = never>(message: string, field?: string): AdapterResult<T> {
  return field
    ? ({ status: "invalid", message, field } as AdapterResult<T>)
    : ({ status: "invalid", message } as AdapterResult<T>);
}

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value > 0;
}

function isNonNegativeInteger(value: number): boolean {
  return Number.isInteger(value) && value >= 0;
}

export interface InitialBookingSetup {
  requiresSelection: boolean;
  professional?: Professional;
  professionals: Professional[];
  specialties: Specialty[];
  durationMinutes: number;
  modalities: TreatmentVariant[];
  homeSurchargeClp: number | null;
  basePriceClp: number | null;
  showPublicPrices: boolean;
}

export interface InitialPublicSpecialty {
  id: string;
  name: string;
}

export interface InitialPublicProfessional {
  id: string;
  name: string;
  specialtyIds: string[];
}

export interface PublicBookingConfiguration {
  mode: "initial" | "catalog";
  showPublicPrices: boolean;
  available: boolean;
  requiresSelection: boolean;
  professionalId?: string;
  professionalName?: string;
  specialties: InitialPublicSpecialty[];
  professionals: InitialPublicProfessional[];
  durationMinutes?: number;
  modalities: TreatmentVariant[];
  homeSurchargeClp?: number | null;
  basePriceClp?: number | null;
}

/** Validate specialty + professional selection for public multi initial booking. */
export function resolveInitialSelection(
  practiceId: string,
  specialtyId: string | undefined,
  professionalId: string,
): AdapterResult<{
  setup: InitialBookingSetup;
  professional: Professional;
  specialty?: Specialty;
}> {
  const setupResult = initialBookingSetup(practiceId);
  if (setupResult.status !== "valid") {
    return setupResult;
  }
  const setup = setupResult.data;
  if (!setup.requiresSelection) {
    if (specialtyId) {
      return invalid("La especialidad seleccionada ya no está disponible.", "specialtyId");
    }
    if (professionalId !== setup.professional?.id) {
      return invalid("El profesional seleccionado ya no está disponible.", "professionalId");
    }
    return {
      status: "valid",
      data: { setup, professional: setup.professional! },
    };
  }
  const catalog = readCatalogState(practiceId);
  const specialtyIdValue = (specialtyId ?? "").trim();
  if (!specialtyIdValue) {
    return invalid("Selecciona una especialidad.", "specialtyId");
  }
  if (!isSpecialtyEligible(catalog, specialtyIdValue, professionalId)) {
    return invalid(
      "La especialidad o el profesional seleccionados ya no están disponibles.",
      "professionalId",
    );
  }
  const professional = catalog.professionals.find(
    (item) => item.id === professionalId && item.active && !item.deleted,
  )!;
  const specialty = (catalog.specialties ?? []).find(
    (item) => item.id === specialtyIdValue && item.active,
  )!;
  return { status: "valid", data: { setup, professional, specialty } };
}

export function initialBookingSetup(practiceId: string): AdapterResult<InitialBookingSetup> {
  const settings = agendaSettingsFor(practiceId);
  if (settings.bookingMode !== "initial") {
    return invalid("La reserva inicial no está habilitada.");
  }
  const staffingIssue = initialBookingStaffingIssue(practiceId);
  if (staffingIssue) {
    return invalid(staffingIssue);
  }
  const active = activeClinicalProfessionals(practiceId);
  if (!isPositiveInteger(settings.initialDurationMinutes)) {
    return invalid("La duración predeterminada de la consulta es inválida.");
  }
  const modalities = TREATMENT_VARIANTS.filter((item) =>
    item === "clinic" ? settings.initialClinicEnabled : settings.initialHomeEnabled,
  );
  if (!modalities.length) {
    return invalid("Selecciona al menos una modalidad para la reserva inicial.");
  }
  if (
    settings.initialHomeEnabled &&
    (!isNonNegativeInteger(settings.initialHomeSurchargeClp ?? Number.NaN) ||
      settings.initialHomeSurchargeClp === null)
  ) {
    return invalid("Configure el recargo a domicilio de la reserva inicial.");
  }
  if (
    settings.initialBasePriceClp !== null &&
    !isNonNegativeInteger(settings.initialBasePriceClp)
  ) {
    return invalid("Configure un precio de consulta válido para la reserva inicial.");
  }
  const requiresSelection = active.length > 1;
  const options = requiresSelection
    ? initialBookingSpecialtyOptions(practiceId)
    : { specialties: [], professionals: [] };
  const specialties = sortSpanishByName(options.specialties);
  const professionals = requiresSelection
    ? sortSpanishByName(options.professionals)
    : [active[0]!];
  return {
    status: "valid",
    data: {
      requiresSelection,
      ...(requiresSelection ? {} : { professional: active[0]! }),
      professionals,
      specialties,
      durationMinutes: settings.initialDurationMinutes,
      modalities,
      homeSurchargeClp: settings.initialHomeSurchargeClp,
      basePriceClp: settings.initialBasePriceClp,
      showPublicPrices: settings.showPublicPrices,
    },
  };
}

export function publicBookingConfiguration(practiceId: string): PublicBookingConfiguration {
  const settings = agendaSettingsFor(practiceId);
  if (settings.bookingMode !== "initial") {
    return {
      mode: "catalog",
      showPublicPrices: settings.showPublicPrices,
      available: true,
      requiresSelection: false,
      specialties: [],
      professionals: [],
      modalities: [],
    };
  }
  const setup = initialBookingSetup(practiceId);
  if (setup.status !== "valid") {
    return {
      mode: "initial",
      showPublicPrices: settings.showPublicPrices,
      available: false,
      requiresSelection: false,
      specialties: [],
      professionals: [],
      modalities: [],
    };
  }
  const includePublicBase =
    setup.data.showPublicPrices &&
    setup.data.basePriceClp !== null &&
    setup.data.basePriceClp !== undefined;
  const activeSpecialtyIds = new Set(setup.data.specialties.map((specialty) => specialty.id));
  const publicProfessionals: InitialPublicProfessional[] = setup.data.requiresSelection
    ? setup.data.professionals.map((professional) => ({
        id: professional.id,
        name: professional.name,
        specialtyIds: professionalSpecialtyIds(professional).filter((id) =>
          activeSpecialtyIds.has(id),
        ),
      }))
    : [];
  return {
    mode: "initial",
    showPublicPrices: setup.data.showPublicPrices,
    available: true,
    requiresSelection: setup.data.requiresSelection,
    ...(setup.data.requiresSelection
      ? {}
      : {
          professionalId: setup.data.professional?.id,
          professionalName: setup.data.professional?.name,
        }),
    specialties: setup.data.requiresSelection
      ? setup.data.specialties.map((specialty) => ({
          id: specialty.id,
          name: specialty.name,
        }))
      : [],
    professionals: publicProfessionals,
    durationMinutes: setup.data.durationMinutes,
    modalities: setup.data.modalities,
    ...(setup.data.modalities.includes("home") &&
    setup.data.homeSurchargeClp !== null &&
    setup.data.homeSurchargeClp !== undefined
      ? { homeSurchargeClp: setup.data.homeSurchargeClp }
      : {}),
    ...(includePublicBase ? { basePriceClp: setup.data.basePriceClp! } : {}),
  };
}

export interface EligibleSelection {
  treatment: Treatment;
  professional: Professional;
  config: TreatmentVariantConfig;
  durationMinutes: number;
}

export interface EligibleItemSelection {
  treatment: Treatment;
  config: TreatmentVariantConfig;
  durationMinutes: number;
  catalogPriceClp: number;
}

export interface EligibleItemsSelection {
  professional: Professional;
  items: EligibleItemSelection[];
  durationMinutes: number;
  catalogSubtotalClp: number;
}

/** Validate distinct treatments + common modality + active professional eligibility. */
export function eligibleSelections(
  practiceId: string,
  treatmentIds: string[],
  variant: TreatmentVariant,
  professionalId: string,
): AdapterResult<EligibleItemsSelection> {
  const catalog = readCatalogState(practiceId);
  const ids = treatmentIds.filter(Boolean);
  if (!ids.length) {
    return invalid("Seleccione al menos un tratamiento.", "items");
  }
  if (new Set(ids).size !== ids.length) {
    return invalid("Seleccione tratamientos distintos.", "items");
  }
  const professional = catalog.professionals.find((item) => item.id === professionalId);
  if (!professional) {
    return invalid(
      "El tratamiento, la modalidad o el profesional seleccionados no están elegibles.",
    );
  }
  const items: EligibleItemSelection[] = [];
  for (const treatmentId of ids) {
    if (!isEligible(catalog, treatmentId, professionalId, variant)) {
      return invalid(
        "El tratamiento, la modalidad o el profesional seleccionados no están elegibles.",
      );
    }
    const treatment = catalog.treatments.find((item) => item.id === treatmentId)!;
    const config = treatment[variant];
    if (!isPositiveInteger(config.durationMinutes) || !isNonNegativeInteger(config.priceClp)) {
      return {
        status: "error",
        message: "La configuración de precio o duración del tratamiento es inválida.",
      };
    }
    items.push({
      treatment,
      config,
      durationMinutes: config.durationMinutes,
      catalogPriceClp: config.priceClp,
    });
  }
  return {
    status: "valid",
    data: {
      professional,
      items,
      durationMinutes: items.reduce((total, item) => total + item.durationMinutes, 0),
      catalogSubtotalClp: items.reduce((total, item) => total + item.catalogPriceClp, 0),
    },
  };
}

/** Validate that treatment + enabled modality + active professional are assigned. */
export function eligibleSelection(
  practiceId: string,
  treatmentId: string,
  variant: TreatmentVariant,
  professionalId: string,
  durationOverride?: number,
): AdapterResult<EligibleSelection> {
  const selected = eligibleSelections(practiceId, [treatmentId], variant, professionalId);
  if (selected.status !== "valid") {
    return selected;
  }
  if (durationOverride !== undefined && !isPositiveInteger(durationOverride)) {
    return {
      status: "error",
      message: "La configuración de precio o duración del tratamiento es inválida.",
    };
  }
  const item = selected.data.items[0]!;
  return {
    status: "valid",
    data: {
      treatment: item.treatment,
      professional: selected.data.professional,
      config: item.config,
      durationMinutes: durationOverride ?? item.durationMinutes,
    },
  };
}

export interface HomeCharges {
  address: string;
  sectorId: string | null;
  sectorDescription: string | null;
  surchargeClp: number;
  coverageConfirmed: boolean;
}

export function resolveHomeCharges(
  practiceId: string,
  variant: TreatmentVariant,
  sectorIdValue: string,
  addressValue: string,
  coverageConfirmedValue: boolean,
): AdapterResult<HomeCharges> {
  const address = variant === "home" ? addressValue.trim() : "";
  let sectorId: string | null = null;
  let sectorDescription: string | null = null;
  let surchargeClp = 0;
  let coverageConfirmed = false;
  if (variant === "home") {
    if (address.length < 5) {
      return invalid("Ingrese la dirección para la atención a domicilio.", "address");
    }
    if (!coverageConfirmedValue) {
      return invalid(
        "Confirme que la dirección está dentro de la cobertura a domicilio.",
        "coverage",
      );
    }
    coverageConfirmed = true;
    const sectors = readCatalogState(practiceId).homeCoverage.sectors;
    if (sectorIdValue === OUTSIDE_SECTOR) {
      return invalid(OUTSIDE_MESSAGE, "sector");
    }
    if (sectors.length > 0) {
      if (!sectorIdValue) {
        return invalid("Seleccione un sector de cobertura.", "sector");
      }
      const sector = sectors.find((item) => item.id === sectorIdValue) ?? null;
      if (!sector) {
        return invalid(OUTSIDE_MESSAGE, "sector");
      }
      sectorId = sector.id;
      sectorDescription = sector.description;
      surchargeClp = sector.surchargeClp;
    }
  }
  return {
    status: "valid",
    data: { address, sectorId, sectorDescription, surchargeClp, coverageConfirmed },
  };
}

function computeInitialQuote(
  practiceId: string,
  input: BookingQuoteInput,
): AdapterResult<BookingQuote> {
  const resolvedSelection = resolveInitialSelection(
    practiceId,
    input.specialtyId,
    input.professionalId,
  );
  if (resolvedSelection.status !== "valid") {
    return resolvedSelection;
  }
  const { setup, professional, specialty } = resolvedSelection.data;
  if (!setup.modalities.includes(input.variant)) {
    return invalid("La modalidad seleccionada no está disponible.");
  }
  let address = "";
  let sectorId: string | null = null;
  let sectorDescription: string | null = null;
  let coverageConfirmed = true;
  if (input.variant === "home") {
    const resolved = resolveHomeCharges(
      practiceId,
      "home",
      input.sectorId,
      input.address,
      input.coverageConfirmed,
    );
    if (resolved.status !== "valid") {
      return resolved;
    }
    address = resolved.data.address;
    sectorId = resolved.data.sectorId;
    sectorDescription = resolved.data.sectorDescription;
    coverageConfirmed = resolved.data.coverageConfirmed;
  }
  const surchargeClp = input.variant === "home" ? (setup.homeSurchargeClp ?? 0) : 0;
  const baseClp = setup.basePriceClp;
  return {
    status: "valid",
    data: {
      kind: "initial",
      ...(specialty
        ? { specialtyId: specialty.id, specialtyName: specialty.name }
        : {}),
      variant: input.variant,
      professionalId: professional.id,
      professionalName: professional.name,
      sectorId,
      sectorDescription,
      address,
      coverageConfirmed,
      baseClp,
      subtotalClp: baseClp,
      catalogSubtotalClp: null,
      adjustmentClp: 0,
      surchargeClp,
      totalClp: baseClp === null ? null : baseClp + surchargeClp,
      durationMinutes: setup.durationMinutes,
      items: [],
    },
  };
}

/** Price/duration quote for one or more compatible treatments or initial mode. */
export function computeBookingQuote(
  practiceId: string,
  input: BookingQuoteInput,
): AdapterResult<BookingQuote> {
  if (input.kind === "initial") {
    return computeInitialQuote(practiceId, input);
  }
  const ids = input.items?.length
    ? input.items.map((item) => item.treatmentId)
    : [input.treatmentId ?? ""];
  const resolvedSelected = eligibleSelections(
    practiceId,
    ids,
    input.variant,
    input.professionalId,
  );
  if (resolvedSelected.status !== "valid") {
    return resolvedSelected;
  }
  const selection = resolvedSelected.data;
  const charges = resolveHomeCharges(
    practiceId,
    input.variant,
    input.sectorId,
    input.address,
    input.coverageConfirmed,
  );
  if (charges.status !== "valid") {
    return charges;
  }
  const items = selection.items.map((item) => ({
    treatmentId: item.treatment.id,
    treatmentName: item.treatment.name,
    variant: input.variant,
    durationMinutes: item.durationMinutes,
    catalogPriceClp: item.catalogPriceClp,
    agreedPriceClp: item.catalogPriceClp,
    adjustmentClp: 0,
  }));
  const subtotalClp = selection.catalogSubtotalClp;
  return {
    status: "valid",
    data: {
      kind: "catalog",
      treatmentId: items[0]!.treatmentId,
      treatmentName: items[0]!.treatmentName,
      variant: input.variant,
      professionalId: selection.professional.id,
      professionalName: selection.professional.name,
      sectorId: charges.data.sectorId,
      sectorDescription: charges.data.sectorDescription,
      address: charges.data.address,
      coverageConfirmed: charges.data.coverageConfirmed,
      baseClp: subtotalClp,
      subtotalClp,
      catalogSubtotalClp: subtotalClp,
      adjustmentClp: 0,
      surchargeClp: charges.data.surchargeClp,
      totalClp: subtotalClp + charges.data.surchargeClp,
      durationMinutes: selection.durationMinutes,
      items,
    },
  };
}

export function bookingHorizon(practiceId: string, professionalId: string, today: string): string {
  const rules = effectiveBookingRules(practiceId, professionalId);
  return bookingLimit(today, rules.individual ?? rules.general);
}

function mergeRanges(ranges: { start: number; end: number }[]): { start: number; end: number }[] {
  const merged: { start: number; end: number }[] = [];
  for (const range of [...ranges].sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1);
    if (last && range.start <= last.end) {
      last.end = Math.max(last.end, range.end);
    } else {
      merged.push({ start: range.start, end: range.end });
    }
  }
  return merged;
}

function occupiedRanges(
  practiceId: string,
  request: AvailabilityRequest,
  appointments: readonly Appointment[],
  now: Date,
): { start: number; end: number }[] {
  const occupied: { start: number; end: number }[] = [];
  for (const block of unavailablePeriodsFor(practiceId, request.professionalId)) {
    if (block.from <= request.date && request.date <= block.to) {
      occupied.push({ start: block.start, end: block.end });
    }
  }
  for (const event of scheduleFor(practiceId, request.professionalId, now)) {
    if (
      event.date === request.date &&
      (event.state === "busy" || event.state === "blocked")
    ) {
      const start = minutes(event.start);
      occupied.push({ start, end: start + event.duration });
    }
  }
  for (const appointment of appointments) {
    if (
      appointment.practiceId !== practiceId ||
      appointment.professionalId !== request.professionalId ||
      appointment.id === request.excludeAppointmentId ||
      appointment.status === "CANCELLED" ||
      appointment.status === "NO_SHOW" ||
      appointment.date !== request.date
    ) {
      continue;
    }
    const start = minutes(appointment.start);
    occupied.push({ start, end: start + appointment.price.durationMinutes });
  }
  return occupied;
}

function resolveAvailabilityDuration(
  practiceId: string,
  request: AvailabilityRequest,
  appointments: readonly Appointment[],
): AdapterResult<number> {
  if (request.kind === "initial") {
    if (!isValidDateKey(request.date)) {
      return invalid("Seleccione una fecha válida.");
    }
    if (request.variant !== "clinic" && request.variant !== "home") {
      return invalid("Seleccione una modalidad válida.");
    }
    const catalog = readCatalogState(practiceId);
    const professional = catalog.professionals.find(
      (item) => item.id === request.professionalId && item.active && !item.deleted,
    );
    if (!professional) {
      return invalid("Seleccione un profesional activo de la consulta.");
    }
    const existing = request.excludeAppointmentId
      ? appointments.find(
          (item) =>
            item.practiceId === practiceId &&
            item.id === request.excludeAppointmentId &&
            (item.kind ?? "catalog") === "initial",
        )
      : undefined;
    if (existing) {
      const duration = request.durationMinutes ?? existing.price.durationMinutes;
      if (!isPositiveInteger(duration)) {
        return {
          status: "error",
          message: "La configuración de duración de la reserva inicial es inválida.",
        };
      }
      return { status: "valid", data: duration };
    }
    const selected = resolveInitialSelection(
      practiceId,
      request.specialtyId,
      request.professionalId,
    );
    if (selected.status !== "valid") {
      return selected;
    }
    if (!selected.data.setup.modalities.includes(request.variant)) {
      return invalid("La modalidad seleccionada no está disponible.");
    }
    const duration = request.durationMinutes ?? selected.data.setup.durationMinutes;
    if (!isPositiveInteger(duration)) {
      return {
        status: "error",
        message: "La configuración de duración de la reserva inicial es inválida.",
      };
    }
    return { status: "valid", data: duration };
  }
  const ids = request.items?.length
    ? request.items.map((item) => item.treatmentId)
    : [request.treatmentId ?? ""];
  const selected = eligibleSelections(
    practiceId,
    ids,
    request.variant,
    request.professionalId,
  );
  if (selected.status !== "valid") {
    return selected;
  }
  if (
    request.durationMinutes !== undefined &&
    !isPositiveInteger(request.durationMinutes)
  ) {
    return {
      status: "error",
      message: "La configuración de precio o duración del tratamiento es inválida.",
    };
  }
  return { status: "valid", data: request.durationMinutes ?? selected.data.durationMinutes };
}

/**
 * Compute bookable starts for one date using effective weekly hours, full
 * reserved duration, breaks, blocks and existing appointments. Reasons from
 * administrative blocks are never included here.
 */
export function computeSlots(
  practiceId: string,
  request: AvailabilityRequest,
  appointments: readonly Appointment[],
  now: Date = new Date(),
): AdapterResult<AvailableSlot[]> {
  const resolvedDuration = resolveAvailabilityDuration(practiceId, request, appointments);
  if (resolvedDuration.status !== "valid") {
    return resolvedDuration;
  }
  if (!isValidDateKey(request.date)) {
    return invalid("Seleccione una fecha válida.");
  }
  const durationMinutes = resolvedDuration.data;
  const today = dateKey(now);
  const limit = bookingHorizon(practiceId, request.professionalId, today);
  if (!limit || request.date < today || request.date > limit) {
    return { status: "valid", data: [] };
  }

  const week = readWeek(practiceId, request.professionalId);
  const ranges = mergeRanges(rangesFor(week, request.date));
  if (!ranges.length) {
    return { status: "valid", data: [] };
  }

  const intervalSetting = agendaSettingsFor(practiceId).startIntervalMinutes;
  const interval =
    Number.isInteger(intervalSetting) && intervalSetting > 0 ? intervalSetting : 15;

  const occupied = occupiedRanges(practiceId, request, appointments, now);

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const slots: AvailableSlot[] = [];
  for (const range of ranges) {
    let start = Math.ceil(range.start / interval) * interval;
    while (start + durationMinutes <= range.end) {
      const end = start + durationMinutes;
      const past = request.date === today && start <= nowMinutes;
      const busy = occupied.some((item) => item.start < end && item.end > start);
      if (!past && !busy) {
        slots.push({ date: request.date, start: time(start) });
      }
      start += interval;
    }
  }
  return { status: "valid", data: slots };
}

/**
 * Exact-minute check for authorized staff booking. Public/patient slots keep
 * their configured start interval; staff may enter any valid local HH:mm.
 * Authoritative scheduling rules remain backend work (B-003/I-003).
 */
export function minuteSlotIsAvailable(
  practiceId: string,
  request: AvailabilityRequest,
  start: string,
  appointments: readonly Appointment[],
  now: Date,
): boolean {
  if (!isValidDateKey(request.date) || !isValidTime(start)) {
    return false;
  }
  const resolvedDuration = resolveAvailabilityDuration(practiceId, request, appointments);
  if (resolvedDuration.status !== "valid") {
    return false;
  }
  const duration = resolvedDuration.data;
  const limit = bookingHorizon(practiceId, request.professionalId, dateKey(now));
  if (!limit || request.date < dateKey(now) || request.date > limit) {
    return false;
  }
  const ranges = mergeRanges(rangesFor(readWeek(practiceId, request.professionalId), request.date));
  const from = minutes(start);
  const to = from + duration;
  if (to > 1440 || !ranges.some((range) => range.start <= from && to <= range.end)) {
    return false;
  }
  if (request.date === dateKey(now) && from <= now.getHours() * 60 + now.getMinutes()) {
    return false;
  }
  const occupied = occupiedRanges(practiceId, request, appointments, now);
  return !occupied.some((item) => item.start < to && item.end > from);
}

export function slotIsAvailable(
  practiceId: string,
  request: AvailabilityRequest,
  start: string,
  appointments: readonly Appointment[],
  now: Date,
): boolean {
  if (!isValidTime(start)) {
    return false;
  }
  const result = computeSlots(practiceId, request, appointments, now);
  return (
    result.status === "valid" &&
    result.data.some((slot) => slot.date === request.date && slot.start === start)
  );
}

/** Validate that a requested date/time falls within the current horizon. */
export function dateWithinHorizon(
  practiceId: string,
  professionalId: string,
  date: string,
  now: Date,
): { ok: boolean; message: string } {
  const today = dateKey(now);
  const limit = bookingHorizon(practiceId, professionalId, today);
  if (!isValidDateKey(date)) {
    return { ok: false, message: "Seleccione una fecha válida." };
  }
  if (!limit) {
    return { ok: false, message: "La consulta no tiene un plazo de reserva válido." };
  }
  if (date < today) {
    return { ok: false, message: "La fecha seleccionada ya pasó." };
  }
  if (date > limit) {
    return {
      ok: false,
      message: `La fecha está fuera del plazo de reserva (hasta el ${limit.split("-").reverse().join("/")}).`,
    };
  }
  return { ok: true, message: "" };
}
