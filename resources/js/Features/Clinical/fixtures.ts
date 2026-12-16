import type {
  Attendance,
  AttendanceMedia,
  AttendanceSnapshot,
  AttendanceTreatmentItem,
  CareParticipationEvent,
  ClinicalIntakeInput,
  ClinicalRecord,
  ClinicalState,
} from "../Shared/clinical";

/**
 * Deterministic synthetic clinical fixtures. Demo-only records, .test
 * contacts and bundled synthetic media; no real people or health data.
 */

export const SYNTHETIC_IMAGE_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+X1vRAAAAAElFTkSuQmCC";

export const SYNTHETIC_PNG_MEDIA: AttendanceMedia = {
  id: "media-sintetica-foto-001",
  name: "foto-ejercicio-sintetica.png",
  kind: "image",
  mime: "image/png",
  sizeBytes: 68,
  visibility: "private",
  dataUrl: SYNTHETIC_IMAGE_DATA_URL,
  synthetic: true,
};

export const SYNTHETIC_DOCUMENT_MEDIA: AttendanceMedia = {
  id: "media-sintetica-doc-001",
  name: "informe-ejercicio-sintetico.pdf",
  kind: "document",
  mime: "application/pdf",
  sizeBytes: 2048,
  visibility: "shared",
  dataUrl: null,
  synthetic: true,
};

function intake(partial: Partial<ClinicalIntakeInput>): ClinicalIntakeInput {
  return {
    documentType: "RUT",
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
    ...partial,
  };
}

function item(
  id: string,
  treatmentId: string,
  treatmentName: string,
  catalogPriceClp: number,
  agreedAmountClp: number,
): AttendanceTreatmentItem {
  return { id, treatmentId, treatmentName, catalogPriceClp, agreedAmountClp };
}

function snapshot(partial: Partial<AttendanceSnapshot> & {
  date: string;
  time: string;
  professionalId: string;
  professionalName: string;
  location: AttendanceSnapshot["location"];
  treatmentDescription: string;
}): AttendanceSnapshot {
  return {
    internalNotes: "",
    patientVisibleNotes: "",
    instructions: "",
    programReference: "",
    items: [],
    media: [],
    ...partial,
  };
}

interface AttendanceSeed {
  id: string;
  practiceId: string;
  patientId: string;
  createdAt: string;
  createdBy: string;
  createdByName: string;
  appointmentId?: string | null;
  current: AttendanceSnapshot;
  corrections?: Attendance["corrections"];
}

function attendance(seed: AttendanceSeed): Attendance {
  return {
    appointmentId: null,
    corrections: [],
    ...seed,
  };
}

