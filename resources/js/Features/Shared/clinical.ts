import type { AdapterResult, MockSession } from "./identity";
import type { Patient } from "./patients";

/**
 * Synthetic clinical intake, attendance and private-media contracts.
 *
 * These types describe the frontend preview workflow only. Authoritative
 * care authorization, transactional record/price snapshots, private storage,
 * audit and retention belong to the backend/integration phases (B-005/I-005).
 */

export const CLINICAL_LOCATIONS = ["clinic", "home"] as const;
export type ClinicalLocation = (typeof CLINICAL_LOCATIONS)[number];

export const CLINICAL_LOCATION_LABELS: Record<ClinicalLocation, string> = {
  clinic: "Consulta",
  home: "Domicilio",
};

export const CLINICAL_MEDIA_VISIBILITIES = ["private", "shared"] as const;
export type ClinicalMediaVisibility = (typeof CLINICAL_MEDIA_VISIBILITIES)[number];

export const CLINICAL_MEDIA_VISIBILITY_LABELS: Record<
  ClinicalMediaVisibility,
  string
> = {
  private: "Privado (predeterminado)",
  shared: "Compartido con el paciente (portal futuro)",
};

export type ClinicalMediaKind = "image" | "document";

export const CLINICAL_DOCUMENT_TYPE_OPTIONS = [
  { value: "RUT", label: "RUT" },
  { value: "Pasaporte", label: "Pasaporte" },
  { value: "Otro documento", label: "Otro documento" },
];

export const CARE_STATUS_LABELS: Record<"active" | "revoked", string> = {
  active: "Activa",
  revoked: "Revocada",
};

export const CARE_STATUS_TONES: Record<
  "active" | "revoked",
  "success" | "danger"
> = {
  active: "success",
  revoked: "danger",
};

export interface ClinicalIntakeInput {
  documentType: string;
  documentNumber: string;
  address: string;
  /** Editable prefilled admission date; never inferred from booking. */
  admissionDate: string;
  birthDate: string;
  sex: string;
  occupation: string;
  healthSystem: string;
  representativeName: string;
  representativeRelationship: string;
  diagnosis: string;
  evaluation: string;
  anthropometry: string;
  physicalExamination: string;
  specialTests: string;
  examsImages: string;
  symptoms: string;
  therapyObjective: string;
  observations: string;
}

export interface ClinicalIdentitySnapshot {
  fullName: string;
  rut: string;
  email: string;
  phone: string;
}

export interface ClinicalRecord {
  id: string;
  practiceId: string;
  patientId: string;
  createdAt: string;
  createdBy: string;
  createdByName: string;
  updatedAt: string;
  updatedBy: string;
  updatedByName: string;
  /** Identity/contact copied from the verified patient directory for traceability. */
  identitySnapshot: ClinicalIdentitySnapshot;
  intake: ClinicalIntakeInput;
}

export interface AttendanceTreatmentItem {
  id: string;
  treatmentId: string;
  treatmentName: string;
  /** Recorded catalog/default amount at the time of the attendance. */
  catalogPriceClp: number;
  /** Authorized agreed integer CLP amount recorded for this attendance. */
  agreedAmountClp: number;
}

export interface AttendanceMedia {
  id: string;
  name: string;
  kind: ClinicalMediaKind;
  mime: string;
  sizeBytes: number;
  visibility: ClinicalMediaVisibility;
  /** Bundled synthetic media or local preview only; never persisted or networked. */
  dataUrl: string | null;
  synthetic: boolean;
}

export interface AttendanceSnapshot {
  date: string;
  time: string;
  professionalId: string;
  professionalName: string;
  location: ClinicalLocation;
  treatmentDescription: string;
  internalNotes: string;
  patientVisibleNotes: string;
  instructions: string;
  programReference: string;
  items: AttendanceTreatmentItem[];
  media: AttendanceMedia[];
}

export interface AttendanceCorrection {
  id: string;
  reason: string;
  correctedAt: string;
  correctedBy: string;
  correctedByName: string;
  previous: AttendanceSnapshot;
}

export interface Attendance {
  id: string;
  practiceId: string;
  patientId: string;
  appointmentId: string | null;
  createdAt: string;
  createdBy: string;
  createdByName: string;
  current: AttendanceSnapshot;
  corrections: AttendanceCorrection[];
}

