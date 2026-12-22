import type {
  ConsentEvent,
  ConsentRequest,
  Patient,
  PatientsState,
} from "../Shared/patients";
import { LEGACY_NOTICE_VERSION } from "../Shared/patients";

/**
 * Deterministic synthetic patient fixtures. Demo-only records with .test
 * contacts and valid synthetic RUTs; no real people, clinical data or mail.
 *
 * Record-level scope fixtures model which professional may see each patient.
 * Authoritative care relationships and enforcement belong to the backend.
 */

export const PATIENT_SCOPE_FIXTURES: Record<
  string,
  { practiceId: string; professionalIds: string[] }
> = {
  "pac-central-001": { practiceId: "central", professionalIds: ["u-pro", "u-dual"] },
  "pac-central-002": { practiceId: "central", professionalIds: ["u-pro"] },
  "pac-central-003": { practiceId: "central", professionalIds: ["u-admin", "u-dual"] },
  "pac-central-004": { practiceId: "central", professionalIds: ["u-pro", "u-dual"] },
  "pac-central-005": { practiceId: "central", professionalIds: ["u-pro"] },
  "pac-central-006": { practiceId: "central", professionalIds: ["u-admin", "u-pro", "u-dual"] },
  "pac-central-007": { practiceId: "central", professionalIds: ["u-pro"] },
  "pac-central-008": { practiceId: "central", professionalIds: ["u-pro"] },
  "pac-norte-001": { practiceId: "norte", professionalIds: ["u-norte"] },
  "pac-norte-002": { practiceId: "norte", professionalIds: ["u-norte"] },
};

type FixturePatient = Omit<Patient, "authorizedProfessionalIds" | "consentRequests"> & {
  consentRequests?: ConsentRequest[];
};

function withScope(patient: FixturePatient): Patient {
  const scope = PATIENT_SCOPE_FIXTURES[patient.id];
  return {
    ...patient,
    authorizedProfessionalIds: scope ? [...scope.professionalIds] : [],
    consentRequests: patient.consentRequests ?? [],
  };
}

function eventKey(patientId: string, partial: Omit<ConsentEvent, "id" | "noticeVersion">): string {
  return `consent-${patientId}-${partial.purpose}-${partial.at}`;
}

function consentEvent(
  patientId: string,
  partial: Omit<ConsentEvent, "id" | "noticeVersion">,
): ConsentEvent {
  return {
    id: eventKey(patientId, partial),
    noticeVersion: LEGACY_NOTICE_VERSION,
    ...partial,
  };
}

const staffRecorder = {
  recorder: "staff" as const,
  recorderName: "Tomás Pérez",
  channel: "in_person" as const,
};

