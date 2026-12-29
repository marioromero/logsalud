import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, scenario: string): Promise<void> {
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption(scenario);
  await expect(page.locator("#signin-username")).not.toHaveValue("");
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

async function openProgramsNav(page: Page): Promise<void> {
  await page.getByTestId("nav-programs").click();
  await expect(page.getByTestId("programs-panel")).toBeVisible();
  await expect(page.getByTestId("programs-content")).toBeVisible();
}

async function openProgramsPatient(page: Page, name: string): Promise<void> {
  await page.locator("#programs-patient-search").fill(name);
  const row = page.getByTestId("programs-patient-row").filter({ hasText: name });
  await expect(row).toHaveCount(1);
  await row.getByTestId("programs-patient-open").click();
  await expect(page.getByTestId("patient-detail")).toBeVisible();
  await expect(page.getByTestId("patient-detail-name")).toHaveText(name);
  await expect(page.getByTestId("programs-record")).toBeVisible();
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

async function dragAttendanceToLane(
  page: Page,
  handleTestId: string,
  laneTestId: string,
): Promise<void> {
  await page.getByTestId("program-board").scrollIntoViewIfNeeded();
  const handle = page.getByTestId(handleTestId);
  const lane = page.getByTestId(laneTestId);
  await handle.scrollIntoViewIfNeeded();
  await lane.scrollIntoViewIfNeeded();
  const from = await handle.boundingBox();
  const to = await lane.boundingBox();
  if (!from || !to) {
    throw new Error("No se pudo ubicar el origen o destino del arrastre");
  }
  const viewport = page.viewportSize() ?? { width: 1280, height: 720 };
  const visibleTop = Math.max(to.y, 0);
  const visibleBottom = Math.min(to.y + to.height, viewport.height);
  const targetY = (visibleTop + visibleBottom) / 2;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, targetY, { steps: 12 });
  await page.mouse.up();
}

test("authorized professional creates simultaneous programs and edits planned composition with recorded amounts", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));
  await signIn(page, "professional");
  await openProgramsNav(page);
  await openProgramsPatient(page, "Camila Muñoz");

  await expect(page.getByTestId("program-card")).toHaveCount(2);
  await page.locator("#programs-search").fill("respiratoria");
  await expect(page.getByTestId("program-card")).toHaveCount(1);
  await expect(page.getByTestId("program-card")).toContainText(
    "Programa Rehabilitación respiratoria",
  );
  await page.locator("#programs-search").fill("");
  await expect(page.getByTestId("program-card")).toHaveCount(2);

  await page.getByTestId("programs-create").click();
  await page.locator("#programs-create-name").fill("Programa Fuerza");
  await page
    .locator("#programs-create-objective")
    .fill("Mejorar fuerza funcional inicial");
  await page.locator("#programs-create-count").fill("3");
  await page.locator("#programs-create-location").selectOption("clinic");
  await page.getByTestId("programs-create-save").click();
  await acceptAck(page, 'Programa "Programa Fuerza" creado con 3 sesiones planificadas');
  await expect(page.getByTestId("program-card")).toHaveCount(3);

  await page.getByTestId("programs-create").click();
  await page.locator("#programs-create-name").fill("Programa Control");
  await page.locator("#programs-create-objective").fill("Control postural semanal");
  await page.locator("#programs-create-count").fill("2");
  await page.locator("#programs-create-location").selectOption("clinic");
  await page.getByTestId("programs-create-save").click();
  await acceptAck(page, 'Programa "Programa Control" creado con 2 sesiones planificadas');
  await expect(page.getByTestId("program-card")).toHaveCount(4);

  const controlCard = page
    .getByTestId("program-card")
    .filter({ hasText: "Programa Control" });
  await expect(controlCard).toHaveCount(1);
  await controlCard.locator('[data-testid^="program-select-"]').click();
  await expect(page.getByTestId("program-detail")).toContainText("Programa Control");

  await page.getByTestId("program-details-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar datos del programa" })).toBeVisible();
  await page.locator("#program-details-name").fill("Programa Control postural");
  await page
    .locator("#program-details-objective")
    .fill("Control postural semanal con seguimiento");
  await page.getByTestId("program-details-save").click();
  await acceptAck(page, "Datos del programa actualizados.");
  await expect(page.getByTestId("program-detail")).toContainText(
    "Programa Control postural",
  );

  await page.getByTestId("program-capacity-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar capacidad de sesiones" })).toBeVisible();
  await page.locator("#program-capacity-input").fill("4");
  await page.getByTestId("program-capacity-save").click();
  await acceptAck(page, "Capacidad ampliada a 4 sesiones planificadas.");
  await expect(page.getByTestId("program-detail-counts")).toContainText(
    "0 completadas de 4 planificadas",
  );
  await expect(page.locator("[data-session-number]")).toHaveCount(4);

  await page.getByTestId("program-session-1-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar sesión planificada 1" })).toBeVisible();
  const treatmentInput = page.locator("#program-session-1-treatments-input");
  await treatmentInput.fill("lumbar");
  await expect(page.getByTestId("program-session-1-treatments-listbox")).toBeVisible();
  await treatmentInput.press("Enter");
  await expect(page.getByTestId("program-session-1-treatments-chip-tr-lumbar")).toBeVisible();
  await expect(page.getByTestId("program-session-1-item-tr-lumbar")).toContainText(
    "Catálogo (Consulta)",
  );
  await expect(page.getByTestId("program-session-1-item-tr-lumbar")).toContainText("$30.000");

  await treatmentInput.fill("eval");
  await expect(
    page.getByTestId("program-session-1-treatments-option-tr-evaluacion"),
  ).toBeVisible();
  await page.getByTestId("program-session-1-treatments-option-tr-evaluacion").click();
  await expect(page.getByTestId("program-session-1-item-tr-evaluacion")).toContainText(
    "$20.000",
  );
  await expect(page.getByTestId("program-session-1-draft-total")).toContainText("$50.000");

  const lumbarAmount = page.locator("#program-session-1-item-agreed-tr-lumbar");
  await lumbarAmount.fill("28000");
  await page.getByTestId("program-session-1-item-apply-tr-lumbar").click();
  await expect(page.getByTestId("operation-toast-message")).toContainText(
    "Monto acordado permitido: $28.000 (catálogo $30.000)",
  );
  await expect(lumbarAmount).toHaveValue("$28.000");
  await expect(page.getByTestId("program-session-1-draft-total")).toContainText("$48.000");

  await page.getByTestId("program-session-1-simulate-denied-amount").check();
  await lumbarAmount.fill("15000");
  await page.getByTestId("program-session-1-item-apply-tr-lumbar").click();
  await expect(
    page.getByTestId("program-session-1-item-response-tr-lumbar"),
  ).toContainText("Cambio de monto denegado");
  await expect(
    page.getByTestId("program-session-1-item-response-tr-lumbar"),
  ).toContainText("Se conserva el monto acordado $28.000");
  await expect(lumbarAmount).toHaveValue("$28.000");
  await expect(page.getByTestId("program-session-1-draft-total")).toContainText("$48.000");
  await page.getByTestId("program-session-1-simulate-denied-amount").uncheck();

  await page.getByTestId("program-session-1-save").click();
  await acceptAck(page, "Composición de la sesión planificada 1 guardada.");
  await expect(page.getByTestId("program-session-1-edit")).toBeVisible();
  await expect(page.getByTestId("program-session-1-saved-item-tr-lumbar")).toContainText(
    "$28.000",
  );
  await expect(page.getByTestId("program-session-1-total")).toContainText("$48.000");

  await page.getByTestId("program-session-1-edit").click();
  await page.getByTestId("program-session-1-repeat").click();
  await acceptAck(page, "Composición de la sesión 1 repetida en 4 sesiones planificadas.");
  await expect(page.getByTestId("program-session-2-saved-item-tr-lumbar")).toBeVisible();
  await expect(page.getByTestId("program-session-2-saved-item-tr-evaluacion")).toBeVisible();
  await expect(page.getByTestId("program-session-2-total")).toContainText("$48.000");
  await expect(page.getByTestId("program-session-4-saved-item-tr-lumbar")).toBeVisible();

  await page.getByTestId("program-details-edit").click();
  await page
    .locator("#program-details-objective")
    .fill("Control postural semanal con seguimiento y educación");
  await page.getByTestId("program-details-save").click();
  await acceptAck(page, "Datos del programa actualizados.");
  await expect(page.getByTestId("program-history-event")).toHaveCount(5);
  await expect(page.getByTestId("program-history-status")).toContainText(
    /Mostrando 1.5 de 6 eventos/,
  );
  await page.getByTestId("program-history-next").click();
  await expect(page.getByTestId("program-history-event")).toHaveCount(1);
  await expect(page.getByTestId("program-history")).toContainText("Programa creado");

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
  expect(storage.keys.some((key) => key.toLowerCase().includes("program"))).toBe(false);
  expect(storage.values).not.toContain("Programa Control postural");
  expect(storage.values).not.toContain("Control postural semanal con seguimiento");
});

