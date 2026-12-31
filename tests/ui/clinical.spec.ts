import { expect, test, type Page } from "@playwright/test";
import type { MockSession } from "../../resources/js/Features/Shared/identity";

const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+X1vRAAAAAElFTkSuQmCC";

async function signIn(page: Page, scenario: string): Promise<void> {
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption(scenario);
  await expect(page.locator("#signin-username")).not.toHaveValue("");
  await page.getByTestId("signin-submit").click();
}

async function switchProfile(page: Page, profile: string): Promise<void> {
  await page.getByTestId("user-menu-trigger").click();
  await page.getByTestId("session-signout").click();
  await page.locator("#preview-scenario").selectOption(profile);
  await page.getByTestId("signin-submit").click();
}

async function acceptAck(page: Page, expected?: string): Promise<void> {
  const ack = page.getByTestId("operation-ack");
  await expect(ack).toBeVisible();
  if (expected) {
    const text = expected.replace(/[.!?]+$/u, "");
    const dialog = page.locator('[role="dialog"]').filter({ has: ack });
    if (await dialog.count()) {
      await expect(dialog.first()).toContainText(text);
    } else {
      await expect(ack).toContainText(text);
    }
  }
  await page.getByTestId("operation-ack-accept").click();
  await expect(ack).toHaveCount(0);
}

async function openPatients(page: Page): Promise<void> {
  await page.getByTestId("nav-patients").click();
  await expect(page.getByTestId("patients-panel")).toBeVisible();
  await expect(page.getByTestId("patients-content")).toBeVisible();
}

async function openPatientByName(page: Page, name: string): Promise<void> {
  await page.locator("#patients-search").fill(name);
  const row = page.getByTestId("patients-row").filter({ hasText: name });
  await expect(row).toHaveCount(1);
  await row.getByTestId("patients-open").click();
  await expect(page.getByTestId("patient-detail")).toBeVisible();
  await expect(page.getByTestId("patient-detail-name")).toHaveText(name);
}

async function openClinicalNav(page: Page): Promise<void> {
  await page.getByTestId("nav-clinical").click();
  await expect(page.getByTestId("clinical-panel")).toBeVisible();
  await expect(page.getByTestId("clinical-content")).toBeVisible();
}

async function openClinicalPatientFromList(page: Page, name: string): Promise<void> {
  await page.locator("#clinical-patient-search").fill(name);
  const row = page.getByTestId("clinical-patient-row").filter({ hasText: name });
  await expect(row).toHaveCount(1);
  await row.getByTestId("clinical-patient-open").click();
  await expect(page.getByTestId("patient-detail")).toBeVisible();
  await expect(page.getByTestId("patient-detail-name")).toHaveText(name);
  await expect(page.getByTestId("clinical-record")).toBeVisible();
}

test("authorized professional opens clinical record from scoped patient directory, completes intake and reviews bounded corrected history", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00"));
  await signIn(page, "professional");
  await openPatients(page);
  await openPatientByName(page, "Camila Muñoz");
  await page.getByRole("tab", { name: "Atenciones" }).click();
  await expect(page.getByTestId("patient-detail-name")).toHaveCount(1);
  await expect(page.getByTestId("patient-detail-name")).toHaveText("Camila Muñoz");
  await expect(page.getByTestId("clinical-record")).toBeVisible();
  await expect(page.getByTestId("clinical-record")).not.toContainText("Camila Muñoz");
  await expect(page.getByTestId("clinical-record-id")).toHaveText("HC-CENTRAL-0002");
  await expect(page.getByTestId("clinical-identity-email")).toHaveText("camila.munoz@demo.test");
  await expect(page.getByTestId("clinical-record-attribution")).toContainText("Tomás Pérez");

  // Representative care participation and revocation fixture outcomes.
  const care = page.getByTestId("clinical-care-panel");
  await expect(care).toContainText("Tomás Pérez");
  await expect(care).toContainText("Activa");
  await expect(care).toContainText("Valentina Soto");
  await expect(care).toContainText("Revocada");
  await page.getByTestId("clinical-care-detail-toggle").click();
  await expect(care).toContainText("revocación sintética");
  await expect(care).not.toContainText("Autoasignar");

  // Intake reuses verified patient identity and edit opens a dedicated bounded modal.
  await expect(page.getByTestId("clinical-intake-summary")).toBeVisible();
  await expect(page.getByTestId("clinical-intake-summary")).toContainText("Lumbalgia mecánica");
  await page.getByTestId("clinical-intake-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar ficha de ingreso" })).toBeVisible();
  await page.getByTestId("clinical-intake-edit-identification-toggle").click();
  await expect(page.locator("#clinical-document-type")).toHaveValue("RUT");
  await expect(page.locator("#clinical-document-number")).toHaveValue("13579246-2");
  await expect(page.locator("#clinical-admission-date")).toHaveValue("2026-12-02");
  await expect(page.locator("#clinical-diagnosis")).toHaveValue("Lumbalgia mecánica");
  await page.locator("#clinical-admission-date").fill("2026-12-03");
  await page.locator("#clinical-diagnosis").fill("Lumbalgia mecánica en seguimiento");
  await page.getByTestId("clinical-intake-save").click();
  await acceptAck(page, "Ficha de ingreso guardada");
  await expect(page.getByTestId("clinical-intake-summary")).toContainText(
    "Lumbalgia mecánica en seguimiento",
  );
  await expect(page.getByTestId("clinical-intake-meta")).toContainText("HC-CENTRAL-0002");
  await expect(page.getByTestId("clinical-intake-meta")).toContainText("Tomás Pérez");

  // Chronological history is bounded to five by default and searchable.
  await expect(page.getByTestId("clinical-attendance-row")).toHaveCount(5);
  await expect(page.getByTestId("clinical-attendances-status")).toContainText(
    "Mostrando 1–5 de 6 atenciones · Página 1 de 2",
  );
  await expect(page.getByTestId("clinical-attendance-count")).toContainText(
    "Atenciones completadas: 6",
  );
  await page.locator("#clinical-attendance-search").fill("Sesión respiratoria 1");
  await expect(page.getByTestId("clinical-attendance-row")).toHaveCount(1);
  await expect(page.getByTestId("clinical-attendances-status")).toContainText(
    "Mostrando 1–1 de 1 atenciones · Página 1 de 1",
  );
  await page.locator("#clinical-attendance-search").fill("");
  await expect(page.getByTestId("clinical-attendance-row")).toHaveCount(5);
  await page.getByTestId("clinical-attendances-next").click();
  await expect(page.getByTestId("clinical-attendance-row")).toHaveCount(1);

  // Corrected attendance keeps the current snapshot and the attributable original.
  const correctedRow = page.getByTestId("clinical-attendance-row").filter({ hasText: "10/11/2026" });
  await expect(correctedRow).toContainText("Corregida");
  await correctedRow.locator('[data-testid^="clinical-attendance-toggle-"]').click();
  const detail = correctedRow.locator('[data-testid^="clinical-attendance-detail-att-"]');
  await expect(detail).toContainText("Sesión lumbar 1 (corregida)");
  await expect(detail).toContainText("Total registrado: $48.000");
  await expect(detail).toContainText("Catálogo: $30.000");
  await expect(detail).toContainText("Acordado: $28.000");
  const corrections = correctedRow.locator('[data-testid^="clinical-attendance-corrections-"]');
  await expect(corrections).toContainText(
    "Corrección de descripción y monto acordado de la sesión.",
  );
  await expect(corrections).toContainText("Sesión lumbar 1");
  await expect(corrections).toContainText("Catálogo: $30.000 · Acordado: $30.000");
  await expect(corrections).toContainText("Total $30.000");

  // A patient without an intake gets an editable admission date prefilled at intake time.
  await page.getByTestId("patient-back").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  await openClinicalNav(page);
  await openClinicalPatientFromList(page, "Diego Salazar");
  await expect(page.getByTestId("clinical-record-id")).toContainText(
    "Identificador pendiente de guardar",
  );
  const today = await page.evaluate(() => new Date().toISOString().slice(0, 10));
  await expect(page.locator("#clinical-admission-date")).toHaveValue(today);
  await page.getByTestId("clinical-intake-identification-toggle").click();
  await page.locator("#clinical-address").fill("Calle Prueba 123");
  await page.locator("#clinical-diagnosis").fill("Evaluación inicial sintética");
  await page.getByTestId("clinical-intake-save").click();
  await acceptAck(page, "Ficha de ingreso guardada");
  const newRecordId = (await page.getByTestId("clinical-record-id").textContent())?.trim() ?? "";
  expect(newRecordId).toMatch(/^HC-CENTRAL-\d{4}$/);
  await expect(page.getByTestId("clinical-record-attribution")).toContainText("Tomás Pérez");
});