export interface CareParticipationEvent {
  id: string;
  practiceId: string;
  patientId: string;
  professionalId: string;
  professionalName: string;
  status: "active" | "revoked";
  assignedAt: string;
  assignedByName: string;
  revokedAt: string | null;
  revokedByName: string | null;
  reason: string;
}

export interface ClinicalState {
  version: 1;
  practiceId: string;
  records: ClinicalRecord[];
  attendances: Attendance[];
  careEvents: CareParticipationEvent[];
}

export interface ClinicalPatientRecord {
  patient: Patient;
  record: ClinicalRecord | null;
  attendances: Attendance[];
  careEvents: CareParticipationEvent[];
}

export interface AttendanceItemInput {
  /** Existing recorded item identity when a correction preserves a historical item. */
  id?: string;
  treatmentId: string;
  agreedAmountClp: number;
}

export interface AttendanceInput {
  appointmentId?: string | null;
  date: string;
  time: string;
  location: ClinicalLocation;
  treatmentDescription: string;
  internalNotes: string;
  patientVisibleNotes: string;
  instructions: string;
  programReference: string;
  items: AttendanceItemInput[];
  media: AttendanceMedia[];
  simulateFailure?: boolean;
}

export interface AttendanceCorrectionInput extends AttendanceInput {
  reason: string;
}

export interface AgreedAmountInput {
  treatmentId: string;
  location: ClinicalLocation;
  agreedAmountClp: number;
  simulateDenied?: boolean;
  /** Existing attendance/item when editing an amount on a recorded item. */
  attendanceId?: string;
  itemId?: string;
}

export interface AgreedAmountResult {
  treatmentId: string;
  treatmentName: string;
  catalogPriceClp: number;
  agreedAmountClp: number;
  changedFromCatalog: boolean;
  message: string;
}

export interface ClinicalMediaInput {
  name: string;
  kind: ClinicalMediaKind;
  mime: string;
  sizeBytes: number;
  visibility: ClinicalMediaVisibility;
  dataUrl: string | null;
  synthetic?: boolean;
}

export interface ClinicalMediaPreview {
  id: string;
  name: string;
  kind: ClinicalMediaKind;
  visibility: ClinicalMediaVisibility;
  url: string | null;
  message: string;
}

export interface ClinicalAdapter {
  listPatients(session: MockSession, practiceId: string): AdapterResult<Patient[]>;
  loadRecord(
    session: MockSession,
    practiceId: string,
    patientId: string,
  ): AdapterResult<ClinicalPatientRecord>;
  saveIntake(
    session: MockSession,
    practiceId: string,
    patientId: string,
    input: ClinicalIntakeInput,
  ): AdapterResult<ClinicalRecord>;
  checkAgreedAmount(
    session: MockSession,
    practiceId: string,
    patientId: string,
    input: AgreedAmountInput,
  ): AdapterResult<AgreedAmountResult>;
  saveAttendance(
    session: MockSession,
    practiceId: string,
    patientId: string,
    input: AttendanceInput,
  ): AdapterResult<Attendance>;
  correctAttendance(
    session: MockSession,
    practiceId: string,
    patientId: string,
    attendanceId: string,
    input: AttendanceCorrectionInput,
  ): AdapterResult<Attendance>;
  addMedia(
    session: MockSession,
    practiceId: string,
    patientId: string,
    input: ClinicalMediaInput,
  ): AdapterResult<AttendanceMedia>;
  previewMedia(
    session: MockSession,
    practiceId: string,
    patientId: string,
    media: AttendanceMedia,
  ): AdapterResult<ClinicalMediaPreview>;
}

export function emptyClinicalIntake(): ClinicalIntakeInput {
  return {
    documentType: "",
    documentNumber: "",
    address: "",
    admissionDate: "",
    birthDate: "",
    sex: "",
    occupation: "",
    healthSystem: "",
    representativeName: "",
    representativeRelationship: "",
    diagnosis: "",
    evaluation: "",
    anthropometry: "",
    physicalExamination: "",
    specialTests: "",
    examsImages: "",
    symptoms: "",
    therapyObjective: "",
    observations: "",
  };
}

export function clinicalMediaKind(mime: string): ClinicalMediaKind {
  return mime.startsWith("image/") ? "image" : "document";
}

export function rutKey(value: string): string {
  return value.replace(/[^0-9k]/gi, "").toLowerCase();
}
