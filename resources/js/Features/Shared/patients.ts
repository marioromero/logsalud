import type { AdapterResult, MockSession } from "./identity";

/**
 * Synthetic patient enrollment, invitation and consent contracts.
 *
 * These types describe the presentation workflow only. Authoritative identity
 * verification, uniqueness, representative authority, scoped tokens, evidence
 * persistence and mail delivery belong to the backend/integration phases.
 */

export const NOTICE_VERSION = "v1.0-borrador-2026-12";

/** Deterministic synthetic verification code for the local preview only. */
export const VERIFICATION_CODE = "482913";

export const PRIVACY_NOTICE = {
  version: NOTICE_VERSION,
  title: "Aviso de privacidad y consentimientos",
  status: "Borrador de evaluación",
  summary:
    "Versión de referencia para evaluación del flujo de consentimiento. No es el texto legal definitivo ni una certificación de cumplimiento.",
  paragraphs: [
    "La consulta trata datos de identificación y contacto para gestionar reservas, la atención y las comunicaciones necesarias.",
    "El consentimiento para la atención y el tratamiento de datos personales son decisiones separadas. Rechazar las comunicaciones de marketing no impide reservar ni recibir atención.",
    "La baja de marketing solo afecta a las comunicaciones opcionales. Las comunicaciones necesarias de la reserva y la atención se mantienen.",
  ],
} as const;

export const TRANSACTIONAL_LABEL =
  "Comunicaciones necesarias de la reserva y la atención";

export const TRANSACTIONAL_DETAIL =
  "Se envían para confirmar y gestionar la reserva y la atención. No dependen del consentimiento de marketing.";

export type PatientStatus = "provisional" | "verified";

export type InvitationStatus = "pending" | "verified" | "invalid" | "expired";

export type ConsentPurpose = "care" | "data" | "marketing";

export type ConsentDecision = "granted" | "declined" | "withdrawn";

export type ConsentDeclarant = "patient" | "representative";

export type ConsentRecorder = "self" | "staff" | "system";

export type ConsentChannel =
  | "public_booking"
  | "in_person"
  | "email_link"
  | "invitation_link";

export const PATIENT_STATUS_LABELS: Record<PatientStatus, string> = {
  provisional: "Provisional",
  verified: "Verificado",
};

export const PATIENT_STATUS_TONES: Record<PatientStatus, "warning" | "success"> = {
  provisional: "warning",
  verified: "success",
};

export const INVITATION_STATUS_LABELS: Record<InvitationStatus, string> = {
  pending: "Pendiente",
  verified: "Verificada",
  invalid: "Invalidada",
  expired: "Expirada",
};

export const INVITATION_STATUS_TONES: Record<
  InvitationStatus,
  "info" | "success" | "danger" | "warning"
> = {
  pending: "info",
  verified: "success",
  invalid: "danger",
  expired: "warning",
};

export const CONSENT_PURPOSE_LABELS: Record<ConsentPurpose, string> = {
  care: "Consentimiento para la atención",
  data: "Tratamiento de datos personales",
  marketing: "Comunicaciones de marketing (opcional)",
};

export const CONSENT_PURPOSE_SHORT_LABELS: Record<ConsentPurpose, string> = {
  care: "Atención",
  data: "Datos personales",
  marketing: "Marketing",
};

export const CONSENT_DECISION_LABELS: Record<ConsentDecision, string> = {
  granted: "Otorgado",
  declined: "Rechazado",
  withdrawn: "Retirado",
};

export const CONSENT_DECISION_TONES: Record<
  ConsentDecision,
  "success" | "warning" | "neutral"
> = {
  granted: "success",
  declined: "warning",
  withdrawn: "neutral",
};

export const CONSENT_CHANNEL_LABELS: Record<ConsentChannel, string> = {
  public_booking: "Reserva pública",
  in_person: "Presencial (registro asistido)",
  email_link: "Enlace de baja",
  invitation_link: "Invitación de enrolamiento",
};