test("records completed attendance with multiple Tratamientos, explicit sharing, failed save and historical correction", async ({
  page,
}) => {
  test.setTimeout(75_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00"));
  await signIn(page, "professional");
  await openClinicalNav(page);
  await openClinicalPatientFromList(page, "Camila Muñoz");

  await page.getByTestId("clinical-attendance-new").click();
  const form = page.getByTestId("clinical-attendance-form");
  await expect(form).toBeVisible();
  await page.locator("#clinical-attendance-location").selectOption("clinic");
  await page.locator("#clinical-attendance-description").fill("Sesión múltiple de prueba");
  await page.locator("#clinical-attendance-internal").fill("Nota interna privada prueba");
  await page.locator("#clinical-attendance-visible").fill("Nota visible prueba");
  await page.locator("#clinical-attendance-instructions").fill("Indicaciones prueba");
  await page.locator("#clinical-attendance-program").fill("Programa Rehabilitación lumbar");

  // New completed attendance requires at least one individual Tratamiento;
  // refusal comes from the adapter and preserves the whole draft.
  await page.getByTestId("clinical-attendance-save").click();
  await expect(page.getByTestId("clinical-attendance-error")).toContainText(
    "al menos un Tratamiento",
  );
  await expect(form).toBeVisible();
  await expect(page.locator("#clinical-attendance-description")).toHaveValue(
    "Sesión múltiple de prueba",
  );
  await expect(page.getByTestId("clinical-attendance-items-required")).toContainText(
    "al menos un Tratamiento",
  );
  await expect(page.getByTestId("clinical-attendance-count")).toContainText(
    "Atenciones completadas: 6",
  );

  // Accessible predictive selection supports keyboard Enter and multiple items.
  const treatmentInput = page.locator("#clinical-attendance-treatments-input");
  await treatmentInput.fill("lumbar");
  await expect(page.getByTestId("clinical-attendance-treatments-listbox")).toBeVisible();
  await treatmentInput.press("Enter");
  await expect(page.getByTestId("clinical-attendance-treatments-chip-tr-lumbar")).toBeVisible();
  await treatmentInput.fill("eval");
  await expect(page.getByTestId("clinical-attendance-treatments-option-tr-evaluacion")).toBeVisible();
  await page.getByTestId("clinical-attendance-treatments-option-tr-evaluacion").click();
  await expect(page.getByTestId("clinical-attendance-treatments-chip-tr-evaluacion")).toBeVisible();
  await expect(page.getByTestId("clinical-attendance-item-tr-lumbar")).toContainText("$30.000");
  await expect(page.getByTestId("clinical-attendance-item-tr-evaluacion")).toContainText("$20.000");
  await expect(page.getByTestId("clinical-attendance-total")).toContainText("$50.000");

  // Permitted agreed amount differs from catalog and updates the displayed total.
  const lumbarAmount = page.locator("#clinical-attendance-item-agreed-tr-lumbar");
  await lumbarAmount.fill("28000");
  await page.getByTestId("clinical-attendance-item-apply-tr-lumbar").click();
  await expect(page.getByTestId("operation-toast-message")).toContainText(
    "Monto acordado permitido: $28.000",
  );
  await expect(page.getByTestId("clinical-attendance-total")).toContainText("$48.000");

  // Denied amount response keeps the previous agreed amount and total unchanged.
  await page.getByTestId("clinical-attendance-simulate-denied-amount").check();
  await lumbarAmount.fill("15000");
  await page.getByTestId("clinical-attendance-item-apply-tr-lumbar").click();
  await expect(page.getByTestId("clinical-attendance-item-response-tr-lumbar")).toContainText(
    "Cambio de monto denegado",
  );
  await expect(page.getByTestId("clinical-attendance-item-response-tr-lumbar")).toContainText(
    "Se conserva el monto acordado $28.000",
  );
  await expect(lumbarAmount).toHaveValue("$28.000");
  await expect(page.getByTestId("clinical-attendance-total")).toContainText("$48.000");
  await page.getByTestId("clinical-attendance-simulate-denied-amount").uncheck();

  // Local attachment rejection and accepted private/shared synthetic media.
  await page.locator("#clinical-attendance-media").setInputFiles({
    name: "notas.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("no permitido"),
  });
  await expect(page.getByTestId("clinical-attendance-media-error")).toContainText(
    "Formato no permitido",
  );
  await page.locator("#clinical-attendance-media").setInputFiles({
    name: "foto-prueba.png",
    mimeType: "image/png",
    buffer: Buffer.from(PNG_BASE64, "base64"),
  });
  await expect(page.getByTestId("clinical-attendance-media-preview")).toBeVisible();
  await expect(page.locator("#clinical-attendance-media-visibility")).toHaveValue("private");
  await page.getByTestId("clinical-attendance-media-add").click();
  await expect(page.getByTestId("operation-toast-message")).toContainText(
    "Adjunto agregado como privado",
  );
  await expect(page.getByTestId("clinical-attendance-media-list")).toContainText(
    "Privado (ilustrativo)",
  );
  await page.locator("#clinical-attendance-media-visibility").selectOption("shared");
  await page.getByTestId("clinical-attendance-media-doc").click();
  await expect(page.getByTestId("operation-toast-message")).toContainText(
    "Documento agregado como privado",
  );
  await expect(page.getByTestId("clinical-attendance-media-list")).toContainText(
    "Compartido (ilustrativo)",
  );
  await expect(page.getByTestId("clinical-attendance-media-list")).toContainText(
    "documento-sintetico-1.pdf",
  );
  const photoItem = page
    .locator('[data-testid^="clinical-attendance-media-item-"]')
    .filter({ hasText: "foto-prueba.png" });
  await photoItem.locator('[data-testid^="clinical-attendance-media-preview-"]').click();
  await expect(page.getByTestId("clinical-attendance-media-preview-result")).toContainText(
    "Vista previa autorizada",
  );
  await expect(
    page.getByTestId("clinical-attendance-media-preview-result").locator("img"),
  ).toBeVisible();

  // Representative failed save preserves draft and history without creating a record.
  await page.getByTestId("clinical-attendance-simulate-failure").check();
  await page.getByTestId("clinical-attendance-save").click();
  await expect(page.getByTestId("clinical-attendance-error")).toContainText("No se pudo guardar la atención");
  await expect(page.getByTestId("clinical-attendance-error")).toContainText(
    "El borrador y el historial previo se conservan",
  );
  await expect(form).toBeVisible();
  await expect(page.locator("#clinical-attendance-description")).toHaveValue(
    "Sesión múltiple de prueba",
  );
  await expect(page.getByTestId("clinical-attendance-total")).toContainText("$48.000");
  await expect(page.locator('[data-testid^="clinical-attendance-media-item-"]')).toHaveCount(2);
  await expect(page.getByTestId("clinical-attendance-count")).toContainText(
    "Atenciones completadas: 6",
  );
  await page.getByTestId("clinical-attendance-simulate-failure").uncheck();
  await page.getByTestId("clinical-attendance-save").click();
  await acceptAck(page, "Atención completada registrada");
  await expect(page.getByTestId("clinical-attendance-form")).toHaveCount(0);
  await expect(page.getByTestId("clinical-attendance-count")).toContainText(
    "Atenciones completadas: 7",
  );

  const newRow = page
    .getByTestId("clinical-attendance-row")
    .filter({ hasText: "Sesión múltiple de prueba" });
  await expect(newRow).toHaveCount(1);
  await newRow.locator('[data-testid^="clinical-attendance-toggle-"]').click();
  const newDetail = newRow.locator('[data-testid^="clinical-attendance-detail-att-"]');
  await expect(newDetail).toContainText("Nota interna privada prueba");
  await expect(newDetail).toContainText("Nota visible prueba");
  await expect(newDetail).toContainText("Programa Rehabilitación lumbar");
  await expect(newDetail).toContainText("Catálogo: $30.000");
  await expect(newDetail).toContainText("Acordado: $28.000");
  await expect(newDetail).toContainText("Total registrado: $48.000");
  const savedDoc = newDetail
    .locator('[data-testid^="clinical-saved-media-"]')
    .filter({ hasText: "documento-sintetico-1.pdf" });
  await savedDoc.locator('[data-testid^="clinical-saved-media-preview-"]').click();
  await expect(newDetail).toContainText("Metadatos del documento autorizado");

  // Correction requires a reason and preserves the previous entry and item snapshot.
  await newRow.locator('[data-testid^="clinical-attendance-correct-"]').click();
  await expect(page.getByRole("dialog", { name: "Corregir atención con motivo" })).toBeVisible();
  await expect(page.getByTestId("clinical-correction-form")).toBeVisible();
  await page.getByTestId("clinical-correction-save").click();
  await expect(page.getByTestId("clinical-correction-error")).toContainText(
    "motivo de la corrección",
  );
  await expect(page.getByTestId("clinical-correction-form")).toBeVisible();
  await page.locator("#clinical-correction-reason").fill("Ajuste de observación clínica");
  await page.locator("#clinical-correction-description").fill("Sesión múltiple de prueba corregida");
  const correctionAmount = page.locator("#clinical-correction-item-agreed-tr-lumbar");
  await correctionAmount.fill("32000");
  await page.getByTestId("clinical-correction-item-apply-tr-lumbar").click();
  await expect(page.getByTestId("operation-toast-message")).toContainText(
    "Monto acordado permitido: $32.000",
  );
  await expect(page.getByTestId("clinical-correction-total")).toContainText("$52.000");
  await page.getByTestId("clinical-correction-save").click();
  await acceptAck(page, "Corrección registrada");
  await expect(page.getByTestId("clinical-correction-form")).toHaveCount(0);
  await expect(newRow).toContainText("Corregida");
  await expect(page.getByTestId("clinical-attendance-count")).toContainText(
    "Atenciones completadas: 7",
  );
  await newRow.locator('[data-testid^="clinical-attendance-toggle-"]').click();
  await newRow.locator('[data-testid^="clinical-attendance-toggle-"]').click();
  const correctedDetail = newRow.locator('[data-testid^="clinical-attendance-detail-att-"]');
  await expect(correctedDetail).toContainText("Sesión múltiple de prueba corregida");
  await expect(correctedDetail).toContainText("Total registrado: $52.000");
  const history = newRow.locator('[data-testid^="clinical-attendance-corrections-"]');
  await expect(history).toContainText("Ajuste de observación clínica");
  await expect(history).toContainText("Sesión múltiple de prueba");
  await expect(history).toContainText("Catálogo: $30.000 · Acordado: $28.000");
  await expect(history).toContainText("Total $48.000");
  await expect(correctedDetail).not.toContainText("Eliminar atención");

  // Clinical records, media and corrections stay in memory without browser persistence.
  const storage = await page.evaluate(() => {
    const entries: Record<string, string> = {};
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key) {
        entries[key] = localStorage.getItem(key) ?? "";
      }
    }
    return {
      keys: Object.keys(entries),
      values: Object.values(entries).join("|"),
    };
  });
  expect(storage.keys.some((key) => key.toLowerCase().includes("clinical"))).toBe(false);
  expect(storage.values).not.toContain("Sesión múltiple de prueba corregida");
  expect(storage.values).not.toContain("Nota interna privada prueba");
  expect(storage.values).not.toContain("foto-prueba.png");
});

