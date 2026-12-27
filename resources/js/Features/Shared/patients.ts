import type { AdapterResult, MockSession } from "./identity";

/**
 * Synthetic patient enrollment, invitation and consent contracts.
 *
 * These types describe the presentation workflow only. Authoritative identity
 * verification, uniqueness, representative authority, scoped tokens, evidence
 * persistence and mail delivery belong to the backend/integration phases.
 */

export const NOTICE_VERSION = "v1.1-borrador-2026-12";
export const LEGACY_NOTICE_VERSION = "v1.0-borrador-2026-12";

/** Deterministic synthetic verification code for the local preview only. */
export const VERIFICATION_CODE = "482913";

/** Independent synthetic code for the verified representative contact. */
export const REPRESENTATIVE_VERIFICATION_CODE = "739148";

const LEGACY_NOTICE_PARAGRAPHS = [
  "La consulta trata datos de identificación y contacto para gestionar reservas, la atención y las comunicaciones necesarias.",
  "El consentimiento para la atención y el tratamiento de datos personales son decisiones separadas. Rechazar las comunicaciones de marketing no impide reservar ni recibir atención.",
  "La baja de marketing solo afecta a las comunicaciones opcionales. Las comunicaciones necesarias de la reserva y la atención se mantienen.",
] as const;

/** Historical exact notice retained for prior consent events; never overwrite it. */
export const PRIVACY_NOTICE_V1 = {
  version: LEGACY_NOTICE_VERSION,
  title: "Aviso de privacidad y consentimientos",
  status: "Borrador de evaluación",
  summary:
    "Versión de referencia para evaluación del flujo de consentimiento. No es el texto legal definitivo ni una certificación de cumplimiento.",
  paragraphs: LEGACY_NOTICE_PARAGRAPHS,
} as const;

export const PRIVACY_NOTICE = {
  version: NOTICE_VERSION,
  title: "Aviso de privacidad",
  status: "Borrador de evaluación",
  summary:
    "Versión de referencia para evaluación del flujo de consentimiento. No es el texto legal definitivo ni una certificación de cumplimiento.",
  paragraphs: LEGACY_NOTICE_PARAGRAPHS,
} as const;

export function privacyNoticeParagraphs(
  practiceName: string,
  responsibleName = "",
  assignedNames: string[] = [],
): string[] {
  const consultation = practiceName.trim() || "[Nombre de la consulta]";
  const responsible = responsibleName.trim();
  const assigned = assignedNames.map((name) => name.trim()).filter(Boolean);
  const assignedSuffix = assigned.length ? ` (${assigned.join(", ")})` : "";
  return [
    `${consultation} trata sus datos personales y de salud para gestionar y prestar su atención. El profesional responsable de la consulta actúa como responsable del tratamiento.${responsible ? ` Profesional responsable: ${responsible}.` : ""} Sus datos estarán disponibles para él y para el profesional asignado a su atención${assignedSuffix}, únicamente en el ámbito de sus funciones y responsabilidades de atención y con acceso autorizado. Se mantienen bajo confidencialidad.`,
    ...LEGACY_NOTICE_PARAGRAPHS,
  ];
}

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
  | "autoagenda"
  | "in_person"
  | "email_link"
  | "invitation_link"
  | "consent_link";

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
  data: "Tratamiento de datos personales y médicos",
  marketing: "Comunicaciones de marketing (opcional)",
};

export const CONSENT_PURPOSE_SHORT_LABELS: Record<ConsentPurpose, string> = {
  care: "Atención",
  data: "Datos personales y médicos",
  marketing: "Marketing (opcional)",
};

