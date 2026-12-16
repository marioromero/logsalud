import type { AdapterResult, MockSession } from "../Shared/identity";
import { isValidDateKey, isValidTime } from "../Shared/agenda";
import { isEligible, type CatalogState, type Treatment } from "../Shared/catalog";
import {
  CLINICAL_LOCATIONS,
  CLINICAL_MEDIA_VISIBILITIES,
  clinicalMediaKind,
  type AgreedAmountResult,
  type Attendance,
  type AttendanceInput,
  type AttendanceMedia,
  type AttendanceSnapshot,
  type AttendanceTreatmentItem,
  type ClinicalAdapter,
  type ClinicalIntakeInput,
  type ClinicalMediaInput,
  type ClinicalMediaPreview,
  type ClinicalPatientRecord,
  type ClinicalRecord,
  type ClinicalLocation,
  type ClinicalMediaVisibility,
} from "../Shared/clinical";
import type { Patient } from "../Shared/patients";
import { resolveAccess } from "../Identity/adapters";
import { createMockPatientsAdapter } from "../Patients/adapters";
import { readCatalogState } from "../Catalog/storage";
import { ownProfile } from "../Agenda/blocks";
import { formatClp } from "../../Composables/formatClp";
import { FILE_ALLOWED_MIMES, FILE_MAX_BYTES } from "../../Components/FileField.vue";
import { readClinicalState, writeClinicalState } from "./storage";

/**
 * Single synthetic clinical adapter. Authorization reuses the shared
 * capability resolver and the scoped patient adapter; clinical data and
 * media stay in memory only. Authoritative rules belong to B-005/I-005.
 */

const patients = createMockPatientsAdapter();
let sequence = 0;