export const CONSENT_RECORDER_LABELS: Record<ConsentRecorder, string> = {
  self: "Declarante",
  staff: "Registro asistido por personal",
  system: "Sistema (simulación)",
};

export const CONSENT_DECLARANT_LABELS: Record<ConsentDeclarant, string> = {
  patient: "Paciente",
  representative: "Representante autorizado/a",
};

export const CONSENT_PURPOSES: ConsentPurpose[] = ["care", "data", "marketing"];

export const REPRESENTATIVE_RELATIONSHIPS = [
  { value: "parent", label: "Madre, padre o tutor/a" },
  { value: "guardian", label: "Apoderado/a" },
  { value: "caregiver", label: "Cuidador/a autorizado/a" },
  { value: "other", label: "Otro vínculo verificable" },
] as const;

export function representativeRelationshipLabel(value: string): string {
  return (
    REPRESENTATIVE_RELATIONSHIPS.find((option) => option.value === value)?.label ??
    "Vínculo por verificar"
  );
}

export interface EnrollmentInvitation {
  token: string;
  status: InvitationStatus;
  sentAt: string | null;
  expiresAt: string | null;
  attempts: number;
  lastError: string | null;
}

export interface RepresentativeAuthority {
  name: string;
  relationship: string;
  verifiedAt: string;
}

export interface ConsentEvent {
  id: string;
  purpose: ConsentPurpose;
  noticeVersion: string;
  decision: ConsentDecision;
  at: string;
  declarant: ConsentDeclarant;
  declarantName: string;
  representativeRelationship?: string;
  recorder: ConsentRecorder;
  recorderName: string;
  channel: ConsentChannel;
}

