import type { AdapterResult, MockSession } from "../Shared/identity";
import type {
  CatalogAdapter,
  CatalogState,
  HomeCoverage,
  Professional,
  ProfessionalInput,
  QuoteRequest,
  QuoteSnapshot,
  SectorRow,
  Treatment,
  TreatmentInput,
  TreatmentVariant,
  TreatmentVariantConfig,
} from "../Shared/catalog";
import { TREATMENT_VARIANTS, isEligible } from "../Shared/catalog";
import { resolveAccess } from "../Identity/adapters";
import { readCatalogState, writeCatalogState } from "./storage";

/**
 * Single synthetic catalog adapter.
 *
 * Authorization (through the shared capability resolution), validation,
 * assignment integrity and quote pricing all live here so UI components only
 * render state and call these methods.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OUTSIDE_SECTOR = "outside";
const OUTSIDE_MESSAGE =
  "La dirección o el sector están fuera de la cobertura. Contacte a la práctica; no se generó una cotización válida.";

function invalid<T = never>(message: string, field?: string): AdapterResult<T> {
  return field
    ? ({ status: "invalid", message, field } as AdapterResult<T>)
    : ({ status: "invalid", message } as AdapterResult<T>);
}

function forbidden<T = never>(message: string): AdapterResult<T> {
  return { status: "forbidden", message } as AdapterResult<T>;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function scopedState(
  session: MockSession,
  practiceId: string,
  module: "team" | "services",
): { state: CatalogState } | { error: AdapterResult<never> } {
  const access = resolveAccess(session, module, practiceId);
  if (!access.allowed) {
    return { error: forbidden(access.message) };
  }
  return { state: readCatalogState(practiceId) };
}

function nextId(prefix: string, ids: string[]): string {
  let index = 1;
  while (ids.includes(`${prefix}-${index}`)) {
    index += 1;
  }
  return `${prefix}-${index}`;
}

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value > 0;
}

function isNonNegativeInteger(value: number): boolean {
  return Number.isInteger(value) && value >= 0;
}

function validateProfessional(
  state: CatalogState,
  input: ProfessionalInput,
  professionalId?: string,
): string | null {
  const name = input.name.trim();
  const email = input.email.trim();
  if (name.length < 2) {
    return "Indique el nombre del profesional.";
  }
  if (!EMAIL.test(email)) {
    return "Ingrese un correo de contacto válido.";
  }
  const duplicate = state.professionals.some(
    (professional) =>
      professional.id !== professionalId &&
      professional.email.toLowerCase() === email.toLowerCase(),
  );
  if (duplicate) {
    return "Ya existe un profesional con ese correo sintético.";
  }
  return null;
}

function validateVariantConfig(label: string, config: TreatmentVariantConfig): string | null {
  if (!config.enabled) {
    return null;
  }
  if (!isPositiveInteger(config.durationMinutes)) {
    return `Los minutos reservados de ${label} deben ser un entero positivo.`;
  }
  if (!isNonNegativeInteger(config.priceClp)) {
    return `El precio final de ${label} debe ser un entero mayor o igual a 0.`;
  }
  return null;
}

function validateTreatment(
  state: CatalogState,
  input: TreatmentInput,
  treatmentId?: string,
): string | null {
  if (input.name.trim().length < 2) {
    return "Indique el nombre del tratamiento o servicio.";
  }
  const duplicate = state.treatments.some(
    (treatment) =>
      treatment.id !== treatmentId &&
      treatment.name.trim().toLowerCase() === input.name.trim().toLowerCase(),
  );
  if (duplicate) {
    return "Ya existe un tratamiento con ese nombre. Use una sola ficha por tratamiento.";
  }
  const clinicError = validateVariantConfig("CLINIC", input.clinic);
  if (clinicError) {
    return clinicError;
  }
  const homeError = validateVariantConfig("HOME", input.home);
  if (homeError) {
    return homeError;
  }
  return null;
}

function validateCoverage(coverage: HomeCoverage): string | null {
  if (coverage.text.trim().length < 4) {
    return "Indique el texto de cobertura HOME.";
  }
  for (const sector of coverage.sectors) {
    if (sector.description.trim().length < 2) {
      return "La descripción de cada sector es obligatoria.";
    }
    if (!isNonNegativeInteger(sector.surchargeClp)) {
      return "El recargo de cada sector debe ser un entero mayor o igual a 0.";
    }
  }
  return null;
}

function normalizeAssignments(
  state: CatalogState,
  input: TreatmentInput,
  treatmentId: string,
): Array<{ treatmentId: string; professionalId: string; variant: TreatmentVariant }> {
  const known = new Set(state.professionals.map((professional) => professional.id));
  return TREATMENT_VARIANTS.flatMap((variant) => {
    const unique = Array.from(new Set(input.assignments[variant] ?? []));
    return unique
      .filter((professionalId) => known.has(professionalId))
      .map((professionalId) => ({ treatmentId, professionalId, variant }));
  });
}

export function createMockCatalogAdapter(): CatalogAdapter {
  return {
    load(
      session: MockSession,
      practiceId: string,
      module: "team" | "services" = "services",
    ): AdapterResult<CatalogState> {
      const scoped = scopedState(session, practiceId, module);
      if ("error" in scoped) {
        return scoped.error;
      }
      return { status: "valid", data: clone(scoped.state) };
    },

    saveProfessional(
      session: MockSession,
      practiceId: string,
      input: ProfessionalInput,
      professionalId?: string,
    ): AdapterResult<Professional> {
      const scoped = scopedState(session, practiceId, "team");
      if ("error" in scoped) {
        return scoped.error;
      }
      const state = scoped.state;
      const error = validateProfessional(state, input, professionalId);
      if (error) {
        return invalid(error);
      }
      const existing = professionalId
        ? state.professionals.find((professional) => professional.id === professionalId)
        : undefined;
      if (professionalId && !existing) {
        return { status: "error", message: "El profesional sintético ya no existe." };
      }
      const professional: Professional = {
        id:
          existing?.id ??
          nextId("pro-custom", state.professionals.map((item) => item.id)),
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        active: existing?.active ?? true,
      };
      if (existing) {
        Object.assign(existing, professional);
      } else {
        state.professionals.push(professional);
      }
      writeCatalogState(state);
      return { status: "valid", data: clone(professional) };
    },

    setProfessionalActive(
      session: MockSession,
      practiceId: string,
      professionalId: string,
      active: boolean,
    ): AdapterResult<Professional> {
      const scoped = scopedState(session, practiceId, "team");
      if ("error" in scoped) {
        return scoped.error;
      }
      const state = scoped.state;
      const professional = state.professionals.find((item) => item.id === professionalId);
      if (!professional) {
        return { status: "error", message: "El profesional sintético ya no existe." };
      }
      professional.active = active;
      writeCatalogState(state);
      return { status: "valid", data: clone(professional) };
    },

    saveTreatment(
      session: MockSession,
      practiceId: string,
      input: TreatmentInput,
      treatmentId?: string,
    ): AdapterResult<Treatment> {
      const scoped = scopedState(session, practiceId, "services");
      if ("error" in scoped) {
        return scoped.error;
      }
      const state = scoped.state;
      const error = validateTreatment(state, input, treatmentId);
      if (error) {
        return invalid(error);
      }
      const existing = treatmentId
        ? state.treatments.find((treatment) => treatment.id === treatmentId)
        : undefined;
      if (treatmentId && !existing) {
        return { status: "error", message: "El tratamiento sintético ya no existe." };
      }
      const treatment: Treatment = {
        id:
          existing?.id ?? nextId("tr-custom", state.treatments.map((item) => item.id)),
        name: input.name.trim(),
        description: input.description.trim(),
        active: input.active,
        clinic: { ...input.clinic },
        home: { ...input.home },
      };
      if (existing) {
        Object.assign(existing, treatment);
      } else {
        state.treatments.push(treatment);
      }
      const others = state.assignments.filter(
        (assignment) => assignment.treatmentId !== treatment.id,
      );
      state.assignments = [
        ...others,
        ...normalizeAssignments(state, input, treatment.id),
      ];
      writeCatalogState(state);
      return { status: "valid", data: clone(treatment) };
    },

    setTreatmentActive(
      session: MockSession,
      practiceId: string,
      treatmentId: string,
      active: boolean,
    ): AdapterResult<Treatment> {
      const scoped = scopedState(session, practiceId, "services");
      if ("error" in scoped) {
        return scoped.error;
      }
      const state = scoped.state;
      const treatment = state.treatments.find((item) => item.id === treatmentId);
      if (!treatment) {
        return { status: "error", message: "El tratamiento sintético ya no existe." };
      }
      treatment.active = active;
      writeCatalogState(state);
      return { status: "valid", data: clone(treatment) };
    },

    saveCoverage(
      session: MockSession,
      practiceId: string,
      coverage: HomeCoverage,
    ): AdapterResult<HomeCoverage> {
      const scoped = scopedState(session, practiceId, "services");
      if ("error" in scoped) {
        return scoped.error;
      }
      const error = validateCoverage(coverage);
      if (error) {
        return invalid(error);
      }
      const state = scoped.state;
      const usedIds = new Set<string>();
      const sectors: SectorRow[] = coverage.sectors.map((sector) => {
        let id = sector.id?.trim() ?? "";
        if (!id || usedIds.has(id)) {
          id = nextId("sec-custom", Array.from(usedIds));
        }
        usedIds.add(id);
        return {
          id,
          description: sector.description.trim(),
          surchargeClp: sector.surchargeClp,
        };
      });
      const saved: HomeCoverage = { text: coverage.text.trim(), sectors };
      state.homeCoverage = saved;
      writeCatalogState(state);
      return { status: "valid", data: clone(saved) };
    },

    quote(
      session: MockSession,
      practiceId: string,
      request: QuoteRequest,
    ): AdapterResult<QuoteSnapshot> {
      const scoped = scopedState(session, practiceId, "services");
      if ("error" in scoped) {
        return scoped.error;
      }
      const state = scoped.state;
      if (!isEligible(state, request.treatmentId, request.professionalId, request.variant)) {
        return invalid(
          "El tratamiento, la variante o el profesional seleccionados no están elegibles.",
        );
      }
      const treatment = state.treatments.find((item) => item.id === request.treatmentId)!;
      const professional = state.professionals.find(
        (item) => item.id === request.professionalId,
      )!;
      const config = treatment[request.variant];
      if (!isPositiveInteger(config.durationMinutes) || !isNonNegativeInteger(config.priceClp)) {
        return {
          status: "error",
          message: "La configuración de precio o duración del tratamiento es inválida.",
        };
      }

      let surchargeClp = 0;
      let sector: SectorRow | null = null;
      const address = request.variant === "home" ? request.address.trim() : "";
      if (request.variant === "home") {
        if (address.length < 5) {
          return invalid("Ingrese la dirección para la atención a domicilio.", "address");
        }
        if (!request.coverageConfirmed) {
          return invalid("Confirme que la dirección está dentro de la cobertura HOME.", "coverage");
        }
        const sectors = state.homeCoverage.sectors;
        if (request.sectorId === OUTSIDE_SECTOR) {
          return invalid(OUTSIDE_MESSAGE, "sector");
        }
        if (sectors.length > 0) {
          if (!request.sectorId) {
            return invalid("Seleccione un sector de cobertura.", "sector");
          }
          sector = sectors.find((item) => item.id === request.sectorId) ?? null;
          if (!sector) {
            return invalid(OUTSIDE_MESSAGE, "sector");
          }
          surchargeClp = sector.surchargeClp;
        }
      }

      const snapshot: QuoteSnapshot = {
        id: `quote-${Date.now().toString(36)}`,
        practiceId,
        createdAt: new Date().toISOString(),
        treatmentId: treatment.id,
        treatmentName: treatment.name,
        variant: request.variant,
        professionalId: professional.id,
        professionalName: professional.name,
        sectorId: sector?.id ?? null,
        sectorDescription: sector?.description ?? null,
        baseClp: config.priceClp,
        surchargeClp,
        totalClp: config.priceClp + surchargeClp,
        durationMinutes: config.durationMinutes,
        address,
        coverageConfirmed: request.variant === "home",
        status: "synthetic_quote",
      };
      return { status: "valid", data: snapshot };
    },
  };
}
