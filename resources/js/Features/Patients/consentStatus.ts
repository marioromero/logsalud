import type { MockSession } from "../Shared/identity";
import {
  summarizeConsent,
  type ConsentEvent,
  type ConsentStatusSummary,
  type Patient,
} from "../Shared/patients";
import { resolveAccess } from "../Identity/adapters";
import { ownProfile } from "../Agenda/blocks";
import { readCatalogState } from "../Catalog/storage";
import { patientsRevision, readPatientsState } from "./storage";

const PROFILE_BY_USER: Record<string, string> = {
  "central/u-admin": "pro-camila",
  "central/u-pro": "pro-tomas",
  "central/u-dual": "pro-valentina",
  "norte/u-norte": "pro-ignacio",
};

export function assignedProfessionalNames(
  practiceId: string,
  userIds: string[],
): string[] {
  const profileIds = userIds
    .map((userId) => PROFILE_BY_USER[`${practiceId}/${userId}`])
    .filter((value): value is string => Boolean(value));
  if (!profileIds.length) {
    return [];
  }
  const catalog = readCatalogState(practiceId);
  return catalog.professionals
    .filter((professional) => profileIds.includes(professional.id))
    .map((professional) => professional.name);
}

export interface AppointmentConsentView {
  summary: ConsentStatusSummary;
  owner: "patient" | "booking";
  patientId?: string;
  bookingId?: string;
}

export interface AppointmentConsentTarget {
  id: string;
  patientId?: string;
  professionalId: string;
}

export function summarizeConsentEvents(events: ConsentEvent[]): ConsentStatusSummary {
  return summarizeConsent(events);
}

export function patientConsentSummary(patient: Patient): ConsentStatusSummary {
  return summarizeConsent(patient.consent);
}

export function bookingConsentSummary(
  practiceId: string,
  bookingId: string,
): ConsentStatusSummary | null {
  // Reactive dependency for same-runtime recipient responses.
  void patientsRevision.value;
  const state = readPatientsState(practiceId);
  const record = state.bookingConsentRecords.find(
    (item) => item.bookingId === bookingId && item.practiceId === practiceId,
  );
  if (!record) {
    return null;
  }
  if (record.patientId) {
    const patient = state.patients.find(
      (item) => item.id === record.patientId && item.practiceId === practiceId,
    );
    if (patient) {
      return summarizeConsent(patient.consent);
    }
  }
  return summarizeConsent(record.consent);
}

export function resolvePatientConsentView(
  session: MockSession,
  practiceId: string,
  patientId: string,
): AppointmentConsentView | null {
  // Reactive dependency for same-runtime recipient responses.
  void patientsRevision.value;
  if (session.practiceId !== practiceId) {
    return null;
  }
  if (!resolveAccess(session, "patients", practiceId).allowed) {
    return null;
  }
  const state = readPatientsState(practiceId);
  const patient = state.patients.find(
    (item) => item.id === patientId && item.practiceId === practiceId,
  );
  if (!patient || !patient.authorizedProfessionalIds.includes(session.userId)) {
    return null;
  }
  return {
    summary: summarizeConsent(patient.consent),
    owner: "patient",
    patientId: patient.id,
  };
}

/**
 * Resolve consent status only for authorized care/consent actors. Redacted
 * booking-only calendar views and unrelated/cross-practice records return null.
 */
export function resolveAppointmentConsent(
  session: MockSession,
  practiceId: string,
  appointment: AppointmentConsentTarget,
): AppointmentConsentView | null {
  // Reactive dependency for same-runtime recipient responses.
  void patientsRevision.value;
  if (session.practiceId !== practiceId) {
    return null;
  }
  if (!resolveAccess(session, "patients", practiceId).allowed) {
    return null;
  }
  const state = readPatientsState(practiceId);
  if (appointment.patientId) {
    const patient = state.patients.find(
      (item) => item.id === appointment.patientId && item.practiceId === practiceId,
    );
    if (!patient || !patient.authorizedProfessionalIds.includes(session.userId)) {
      return null;
    }
    return {
      summary: summarizeConsent(patient.consent),
      owner: "patient",
      patientId: patient.id,
    };
  }
  const booking = state.bookingConsentRecords.find(
    (item) => item.bookingId === appointment.id && item.practiceId === practiceId,
  );
  if (booking?.patientId) {
    const patient = state.patients.find(
      (item) => item.id === booking.patientId && item.practiceId === practiceId,
    );
    if (!patient || !patient.authorizedProfessionalIds.includes(session.userId)) {
      return null;
    }
    return {
      summary: summarizeConsent(patient.consent),
      owner: "patient",
      patientId: patient.id,
    };
  }
  if (!booking) {
    return null;
  }
  // Booking-only consent status is shown only on the treating professional's
  // own authorized agenda; redacted/colleague booking calendars omit it.
  if (ownProfile(session) !== appointment.professionalId) {
    return null;
  }
  return {
    summary: summarizeConsent(booking.consent),
    owner: "booking",
    bookingId: booking.bookingId,
  };
}