test("notes-only correction preserves treating professional, linked appointment and historical item snapshot", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));
  await signIn(page, "professional");
  await openClinicalNav(page);
  await openClinicalPatientFromList(page, "Valentina Cruz");
  await expect(page.getByTestId("clinical-record-id")).toHaveText("HC-CENTRAL-0006");
  await expect(page.getByTestId("clinical-attendance-count")).toContainText(
    "Atenciones completadas: 2",
  );

  const row = page.locator(
    '[data-testid="clinical-attendance-row"][data-attendance-id="att-central-006-1"]',
  );
  const summary = row.locator('[data-testid^="clinical-attendance-toggle-"]');
  await expect(summary).toContainText("Valentina Soto");
  await expect(summary).toContainText("Cita cita-central-006-1");
  await summary.click();
  const detail = row.locator('[data-testid^="clinical-attendance-detail-att-"]');
  await expect(detail).toContainText("Atención domiciliaria cervical 1");
  await expect(detail).toContainText("Catálogo: $41.000");
  await expect(detail).toContainText("Acordado: $42.000");
  await expect(detail).toContainText("Evaluación inicial");
  await expect(detail).toContainText("Catálogo: $18.000");
  await expect(detail).toContainText("Total registrado: $100.000");

  await row.locator('[data-testid^="clinical-attendance-correct-"]').click();
  const form = page.getByTestId("clinical-correction-form");
  await expect(form).toBeVisible();
  await expect(form).toContainText("Profesional tratante: Valentina Soto");
  await expect(form).toContainText("Corrige: Tomás Pérez");
  await expect(page.locator("#clinical-correction-item-agreed-tr-lumbar")).toHaveValue("$42.000");
  const historicalLumbar = page.getByTestId("clinical-correction-item-tr-lumbar");
  await expect(historicalLumbar).toContainText("Rehabilitación lumbar");
  await expect(historicalLumbar).toContainText("Catálogo registrado");
  await expect(historicalLumbar).toContainText("$41.000");
  await expect(historicalLumbar).toContainText("Ítem histórico");
  const historicalEvaluation = page.getByTestId("clinical-correction-item-tr-evaluacion");
  await expect(historicalEvaluation).toContainText("Evaluación inicial");
  await expect(historicalEvaluation).toContainText("$18.000");
  await expect(historicalEvaluation).toContainText("No elegible en el catálogo actual");

  // Current eligible catalog is only offered for new selections.
  const treatmentInput = page.locator("#clinical-correction-treatments-input");
  await treatmentInput.fill("evaluación");
  await expect(page.getByTestId("clinical-correction-treatments-empty")).toBeVisible();
  await treatmentInput.press("Escape");

  await page.locator("#clinical-correction-reason").fill(
    "Ajuste de notas sin modificar hechos registrados",
  );
  await page.locator("#clinical-attendance-internal").fill(
    "Nota interna actualizada en corrección",
  );
  await page.getByTestId("clinical-correction-save").click();
  await acceptAck(page, "Corrección registrada");
  await expect(page.getByTestId("clinical-correction-form")).toHaveCount(0);
  await expect(page.getByTestId("clinical-attendance-count")).toContainText(
    "Atenciones completadas: 2",
  );
  await expect(summary).toContainText("Valentina Soto");
  await expect(summary).toContainText("Cita cita-central-006-1");
  await expect(detail).toContainText("Atención domiciliaria cervical 1");
  await expect(detail).toContainText("Nota interna actualizada en corrección");
  await expect(detail).toContainText("Catálogo: $41.000");
  await expect(detail).toContainText("Acordado: $42.000");
  await expect(detail).toContainText("Evaluación inicial");
  await expect(detail).toContainText("Catálogo: $18.000");
  await expect(detail).toContainText("Total registrado: $100.000");
  const history = row.locator('[data-testid^="clinical-attendance-corrections-"]');
  await expect(history).toContainText("Ajuste de notas sin modificar hechos registrados");
  await expect(history).toContainText("Tomás Pérez");
  await expect(history).toContainText("Valentina Soto");
  await expect(history).toContainText("Evaluación ergonómica en domicilio.");
  await expect(history).toContainText("Catálogo: $41.000 · Acordado: $42.000");
  await expect(history).toContainText("Catálogo: $18.000 · Acordado: $18.000");
});

