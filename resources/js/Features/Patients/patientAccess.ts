import { computed, ref } from "vue";
import type { AdapterResult } from "../Shared/identity";
import { isValidEmail, normalizeRut } from "../Shared/agenda";
import {
  NOTICE_VERSION,
  currentConsentPreference,
  type BookingConsentContact,
  type ConsentChoice,
  type ConsentDecision,
  type ConsentEvent,
  type ConsentPurpose,
} from "../Shared/patients";
import { matchesPublicBookingConsentCapability } from "../Agenda/appointments";
import { createMockPatientsAdapter } from "./adapters";
import { readPatientsState, writePatientsState } from "./storage";

/**
 * Synthetic patient access gateway for D-091.
 *
 * Accounts, sessions, email links and account-bound booking evidence live only
 * in memory for this runtime. This is a UI representative boundary: real
 * authentication, password hashing, token security, delivery and persisted
 * authorization belong to B-003/B-004/B-007. No credentials or tokens are
 * written to browser storage.
 */

export type PatientAccessSource = "guest" | "account" | "verified_patient";
export type AccessEmailKind = "verification" | "reset";

export interface PatientAccount {
  id: string;
  email: string;
  password: string;
  verified: boolean;
  createdAt: string;
  /** Independent professional-verified clinical binding (never inferred from signup). */
  binding?: { practiceId: string; patientId: string };
}

export interface PatientSession {
  handle: string;
  accountId: string;
  email: string;
  practiceId: string;
  assurance: "booking-only";
  binding?: { practiceId: string; patientId: string };
  issuedAt: string;
  expiresAt: string;
  lastSeenAt: string;
}

export interface SyntheticAccessEmail {
  id: string;
  accountId: string;
  accountEmail: string;
  kind: AccessEmailKind;
  /** Opaque capability; never rendered in ordinary UI or shown in logs. */
  token: string;
  status: "sent" | "used" | "expired";
  attempts: number;
  createdAt: string;
  expiresAt: string;
}

export interface PatientBookingAccessContext {
  source: PatientAccessSource;
  practiceId: string;
  noticeVersion: string;
  current: Record<ConsentPurpose, ConsentDecision | "undeclared">;
  requiredPurposes: ConsentPurpose[];
  optionalMarketing: boolean;
  needsConsent: boolean;
  permittedContact: Partial<BookingConsentContact>;
  emailLocked: boolean;
  subjectKey: string | null;
  sessionHandle: string | null;
}

export interface AuthenticatedConsentCommitInput {
  practiceId: string;
  bookingId: string;
  privateToken: string;
  professionalId: string;
  patient: BookingConsentContact;
  choices: Record<ConsentPurpose, ConsentChoice>;
  simulateFailure?: boolean;
}

export interface PatientAccessCommitOutcome {
  bookingId: string;
  linkedPatientId: string | null;
  events: ConsentEvent[];
  current: Record<ConsentPurpose, ConsentDecision | "undeclared">;
}

interface TokenRecord {
  token: string;
  accountId: string;
  kind: AccessEmailKind;
  expiresAt: number;
  used: boolean;
}

interface AccountBoundEvidence {
  accountId: string;
  practiceId: string;
  subjectKey: string;
  events: ConsentEvent[];
  updatedAt: string;
}

export interface PendingAccessAction {
  kind: "verification" | "reset" | "invalid";
  email?: string;
  token?: string;
}

const LINK_TTL_MS = 15 * 60 * 1000;
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

const accounts = new Map<string, PatientAccount>();
const tokens = new Map<string, TokenRecord>();
const accessEmails = new Map<string, SyntheticAccessEmail>();
const accountBoundEvidence = new Map<string, AccountBoundEvidence>();
const committedBookings = new Map<string, PatientAccessCommitOutcome>();
let accountSerial = 0;
let emailSerial = 0;
let sessionSerial = 0;