test("groups, moves, drags, removes and rejects capacity/failed moves of actual attendances", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));
  await signIn(page, "professional");
  await openProgramsNav(page);
  await openProgramsPatient(page, "Camila Muñoz");

  await expect(page.getByTestId("program-board")).toBeVisible();
  await expect(page.locator('[data-testid^="program-attendance-"]')).toHaveCount(6);
  const unassigned = page.getByTestId("program-lane-unassigned");
  await expect(unassigned.getByTestId("program-attendance-att-central-002-4")).toBeVisible();
  const lumbarLane = page.getByTestId("program-lane-prog-central-002-lumbar");
  await expect(lumbarLane.getByTestId("program-attendance-att-central-002-1")).toBeVisible();
  await expect(lumbarLane).toContainText("4 de 6 completadas · 2 restantes");
  await expect(
    page.getByTestId("program-card-counts-prog-central-002-lumbar"),
  ).toContainText("4 completadas · 2 restantes · 6 planificadas");
  const respLane = page.getByTestId("program-lane-prog-central-002-resp");
  await expect(respLane.getByTestId("program-attendance-att-central-002-5")).toBeVisible();

  await expect(page.getByTestId("program-attendance-att-central-002-1")).toContainText(
    "Sesión lumbar 1 (corregida)",
  );
  await expect(page.getByTestId("program-attendance-att-central-002-1")).toContainText(
    "$48.000",
  );
  await expect(page.getByTestId("program-attendance-att-central-002-1")).toContainText(
    "Tomás Pérez",
  );

  await page.locator("#program-move-att-central-002-4").selectOption("prog-central-002-resp");
  await expect(page.getByTestId("operation-toast-message")).toContainText(
    'Atención "Sesión deportiva 1" asignada a "Programa Rehabilitación respiratoria".',
  );
  await expect(respLane.getByTestId("program-attendance-att-central-002-4")).toBeVisible();
  await expect(unassigned.locator('[data-testid^="program-attendance-"]')).toHaveCount(0);
  await expect(
    page.getByTestId("program-card-counts-prog-central-002-resp"),
  ).toContainText("2 completadas · 1 restantes · 3 planificadas");
  await expect(page.getByTestId("program-attendance-att-central-002-4")).toContainText(
    "Sesión deportiva 1",
  );
  await expect(page.getByTestId("program-attendance-att-central-002-4")).toContainText(
    "$35.000",
  );
  await expect(page.getByTestId("program-attendance-att-central-002-4")).toContainText(
    "Programa actual: Programa Rehabilitación respiratoria",
  );

  await page.locator("#program-move-att-central-002-4").selectOption("prog-central-002-lumbar");
  await expect(page.getByTestId("operation-toast-message")).toContainText(
    'movida a "Programa Rehabilitación lumbar"',
  );
  await expect(lumbarLane.getByTestId("program-attendance-att-central-002-4")).toBeVisible();
  await expect(
    page.getByTestId("program-card-counts-prog-central-002-lumbar"),
  ).toContainText("5 completadas · 1 restantes · 6 planificadas");
  await expect(
    page.getByTestId("program-card-counts-prog-central-002-resp"),
  ).toContainText("1 completadas · 2 restantes · 3 planificadas");

  await dragAttendanceToLane(
    page,
    "program-drag-att-central-002-4",
    "program-lane-unassigned",
  );
  await expect(page.getByTestId("operation-toast-message")).toContainText(
    'Atención "Sesión deportiva 1" quitada de "Programa Rehabilitación lumbar" y enviada a Sin programa.',
  );
  await expect(unassigned.getByTestId("program-attendance-att-central-002-4")).toBeVisible();
  await expect(
    page.getByTestId("program-card-counts-prog-central-002-lumbar"),
  ).toContainText("4 completadas · 2 restantes · 6 planificadas");

  await page.getByTestId("programs-create").click();
  await page.locator("#programs-create-name").fill("Programa breve");
  await page.locator("#programs-create-objective").fill("Capacidad de una sesión");
  await page.locator("#programs-create-count").fill("1");
  await page.locator("#programs-create-location").selectOption("clinic");
  await page.getByTestId("programs-create-save").click();
  await acceptAck(page, 'Programa "Programa breve" creado con 1 sesiones planificadas.');
  const shortCard = page
    .getByTestId("program-card")
    .filter({ hasText: "Programa breve" });
  const shortId = await shortCard.getAttribute("data-program-id");
  expect(shortId).toBeTruthy();

  await page.locator("#program-move-att-central-002-4").selectOption(shortId ?? "");
  await expect(page.getByTestId("operation-toast-message")).toContainText(
    'asignada a "Programa breve"',
  );
  await expect(page.getByTestId(`program-card-counts-${shortId}`)).toContainText(
    "1 completadas · 0 restantes · 1 planificadas",
  );

  await page.locator("#program-move-att-central-002-5").selectOption(shortId ?? "");
  await acceptAck(page, "Capacidad completa");
  await expect(respLane.getByTestId("program-attendance-att-central-002-5")).toBeVisible();
  await expect(page.getByTestId(`program-card-counts-${shortId}`)).toContainText(
    "1 completadas · 0 restantes · 1 planificadas",
  );

  await page.getByTestId("programs-simulate-move-failure").check();
  await page.locator("#program-move-att-central-002-4").selectOption("unassigned");
  await acceptAck(page, "Movimiento rechazado");
  await expect(page.getByTestId("operation-ack")).toHaveCount(0);
  await expect(
    page
      .getByTestId(`program-lane-${shortId}`)
      .getByTestId("program-attendance-att-central-002-4"),
  ).toBeVisible();
  await expect(page.getByTestId(`program-card-counts-${shortId}`)).toContainText(
    "1 completadas · 0 restantes · 1 planificadas",
  );
  await page.getByTestId("programs-simulate-move-failure").uncheck();

  await page.locator("#program-move-att-central-002-4").selectOption("unassigned");
  await expect(page.getByTestId("operation-toast-message")).toContainText(
    'quitada de "Programa breve" y enviada a Sin programa',
  );
  await expect(unassigned.getByTestId("program-attendance-att-central-002-4")).toBeVisible();
  await expect(page.getByTestId(`program-card-counts-${shortId}`)).toContainText(
    "0 completadas · 1 restantes · 1 planificadas",
  );

  await openClinicalNav(page);
  await openClinicalPatientFromList(page, "Camila Muñoz");
  await expect(page.getByTestId("clinical-attendance-count")).toContainText(
    "Atenciones completadas: 6",
  );
  const clinicalRow = page.locator(
    '[data-testid="clinical-attendance-row"][data-attendance-id="att-central-002-4"]',
  );
  await clinicalRow.locator('[data-testid^="clinical-attendance-toggle-"]').click();
  await expect(clinicalRow).toContainText("Sesión deportiva 1");
  await expect(clinicalRow).toContainText("Total registrado: $35.000");
  await expect(clinicalRow).toContainText("Kinesiología deportiva");
});

