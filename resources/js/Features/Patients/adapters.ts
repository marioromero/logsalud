import type { AdapterResult, MockSession } from "../Shared/identity";
import { isValidEmail, isValidPhone, normalizeRut } from "../Shared/agenda";
import {
  CONSENT_PURPOSES,
  NOTICE_VERSION,
  REPRESENTATIVE_RELATIONSHIPS,
  VERIFICATION_CODE,
  currentConsentPreference,
  PATIENT_STATUS_LABELS,
  type ConsentDeclarant,
  type ConsentEvent,
  type ConsentInput,
  type ContactInput,
  type InvitationConsentInput,
  type InvitationConsentReceipt,
  type InvitationSendOptions,
  type MarketingPreferenceView,
  type MarketingWithdrawOutcome,
  type Patient,
  type PatientInput,
  type PatientSaveResult,
  type PatientsAdapter,
  type PatientsState,
  type PublicConsentDraft,
  type PublicConsentReceipt,
  type PublicInvitationStatus,
  type PublicInvitationVerified,
  type PublicInvitationView,
  type VerifyPatientInput,
} from "../Shared/patients";
import { resolveAccess } from "../Identity/adapters";
import {
  readAllPatientsStates,
  readPatientsState,
  writePatientsState,
} from "./storage";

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
  }
  return {
    error: invalid("El código de baja no es válido o ya no está disponible."),
  };
}

interface ResolvedInvitationOutcome {
  status: PublicInvitationStatus;
  state?: PatientsState;
  patient?: Patient;
}

function resolveInvitationOutcome(raw: string): ResolvedInvitationOutcome {
  const token = raw.trim();
  if (!token) {
    return { status: "invalid" };
  }
  for (const state of readAllPatientsStates()) {
    if (state.revokedTokens.includes(token)) {
      return { status: "revoked" };
    }
    const patient = state.patients.find(
      (item) => item.invitation?.token === token,
    );
    if (patient?.invitation) {
      let status: PublicInvitationStatus = patient.invitation.status;
      if (
        status === "pending" &&
        patient.invitation.expiresAt &&
        Date.parse(patient.invitation.expiresAt) <= Date.now()
      ) {
        status = "expired";
      }
      return { status, state, patient };
    }
  }
  return { status: "invalid" };
}