export const patientSession = ref<PatientSession | null>(null);
export const syntheticAccessEmails = ref<SyntheticAccessEmail[]>([]);
export const pendingAccessAction = ref<PendingAccessAction | null>(null);

function seedAccount(
  id: string,
  email: string,
  password: string,
  binding?: { practiceId: string; patientId: string },
): void {
  accounts.set(id, {
    id,
    email: email.trim().toLowerCase(),
    password,
    verified: true,
    createdAt: "2026-12-01T09:00:00.000Z",
    ...(binding ? { binding } : {}),
  });
}

function seedAccounts(): void {
  if (accounts.size) {
    return;
  }
  seedAccount("acc-camila", "camila.munoz@demo.test", "demo-paciente", {
    practiceId: "central",
    patientId: "pac-central-002",
  });
  seedAccount("acc-sofia", "sofia.araya@demo.test", "demo-paciente", {
    practiceId: "central",
    patientId: "pac-central-003",
  });
}

seedAccounts();

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function normalizedRut(value: string): string {
  return normalizeRut(value) ?? value.trim().toUpperCase();
}

function normalizeSubject(contact: BookingConsentContact): BookingConsentContact {
  return {
    givenName: contact.givenName.trim(),
    rut: normalizedRut(contact.rut),
    email: normalizeEmail(contact.email),
    phone: contact.phone.trim(),
  };
}

function subjectKeyFor(contact: BookingConsentContact): string {
  const subject = normalizeSubject(contact);
  return [subject.givenName, subject.rut, subject.email, subject.phone].join("|");
}

function invalid<T = never>(message: string, field?: string): AdapterResult<T> {
  return field
    ? ({ status: "invalid", message, field } as AdapterResult<T>)
    : ({ status: "invalid", message } as AdapterResult<T>);
}

function syncAccessEmails(): void {
  syntheticAccessEmails.value = Array.from(accessEmails.values())
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .map((email) => ({ ...email }));
}

function accountByEmail(email: string): PatientAccount | undefined {
  const normalized = normalizeEmail(email);
  for (const account of accounts.values()) {
    if (account.email === normalized) {
      return account;
    }
  }
  return undefined;
}

function nowDate(now?: Date): Date {
  return now ?? new Date();
}

function issueAccessEmail(
  account: PatientAccount,
  kind: AccessEmailKind,
  now?: Date,
): SyntheticAccessEmail {
  const at = nowDate(now);
  const id = `access-email-${kind}-${account.id}`;
  const existing = accessEmails.get(id);
  // A newer link invalidates any pending link of the same purpose/account.
  for (const record of Array.from(accessEmails.values())) {
    if (record.accountId === account.id && record.kind === kind && record.id !== id) {
      const previousToken = tokens.get(record.token);
      if (previousToken) {
        previousToken.used = true;
      }
    }
  }
  if (existing) {
    const previousToken = tokens.get(existing.token);
    if (previousToken) {
      previousToken.used = true;
    }
  }
  emailSerial += 1;
  const token = `access-${kind}-${account.id}-${emailSerial}`;
  const expiresAt = new Date(at.getTime() + LINK_TTL_MS);
  const record: SyntheticAccessEmail = {
    id,
    accountId: account.id,
    accountEmail: account.email,
    kind,
    token,
    status: "sent",
    attempts: (existing?.attempts ?? 0) + 1,
    createdAt: at.toISOString(),
    expiresAt: expiresAt.toISOString(),
  };
  tokens.set(token, {
    token,
    accountId: account.id,
    kind,
    expiresAt: expiresAt.getTime(),
    used: false,
  });
  accessEmails.set(id, record);
  syncAccessEmails();
  return clone(record);
}