test("demonstrates lifecycle transitions, capacity refusal, cancelled history and denied access", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));
  await signIn(page, "professional");
  await openProgramsNav(page);
  await openProgramsPatient(page, "Camila Muñoz");

  const respCard = page
    .getByTestId("program-card")
    .filter({ hasText: "Programa Rehabilitación respiratoria" });
  await respCard.locator('[data-testid^="program-select-"]').click();
  await expect(page.getByTestId("program-detail")).toContainText(
    "Programa Rehabilitación respiratoria",
  );
  await expect(page.getByTestId("program-detail-status")).toHaveText("Activo");

  await page.getByTestId("program-status-pause").click();
  await expect(page.getByTestId("operation-toast-message")).toContainText("Programa pausado");
  await expect(page.getByTestId("program-detail-status")).toHaveText("En pausa");
  await expect(page.getByTestId("program-status-resume")).toBeVisible();
  await page.getByTestId("program-status-resume").click();
  await expect(page.getByTestId("operation-toast-message")).toContainText("Programa reanudado");
  await expect(page.getByTestId("program-detail-status")).toHaveText("Activo");

  await page.getByTestId("program-status-complete").click();
  const completeModal = page.getByRole("dialog");
  await expect(completeModal).toBeVisible();
  await expect(completeModal).toContainText("2 sesión(es) planificada(s) restante(s)");
  await page.getByTestId("program-status-confirm").click();
  await expect(page.getByTestId("operation-toast-message")).toContainText(
    "Programa completado con 2 sesión(es) planificada(s) restante(s).",
  );
  await expect(page.getByTestId("program-detail-status")).toHaveText("Completado");
  await expect(page.getByTestId("program-readonly")).toContainText("reábralo");
  await expect(page.getByTestId("program-status-reopen")).toBeVisible();

  await page.getByTestId("program-status-reopen").click();
  await expect(page.getByTestId("operation-toast-message")).toContainText("Programa reabierto");
  await expect(page.getByTestId("program-detail-status")).toHaveText("Activo");

  await page.getByTestId("program-status-cancel").click();
  await expect(page.getByRole("dialog")).toContainText("Cancelar programa");
  await page.getByTestId("program-status-confirm").click();
  await expect(page.getByTestId("operation-toast-message")).toContainText("Programa cancelado");
  await expect(page.getByTestId("program-detail-status")).toHaveText("Cancelado");
  await expect(page.getByTestId("program-status-reopen")).toHaveCount(0);
  await expect(page.getByTestId("program-readonly")).toContainText(
    "no admite edición ni reapertura",
  );
  await expect(page.getByTestId("program-history")).toContainText("Programa cancelado");

  const lumbarCard = page
    .getByTestId("program-card")
    .filter({ hasText: "Programa Rehabilitación lumbar" });
  await lumbarCard.locator('[data-testid^="program-select-"]').click();
  await expect(page.getByTestId("program-detail")).toContainText(
    "Programa Rehabilitación lumbar",
  );
  await expect(page.getByTestId("program-history-event")).toHaveCount(5);
  await expect(page.getByTestId("program-history-status")).toContainText(
    /Mostrando 1.5 de 6 eventos/,
  );
  await page.getByTestId("program-history-next").click();
  await expect(page.getByTestId("program-history-event")).toHaveCount(1);
  await expect(page.getByTestId("program-history")).toContainText("Programa creado");

  await page.getByTestId("program-capacity-edit").click();
  await page.locator("#program-capacity-input").fill("2");
  await page.getByTestId("program-capacity-save").click();
  await expect(page.getByTestId("program-capacity-error")).toContainText(
    "No es posible reducir las sesiones planificadas a 2",
  );
  await expect(page.getByTestId("program-capacity-error")).toContainText(
    "4 atención(es) completada(s)",
  );
  await expect(page.getByTestId("program-detail-counts")).toContainText(
    "4 completadas de 6 planificadas · 2 restantes",
  );
  await expect(
    page.getByTestId("program-card-counts-prog-central-002-lumbar"),
  ).toContainText("4 completadas · 2 restantes · 6 planificadas");

  await page.locator("#program-capacity-input").fill("7");
  await page.getByTestId("program-capacity-save").click();
  await acceptAck(page, "Capacidad ampliada a 7 sesiones planificadas.");
  await expect(page.getByTestId("program-detail-counts")).toContainText(
    "4 completadas de 7 planificadas · 3 restantes",
  );
  await expect(page.locator("[data-session-number]")).toHaveCount(7);

  await page.getByTestId("programs-back-to-list").click();
  await openProgramsPatient(page, "Valentina Cruz");
  await expect(page.getByTestId("program-card")).toHaveCount(1);
  await expect(page.getByTestId("program-detail-status")).toHaveText("Cancelado");
  await expect(page.getByTestId("program-readonly")).toContainText(
    "no admite edición ni reapertura",
  );
  await expect(page.getByTestId("program-status-reopen")).toHaveCount(0);
  const cancelledLane = page.getByTestId("program-lane-prog-central-006-cervical");
  await expect(
    cancelledLane.getByTestId("program-attendance-att-central-006-2"),
  ).toBeVisible();
  await page.locator("#program-move-att-central-006-2").selectOption("unassigned");
  await acceptAck(page, "No se puede modificar la pertenencia del programa");
  await expect(
    cancelledLane.getByTestId("program-attendance-att-central-006-2"),
  ).toBeVisible();

  await page.getByTestId("programs-back-to-list").click();
  await expect(page.getByTestId("programs-qa-probe")).toBeVisible();
  await page.getByTestId("programs-access-probe").click();
  await expect(page.getByTestId("programs-access-probe-result")).toContainText(
    "No tiene acceso a la ficha",
  );
});