export const CONSENT_DECISION_LABELS: Record<ConsentDecision, string> = {
  granted: "Aceptado",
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
  autoagenda: "Autoagenda",
  in_person: "Presencial (registro asistido)",
  email_link: "Enlace de baja",
  invitation_link: "Invitación de enrolamiento",
  consent_link: "Enlace de consentimiento",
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

export const CONSENT_REQUEST_STATUS_LABELS: Record<
  "none" | ConsentRequestStatus,
  string
> = {
  none: "No enviada",
  link_generated: "Enlace generado",
  sent: "Enviada",
  send_error: "Error de envío",
  expired: "Vencida",
  responded: "Respondida",
};

export const CONSENT_REQUEST_STATUS_TONES: Record<
  "none" | ConsentRequestStatus,
  "neutral" | "info" | "success" | "warning" | "danger"
> = {
  none: "neutral",
  link_generated: "info",
  sent: "info",
  send_error: "danger",
  expired: "warning",
  responded: "success",
};

export const CONSENT_REQUEST_STATUSES: ConsentRequestStatus[] = [
  "link_generated",
  "sent",
  "send_error",
  "expired",
  "responded",
];

export type ConsentRequestStatus =
  | "link_generated"
  | "sent"
  | "send_error"
  | "expired"
  | "responded";

export type ConsentRecipientKind = "patient" | "representative";

export interface ConsentDeliveryAttempt {
  id: string;
  at: string;
  channel: "email";
  target: string;
  success: boolean;
  error: string | null;
}

export interface ConsentRequest {
  id: string;
  /** Manual scoped link token; never grants direct email proof. */
  token: string;
  /** Email-delivery capability token; never returned by staff copy/public confirmation. */
  directToken: string;
  /** Recipient contact was already independently verified when the request was created. */
  directEligible: boolean;
  status: ConsentRequestStatus;
  recipient: ConsentRecipientKind;
  recipientName: string;
  recipientEmail: string;
  createdAt: string;
  updatedAt: string;
  sentAt: string | null;
  lastAttemptAt: string | null;
  attempts: number;
  lastError: string | null;
  expiresAt: string | null;
  respondedAt: string | null;
  deliveryChannel: "email" | null;
  /** Every actual mock send attempt, independent from the request status. */
  deliveryAttempts: ConsentDeliveryAttempt[];
}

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
  /** Independently verified synthetic contact; never inferred from the patient's email. */
  verifiedEmail?: string;
}