function centralRecords(): ClinicalRecord[] {
  return [
    {
      id: "HC-CENTRAL-0002",
      practiceId: "central",
      patientId: "pac-central-002",
      createdAt: "2026-12-02T11:20:00.000Z",
      createdBy: "u-pro",
      createdByName: "Tomás Pérez",
      updatedAt: "2026-12-02T11:20:00.000Z",
      updatedBy: "u-pro",
      updatedByName: "Tomás Pérez",
      identitySnapshot: {
        fullName: "Camila Muñoz",
        rut: "13579246-2",
        email: "camila.munoz@demo.test",
        phone: "+56 9 1111 0002",
      },
      intake: intake({
        documentNumber: "13579246-2",
        address: "Av. Providencia 1234, Santiago",
        admissionDate: "2026-12-02",
        birthDate: "1990-05-14",
        sex: "Femenino",
        occupation: "Docente",
        healthSystem: "FONASA",
        diagnosis: "Lumbalgia mecánica",
        evaluation: "Dolor lumbar izquierdo de tres semanas de evolución.",
        anthropometry: "Talla 164 cm · Peso 62 kg",
        physicalExamination: "Movilidad lumbar limitada en flexión.",
        specialTests: "Lasègue negativo.",
        examsImages: "Radiografía sintética sin hallazgos.",
        symptoms: "Dolor al flexo-extensión y al permanecer sentada.",
        therapyObjective: "Recuperar movilidad lumbar y tolerancia a la marcha.",
        observations: "Evaluación inicial de demostración.",
      }),
    },
    {
      id: "HC-CENTRAL-0003",
      practiceId: "central",
      patientId: "pac-central-003",
      createdAt: "2026-12-03T15:30:00.000Z",
      createdBy: "u-dual",
      createdByName: "Valentina Soto",
      updatedAt: "2026-12-03T15:30:00.000Z",
      updatedBy: "u-dual",
      updatedByName: "Valentina Soto",
      identitySnapshot: {
        fullName: "Sofía Araya",
        rut: "11111111-1",
        email: "sofia.araya@demo.test",
        phone: "+56 9 1111 0003",
      },
      intake: intake({
        documentNumber: "11111111-1",
        address: "Pasaje Los Olmos 456, Santiago",
        admissionDate: "2026-12-03",
        birthDate: "2015-08-21",
        sex: "Femenino",
        occupation: "Estudiante",
        healthSystem: "FONASA",
        representativeName: "Paula Araya",
        representativeRelationship: "Madre, padre o tutor/a",
        diagnosis: "Evaluación postural en seguimiento",
        evaluation: "Control de alineación y ejercicios de base.",
        therapyObjective: "Mantener control postural durante actividades diarias.",
      }),
    },
    {
      id: "HC-CENTRAL-0006",
      practiceId: "central",
      patientId: "pac-central-006",
      createdAt: "2026-12-01T17:00:00.000Z",
      createdBy: "u-dual",
      createdByName: "Valentina Soto",
      updatedAt: "2026-12-01T17:00:00.000Z",
      updatedBy: "u-dual",
      updatedByName: "Valentina Soto",
      identitySnapshot: {
        fullName: "Valentina Cruz",
        rut: "33333333-3",
        email: "valentina.cruz@demo.test",
        phone: "+56 9 1111 0006",
      },
      intake: intake({
        documentNumber: "33333333-3",
        address: "Los Aromos 789, Santiago",
        admissionDate: "2026-12-01",
        birthDate: "1994-11-02",
        sex: "Femenino",
        occupation: "Diseñadora",
        healthSystem: "ISAPRE",
        diagnosis: "Dolor cervical asociado a postura laboral",
        evaluation: "Dolor cervical derecho con tensión de trapecio.",
        therapyObjective: "Reducir dolor cervical y mejorar ergonomía.",
      }),
    },
  ];
}

