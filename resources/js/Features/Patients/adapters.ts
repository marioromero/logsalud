import type { AdapterResult, MockSession } from "../Shared/identity";
import { isValidEmail, isValidPhone, normalizeRut } from "../Shared/agenda";
import {
  CONSENT_PURPOSES,
  NOTICE_VERSION,
  REPRESENTATIVE_RELATIONSHIPS,
  REPRESENTATIVE_VERIFICATION_CODE,
  VERIFICATION_CODE,
  consentLink,
  currentConsentPreference,
  effectiveConsentRequestStatus,
  latestConsentEvent,
  PATIENT_STATUS_LABELS,
  representativeVerifiedContact,
  resolveBookingConsentOwner,
  type BookingConsentContact,
  type BookingConsentIssue,
  type BookingConsentLinkOutcome,
  type BookingConsentRecord,
  type BookingContextInput,
  type ConsentChoice,
  type ConsentDeclarant,
  type ConsentDeliveryAttempt,
  type ConsentEvent,
  type ConsentRequest,
  type ConsentRequestVerified,
  type ConsentRequestOptions,
  type ConsentResponseInput,
  type ConsentResponseOutcome,
  type ConsentVerificationMethod,
  type ContactInput,
  type InvitationSendOptions,
  type MarketingPreferenceView,
  type MarketingWithdrawOutcome,
  type Patient,
  type PatientConsentOutcome,
  type PatientInput,
  type PatientSaveResult,
  type PatientsAdapter,
  type PatientsState,
  type PublicConsentReceipt,
  type PublicConsentRequestStatus,
  type PublicConsentRequestView,
  type SelfBookingCommitInput,
  type SelfBookingCommitOutcome,
  type SelfBookingConsentContext,
  type SelfBookingProofChallenge,
  type SelfBookingStartInput,
  type VerifyPatientInput,
} from "../Shared/patients";
import { PRACTICE_FIXTURES, resolveAccess } from "../Identity/adapters";
import { ownProfile } from "../Agenda/blocks";
import { matchesPublicBookingConsentCapability } from "../Agenda/appointments";
import { assignedProfessionalNames } from "./consentStatus";
import {
  readAllPatientsStates,
  readPatientsState,
  writePatientsState,
} from "./storage";
import { recordConsentEmailAttempt } from "./consentNotifications";

/**
 * Single synthetic patients/consent adapter.
 *
 * Authorization (shared capability resolution), validation, invitation and
 * scoped-code behavior live here so UI components only render state and call
 * these methods. Authoritative identity, uniqueness, token security and mail
 * delivery belong to the backend/integration phases.
 */

const RELATIONSHIP_VALUES = new Set<string>(
  REPRESENTATIVE_RELATIONSHIPS.map((option) => option.value),
);

interface VerifiedConsentSession {
  declarant: ConsentDeclarant;
  declarantName: string;
  relationship?: string;
}

/** Runtime-only verified recipient session; never persisted to browser storage. */
const verifiedConsentSessions = new Map<string, VerifiedConsentSession>();

interface SelfBookingProofSession {
  token: string;
  practiceId: string;
  professionalId: string;
  patient: BookingConsentContact;
  createdAt: string;
  verified: boolean;
  witness: string;
  committed: Map<string, SelfBookingCommitOutcome>;
}

const selfBookingProofs = new Map<string, SelfBookingProofSession>();
const provisionalCommits = new Map<string, SelfBookingCommitOutcome>();
let selfBookingProofSerial = 0;

interface SelfBookingMatch {
  patient?: Patient;
  booking?: BookingConsentRecord;
  declarant: ConsentDeclarant;
  declarantName: string;
  relationship?: string;
  witness: string;
}

function normalizeBookingContact(patient: BookingConsentContact): BookingConsentContact {
  return {
    givenName: patient.givenName.trim(),
    rut: normalizedRutValue(patient.rut),
    email: normalizedEmailValue(patient.email),
    phone: patient.phone.trim(),
  };
}

function normalizedRutValue(value: string): string {
  return normalizeRut(value) ?? value.trim().toUpperCase();
}

function normalizedEmailValue(value: string): string {
  return value.trim().toLowerCase();
}

function mergeConsentEvents(...lists: ConsentEvent[][]): ConsentEvent[] {
  const byId = new Map<string, ConsentEvent>();
  for (const list of lists) {
    for (const event of list) {
      if (!byId.has(event.id)) {
        byId.set(event.id, event);
      }
    }
  }
  return Array.from(byId.values()).sort((left, right) =>
    left.at.localeCompare(right.at),
  );
}

function verifiedBookingOwnerFor(
  state: PatientsState,
  rut: string,
  email: string,
): BookingConsentRecord | undefined {
  if (!email) {
    return undefined;
  }
  return state.bookingConsentRecords.find((record) => {
    if (record.practiceId !== state.practiceId) {
      return false;
    }
    if (record.patientId || record.consentOwnerBookingId) {
      return false;
    }
    return (
      normalizedEmailValue(record.verifiedEmail ?? "") === email &&
      normalizedRutValue(record.rut) === rut
    );
  });
}

function patientVerifiedContacts(patient: Patient): string[] {
  if (patient.status !== "verified") {
    return [];
  }
  const emails = new Set<string>();
  const verifiedEmail = normalizedEmailValue(patient.verifiedEmail ?? "");
  if (verifiedEmail) {
    emails.add(verifiedEmail);
  }
  const representativeEmail = representativeVerifiedContact(patient);
  if (representativeEmail) {
    emails.add(representativeEmail);
  }
  return Array.from(emails);
}

/** Merge verified booking-only history into a legitimately verified patient. */
function reconcileVerifiedBookingHistory(
  state: PatientsState,
  patient: Patient,
): void {
  const emails = new Set(patientVerifiedContacts(patient));
  if (!emails.size) {
    return;
  }
  const rut = normalizedRutValue(patient.rut);
  const matching = state.bookingConsentRecords.filter(
    (record) =>
      record.practiceId === patient.practiceId &&
      (record.patientId === patient.id ||
        (!record.patientId &&
          normalizedRutValue(record.rut) === rut &&
          (record.verifiedEmail
            ? emails.has(normalizedEmailValue(record.verifiedEmail))
            : emails.has(normalizedEmailValue(record.email))))),
  );
  if (!matching.length) {
    return;
  }
  const hasBookingEvents = matching.some((record) => record.consent.length > 0);
  if (hasBookingEvents) {
    patient.consent = mergeConsentEvents(
      patient.consent,
      ...matching.map((record) => record.consent),
    );
  }
  for (const record of matching) {
    record.consent = [];
    record.patientId = patient.id;
    delete record.consentOwnerBookingId;
    if (
      !patient.unsubscribeToken &&
      record.unsubscribeToken &&
      currentConsentPreference(patient.consent, "marketing") === "granted"
    ) {
      patient.unsubscribeToken = record.unsubscribeToken;
    }
  }
}

interface BookingRecipientAuthorization {
  email: string;
  declarant: ConsentDeclarant;
  declarantName: string;
  relationship?: string;
  patient?: Patient;
}

/**
 * Public recipient authorization for a booking link/request. A historical
 * patient association never authorizes an obsolete contact by itself: linked
 * bookings require the current independently verified patient/representative
 * mailbox. Booking-only contexts keep their isolated email-verified history.
 */
function bookingRecipientAuthorization(
  state: PatientsState,
  booking: BookingConsentRecord,
): BookingRecipientAuthorization | null {
  const email = normalizedEmailValue(booking.email);
  if (!email) {
    return null;
  }
  if (booking.patientId) {
    const patient = state.patients.find(
      (item) => item.practiceId === booking.practiceId && item.id === booking.patientId,
    );
    if (!patient || patient.status !== "verified" || !patient.identityVerifiedAt) {
      return null;
    }
    if (
      normalizedEmailValue(patient.email) === email &&
      normalizedEmailValue(patient.verifiedEmail ?? "") === email
    ) {
      return {
        email,
        declarant: "patient",
        declarantName: patient.fullName,
        patient,
      };
    }
    const representativeEmail = representativeVerifiedContact(patient);
    if (representativeEmail && representativeEmail === email && patient.representative) {
      return {
        email,
        declarant: "representative",
        declarantName: patient.representative.name,
        relationship: patient.representative.relationship,
        patient,
      };
    }
    return null;
  }
  return {
    email,
    declarant: "patient",
    declarantName: booking.givenName.trim() || "Titular",
  };
}

function bookingRecipientChanged<T = never>(): AdapterResult<T> {
  return invalid(
    "El contacto de esta reserva ya no coincide con el destinatario verificado vigente. Usa el enlace del paciente vigente.",
  );
}

/** Link a newly email-verified booking to the single verified owner for its contact. */
function linkVerifiedBookingRecipient(
  state: PatientsState,
  booking: BookingConsentRecord,
  at: string,
): void {
  const email = normalizedEmailValue(booking.email);
  const rut = normalizedRutValue(booking.rut);
  const patient = state.patients.find(
    (item) =>
      item.practiceId === state.practiceId && normalizedRutValue(item.rut) === rut,
  );
  if (patient) {
    if (
      patient.status === "verified" &&
      (normalizedEmailValue(patient.verifiedEmail ?? "") === email ||
        representativeVerifiedContact(patient) === email)
    ) {
      booking.patientId = patient.id;
      reconcileVerifiedBookingHistory(state, patient);
      return;
    }
    if (
      patient.status === "provisional" &&
      normalizedEmailValue(patient.email) === email
    ) {
      const applied = applyPatientVerification(
        patient,
        { method: "email_code", code: VERIFICATION_CODE },
        at,
      );
      if (applied.status === "valid") {
        booking.patientId = patient.id;
        reconcileVerifiedBookingHistory(state, patient);
        return;
      }
    }
  }
  const owner = verifiedBookingOwnerFor(state, rut, email);
  if (owner && owner.bookingId !== booking.bookingId) {
    if (booking.consent.length) {
      owner.consent = mergeConsentEvents(owner.consent, booking.consent);
      booking.consent = [];
    }
    booking.consentOwnerBookingId = owner.bookingId;
  } else if (!booking.patientId) {
    delete booking.consentOwnerBookingId;
  }
}