test("C36 clinical correction modal has single title, fixed footer, guarded dirty close and preserved retry", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));
  await signIn(page, "professional");
  await openClinicalNav(page);
  await openClinicalPatientFromList(page, "Valentina Cruz");

  const row = page.locator(
    '[data-testid="clinical-attendance-row"][data-attendance-id="att-central-006-1"]',
  );
  await row.locator('[data-testid^="clinical-attendance-toggle-"]').click();
  const correct = row.locator('[data-testid^="clinical-attendance-correct-"]');
  const dialog = page.getByRole("dialog", { name: "Corregir atención con motivo" });
  const form = page.getByTestId("clinical-correction-form");
  const save = page.getByTestId("clinical-correction-save");
  const cancel = page.getByTestId("clinical-correction-cancel");
  const title = dialog.getByText("Corregir atención con motivo", { exact: true });

  async function expectSingleTitleAndFooter(maxHeight: number): Promise<void> {
    await expect(dialog).toBeVisible();
    await expect(title).toHaveCount(1);
    await expect(form).toBeVisible();
    for (const control of [save, cancel]) {
      await expect(control).toBeInViewport();
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      if (box) {
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(maxHeight);
      }
    }
  }

  // Desktop: single title and fixed actions on the long correction editor; clean Escape closes.
  await page.setViewportSize({ width: 1280, height: 800 });
  await correct.click();
  await expectSingleTitleAndFooter(800);
  await page.locator("#clinical-correction-item-agreed-tr-lumbar").scrollIntoViewIfNeeded();
  await expectSingleTitleAndFooter(800);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(correct).toBeFocused();

  // Narrow light: validation error preserves fixed footer; dirty cancel/Escape guard draft; discard returns focus.
  await page.setViewportSize({ width: 390, height: 560 });
  await correct.click();
  await expect(form).toBeVisible();
  await expect(dialog).toContainText("Profesional tratante: Valentina Soto");
  await expect(dialog).toContainText("Corrige: Tomás Pérez");
  await expectSingleTitleAndFooter(560);
  await save.click();
  const correctionError = page.getByTestId("clinical-correction-error");
  await expect(correctionError).toContainText("motivo de la corrección");
  await correctionError.scrollIntoViewIfNeeded();
  await expect(correctionError).toBeInViewport();
  await expectSingleTitleAndFooter(560);
  await page.locator("#clinical-attendance-internal").fill(
    "Borrador C36 que no debe guardarse",
  );
  await page.locator("#clinical-correction-reason").fill("Motivo C36 descartado");
  await cancel.click();
  await expect(page.getByTestId("clinical-unsaved-confirm")).toBeVisible();
  await expect(dialog).toBeVisible();
  await page.getByTestId("clinical-unsaved-keep").click();
  await expect(page.getByTestId("clinical-unsaved-confirm")).toHaveCount(0);
  await expect(page.locator("#clinical-attendance-internal")).toHaveValue(
    "Borrador C36 que no debe guardarse",
  );
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("clinical-unsaved-confirm")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("clinical-unsaved-confirm")).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await cancel.click();
  await expect(page.getByTestId("clinical-unsaved-confirm")).toBeVisible();
  await page.getByTestId("clinical-unsaved-discard").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("clinical-unsaved-confirm")).toHaveCount(0);
  await expect(correct).toBeFocused();
  await expect(row).not.toContainText("Borrador C36 que no debe guardarse");

  // Narrow dark: clean reopen, simulated failure preserves draft, retry succeeds once and returns focus.
  await page.getByTestId("theme-toggle").first().click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await correct.click();
  await expect(page.locator("#clinical-correction-reason")).toHaveValue("");
  await expect(page.locator("#clinical-attendance-internal")).not.toHaveValue(
    "Borrador C36 que no debe guardarse",
  );
  await expectSingleTitleAndFooter(560);
  await page.locator("#clinical-attendance-internal").fill("Borrador C36 conservado");
  await page.locator("#clinical-correction-reason").fill("Motivo C36 reintento");
  await page.getByTestId("clinical-correction-simulate-failure").check();
  await save.click();
  await expect(correctionError).toContainText("No se pudo guardar la corrección");
  await expect(correctionError).toContainText(
    "El borrador y el historial previo se conservan.",
  );
  await expect(page.locator("#clinical-attendance-internal")).toHaveValue(
    "Borrador C36 conservado",
  );
  await expect(page.locator("#clinical-correction-reason")).toHaveValue(
    "Motivo C36 reintento",
  );
  await correctionError.scrollIntoViewIfNeeded();
  await expectSingleTitleAndFooter(560);
  await page.getByTestId("clinical-correction-simulate-failure").uncheck();
  await save.click();
  await expect(page.getByTestId("operation-ack")).toHaveCount(1);
  await expect(dialog).toHaveCount(0);
  await acceptAck(page, "Corrección registrada");
  await expect(correct).toBeFocused();
  await expect(row).toContainText("Borrador C36 conservado");
  await expect(row).toContainText("Motivo C36 reintento");
});