function central(): PatientsState {
  const patients: FixturePatient[] = [
    {
      id: "pac-central-001",
      practiceId: "central",
      fullName: "Josefa Herrera",
      rut: "15432109-8",
      email: "josefa.herrera@demo.test",
      phone: "+56 9 1111 0001",
      status: "provisional",
      identityVerifiedAt: null,
      representative: null,
      invitation: {
        token: "invite-central-pac-central-001-1",
        status: "pending",
        sentAt: "2026-12-10T09:00:00.000Z",
        expiresAt: "2026-12-17T09:00:00.000Z",
        attempts: 1,
        lastError: null,
      },
      unsubscribeToken: null,
      tokenSerial: 0,
      consent: [],
      createdAt: "2026-12-10T08:50:00.000Z",
      updatedAt: "2026-12-10T09:00:00.000Z",
    },
    {
      id: "pac-central-002",
      practiceId: "central",
      fullName: "Camila Muñoz",
      rut: "13579246-2",
      email: "camila.munoz@demo.test",
      phone: "+56 9 1111 0002",
      status: "verified",
      identityVerifiedAt: "2026-12-02T11:15:00.000Z",
      representative: null,
      invitation: {
        token: "invite-central-pac-central-002-1",
        status: "verified",
        sentAt: "2026-12-01T10:00:00.000Z",
        expiresAt: "2026-12-08T10:00:00.000Z",
        attempts: 1,
        lastError: null,
      },
      unsubscribeToken: "baja-central-pac-central-002-1",
      tokenSerial: 1,
      consent: [
        consentEvent("pac-central-002", {
          purpose: "care",
          decision: "granted",
          at: "2026-12-02T11:00:00.000Z",
          declarant: "patient",
          declarantName: "Camila Muñoz",
          ...staffRecorder,
        }),
        consentEvent("pac-central-002", {
          purpose: "data",
          decision: "granted",
          at: "2026-12-02T11:00:00.000Z",
          declarant: "patient",
          declarantName: "Camila Muñoz",
          ...staffRecorder,
        }),
        consentEvent("pac-central-002", {
          purpose: "marketing",
          decision: "granted",
          at: "2026-12-02T11:05:00.000Z",
          declarant: "patient",
          declarantName: "Camila Muñoz",
          ...staffRecorder,
        }),
      ],
      createdAt: "2026-12-01T09:30:00.000Z",
      updatedAt: "2026-12-02T11:15:00.000Z",
    },
    {
      id: "pac-central-003",
      practiceId: "central",
      fullName: "Sofía Araya",
      rut: "11111111-1",
      email: "sofia.araya@demo.test",
      phone: "+56 9 1111 0003",
      status: "verified",
      identityVerifiedAt: "2026-12-03T15:20:00.000Z",
      representative: {
        name: "Paula Araya",
        relationship: "parent",
        verifiedAt: "2026-12-03T15:20:00.000Z",
        verifiedEmail: "paula.araya@demo.test",
      },
      invitation: {
        token: "invite-central-pac-central-003-1",
        status: "verified",
        sentAt: "2026-12-02T14:00:00.000Z",
        expiresAt: "2026-12-09T14:00:00.000Z",
        attempts: 1,
        lastError: null,
      },
      unsubscribeToken: null,
      tokenSerial: 0,
      consent: [
        consentEvent("pac-central-003", {
          purpose: "care",
          decision: "granted",
          at: "2026-12-03T15:25:00.000Z",
          declarant: "representative",
          declarantName: "Paula Araya",
          representativeRelationship: "parent",
          ...staffRecorder,
        }),
        consentEvent("pac-central-003", {
          purpose: "data",
          decision: "granted",
          at: "2026-12-03T15:25:00.000Z",
          declarant: "representative",
          declarantName: "Paula Araya",
          representativeRelationship: "parent",
          ...staffRecorder,
        }),
        consentEvent("pac-central-003", {
          purpose: "marketing",
          decision: "declined",
          at: "2026-12-03T15:26:00.000Z",
          declarant: "representative",
          declarantName: "Paula Araya",
          representativeRelationship: "parent",
          ...staffRecorder,
        }),
      ],
      createdAt: "2026-12-02T13:40:00.000Z",
      updatedAt: "2026-12-03T15:26:00.000Z",
      consentRequests: [
        {
          id: "consentreq-central-pac-central-003-1",
          token: "consent-central-pac-central-003-1",
          status: "link_generated",
          recipient: "representative",
          recipientName: "Paula Araya",
          recipientEmail: "paula.araya@demo.test",
          createdAt: "2026-12-10T10:00:00.000Z",
          updatedAt: "2026-12-10T10:00:00.000Z",
          sentAt: null,
          lastAttemptAt: null,
          attempts: 0,
          lastError: null,
          expiresAt: "2027-12-31T23:59:59.000Z",
          respondedAt: null,
          deliveryChannel: null,
          deliveryAttempts: [],
        },
      ],
    },
    {
      id: "pac-central-004",
      practiceId: "central",
      fullName: "Matías Rojas",
      rut: "18765432-7",
      email: "matias.rojas@demo.test",
      phone: "+56 9 1111 0004",
      status: "provisional",
      identityVerifiedAt: null,
      representative: null,
      invitation: {
        token: "invite-central-pac-central-004-2",
        status: "expired",
        sentAt: "2026-11-20T12:00:00.000Z",
        expiresAt: "2026-11-27T12:00:00.000Z",
        attempts: 2,
        lastError: null,
      },
      unsubscribeToken: null,
      tokenSerial: 0,
      consent: [],
      createdAt: "2026-11-19T11:00:00.000Z",
      updatedAt: "2026-11-27T12:00:00.000Z",
      consentRequests: [
        {
          id: "consentreq-central-pac-central-004-1",
          token: "consent-central-pac-central-004-1",
          status: "expired",
          recipient: "patient",
          recipientName: "Matías Rojas",
          recipientEmail: "matias.rojas@demo.test",
          createdAt: "2026-11-20T12:00:00.000Z",
          updatedAt: "2026-11-20T12:00:00.000Z",
          sentAt: "2026-11-20T12:00:00.000Z",
          lastAttemptAt: "2026-11-20T12:00:00.000Z",
          attempts: 1,
          lastError: null,
          expiresAt: "2026-11-27T12:00:00.000Z",
          respondedAt: null,
          deliveryChannel: "email",
          deliveryAttempts: [
            {
              id: "consentreq-central-pac-central-004-1-attempt-1",
              at: "2026-11-20T12:00:00.000Z",
              channel: "email",
              target: "matias.rojas@demo.test",
              success: true,
              error: null,
            },
          ],
        },
      ],
    },
    {
      id: "pac-central-005",
      practiceId: "central",
      fullName: "Diego Salazar",
      rut: "22222222-2",
      email: "diego.salazar@demo.test",
      phone: "+56 9 1111 0005",
      status: "verified",
      identityVerifiedAt: "2026-12-04T10:10:00.000Z",
      representative: null,
      invitation: {
        token: "invite-central-pac-central-005-1",
        status: "verified",
        sentAt: "2026-12-03T09:00:00.000Z",
        expiresAt: "2026-12-10T09:00:00.000Z",
        attempts: 1,
        lastError: null,
      },
      unsubscribeToken: null,
      tokenSerial: 0,
      consent: [
        consentEvent("pac-central-005", {
          purpose: "care",
          decision: "granted",
          at: "2026-12-04T10:15:00.000Z",
          declarant: "patient",
          declarantName: "Diego Salazar",
          ...staffRecorder,
        }),
        consentEvent("pac-central-005", {
          purpose: "data",
          decision: "granted",
          at: "2026-12-04T10:15:00.000Z",
          declarant: "patient",
          declarantName: "Diego Salazar",
          ...staffRecorder,
        }),
        consentEvent("pac-central-005", {
          purpose: "marketing",
          decision: "declined",
          at: "2026-12-04T10:16:00.000Z",
          declarant: "patient",
          declarantName: "Diego Salazar",
          ...staffRecorder,
        }),
      ],
      createdAt: "2026-12-03T08:45:00.000Z",
      updatedAt: "2026-12-04T10:16:00.000Z",
    },
    {
      id: "pac-central-006",
      practiceId: "central",
      fullName: "Valentina Cruz",
      rut: "33333333-3",
      email: "valentina.cruz@demo.test",
      phone: "+56 9 1111 0006",
      status: "verified",
      identityVerifiedAt: "2026-12-01T16:40:00.000Z",
      representative: null,
      invitation: {
        token: "invite-central-pac-central-006-1",
        status: "verified",
        sentAt: "2026-11-30T15:00:00.000Z",
        expiresAt: "2026-12-07T15:00:00.000Z",
        attempts: 1,
        lastError: null,
      },
      unsubscribeToken: "baja-central-pac-central-006-1",
      tokenSerial: 1,
      consent: [
        consentEvent("pac-central-006", {
          purpose: "care",
          decision: "granted",
          at: "2026-12-01T16:45:00.000Z",
          declarant: "patient",
          declarantName: "Valentina Cruz",
          ...staffRecorder,
        }),
        consentEvent("pac-central-006", {
          purpose: "data",
          decision: "granted",
          at: "2026-12-01T16:45:00.000Z",
          declarant: "patient",
          declarantName: "Valentina Cruz",
          ...staffRecorder,
        }),
        consentEvent("pac-central-006", {
          purpose: "marketing",
          decision: "granted",
          at: "2026-12-01T16:46:00.000Z",
          declarant: "patient",
          declarantName: "Valentina Cruz",
          ...staffRecorder,
        }),
        consentEvent("pac-central-006", {
          purpose: "marketing",
          decision: "withdrawn",
          at: "2026-12-05T11:30:00.000Z",
          declarant: "patient",
          declarantName: "Valentina Cruz",
          recorder: "system",
          recorderName: "Sistema (simulación)",
          channel: "email_link",
        }),
      ],
      createdAt: "2026-11-30T14:30:00.000Z",
      updatedAt: "2026-12-05T11:30:00.000Z",
    },
    {
      id: "pac-central-007",
      practiceId: "central",
      fullName: "Tomás Bravo",
      rut: "4444444-5",
      email: "tomas.bravo@demo.test",
      phone: "+56 9 1111 0007",
      status: "provisional",
      identityVerifiedAt: null,
      representative: null,
      invitation: {
        token: "invite-central-pac-central-007-1",
        status: "invalid",
        sentAt: "2026-12-06T10:00:00.000Z",
        expiresAt: "2026-12-13T10:00:00.000Z",
        attempts: 1,
        lastError: "Error de envío de correo.",
      },
      unsubscribeToken: null,
      tokenSerial: 0,
      consent: [],
      createdAt: "2026-12-06T09:40:00.000Z",
      updatedAt: "2026-12-06T10:00:00.000Z",
      consentRequests: [
        {
          id: "consentreq-central-pac-central-007-1",
          token: "consent-central-pac-central-007-1",
          status: "send_error",
          recipient: "patient",
          recipientName: "Tomás Bravo",
          recipientEmail: "tomas.bravo@demo.test",
          createdAt: "2026-12-06T10:00:00.000Z",
          updatedAt: "2026-12-06T10:00:00.000Z",
          sentAt: null,
          lastAttemptAt: "2026-12-06T10:00:00.000Z",
          attempts: 1,
          lastError: "No se pudo enviar el correo.",
          expiresAt: "2027-12-31T23:59:59.000Z",
          respondedAt: null,
          deliveryChannel: null,
          deliveryAttempts: [
            {
              id: "consentreq-central-pac-central-007-1-attempt-1",
              at: "2026-12-06T10:00:00.000Z",
              channel: "email",
              target: "tomas.bravo@demo.test",
              success: false,
              error: "No se pudo enviar el correo.",
            },
          ],
        },
      ],
    },
    {
      id: "pac-central-008",
      practiceId: "central",
      fullName: "Isidora Paredes",
      rut: "5555555-9",
      email: "isidora.paredes@demo.test",
      phone: "+56 9 1111 0008",
      status: "provisional",
      identityVerifiedAt: null,
      representative: null,
      invitation: null,
      unsubscribeToken: null,
      tokenSerial: 0,
      consent: [],
      createdAt: "2026-12-11T09:10:00.000Z",
      updatedAt: "2026-12-11T09:10:00.000Z",
    },
  ];

  return {
    version: 1,
    practiceId: "central",
    patients: patients.map(withScope),
    receipts: [],
    bookingConsentRecords: [],
    revokedTokens: ["invite-central-revocada-001", "consent-central-revocada-001"],
  };
}