test("connects new F-005 attendance to grouping without duplicating clinical records", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));
  await signIn(page, "professional");
  await openClinicalNav(page);
  await openClinicalPatientFromList(page, "Camila Muñoz");
  await expect(page.getByTestId("clinical-attendance-count")).toContainText(
    "Atenciones completadas: 6",
  );

  await page.getByTestId("clinical-attendance-new").click();
  await page.locator("#clinical-attendance-location").selectOption("clinic");
  await page.locator("#clinical-attendance-description").fill("Sesión nueva para agrupar");
  await page.locator("#clinical-attendance-internal").fill("Nota interna nueva agrupable");
  await page.locator("#clinical-attendance-visible").fill("Nota visible nueva");
  await page.locator("#clinical-attendance-instructions").fill("Indicaciones nuevas");
  await page.locator("#clinical-attendance-program").fill("Programa Rehabilitación lumbar");
  const treatmentInput = page.locator("#clinical-attendance-treatments-input");
  await treatmentInput.fill("lumbar");
  await treatmentInput.press("Enter");
  await expect(page.getByTestId("clinical-attendance-item-tr-lumbar")).toBeVisible();
  await page.getByTestId("clinical-attendance-save").click();
  await acceptAck(page, "Atención completada registrada");
  await expect(page.getByTestId("clinical-attendance-count")).toContainText(
    "Atenciones completadas: 7",
  );

  await page.getByTestId("clinical-open-programs").click();
  await expect(page.getByTestId("patient-detail")).toBeVisible();
  await expect(page.getByTestId("programs-record")).toBeVisible();
  await expect(page.getByTestId("patient-detail-name")).toHaveText("Camila Muñoz");
  await expect(page.locator('[data-testid^="program-attendance-"]')).toHaveCount(7);
  const newCard = page
    .locator('[data-testid^="program-attendance-"]')
    .filter({ hasText: "Sesión nueva para agrupar" });
  await expect(newCard).toHaveCount(1);
  const attendanceId = await newCard.getAttribute("data-attendance-id");
  expect(attendanceId).toBeTruthy();
  await expect(newCard).toContainText("$30.000");
  await expect(newCard).toContainText("Tomás Pérez");
  await expect(
    page.getByTestId("program-lane-unassigned").getByTestId(`program-attendance-${attendanceId}`),
  ).toBeVisible();

  await page.locator(`#program-move-${attendanceId}`).selectOption("prog-central-002-lumbar");
  await expect(page.getByTestId("operation-toast-message")).toContainText(
    'asignada a "Programa Rehabilitación lumbar"',
  );
  await expect(
    page
      .getByTestId("program-lane-prog-central-002-lumbar")
      .getByTestId(`program-attendance-${attendanceId}`),
  ).toBeVisible();
  await expect(
    page.getByTestId("program-card-counts-prog-central-002-lumbar"),
  ).toContainText("5 completadas · 1 restantes · 6 planificadas");

  await page.getByRole("tab", { name: "Atenciones" }).click();
  await expect(page.getByTestId("clinical-record")).toBeVisible();
  await expect(page.getByTestId("clinical-attendance-count")).toContainText(
    "Atenciones completadas: 7",
  );
  const newRow = page
    .getByTestId("clinical-attendance-row")
    .filter({ hasText: "Sesión nueva para agrupar" });
  await expect(newRow).toHaveCount(1);
  await newRow.locator('[data-testid^="clinical-attendance-toggle-"]').click();
  await expect(newRow).toContainText("Nota interna nueva agrupable");
  await expect(newRow).toContainText("Total registrado: $30.000");
});