test("role, practice and care-scope boundaries deny clinical details; verification gates stay preserved", async ({
  page,
}) => {
  test.setTimeout(75_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));

  // Clinical administrator sees only patients with a recorded care relationship.
  await signIn(page, "admin");
  await expect(page.getByTestId("nav-clinical")).toBeVisible();
  await expect(page.getByTestId("nav-patients")).toBeVisible();
  await expect(page.getByTestId("nav-programs")).toBeVisible();
  await openClinicalNav(page);
  await expect(page.getByTestId("clinical-patient-row")).toHaveCount(2);
  await expect(page.getByTestId("clinical-patient-list")).toContainText("Sofía Araya");
  await expect(page.getByTestId("clinical-patient-list")).toContainText("Valentina Cruz");
  await expect(page.getByTestId("clinical-patient-list")).not.toContainText("Camila Muñoz");
  await page.getByTestId("clinical-access-probe").click();
  await expect(page.getByTestId("clinical-access-probe-result")).toContainText(
    "No tiene acceso a la ficha",
  );
  await expect(page.getByTestId("clinical-access-probe-result")).not.toContainText("Camila");
  await openClinicalPatientFromList(page, "Sofía Araya");
  await expect(page.getByTestId("clinical-record-id")).toHaveText("HC-CENTRAL-0003");
  await expect(page.getByTestId("clinical-care-panel")).toContainText("Camila Rojas");
  await page.getByTestId("nav-overview").click();
  await page.getByTestId("attempt-cross-practice").click();
  await expect(page.getByTestId("access-denied")).toContainText("otra consulta");
  await page.getByTestId("denied-back").click();

  // Dual role sees only scoped verified patients; out-of-scope record/media requests are denied without details.
  await switchProfile(page, "dual");
  await openClinicalNav(page);
  await expect(page.getByTestId("clinical-patient-row")).toHaveCount(2);
  await expect(page.getByTestId("clinical-patient-list")).toContainText("Sofía Araya");
  await expect(page.getByTestId("clinical-patient-list")).toContainText("Valentina Cruz");
  await expect(page.getByTestId("clinical-patient-list")).not.toContainText("Camila Muñoz");
  await page.locator("#clinical-patient-search").fill("Camila");
  await expect(page.getByTestId("clinical-patient-empty")).toContainText("Sin resultados");
  await page.locator("#clinical-patient-search").fill("");
  await expect(page.getByTestId("clinical-qa-probe")).toBeVisible();
  await page.getByTestId("clinical-access-probe").click();
  await expect(page.getByTestId("clinical-access-probe-result")).toContainText(
    "No tiene acceso a la ficha",
  );
  await expect(page.getByTestId("clinical-access-probe-result")).not.toContainText("Camila");
  await page.getByTestId("clinical-media-probe").click();
  await expect(page.getByTestId("clinical-media-probe-result")).toContainText(
    "No tiene acceso al adjunto clínico",
  );
  await expect(page.getByTestId("clinical-media-probe-result")).not.toContainText(
    "foto-ejercicio-sintetica",
  );
  await expect(page.getByTestId("clinical-content")).not.toContainText("13579246-2");

  // Verified representative and revoked participation events are visible for the scoped patient.
  await openClinicalPatientFromList(page, "Sofía Araya");
  await page.getByTestId("clinical-intake-edit").click();
  await page.getByTestId("clinical-intake-edit-identification-toggle").click();
  await expect(page.locator("#clinical-rep-name")).toHaveValue("Paula Araya");
  await expect(page.locator("#clinical-rep-relationship")).toHaveValue("Madre, padre o tutor/a");
  await page.getByTestId("clinical-intake-cancel").click();
  const dualCare = page.getByTestId("clinical-care-panel");
  await expect(dualCare).toContainText("Valentina Soto");
  await expect(dualCare).toContainText("Activa");
  await expect(dualCare).toContainText("Tomás Pérez");
  await expect(dualCare).toContainText("Revocada");

  // Another practice only sees its own verified fixture record.
  await switchProfile(page, "second_practice");
  await openClinicalNav(page);
  await expect(page.getByTestId("clinical-patient-row")).toHaveCount(1);
  await expect(page.getByTestId("clinical-patient-list")).toContainText("Fernanda Lagos");
  await expect(page.getByTestId("clinical-patient-list")).not.toContainText("Camila Muñoz");
  await openClinicalPatientFromList(page, "Fernanda Lagos");
  await expect(page.getByTestId("clinical-record-id")).toHaveText("HC-NORTE-0001");
  await expect(page.getByTestId("clinical-content")).not.toContainText("Camila Muñoz");

  // Provisional patients stay blocked; verified contact change hides history until re-verification.
  await switchProfile(page, "professional");
  await openPatients(page);
  await openPatientByName(page, "Josefa Herrera");
  await expect(page.getByRole("tab", { name: "Atenciones" })).toHaveCount(0);
  await page.getByTestId("patient-back").click();
  await openPatientByName(page, "Camila Muñoz");
  await expect(page.getByRole("tab", { name: "Atenciones" })).toBeVisible();
  await page.getByTestId("patient-contact-edit").click();
  await page.locator("#patient-contact-email").fill("camila.clinica@demo.test");
  await page.getByTestId("patient-contact-save").click();
  await acceptAck(page, "Contacto actualizado");
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Provisional");
  await expect(page.getByRole("tab", { name: "Atenciones" })).toHaveCount(0);
  await openClinicalNav(page);
  await page.locator("#clinical-patient-search").fill("Camila");
  await expect(page.getByTestId("clinical-patient-empty")).toContainText("Sin resultados");
  await page.getByTestId("nav-patients").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  await openPatientByName(page, "Camila Muñoz");
  await page.locator("#patient-verify-code").fill("482913");
  await page.getByTestId("patient-verify-submit").click();
  await acceptAck(page, "Identidad y contacto verificados");
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Verificado");
  await page.getByRole("tab", { name: "Atenciones" }).click();
  await expect(page.getByTestId("clinical-record")).toBeVisible();
  await expect(page.getByTestId("clinical-identity-email")).toHaveText("camila.clinica@demo.test");
  await page.getByTestId("clinical-intake-edit").click();
  await expect(page.locator("#clinical-document-number")).toHaveValue("13579246-2");
  await page.getByTestId("clinical-intake-cancel").click();
});