/** Reconcile provisional booking-only declarations only after scoped proof succeeds. */
function reconcileProvisionalBookingEvidence(
  state: PatientsState,
  contact: BookingConsentContact,
): boolean {
  const email = normalizedEmailValue(contact.email);
  const rut = normalizedRutValue(contact.rut);
  if (!email || !rut) {
    return false;
  }
  const candidates = state.bookingConsentRecords.filter(
    (record) =>
      record.practiceId === state.practiceId &&
      !record.patientId &&
      !record.verifiedEmail &&
      normalizedEmailValue(record.email) === email &&
      normalizedRutValue(record.rut) === rut,
  );
  if (!candidates.length) {
    return false;
  }
  const verifiedOwner = state.bookingConsentRecords.find(
    (record) =>
      record.practiceId === state.practiceId &&
      !record.patientId &&
      Boolean(record.verifiedEmail) &&
      normalizedEmailValue(record.verifiedEmail ?? "") === email &&
      normalizedRutValue(record.rut) === rut,
  );
  const existingOwner = verifiedOwner
    ? resolveBookingConsentOwner(state, verifiedOwner).booking
    : undefined;
  const owner =
    existingOwner ??
    candidates.find((record) => record.consent.length > 0) ??
    candidates[0]!;
  const at = new Date().toISOString();
  if (!owner.verifiedEmail) {
    owner.verifiedEmail = email;
  }
  for (const candidate of candidates) {
    if (candidate.bookingId === owner.bookingId) {
      continue;
    }
    if (candidate.consent.length) {
      owner.consent = mergeConsentEvents(owner.consent, candidate.consent);
      candidate.consent = [];
    }
    candidate.verifiedEmail = email;
    candidate.consentOwnerBookingId = owner.bookingId;
    candidate.updatedAt = at;
  }
  owner.updatedAt = at;
  return true;
}

function sameBookingContact(left: BookingConsentContact, right: BookingConsentContact): boolean {
  const a = normalizeBookingContact(left);
  const b = normalizeBookingContact(right);
  return (
    a.givenName === b.givenName &&
    a.rut === b.rut &&
    a.email === b.email &&
    a.phone === b.phone
  );
}

function matchSelfBookingRecipient(
  state: PatientsState,
  contact: BookingConsentContact,
): SelfBookingMatch {
  const rut = normalizedRutValue(contact.rut);
  const email = normalizedEmailValue(contact.email);
  const patient = state.patients.find(
    (item) => item.practiceId === state.practiceId && normalizedRutValue(item.rut) === rut,
  );
  const bookingOwner = verifiedBookingOwnerFor(state, rut, email);
  if (patient) {
    const representativeEmail = representativeVerifiedContact(patient);
    if (
      patient.status === "verified" &&
      representativeEmail &&
      representativeEmail === email &&
      patient.representative
    ) {
      return {
        patient,
        booking: bookingOwner,
        declarant: "representative",
        declarantName: patient.representative.name,
        relationship: patient.representative.relationship,
        witness: `${patient.id}:rep:${representativeEmail}:${patient.identityVerifiedAt ?? ""}`,
      };
    }
    if (
      patient.status === "verified" &&
      normalizedEmailValue(patient.email) === email &&
      normalizedEmailValue(patient.verifiedEmail ?? "") === email
    ) {
      return {
        patient,
        booking: bookingOwner,
        declarant: "patient",
        declarantName: patient.fullName,
        witness: `${patient.id}:verified:${normalizedEmailValue(patient.verifiedEmail ?? "")}`,
      };
    }
    if (
      patient.status === "provisional" &&
      normalizedEmailValue(patient.email) === email
    ) {
      return {
        patient,
        booking: bookingOwner,
        declarant: "patient",
        declarantName: patient.fullName,
        witness: `${patient.id}:provisional:${normalizedEmailValue(patient.email)}`,
      };
    }
  }
  if (bookingOwner) {
    return {
      booking: bookingOwner,
      declarant: "patient",
      declarantName: bookingOwner.givenName.trim() || contact.givenName.trim() || "Titular",
      witness: `booking:${bookingOwner.bookingId}:${email}:${rut}`,
    };
  }
  return {
    declarant: "patient",
    declarantName: contact.givenName.trim() || "Titular",
    witness: `new:${rut}:${email}`,
  };
}

function selfBookingContextFor(
  practiceId: string,
  session: SelfBookingProofSession,
  match: SelfBookingMatch,
): SelfBookingConsentContext {
  const events = mergeConsentEvents(
    match.patient ? match.patient.consent : [],
    match.booking ? match.booking.consent : [],
  );
  const current = currentMap(events);
  const requiredPurposes = (["care", "data"] as const).filter(
    (purpose) => current[purpose] !== "granted",
  );
  const firstCapture = events.length === 0;
  const needsConsent = requiredPurposes.length > 0;
  return {
    proofToken: session.token,
    practiceName: PRACTICE_FIXTURES[practiceId]?.displayName ?? "",
    noticeVersion: NOTICE_VERSION,
    patientName: match.patient
      ? match.patient.fullName
      : match.booking
        ? match.booking.givenName.trim() || session.patient.givenName.trim() || "Titular"
        : match.declarantName || session.patient.givenName.trim() || "Titular",
    declarant: match.declarant,
    declarantName: match.declarantName,
    representativeRelationship: match.relationship,
    current,
    history: clone(events),
    requiredPurposes: [...requiredPurposes],
    optionalMarketing:
      needsConsent && (firstCapture || current.marketing === "undeclared"),
    needsConsent,
    assignedProfessionals: match.patient
      ? assignedProfessionalNames(practiceId, match.patient.authorizedProfessionalIds)
      : [],
  };
}

function requireSelfBookingProof(
  proofToken: string,
  patient?: BookingConsentContact,
):
  | {
      session: SelfBookingProofSession;
      state: PatientsState;
      match: SelfBookingMatch;
    }
  | { error: AdapterResult<never> } {
  const token = proofToken.trim();
  const session = selfBookingProofs.get(token);
  if (!session) {
    return { error: invalid("La verificación expiró. Intenta nuevamente.") };
  }
  if (!session.verified) {
    return { error: invalid("Verifica tu identidad antes de continuar.") };
  }
  if (patient && !sameBookingContact(session.patient, patient)) {
    return { error: invalid("Los datos de contacto cambiaron. Verifica nuevamente.") };
  }
  const state = readPatientsState(session.practiceId);
  let match = matchSelfBookingRecipient(state, session.patient);
  if (match.witness !== session.witness) {
    return { error: invalid("La verificación expiró. Intenta nuevamente.") };
  }
  if (reconcileProvisionalBookingEvidence(state, session.patient)) {
    writePatientsState(state);
    match = matchSelfBookingRecipient(state, session.patient);
    session.witness = match.witness;
  }
  return { session, state, match };
}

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

function addDays(iso: string, days: number): string {
  return new Date(Date.parse(iso) + days * 24 * 60 * 60 * 1000).toISOString();
}

function authorize(
  session: MockSession,
  practiceId: string,
): { state: PatientsState } | { error: AdapterResult<never> } {
  const access = resolveAccess(session, "patients", practiceId);
  if (!access.allowed) {
    return { error: forbidden(access.message) };
  }
  return { state: readPatientsState(practiceId) };
}

/**
 * Server-shaped record scope: the shared capability helper authorizes the
 * role/practice, then the synthetic record scope limits the target patient.
 */
function authorizePatient(
  session: MockSession,
  practiceId: string,
  patientId: string,
): { state: PatientsState; patient: Patient } | { error: AdapterResult<never> } {
  const scoped = authorize(session, practiceId);
  if ("error" in scoped) {
    return scoped;
  }
  const patient = findPatient(scoped.state, patientId);
  if (!patient) {
    return { error: { status: "error", message: "El paciente ya no existe." } };
  }
  if (!patient.authorizedProfessionalIds.includes(session.userId)) {
    return { error: forbidden("No tiene acceso a la ficha de este paciente.") };
  }
  return { state: scoped.state, patient };
}

function applyPatientVerification(
  patient: Patient,
  input: VerifyPatientInput,
  at: string,
): AdapterResult<true> {
  if (input.method === "email_code") {
    if ((input.code ?? "").trim() !== VERIFICATION_CODE) {
      return invalid(
        "Código de verificación incorrecto. Revisa el código recibido (simulación).",
        "code",
      );
    }
    patient.verifiedEmail = patient.email.trim().toLowerCase();
  } else if (input.method === "representative") {
    const rep = normalizeRepresentative(
      "representative",
      input.representativeName ?? "",
      input.representativeRelationship ?? "",
    );
    if ("error" in rep) {
      return rep.error;
    }
    if (!input.declaration) {
      return invalid(
        "Confirme la declaración de autoridad del representante.",
        "declaration",
      );
    }
    patient.representative = {
      name: rep.name,
      relationship: rep.relationship,
      verifiedAt: at,
    };
  } else {
    return invalid("Seleccione un método de verificación válido.");
  }
  patient.status = "verified";
  patient.identityVerifiedAt = at;
  if (patient.invitation) {
    patient.invitation.status = "verified";
  }
  patient.updatedAt = at;
  return { status: "valid", data: true };
}

function nextPatientId(state: PatientsState): string {
  let index = 1;
  while (state.patients.some((patient) => patient.id === `pac-custom-${index}`)) {
    index += 1;
  }
  return `pac-custom-${index}`;
}

function validatePatient(
  input: PatientInput,
):
  | { value: { fullName: string; rut: string; email: string; phone: string } }
  | { error: AdapterResult<never> } {
  const fullName = input.fullName.trim();
  if (fullName.length < 2) {
    return { error: invalid("Ingrese el nombre completo del paciente.", "fullName") };
  }
  const rut = normalizeRut(input.rut);
  if (!rut) {
    return {
      error: invalid("Ingrese un RUT chileno válido (por ejemplo 12.345.678-5).", "rut"),
    };
  }
  const email = input.email.trim().toLowerCase();
  if (!isValidEmail(email)) {
    return { error: invalid("Ingrese un correo electrónico válido.", "email") };
  }
  const phone = input.phone.trim();
  if (!isValidPhone(phone)) {
    return { error: invalid("Ingrese un teléfono de contacto válido.", "phone") };
  }
  return { value: { fullName, rut, email, phone } };
}