function centralAttendances(): Attendance[] {
  const correctedPrevious = snapshot({
    date: "2026-11-10",
    time: "09:00",
    professionalId: "pro-tomas",
    professionalName: "Tomás Pérez",
    location: "clinic",
    treatmentDescription: "Sesión lumbar 1",
    internalNotes: "Buena tolerancia inicial.",
    patientVisibleNotes: "Realizó ejercicios de movilidad sin dolor agudo.",
    instructions: "Aplicar pauta de movilidad dos veces al día.",
    items: [item("item-001-1", "tr-lumbar", "Rehabilitación lumbar", 30000, 30000)],
  });

  return [
    attendance({
      id: "att-central-002-1",
      practiceId: "central",
      patientId: "pac-central-002",
      createdAt: "2026-11-10T09:45:00.000Z",
      createdBy: "u-pro",
      createdByName: "Tomás Pérez",
      current: snapshot({
        date: "2026-11-10",
        time: "09:00",
        professionalId: "pro-tomas",
        professionalName: "Tomás Pérez",
        location: "clinic",
        treatmentDescription: "Sesión lumbar 1 (corregida)",
        internalNotes: "Buena tolerancia inicial; se ajusta descripción.",
        patientVisibleNotes: "Realizó ejercicios de movilidad sin dolor agudo.",
        instructions: "Aplicar pauta de movilidad dos veces al día.",
        programReference: "Programa Rehabilitación lumbar",
        items: [
          item("item-001-1", "tr-lumbar", "Rehabilitación lumbar", 30000, 28000),
          item("item-001-2", "tr-evaluacion", "Evaluación inicial", 20000, 20000),
        ],
      }),
      corrections: [
        {
          id: "correction-001",
          reason: "Corrección de descripción y monto acordado de la sesión.",
          correctedAt: "2026-11-10T10:15:00.000Z",
          correctedBy: "u-pro",
          correctedByName: "Tomás Pérez",
          previous: correctedPrevious,
        },
      ],
    }),
    attendance({
      id: "att-central-002-2",
      practiceId: "central",
      patientId: "pac-central-002",
      createdAt: "2026-11-17T10:00:00.000Z",
      createdBy: "u-pro",
      createdByName: "Tomás Pérez",
      current: snapshot({
        date: "2026-11-17",
        time: "09:30",
        professionalId: "pro-tomas",
        professionalName: "Tomás Pérez",
        location: "clinic",
        treatmentDescription: "Sesión lumbar 2",
        internalNotes: "Dolor lumbar en descenso.",
        patientVisibleNotes: "Toleró ejercicios activos sin dolor irradiado.",
        instructions: "Continuar con pausas activas cada dos horas.",
        items: [item("item-002-1", "tr-lumbar", "Rehabilitación lumbar", 30000, 30000)],
      }),
    }),
    attendance({
      id: "att-central-002-3",
      practiceId: "central",
      patientId: "pac-central-002",
      createdAt: "2026-11-24T10:00:00.000Z",
      createdBy: "u-pro",
      createdByName: "Tomás Pérez",
      current: snapshot({
        date: "2026-11-24",
        time: "09:30",
        professionalId: "pro-tomas",
        professionalName: "Tomás Pérez",
        location: "clinic",
        treatmentDescription: "Sesión lumbar 3",
        internalNotes: "Mejora de flexión lumbar.",
        patientVisibleNotes: "Completó el circuito de movilidad.",
        instructions: "Mantener pauta domiciliaria.",
        items: [item("item-003-1", "tr-lumbar", "Rehabilitación lumbar", 30000, 30000)],
      }),
    }),
    attendance({
      id: "att-central-002-4",
      practiceId: "central",
      patientId: "pac-central-002",
      createdAt: "2026-12-01T10:00:00.000Z",
      createdBy: "u-pro",
      createdByName: "Tomás Pérez",
      current: snapshot({
        date: "2026-12-01",
        time: "09:30",
        professionalId: "pro-tomas",
        professionalName: "Tomás Pérez",
        location: "clinic",
        treatmentDescription: "Sesión deportiva 1",
        internalNotes: "Inicio de trabajo de fuerza.",
        patientVisibleNotes: "Realizó ejercicios de fuerza sin molestias.",
        instructions: "Evitar cargas altas por 48 horas.",
        items: [item("item-004-1", "tr-deportiva", "Kinesiología deportiva", 35000, 35000)],
      }),
    }),
    attendance({
      id: "att-central-002-5",
      practiceId: "central",
      patientId: "pac-central-002",
      createdAt: "2026-12-05T10:00:00.000Z",
      createdBy: "u-pro",
      createdByName: "Tomás Pérez",
      current: snapshot({
        date: "2026-12-05",
        time: "09:30",
        professionalId: "pro-tomas",
        professionalName: "Tomás Pérez",
        location: "clinic",
        treatmentDescription: "Sesión respiratoria 1",
        internalNotes: "Revisión de capacidad respiratoria basal.",
        patientVisibleNotes: "Ejercicios de respiración completados.",
        instructions: "Practicar respiración diafragmática.",
        items: [item("item-005-1", "tr-respiratoria", "Rehabilitación respiratoria", 28000, 28000)],
      }),
    }),
    attendance({
      id: "att-central-002-6",
      practiceId: "central",
      patientId: "pac-central-002",
      createdAt: "2026-12-10T10:00:00.000Z",
      createdBy: "u-pro",
      createdByName: "Tomás Pérez",
      current: snapshot({
        date: "2026-12-10",
        time: "09:30",
        professionalId: "pro-tomas",
        professionalName: "Tomás Pérez",
        location: "clinic",
        treatmentDescription: "Sesión lumbar 4",
        internalNotes: "Evolución estable; se entrega material de apoyo.",
        patientVisibleNotes: "Sin dolor al finalizar la sesión.",
        instructions: "Continuar pauta y control en una semana.",
        programReference: "Programa Rehabilitación lumbar",
        items: [item("item-006-1", "tr-lumbar", "Rehabilitación lumbar", 30000, 30000)],
        media: [
          { ...SYNTHETIC_PNG_MEDIA, id: "media-central-002-6-private" },
          { ...SYNTHETIC_DOCUMENT_MEDIA, id: "media-central-002-6-shared" },
        ],
      }),
    }),
    attendance({
      id: "att-central-006-1",
      practiceId: "central",
      patientId: "pac-central-006",
      appointmentId: "cita-central-006-1",
      createdAt: "2026-12-01T18:00:00.000Z",
      createdBy: "u-dual",
      createdByName: "Valentina Soto",
      current: snapshot({
        date: "2026-12-01",
        time: "17:30",
        professionalId: "pro-valentina",
        professionalName: "Valentina Soto",
        location: "home",
        treatmentDescription: "Atención domiciliaria cervical 1",
        internalNotes: "Evaluación ergonómica en domicilio.",
        patientVisibleNotes: "Se revisó postura frente a escritorio.",
        instructions: "Ajustar altura de pantalla y pausas activas.",
        items: [
          item("item-101-1", "tr-lumbar", "Rehabilitación lumbar", 41000, 42000),
          item("item-101-2", "tr-masoterapia", "Masoterapia", 40000, 40000),
          item("item-101-3", "tr-evaluacion", "Evaluación inicial", 18000, 18000),
        ],
        media: [{ ...SYNTHETIC_PNG_MEDIA, id: "media-central-006-1-private" }],
      }),
    }),
    attendance({
      id: "att-central-006-2",
      practiceId: "central",
      patientId: "pac-central-006",
      createdAt: "2026-12-08T18:00:00.000Z",
      createdBy: "u-dual",
      createdByName: "Valentina Soto",
      current: snapshot({
        date: "2026-12-08",
        time: "17:30",
        professionalId: "pro-valentina",
        professionalName: "Valentina Soto",
        location: "home",
        treatmentDescription: "Atención domiciliaria cervical 2",
        internalNotes: "Menor tensión de trapecio derecho.",
        patientVisibleNotes: "Refiere menos dolor al trabajar.",
        instructions: "Mantener pausas activas cada hora.",
        items: [item("item-102-1", "tr-masoterapia", "Masoterapia", 40000, 40000)],
        media: [
          { ...SYNTHETIC_DOCUMENT_MEDIA, id: "media-central-006-2-shared" },
        ],
      }),
    }),
  ];
}