test("clinical administrator works with care records, attachments, attendance and programs", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));
  await signIn(page, "admin");
  await openClinicalNav(page);
  await expect(page.getByTestId("clinical-patient-row")).toHaveCount(2);
  await expect(page.getByTestId("clinical-patient-list")).not.toContainText("Camila Muñoz");
  await openClinicalPatientFromList(page, "Valentina Cruz");
  await expect(page.getByTestId("clinical-record-id")).toHaveText("HC-CENTRAL-0006");
  const care = page.getByTestId("clinical-care-panel");
  await expect(care).toContainText("Camila Rojas");
  await expect(page.getByTestId("clinical-care-status-care-central-006-camila")).toContainText("Activa");
  const attendanceRow = page.locator(
    '[data-testid="clinical-attendance-row"][data-attendance-id="att-central-006-1"]',
  );
  await attendanceRow.locator('[data-testid^="clinical-attendance-toggle-"]').click();
  await attendanceRow.getByTestId("clinical-saved-media-preview-media-central-006-1-private").click();
  await expect(
    attendanceRow.getByTestId("clinical-saved-media-result-media-central-006-1-private"),
  ).toContainText("Vista previa autorizada");

  await page.getByTestId("clinical-back-to-list").click();
  await openClinicalPatientFromList(page, "Sofía Araya");
  await expect(page.getByTestId("clinical-record-id")).toHaveText("HC-CENTRAL-0003");
  await page.getByTestId("clinical-attendance-new").click();
  const attendanceForm = page.getByTestId("clinical-attendance-form");
  await expect(attendanceForm).toBeVisible();
  await page.locator("#clinical-attendance-location").selectOption("clinic");
  await page.locator("#clinical-attendance-description").fill("Atención administrativa de prueba");
  await page.locator("#clinical-attendance-internal").fill("Nota interna administrativa");
  await page.locator("#clinical-attendance-visible").fill("Nota visible administrativa");
  await page.locator("#clinical-attendance-instructions").fill("Indicaciones administrativas");
  const treatmentInput = page.locator("#clinical-attendance-treatments-input");
  await treatmentInput.fill("postural");
  await expect(page.getByTestId("clinical-attendance-treatments-option-tr-postural")).toBeVisible();
  await page.getByTestId("clinical-attendance-treatments-option-tr-postural").click();
  await expect(page.getByTestId("clinical-attendance-item-tr-postural")).toBeVisible();
  await page.getByTestId("clinical-attendance-save").click();
  await acceptAck(page, "Atención completada registrada");
  await expect(page.getByTestId("clinical-attendance-count")).toContainText(
    "Atenciones completadas: 1",
  );
  await expect(page.getByTestId("clinical-attendance-history")).toContainText("Camila Rojas");

  await page.getByTestId("clinical-open-programs").click();
  await expect(page.getByTestId("programs-record")).toBeVisible();
  await expect(page.getByTestId("patient-detail-name")).toHaveText("Sofía Araya");
  await page.getByTestId("programs-create").click();
  await page.locator("#programs-create-name").fill("Programa Administración");
  await page.locator("#programs-create-objective").fill("Continuidad de cuidados");
  await page.locator("#programs-create-count").fill("2");
  await page.locator("#programs-create-location").selectOption("clinic");
  await page.getByTestId("programs-create-save").click();
  await acceptAck(page, "Programa Administración");
  const card = page.getByTestId("program-card").filter({ hasText: "Programa Administración" });
  await expect(card).toBeVisible();
  await card.locator('[data-testid^="program-select-"]').click();
  await expect(page.getByTestId("program-detail")).toContainText("Profesional tratante: Camila Rojas");
  await expect(page.getByTestId("program-detail")).toContainText("por Camila Rojas");
  await page.getByTestId("clinical-back-to-list").click();
  await expect(page.getByTestId("clinical-patient-list")).not.toContainText("Camila Muñoz");
});