function norte(): PatientsState {
  const patients: FixturePatient[] = [
    {
      id: "pac-norte-001",
      practiceId: "norte",
      fullName: "Fernanda Lagos",
      rut: "6666666-2",
      email: "fernanda.lagos@demo.test",
      phone: "+56 9 2222 0001",
      status: "verified",
      identityVerifiedAt: "2026-12-04T13:00:00.000Z",
      representative: null,
      invitation: {
        token: "invite-norte-pac-norte-001-1",
        status: "verified",
        sentAt: "2026-12-03T12:00:00.000Z",
        expiresAt: "2026-12-10T12:00:00.000Z",
        attempts: 1,
        lastError: null,
      },
      unsubscribeToken: null,
      tokenSerial: 0,
      consent: [
        consentEvent("pac-norte-001", {
          purpose: "care",
          decision: "granted",
          at: "2026-12-04T13:05:00.000Z",
          declarant: "patient",
          declarantName: "Fernanda Lagos",
          recorder: "staff",
          recorderName: "Ignacio Fuentes",
          channel: "in_person",
        }),
        consentEvent("pac-norte-001", {
          purpose: "data",
          decision: "granted",
          at: "2026-12-04T13:05:00.000Z",
          declarant: "patient",
          declarantName: "Fernanda Lagos",
          recorder: "staff",
          recorderName: "Ignacio Fuentes",
          channel: "in_person",
        }),
        consentEvent("pac-norte-001", {
          purpose: "marketing",
          decision: "declined",
          at: "2026-12-04T13:06:00.000Z",
          declarant: "patient",
          declarantName: "Fernanda Lagos",
          recorder: "staff",
          recorderName: "Ignacio Fuentes",
          channel: "in_person",
        }),
      ],
      createdAt: "2026-12-03T11:40:00.000Z",
      updatedAt: "2026-12-04T13:06:00.000Z",
    },
    {
      id: "pac-norte-002",
      practiceId: "norte",
      fullName: "Andrés Cárdenas",
      rut: "7777777-6",
      email: "andres.cardenas@demo.test",
      phone: "+56 9 2222 0002",
      status: "provisional",
      identityVerifiedAt: null,
      representative: null,
      invitation: {
        token: "invite-norte-pac-norte-002-1",
        status: "pending",
        sentAt: "2026-12-09T10:00:00.000Z",
        expiresAt: "2026-12-16T10:00:00.000Z",
        attempts: 1,
        lastError: null,
      },
      unsubscribeToken: null,
      tokenSerial: 0,
      consent: [],
      createdAt: "2026-12-09T09:45:00.000Z",
      updatedAt: "2026-12-09T10:00:00.000Z",
      consentRequests: [
        {
          id: "consentreq-norte-pac-norte-002-1",
          token: "consent-norte-pac-norte-002-1",
          status: "sent",
          recipient: "patient",
          recipientName: "Andrés Cárdenas",
          recipientEmail: "andres.cardenas@demo.test",
          createdAt: "2026-12-09T10:00:00.000Z",
          updatedAt: "2026-12-09T10:00:00.000Z",
          sentAt: "2026-12-09T10:00:00.000Z",
          lastAttemptAt: "2026-12-09T10:00:00.000Z",
          attempts: 1,
          lastError: null,
          expiresAt: "2027-12-31T23:59:59.000Z",
          respondedAt: null,
          deliveryChannel: "email",
          deliveryAttempts: [
            {
              id: "consentreq-norte-pac-norte-002-1-attempt-1",
              at: "2026-12-09T10:00:00.000Z",
              channel: "email",
              target: "andres.cardenas@demo.test",
              success: true,
              error: null,
            },
          ],
        },
      ],
    },
  ];

  return {
    version: 1,
    practiceId: "norte",
    patients: patients.map(withScope),
    receipts: [],
    bookingConsentRecords: [],
    revokedTokens: [],
  };
}

export function defaultPatientsState(practiceId: string): PatientsState {
  return practiceId === "norte" ? norte() : central();
}

export function emptyPatientsState(practiceId: string): PatientsState {
  return {
    version: 1,
    practiceId,
    patients: [],
    receipts: [],
    bookingConsentRecords: [],
    revokedTokens: [],
  };
}