function centralCareEvents(): CareParticipationEvent[] {
  return [
    {
      id: "care-central-002-pro",
      practiceId: "central",
      patientId: "pac-central-002",
      professionalId: "pro-tomas",
      professionalName: "Tomás Pérez",
      status: "active",
      assignedAt: "2026-11-01T09:00:00.000Z",
      assignedByName: "Camila Rojas",
      revokedAt: null,
      revokedByName: null,
      reason: "Participación vigente en la atención.",
    },
    {
      id: "care-central-002-dual",
      practiceId: "central",
      patientId: "pac-central-002",
      professionalId: "pro-valentina",
      professionalName: "Valentina Soto",
      status: "revoked",
      assignedAt: "2026-10-15T09:00:00.000Z",
      assignedByName: "Camila Rojas",
      revokedAt: "2026-11-28T15:00:00.000Z",
      revokedByName: "Camila Rojas",
      reason: "Fin de participación en la atención (revocación sintética).",
    },
    {
      id: "care-central-003-dual",
      practiceId: "central",
      patientId: "pac-central-003",
      professionalId: "pro-valentina",
      professionalName: "Valentina Soto",
      status: "active",
      assignedAt: "2026-12-03T14:30:00.000Z",
      assignedByName: "Camila Rojas",
      revokedAt: null,
      revokedByName: null,
      reason: "Participación vigente en la atención.",
    },
    {
      id: "care-central-003-pro",
      practiceId: "central",
      patientId: "pac-central-003",
      professionalId: "pro-tomas",
      professionalName: "Tomás Pérez",
      status: "revoked",
      assignedAt: "2026-11-20T10:00:00.000Z",
      assignedByName: "Camila Rojas",
      revokedAt: "2026-12-02T12:00:00.000Z",
      revokedByName: "Camila Rojas",
      reason: "Atención reasignada a la profesional tratante.",
    },
    {
      id: "care-central-005-pro",
      practiceId: "central",
      patientId: "pac-central-005",
      professionalId: "pro-tomas",
      professionalName: "Tomás Pérez",
      status: "active",
      assignedAt: "2026-12-03T09:00:00.000Z",
      assignedByName: "Camila Rojas",
      revokedAt: null,
      revokedByName: null,
      reason: "Participación vigente en la atención.",
    },
    {
      id: "care-central-006-pro",
      practiceId: "central",
      patientId: "pac-central-006",
      professionalId: "pro-tomas",
      professionalName: "Tomás Pérez",
      status: "active",
      assignedAt: "2026-11-30T09:00:00.000Z",
      assignedByName: "Camila Rojas",
      revokedAt: null,
      revokedByName: null,
      reason: "Participación vigente en la atención.",
    },
    {
      id: "care-central-006-dual",
      practiceId: "central",
      patientId: "pac-central-006",
      professionalId: "pro-valentina",
      professionalName: "Valentina Soto",
      status: "active",
      assignedAt: "2026-12-01T09:00:00.000Z",
      assignedByName: "Camila Rojas",
      revokedAt: null,
      revokedByName: null,
      reason: "Participación vigente en la atención.",
    },
    {
      id: "care-central-003-camila",
      practiceId: "central",
      patientId: "pac-central-003",
      professionalId: "pro-camila",
      professionalName: "Camila Rojas",
      status: "active",
      assignedAt: "2026-12-03T14:35:00.000Z",
      assignedByName: "Camila Rojas",
      revokedAt: null,
      revokedByName: null,
      reason: "Atención colaborativa vigente.",
    },
    {
      id: "care-central-006-camila",
      practiceId: "central",
      patientId: "pac-central-006",
      professionalId: "pro-camila",
      professionalName: "Camila Rojas",
      status: "active",
      assignedAt: "2026-12-01T09:05:00.000Z",
      assignedByName: "Camila Rojas",
      revokedAt: null,
      revokedByName: null,
      reason: "Atención colaborativa vigente.",
    },
  ];
}