export function createPatientAccount(input: {
  email: string;
  password: string;
  confirmation: string;
  now?: Date;
}): AdapterResult<{ email: string }> {
  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) {
    return invalid("Ingresa un correo electrónico válido.", "email");
  }
  if (input.password.length < 15) {
    return invalid("La contraseña debe tener al menos 15 caracteres.", "password");
  }
  if (input.password !== input.confirmation) {
    return invalid("Las contraseñas no coinciden.", "confirmation");
  }
  if (accountByEmail(email)) {
    return invalid("No fue posible crear la cuenta. Revisa tus datos.");
  }
  accountSerial += 1;
  const account: PatientAccount = {
    id: `acc-${accountSerial}`,
    email,
    password: input.password,
    verified: false,
    createdAt: nowDate(input.now).toISOString(),
  };
  accounts.set(account.id, account);
  issueAccessEmail(account, "verification", input.now);
  return { status: "valid", data: { email } };
}

export function resendVerificationEmail(
  email: string,
  now?: Date,
): AdapterResult<{ message: string }> {
  const account = accountByEmail(email);
  if (account && !account.verified) {
    issueAccessEmail(account, "verification", now);
  }
  return { status: "valid", data: { message: "Solicitud de correo simulada." } };
}

export function requestPasswordReset(
  email: string,
  now?: Date,
): AdapterResult<{ message: string }> {
  const normalized = normalizeEmail(email);
  if (!isValidEmail(normalized)) {
    return invalid("Ingresa un correo electrónico válido.", "email");
  }
  const account = accountByEmail(normalized);
  if (account) {
    issueAccessEmail(account, "reset", now);
  }
  // Neutral outcome whether or not an account exists.
  return {
    status: "valid",
    data: { message: "Si corresponde, recibirás un enlace en tu correo." },
  };
}

export function signInWithPassword(input: {
  email: string;
  password: string;
  practiceId: string;
  now?: Date;
}): AdapterResult<PatientSession> {
  seedAccounts();
  const account = accountByEmail(input.email);
  if (!account || !account.verified || input.password !== account.password) {
    return invalid("No fue posible iniciar sesión. Revisa tus datos.");
  }
  const at = nowDate(input.now);
  sessionSerial += 1;
  const session: PatientSession = {
    handle: `patient-session-${sessionSerial}`,
    accountId: account.id,
    email: account.email,
    practiceId: input.practiceId,
    assurance: "booking-only",
    ...(account.binding ? { binding: { ...account.binding } } : {}),
    issuedAt: at.toISOString(),
    expiresAt: new Date(at.getTime() + SESSION_TTL_MS).toISOString(),
    lastSeenAt: at.toISOString(),
  };
  patientSession.value = session;
  return { status: "valid", data: clone(session) };
}

export function logoutPatientSession(): void {
  patientSession.value = null;
}

export function expirePatientSession(): void {
  patientSession.value = null;
}

export function isSessionValid(session: PatientSession | null, now?: Date): boolean {
  if (!session) {
    return false;
  }
  const account = accounts.get(session.accountId);
  if (!account || !account.verified) {
    return false;
  }
  return Date.parse(session.expiresAt) > nowDate(now).getTime();
}

export function validPatientSession(now?: Date): PatientSession | null {
  if (!isSessionValid(patientSession.value, now)) {
    return null;
  }
  return patientSession.value;
}

export const hasValidPatientSession = computed(() => isSessionValid(patientSession.value));

function revokeTokensForAccount(accountId: string): void {
  for (const [token, record] of tokens) {
    if (record.accountId === accountId) {
      record.used = true;
      const email = Array.from(accessEmails.values()).find((item) => item.token === token);
      if (email) {
        email.status = "expired";
      }
    }
  }
  syncAccessEmails();
}