function validateContact(
  input: ContactInput,
): { value: { email: string; phone: string } } | { error: AdapterResult<never> } {
  const email = input.email.trim().toLowerCase();
  if (!isValidEmail(email)) {
    return { error: invalid("Ingrese un correo electrónico válido.", "email") };
  }
  const phone = input.phone.trim();
  if (!isValidPhone(phone)) {
    return { error: invalid("Ingrese un teléfono de contacto válido.", "phone") };
  }
  return { value: { email, phone } };
}

function issueUnsubscribeToken(
  practiceId: string,
  patient: Patient,
): string {
  patient.tokenSerial += 1;
  return `baja-${practiceId}-${patient.id}-${patient.tokenSerial}`;
}

function issueBookingUnsubscribeToken(
  practiceId: string,
  booking: BookingConsentRecord,
): string {
  booking.tokenSerial += 1;
  return `baja-${practiceId}-res-${booking.bookingId}-${booking.tokenSerial}`;
}

function findPatient(
  state: PatientsState,
  patientId: string,
): Patient | undefined {
  return state.patients.find((patient) => patient.id === patientId);
}

function pushUnique(list: string[], token: string | null | undefined): void {
  if (token && !list.includes(token)) {
    list.push(token);
  }
}

interface ResolvedMarketingToken {
  state: PatientsState;
  scope: "patient" | "public_booking";
  patient?: Patient;
  receipt?: PublicConsentReceipt;
  booking?: BookingConsentRecord;
}

function resolveMarketingToken(
  raw: string,
): { resolved: ResolvedMarketingToken } | { error: AdapterResult<never> } {
  const token = raw.trim();
  if (!token) {
    return { error: invalid("Ingresa el código de baja de marketing.") };
  }
  for (const state of readAllPatientsStates()) {
    if (state.revokedTokens.includes(token)) {
      return {
        error: invalid(
          "El código de baja fue revocado por un cambio de contacto. Solicita un nuevo código a la consulta.",
        ),
      };
    }
    const patient = state.patients.find((item) => item.unsubscribeToken === token);
    if (patient) {
      return {
        resolved: { state, scope: "patient", patient },
      };
    }
    const receipt = state.receipts.find((item) => item.unsubscribeToken === token);
    if (receipt) {
      return {
        resolved: { state, scope: "public_booking", receipt },
      };
    }
    const booking = state.bookingConsentRecords.find(
      (item) => item.unsubscribeToken === token,
    );
    if (booking) {
      return {
        resolved: { state, scope: "public_booking", booking },
      };
    }
  }
  return {
    error: invalid("El código de baja no es válido o ya no está disponible."),
  };
}

function marketingPreferenceFor(resolved: ResolvedMarketingToken): MarketingPreferenceView {
  const events = resolved.patient
    ? resolved.patient.consent
    : resolved.receipt
      ? resolved.receipt.events
      : resolved.booking
        ? resolveBookingConsentOwner(resolved.state, resolved.booking).events
        : [];
  const marketing = currentConsentPreference(events, "marketing");
  return {
    scope: resolved.scope,
    practiceId: resolved.state.practiceId,
    marketing,
    canWithdraw: marketing === "granted",
    alreadyWithdrawn: marketing === "withdrawn",
  };
}

function normalizeRepresentative(
  declarant: ConsentDeclarant,
  name: string,
  relationship: string,
): { name: string; relationship: string } | { error: AdapterResult<never> } {
  if (declarant !== "representative") {
    return { name: "", relationship: "" };
  }
  const cleanName = name.trim();
  if (cleanName.length < 2) {
    return {
      error: invalid("Ingrese el nombre de la persona representante.", "representativeName"),
    };
  }
  if (!RELATIONSHIP_VALUES.has(relationship)) {
    return {
      error: invalid(
        "Seleccione el vínculo o autoridad del representante.",
        "representativeRelationship",
      ),
    };
  }
  return { name: cleanName, relationship };
}

function consentEventFor(
  id: string,
  purpose: ConsentEvent["purpose"],
  decision: ConsentEvent["decision"],
  at: string,
  declarant: ConsentDeclarant,
  declarantName: string,
  relationship: string | undefined,
  recorder: ConsentEvent["recorder"],
  recorderName: string,
  channel: ConsentEvent["channel"],
): ConsentEvent {
  return {
    id,
    purpose,
    noticeVersion: NOTICE_VERSION,
    decision,
    at,
    declarant,
    declarantName,
    representativeRelationship: relationship || undefined,
    recorder,
    recorderName,
    channel,
  };
}

function consentMethodList(
  request: ConsentRequest,
  patient: Patient | undefined,
  owner: "patient" | "booking",
): ConsentVerificationMethod[] {
  if (owner === "booking" || !patient) {
    return ["email_code"];
  }
  if (request.recipient === "representative") {
    return representativeVerifiedContact(patient) ? ["representative"] : [];
  }
  return ["email_code"];
}

function ensurePatientConsentRequest(
  practiceId: string,
  patient: Patient,
  now: Date,
  options?: ConsentRequestOptions,
): { request?: ConsentRequest; error?: AdapterResult<never> } {
  const requestedRecipient: "patient" | "representative" =
    options?.recipient === "representative" ? "representative" : "patient";
  const verifiedRepresentativeContact = representativeVerifiedContact(patient);
  if (requestedRecipient === "representative" && !verifiedRepresentativeContact) {
    return {
      error: invalid(
        "El paciente no tiene un representante con contacto verificado.",
        "recipient",
      ),
    };
  }
  const recipientEmail =
    requestedRecipient === "representative"
      ? verifiedRepresentativeContact!
      : patient.email.trim().toLowerCase();
  const latest = patient.consentRequests[patient.consentRequests.length - 1];
  const status = effectiveConsentRequestStatus(latest, now);
  if (
    latest &&
    latest.recipient === requestedRecipient &&
    latest.recipientEmail === recipientEmail &&
    status !== "expired" &&
    status !== "responded" &&
    status !== "none"
  ) {
    return { request: latest };
  }
  const serial = patient.consentRequests.length + 1;
  const at = now.toISOString();
  const recipientName =
    requestedRecipient === "representative" && patient.representative
      ? patient.representative.name
      : patient.fullName;
  const directEligible =
    patient.status === "verified" &&
    Boolean(patient.identityVerifiedAt) &&
    (requestedRecipient === "representative"
      ? Boolean(patient.representative) &&
        verifiedRepresentativeContact === recipientEmail
      : recipientEmail === patient.email.trim().toLowerCase() &&
        patient.verifiedEmail !== null &&
        patient.verifiedEmail.trim().toLowerCase() === recipientEmail);
  const request: ConsentRequest = {
    id: `consentreq-${patient.id}-${serial}`,
    token: `consent-${practiceId}-${patient.id}-${serial}`,
    directToken: `direct-${practiceId}-${patient.id}-${serial}`,
    directEligible,
    status: "link_generated",
    recipient: requestedRecipient,
    recipientName,
    recipientEmail,
    createdAt: at,
    updatedAt: at,
    sentAt: null,
    lastAttemptAt: null,
    attempts: 0,
    lastError: null,
    expiresAt: addDays(at, 7),
    respondedAt: null,
    deliveryChannel: null,
    deliveryAttempts: [],
  };
  for (const previous of patient.consentRequests) {
    verifiedConsentSessions.delete(previous.token);
    verifiedConsentSessions.delete(previous.directToken);
  }
  patient.consentRequests.push(request);
  return { request };
}

function ensureBookingConsentRequest(
  practiceId: string,
  booking: BookingConsentRecord,
  now: Date,
  authorization: BookingRecipientAuthorization,
): ConsentRequest {
  const latest = booking.requests[booking.requests.length - 1];
  const status = effectiveConsentRequestStatus(latest, now);
  if (latest && status !== "expired" && status !== "responded" && status !== "none") {
    return latest;
  }
  const serial = booking.requests.length + 1;
  const at = now.toISOString();
  const request: ConsentRequest = {
    id: `consentreq-${practiceId}-res-${booking.bookingId}-${serial}`,
    token: `consent-${practiceId}-res-${booking.bookingId}-${serial}`,
    directToken: `direct-${practiceId}-res-${booking.bookingId}-${serial}`,
    directEligible: false,
    status: "link_generated",
    recipient: authorization.declarant === "representative" ? "representative" : "patient",
    recipientName:
      authorization.declarant === "representative"
        ? authorization.declarantName
        : authorization.patient?.fullName ?? booking.givenName,
    recipientEmail: authorization.email,
    createdAt: at,
    updatedAt: at,
    sentAt: null,
    lastAttemptAt: null,
    attempts: 0,
    lastError: null,
    expiresAt: addDays(at, 7),
    respondedAt: null,
    deliveryChannel: null,
    deliveryAttempts: [],
  };
  for (const previous of booking.requests) {
    verifiedConsentSessions.delete(previous.token);
    verifiedConsentSessions.delete(previous.directToken);
  }
  booking.requests.push(request);
  return request;
}

function applySendAttempt(
  request: ConsentRequest,
  now: Date,
  simulateFailure: boolean,
  context: { practiceId: string; owner: "patient" | "booking" },
): boolean {
  const at = now.toISOString();
  request.attempts += 1;
  request.lastAttemptAt = at;
  request.updatedAt = at;
  const attempt: ConsentDeliveryAttempt = {
    id: `${request.id}-attempt-${request.attempts}`,
    at,
    channel: "email",
    target: request.recipientEmail,
    success: !simulateFailure,
    error: simulateFailure ? "No se pudo enviar el correo." : null,
  };
  request.deliveryAttempts.push(attempt);
  let sent = true;
  if (simulateFailure) {
    request.lastError = "No se pudo enviar el correo.";
    if (!request.sentAt && request.status !== "sent" && request.status !== "responded") {
      request.status = "send_error";
    }
    sent = false;
  } else {
    request.status = "sent";
    request.sentAt = at;
    request.lastError = null;
    request.deliveryChannel = "email";
  }
  recordConsentEmailAttempt({
    practiceId: context.practiceId,
    owner: context.owner,
    request,
    success: sent,
  });
  return sent;
}