function marketingPreferenceFor(resolved: ResolvedMarketingToken): MarketingPreferenceView {
  const events = resolved.patient
    ? resolved.patient.consent
    : (resolved.receipt?.events ?? []);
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
        representative: null,
        invitation: null,
        unsubscribeToken: null,
        tokenSerial: 0,
        consent: [],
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

      patient.email = email;
      patient.phone = phone;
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
            "No se pudo enviar la invitación (fallo simulado). El enrolamiento se conserva; puedes reintentar.",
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
      writePatientsState(state);
      return { status: "valid", data: clone(patient) };
    },

    recordConsent(
      session: MockSession,
      practiceId: string,
      patientId: string,
      input: ConsentInput,
    ): AdapterResult<Patient> {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const { state, patient } = scoped;
      if (!CONSENT_PURPOSES.includes(input.purpose)) {
        return invalid("Seleccione un propósito de consentimiento válido.");
      }
      if (!["granted", "declined", "withdrawn"].includes(input.decision)) {
        return invalid("Seleccione una decisión de consentimiento válida.");
      }
      if (input.declarant !== "patient" && input.declarant !== "representative") {
        return invalid("Seleccione quién declara el consentimiento.");
      }
      if (input.declarant === "representative" && !patient.representative) {
        return invalid(
          "El paciente no tiene un representante verificado. Verifica la autoridad del representante antes de registrar su declaración.",
          "declarant",
        );
      }
      const at = new Date().toISOString();
      const declarantName =
        input.declarant === "representative" && patient.representative
          ? patient.representative.name
          : patient.fullName;
      const relationship =
        input.declarant === "representative" && patient.representative
          ? patient.representative.relationship
          : undefined;
      const event = consentEventFor(
        `consent-${patient.id}-${patient.consent.length + 1}`,
        input.purpose,
        input.decision,
        at,
        input.declarant,
        declarantName,
        relationship,
        "staff",
        session.displayName,
        "in_person",
      );
      patient.consent.push(event);
      if (
        input.purpose === "marketing" &&
        input.decision === "granted" &&
        !patient.unsubscribeToken
      ) {
        patient.unsubscribeToken = issueUnsubscribeToken(practiceId, patient);
      }
      patient.updatedAt = at;
      writePatientsState(state);
      return { status: "valid", data: clone(patient) };
    },

    recordPublicConsent(
      practiceId: string,
      bookingId: string,
      input: PublicConsentDraft,
    ): AdapterResult<PublicConsentReceipt> {
      if (!input.care || !input.data) {
        return invalid(
          "Debes aceptar de forma separada los consentimientos de atención y tratamiento de datos para confirmar la reserva. El marketing es opcional.",
          "consent",
        );
      }
      if (input.declarant !== "patient" && input.declarant !== "representative") {
        return invalid("Seleccione quién declara los consentimientos.");
      }
      const rep = normalizeRepresentative(
        input.declarant,
        input.representativeName,
        input.representativeRelationship,
      );
      if ("error" in rep) {
        return rep.error;
      }
      const at = new Date().toISOString();
      const patientName = input.patientName.trim() || "Titular";
      const declarantName = input.declarant === "representative" ? rep.name : patientName;
      const relationship =
        input.declarant === "representative" ? rep.relationship : undefined;
      const choices: PublicConsentReceipt["choices"] = {
        care: "granted",
        data: "granted",
        marketing: input.marketing ? "granted" : "declined",
      };
      const events: ConsentEvent[] = CONSENT_PURPOSES.map((purpose) =>
        consentEventFor(
          `consent-${practiceId}-${bookingId}-${purpose}`,
          purpose,
          choices[purpose],
          at,
          input.declarant,
          declarantName,
          relationship,
          "self",
          declarantName,
          "public_booking",
        ),
      );
      const unsubscribeToken = input.marketing
        ? `baja-${practiceId}-res-${bookingId}-1`
        : null;
      const receipt: PublicConsentReceipt = {
        id: `receipt-${practiceId}-${bookingId}`,
        practiceId,
        bookingId,
        noticeVersion: NOTICE_VERSION,
        declarant: input.declarant,
        declarantName,
        representativeRelationship: relationship,
        createdAt: at,
        choices,
        unsubscribeToken,
        events,
      };
      const state = readPatientsState(practiceId);
      state.receipts.push(receipt);
      writePatientsState(state);
      return { status: "valid", data: clone(receipt) };
    },

    reviewInvitationToken(token: string): AdapterResult<PublicInvitationView> {
      const outcome = resolveInvitationOutcome(token);
      return {
        status: "valid",
        data: {
          status: outcome.status,
          canVerify: outcome.status === "pending",
          noticeVersion: NOTICE_VERSION,
        },
      };
    },

    verifyInvitation(
      token: string,
      input: VerifyPatientInput,
    ): AdapterResult<PublicInvitationVerified> {
      const outcome = resolveInvitationOutcome(token);
      if (!outcome.state || !outcome.patient) {
        if (outcome.status === "revoked") {
          return invalid(
            "La invitación fue revocada por un cambio de contacto. Solicita un nuevo enlace a la consulta.",
          );
        }
        return invalid(
          "La invitación no es válida. Solicita un nuevo enlace a la consulta.",
        );
      }
      if (outcome.status === "expired") {
        return invalid("La invitación expiró. Solicita un nuevo enlace a la consulta.");
      }
      if (outcome.status === "invalid") {
        return invalid(
          "La invitación fue invalidada. Solicita un nuevo enlace a la consulta.",
        );
      }
      if (outcome.status === "verified" || outcome.patient.status === "verified") {
        return invalid("La invitación ya fue verificada.");
      }
      const applied = applyPatientVerification(
        outcome.patient,
        input,
        new Date().toISOString(),
      );
      if (applied.status !== "valid") {
        return applied;
      }
      writePatientsState(outcome.state);
      return {
        status: "valid",
        data: {
          patientName: outcome.patient.fullName,
          noticeVersion: NOTICE_VERSION,
          representativeName: outcome.patient.representative?.name ?? null,
          representativeRelationship:
            outcome.patient.representative?.relationship ?? null,
        },
      };
    },

    recordInvitationConsent(
      token: string,
      input: InvitationConsentInput,
    ): AdapterResult<InvitationConsentReceipt> {
      const outcome = resolveInvitationOutcome(token);
      if (!outcome.state || !outcome.patient || outcome.status !== "verified") {
        return invalid(
          "La invitación debe estar verificada antes de registrar los consentimientos.",
        );
      }
      const { state, patient } = outcome;
      if (!input.care || !input.data) {
        return invalid(
          "Debes aceptar de forma separada los consentimientos de atención y tratamiento de datos para completar la inscripción. El marketing es opcional.",
          "consent",
        );
      }
      if (input.declarant !== "patient" && input.declarant !== "representative") {
        return invalid("Seleccione quién declara los consentimientos.");
      }
      if (input.declarant === "representative" && !patient.representative) {
        return invalid(
          "El paciente no tiene un representante verificado. Verifica la autoridad del representante antes de registrar su declaración.",
          "declarant",
        );
      }
      const at = new Date().toISOString();
      const declarantName =
        input.declarant === "representative" && patient.representative
          ? patient.representative.name
          : patient.fullName;
      const relationship =
        input.declarant === "representative" && patient.representative
          ? patient.representative.relationship
          : undefined;
      const choices: InvitationConsentReceipt["choices"] = {
        care: "granted",
        data: "granted",
        marketing: input.marketing ? "granted" : "declined",
      };
      const base = patient.consent.length;
      const events: ConsentEvent[] = CONSENT_PURPOSES.map((purpose, index) =>
        consentEventFor(
          `consent-${patient.id}-${base + index + 1}`,
          purpose,
          choices[purpose],
          at,
          input.declarant,
          declarantName,
          relationship,
          "self",
          declarantName,
          "invitation_link",
        ),
      );
      patient.consent.push(...events);
      let unsubscribeToken: string | null = null;
      if (input.marketing) {
        if (!patient.unsubscribeToken) {
          patient.unsubscribeToken = issueUnsubscribeToken(state.practiceId, patient);
        }
        unsubscribeToken = patient.unsubscribeToken;
      }
      patient.updatedAt = at;
      writePatientsState(state);
      const receipt: InvitationConsentReceipt = {
        noticeVersion: NOTICE_VERSION,
        declarant: input.declarant,
        declarantName,
        representativeRelationship: relationship,
        choices,
        unsubscribeToken,
        events: clone(events),
      };
      return { status: "valid", data: clone(receipt) };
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