/** QA inbox action: explicit browser access to an email link. */
export function activateAccessEmail(
  emailId: string,
  now?: Date,
): AdapterResult<PendingAccessAction> {
  const record = accessEmails.get(emailId);
  if (!record) {
    return invalid("Este enlace ya no está disponible.");
  }
  const tokenRecord = tokens.get(record.token);
  const at = nowDate(now);
  if (
    record.status !== "sent" ||
    !tokenRecord ||
    tokenRecord.used ||
    tokenRecord.kind !== record.kind ||
    tokenRecord.accountId !== record.accountId
  ) {
    return invalid("Este enlace ya no está disponible.");
  }
  if (tokenRecord.expiresAt <= at.getTime()) {
    tokenRecord.used = true;
    record.status = "expired";
    syncAccessEmails();
    return invalid("Este enlace ya no está disponible.");
  }
  if (record.kind === "verification") {
    const account = accounts.get(record.accountId);
    if (!account) {
      return invalid("Este enlace ya no está disponible.");
    }
    tokenRecord.used = true;
    record.status = "used";
    account.verified = true;
    syncAccessEmails();
    return {
      status: "valid",
      data: { kind: "verification", email: account.email },
    };
  }
  return {
    status: "valid",
    data: { kind: "reset", email: record.accountEmail, token: record.token },
  };
}

export function inspectResetToken(
  token: string,
  now?: Date,
): AdapterResult<{ email: string }> {
  const record = tokens.get(token.trim());
  if (!record || record.kind !== "reset" || record.used) {
    return invalid("Este enlace ya no está disponible.");
  }
  if (record.expiresAt <= nowDate(now).getTime()) {
    record.used = true;
    const email = Array.from(accessEmails.values()).find((item) => item.token === record.token);
    if (email) {
      email.status = "expired";
    }
    syncAccessEmails();
    return invalid("Este enlace ya no está disponible.");
  }
  const account = accounts.get(record.accountId);
  if (!account) {
    return invalid("Este enlace ya no está disponible.");
  }
  return { status: "valid", data: { email: account.email } };
}

export function resetPasswordWithToken(
  input: {
    token: string;
    password: string;
    confirmation: string;
    now?: Date;
  },
): AdapterResult<{ email: string }> {
  const inspected = inspectResetToken(input.token, input.now);
  if (inspected.status !== "valid") {
    return inspected;
  }
  if (input.password.length < 15) {
    return invalid("La contraseña debe tener al menos 15 caracteres.", "password");
  }
  if (input.password !== input.confirmation) {
    return invalid("Las contraseñas no coinciden.", "confirmation");
  }
  const record = tokens.get(input.token.trim())!;
  const account = accounts.get(record.accountId)!;
  account.password = input.password;
  record.used = true;
  const email = Array.from(accessEmails.values()).find((item) => item.token === record.token);
  if (email) {
    email.status = "used";
  }
  // Password reset invalidates existing sessions and pending authentication links.
  if (patientSession.value?.accountId === account.id) {
    patientSession.value = null;
  }
  revokeTokensForAccount(account.id);
  syncAccessEmails();
  return { status: "valid", data: { email: account.email } };
}

function eventMatchesCurrentVersion(event: ConsentEvent): boolean {
  return event.noticeVersion === NOTICE_VERSION;
}

function currentMapForEvents(
  events: ConsentEvent[],
): Record<ConsentPurpose, ConsentDecision | "undeclared"> {
  const current = events.filter((event) => eventMatchesCurrentVersion(event));
  return {
    care: currentConsentPreference(current, "care"),
    data: currentConsentPreference(current, "data"),
    marketing: currentConsentPreference(current, "marketing"),
  };
}

function guestContext(practiceId: string): PatientBookingAccessContext {
  return {
    source: "guest",
    practiceId,
    noticeVersion: NOTICE_VERSION,
    current: { care: "undeclared", data: "undeclared", marketing: "undeclared" },
    requiredPurposes: ["care", "data"],
    optionalMarketing: true,
    needsConsent: true,
    permittedContact: {},
    emailLocked: false,
    subjectKey: null,
    sessionHandle: null,
  };
}