function nextId(prefix: string): string {
  sequence += 1;
  return `${prefix}-${sequence}`;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function invalid<T = never>(message: string, field?: string): AdapterResult<T> {
  return field
    ? ({ status: "invalid", message, field } as AdapterResult<T>)
    : ({ status: "invalid", message } as AdapterResult<T>);
}

function forbidden<T = never>(message: string): AdapterResult<T> {
  return { status: "forbidden", message } as AdapterResult<T>;
}

function authorizeClinical(session: MockSession, practiceId: string) {
  return resolveAccess(session, "clinical", practiceId);
}

function authorizePatient(
  session: MockSession,
  practiceId: string,
  patientId: string,
): { patient: Patient } | { error: AdapterResult<never> } {
  const access = authorizeClinical(session, practiceId);
  if (!access.allowed) {
    return { error: forbidden(access.message) };
  }
  const loaded = patients.loadPatient(session, practiceId, patientId);
  if (loaded.status !== "valid") {
    return { error: loaded as AdapterResult<never> };
  }
  if (loaded.data.status !== "verified") {
    return {
      error: forbidden(
        "El historial clínico permanece bloqueado hasta verificar la identidad y el contacto del paciente.",
      ),
    };
  }
  return { patient: loaded.data };
}

function authorizeProfessional(
  session: MockSession,
  practiceId: string,
  patientId: string,
):
  | { patient: Patient; catalog: CatalogState; professionalId: string; professionalName: string }
  | { error: AdapterResult<never> } {
  const scoped = authorizePatient(session, practiceId, patientId);
  if ("error" in scoped) {
    return scoped;
  }
  const professionalId = ownProfile(session);
  const catalog = readCatalogState(practiceId);
  const professional = catalog.professionals.find(
    (item) => item.id === professionalId && item.active && !item.deleted,
  );
  if (!professional) {
    return {
      error: forbidden(
        "El perfil profesional no está vinculado a un profesional activo de la consulta.",
      ),
    };
  }
  return {
    patient: scoped.patient,
    catalog,
    professionalId: professional.id,
    professionalName: professional.name,
  };
}

function validateAgreedAmount(value: number): string | null {
  if (!Number.isSafeInteger(value) || value < 0) {
    return "Ingrese un monto acordado entero en CLP mayor o igual a 0.";
  }
  return null;
}

function treatmentFor(
  catalog: CatalogState,
  treatmentId: string,
  professionalId: string,
  location: ClinicalLocation,
): { treatment: Treatment; catalogPriceClp: number } | { error: string } {
  const treatment = catalog.treatments.find((item) => item.id === treatmentId);
  if (!treatment) {
    return { error: "El Tratamiento seleccionado ya no está disponible en el catálogo." };
  }
  if (!isEligible(catalog, treatmentId, professionalId, location)) {
    return {
      error:
        "El Tratamiento no está habilitado para este profesional en la modalidad seleccionada.",
    };
  }
  return { treatment, catalogPriceClp: treatment[location].priceClp };
}

function buildSnapshot(
  input: AttendanceInput,
  professionalId: string,
  professionalName: string,
  catalog: CatalogState,
  options: { existing?: AttendanceSnapshot; requireItems?: boolean } = {},
): { snapshot: AttendanceSnapshot } | { error: AdapterResult<never> } {
  if (!isValidDateKey(input.date)) {
    return { error: invalid("Ingrese una fecha de atención válida.", "date") };
  }
  if (!isValidTime(input.time)) {
    return { error: invalid("Ingrese una hora de atención válida (HH:MM).", "time") };
  }
  if (!CLINICAL_LOCATIONS.includes(input.location)) {
    return {
      error: invalid("Seleccione la ubicación real de la atención: Consulta o Domicilio.", "location"),
    };
  }
  const treatmentDescription = input.treatmentDescription.trim();
  if (treatmentDescription.length < 2) {
    return {
      error: invalid("Ingrese la descripción del Tratamiento o atención realizada.", "treatmentDescription"),
    };
  }
  const recordedItems = new Map(
    (options.existing?.items ?? []).map((item) => [item.id, item]),
  );
  const items: AttendanceTreatmentItem[] = [];
  for (const candidate of input.items ?? []) {
    const amountError = validateAgreedAmount(candidate.agreedAmountClp);
    if (amountError) {
      return { error: invalid(amountError, "items") };
    }
    const recorded = candidate.id ? recordedItems.get(candidate.id) : undefined;
    if (recorded) {
      // Historical identity/name/default stay from the recorded snapshot; only
      // the explicitly submitted agreed amount can change in this correction.
      items.push({ ...recorded, agreedAmountClp: candidate.agreedAmountClp });
      continue;
    }
    const resolved = treatmentFor(
      catalog,
      candidate.treatmentId,
      professionalId,
      input.location,
    );
    if ("error" in resolved) {
      return { error: invalid(resolved.error, "items") };
    }
    items.push({
      id: nextId("item"),
      treatmentId: resolved.treatment.id,
      treatmentName: resolved.treatment.name,
      catalogPriceClp: resolved.catalogPriceClp,
      agreedAmountClp: candidate.agreedAmountClp,
    });
  }
  if (options.requireItems && items.length === 0) {
    return {
      error: invalid(
        "Seleccione al menos un Tratamiento individual para registrar la atención completada.",
        "items",
      ),
    };
  }
  const media = (input.media ?? []).map((mediaItem) => ({
    ...mediaItem,
    id: mediaItem.id || nextId("media"),
  }));
  return {
    snapshot: {
      date: input.date,
      time: input.time,
      professionalId,
      professionalName,
      location: input.location,
      treatmentDescription,
      internalNotes: input.internalNotes.trim(),
      patientVisibleNotes: input.patientVisibleNotes.trim(),
      instructions: input.instructions.trim(),
      programReference: input.programReference.trim(),
      items,
      media,
    },
  };
}

function nextRecordId(practiceId: string, existing: ClinicalRecord[]): string {
  const prefix = `HC-${practiceId.toUpperCase()}-`;
  let highest = 0;
  for (const record of existing) {
    if (!record.id.startsWith(prefix)) {
      continue;
    }
    const parsed = Number.parseInt(record.id.slice(prefix.length), 10);
    if (Number.isFinite(parsed) && parsed > highest) {
      highest = parsed;
    }
  }
  return `${prefix}${String(highest + 1).padStart(4, "0")}`;
}

function normalizeIntake(input: ClinicalIntakeInput): ClinicalIntakeInput {
  return {
    documentType: input.documentType.trim(),
    documentNumber: input.documentNumber.trim(),
    address: input.address.trim(),
    admissionDate: input.admissionDate,
    birthDate: input.birthDate,
    sex: input.sex.trim(),
    occupation: input.occupation.trim(),
    healthSystem: input.healthSystem.trim(),
    representativeName: input.representativeName.trim(),
    representativeRelationship: input.representativeRelationship.trim(),
    diagnosis: input.diagnosis.trim(),
    evaluation: input.evaluation.trim(),
    anthropometry: input.anthropometry.trim(),
    physicalExamination: input.physicalExamination.trim(),
    specialTests: input.specialTests.trim(),
    examsImages: input.examsImages.trim(),
    symptoms: input.symptoms.trim(),
    therapyObjective: input.therapyObjective.trim(),
    observations: input.observations.trim(),
  };
}

function findAttendance(
  state: ReturnType<typeof readClinicalState>,
  practiceId: string,
  patientId: string,
  attendanceId: string,
): Attendance | undefined {
  return state.attendances.find(
    (item) =>
      item.id === attendanceId &&
      item.practiceId === practiceId &&
      item.patientId === patientId,
  );
}

export function createMockClinicalAdapter(): ClinicalAdapter {
  return {
    listPatients(session, practiceId) {
      const access = authorizeClinical(session, practiceId);
      if (!access.allowed) {
        return forbidden(access.message);
      }
      const loaded = patients.load(session, practiceId);
      if (loaded.status !== "valid") {
        return loaded as AdapterResult<Patient[]>;
      }
      const visible = loaded.data.patients.filter(
        (patient) => patient.status === "verified",
      );
      return { status: "valid", data: clone(visible) };
    },

    loadRecord(session, practiceId, patientId) {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const state = readClinicalState(practiceId);
      const record =
        state.records.find(
          (item) => item.practiceId === practiceId && item.patientId === patientId,
        ) ?? null;
      const attendances = state.attendances.filter(
        (item) => item.practiceId === practiceId && item.patientId === patientId,
      );
      const careEvents = state.careEvents.filter(
        (item) => item.practiceId === practiceId && item.patientId === patientId,
      );
      const data: ClinicalPatientRecord = {
        patient: clone(scoped.patient),
        record: clone(record),
        attendances: clone(attendances),
        careEvents: clone(careEvents),
      };
      return { status: "valid", data };
    },

    saveIntake(session, practiceId, patientId, input) {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      if (!isValidDateKey(input.admissionDate)) {
        return invalid("Ingrese una fecha de ingreso válida.", "admissionDate");
      }
      if (input.birthDate && !isValidDateKey(input.birthDate)) {
        return invalid("Ingrese una fecha de nacimiento válida o déjela vacía.", "birthDate");
      }
      const state = readClinicalState(practiceId);
      const at = new Date().toISOString();
      const patient = scoped.patient;
      const existing = state.records.find(
        (item) => item.practiceId === practiceId && item.patientId === patientId,
      );
      const intake = normalizeIntake(input);
      let record: ClinicalRecord;
      if (existing) {
        existing.intake = intake;
        existing.updatedAt = at;
        existing.updatedBy = session.userId;
        existing.updatedByName = session.displayName;
        existing.identitySnapshot = {
          fullName: patient.fullName,
          rut: patient.rut,
          email: patient.email,
          phone: patient.phone,
        };
        record = existing;
      } else {
        record = {
          id: nextRecordId(practiceId, state.records),
          practiceId,
          patientId,
          createdAt: at,
          createdBy: session.userId,
          createdByName: session.displayName,
          updatedAt: at,
          updatedBy: session.userId,
          updatedByName: session.displayName,
          identitySnapshot: {
            fullName: patient.fullName,
            rut: patient.rut,
            email: patient.email,
            phone: patient.phone,
          },
          intake,
        };
        state.records.push(record);
      }
      writeClinicalState(state);
      return { status: "valid", data: clone(record) };
    },

    checkAgreedAmount(session, practiceId, patientId, input) {
      const scoped = authorizeProfessional(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      if (!CLINICAL_LOCATIONS.includes(input.location)) {
        return invalid("Seleccione una ubicación real válida antes de fijar el monto.");
      }
      const amountError = validateAgreedAmount(input.agreedAmountClp);
      if (amountError) {
        return invalid(amountError, "agreedAmountClp");
      }
      let treatmentId = input.treatmentId;
      let treatmentName = "";
      let catalogPriceClp = 0;
      let resolvedRecorded = false;
      if (input.attendanceId && input.itemId) {
        const state = readClinicalState(practiceId);
        const attendance = findAttendance(state, practiceId, patientId, input.attendanceId);
        const recorded = attendance?.current.items.find((item) => item.id === input.itemId);
        if (recorded) {
          treatmentId = recorded.treatmentId;
          treatmentName = recorded.treatmentName;
          catalogPriceClp = recorded.catalogPriceClp;
          resolvedRecorded = true;
        }
      }
      if (!resolvedRecorded) {
        const resolved = treatmentFor(
          scoped.catalog,
          input.treatmentId,
          scoped.professionalId,
          input.location,
        );
        if ("error" in resolved) {
          return forbidden(resolved.error);
        }
        treatmentId = resolved.treatment.id;
        treatmentName = resolved.treatment.name;
        catalogPriceClp = resolved.catalogPriceClp;
      }
      if (input.simulateDenied) {
        return forbidden(
          "Cambio de monto denegado por el servidor simulado; se conserva el monto acordado anterior.",
        );
      }
      const data: AgreedAmountResult = {
        treatmentId,
        treatmentName,
        catalogPriceClp,
        agreedAmountClp: input.agreedAmountClp,
        changedFromCatalog: input.agreedAmountClp !== catalogPriceClp,
        message: `Monto acordado permitido: ${formatClp(input.agreedAmountClp)} (catálogo ${formatClp(catalogPriceClp)}).`,
      };
      return { status: "valid", data };
    },

    saveAttendance(session, practiceId, patientId, input) {
      const scoped = authorizeProfessional(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const built = buildSnapshot(
        input,
        scoped.professionalId,
        scoped.professionalName,
        scoped.catalog,
        { requireItems: true },
      );
      if ("error" in built) {
        return built.error;
      }
      if (input.simulateFailure) {
        return {
          status: "error",
          message:
            "No se pudo guardar la atención (fallo simulado). El borrador y el historial se conservan.",
        };
      }
      const state = readClinicalState(practiceId);
      const at = new Date().toISOString();
      const record: Attendance = {
        id: nextId("att"),
        practiceId,
        patientId,
        appointmentId: input.appointmentId?.trim() || null,
        createdAt: at,
        createdBy: session.userId,
        createdByName: session.displayName,
        current: built.snapshot,
        corrections: [],
      };
      state.attendances.push(record);
      writeClinicalState(state);
      return { status: "valid", data: clone(record) };
    },

    correctAttendance(session, practiceId, patientId, attendanceId, input) {
      const scoped = authorizeProfessional(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const state = readClinicalState(practiceId);
      const existing = findAttendance(state, practiceId, patientId, attendanceId);
      if (!existing) {
        return { status: "error", message: "La atención ya no está disponible." };
      }
      const reason = input.reason.trim();
      if (reason.length < 3) {
        return invalid("Indique el motivo de la corrección (mínimo 3 caracteres).", "reason");
      }
      const built = buildSnapshot(
        input,
        existing.current.professionalId,
        existing.current.professionalName,
        scoped.catalog,
        { existing: existing.current },
      );
      if ("error" in built) {
        return built.error;
      }
      if (input.simulateFailure) {
        return {
          status: "error",
          message:
            "No se pudo guardar la corrección (fallo simulado). El borrador y el historial se conservan.",
        };
      }
      const at = new Date().toISOString();
      existing.corrections.push({
        id: nextId("corr"),
        reason,
        correctedAt: at,
        correctedBy: session.userId,
        correctedByName: session.displayName,
        previous: clone(existing.current),
      });
      existing.current = built.snapshot;
      writeClinicalState(state);
      return { status: "valid", data: clone(existing) };
    },

    addMedia(session, practiceId, patientId, input) {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return scoped.error;
      }
      const name = input.name.trim();
      if (!name) {
        return invalid("El adjunto necesita un nombre de archivo.");
      }
      if (!CLINICAL_MEDIA_VISIBILITIES.includes(input.visibility)) {
        return invalid("Seleccione si el adjunto es privado o compartido.");
      }
      if (input.kind === "image") {
        if (
          !FILE_ALLOWED_MIMES.includes(input.mime as (typeof FILE_ALLOWED_MIMES)[number]) ||
          input.sizeBytes > FILE_MAX_BYTES
        ) {
          return invalid(
            "Adjunto rechazado: use PNG, JPEG o WebP de hasta 2 MB en el entorno sintético.",
          );
        }
        if (!input.dataUrl || !input.dataUrl.startsWith("data:image/")) {
          return invalid("No fue posible preparar la vista previa local del adjunto.");
        }
      } else if (input.kind === "document") {
        if (input.mime !== "application/pdf" || input.sizeBytes > FILE_MAX_BYTES) {
          return invalid(
            "Documento rechazado: use el documento PDF sintético de hasta 2 MB.",
          );
        }
      } else {
        return invalid("Tipo de adjunto no permitido.");
      }
      const media: AttendanceMedia = {
        id: nextId("media"),
        name,
        kind: clinicalMediaKind(input.mime),
        mime: input.mime,
        sizeBytes: input.sizeBytes,
        visibility: input.visibility,
        dataUrl: input.dataUrl,
        synthetic: Boolean(input.synthetic),
      };
      return { status: "valid", data: clone(media) };
    },

    previewMedia(session, practiceId, patientId, media) {
      const scoped = authorizePatient(session, practiceId, patientId);
      if ("error" in scoped) {
        return { status: "forbidden", message: "No tiene acceso al adjunto clínico solicitado." };
      }
      const preview: ClinicalMediaPreview = {
        id: media.id,
        name: media.name,
        kind: media.kind,
        visibility: media.visibility,
        url: media.kind === "image" ? media.dataUrl : null,
        message:
          media.kind === "image"
            ? "Vista previa autorizada (sintética)."
            : "Metadatos del documento autorizado (sin archivo real).",
      };
      return { status: "valid", data: preview };
    },
  };
}