test("completed appointment opens linked clinical context; forced states, responsive theme and normal preview stay clean", async ({
  page,
}) => {
  test.setTimeout(75_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await signIn(page, "professional");
  await page.getByTestId("nav-agenda").click();
  await expect(page.getByTestId("staff-clinical-card")).toBeVisible();
  await page.getByTestId("staff-booking-open").click();
  await expect(page.getByRole("dialog", { name: "Nueva reserva" })).toBeVisible();
  await page.locator("#booking-treatment-input").fill("lumbar");
  await expect(page.getByTestId("booking-treatment-option-tr-lumbar")).toBeVisible();
  await page.getByTestId("booking-treatment-option-tr-lumbar").click();
  await page.locator("#booking-date").fill("2036-02-01");
  await page.getByTestId("staff-booking-time").fill("09:00");
  await page.locator("#booking-rut").fill("13.579.246-2");
  await expect(page.getByTestId("booking-patient-option-pac-central-002")).toBeVisible();
  await page.getByTestId("booking-patient-option-pac-central-002").click();
  await expect(page.locator("#booking-email")).toHaveValue("camila.munoz@demo.test");
  await expect(page.getByTestId("booking-programs")).toBeVisible();
  await page.getByTestId("booking-submit").click();
  await acceptAck(page, "Camila");
  const appointment = page.getByTestId("staff-appointment-cita-1");
  await appointment.getByTestId("staff-appointment-open-cita-1").click();
  await page.getByTestId("staff-action-complete-cita-1").click();
  await expect(page.getByTestId("operation-toast-message")).toContainText("Estado actualizado");
  await expect(appointment).toContainText("Completada");
  await page.getByTestId("staff-open-clinical-cita-1").click();
  await expect(page.getByTestId("clinical-panel")).toBeVisible();
  await expect(page.getByTestId("patient-detail-name")).toHaveText("Camila Muñoz");
  await expect(page.getByTestId("clinical-attendance-form")).toBeVisible();
  await expect(page.locator("#clinical-attendance-appointment")).toHaveValue("cita-1");
  await expect(page.locator("#clinical-attendance-date")).toHaveValue("2036-02-01");
  await expect(page.locator("#clinical-attendance-time")).toHaveValue("09:00");
  await expect(page.locator("#clinical-attendance-location")).toHaveValue("clinic");
  await expect(page.locator("#clinical-attendance-description")).toHaveValue("Rehabilitación lumbar");
  await page.getByTestId("clinical-attendance-cancel").click();

  // Forced deterministic adapter states and retry.
  const forced = page.locator("#preview-forced-state");
  await forced.selectOption("loading");
  await expect(page.getByTestId("clinical-loading")).toBeVisible();
  await forced.selectOption("error");
  await expect(page.getByTestId("clinical-error")).toContainText("No fue posible cargar");
  await page.getByTestId("clinical-retry").click();
  await expect(page.getByTestId("clinical-record")).toBeVisible();
  const retryCancel = page.getByTestId("clinical-attendance-cancel");
  if (await retryCancel.count()) {
    await retryCancel.click();
  }
  await forced.selectOption("forbidden");
  await expect(page.getByTestId("clinical-forbidden")).toContainText("Permiso denegado");
  await page.getByTestId("clinical-retry").click();
  await expect(page.getByTestId("clinical-record")).toBeVisible();
  const forbiddenCancel = page.getByTestId("clinical-attendance-cancel");
  if (await forbiddenCancel.count()) {
    await forbiddenCancel.click();
  }

  // Responsive mobile layout and dark theme.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId("clinical-record")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByTestId("theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByTestId("clinical-record")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1280, height: 900 });

  // Normal preview and ?qa=1 never expose QA-only clinical controls.
  await page.addInitScript(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  for (const url of ["/preview", "/preview?qa=1"]) {
    await page.goto(url);
    await page.locator("#signin-username").fill("pro");
    await page.locator("#signin-password").fill("demo-pro");
    await page.getByTestId("signin-submit").click();
    await page.getByTestId("nav-clinical").click();
    await expect(page.getByTestId("clinical-panel")).toBeVisible();
    await expect(page.getByTestId("clinical-qa-probe")).toHaveCount(0);
    await openClinicalPatientFromList(page, "Camila Muñoz");
    await page.getByTestId("clinical-attendance-new").click();
    await expect(page.getByTestId("clinical-attendance-form")).toBeVisible();
    await expect(page.getByTestId("clinical-attendance-simulate-failure")).toHaveCount(0);
    await expect(page.getByTestId("clinical-attendance-simulate-denied-amount")).toHaveCount(0);
    await expect(page.getByTestId("clinical-access-probe")).toHaveCount(0);
  }
});

test("attendance consent warning is nonblocking, reflects refusal and clears after verified response; marketing alone never warns", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00"));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page, "professional");
  await openPatients(page);
  await page.getByTestId("patients-create").click();
  await page.locator("#patient-full-name").fill("Paciente Alerta");
  await page.locator("#patient-rut").fill("12.345.678-5");
  await page.locator("#patient-email").fill("alerta@demo.test");
  await page.locator("#patient-phone").fill("+56 9 5555 7777");
  await page.getByTestId("patients-save").click();
  await acceptAck(page, "Paciente inscrito en estado provisional.");
  await expect(page.getByTestId("patient-detail")).toBeVisible();
  await page.locator("#patient-verify-code").fill("482913");
  await page.getByTestId("patient-verify-submit").click();
  await acceptAck(page, "Identidad y contacto verificados");
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Verificado");
  await page.getByRole("tab", { name: "Atenciones" }).click();
  await expect(page.getByTestId("clinical-record")).toBeVisible();
  await expect(page.getByTestId("consent-status-alert")).toContainText("Consentimientos pendientes");
  await expect(page.getByTestId("consent-status-purposes")).toContainText(
    "Pendiente: Atención, Datos personales y médicos",
  );

  // Pending warning never blocks recording an attendance.
  await page.getByTestId("clinical-attendance-new").click();
  await expect(page.getByTestId("clinical-attendance-form")).toBeVisible();
  await page.locator("#clinical-attendance-location").selectOption("clinic");
  await page.locator("#clinical-attendance-description").fill("Atención con consentimiento pendiente");
  const treatmentInput = page.locator("#clinical-attendance-treatments-input");
  await treatmentInput.fill("lumbar");
  await treatmentInput.press("Enter");
  await expect(page.getByTestId("clinical-attendance-item-tr-lumbar")).toBeVisible();
  await page.getByTestId("clinical-attendance-save").click();
  await acceptAck(page, "Atención completada registrada");
  await expect(page.getByTestId("consent-status-alert")).toContainText("Consentimientos pendientes");

  // Recipient refuses personal data: warning changes to review and remains nonblocking.
  await page.getByTestId("consent-status-copy").click();
  await expect(page.getByTestId("operation-toast-message")).toHaveText("Enlace copiado.");
  const refusalLink = await page.evaluate(() => navigator.clipboard.readText());
  const refusalToken = new URL(refusalLink).searchParams.get("consent") ?? "";
  expect(refusalToken).toContain("consent-central-pac-custom-1-");
  await page.evaluate((value) => {
    const url = new URL(window.location.href);
    url.searchParams.set("consent", value);
    window.history.pushState({ consent: value }, "", url.toString());
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, refusalToken);
  await expect(page.getByTestId("invitation-request-only")).toBeVisible();
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  await expect(page.locator("#invitation-consent-care-accept")).toHaveCount(0);
  await page.getByTestId("invitation-request-email").click();
  await acceptAck(page, "Si corresponde, recibirás un enlace en tu correo.");
  let consentLinks = page.locator('[data-testid^="qa-consent-email-link-"]');
  await expect(consentLinks).toHaveCount(1);
  await consentLinks.click();
  await expect(page.getByTestId("invitation-verified")).toBeVisible();
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-decline").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-saved-data")).toContainText("Rechazado");
  await page.getByTestId("public-back-intranet").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  await openPatientByName(page, "Paciente Alerta");
  await page.getByRole("tab", { name: "Atenciones" }).click();
  await expect(page.getByTestId("clinical-record")).toBeVisible();
  await expect(page.getByTestId("consent-status-alert")).toContainText("Consentimientos por revisar");
  await expect(page.getByTestId("consent-status-purposes")).toContainText(
    "Por revisar: Datos personales y médicos",
  );
  await page.getByTestId("clinical-attendance-new").click();
  await expect(page.getByTestId("clinical-attendance-form")).toBeVisible();
  await page.getByTestId("clinical-attendance-cancel").click();

  // A new verified response accepting care/data clears the warning; marketing refusal alone stays silent.
  await page.getByTestId("consent-status-copy").click();
  await expect(page.getByTestId("operation-toast-message")).toHaveText("Enlace copiado.");
  const acceptLink = await page.evaluate(() => navigator.clipboard.readText());
  const acceptToken = new URL(acceptLink).searchParams.get("consent") ?? "";
  expect(acceptToken).not.toBe(refusalToken);
  await page.evaluate((value) => {
    const url = new URL(window.location.href);
    url.searchParams.set("consent", value);
    window.history.pushState({ consent: value }, "", url.toString());
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, acceptToken);
  await expect(page.getByTestId("invitation-request-only")).toBeVisible();
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  await page.getByTestId("invitation-request-email").click();
  await acceptAck(page, "Si corresponde, recibirás un enlace en tu correo.");
  consentLinks = page.locator('[data-testid^="qa-consent-email-link-"]');
  await expect(consentLinks).toHaveCount(2);
  await consentLinks.last().click();
  await expect(page.getByTestId("invitation-verified")).toBeVisible();
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  await expect(page.locator("#invitation-consent-care-accept")).not.toBeChecked();
  await expect(page.locator("#invitation-consent-data-accept")).not.toBeChecked();
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-saved-data")).toContainText("Aceptado");
  await expect(page.getByTestId("invitation-saved-marketing")).toContainText("Rechazado");
  await page.getByTestId("public-back-intranet").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  await openPatientByName(page, "Paciente Alerta");
  await page.getByRole("tab", { name: "Atenciones" }).click();
  await expect(page.getByTestId("clinical-record")).toBeVisible();
  await expect(page.getByTestId("consent-status-alert")).toHaveCount(0);
  await page.getByTestId("clinical-attendance-new").click();
  await expect(page.getByTestId("clinical-attendance-form")).toBeVisible();
});

test("C29 authorized clinical appointment resolution enforces canonical links, scope and stale verification", async () => {
  const storage = new Map<string, string>();
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
  };
  const { createMockPatientsAdapter } = await import(
    "../../resources/js/Features/Patients/adapters"
  );
  const { readPatientsState, writePatientsState } = await import(
    "../../resources/js/Features/Patients/storage"
  );
  const {
    resolveAuthorizedClinicalPatientForAppointment,
    resolveClinicalContextPatient,
  } = await import("../../resources/js/Features/Clinical/navigation");
  const patients = createMockPatientsAdapter();
  const session = {
    fixture: "professional",
    token: "mock-token-pro",
    userId: "u-pro",
    username: "pro",
    displayName: "Tomás Pérez",
    role: "professional",
    practiceId: "central",
    practiceIds: ["central"],
    expiresAt: "2037-01-01T00:00:00.000Z",
  } as unknown as MockSession;
  const initialCentralState = readPatientsState("central");

  try {
  const created = patients.createPatient(session, "central", {
    fullName: "Paciente C29",
    rut: "12.345.678-5",
    email: "c29@demo.test",
    phone: "+56 9 5555 0299",
  });
  expect(created.status).toBe("valid");
  if (created.status !== "valid") return;
  const patientId = created.data.id;
  const verified = patients.verifyPatient(session, "central", patientId, {
    method: "email_code",
    code: "482913",
  });
  expect(verified.status).toBe("valid");

  const appointment = {
    id: "cita-c29",
    professionalId: "pro-tomas",
    patientId,
    patient: {
      givenName: "Paciente",
      rut: "12.345.678-5",
      email: "c29@demo.test",
      phone: "+56 9 5555 0299",
    },
  };
  const loaded = patients.load(session, "central");
  expect(loaded.status).toBe("valid");
  if (loaded.status !== "valid") return;
  const authorizedList = loaded.data.patients;
  const allCentralPatients = readPatientsState("central").patients;
  expect(
    resolveAuthorizedClinicalPatientForAppointment(
      session,
      "central",
      appointment,
      allCentralPatients,
    )?.id,
  ).toBe(patientId);
  expect(
    resolveAuthorizedClinicalPatientForAppointment(
      session,
      "central",
      { ...appointment, patientId: undefined },
      allCentralPatients,
    ),
  ).toBeNull();
  expect(
    patients.registerBookingContext("central", {
      id: "cita-c29-provisional",
      privateToken: "pt-c29-provisional",
      professionalId: "pro-tomas",
      patient: { ...appointment.patient, email: "provisional@demo.test" },
    }).status,
  ).toBe("valid");
  expect(
    resolveAuthorizedClinicalPatientForAppointment(
      session,
      "central",
      {
        ...appointment,
        id: "cita-c29-provisional",
        patientId: undefined,
        patient: { ...appointment.patient, email: "provisional@demo.test" },
      },
      allCentralPatients,
    ),
  ).toBeNull();

  expect(
    patients.registerBookingContext("central", {
      id: "cita-c29-linked",
      privateToken: "pt-c29-linked",
      professionalId: "pro-tomas",
      patient: appointment.patient,
    }).status,
  ).toBe("valid");
  const linkedState = readPatientsState("central");
  const linkedBooking = linkedState.bookingConsentRecords.find(
    (item) => item.bookingId === "cita-c29-linked",
  );
  expect(linkedBooking).toBeTruthy();
  if (linkedBooking) {
    linkedBooking.patientId = patientId;
    writePatientsState(linkedState);
  }
  expect(
    resolveAuthorizedClinicalPatientForAppointment(
      session,
      "central",
      { ...appointment, id: "cita-c29-linked", patientId: undefined },
      allCentralPatients,
    )?.id,
  ).toBe(patientId);
  expect(
    resolveAuthorizedClinicalPatientForAppointment(
      session,
      "central",
      { ...appointment, patient: { ...appointment.patient, rut: "11.111.111-1" } },
      allCentralPatients,
    ),
  ).toBeNull();
  expect(
    resolveAuthorizedClinicalPatientForAppointment(
      session,
      "central",
      { ...appointment, patientId: "pac-central-003" },
      allCentralPatients,
    ),
  ).toBeNull();
  expect(
    resolveAuthorizedClinicalPatientForAppointment(
      session,
      "central",
      { ...appointment, patientId: "pac-norte-001" },
      allCentralPatients,
    ),
  ).toBeNull();
  expect(
    resolveAuthorizedClinicalPatientForAppointment(
      session,
      "central",
      { ...appointment, patientId: "pac-missing" },
      allCentralPatients,
    ),
  ).toBeNull();
  expect(resolveClinicalContextPatient(authorizedList, { patientRut: "12.345.678-5" })).toBeNull();
  expect(
    resolveClinicalContextPatient(authorizedList, { patientId: "pac-central-003" }),
  ).toBeNull();
  expect(
    resolveClinicalContextPatient(authorizedList, { patientId: "pac-norte-001" }),
  ).toBeNull();
  expect(resolveClinicalContextPatient(authorizedList, { patientId })).toMatchObject({
    id: patientId,
  });
  expect(patients.loadPatient(session, "central", "pac-central-003").status).toBe("forbidden");
  expect(patients.loadPatient(session, "norte", "pac-norte-001").status).toBe("forbidden");

  const updated = patients.updateContact(session, "central", patientId, {
    email: "c29.nuevo@demo.test",
    phone: "+56 9 5555 0298",
  });
  expect(updated.status).toBe("valid");
  expect(
    resolveAuthorizedClinicalPatientForAppointment(
      session,
      "central",
      appointment,
      readPatientsState("central").patients,
    ),
  ).toBeNull();
  } finally {
    writePatientsState(initialCentralState);
  }
});