function subjectMatchesPatient(
  contact: BookingConsentContact,
  patient: { fullName: string; rut: string; email: string; phone: string },
  accountEmail: string,
): boolean {
  if (!contact.givenName.trim() || !normalizeRut(contact.rut)) {
    return false;
  }
  const normalized = normalizeSubject(contact);
  const patientRut = normalizedRut(patient.rut);
  const patientEmail = normalizeEmail(patient.email);
  if (normalized.rut !== patientRut) {
    return false;
  }
  if (normalized.email !== normalizeEmail(accountEmail) || patientEmail !== normalizeEmail(accountEmail)) {
    return false;
  }
  const firstToken = patient.fullName.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  const given = normalized.givenName.toLowerCase();
  if (given !== firstToken && given !== patient.fullName.trim().toLowerCase()) {
    return false;
  }
  const digits = (value: string) => value.replace(/\D/g, "");
  return digits(normalized.phone) === digits(patient.phone);
}

export function resolveBookingConsent(
  session: PatientSession | null,
  practiceId: string,
  contact: BookingConsentContact,
  now?: Date,
): PatientBookingAccessContext {
  const active = isSessionValid(session, now) ? session : null;
  if (!active || active.practiceId !== practiceId) {
    return guestContext(practiceId);
  }
  const account = accounts.get(active.accountId);
  if (!account || !account.verified) {
    return guestContext(practiceId);
  }
  const subject = normalizeSubject(contact);
  const permittedContact = { email: account.email };
  if (active.binding && active.binding.practiceId === practiceId) {
    const state = readPatientsState(practiceId);
    const patient = state.patients.find((item) => item.id === active.binding!.patientId);
    if (
      patient &&
      patient.status === "verified" &&
      patient.identityVerifiedAt &&
      subjectMatchesPatient(subject, patient, account.email)
    ) {
      const events = patient.consent;
      const current = currentMapForEvents(events);
      const requiredPurposes = (["care", "data"] as const).filter(
        (purpose) => current[purpose] !== "granted",
      );
      const needsConsent = requiredPurposes.length > 0;
      return {
        source: "verified_patient",
        practiceId,
        noticeVersion: NOTICE_VERSION,
        current,
        requiredPurposes: [...requiredPurposes],
        optionalMarketing: needsConsent && current.marketing === "undeclared",
        needsConsent,
        permittedContact,
        emailLocked: true,
        subjectKey: patient.id,
        sessionHandle: active.handle,
      };
    }
    // Identity/contact discrepancy uses a fresh guest path, never another subject's grants.
    return guestContext(practiceId);
  }
  // Account-only state is separate from clinical authority.
  if (subject.email !== account.email) {
    return guestContext(practiceId);
  }
  const key = subjectKeyFor(subject);
  const evidenceKey = `${account.id}:${practiceId}:${key}`;
  const evidence = accountBoundEvidence.get(evidenceKey);
  if (!evidence) {
    return {
      source: "account",
      practiceId,
      noticeVersion: NOTICE_VERSION,
      current: { care: "undeclared", data: "undeclared", marketing: "undeclared" },
      requiredPurposes: ["care", "data"],
      optionalMarketing: true,
      needsConsent: true,
      permittedContact,
      emailLocked: true,
      subjectKey: key,
      sessionHandle: active.handle,
    };
  }
  const current = currentMapForEvents(evidence.events);
  const requiredPurposes = (["care", "data"] as const).filter(
    (purpose) => current[purpose] !== "granted",
  );
  const needsConsent = requiredPurposes.length > 0;
  return {
    source: "account",
    practiceId,
    noticeVersion: NOTICE_VERSION,
    current,
    requiredPurposes: [...requiredPurposes],
    optionalMarketing: needsConsent && current.marketing === "undeclared",
    needsConsent,
    permittedContact,
    emailLocked: true,
    subjectKey: key,
    sessionHandle: active.handle,
  };
}

