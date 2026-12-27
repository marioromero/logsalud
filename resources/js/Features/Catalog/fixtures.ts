import type { CatalogState } from "../Shared/catalog";

/**
 * Deterministic catalog fixtures. Demo-only professionals and treatments;
 * no real accounts, invitations or clinical data.
 */

function central(): CatalogState {
  return {
    version: 1,
    practiceId: "central",
    specialties: [
      { id: "esp-kinesiologia", name: "Kinesiología", active: true },
      { id: "esp-terapia-manual", name: "Terapia manual", active: true },
      { id: "esp-rehabilitacion-deportiva", name: "Rehabilitación deportiva", active: true },
      { id: "esp-rehabilitacion-respiratoria", name: "Rehabilitación respiratoria", active: false },
    ],
    professionals: [
      {
        id: "pro-camila",
        name: "Camila Rojas",
        email: "camila.rojas@centro-central.test",
        active: true,
        deleted: false,
        specialtyIds: ["esp-kinesiologia", "esp-terapia-manual"],
      },
      {
        id: "pro-tomas",
        name: "Tomás Pérez",
        email: "tomas.perez@centro-central.test",
        active: true,
        deleted: false,
        specialtyIds: [
          "esp-kinesiologia",
          "esp-rehabilitacion-deportiva",
          "esp-rehabilitacion-respiratoria",
        ],
      },
      {
        id: "pro-valentina",
        name: "Valentina Soto",
        email: "valentina.soto@centro-central.test",
        active: true,
        deleted: false,
        specialtyIds: [],
      },
      {
        id: "pro-paula",
        name: "Paula Fuentes",
        email: "paula.fuentes@centro-central.test",
        active: false,
        deleted: false,
        specialtyIds: ["esp-kinesiologia"],
      },
    ],
    treatments: [
      {
        id: "tr-lumbar",
        name: "Rehabilitación lumbar",
        description: "Tratamiento kinésico para dolor lumbar.",
        active: true,
        clinic: { enabled: true, durationMinutes: 45, priceClp: 30000 },
        home: { enabled: true, durationMinutes: 60, priceClp: 45000 },
      },
      {
        id: "tr-masoterapia",
        name: "Masoterapia",
        description: "Terapia manual de relajación.",
        active: true,
        clinic: { enabled: true, durationMinutes: 30, priceClp: 25000 },
        home: { enabled: false, durationMinutes: 60, priceClp: 40000 },
      },
      {
        id: "tr-evaluacion",
        name: "Evaluación inicial",
        description: "Evaluación funcional de ingreso.",
        active: true,
        clinic: { enabled: true, durationMinutes: 30, priceClp: 20000 },
        home: { enabled: false, durationMinutes: 0, priceClp: 0 },
      },
      {
        id: "tr-postural",
        name: "Rehabilitación postural",
        description: "Trabajo postural y control motor.",
        active: true,
        clinic: { enabled: true, durationMinutes: 45, priceClp: 32000 },
        home: { enabled: false, durationMinutes: 0, priceClp: 0 },
      },
      {
        id: "tr-deportiva",
        name: "Kinesiología deportiva",
        description: "Rehabilitación y prevención deportiva.",
        active: true,
        clinic: { enabled: true, durationMinutes: 40, priceClp: 35000 },
        home: { enabled: true, durationMinutes: 60, priceClp: 50000 },
      },
      {
        id: "tr-respiratoria",
        name: "Rehabilitación respiratoria",
        description: "Terapia respiratoria ambulatoria.",
        active: true,
        clinic: { enabled: true, durationMinutes: 30, priceClp: 28000 },
        home: { enabled: false, durationMinutes: 0, priceClp: 0 },
      },
    ],
    assignments: [
      { treatmentId: "tr-lumbar", professionalId: "pro-camila", variant: "clinic" },
      { treatmentId: "tr-lumbar", professionalId: "pro-tomas", variant: "clinic" },
      { treatmentId: "tr-lumbar", professionalId: "pro-valentina", variant: "home" },
      { treatmentId: "tr-masoterapia", professionalId: "pro-camila", variant: "clinic" },
      { treatmentId: "tr-masoterapia", professionalId: "pro-valentina", variant: "home" },
      { treatmentId: "tr-evaluacion", professionalId: "pro-tomas", variant: "clinic" },
      { treatmentId: "tr-postural", professionalId: "pro-camila", variant: "clinic" },
      { treatmentId: "tr-deportiva", professionalId: "pro-tomas", variant: "clinic" },
      { treatmentId: "tr-deportiva", professionalId: "pro-valentina", variant: "home" },
      { treatmentId: "tr-respiratoria", professionalId: "pro-tomas", variant: "clinic" },
    ],
    homeCoverage: {
      text: "Cobertura en sectores urbanos cercanos a la consulta.",
      sectors: [
        { id: "sec-centro", description: "Sector Centro", surchargeClp: 0 },
        { id: "sec-norte", description: "Sector Norte", surchargeClp: 5000 },
      ],
    },
  };
}

function norte(): CatalogState {
  return {
    version: 1,
    practiceId: "norte",
    specialties: [
      { id: "esp-norte-deportiva", name: "Kinesiología deportiva", active: true },
      { id: "esp-norte-respiratoria", name: "Kinesiología respiratoria", active: true },
    ],
    professionals: [
      {
        id: "pro-ignacio",
        name: "Ignacio Fuentes",
        email: "ignacio.fuentes@clinica-norte.test",
        active: true,
        deleted: false,
        specialtyIds: ["esp-norte-deportiva"],
      },
      {
        id: "pro-ana",
        name: "Ana Morales",
        email: "ana.morales@clinica-norte.test",
        active: true,
        deleted: false,
        specialtyIds: ["esp-norte-deportiva", "esp-norte-respiratoria"],
      },
    ],
    treatments: [
      {
        id: "tr-deportiva",
        name: "Kinesiología deportiva",
        description: "Rehabilitación deportiva.",
        active: true,
        clinic: { enabled: true, durationMinutes: 40, priceClp: 35000 },
        home: { enabled: true, durationMinutes: 60, priceClp: 50000 },
      },
      {
        id: "tr-respiratoria",
        name: "Rehabilitación respiratoria",
        description: "Terapia respiratoria ambulatoria.",
        active: true,
        clinic: { enabled: true, durationMinutes: 30, priceClp: 28000 },
        home: { enabled: false, durationMinutes: 0, priceClp: 0 },
      },
    ],
    assignments: [
      { treatmentId: "tr-deportiva", professionalId: "pro-ignacio", variant: "clinic" },
      { treatmentId: "tr-deportiva", professionalId: "pro-ana", variant: "home" },
      { treatmentId: "tr-respiratoria", professionalId: "pro-ignacio", variant: "clinic" },
    ],
    homeCoverage: {
      text: "Cobertura en el sector norte de la consulta.",
      sectors: [
        { id: "sec-norte", description: "Sector Norte", surchargeClp: 0 },
        { id: "sec-periferia", description: "Periferia", surchargeClp: 4000 },
      ],
    },
  };
}

export function defaultCatalogState(practiceId: string): CatalogState {
  if (practiceId === "norte") {
    return norte();
  }
  if (practiceId === "central") {
    return central();
  }
  return {
    version: 1,
    practiceId,
    specialties: [],
    professionals: [],
    treatments: [],
    assignments: [],
    homeCoverage: { text: "", sectors: [] },
  };
}
