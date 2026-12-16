import type {
  PlannedSession,
  Program,
  ProgramHistoryEvent,
  ProgramPlanItem,
  ProgramState,
} from "../Shared/programs";

/**
 * Deterministic synthetic program fixtures. Demo-only plans tied to the
 * existing synthetic F-005 attendances; no real patients or clinical data.
 */

function item(
  id: string,
  treatmentId: string,
  treatmentName: string,
  catalogPriceClp: number,
  agreedAmountClp: number,
): ProgramPlanItem {
  return {
    id,
    treatmentId,
    treatmentName,
    catalogPriceClp,
    agreedAmountClp,
  };
}

function session(
  id: string,
  sessionNumber: number,
  items: ProgramPlanItem[],
): PlannedSession {
  return { id, sessionNumber, items };
}

function historyEvent(
  id: string,
  at: string,
  actorId: string,
  actorName: string,
  action: string,
  detail: string,
): ProgramHistoryEvent {
  return { id, at, actorId, actorName, action, detail };
}

function program(seed: Program): Program {
  return { ...seed };
}

function centralPrograms(): Program[] {
  const lumbarSessions: PlannedSession[] = [
    session("plan-lumbar-s1", 1, [
      item("plan-lumbar-i1", "tr-lumbar", "Rehabilitación lumbar", 30000, 28000),
      item("plan-lumbar-i2", "tr-evaluacion", "Evaluación inicial", 20000, 20000),
    ]),
    session("plan-lumbar-s2", 2, [
      item("plan-lumbar-i3", "tr-lumbar", "Rehabilitación lumbar", 30000, 30000),
    ]),
    session("plan-lumbar-s3", 3, [
      item("plan-lumbar-i4", "tr-lumbar", "Rehabilitación lumbar", 30000, 30000),
    ]),
    session("plan-lumbar-s4", 4, [
      item("plan-lumbar-i5", "tr-lumbar", "Rehabilitación lumbar", 30000, 30000),
    ]),
    session("plan-lumbar-s5", 5, [
      item("plan-lumbar-i6", "tr-lumbar", "Rehabilitación lumbar", 30000, 30000),
    ]),
    session("plan-lumbar-s6", 6, [
      item("plan-lumbar-i7", "tr-lumbar", "Rehabilitación lumbar", 30000, 30000),
    ]),
  ];

  const respiratorySessions: PlannedSession[] = [
    session("plan-resp-s1", 1, [
      item("plan-resp-i1", "tr-respiratoria", "Rehabilitación respiratoria", 28000, 28000),
    ]),
    session("plan-resp-s2", 2, [
      item("plan-resp-i2", "tr-respiratoria", "Rehabilitación respiratoria", 28000, 28000),
    ]),
    session("plan-resp-s3", 3, [
      item("plan-resp-i3", "tr-respiratoria", "Rehabilitación respiratoria", 28000, 28000),
    ]),
  ];

  const cervicalSessions: PlannedSession[] = [
    session("plan-cervical-s1", 1, [
      item("plan-cervical-i1", "tr-masoterapia", "Masoterapia", 40000, 40000),
    ]),
    session("plan-cervical-s2", 2, [
      item("plan-cervical-i2", "tr-masoterapia", "Masoterapia", 40000, 40000),
    ]),
    session("plan-cervical-s3", 3, [
      item("plan-cervical-i3", "tr-masoterapia", "Masoterapia", 40000, 40000),
    ]),
    session("plan-cervical-s4", 4, [
      item("plan-cervical-i4", "tr-masoterapia", "Masoterapia", 40000, 40000),
    ]),
  ];

  return [
    program({
      id: "prog-central-002-lumbar",
      practiceId: "central",
      patientId: "pac-central-002",
      name: "Programa Rehabilitación lumbar",
      objective: "Recuperar movilidad lumbar y tolerancia a la marcha.",
      plannedSessions: 6,
      status: "active",
      location: "clinic",
      professionalId: "pro-tomas",
      professionalName: "Tomás Pérez",
      createdAt: "2026-11-05T09:00:00.000Z",
      createdBy: "u-pro",
      createdByName: "Tomás Pérez",
      updatedAt: "2026-12-10T10:30:00.000Z",
      updatedBy: "u-pro",
      updatedByName: "Tomás Pérez",
      sessions: lumbarSessions,
      attendanceIds: [
        "att-central-002-1",
        "att-central-002-2",
        "att-central-002-3",
        "att-central-002-6",
      ],
      history: [
        historyEvent(
          "plan-hist-lumbar-6",
          "2026-12-10T10:30:00.000Z",
          "u-pro",
          "Tomás Pérez",
          "Atención agrupada",
          "10/12/2026 09:30 · Sesión lumbar 4 · Tomás Pérez",
        ),
        historyEvent(
          "plan-hist-lumbar-5",
          "2026-11-24T10:20:00.000Z",
          "u-pro",
          "Tomás Pérez",
          "Atención agrupada",
          "24/11/2026 09:30 · Sesión lumbar 3 · Tomás Pérez",
        ),
        historyEvent(
          "plan-hist-lumbar-4",
          "2026-11-17T10:15:00.000Z",
          "u-pro",
          "Tomás Pérez",
          "Atención agrupada",
          "17/11/2026 09:30 · Sesión lumbar 2 · Tomás Pérez",
        ),
        historyEvent(
          "plan-hist-lumbar-3",
          "2026-11-10T10:00:00.000Z",
          "u-pro",
          "Tomás Pérez",
          "Atención agrupada",
          "10/11/2026 09:00 · Sesión lumbar 1 (corregida) · Tomás Pérez",
        ),
        historyEvent(
          "plan-hist-lumbar-2",
          "2026-11-05T09:15:00.000Z",
          "u-pro",
          "Tomás Pérez",
          "Composición planificada actualizada",
          "Sesión planificada 1: 2 Tratamientos · Total $48.000.",
        ),
        historyEvent(
          "plan-hist-lumbar-1",
          "2026-11-05T09:00:00.000Z",
          "u-pro",
          "Tomás Pérez",
          "Programa creado",
          "Programa Rehabilitación lumbar · 6 sesiones planificadas · Consulta",
        ),
      ],
    }),
    program({
      id: "prog-central-002-resp",
      practiceId: "central",
      patientId: "pac-central-002",
      name: "Programa Rehabilitación respiratoria",
      objective: "Mejorar tolerancia respiratoria funcional.",
      plannedSessions: 3,
      status: "active",
      location: "clinic",
      professionalId: "pro-tomas",
      professionalName: "Tomás Pérez",
      createdAt: "2026-12-05T09:45:00.000Z",
      createdBy: "u-pro",
      createdByName: "Tomás Pérez",
      updatedAt: "2026-12-05T10:05:00.000Z",
      updatedBy: "u-pro",
      updatedByName: "Tomás Pérez",
      sessions: respiratorySessions,
      attendanceIds: ["att-central-002-5"],
      history: [
        historyEvent(
          "plan-hist-resp-3",
          "2026-12-05T10:05:00.000Z",
          "u-pro",
          "Tomás Pérez",
          "Atención agrupada",
          "05/12/2026 09:30 · Sesión respiratoria 1 · Tomás Pérez",
        ),
        historyEvent(
          "plan-hist-resp-2",
          "2026-12-05T09:50:00.000Z",
          "u-pro",
          "Tomás Pérez",
          "Composición repetida en sesiones planificadas",
          "Composición de la sesión 1 repetida en 3 sesiones planificadas.",
        ),
        historyEvent(
          "plan-hist-resp-1",
          "2026-12-05T09:45:00.000Z",
          "u-pro",
          "Tomás Pérez",
          "Programa creado",
          "Programa Rehabilitación respiratoria · 3 sesiones planificadas · Consulta",
        ),
      ],
    }),
    program({
      id: "prog-central-006-cervical",
      practiceId: "central",
      patientId: "pac-central-006",
      name: "Programa cervical domiciliario",
      objective: "Disminuir tensión cervical y mejorar ergonomía laboral.",
      plannedSessions: 4,
      status: "cancelled",
      location: "home",
      professionalId: "pro-valentina",
      professionalName: "Valentina Soto",
      createdAt: "2026-12-01T18:05:00.000Z",
      createdBy: "u-dual",
      createdByName: "Valentina Soto",
      updatedAt: "2026-12-09T12:00:00.000Z",
      updatedBy: "u-dual",
      updatedByName: "Valentina Soto",
      sessions: cervicalSessions,
      attendanceIds: ["att-central-006-2"],
      history: [
        historyEvent(
          "plan-hist-cervical-4",
          "2026-12-09T12:00:00.000Z",
          "u-dual",
          "Valentina Soto",
          "Programa cancelado",
          "El programa queda en el historial como Cancelado; no admite reapertura desde esta vista.",
        ),
        historyEvent(
          "plan-hist-cervical-3",
          "2026-12-08T18:15:00.000Z",
          "u-dual",
          "Valentina Soto",
          "Atención agrupada",
          "08/12/2026 17:30 · Atención domiciliaria cervical 2 · Valentina Soto",
        ),
        historyEvent(
          "plan-hist-cervical-2",
          "2026-12-01T18:15:00.000Z",
          "u-dual",
          "Valentina Soto",
          "Composición planificada actualizada",
          "Sesión planificada 1: 1 Tratamiento · Total $40.000.",
        ),
        historyEvent(
          "plan-hist-cervical-1",
          "2026-12-01T18:05:00.000Z",
          "u-dual",
          "Valentina Soto",
          "Programa creado",
          "Programa cervical domiciliario · 4 sesiones planificadas · Domicilio",
        ),
      ],
    }),
  ];
}

export function defaultProgramState(practiceId: string): ProgramState {
  if (practiceId === "central") {
    return {
      version: 1,
      practiceId,
      programs: centralPrograms(),
    };
  }
  return {
    version: 1,
    practiceId,
    programs: [],
  };
}