function consentEventFor(
  id: string,
  purpose: ConsentPurpose,
  decision: ConsentEvent["decision"],
  at: string,
  declarantName: string,
): ConsentEvent {
  return {
    id,
    purpose,
    noticeVersion: NOTICE_VERSION,
    decision,
    at,
    declarant: "patient",
    declarantName,
    recorder: "self",
    recorderName: declarantName,
    channel: "autoagenda",
  };
}

function ensureBookingRecord(
  practiceId: string,
  input: AuthenticatedConsentCommitInput,
  patientId: string | null,
): void {
  const state = readPatientsState(practiceId);
  const contact = normalizeSubject(input.patient);
  let booking = state.bookingConsentRecords.find(
    (item) => item.practiceId === practiceId && item.bookingId === input.bookingId,
  );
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
  if (patientId) {
    booking.patientId = patientId;
    booking.verifiedEmail = contact.email;
    delete booking.consentOwnerBookingId;
  }
  booking.updatedAt = at;
  writePatientsState(state);
}

export function commitAuthenticatedBookingConsent(
  session: PatientSession | null,
  input: AuthenticatedConsentCommitInput,
  now?: Date,
): AdapterResult<PatientAccessCommitOutcome> {
  if (!matchesPublicBookingConsentCapability(
    input.practiceId,
    input.bookingId,
    input.privateToken,
    input.professionalId,
    input.patient,
  )) {
    return invalid("La reserva no está disponible.");
  }
  const context = resolveBookingConsent(session, input.practiceId, input.patient, now);
  if (context.source === "guest" || !session) {
    return invalid("Tu sesión expiró. Vuelve a intentarlo.");
  }
  const commitKey = `${input.practiceId}:${input.bookingId}`;
  const previous = committedBookings.get(commitKey);
  if (previous) {
    return { status: "valid", data: clone({ ...previous, events: [] }) };
  }
  if (input.simulateFailure) {
    return { status: "error", message: "No se pudo guardar. Intenta nuevamente." };
  }
  for (const purpose of context.requiredPurposes) {
    if (input.choices[purpose] !== "accept") {
      return invalid(
        "Para reservar en línea, se requieren las autorizaciones de atención y datos. Puedes contactar a la consulta.",
        "choices",
      );
    }
  }
  const contact = normalizeSubject(input.patient);
  const at = nowDate(now).toISOString();
  const account = accounts.get(session.accountId)!;
  if (context.source === "verified_patient") {
    const state = readPatientsState(input.practiceId);
    const patient = state.patients.find((item) => item.id === session.binding?.patientId);
    if (!patient || patient.status !== "verified") {
      return invalid("Tu sesión expiró. Vuelve a intentarlo.");
    }
    const newEvents: ConsentEvent[] = [];
    const pushEvent = (
      purpose: ConsentPurpose,
      decision: ConsentEvent["decision"],
    ): void => {
      newEvents.push(
        consentEventFor(
          `consent-${patient.id}-${patient.consent.length + newEvents.length + 1}`,
          purpose,
          decision,
          at,
          patient.fullName,
        ),
      );
    };
    for (const purpose of context.requiredPurposes) {
      pushEvent(purpose, "granted");
    }
    if (context.optionalMarketing) {
      if (input.choices.marketing === "accept") {
        pushEvent("marketing", "granted");
      } else if (input.choices.marketing === "decline") {
        pushEvent(
          "marketing",
          context.current.marketing === "granted" ? "withdrawn" : "declined",
        );
      }
    }
    if (newEvents.length) {
      patient.consent.push(...newEvents);
    }
    if (currentConsentPreference(patient.consent, "marketing") === "granted") {
      if (!patient.unsubscribeToken) {
        patient.tokenSerial += 1;
        patient.unsubscribeToken = `baja-${input.practiceId}-${patient.id}-${patient.tokenSerial}`;
      }
    }
    patient.updatedAt = at;
    writePatientsState(state);
    ensureBookingRecord(input.practiceId, input, patient.id);
    const outcome: PatientAccessCommitOutcome = {
      bookingId: input.bookingId,
      linkedPatientId: patient.id,
      events: clone(newEvents),
      current: currentMapForEvents(patient.consent),
    };
    committedBookings.set(commitKey, clone(outcome));
    return { status: "valid", data: outcome };
  }

  // Account-bound provisional evidence: same account + practice + declared subject only.
  const key = context.subjectKey ?? subjectKeyFor(contact);
  const evidenceKey = `${account.id}:${input.practiceId}:${key}`;
  const existing: AccountBoundEvidence = accountBoundEvidence.get(evidenceKey) ?? {
    accountId: account.id,
    practiceId: input.practiceId,
    subjectKey: key,
    events: [],
    updatedAt: at,
  };
  const newEvents: ConsentEvent[] = [];
  const pushEvent = (
    purpose: ConsentPurpose,
    decision: ConsentEvent["decision"],
  ): void => {
    newEvents.push(
      consentEventFor(
        `consent-access-${account.id}-${input.practiceId}-${existing.events.length + newEvents.length + 1}`,
        purpose,
        decision,
        at,
        contact.givenName || "Titular",
      ),
    );
  };
  for (const purpose of context.requiredPurposes) {
    pushEvent(purpose, "granted");
  }
  if (context.optionalMarketing) {
    if (input.choices.marketing === "accept") {
      pushEvent("marketing", "granted");
    } else if (input.choices.marketing === "decline") {
      pushEvent(
        "marketing",
        context.current.marketing === "granted" ? "withdrawn" : "declined",
      );
    }
  }
  if (newEvents.length) {
    existing.events.push(...newEvents);
  }
  existing.updatedAt = at;
  accountBoundEvidence.set(evidenceKey, existing);
  ensureBookingRecord(input.practiceId, input, null);
  const outcome: PatientAccessCommitOutcome = {
    bookingId: input.bookingId,
    linkedPatientId: null,
    events: clone(newEvents),
    current: currentMapForEvents(existing.events),
  };
  committedBookings.set(commitKey, clone(outcome));
  return { status: "valid", data: outcome };
}