export interface Patient {
  id: string;
  practiceId: string;
  /** Synthetic record-level scope fixture for the authorized professional(s). */
  authorizedProfessionalIds: string[];
  fullName: string;
  rut: string;
  email: string;
  phone: string;
  status: PatientStatus;
  identityVerifiedAt: string | null;
  representative: RepresentativeAuthority | null;
  invitation: EnrollmentInvitation | null;
  unsubscribeToken: string | null;
  tokenSerial: number;
  consent: ConsentEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface PatientInput {
  fullName: string;
  rut: string;
  email: string;
  phone: string;
}

export interface ContactInput {
  email: string;
  phone: string;
}

export interface InvitationSendOptions {
  /** QA-only deterministic failure; never mutates or loses the enrollment. */
  simulateFailure?: boolean;
}

export interface VerifyPatientInput {
  method: "email_code" | "representative";
  code?: string;
  representativeName?: string;
  representativeRelationship?: string;
  declaration?: boolean;
}

export interface ConsentInput {
  purpose: ConsentPurpose;
  decision: ConsentDecision;
  declarant: ConsentDeclarant;
}

export interface PublicConsentDraft {
  patientName: string;
  care: boolean;
  data: boolean;
  marketing: boolean;
  declarant: ConsentDeclarant;
  representativeName: string;
  representativeRelationship: string;
}

export interface PublicConsentReceipt {
  id: string;
  practiceId: string;
  bookingId: string;
  noticeVersion: string;
  declarant: ConsentDeclarant;
  declarantName: string;
  representativeRelationship?: string;
  createdAt: string;
  choices: Record<ConsentPurpose, ConsentDecision>;
  unsubscribeToken: string | null;
  events: ConsentEvent[];
}

export type PublicInvitationStatus =
  | "pending"
  | "verified"
  | "invalid"
  | "expired"
  | "revoked";

/** Patient-facing invitation review; never contains patient identity or history. */
export interface PublicInvitationView {
  status: PublicInvitationStatus;
  canVerify: boolean;
  noticeVersion: string;
}

/** Minimal outcome returned only after a successful mock verification. */
export interface PublicInvitationVerified {
  patientName: string;
  noticeVersion: string;
  representativeName: string | null;
  representativeRelationship: string | null;
}

export interface InvitationConsentInput {
  care: boolean;
  data: boolean;
  marketing: boolean;
  declarant: ConsentDeclarant;
}

export interface InvitationConsentReceipt {
  noticeVersion: string;
  declarant: ConsentDeclarant;
  declarantName: string;
  representativeRelationship?: string;
  choices: Record<ConsentPurpose, ConsentDecision>;
  unsubscribeToken: string | null;
  events: ConsentEvent[];
}

export interface PatientsState {
  version: 1;
  practiceId: string;
  patients: Patient[];
  receipts: PublicConsentReceipt[];
  /** Old scoped codes invalidated by a verified contact change. */
  revokedTokens: string[];
}

export interface PatientSaveConflict {
  status: "conflict";
  message: string;
  existingPatientId: string;
  existingStatus: PatientStatus;
}

export type PatientSaveResult = AdapterResult<Patient> | PatientSaveConflict;

export interface MarketingPreferenceView {
  scope: "patient" | "public_booking";
  practiceId: string;
  marketing: ConsentDecision | "undeclared";
  canWithdraw: boolean;
  alreadyWithdrawn: boolean;
}

export interface MarketingWithdrawOutcome {
  preference: MarketingPreferenceView;
  alreadyWithdrawn: boolean;
}

export interface PatientsAdapter {
  load(session: MockSession, practiceId: string): AdapterResult<PatientsState>;
  loadPatient(
    session: MockSession,
    practiceId: string,
    patientId: string,
  ): AdapterResult<Patient>;
  createPatient(
    session: MockSession,
    practiceId: string,
    input: PatientInput,
  ): PatientSaveResult;
  updateContact(
    session: MockSession,
    practiceId: string,
    patientId: string,
    input: ContactInput,
  ): AdapterResult<Patient>;
  sendInvitation(
    session: MockSession,
    practiceId: string,
    patientId: string,
    options?: InvitationSendOptions,
  ): AdapterResult<Patient>;
  verifyPatient(
    session: MockSession,
    practiceId: string,
    patientId: string,
    input: VerifyPatientInput,
  ): AdapterResult<Patient>;
  recordConsent(
    session: MockSession,
    practiceId: string,
    patientId: string,
    input: ConsentInput,
  ): AdapterResult<Patient>;
  recordPublicConsent(
    practiceId: string,
    bookingId: string,
    input: PublicConsentDraft,
  ): AdapterResult<PublicConsentReceipt>;
  reviewInvitationToken(token: string): AdapterResult<PublicInvitationView>;
  verifyInvitation(
    token: string,
    input: VerifyPatientInput,
  ): AdapterResult<PublicInvitationVerified>;
  recordInvitationConsent(
    token: string,
    input: InvitationConsentInput,
  ): AdapterResult<InvitationConsentReceipt>;
  reviewMarketingToken(token: string): AdapterResult<MarketingPreferenceView>;
  withdrawMarketing(token: string): AdapterResult<MarketingWithdrawOutcome>;
}

/** Current preference derives from the latest attributable event per purpose. */
export function currentConsentPreference(
  events: ConsentEvent[],
  purpose: ConsentPurpose,
): ConsentDecision | "undeclared" {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event && event.purpose === purpose) {
      return event.decision;
    }
  }
  return "undeclared";
}

export function consentPreferenceLabel(
  decision: ConsentDecision | "undeclared",
): string {
  return decision === "undeclared" ? "Sin declarar" : CONSENT_DECISION_LABELS[decision];
}

/** Format an ISO timestamp as a stable `dd/mm/aaaa hh:mm` string. */
export function formatTimestamp(value: string | null): string {
  if (!value || value.length < 16) {
    return "—";
  }
  const datePart = value.slice(0, 10).split("-").reverse().join("/");
  return `${datePart} ${value.slice(11, 16)}`;
}