function norteRecords(): ClinicalRecord[] {
  return [
    {
      id: "HC-NORTE-0001",
      practiceId: "norte",
      patientId: "pac-norte-001",
      createdAt: "2026-12-04T13:10:00.000Z",
      createdBy: "u-norte",
      createdByName: "Ignacio Fuentes",
      updatedAt: "2026-12-04T13:10:00.000Z",
      updatedBy: "u-norte",
      updatedByName: "Ignacio Fuentes",
      identitySnapshot: {
        fullName: "Fernanda Lagos",
        rut: "6666666-2",
        email: "fernanda.lagos@demo.test",
        phone: "+56 9 2222 0001",
      },
      intake: intake({
        documentNumber: "6666666-2",
        address: "Av. Norte 890, Antofagasta",
        admissionDate: "2026-12-04",
        birthDate: "1988-03-09",
        sex: "Femenino",
        occupation: "Técnica en enfermería",
        healthSystem: "FONASA",
        diagnosis: "Seguimiento respiratorio",
        evaluation: "Tolerancia al esfuerzo moderada.",
        therapyObjective: "Mejorar capacidad respiratoria funcional.",
      }),
    },
  ];
}

function norteAttendances(): Attendance[] {
  return [
    attendance({
      id: "att-norte-001-1",
      practiceId: "norte",
      patientId: "pac-norte-001",
      createdAt: "2026-12-04T14:00:00.000Z",
      createdBy: "u-norte",
      createdByName: "Ignacio Fuentes",
      current: snapshot({
        date: "2026-12-04",
        time: "13:30",
        professionalId: "pro-ignacio",
        professionalName: "Ignacio Fuentes",
        location: "clinic",
        treatmentDescription: "Sesión respiratoria inicial",
        internalNotes: "Buena adherencia a ejercicios.",
        patientVisibleNotes: "Realizó ejercicios respiratorios guiados.",
        instructions: "Practicar respiración diafragmática en casa.",
        items: [
          item("item-201-1", "tr-deportiva", "Kinesiología deportiva", 35000, 35000),
        ],
      }),
    }),
  ];
}

function norteCareEvents(): CareParticipationEvent[] {
  return [
    {
      id: "care-norte-001-pro",
      practiceId: "norte",
      patientId: "pac-norte-001",
      professionalId: "pro-ignacio",
      professionalName: "Ignacio Fuentes",
      status: "active",
      assignedAt: "2026-12-03T12:30:00.000Z",
      assignedByName: "Camila Rojas",
      revokedAt: null,
      revokedByName: null,
      reason: "Participación vigente en la atención.",
    },
  ];
}

export function defaultClinicalState(practiceId: string): ClinicalState {
  if (practiceId === "norte") {
    return {
      version: 1,
      practiceId,
      records: norteRecords(),
      attendances: norteAttendances(),
      careEvents: norteCareEvents(),
    };
  }
  if (practiceId === "central") {
    return {
      version: 1,
      practiceId,
      records: centralRecords(),
      attendances: centralAttendances(),
      careEvents: centralCareEvents(),
    };
  }
  return {
    version: 1,
    practiceId,
    records: [],
    attendances: [],
    careEvents: [],
  };
}