/** Legitimate consent withdrawal for account-bound booking evidence (D-091). */
export function withdrawAccountBoundConsent(
  email: string,
  practiceId: string,
  contact: BookingConsentContact,
  purpose: ConsentPurpose,
  now?: Date,
): AdapterResult<Record<ConsentPurpose, ConsentDecision | "undeclared">> {
  const account = accountByEmail(email);
  if (!account) {
    return invalid("No fue posible actualizar tu consentimiento.");
  }
  const key = subjectKeyFor(contact);
  const evidenceKey = `${account.id}:${practiceId}:${key}`;
  const evidence = accountBoundEvidence.get(evidenceKey);
  if (!evidence) {
    return invalid("No hay consentimiento registrado para esta reserva.");
  }
  const current = currentMapForEvents(evidence.events);
  if (current[purpose] === "granted") {
    const at = nowDate(now).toISOString();
    evidence.events.push(
      consentEventFor(
        `consent-access-${account.id}-${practiceId}-${evidence.events.length + 1}`,
        purpose,
        "withdrawn",
        at,
        contact.givenName.trim() || "Titular",
      ),
    );
    evidence.updatedAt = at;
  }
  return { status: "valid", data: currentMapForEvents(evidence.events) };
}

/** QA/tests helper: deterministic pre-built scoped evidence for a fresh synthetic runtime. */
export function resetPatientAccessRuntimeForTests(): void {
  accounts.clear();
  tokens.clear();
  accessEmails.clear();
  accountBoundEvidence.clear();
  committedBookings.clear();
  accountSerial = 0;
  emailSerial = 0;
  sessionSerial = 0;
  patientSession.value = null;
  pendingAccessAction.value = null;
  seedAccounts();
  syncAccessEmails();
}