function hasSuccessfulEmailDelivery(request: ConsentRequest): boolean {
  return (
    Boolean(request.sentAt) &&
    request.deliveryChannel === "email" &&
    request.deliveryAttempts.some(
      (attempt) =>
        attempt.success &&
        attempt.channel === "email" &&
        attempt.target === request.recipientEmail,
    )
  );
}

function directEmailRecipientVerified(
  request: ConsentRequest,
  patient: Patient | undefined,
): boolean {
  if (!patient || patient.status !== "verified" || !patient.identityVerifiedAt) {
    return false;
  }
  if (request.recipient === "patient") {
    const contact = patient.email.trim().toLowerCase();
    return (
      request.recipientEmail === contact &&
      patient.verifiedEmail !== null &&
      patient.verifiedEmail.trim().toLowerCase() === contact
    );
  }
  return (
    request.recipient === "representative" &&
    Boolean(patient.representative) &&
    representativeVerifiedContact(patient) === request.recipientEmail
  );
}

function requestDirectCapable(
  request: ConsentRequest,
  owner: "patient" | "booking",
  patient: Patient | undefined,
): boolean {
  return (
    owner === "patient" &&
    request.directEligible &&
    hasSuccessfulEmailDelivery(request) &&
    directEmailRecipientVerified(request, patient)
  );
}

function findBookingRecord(
  state: PatientsState,
  practiceId: string,
  bookingId: string,
): BookingConsentRecord | undefined {
  return state.bookingConsentRecords.find(
    (item) => item.bookingId === bookingId && item.practiceId === practiceId,
  );
}

function authorizeBookingConsent(
  session: MockSession,
  practiceId: string,
  bookingId: string,
):
  | { state: PatientsState; booking: BookingConsentRecord }
  | { error: AdapterResult<never> } {
  if (session.practiceId !== practiceId || !session.practiceIds.includes(practiceId)) {
    return { error: forbidden("No tiene acceso a datos de otra consulta.") };
  }
  const patientsAccess = resolveAccess(session, "patients", practiceId);
  if (!patientsAccess.allowed) {
    return { error: forbidden(patientsAccess.message) };
  }
  const agendaAccess = resolveAccess(session, "agenda", practiceId);
  if (!agendaAccess.allowed) {
    return { error: forbidden(agendaAccess.message) };
  }
  const state = readPatientsState(practiceId);
  const booking = findBookingRecord(state, practiceId, bookingId);
  if (!booking) {
    return { error: { status: "error", message: "La reserva ya no está disponible." } };
  }
  if (ownProfile(session) !== booking.professionalId) {
    return {
      error: forbidden("No tiene acceso al consentimiento de esta reserva."),
    };
  }
  return { state, booking };
}

function bookingIssue(
  booking: BookingConsentRecord,
  request: ConsentRequest,
  sent: boolean,
): BookingConsentIssue {
  return {
    bookingId: booking.bookingId,
    request: clone(request),
    link: consentLink(request.token),
    sent,
    error: sent ? null : "No se pudo enviar el correo.",
  };
}

type ConsentLocateStatus = "ok" | "invalid" | "expired" | "revoked" | "responded";

interface LocatedConsentRequest {
  status: ConsentLocateStatus;
  state?: PatientsState;
  request?: ConsentRequest;
  owner?: "patient" | "booking";
  patient?: Patient;
  booking?: BookingConsentRecord;
  direct: boolean;
}

function locateConsentRequest(raw: string, now: Date = new Date()): LocatedConsentRequest {
  const token = raw.trim();
  if (!token) {
    return { status: "invalid", direct: false };
  }
  for (const state of readAllPatientsStates()) {
    if (state.revokedTokens.includes(token)) {
      return { status: "revoked", direct: false };
    }
    for (const patient of state.patients) {
      const request = patient.consentRequests.find(
        (item) => item.token === token || item.directToken === token,
      );
      if (request) {
        if (request !== patient.consentRequests[patient.consentRequests.length - 1]) {
          return { status: "invalid", direct: false };
        }
        if (
          request.recipient === "representative" &&
          !representativeVerifiedContact(patient)
        ) {
          return { status: "invalid", direct: false };
        }
        const direct =
          request.directToken === token &&
          requestDirectCapable(request, "patient", patient);
        const status = effectiveConsentRequestStatus(request, now);
        if (status === "expired") {
          return { status: "expired", state, request, owner: "patient", patient, direct: false };
        }
        if (status === "responded") {
          return { status: "responded", state, request, owner: "patient", patient, direct: false };
        }
        return { status: "ok", state, request, owner: "patient", patient, direct };
      }
    }
    for (const booking of state.bookingConsentRecords) {
      const request = booking.requests.find(
        (item) => item.token === token || item.directToken === token,
      );
      if (request) {
        if (request !== booking.requests[booking.requests.length - 1]) {
          return { status: "invalid", direct: false };
        }
        const authorization = bookingRecipientAuthorization(state, booking);
        if (
          !authorization ||
          normalizedEmailValue(request.recipientEmail) !== authorization.email
        ) {
          return { status: "invalid", direct: false };
        }
        const status = effectiveConsentRequestStatus(request, now);
        if (status === "expired") {
          return { status: "expired", state, request, owner: "booking", booking, direct: false };
        }
        if (status === "responded") {
          return { status: "responded", state, request, owner: "booking", booking, direct: false };
        }
        return { status: "ok", state, request, owner: "booking", booking, direct: false };
      }
    }
  }
  return { status: "invalid", direct: false };
}

function publicStatus(status: ConsentLocateStatus): PublicConsentRequestStatus {
  if (status === "ok") {
    return "verification_required";
  }
  return status;
}

function safeLocateError(status: ConsentLocateStatus): AdapterResult<never> {
  if (status === "revoked") {
    return invalid(
      "El enlace fue revocado por un cambio de contacto. Solicita un nuevo enlace a la consulta.",
    );
  }
  if (status === "expired") {
    return invalid("El enlace expiró. Solicita un nuevo enlace a la consulta.");
  }
  if (status === "responded") {
    return invalid("Este enlace ya fue utilizado para responder.");
  }
  return invalid("El enlace no es válido. Solicita un nuevo enlace a la consulta.");
}

function currentMap(events: ConsentEvent[]): Record<
  ConsentEvent["purpose"],
  "granted" | "declined" | "withdrawn" | "undeclared"
> {
  return {
    care: currentConsentPreference(events, "care"),
    data: currentConsentPreference(events, "data"),
    marketing: currentConsentPreference(events, "marketing"),
  };
}

