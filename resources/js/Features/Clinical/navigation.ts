import { ref } from "vue";
import type { Appointment } from "../Shared/agenda";
import type { MockSession } from "../Shared/identity";
import type { Patient } from "../Shared/patients";
import { resolveAppointmentConsent } from "../Patients/consentStatus";

export const CLINICAL_CONTEXT_DENIED_MESSAGE =
  "No tiene acceso a la ficha clínica solicitada desde esa cita o no está disponible para su rol.";

/** In-preview navigation intent shared by patient and completed-appointment callers. */
export interface ClinicalOpenRequest {
  nonce: number;
  patientId?: string;
  /** Legacy selector retained for safe denial; never sufficient on its own. */
  patientRut?: string;
  appointmentId?: string;
}

export type ClinicalAppointmentTarget = Pick<
  Appointment,
  "id" | "patientId" | "professionalId" | "patient"
>;

let sequence = 0;
export const pendingClinicalOpen = ref<ClinicalOpenRequest | null>(null);

function normalizedRutKey(value: string): string {
  return value.replace(/[^0-9k]/gi, "").toLowerCase();
}

/**
 * Resolve the existing authorized, verified clinical patient for an appointment.
 * Explicit appointment links and verified appointment consent owners are the
 * only associations; matching a RUT alone is never sufficient.
 */
export function resolveAuthorizedClinicalPatientForAppointment(
  session: MockSession,
  practiceId: string,
  appointment: ClinicalAppointmentTarget,
  patients: Patient[],
): Patient | null {
  if (session.practiceId !== practiceId || !session.practiceIds.includes(practiceId)) {
    return null;
  }
  const eligible = patients.filter(
    (patient) =>
      patient.practiceId === practiceId &&
      patient.status === "verified" &&
      patient.authorizedProfessionalIds.includes(session.userId),
  );
  const appointmentRut = normalizedRutKey(appointment.patient.rut);
  if (!appointmentRut) {
    return null;
  }
  const matchesAppointment = (patient: Patient): boolean =>
    normalizedRutKey(patient.rut) === appointmentRut;
  if (appointment.patientId) {
    const patient = eligible.find((item) => item.id === appointment.patientId);
    return patient && matchesAppointment(patient) ? patient : null;
  }
  const consent = resolveAppointmentConsent(session, practiceId, appointment);
  if (!consent || consent.owner !== "patient" || !consent.patientId) {
    return null;
  }
  const patient = eligible.find((item) => item.id === consent.patientId);
  return patient && matchesAppointment(patient) ? patient : null;
}

/** Controlled navigation context: an explicit authorized patient id is required. */
export function resolveClinicalContextPatient(
  patients: Patient[],
  context: Pick<ClinicalOpenRequest, "patientId" | "patientRut">,
): Patient | null {
  if (!context.patientId) {
    return null;
  }
  return patients.find((patient) => patient.id === context.patientId) ?? null;
}

export function requestClinicalOpen(input: Omit<ClinicalOpenRequest, "nonce">): void {
  sequence += 1;
  pendingClinicalOpen.value = { ...input, nonce: sequence };
}

export function consumeClinicalOpen(): ClinicalOpenRequest | null {
  const current = pendingClinicalOpen.value;
  pendingClinicalOpen.value = null;
  return current;
}