/** Recipient contact usable only when it is independently verified and distinct. */
export function representativeVerifiedContact(patient: Patient): string | null {
  const email = patient.representative?.verifiedEmail?.trim().toLowerCase() ?? "";
  if (!email || !email.includes("@") || email === patient.email.trim().toLowerCase()) {
    return null;
  }
  return email;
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
  /** Exact normalized personal email independently verified by patient mailbox proof. */
  verifiedEmail: string | null;
  representative: RepresentativeAuthority | null;
  invitation: EnrollmentInvitation | null;
  unsubscribeToken: string | null;
  tokenSerial: number;
  consent: ConsentEvent[];
  consentRequests: ConsentRequest[];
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

export interface ConsentRequestOptions {
  recipient?: ConsentRecipientKind;
  /** QA-only deterministic failure; preserves the previous valid state. */
  simulateFailure?: boolean;
}

export interface VerifyPatientInput {
  method: "email_code" | "representative" | "direct_email";
  code?: string;
  representativeName?: string;
  representativeRelationship?: string;
  declaration?: boolean;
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

export interface BookingConsentContact {
  givenName: string;
  rut: string;
  email: string;
  phone: string;
}

export interface BookingConsentRecord {
  practiceId: string;
  bookingId: string;
  privateToken: string;
  professionalId: string;
  /** Present only when a verified self-booking recipient mapped to an existing patient. */
  patientId?: string;
  /** Independently verified recipient email; absent while only typed contact values exist. */
  verifiedEmail?: string | null;
  /** Canonical verified booking-only consent owner reused by a distinct booking. */
  consentOwnerBookingId?: string;
  givenName: string;
  rut: string;
  email: string;
  phone: string;
  unsubscribeToken: string | null;
  tokenSerial: number;
  requests: ConsentRequest[];
  consent: ConsentEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface ResolvedBookingConsentOwner {
  scope: "patient" | "booking";
  patient?: Patient;
  booking: BookingConsentRecord;
  events: ConsentEvent[];
}

/**
 * Resolve the single canonical consent history for a booking record.
 * A patient link or prior verified booking-only owner keeps the same history;
 * unverified typed booking contacts are linked only after independent proof.
 */
export function resolveBookingConsentOwner(
  state: PatientsState,
  booking: BookingConsentRecord,
): ResolvedBookingConsentOwner {
  let current = booking;
  const seen = new Set<string>();
  while (!seen.has(current.bookingId)) {
    seen.add(current.bookingId);
    if (current.patientId) {
      const patient = state.patients.find(
        (item) => item.practiceId === current.practiceId && item.id === current.patientId,
      );
      if (patient) {
        return { scope: "patient", patient, booking: current, events: patient.consent };
      }
    }
    if (!current.consentOwnerBookingId) {
      break;
    }
    const next = state.bookingConsentRecords.find(
      (item) =>
        item.practiceId === current.practiceId &&
        item.bookingId === current.consentOwnerBookingId,
    );
    if (!next) {
      break;
    }
    current = next;
  }
  return { scope: "booking", booking: current, events: current.consent };
}

export interface SelfBookingStartInput {
  professionalId: string;
  patient: BookingConsentContact;
}

export interface SelfBookingProofChallenge {
  proofToken: string;
  practiceName: string;
  noticeVersion: string;
  verified: boolean;
}

export interface SelfBookingConsentContext {
  proofToken: string;
  practiceName: string;
  noticeVersion: string;
  patientName: string;
  declarant: ConsentDeclarant;
  declarantName: string;
  representativeRelationship?: string;
  current: Record<ConsentPurpose, ConsentDecision | "undeclared">;
  history: ConsentEvent[];
  /** Required purposes missing, declined or withdrawn; valid old grants are omitted. */
  requiredPurposes: ConsentPurpose[];
  /** Marketing is offered only for first capture or unresolved optional decision. */
  optionalMarketing: boolean;
  needsConsent: boolean;
  assignedProfessionals: string[];
}

export interface BookingContextInput {
  id: string;
  privateToken: string;
  professionalId: string;
  patient: BookingConsentContact;
}

export interface SelfBookingCommitInput {
  bookingId: string;
  privateToken: string;
  professionalId: string;
  patient: BookingConsentContact;
  choices: Record<ConsentPurpose, ConsentChoice>;
  /** QA-only deterministic consent persistence failure; booking/state remain untouched. */
  simulateFailure?: boolean;
}

export interface SelfBookingCommitOutcome {
  bookingId: string;
  linkedPatientId: string | null;
  events: ConsentEvent[];
  current: Record<ConsentPurpose, ConsentDecision | "undeclared">;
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

export type PublicConsentRequestStatus =
  | "verification_required"
  | "invalid"
  | "expired"
  | "revoked"
  | "responded";

export type ConsentVerificationMethod = "email_code" | "representative";

export interface PublicConsentRequestView {
  status: PublicConsentRequestStatus;
  methods: ConsentVerificationMethod[];
  /** True only for a current request sent to a previously verified recipient contact. */
  direct: boolean;
  noticeVersion: string;
  practiceName: string;
}

export interface ConsentRequestVerified {
  patientName: string;
  practiceName: string;
  noticeVersion: string;
  declarant: ConsentDeclarant;
  declarantName: string;
  representativeName: string | null;
  representativeRelationship: string | null;
  current: Record<ConsentPurpose, ConsentDecision | "undeclared">;
  history: ConsentEvent[];
  assignedProfessionals: string[];
}

export type ConsentChoice = "accept" | "decline" | "";

export interface ConsentResponseInput {
  care: ConsentChoice;
  data: ConsentChoice;
  marketing: ConsentChoice;
  /** QA-only failure after verification; selections and prior state remain. */
  simulateFailure?: boolean;
}

export interface ConsentResponseOutcome {
  noticeVersion: string;
  declarant: ConsentDeclarant;
  declarantName: string;
  representativeRelationship?: string;
  choices: Record<ConsentPurpose, ConsentDecision>;
  current: Record<ConsentPurpose, ConsentDecision | "undeclared">;
  unsubscribeToken: string | null;
  events: ConsentEvent[];
  unchanged: boolean;
  respondedAt: string;
}

export interface PatientConsentOutcome {
  patient: Patient;
  request: ConsentRequest;
  link: string;
}

export interface BookingConsentIssue {
  bookingId: string;
  request: ConsentRequest;
  link: string;
  sent: boolean;
  error: string | null;
}

export interface BookingConsentLinkOutcome {
  bookingId: string;
  request: ConsentRequest;
  link: string;
}

export interface PatientsState {
  version: 1;
  practiceId: string;
  patients: Patient[];
  receipts: PublicConsentReceipt[];
  bookingConsentRecords: BookingConsentRecord[];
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

export interface ConsentStatusSummary {
  status: "none" | "pending" | "review";
  label: string;
  pendingPurposes: ConsentPurpose[];
  rejectedPurposes: ConsentPurpose[];
  purposes: Record<ConsentPurpose, ConsentDecision | "undeclared">;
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
  copyConsentLink(
    session: MockSession,
    practiceId: string,
    patientId: string,
    options?: ConsentRequestOptions,
  ): AdapterResult<PatientConsentOutcome>;
  sendConsentRequest(
    session: MockSession,
    practiceId: string,
    patientId: string,
    options?: ConsentRequestOptions,
  ): AdapterResult<PatientConsentOutcome>;
  beginSelfBookingVerification(
    practiceId: string,
    input: SelfBookingStartInput,
  ): AdapterResult<SelfBookingProofChallenge>;
  validateSelfBookingProof(
    proofToken: string,
    patient: BookingConsentContact,
  ): AdapterResult<SelfBookingConsentContext>;
  verifySelfBookingRecipient(
    proofToken: string,
    code: string,
  ): AdapterResult<SelfBookingConsentContext>;
  commitSelfBookingConsent(
    proofToken: string,
    input: SelfBookingCommitInput,
  ): AdapterResult<SelfBookingCommitOutcome>;
  commitProvisionalSelfBookingConsent(
    practiceId: string,
    input: SelfBookingCommitInput,
  ): AdapterResult<SelfBookingCommitOutcome>;
  registerBookingContext(
    practiceId: string,
    booking: BookingContextInput,
  ): AdapterResult<true>;
  createBookingConsentRequest(
    practiceId: string,
    booking: {
      id: string;
      privateToken: string;
      professionalId: string;
      patient: BookingConsentContact;
    },
    options?: { simulateFailure?: boolean },
  ): AdapterResult<BookingConsentIssue>;
  retryBookingConsentSend(
    practiceId: string,
    bookingId: string,
    privateToken: string,
    options?: { simulateFailure?: boolean },
  ): AdapterResult<BookingConsentIssue>;
  copyBookingConsentLink(
    session: MockSession,
    practiceId: string,
    bookingId: string,
  ): AdapterResult<BookingConsentLinkOutcome>;
  sendBookingConsentRequest(
    session: MockSession,
    practiceId: string,
    bookingId: string,
    options?: { simulateFailure?: boolean },
  ): AdapterResult<BookingConsentIssue>;
  reviewConsentRequest(token: string): AdapterResult<PublicConsentRequestView>;
  verifyConsentRequest(
    token: string,
    input: VerifyPatientInput,
  ): AdapterResult<ConsentRequestVerified>;
  recordConsentResponse(
    token: string,
    input: ConsentResponseInput,
  ): AdapterResult<ConsentResponseOutcome>;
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

export function latestConsentEvent(
  events: ConsentEvent[],
  purpose: ConsentPurpose,
): ConsentEvent | null {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event && event.purpose === purpose) {
      return event;
    }
  }
  return null;
}

export function consentPreferenceLabel(
  decision: ConsentDecision | "undeclared",
): string {
  return decision === "undeclared" ? "Sin respuesta" : CONSENT_DECISION_LABELS[decision];
}

export function summarizeConsent(events: ConsentEvent[]): ConsentStatusSummary {
  const purposes: ConsentStatusSummary["purposes"] = {
    care: currentConsentPreference(events, "care"),
    data: currentConsentPreference(events, "data"),
    marketing: currentConsentPreference(events, "marketing"),
  };
  const pendingPurposes = (["care", "data"] as const).filter(
    (purpose) => purposes[purpose] === "undeclared",
  );
  const rejectedPurposes = (["care", "data"] as const).filter(
    (purpose) =>
      purposes[purpose] === "declined" || purposes[purpose] === "withdrawn",
  );
  if (rejectedPurposes.length) {
    return {
      status: "review",
      label: "Consentimientos por revisar",
      pendingPurposes,
      rejectedPurposes,
      purposes,
    };
  }
  if (pendingPurposes.length) {
    return {
      status: "pending",
      label: "Consentimientos pendientes",
      pendingPurposes,
      rejectedPurposes,
      purposes,
    };
  }
  return {
    status: "none",
    label: "",
    pendingPurposes: [],
    rejectedPurposes: [],
    purposes,
  };
}

export function effectiveConsentRequestStatus(
  request: ConsentRequest | null | undefined,
  now: Date = new Date(),
): "none" | ConsentRequestStatus {
  if (!request) {
    return "none";
  }
  if (request.status === "responded") {
    return "responded";
  }
  if (
    request.expiresAt &&
    Date.parse(request.expiresAt) <= now.getTime() &&
    request.status !== "expired"
  ) {
    return "expired";
  }
  return request.status;
}

export function maskEmail(value: string): string {
  const trimmed = value.trim();
  const at = trimmed.indexOf("@");
  if (at <= 0) {
    return trimmed ? "***" : "";
  }
  return `${trimmed.slice(0, 1)}***${trimmed.slice(at)}`;
}

export function consentLink(token: string): string {
  const path = `/preview?consent=${encodeURIComponent(token)}`;
  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}${path}`;
  }
  return path;
}

export function marketingLink(token: string): string {
  const path = `/preview?marketing=${encodeURIComponent(token)}`;
  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}${path}`;
  }
  return path;
}

/** Format an ISO timestamp as a stable `dd/mm/aaaa hh:mm` string. */
export function formatTimestamp(value: string | null): string {
  if (!value || value.length < 16) {
    return "—";
  }
  const datePart = value.slice(0, 10).split("-").reverse().join("/");
  return `${datePart} ${value.slice(11, 16)}`;
}