export function createMockPatientsAdapter(): PatientsAdapter {
  return {
    load(session: MockSession, practiceId: string): AdapterResult<PatientsState> {
      const scoped = authorize(session, practiceId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const visible = scoped.state.patients.filter((patient) =>
        patient.authorizedProfessionalIds.includes(session.userId),
      );
      return {
        status: "valid",
        data: {
          ...clone(scoped.state),
          patients: clone(visible),
          receipts: [],
          bookingConsentRecords: [],
          revokedTokens: [],
        },
      };
    },

    loadPatient(
      session: MockSession,
      practiceId: string,
      patientId: string,
    ): AdapterResult<Patient> {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      return { status: "valid", data: clone(scoped.patient) };
    },

    createPatient(
      session: MockSession,
      practiceId: string,
      input: PatientInput,
    ): PatientSaveResult {
      const scoped = authorize(session, practiceId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const state = scoped.state;
      const validated = validatePatient(input);
      if ("error" in validated) {
        return validated.error;
      }
      const { fullName, rut, email, phone } = validated.value;
      const existing = state.patients.find((patient) => patient.rut === rut);
      if (existing) {
        if (!existing.authorizedProfessionalIds.includes(session.userId)) {
          return {
            status: "conflict",
            message:
              "Ya existe un registro con ese RUT en la consulta. No se sobrescribió la ficha existente y no tienes acceso a ese registro.",
            existingPatientId: "",
            existingStatus: existing.status,
          };
        }
        return {
          status: "conflict",
          message: `Ya existe un registro con ese RUT en estado ${PATIENT_STATUS_LABELS[existing.status]}. No se sobrescribió la ficha existente; ábrela para revisar o actualizar su contacto.`,
          existingPatientId: existing.id,
          existingStatus: existing.status,
        };
      }
      const at = new Date().toISOString();
      const patient: Patient = {
        id: nextPatientId(state),
        practiceId,
        authorizedProfessionalIds: [session.userId],
        fullName,
        rut,
        email,
        phone,
        status: "provisional",
        identityVerifiedAt: null,
        verifiedEmail: null,
        representative: null,
        invitation: null,
        unsubscribeToken: null,
        tokenSerial: 0,
        consent: [],
        consentRequests: [],
        createdAt: at,
        updatedAt: at,
      };
      state.patients.push(patient);
      writePatientsState(state);
      return { status: "valid", data: clone(patient) };
    },

    updateContact(
      session: MockSession,
      practiceId: string,
      patientId: string,
      input: ContactInput,
    ): AdapterResult<Patient> {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const { state, patient } = scoped;
      const validated = validateContact(input);
      if ("error" in validated) {
        return validated.error;
      }
      const { email, phone } = validated.value;
      if (patient.email === email && patient.phone === phone) {
        return { status: "valid", data: clone(patient) };
      }

      const at = new Date().toISOString();
      const wasVerified = patient.status === "verified";
      const hadInvitation = patient.invitation !== null;
      const hadUnsubscribe = patient.unsubscribeToken !== null;
      pushUnique(state.revokedTokens, patient.invitation?.token);
      pushUnique(state.revokedTokens, patient.unsubscribeToken);
      for (const request of patient.consentRequests) {
        pushUnique(state.revokedTokens, request.token);
        pushUnique(state.revokedTokens, request.directToken);
        verifiedConsentSessions.delete(request.token);
        verifiedConsentSessions.delete(request.directToken);
        if (request.status !== "responded" && request.status !== "expired") {
          request.status = "expired";
          request.updatedAt = at;
        }
      }

      patient.email = email;
      patient.phone = phone;
      patient.verifiedEmail = null;
      if (wasVerified) {
        // A verified contact change requires re-verification of the new contact.
        patient.status = "provisional";
        patient.identityVerifiedAt = null;
      }
      if (hadInvitation || wasVerified) {
        const attempts = (patient.invitation?.attempts ?? 0) + 1;
        patient.invitation = {
          token: `invite-${practiceId}-${patient.id}-${attempts}`,
          status: "pending",
          sentAt: at,
          expiresAt: addDays(at, 7),
          attempts,
          lastError: null,
        };
      }
      if (hadUnsubscribe || wasVerified) {
        patient.unsubscribeToken = issueUnsubscribeToken(practiceId, patient);
      }
      for (const booking of state.bookingConsentRecords) {
        if (booking.patientId !== patient.id) {
          continue;
        }
        pushUnique(state.revokedTokens, booking.unsubscribeToken);
        for (const request of booking.requests) {
          pushUnique(state.revokedTokens, request.token);
          pushUnique(state.revokedTokens, request.directToken);
          verifiedConsentSessions.delete(request.token);
          verifiedConsentSessions.delete(request.directToken);
          if (request.status !== "responded" && request.status !== "expired") {
            request.status = "expired";
            request.updatedAt = at;
          }
        }
        booking.verifiedEmail = null;
        booking.updatedAt = at;
      }
      patient.updatedAt = at;
      writePatientsState(state);
      return { status: "valid", data: clone(patient) };
    },

    sendInvitation(
      session: MockSession,
      practiceId: string,
      patientId: string,
      options?: InvitationSendOptions,
    ): AdapterResult<Patient> {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const { state, patient } = scoped;
      if (patient.status === "verified") {
        return invalid("El paciente ya está verificado; no requiere invitación de enrolamiento.");
      }
      if (options?.simulateFailure) {
        return {
          status: "error",
          message:
            "No se pudo enviar la invitación. El enrolamiento se conserva; puedes reintentar.",
        };
      }
      const at = new Date().toISOString();
      const existing = patient.invitation;
      const stillPending =
        existing !== null &&
        existing.status === "pending" &&
        existing.expiresAt !== null &&
        Date.parse(existing.expiresAt) > Date.parse(at);
      const attempts = (existing?.attempts ?? 0) + 1;
      const token = stillPending
        ? existing!.token
        : `invite-${practiceId}-${patient.id}-${attempts}`;
      patient.invitation = {
        token,
        status: "pending",
        sentAt: at,
        expiresAt: addDays(at, 7),
        attempts,
        lastError: null,
      };
      patient.updatedAt = at;
      writePatientsState(state);
      return { status: "valid", data: clone(patient) };
    },

    verifyPatient(
      session: MockSession,
      practiceId: string,
      patientId: string,
      input: VerifyPatientInput,
    ): AdapterResult<Patient> {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const { state, patient } = scoped;
      if (patient.status === "verified") {
        return invalid("El paciente ya está verificado.");
      }
      const applied = applyPatientVerification(
        patient,
        input,
        new Date().toISOString(),
      );
      if (applied.status !== "valid") {
        return applied;
      }
      reconcileVerifiedBookingHistory(state, patient);
      writePatientsState(state);
      return { status: "valid", data: clone(patient) };
    },

    copyConsentLink(
      session: MockSession,
      practiceId: string,
      patientId: string,
      options?: ConsentRequestOptions,
    ): AdapterResult<PatientConsentOutcome> {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const { state, patient } = scoped;
      const now = new Date();
      const prepared = ensurePatientConsentRequest(practiceId, patient, now, options);
      if (prepared.error || !prepared.request) {
        return prepared.error ?? invalid("No se pudo generar el enlace de consentimiento.");
      }
      prepared.request.updatedAt = now.toISOString();
      patient.updatedAt = now.toISOString();
      writePatientsState(state);
      return {
        status: "valid",
        data: {
          patient: clone(patient),
          request: clone(prepared.request),
          link: consentLink(prepared.request.token),
        },
      };
    },

    sendConsentRequest(
      session: MockSession,
      practiceId: string,
      patientId: string,
      options?: ConsentRequestOptions,
    ): AdapterResult<PatientConsentOutcome> {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const { state, patient } = scoped;
      const now = new Date();
      const prepared = ensurePatientConsentRequest(practiceId, patient, now, options);
      if (prepared.error || !prepared.request) {
        return prepared.error ?? invalid("No se pudo generar la solicitud de consentimiento.");
      }
      const sent = applySendAttempt(
        prepared.request,
        now,
        Boolean(options?.simulateFailure),
        { practiceId, owner: "patient" },
      );
      patient.updatedAt = now.toISOString();
      writePatientsState(state);
      if (!sent) {
        return {
          status: "error",
          message: "No se pudo enviar el correo.",
        };
      }
      return {
        status: "valid",
        data: {
          patient: clone(patient),
          request: clone(prepared.request),
          link: consentLink(prepared.request.token),
        },
      };
    },

    beginSelfBookingVerification(
      practiceId: string,
      input: SelfBookingStartInput,
    ): AdapterResult<SelfBookingProofChallenge> {
      const normalized = normalizeBookingContact(input.patient);
      if (normalized.givenName.length < 2) {
        return invalid("Ingrese el nombre o nombre de pila.");
      }
      if (!normalizeRut(input.patient.rut)) {
        return invalid("Ingrese un RUT chileno válido (por ejemplo 12.345.678-5).");
      }
      if (!isValidEmail(normalized.email)) {
        return invalid("Ingrese un correo electrónico válido.");
      }
      if (!isValidPhone(normalized.phone)) {
        return invalid("Ingrese un teléfono de contacto válido.");
      }
      const state = readPatientsState(practiceId);
      const match = matchSelfBookingRecipient(state, normalized);
      const practiceName = PRACTICE_FIXTURES[practiceId]?.displayName ?? "";
      for (const existing of selfBookingProofs.values()) {
        if (
          existing.practiceId === practiceId &&
          existing.verified &&
          existing.witness === match.witness &&
          sameBookingContact(existing.patient, normalized)
        ) {
          return {
            status: "valid",
            data: {
              proofToken: existing.token,
              practiceName,
              noticeVersion: NOTICE_VERSION,
              verified: true,
            },
          };
        }
      }
      selfBookingProofSerial += 1;
      const token = `autoagenda-${practiceId}-${selfBookingProofSerial}`;
      const session: SelfBookingProofSession = {
        token,
        practiceId,
        professionalId: input.professionalId,
        patient: normalized,
        createdAt: new Date().toISOString(),
        verified: false,
        witness: match.witness,
        committed: new Map(),
      };
      selfBookingProofs.set(token, session);
      return {
        status: "valid",
        data: {
          proofToken: token,
          practiceName,
          noticeVersion: NOTICE_VERSION,
          verified: false,
        },
      };
    },

    validateSelfBookingProof(
      proofToken: string,
      patient: BookingConsentContact,
    ): AdapterResult<SelfBookingConsentContext> {
      const required = requireSelfBookingProof(proofToken, patient);
      if ("error" in required) {
        return required.error;
      }
      return {
        status: "valid",
        data: selfBookingContextFor(
          required.session.practiceId,
          required.session,
          required.match,
        ),
      };
    },

    verifySelfBookingRecipient(
      proofToken: string,
      code: string,
    ): AdapterResult<SelfBookingConsentContext> {
      const session = selfBookingProofs.get(proofToken.trim());
      if (!session) {
        return invalid("La verificación expiró. Intenta nuevamente.");
      }
      const state = readPatientsState(session.practiceId);
      let match = matchSelfBookingRecipient(state, session.patient);
      if (match.witness !== session.witness) {
        return invalid("La verificación expiró. Intenta nuevamente.");
      }
      if (!session.verified) {
        if (code.trim() !== VERIFICATION_CODE) {
          return invalid(
            "Código de verificación incorrecto. Revisa el código recibido (simulación).",
            "code",
          );
        }
        session.verified = true;
        if (reconcileProvisionalBookingEvidence(state, session.patient)) {
          writePatientsState(state);
          match = matchSelfBookingRecipient(state, session.patient);
        }
      }
      session.witness = match.witness;
      return {
        status: "valid",
        data: selfBookingContextFor(session.practiceId, session, match),
      };
    },

    commitSelfBookingConsent(
      proofToken: string,
      input: SelfBookingCommitInput,
    ): AdapterResult<SelfBookingCommitOutcome> {
      const required = requireSelfBookingProof(proofToken, input.patient);
      if ("error" in required) {
        return required.error;
      }
      const { session, state, match } = required;
      const previous = session.committed.get(input.bookingId);
      if (previous) {
        return {
          status: "valid",
          data: clone({ ...previous, events: [] }),
        };
      }
      if (input.simulateFailure) {
        return {
          status: "error",
          message: "No se pudo guardar. Intenta nuevamente.",
        };
      }
      const context = selfBookingContextFor(session.practiceId, session, match);
      for (const purpose of context.requiredPurposes) {
        if (input.choices[purpose] !== "accept") {
          return invalid(
            "Para reservar en línea, se requieren las autorizaciones de atención y datos. Puedes contactar a la consulta.",
            "choices",
          );
        }
      }
      const now = new Date();
      const at = now.toISOString();
      const contact = normalizeBookingContact(input.patient);
      if (match.patient) {
        if (match.patient.status === "provisional") {
          const applied = applyPatientVerification(
            match.patient,
            { method: "email_code", code: VERIFICATION_CODE },
            at,
          );
          if (applied.status !== "valid") {
            return applied;
          }
        }
        reconcileVerifiedBookingHistory(state, match.patient);
      }
      let booking = findBookingRecord(state, session.practiceId, input.bookingId);
      if (!booking) {
        booking = {
          practiceId: session.practiceId,
          bookingId: input.bookingId,
          privateToken: input.privateToken,
          professionalId: input.professionalId || session.professionalId,
          verifiedEmail: contact.email,
          givenName: contact.givenName || "Titular",
          rut: contact.rut,
          email: contact.email,
          phone: contact.phone,
          unsubscribeToken: null,
          tokenSerial: 0,
          requests: [],
          consent: [],
          createdAt: at,
          updatedAt: at,
        };
        state.bookingConsentRecords.push(booking);
      }
      let ownerPatient: Patient | undefined;
      let ownerBooking: BookingConsentRecord | undefined;
      let ownerEvents: ConsentEvent[];
      if (match.patient) {
        ownerPatient = match.patient;
        booking.patientId = match.patient.id;
        booking.verifiedEmail = contact.email;
        delete booking.consentOwnerBookingId;
        ownerEvents = match.patient.consent;
      } else if (match.booking && match.booking.bookingId !== booking.bookingId) {
        ownerBooking = match.booking;
        booking.verifiedEmail = contact.email;
        if (booking.consent.length) {
          ownerBooking.consent = mergeConsentEvents(
            ownerBooking.consent,
            booking.consent,
          );
          booking.consent = [];
        }
        booking.consentOwnerBookingId = ownerBooking.bookingId;
        ownerEvents = ownerBooking.consent;
      } else {
        ownerBooking = booking;
        booking.verifiedEmail = contact.email;
        delete booking.consentOwnerBookingId;
        ownerEvents = booking.consent;
      }
      const ownerKey = ownerPatient
        ? ownerPatient.id
        : `res-${ownerBooking!.bookingId}`;
      const newEvents: ConsentEvent[] = [];
      const pushEvent = (
        purpose: ConsentEvent["purpose"],
        decision: ConsentEvent["decision"],
      ): void => {
        newEvents.push(
          consentEventFor(
            `consent-${ownerKey}-${ownerEvents.length + newEvents.length + 1}`,
            purpose,
            decision,
            at,
            match.declarant,
            match.declarantName,
            match.relationship,
            "self",
            match.declarantName,
            "autoagenda",
          ),
        );
      };
      for (const purpose of context.requiredPurposes) {
        pushEvent(purpose, "granted");
      }
      if (context.optionalMarketing) {
        const choice: ConsentChoice = input.choices.marketing;
        const currentMarketing = context.current.marketing;
        if (choice === "accept") {
          if (currentMarketing !== "granted") {
            pushEvent("marketing", "granted");
          }
        } else if (choice === "decline") {
          if (currentMarketing === "granted") {
            pushEvent("marketing", "withdrawn");
          } else if (currentMarketing === "undeclared") {
            pushEvent("marketing", "declined");
          }
        }
      }
      if (newEvents.length) {
        ownerEvents.push(...newEvents);
      }
      if (currentConsentPreference(ownerEvents, "marketing") === "granted") {
        if (ownerPatient) {
          if (!ownerPatient.unsubscribeToken) {
            ownerPatient.unsubscribeToken = issueUnsubscribeToken(
              session.practiceId,
              ownerPatient,
            );
          }
        } else if (ownerBooking && !ownerBooking.unsubscribeToken) {
          ownerBooking.unsubscribeToken = issueBookingUnsubscribeToken(
            session.practiceId,
            ownerBooking,
          );
        }
      }
      if (ownerPatient) {
        ownerPatient.updatedAt = at;
      }
      if (ownerBooking) {
        ownerBooking.updatedAt = at;
      }
      booking.updatedAt = at;
      session.witness = matchSelfBookingRecipient(state, session.patient).witness;
      writePatientsState(state);
      const outcome: SelfBookingCommitOutcome = {
        bookingId: booking.bookingId,
        linkedPatientId: match.patient?.id ?? null,
        events: clone(newEvents),
        current: currentMap(ownerEvents),
      };
      session.committed.set(input.bookingId, clone(outcome));
      return { status: "valid", data: outcome };
    },

    commitProvisionalSelfBookingConsent(
      practiceId: string,
      input: SelfBookingCommitInput,
    ): AdapterResult<SelfBookingCommitOutcome> {
      // Validate the actual reservation before any consent lookup or cached response.
      if (!matchesPublicBookingConsentCapability(
        practiceId, input.bookingId, input.privateToken,
        input.professionalId, input.patient,
      )) {
        return invalid("La reserva no está disponible.");
      }
      const state = readPatientsState(practiceId);
      const contact = normalizeBookingContact(input.patient);
      let booking = findBookingRecord(state, practiceId, input.bookingId);
      if (booking && (
        booking.privateToken !== input.privateToken ||
        booking.professionalId !== input.professionalId ||
        !sameBookingContact(booking, contact) ||
        booking.patientId || booking.verifiedEmail || booking.consentOwnerBookingId
      )) {
        return invalid("La reserva no está disponible.");
      }
      const commitKey = `${practiceId}:${input.bookingId}`;
      const previous = provisionalCommits.get(commitKey);
      if (previous) {
        return {
          status: "valid",
          data: clone({ ...previous, events: [] }),
        };
      }
      // Existing decisions cannot be overwritten by a new unverified commit.
      if (booking?.consent.length) {
        return invalid("La reserva no está disponible.");
      }
      if (input.choices.care !== "accept" || input.choices.data !== "accept") {
        return invalid(
          "Para reservar en línea, se requieren las autorizaciones de atención y datos. Puedes contactar a la consulta.",
          "choices",
        );
      }
      if (input.simulateFailure) {
        return {
          status: "error",
          message: "No se pudo guardar. Intenta nuevamente.",
        };
      }
      const at = new Date().toISOString();
      if (!booking) {
        booking = {
          practiceId,
          bookingId: input.bookingId,
          privateToken: input.privateToken,
          professionalId: input.professionalId,
          givenName: contact.givenName || "Titular",
          rut: contact.rut,
          email: contact.email,
          phone: contact.phone,
          unsubscribeToken: null,
          tokenSerial: 0,
          requests: [],
          consent: [],
          createdAt: at,
          updatedAt: at,
        };
        state.bookingConsentRecords.push(booking);
      }
      const ownerEvents = booking.consent;
      const newEvents: ConsentEvent[] = [];
      const pushEvent = (
        purpose: ConsentEvent["purpose"],
        decision: ConsentEvent["decision"],
      ): void => {
        newEvents.push(
          consentEventFor(
            `consent-res-${booking!.bookingId}-${ownerEvents.length + newEvents.length + 1}`,
            purpose,
            decision,
            at,
            "patient",
            contact.givenName || "Titular",
            undefined,
            "self",
            contact.givenName || "Titular",
            "autoagenda",
          ),
        );
      };
      pushEvent("care", "granted");
      pushEvent("data", "granted");
      if (input.choices.marketing === "accept") {
        pushEvent("marketing", "granted");
      } else if (input.choices.marketing === "decline") {
        pushEvent("marketing", "declined");
      }
      ownerEvents.push(...newEvents);
      if (currentConsentPreference(ownerEvents, "marketing") === "granted") {
        if (!booking.unsubscribeToken) {
          booking.unsubscribeToken = issueBookingUnsubscribeToken(practiceId, booking);
        }
      }
      booking.updatedAt = at;
      writePatientsState(state);
      const outcome: SelfBookingCommitOutcome = {
        bookingId: booking.bookingId,
        linkedPatientId: null,
        events: clone(newEvents),
        current: currentMap(ownerEvents),
      };
      provisionalCommits.set(commitKey, clone(outcome));
      return { status: "valid", data: outcome };
    },

    registerBookingContext(
      practiceId: string,
      bookingInput: BookingContextInput,
    ): AdapterResult<true> {
      if (!practiceId || !bookingInput.id) {
        return invalid("La reserva no está disponible.");
      }
      const state = readPatientsState(practiceId);
      if (findBookingRecord(state, practiceId, bookingInput.id)) {
        return { status: "valid", data: true };
      }
      const normalized = normalizeBookingContact(bookingInput.patient);
      const at = new Date().toISOString();
      state.bookingConsentRecords.push({
        practiceId,
        bookingId: bookingInput.id,
        privateToken: bookingInput.privateToken,
        professionalId: bookingInput.professionalId,
        givenName: normalized.givenName || "Titular",
        rut: normalized.rut,
        email: normalized.email,
        phone: normalized.phone,
        unsubscribeToken: null,
        tokenSerial: 0,
        requests: [],
        consent: [],
        createdAt: at,
        updatedAt: at,
      });
      writePatientsState(state);
      return { status: "valid", data: true };
    },

    createBookingConsentRequest(
      practiceId: string,
      bookingInput: {
        id: string;
        privateToken: string;
        professionalId: string;
        patient: BookingConsentContact;
      },
      options?: { simulateFailure?: boolean },
    ): AdapterResult<BookingConsentIssue> {
      if (!practiceId || !bookingInput.id) {
        return invalid("La reserva no está disponible.");
      }
      const state = readPatientsState(practiceId);
      const now = new Date();
      const at = now.toISOString();
      let booking = findBookingRecord(state, practiceId, bookingInput.id);
      if (!booking) {
        booking = {
          practiceId,
          bookingId: bookingInput.id,
          privateToken: bookingInput.privateToken,
          professionalId: bookingInput.professionalId,
          givenName: bookingInput.patient.givenName.trim() || "Titular",
          rut: bookingInput.patient.rut,
          email: bookingInput.patient.email.trim().toLowerCase(),
          phone: bookingInput.patient.phone.trim(),
          unsubscribeToken: null,
          tokenSerial: 0,
          requests: [],
          consent: [],
          createdAt: at,
          updatedAt: at,
        };
        state.bookingConsentRecords.push(booking);
      }
      const authorization = bookingRecipientAuthorization(state, booking);
      if (!authorization) {
        return bookingRecipientChanged<BookingConsentIssue>();
      }
      const request = ensureBookingConsentRequest(practiceId, booking, now, authorization);
      const sent = applySendAttempt(request, now, Boolean(options?.simulateFailure), {
        practiceId,
        owner: "booking",
      });
      booking.updatedAt = at;
      writePatientsState(state);
      return { status: "valid", data: bookingIssue(booking, request, sent) };
    },

    retryBookingConsentSend(
      practiceId: string,
      bookingId: string,
      privateToken: string,
      options?: { simulateFailure?: boolean },
    ): AdapterResult<BookingConsentIssue> {
      const state = readPatientsState(practiceId);
      const booking = findBookingRecord(state, practiceId, bookingId);
      if (!booking || booking.privateToken !== privateToken) {
        return invalid("No se pudo reintentar el envío de la reserva.");
      }
      const authorization = bookingRecipientAuthorization(state, booking);
      if (!authorization) {
        return bookingRecipientChanged<BookingConsentIssue>();
      }
      const now = new Date();
      const request = ensureBookingConsentRequest(practiceId, booking, now, authorization);
      const sent = applySendAttempt(request, now, Boolean(options?.simulateFailure), {
        practiceId,
        owner: "booking",
      });
      booking.updatedAt = now.toISOString();
      writePatientsState(state);
      return { status: "valid", data: bookingIssue(booking, request, sent) };
    },

    copyBookingConsentLink(
      session: MockSession,
      practiceId: string,
      bookingId: string,
    ): AdapterResult<BookingConsentLinkOutcome> {
      const scoped = authorizeBookingConsent(session, practiceId, bookingId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const { state, booking } = scoped;
      const authorization = bookingRecipientAuthorization(state, booking);
      if (!authorization) {
        return bookingRecipientChanged<BookingConsentLinkOutcome>();
      }
      const now = new Date();
      const request = ensureBookingConsentRequest(practiceId, booking, now, authorization);
      request.updatedAt = now.toISOString();
      booking.updatedAt = now.toISOString();
      writePatientsState(state);
      return {
        status: "valid",
        data: {
          bookingId: booking.bookingId,
          request: clone(request),
          link: consentLink(request.token),
        },
      };
    },

    sendBookingConsentRequest(
      session: MockSession,
      practiceId: string,
      bookingId: string,
      options?: { simulateFailure?: boolean },
    ): AdapterResult<BookingConsentIssue> {
      const scoped = authorizeBookingConsent(session, practiceId, bookingId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const { state, booking } = scoped;
      const authorization = bookingRecipientAuthorization(state, booking);
      if (!authorization) {
        return bookingRecipientChanged<BookingConsentIssue>();
      }
      const now = new Date();
      const request = ensureBookingConsentRequest(practiceId, booking, now, authorization);
      const sent = applySendAttempt(request, now, Boolean(options?.simulateFailure), {
        practiceId,
        owner: "booking",
      });
      booking.updatedAt = now.toISOString();
      writePatientsState(state);
      return { status: "valid", data: bookingIssue(booking, request, sent) };
    },

    reviewConsentRequest(token: string): AdapterResult<PublicConsentRequestView> {
      const located = locateConsentRequest(token);
      const practiceName = located.state
        ? (PRACTICE_FIXTURES[located.state.practiceId]?.displayName ?? "")
        : "";
      if (located.status !== "ok") {
        return {
          status: "valid",
          data: {
            status: publicStatus(located.status),
            methods: [],
            direct: false,
            noticeVersion: NOTICE_VERSION,
            practiceName,
          },
        };
      }
      if (located.direct) {
        return {
          status: "valid",
          data: {
            status: "verification_required",
            methods: [],
            direct: true,
            noticeVersion: NOTICE_VERSION,
            practiceName,
          },
        };
      }
      const methods = consentMethodList(
        located.request!,
        located.patient,
        located.owner!,
      );
      if (!methods.length) {
        return {
          status: "valid",
          data: {
            status: "invalid",
            methods: [],
            direct: false,
            noticeVersion: NOTICE_VERSION,
            practiceName,
          },
        };
      }
      return {
        status: "valid",
        data: {
          status: "verification_required",
          methods,
          direct: false,
          noticeVersion: NOTICE_VERSION,
          practiceName,
        },
      };
    },

    verifyConsentRequest(
      token: string,
      input: VerifyPatientInput,
    ): AdapterResult<ConsentRequestVerified> {
      const located = locateConsentRequest(token);
      if (located.status !== "ok") {
        return safeLocateError(located.status);
      }
      const request = located.request!;
      const methods: string[] = located.direct
        ? ["direct_email"]
        : consentMethodList(request, located.patient, located.owner!);
      if (!methods.includes(input.method)) {
        return invalid(
          "Método de verificación no disponible para este enlace.",
          "method",
        );
      }
      const at = new Date().toISOString();
      const key = token.trim();
      if (located.direct && input.method === "direct_email" && located.patient) {
        const patient = located.patient;
        const representative = patient.representative;
        const declarant: ConsentDeclarant =
          request.recipient === "representative" ? "representative" : "patient";
        const declarantName =
          declarant === "representative" && representative
            ? representative.name
            : patient.fullName;
        const relationship =
          declarant === "representative" ? representative?.relationship : undefined;
        verifiedConsentSessions.set(key, {
          declarant,
          declarantName,
          relationship,
        });
        const assignedProfessionals = assignedProfessionalNames(
          located.state!.practiceId,
          patient.authorizedProfessionalIds,
        );
        return {
          status: "valid",
          data: {
            patientName: patient.fullName,
            practiceName:
              PRACTICE_FIXTURES[located.state!.practiceId]?.displayName ?? "",
            noticeVersion: NOTICE_VERSION,
            declarant,
            declarantName,
            representativeName:
              declarant === "representative" ? declarantName : null,
            representativeRelationship:
              declarant === "representative" ? (relationship ?? null) : null,
            current: currentMap(patient.consent),
            history: clone(patient.consent),
            assignedProfessionals,
          },
        };
      }
      if (located.owner === "booking" && located.booking) {
        const booking = located.booking;
        const state = located.state!;
        const email = normalizedEmailValue(booking.email);
        const preAuthorization = bookingRecipientAuthorization(state, booking);
        if (
          !preAuthorization ||
          email !== preAuthorization.email ||
          normalizedEmailValue(request.recipientEmail) !== preAuthorization.email
        ) {
          verifiedConsentSessions.delete(key);
          return safeLocateError("invalid");
        }
        if ((input.code ?? "").trim() !== VERIFICATION_CODE) {
          return invalid(
            "Código de verificación incorrecto. Revisa el código recibido (simulación).",
            "code",
          );
        }
        if (normalizedEmailValue(booking.verifiedEmail ?? "") !== email) {
          booking.verifiedEmail = email;
        }
        reconcileProvisionalBookingEvidence(state, {
          givenName: booking.givenName,
          rut: booking.rut,
          email: booking.email,
          phone: booking.phone,
        });
        linkVerifiedBookingRecipient(state, booking, at);
        booking.updatedAt = at;
        const authorization = bookingRecipientAuthorization(state, booking);
        if (!authorization || authorization.email !== email) {
          verifiedConsentSessions.delete(key);
          return safeLocateError("invalid");
        }
        writePatientsState(state);
        const target = resolveBookingConsentOwner(state, booking);
        verifiedConsentSessions.set(key, {
          declarant: authorization.declarant,
          declarantName: authorization.declarantName,
          relationship: authorization.relationship,
        });
        return {
          status: "valid",
          data: {
            patientName: authorization.patient?.fullName ?? booking.givenName,
            practiceName:
              PRACTICE_FIXTURES[booking.practiceId]?.displayName ?? "",
            noticeVersion: NOTICE_VERSION,
            declarant: authorization.declarant,
            declarantName: authorization.declarantName,
            representativeName:
              authorization.declarant === "representative"
                ? authorization.declarantName
                : null,
            representativeRelationship:
              authorization.declarant === "representative"
                ? authorization.relationship ?? null
                : null,
            current: currentMap(target.events),
            history: clone(target.events),
            assignedProfessionals: [],
          },
        };
      }
      const state = located.state!;
      const patient = located.patient!;
      let declarant: ConsentDeclarant = "patient";
      let declarantName = patient.fullName;
      let relationship: string | undefined;
      let mutated = false;
      if (input.method === "email_code") {
        if (request.recipient !== "patient") {
          return invalid(
            "Método de verificación no disponible para este enlace.",
            "method",
          );
        }
        if ((input.code ?? "").trim() !== VERIFICATION_CODE) {
          return invalid(
            "Código de verificación incorrecto. Revisa el código recibido (simulación).",
            "code",
          );
        }
        if (patient.status === "provisional") {
          const applied = applyPatientVerification(patient, input, at);
          if (applied.status !== "valid") {
            return applied;
          }
          mutated = true;
        } else if (
          patient.verifiedEmail?.trim().toLowerCase() !==
          patient.email.trim().toLowerCase()
        ) {
          patient.verifiedEmail = patient.email.trim().toLowerCase();
          patient.updatedAt = at;
          mutated = true;
        }
        declarant = "patient";
        declarantName = patient.fullName;
      } else {
        if (
          input.method !== "representative" ||
          request.recipient !== "representative" ||
          !patient.representative ||
          !representativeVerifiedContact(patient)
        ) {
          return invalid(
            "Método de verificación no disponible para este enlace.",
            "method",
          );
        }
        if ((input.code ?? "").trim() !== REPRESENTATIVE_VERIFICATION_CODE) {
          return invalid(
            "Código de verificación incorrecto. Revisa el código recibido (simulación).",
            "code",
          );
        }
        const existing = patient.representative;
        declarant = "representative";
        declarantName = existing.name;
        relationship = existing.relationship;
      }
      if (mutated) {
        reconcileVerifiedBookingHistory(state, patient);
        writePatientsState(state);
      }
      verifiedConsentSessions.set(key, {
        declarant,
        declarantName,
        relationship,
      });
      const assignedProfessionals = assignedProfessionalNames(
        state.practiceId,
        patient.authorizedProfessionalIds,
      );
      return {
        status: "valid",
        data: {
          patientName: patient.fullName,
          practiceName:
            PRACTICE_FIXTURES[state.practiceId]?.displayName ?? "",
          noticeVersion: NOTICE_VERSION,
          declarant,
          declarantName,
          representativeName:
            declarant === "representative"
              ? (patient.representative?.name ?? declarantName)
              : null,
          representativeRelationship:
            declarant === "representative"
              ? (patient.representative?.relationship ?? relationship ?? null)
              : null,
          current: currentMap(patient.consent),
          history: clone(patient.consent),
          assignedProfessionals,
        },
      };
    },

    recordConsentResponse(
      token: string,
      input: ConsentResponseInput,
    ): AdapterResult<ConsentResponseOutcome> {
      const key = token.trim();
      const verified = verifiedConsentSessions.get(key);
      const located = locateConsentRequest(token);
      if (located.status === "revoked" || located.status === "expired" || located.status === "invalid") {
        return safeLocateError(located.status);
      }
      if (!verified) {
        return invalid(
          located.status === "responded"
            ? "Este enlace ya fue utilizado para responder."
            : "Verifica tu identidad antes de responder.",
        );
      }
      const choicesList: ("accept" | "decline" | "")[] = [
        input.care,
        input.data,
        input.marketing,
      ];
      if (
        choicesList.some((choice) => choice !== "accept" && choice !== "decline")
      ) {
        return invalid(
          "Selecciona una opción para cada consentimiento.",
          "choices",
        );
      }
      if (input.simulateFailure) {
        return {
          status: "error",
          message: "No se pudo guardar. Intenta nuevamente.",
        };
      }
      const state = located.state!;
      const request = located.request!;
      const now = new Date();
      const at = now.toISOString();
      if (located.owner === "booking" && located.booking) {
        const authorization = bookingRecipientAuthorization(state, located.booking);
        if (
          !authorization ||
          normalizedEmailValue(request.recipientEmail) !== authorization.email ||
          verified.declarant !== authorization.declarant ||
          verified.declarantName !== authorization.declarantName ||
          (verified.relationship ?? undefined) !==
            (authorization.relationship ?? undefined)
        ) {
          verifiedConsentSessions.delete(key);
          return safeLocateError("invalid");
        }
      }
      const consentTarget: {
        scope: "patient" | "booking";
        patient?: Patient;
        booking?: BookingConsentRecord;
        events: ConsentEvent[];
      } =
        located.owner === "patient"
          ? {
              scope: "patient",
              patient: located.patient!,
              events: located.patient!.consent,
            }
          : resolveBookingConsentOwner(state, located.booking!);
      const ownerEvents = consentTarget.events;
      const practiceId = state.practiceId;
      if (request.status === "responded") {
        const current = currentMap(ownerEvents);
        const matches = CONSENT_PURPOSES.every((purpose) =>
          input[purpose] === "accept"
            ? current[purpose] === "granted"
            : current[purpose] === "declined" || current[purpose] === "withdrawn",
        );
        if (!matches) {
          return invalid(
            "Esta solicitud ya fue respondida. Solicita un nuevo enlace a la consulta.",
          );
        }
        const choices: Record<ConsentEvent["purpose"], ConsentEvent["decision"]> = {
          care: current.care === "undeclared" ? "declined" : current.care,
          data: current.data === "undeclared" ? "declined" : current.data,
          marketing:
            current.marketing === "undeclared" ? "declined" : current.marketing,
        };
        const unsubscribeToken =
          current.marketing === "granted"
            ? consentTarget.scope === "patient"
              ? consentTarget.patient?.unsubscribeToken ?? null
              : consentTarget.booking?.unsubscribeToken ?? null
            : null;
        return {
          status: "valid",
          data: {
            noticeVersion: NOTICE_VERSION,
            declarant: verified.declarant,
            declarantName: verified.declarantName,
            representativeRelationship: verified.relationship,
            choices,
            current,
            unsubscribeToken,
            events: [],
            unchanged: true,
            respondedAt: request.respondedAt ?? at,
          },
        };
      }
      const ownerKey =
        consentTarget.scope === "patient"
          ? consentTarget.patient!.id
          : `res-${consentTarget.booking!.bookingId}`;
      const newEvents: ConsentEvent[] = [];
      for (const purpose of CONSENT_PURPOSES) {
        const latest = latestConsentEvent(ownerEvents, purpose);
        const current = latest?.decision ?? "undeclared";
        const versionChanged = Boolean(
          latest && latest.noticeVersion !== NOTICE_VERSION,
        );
        let next: ConsentEvent["decision"] | null = null;
        if (input[purpose] === "accept") {
          if (current !== "granted" || versionChanged) {
            next = "granted";
          }
        } else if (current === "granted") {
          next = "withdrawn";
        } else if (current === "undeclared") {
          next = "declined";
        } else if (versionChanged) {
          next = current === "withdrawn" ? "withdrawn" : "declined";
        }
        if (!next) {
          continue;
        }
        newEvents.push(
          consentEventFor(
            `consent-${ownerKey}-${ownerEvents.length + newEvents.length + 1}`,
            purpose,
            next,
            at,
            verified.declarant,
            verified.declarantName,
            verified.relationship,
            "self",
            verified.declarantName,
            "consent_link",
          ),
        );
      }
      if (newEvents.length) {
        ownerEvents.push(...newEvents);
      }
      if (consentTarget.scope === "patient") {
        const patient = consentTarget.patient!;
        if (
          currentConsentPreference(ownerEvents, "marketing") === "granted" &&
          !patient.unsubscribeToken
        ) {
          patient.unsubscribeToken = issueUnsubscribeToken(practiceId, patient);
        }
        patient.updatedAt = at;
      } else {
        const bookingOwner = consentTarget.booking!;
        if (
          currentConsentPreference(ownerEvents, "marketing") === "granted" &&
          !bookingOwner.unsubscribeToken
        ) {
          bookingOwner.unsubscribeToken = issueBookingUnsubscribeToken(
            practiceId,
            bookingOwner,
          );
        }
        bookingOwner.updatedAt = at;
      }
      if (located.owner === "booking" && located.booking) {
        located.booking.updatedAt = at;
      }
      request.status = "responded";
      request.respondedAt = at;
      request.updatedAt = at;
      request.lastError = null;
      writePatientsState(state);
      const current = currentMap(ownerEvents);
      const choices: Record<ConsentEvent["purpose"], ConsentEvent["decision"]> = {
        care: current.care === "undeclared" ? "declined" : current.care,
        data: current.data === "undeclared" ? "declined" : current.data,
        marketing: current.marketing === "undeclared" ? "declined" : current.marketing,
      };
      const unsubscribeToken =
        current.marketing === "granted"
          ? consentTarget.scope === "patient"
            ? consentTarget.patient?.unsubscribeToken ?? null
            : consentTarget.booking?.unsubscribeToken ?? null
          : null;
      return {
        status: "valid",
        data: {
          noticeVersion: NOTICE_VERSION,
          declarant: verified.declarant,
          declarantName: verified.declarantName,
          representativeRelationship: verified.relationship,
          choices,
          current,
          unsubscribeToken,
          events: clone(newEvents),
          unchanged: newEvents.length === 0,
          respondedAt: request.respondedAt ?? at,
        },
      };
    },

    reviewMarketingToken(token: string): AdapterResult<MarketingPreferenceView> {
      const resolved = resolveMarketingToken(token);
      if ("error" in resolved) {
        return resolved.error;
      }
      return { status: "valid", data: clone(marketingPreferenceFor(resolved.resolved)) };
    },

    withdrawMarketing(token: string): AdapterResult<MarketingWithdrawOutcome> {
      const resolved = resolveMarketingToken(token);
      if ("error" in resolved) {
        return resolved.error;
      }
      const target = resolved.resolved;
      const before = marketingPreferenceFor(target);
      if (before.marketing !== "granted") {
        return {
          status: "valid",
          data: {
            preference: clone(before),
            alreadyWithdrawn: before.marketing === "withdrawn",
          },
        };
      }
      const at = new Date().toISOString();
      if (target.patient) {
        const patient = target.patient;
        const declarant: ConsentDeclarant = patient.representative
          ? "representative"
          : "patient";
        const declarantName = patient.representative
          ? patient.representative.name
          : patient.fullName;
        patient.consent.push(
          consentEventFor(
            `consent-${patient.id}-${patient.consent.length + 1}`,
            "marketing",
            "withdrawn",
            at,
            declarant,
            declarantName,
            patient.representative?.relationship,
            "system",
            "Sistema (simulación)",
            "email_link",
          ),
        );
        patient.updatedAt = at;
      } else if (target.receipt) {
        const receipt = target.receipt;
        receipt.events.push(
          consentEventFor(
            `consent-${receipt.practiceId}-${receipt.bookingId}-marketing-withdrawn`,
            "marketing",
            "withdrawn",
            at,
            receipt.declarant,
            receipt.declarantName,
            receipt.representativeRelationship,
            "system",
            "Sistema (simulación)",
            "email_link",
          ),
        );
        receipt.choices.marketing = "withdrawn";
      } else if (target.booking) {
        const booking = target.booking;
        const owner = resolveBookingConsentOwner(target.state, booking);
        if (owner.scope === "patient" && owner.patient) {
          const patient = owner.patient;
          const declarant: ConsentDeclarant = patient.representative
            ? "representative"
            : "patient";
          const declarantName = patient.representative
            ? patient.representative.name
            : patient.fullName;
          patient.consent.push(
            consentEventFor(
              `consent-${patient.id}-${patient.consent.length + 1}`,
              "marketing",
              "withdrawn",
              at,
              declarant,
              declarantName,
              patient.representative?.relationship,
              "system",
              "Sistema (simulación)",
              "email_link",
            ),
          );
          patient.updatedAt = at;
        } else {
          const ownerBooking = owner.booking;
          ownerBooking.consent.push(
            consentEventFor(
              `consent-res-${ownerBooking.bookingId}-${ownerBooking.consent.length + 1}`,
              "marketing",
              "withdrawn",
              at,
              "patient",
              ownerBooking.givenName,
              undefined,
              "system",
              "Sistema (simulación)",
              "email_link",
            ),
          );
          ownerBooking.updatedAt = at;
        }
        booking.updatedAt = at;
      }
      writePatientsState(target.state);
      const after = marketingPreferenceFor(target);
      return {
        status: "valid",
        data: { preference: clone(after), alreadyWithdrawn: false },
      };
    },
  };
}
