import type { AdapterResult, MockSession } from "./identity";

/**
 * Synthetic professional/service catalog contracts.
 *
 * All data is demo-only. A single adapter owns authorization, validation and
 * quote pricing so UI components never duplicate those rules.
 */

export const TREATMENT_VARIANTS = ["clinic", "home"] as const;

export type TreatmentVariant = (typeof TREATMENT_VARIANTS)[number];

export const VARIANT_LABELS: Record<TreatmentVariant, string> = {
  clinic: "Consulta",
  home: "Domicilio",
};

export interface Specialty {
  id: string;
  name: string;
  active: boolean;
}

export interface SpecialtyInput {
  name: string;
}

export interface Professional {
  id: string;
  name: string;
  email: string;
  active: boolean;
  /** Logical deletion; never physically removed. */
  deleted?: boolean;
  /** Enabled state captured at logical deletion to restore it faithfully. */
  activeBeforeDelete?: boolean;
  /** Practice-scoped consultation specialty links; inactive links are preserved. */
  specialtyIds?: string[];
}

export interface ProfessionalInput {
  name: string;
  email: string;
  specialtyIds?: string[];
}

export interface TreatmentVariantConfig {
  enabled: boolean;
  /** Reserved minutes; HOME includes travel time. */
  durationMinutes: number;
  /** Final CLP price for this modality. */
  priceClp: number;
}

export interface Treatment {
  id: string;
  name: string;
  description: string;
  active: boolean;
  clinic: TreatmentVariantConfig;
  home: TreatmentVariantConfig;
}

export interface TreatmentInput {
  name: string;
  description: string;
  active: boolean;
  clinic: TreatmentVariantConfig;
  home: TreatmentVariantConfig;
  /** Professional ids already saved per modality; disabled ones are preserved. */
  assignments: Record<TreatmentVariant, string[]>;
}

export interface SectorRow {
  id: string;
  description: string;
  surchargeClp: number;
}

export interface HomeCoverage {
  text: string;
  sectors: SectorRow[];
}

export interface Assignment {
  treatmentId: string;
  professionalId: string;
  variant: TreatmentVariant;
}

export interface CatalogState {
  version: 1;
  practiceId: string;
  specialties: Specialty[];
  professionals: Professional[];
  treatments: Treatment[];
  assignments: Assignment[];
  homeCoverage: HomeCoverage;
}

export interface QuoteRequest {
  treatmentId: string;
  variant: TreatmentVariant;
  professionalId: string;
  /** Required only for HOME when sectors exist; `"outside"` simulates mismatch. */
  sectorId: string;
  address: string;
  coverageConfirmed: boolean;
}

export interface QuoteSnapshot {
  id: string;
  practiceId: string;
  createdAt: string;
  treatmentId: string;
  treatmentName: string;
  variant: TreatmentVariant;
  professionalId: string;
  professionalName: string;
  sectorId: string | null;
  sectorDescription: string | null;
  baseClp: number;
  surchargeClp: number;
  totalClp: number;
  durationMinutes: number;
  address: string;
  coverageConfirmed: boolean;
  status: "synthetic_quote";
}

export interface CatalogAdapter {
  load(
    session: MockSession,
    practiceId: string,
    module?: "team" | "services",
  ): AdapterResult<CatalogState>;
  saveProfessional(
    session: MockSession,
    practiceId: string,
    input: ProfessionalInput,
    professionalId?: string,
  ): AdapterResult<Professional>;
  setProfessionalActive(
    session: MockSession,
    practiceId: string,
    professionalId: string,
    active: boolean,
  ): AdapterResult<Professional>;
  deleteProfessional(
    session: MockSession,
    practiceId: string,
    professionalId: string,
  ): AdapterResult<Professional>;
  restoreProfessional(
    session: MockSession,
    practiceId: string,
    professionalId: string,
  ): AdapterResult<Professional>;
  saveSpecialty(
    session: MockSession,
    practiceId: string,
    input: SpecialtyInput,
    specialtyId?: string,
  ): AdapterResult<Specialty>;
  setSpecialtyActive(
    session: MockSession,
    practiceId: string,
    specialtyId: string,
    active: boolean,
  ): AdapterResult<Specialty>;
  saveTreatment(
    session: MockSession,
    practiceId: string,
    input: TreatmentInput,
    treatmentId?: string,
  ): AdapterResult<Treatment>;
  setTreatmentActive(
    session: MockSession,
    practiceId: string,
    treatmentId: string,
    active: boolean,
  ): AdapterResult<Treatment>;
  saveCoverage(
    session: MockSession,
    practiceId: string,
    coverage: HomeCoverage,
  ): AdapterResult<HomeCoverage>;
  quote(
    session: MockSession,
    practiceId: string,
    request: QuoteRequest,
  ): AdapterResult<QuoteSnapshot>;
}

export function isAssigned(
  assignments: Assignment[],
  treatmentId: string,
  professionalId: string,
  variant: TreatmentVariant,
): boolean {
  return assignments.some(
    (assignment) =>
      assignment.treatmentId === treatmentId &&
      assignment.professionalId === professionalId &&
      assignment.variant === variant,
  );
}

/**
 * Single full eligibility rule shared by UI options/counts and the quote
 * adapter: active treatment, enabled variant, active professional and a saved
 * assignment for the treatment/variant tuple.
 */
export function isEligible(
  catalog: CatalogState,
  treatmentId: string,
  professionalId: string,
  variant: TreatmentVariant,
): boolean {
  const treatment = catalog.treatments.find((item) => item.id === treatmentId);
  if (!treatment || !treatment.active || !treatment[variant].enabled) {
    return false;
  }
  const professional = catalog.professionals.find((item) => item.id === professionalId);
  if (!professional || !professional.active || professional.deleted) {
    return false;
  }
  return isAssigned(catalog.assignments, treatmentId, professionalId, variant);
}

export function assignedProfessionals(
  catalog: CatalogState,
  treatmentId: string,
  variant: TreatmentVariant,
): Professional[] {
  return catalog.professionals.filter((professional) =>
    isEligible(catalog, treatmentId, professional.id, variant),
  );
}

export function professionalSpecialtyIds(professional: Professional): string[] {
  return Array.isArray(professional.specialtyIds) ? professional.specialtyIds : [];
}

/** Active specialty linked to an active, non-deleted professional in this practice. */
export function isSpecialtyEligible(
  catalog: CatalogState,
  specialtyId: string,
  professionalId: string,
): boolean {
  const specialty = (catalog.specialties ?? []).find((item) => item.id === specialtyId);
  if (!specialty || !specialty.active) {
    return false;
  }
  const professional = catalog.professionals.find((item) => item.id === professionalId);
  if (!professional || !professional.active || professional.deleted) {
    return false;
  }
  return professionalSpecialtyIds(professional).includes(specialtyId);
}

export function sortSpanishByName<T extends { name: string }>(items: readonly T[]): T[] {
  return [...items].sort((left, right) =>
    left.name.localeCompare(right.name, "es-CL", { sensitivity: "base" }),
  );
}