test("cached Programas reloads after clinical attendance create/correction while preserving filter and draft", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));
  await signIn(page, "professional");
  await openProgramsNav(page);
  await openProgramsPatient(page, "Camila Muñoz");
  await expect(page.locator('[data-testid^="program-attendance-"]')).toHaveCount(6);

  await page.locator("#programs-search").fill("lumbar");
  await expect(page.getByTestId("program-card")).toHaveCount(1);
  await page.getByTestId("programs-create").click();
  await page.locator("#programs-create-name").fill("Borrador filtro conservado");
  await expect(page.getByTestId("program-attendance-att-central-002-4")).toBeVisible();

  await page.getByRole("tab", { name: "Atenciones" }).click();
  await expect(page.getByTestId("clinical-record")).toBeVisible();
  await page.getByTestId("clinical-attendance-new").click();
  const form = page.getByTestId("clinical-attendance-form");
  await page.locator("#clinical-attendance-location").selectOption("clinic");
  await page.locator("#clinical-attendance-description").fill("Sesión fresca desde Atenciones");
  await page.locator("#clinical-attendance-internal").fill("Nota interna fresca");
  await page.locator("#clinical-attendance-visible").fill("Nota visible fresca");
  await page.locator("#clinical-attendance-instructions").fill("Indicaciones frescas");
  const treatmentInput = page.locator("#clinical-attendance-treatments-input");
  await treatmentInput.fill("lumbar");
  await treatmentInput.press("Enter");
  await expect(page.getByTestId("clinical-attendance-item-tr-lumbar")).toBeVisible();

  // Failure preserves the draft and leaves cached Programas untouched.
  await page.getByTestId("clinical-attendance-simulate-failure").check();
  await page.getByTestId("clinical-attendance-save").click();
  await expect(page.getByTestId("clinical-attendance-error")).toContainText(
    "No se pudo guardar la atención",
  );
  await expect(form).toBeVisible();
  await expect(page.locator("#clinical-attendance-description")).toHaveValue(
    "Sesión fresca desde Atenciones",
  );
  await expect(page.getByTestId("clinical-attendance-count")).toContainText(
    "Atenciones completadas: 6",
  );
  await page.getByTestId("clinical-attendance-simulate-failure").uncheck();
  await page.getByTestId("clinical-attendance-save").click();
  await acceptAck(page, "Atención completada registrada");
  await expect(page.getByTestId("clinical-attendance-count")).toContainText(
    "Atenciones completadas: 7",
  );

  await page.getByRole("tab", { name: "Programas" }).click();
  await expect(page.getByTestId("programs-record")).toBeVisible();
  await expect(page.locator("#programs-search")).toHaveValue("lumbar");
  await expect(page.getByTestId("program-card")).toHaveCount(1);
  await expect(page.locator("#programs-create-name")).toHaveValue("Borrador filtro conservado");
  await expect(page.locator('[data-testid^="program-attendance-"]')).toHaveCount(7);
  await expect(
    page.locator('[data-testid^="program-attendance-"]').filter({
      hasText: "Sesión fresca desde Atenciones",
    }),
  ).toHaveCount(1);
  await expect(
    page
      .getByTestId("program-lane-unassigned")
      .getByText("Sesión fresca desde Atenciones"),
  ).toBeVisible();

  await page.getByRole("tab", { name: "Atenciones" }).click();
  const freshRow = page
    .getByTestId("clinical-attendance-row")
    .filter({ hasText: "Sesión fresca desde Atenciones" });
  await expect(freshRow).toHaveCount(1);
  await freshRow.locator('[data-testid^="clinical-attendance-toggle-"]').click();
  await freshRow.locator('[data-testid^="clinical-attendance-correct-"]').click();
  await expect(page.getByRole("dialog", { name: "Corregir atención con motivo" })).toBeVisible();
  await expect(page.getByTestId("clinical-correction-form")).toBeVisible();
  await page.locator("#clinical-correction-reason").fill("Actualizar descripción fresca");
  await page.locator("#clinical-correction-description").fill("Sesión fresca corregida");
  await page.getByTestId("clinical-correction-save").click();
  await acceptAck(page, "Corrección registrada");

  await page.getByRole("tab", { name: "Programas" }).click();
  await expect(page.getByTestId("programs-record")).toBeVisible();
  await expect(page.locator("#programs-search")).toHaveValue("lumbar");
  await expect(page.locator("#programs-create-name")).toHaveValue("Borrador filtro conservado");
  await expect(
    page.locator('[data-testid^="program-attendance-"]').filter({
      hasText: "Sesión fresca corregida",
    }),
  ).toHaveCount(1);
  await expect(
    page.locator('[data-testid^="program-attendance-"]').filter({
      hasText: "Sesión fresca desde Atenciones",
    }),
  ).toHaveCount(0);
});
