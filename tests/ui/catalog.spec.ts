import { expect, test, type Page } from "@playwright/test";
import type { MockSession } from "../../resources/js/Features/Shared/identity";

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

async function completeSetup(page: Page, name: string): Promise<void> {
  await expect(page.getByTestId("setup-title")).toBeVisible();
  await page.getByTestId("setup-continue").click();
  await page.locator("#identity-name").fill(name);
  await page.getByTestId("settings-save").click();
  await acceptAck(page, "Identidad aplicada");
  await page.getByTestId("setup-finish").click();
}

async function openSection(page: Page, section: "team" | "services" | "settings"): Promise<void> {
  const navId = section === "settings" ? "practice_settings" : section;
  const panelId = section === "settings" ? "practice-settings-panel" : `${section}-panel`;
  await page.getByTestId(`nav-${navId}`).click();
  await expect(page.getByTestId(panelId)).toBeVisible();
  if (section === "settings") {
    // The recycle bin lives in Administrador > Papelera.
    await expect(page.getByTestId("nav-practice_settings")).toContainText("Administrador");
    await page.getByRole("tab", { name: "Papelera" }).click();
    await expect(page.getByTestId("admin-recycle-bin")).toBeVisible();
  }
}

function teamRow(page: Page, text: string) {
  return page.getByTestId("team-row").filter({ hasText: text });
}

function serviceRow(page: Page, text: string) {
  return page.getByTestId("service-row").filter({ hasText: text });
}

async function signOutViaMenu(page: Page): Promise<void> {
  await page.getByTestId("user-menu-trigger").click();
  await expect(page.getByTestId("user-menu-panel")).toBeVisible();
  await page.getByTestId("session-signout").click();
}

async function createProfessional(page: Page, name: string, email: string): Promise<void> {
  await page.getByTestId("team-create").click();
  await page.locator("#team-name").fill(name);
  await page.locator("#team-email").fill(email);
  await page.getByTestId("team-save").click();
  await acceptAck(page, "creado");
}

async function deleteProfessionalByName(page: Page, name: string): Promise<void> {
  await page.locator("#team-search").fill(name);
  const row = teamRow(page, name);
  await expect(row).toBeVisible();
  await row.getByTestId("team-delete").click();
  await page.getByTestId("team-confirm").click();
  await acceptAck(page, "papelera");
  await expect(teamRow(page, name)).toHaveCount(0);
  await page.locator("#team-search").fill("");
}

async function pickAutocomplete(
  page: Page,
  autocompleteId: string,
  search: string,
  optionValue: string,
): Promise<void> {
  await page.locator(`#${autocompleteId}-input`).fill(search);
  await page.getByTestId(`${autocompleteId}-option-${optionValue}`).click();
}

async function fillMoney(page: Page, id: string, value: string): Promise<void> {
  const field = page.locator(`#${id}`);
  await field.fill(value);
  await field.blur();
}

test("manages professionals with validation, logical deletion, recycle bin and states", async ({
  page,
}) => {
  await signIn(page, "admin");
  await completeSetup(page, "Centro Catálogo Equipo");
  await openSection(page, "team");

  await expect(page.getByTestId("team-row")).toHaveCount(4);
  const tomas = teamRow(page, "Tomás Pérez");
  await expect(tomas.getByTestId("team-referenced")).toHaveCount(0);
  await expect(page.getByText("Referenciado en asignaciones de tratamientos.")).toHaveCount(0);

  // Empty name and invalid email are rejected.
  await page.getByTestId("team-create").click();
  await page.getByTestId("team-save").click();
  await expect(page.getByTestId("team-form-error")).toContainText("Indique el nombre");
  await page.locator("#team-name").fill("Nuevo Profesional");
  await page.locator("#team-email").fill("no-es-correo");
  await page.getByTestId("team-save").click();
  await expect(page.getByTestId("team-form-error")).toContainText("correo");

  await page.locator("#team-email").fill("nuevo.profesional@demo.test");
  await page.getByTestId("team-save").click();
  await acceptAck(page, "creado");
  await expect(teamRow(page, "Nuevo Profesional")).toBeVisible();

  // Search and edit.
  await page.locator("#team-search").fill("Nuevo Profesional");
  await expect(page.getByTestId("team-row")).toHaveCount(1);
  await page.locator("#team-search").fill("sin coincidencias");
  await expect(page.getByTestId("team-empty")).toContainText("Sin resultados");
  await page.locator("#team-search").fill("");
  await expect(page.getByTestId("team-row")).toHaveCount(5);

  await teamRow(page, "Nuevo Profesional").getByTestId("team-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar profesional" })).toBeVisible();
  await page.locator("#team-name").fill("Nuevo Profesional Editado");
  await page.getByTestId("team-save").click();
  await acceptAck(page, "actualizado");
  const edited = teamRow(page, "Nuevo Profesional Editado");
  await expect(edited).toBeVisible();

  // Deactivate/reactivate are direct actions with a brief toast.
  await edited.getByTestId("team-toggle").click();
  await expect(edited.getByTestId("team-status")).toHaveText("Inactivo");
  await expect(page.getByTestId("operation-toast-message")).toContainText("desactivado");
  await edited.getByTestId("team-toggle").click();
  await expect(edited.getByTestId("team-status")).toHaveText("Activo");

  // Logical deletion hides the professional from the ordinary list.
  await edited.getByTestId("team-delete").click();
  await expect(page.getByRole("dialog", { name: "Eliminar profesional" })).toBeVisible();
  await page.getByTestId("team-confirm").click();
  await acceptAck(page, "papelera");
  await expect(teamRow(page, "Nuevo Profesional Editado")).toHaveCount(0);
  await expect(page.getByTestId("team-recycle-list")).toHaveCount(0);
  await expect(page.locator("#team-recycle-search")).toHaveCount(0);

  // Restore from Administrador > Papelera > Profesionales.
  await openSection(page, "settings");
  await expect(page.getByTestId("admin-recycle-bin")).toContainText("Profesionales");
  await page.locator("#team-recycle-search").fill("Nuevo Profesional Editado");
  const recycleRow = page.getByTestId("team-recycle-row").filter({ hasText: "Nuevo Profesional Editado" });
  await expect(recycleRow).toBeVisible();
  await expect(recycleRow.getByTestId("team-recycle-prior")).toContainText("activo");
  await expect(page.locator('[data-testid^="team-purge"]')).toHaveCount(0);

  // Restore returns it with the previous active state.
  await recycleRow.getByTestId("team-recycle-restore").click();
  await page.getByTestId("team-confirm").click();
  await acceptAck(page, "restaurado");
  await expect(page.getByTestId("team-recycle-row").filter({ hasText: "Nuevo Profesional Editado" })).toHaveCount(0);
  await openSection(page, "team");
  await expect(teamRow(page, "Nuevo Profesional Editado").getByTestId("team-status")).toHaveText("Activo");

  // Inactive-before-delete is restored inactive.
  const paula = teamRow(page, "Paula Fuentes");
  await expect(paula.getByTestId("team-status")).toHaveText("Inactivo");
  await paula.getByTestId("team-delete").click();
  await page.getByTestId("team-confirm").click();
  await acceptAck(page, "papelera");
  await openSection(page, "settings");
  await page.locator("#team-recycle-search").fill("Paula Fuentes");
  const paulaRecycle = page.getByTestId("team-recycle-row").filter({ hasText: "Paula Fuentes" });
  await expect(paulaRecycle.getByTestId("team-recycle-prior")).toContainText("inactivo");
  await paulaRecycle.getByTestId("team-recycle-restore").click();
  await page.getByTestId("team-confirm").click();
  await acceptAck(page, "restaurado");
  await openSection(page, "team");
  await expect(teamRow(page, "Paula Fuentes").getByTestId("team-status")).toHaveText("Inactivo");

  // More than five professionals exercise list pagination (5/page).
  await createProfessional(page, "Profesional Pagina Seis", "seis@demo.test");
  await createProfessional(page, "Profesional Pagina Siete", "siete@demo.test");
  await expect(page.getByTestId("team-row")).toHaveCount(5);
  await expect(page.getByTestId("team-page-status")).toContainText("Página 1 de 2");
  await expect(page.getByTestId("team-page-status")).toContainText("7 profesional(es)");
  await expect(page.getByTestId("team-page-prev")).toBeDisabled();
  await expect(page.getByTestId("team-page-prev")).toHaveAttribute(
    "aria-label",
    "Página anterior de profesionales",
  );
  await expect(page.getByTestId("team-page-next")).toBeEnabled();
  await expect(page.getByTestId("team-page-next")).toHaveAttribute(
    "aria-label",
    "Página siguiente de profesionales",
  );
  expect(await page.getByTestId("team-row-name").allTextContents()).toEqual([
    "Camila Rojas",
    "Tomás Pérez",
    "Valentina Soto",
    "Paula Fuentes",
    "Nuevo Profesional Editado",
  ]);

  await page.getByTestId("team-page-next").click();
  await expect(page.getByTestId("team-row")).toHaveCount(2);
  await expect(page.getByTestId("team-page-status")).toContainText("Página 2 de 2");
  await expect(page.getByTestId("team-page-next")).toBeDisabled();
  expect(await page.getByTestId("team-row-name").allTextContents()).toEqual([
    "Profesional Pagina Seis",
    "Profesional Pagina Siete",
  ]);
  await expect(page.getByTestId("team-page-prev")).toBeEnabled();
  await page.getByTestId("team-page-prev").click();
  await expect(page.getByTestId("team-row")).toHaveCount(5);
  await expect(page.getByTestId("team-page-status")).toContainText("Página 1 de 2");
  await expect(page.getByTestId("team-page-prev")).toBeDisabled();
  await expect(page.getByTestId("team-page-next")).toBeEnabled();

  // Search spans all non-deleted rows before slicing and resets to page 1.
  await page.getByTestId("team-page-next").click();
  await expect(page.getByTestId("team-page-status")).toContainText("Página 2 de 2");
  await page.locator("#team-search").fill("Profesional Pagina Siete");
  await expect(page.getByTestId("team-row")).toHaveCount(1);
  await expect(page.getByTestId("team-page-status")).toHaveCount(0);
  await expect(page.getByTestId("team-page-next")).toHaveCount(0);
  await page.locator("#team-search").fill("siete@demo.test");
  await expect(page.getByTestId("team-row")).toHaveCount(1);
  await page.locator("#team-search").fill("sin coincidencias");
  await expect(page.getByTestId("team-empty")).toContainText("Sin resultados");
  await expect(page.getByTestId("team-page-status")).toHaveCount(0);
  await page.locator("#team-search").fill("");
  await expect(page.getByTestId("team-row")).toHaveCount(5);
  await expect(page.getByTestId("team-page-status")).toContainText("Página 1 de 2");

  // Removing the last page rows clamps back to a valid page (no dead page).
  await page.getByTestId("team-page-next").click();
  await expect(page.getByTestId("team-row")).toHaveCount(2);
  await teamRow(page, "Profesional Pagina Siete").getByTestId("team-delete").click();
  await page.getByTestId("team-confirm").click();
  await acceptAck(page, "papelera");
  await expect(page.getByTestId("team-row")).toHaveCount(1);
  await expect(page.getByTestId("team-page-status")).toContainText("Página 2 de 2");
  await teamRow(page, "Profesional Pagina Seis").getByTestId("team-delete").click();
  await page.getByTestId("team-confirm").click();
  await acceptAck(page, "papelera");
  await expect(page.getByTestId("team-row")).toHaveCount(5);
  await expect(page.getByTestId("team-page-status")).toHaveCount(0);
  await expect(page.getByTestId("team-page-next")).toHaveCount(0);

  // Fill the recycle bin beyond one page.
  for (const name of [
    "Camila Rojas",
    "Valentina Soto",
    "Paula Fuentes",
    "Nuevo Profesional Editado",
  ]) {
    await deleteProfessionalByName(page, name);
  }

  await openSection(page, "settings");
  await expect(page.getByTestId("admin-recycle-bin")).toBeVisible();
  await expect(page.getByTestId("team-recycle-list")).toBeVisible();
  await expect(page.getByTestId("team-recycle-row")).toHaveCount(5);
  await expect(page.getByTestId("team-recycle-page")).toContainText("Página 1 de 2");
  await expect(page.getByTestId("team-recycle-prev")).toBeDisabled();
  await page.getByTestId("team-recycle-next").click();
  await expect(page.getByTestId("team-recycle-row")).toHaveCount(1);
  await expect(page.getByTestId("team-recycle-page")).toContainText("Página 2 de 2");
  await expect(page.getByTestId("team-recycle-prev")).toBeEnabled();
  await page.getByTestId("team-recycle-prev").click();
  await expect(page.getByTestId("team-recycle-row")).toHaveCount(5);
  await expect(page.getByTestId("team-recycle-page")).toContainText("Página 1 de 2");
  await expect(page.getByTestId("team-recycle-prev")).toBeDisabled();
  await expect(page.getByTestId("team-recycle-next")).toBeEnabled();

  // Recycle search resets page and can find a later-page row.
  await page.getByTestId("team-recycle-next").click();
  await expect(page.getByTestId("team-recycle-row")).toHaveCount(1);
  await page.locator("#team-recycle-search").fill("Profesional Pagina Siete");
  await expect(page.getByTestId("team-recycle-row")).toHaveCount(1);
  await expect(page.getByTestId("team-recycle-page")).toContainText("Página 1 de 1");
  await page.locator("#team-recycle-search").fill("");
  await expect(page.getByTestId("team-recycle-row")).toHaveCount(5);
  await page.getByTestId("team-recycle-next").click();
  await expect(page.getByTestId("team-recycle-row")).toHaveCount(1);

  // Restoring the only last-page row clamps the recycle page.
  await page.getByTestId("team-recycle-row").getByTestId("team-recycle-restore").click();
  await page.getByTestId("team-confirm").click();
  await acceptAck(page, "restaurado");
  await expect(page.getByTestId("team-recycle-row")).toHaveCount(5);
  await expect(page.getByTestId("team-recycle-page")).toContainText("Página 1 de 1");
  await expect(page.getByTestId("team-recycle-next")).toBeDisabled();

  // Referenced professional can be deleted; links remain in services.
  await openSection(page, "team");
  await tomas.getByTestId("team-delete").click();
  await page.getByTestId("team-confirm").click();
  await acceptAck(page, "papelera");
  await expect(teamRow(page, "Tomás Pérez")).toHaveCount(0);
  await openSection(page, "services");
  await serviceRow(page, "Rehabilitación lumbar").getByTestId("svc-edit").click();
  const deletedChip = page.getByTestId("svc-assign-clinic-chip-pro-tomas");
  await expect(deletedChip).toContainText("Eliminado");
  await expect(page.getByTestId("svc-assign-clinic-remove-pro-tomas")).toHaveCount(0);
  await page.getByTestId("svc-cancel").click();

  // Direct adapter probe rejects new assignment to the deleted professional and
  // confirms the historical assignment was preserved.
  await page.getByTestId("qa-catalog-probe").click();
  const probe = page.getByTestId("qa-catalog-probe-result");
  await expect(probe).toContainText("Asignación: rechazada");
  await expect(probe).toContainText("Histórica conservada: sí");
  await expect(probe).toContainText("eliminado");

  const forced = page.locator("#preview-forced-state");
  await openSection(page, "team");
  await forced.selectOption("loading");
  await expect(page.getByTestId("team-loading")).toBeVisible();
  await forced.selectOption("error");
  await expect(page.getByTestId("team-error")).toBeVisible();
  await page.getByTestId("team-retry").click();
  await expect(page.getByTestId("team-row").first()).toBeVisible();
  await forced.selectOption("forbidden");
  await expect(page.getByTestId("team-forbidden")).toBeVisible();
  await page.getByTestId("team-retry").click();
  await expect(page.getByTestId("team-row").first()).toBeVisible();
});

test("manages treatments with search, pagination, money, autocomplete and disclosures", async ({
  page,
}) => {
  // F-002-C01 authorizes a bounded per-test deadline for this long scenario.
  test.setTimeout(45_000);
  await signIn(page, "admin");
  await completeSetup(page, "Centro Catálogo Tratamientos");
  await openSection(page, "services");

  // Six fixtures => five per page.
  await expect(page.getByTestId("service-row")).toHaveCount(5);
  await expect(page.getByTestId("svc-page-status")).toContainText("Página 1 de 2");
  await expect(page.getByTestId("svc-page-prev")).toBeDisabled();
  await page.getByTestId("svc-page-next").click();
  await expect(page.getByTestId("service-row")).toHaveCount(1);
  await expect(page.getByTestId("svc-page-status")).toContainText("Página 2 de 2");
  await expect(page.getByTestId("svc-page-next")).toBeDisabled();

  // Search spans the whole collection and resets the page.
  await page.locator("#svc-search").fill("Rehabilitación respiratoria");
  await expect(page.getByTestId("service-row")).toHaveCount(1);
  await expect(page.getByTestId("svc-page-status")).toContainText("Página 1 de 1");
  await page.locator("#svc-search").fill("sin coincidencias");
  await expect(page.getByTestId("svc-empty")).toContainText("Sin resultados");
  await page.locator("#svc-search").fill("");

  // Sort applies across the collection.
  await page.locator("#svc-sort").selectOption("name-desc");
  await expect(page.getByTestId("service-row").first().getByTestId("service-row-name")).toContainText(
    "Rehabilitación respiratoria",
  );
  await page.locator("#svc-sort").selectOption("name-asc");

  await page.getByTestId("svc-create").click();
  await expect(page.getByRole("dialog", { name: "Nuevo tratamiento" })).toBeVisible();
  await expect(page.getByTestId("svc-editor")).toBeVisible();
  await page.getByTestId("svc-save").click();
  await expect(page.getByTestId("svc-form-error")).toContainText("Indique el nombre");

  await page.locator("#svc-name").fill("Terapia de prueba");
  await page.locator("#svc-description").fill("Tratamiento de prueba.");
  await page.getByTestId("svc-clinic-enabled").click();
  await page.locator("#svc-clinic-duration").fill("0");

  // Money field rejects invalid/negative values and formats zero.
  await fillMoney(page, "svc-clinic-price", "abc");
  await expect(page.getByTestId("svc-clinic-price-error")).toBeVisible();
  await expect(page.locator("#svc-clinic-price")).toHaveValue("abc");
  await expect(page.locator("#svc-clinic-price")).not.toHaveValue("$0");
  await fillMoney(page, "svc-clinic-price", "-5");
  await expect(page.getByTestId("svc-clinic-price-error")).toBeVisible();
  await expect(page.locator("#svc-clinic-price")).toHaveValue("-5");
  await fillMoney(page, "svc-clinic-price", "$0");
  await expect(page.getByTestId("svc-clinic-price-error")).toHaveCount(0);
  await expect(page.locator("#svc-clinic-price")).toHaveValue("$0");
  await fillMoney(page, "svc-clinic-price", "$20.000");

  await page.getByTestId("svc-save").click();
  await expect(page.getByTestId("svc-form-error")).toContainText("Consulta deben ser un entero positivo");

  await page.locator("#svc-clinic-duration").fill("40");
  await page.getByTestId("svc-home-enabled").click();
  await page.locator("#svc-home-duration").fill("0");
  await fillMoney(page, "svc-home-price", "$45.000");
  await page.getByTestId("svc-save").click();
  await expect(page.getByTestId("svc-form-error")).toContainText("Domicilio deben ser un entero positivo");

  await page.locator("#svc-home-duration").fill("70");
  await pickAutocomplete(page, "svc-assign-clinic", "Tomás", "pro-tomas");
  await expect(page.getByTestId("svc-assign-clinic-chip-pro-tomas")).toBeVisible();
  await pickAutocomplete(page, "svc-assign-home", "Valentina", "pro-valentina");
  await expect(page.getByTestId("svc-assign-home-chip-pro-valentina")).toBeVisible();
  await page.getByTestId("svc-save").click();
  await acceptAck(page, "creado");

  await page.locator("#svc-search").fill("Terapia de prueba");
  const created = serviceRow(page, "Terapia de prueba");
  await expect(created).toBeVisible();
  const createdId = await created.getAttribute("data-treatment-id");
  expect(createdId).toBeTruthy();
  await expect(created.getByTestId("service-clinic-state")).toContainText("Consulta · 40 min");
  await expect(created.getByTestId("service-clinic-state")).toContainText("$20.000");
  await expect(created.getByTestId("service-home-state")).toContainText("Domicilio · 70 min");
  await expect(created.getByTestId("service-home-state")).toContainText("$45.000");
  await expect(created.getByTestId("service-eligible-counts")).toContainText("Consulta 1");
  await expect(created.getByTestId("service-eligible-counts")).toContainText("Domicilio 1");
  await page.locator("#svc-search").fill("");

  // Invalid money cannot be silently saved over the previous valid amount.
  await page.locator("#svc-search").fill("Terapia de prueba");
  await created.getByTestId("svc-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar tratamiento" })).toBeVisible();
  await fillMoney(page, "svc-clinic-price", "abc");
  await page.getByTestId("svc-save").click();
  await expect(page.getByTestId("svc-editor")).toBeVisible();
  await expect(page.getByTestId("svc-form-error")).toContainText("Corrija los montos");
  await expect(created.getByTestId("service-clinic-state")).toContainText("$20.000");
  await fillMoney(page, "svc-clinic-price", "$21.000");
  await page.getByTestId("svc-save").click();
  await acceptAck(page, "actualizado");
  await expect(page.getByTestId("svc-editor")).toHaveCount(0);
  await expect(created.getByTestId("service-clinic-state")).toContainText("$21.000");

  // Duplicate treatment names are rejected.
  await page.getByTestId("svc-create").click();
  await page.locator("#svc-name").fill("Terapia de prueba");
  await page.getByTestId("svc-save").click();
  await expect(page.getByTestId("svc-form-error")).toContainText("Ya existe un tratamiento");
  await page.getByTestId("svc-cancel").click();
  await page.locator("#svc-search").fill("Terapia de prueba");

  // Disable Consulta: saved assignment remains visible, eligibility drops to 0.
  await created.getByTestId("svc-edit").click();
  await page.getByTestId("svc-clinic-enabled").click();
  await page.getByTestId("svc-save").click();
  await acceptAck(page, "actualizado");
  await expect(created.getByTestId("service-clinic-state")).toHaveText("Consulta deshabilitada");
  await expect(created.getByTestId("service-eligible-counts")).toContainText("Consulta 0");
  await expect(created.getByTestId("service-eligible-counts")).toContainText("Domicilio 1");
  await page.locator("#quote-treatment").selectOption(createdId!);
  await expect(page.locator('#quote-variant option[value="clinic"]')).toHaveCount(0);
  await expect(page.locator('#quote-variant option[value="home"]')).toHaveCount(1);

  await created.getByTestId("svc-edit").click();
  await expect(page.getByTestId("svc-assign-clinic-chip-pro-tomas")).toContainText("Tomás Pérez");
  await expect(page.getByTestId("svc-assign-clinic-remove-pro-tomas")).toHaveCount(0);
  await page.getByTestId("svc-clinic-enabled").click();
  await expect(page.getByTestId("svc-assign-clinic-remove-pro-tomas")).toBeVisible();
  await page.getByTestId("svc-assign-clinic-remove-pro-tomas").click();
  await expect(page.getByTestId("svc-assign-clinic-chip-pro-tomas")).toHaveCount(0);
  await pickAutocomplete(page, "svc-assign-clinic", "Tomás", "pro-tomas");
  await page.getByTestId("svc-save").click();
  await acceptAck(page, "actualizado");
  await expect(created.getByTestId("service-clinic-state")).toContainText("Consulta · 40 min");
  await expect(created.getByTestId("service-eligible-counts")).toContainText("Consulta 1");

  // Money validation on sector surcharge.
  await page.getByTestId("coverage-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar cobertura a domicilio" })).toBeVisible();
  await fillMoney(page, "svc-sector-surcharge-0", "-1");
  await expect(page.getByTestId("svc-sector-surcharge-0-error")).toBeVisible();
  await page.getByTestId("coverage-save").click();
  await expect(page.getByTestId("coverage-error")).toContainText("Corrija los recargos");
  await expect(page.getByTestId("operation-ack")).toHaveCount(0);
  await fillMoney(page, "svc-sector-surcharge-0", "$0");
  await expect(page.getByTestId("svc-sector-surcharge-0-error")).toHaveCount(0);
  await page.getByTestId("coverage-save").click();
  await acceptAck(page, "Cobertura a domicilio guardada");

  // Deactivation is direct and records are never deleted.
  await created.getByTestId("svc-toggle").click();
  await expect(page.getByTestId("operation-toast-message")).toContainText("desactivado");
  await expect(created.getByTestId("service-status")).toHaveText("Inactivo");
  await expect(created.getByTestId("service-eligible-counts")).toContainText("Consulta 0");
  await expect(created.getByTestId("service-eligible-counts")).toContainText("Domicilio 0");
  await expect(created.getByTestId("service-inactive-note")).toBeVisible();
  await expect(page.locator(`#quote-treatment option[value="${createdId}"]`)).toHaveCount(0);
  await expect(page.locator('[data-testid^="svc-delete"]')).toHaveCount(0);

  await page.reload();
  await openSection(page, "services");
  await page.locator("#svc-search").fill("Terapia de prueba");
  const reloaded = serviceRow(page, "Terapia de prueba");
  await expect(reloaded.getByTestId("service-status")).toHaveText("Inactivo");
  await expect(reloaded.getByTestId("service-eligible-counts")).toContainText("Consulta 0");
  await expect(reloaded.getByTestId("service-eligible-counts")).toContainText("Domicilio 0");

  const forced = page.locator("#preview-forced-state");
  await forced.selectOption("loading");
  await expect(page.getByTestId("services-loading")).toBeVisible();
  await forced.selectOption("error");
  await expect(page.getByTestId("services-error")).toBeVisible();
  await page.getByTestId("services-retry").click();
  await expect(page.getByTestId("service-row").first()).toBeVisible();
  await forced.selectOption("forbidden");
  await expect(page.getByTestId("services-forbidden")).toBeVisible();
  await page.getByTestId("services-retry").click();
  await expect(page.getByTestId("service-row").first()).toBeVisible();
});

test("sector surcharge validation survives add/remove and blocks stale saves", async ({
  page,
}) => {
  await signIn(page, "admin");
  await completeSetup(page, "Centro Catálogo Recargos");
  await openSection(page, "services");

  await page.getByTestId("coverage-edit").click();
  await expect(page.locator("#svc-sector-surcharge-0")).toHaveValue("$0");
  await expect(page.locator("#svc-sector-surcharge-1")).toHaveValue("$5.000");

  await fillMoney(page, "svc-sector-surcharge-0", "-1");
  await expect(page.getByTestId("svc-sector-surcharge-0-error")).toBeVisible();

  await page.getByTestId("svc-sector-add").click();
  await expect(page.getByTestId("svc-sector-row")).toHaveCount(3);
  await expect(page.getByTestId("svc-sector-surcharge-0-error")).toBeVisible();
  await page.getByTestId("coverage-save").click();
  await expect(page.getByTestId("coverage-error")).toContainText("Corrija los recargos");
  await expect(page.getByTestId("operation-ack")).toHaveCount(0);

  await page.getByTestId("svc-sector-remove-2").click();
  await expect(page.getByTestId("svc-sector-row")).toHaveCount(2);
  await expect(page.getByTestId("svc-sector-surcharge-0-error")).toBeVisible();
  await page.getByTestId("coverage-save").click();
  await expect(page.getByTestId("coverage-error")).toContainText("Corrija los recargos");
  await expect(page.getByTestId("operation-ack")).toHaveCount(0);

  // Stored values were not overwritten by the blocked save.
  await page.reload();
  await openSection(page, "services");
  await page.getByTestId("coverage-edit").click();
  await expect(page.locator("#svc-sector-surcharge-0")).toHaveValue("$0");
  await expect(page.locator("#svc-sector-surcharge-1")).toHaveValue("$5.000");

  // Correcting the value saves successfully and persists.
  await fillMoney(page, "svc-sector-surcharge-0", "$1.000");
  await page.getByTestId("coverage-save").click();
  await acceptAck(page, "Cobertura a domicilio guardada");
  await page.reload();
  await openSection(page, "services");
  await page.getByTestId("coverage-edit").click();
  await expect(page.locator("#svc-sector-surcharge-0")).toHaveValue("$1.000");
});

test("deleting or deactivating a professional updates eligibility without losing links", async ({
  page,
}) => {
  await signIn(page, "admin");
  await completeSetup(page, "Centro Catálogo Elegibilidad");
  await openSection(page, "services");

  await page.locator("#quote-treatment").selectOption("tr-lumbar");
  await expect(page.locator("#quote-variant")).toHaveValue("clinic");
  await expect(page.locator('#quote-professional option[value="pro-tomas"]')).toHaveCount(1);

  await openSection(page, "team");
  const tomas = teamRow(page, "Tomás Pérez");
  await tomas.getByTestId("team-toggle").click();
  await expect(tomas.getByTestId("team-status")).toHaveText("Inactivo");

  await openSection(page, "services");
  await page.locator("#quote-treatment").selectOption("tr-lumbar");
  await expect(page.locator('#quote-professional option[value="pro-tomas"]')).toHaveCount(0);
  await expect(page.locator("#quote-professional")).toContainText("Camila Rojas");

  await openSection(page, "team");
  const inactiveTomas = teamRow(page, "Tomás Pérez");
  await inactiveTomas.getByTestId("team-toggle").click();
  await expect(inactiveTomas.getByTestId("team-status")).toHaveText("Activo");

  // Logical deletion also removes eligibility while keeping the assignment chip.
  await inactiveTomas.getByTestId("team-delete").click();
  await page.getByTestId("team-confirm").click();
  await acceptAck(page, "papelera");
  await expect(teamRow(page, "Tomás Pérez")).toHaveCount(0);

  // Deletion, activeBeforeDelete and retained links persist across reload.
  await page.reload();
  await openSection(page, "team");
  await expect(teamRow(page, "Tomás Pérez")).toHaveCount(0);
  await expect(page.getByTestId("team-recycle-list")).toHaveCount(0);
  await expect(page.locator("#team-recycle-search")).toHaveCount(0);
  await openSection(page, "settings");
  await expect(page.getByTestId("admin-recycle-bin")).toBeVisible();
  await page.locator("#team-recycle-search").fill("Tomás Pérez");
  const persistedRecycle = page.getByTestId("team-recycle-row").filter({ hasText: "Tomás Pérez" });
  await expect(persistedRecycle.getByTestId("team-recycle-prior")).toContainText("activo");

  await openSection(page, "services");
  await page.locator("#quote-treatment").selectOption("tr-lumbar");
  await expect(page.locator('#quote-professional option[value="pro-tomas"]')).toHaveCount(0);
  await serviceRow(page, "Rehabilitación lumbar").getByTestId("svc-edit").click();
  await expect(page.getByTestId("svc-assign-clinic-chip-pro-tomas")).toContainText("Eliminado");
  await page.getByTestId("svc-cancel").click();

  await openSection(page, "settings");
  await page.locator("#team-recycle-search").fill("Tomás Pérez");
  const recycleTomas = page.getByTestId("team-recycle-row").filter({ hasText: "Tomás Pérez" });
  await recycleTomas.getByTestId("team-recycle-restore").click();
  await page.getByTestId("team-confirm").click();
  await acceptAck(page, "restaurado");
  await openSection(page, "team");
  await expect(teamRow(page, "Tomás Pérez").getByTestId("team-status")).toHaveText("Activo");

  // Restoration and retained assignment also persist and re-enable eligibility.
  await page.reload();
  await openSection(page, "team");
  await expect(teamRow(page, "Tomás Pérez").getByTestId("team-status")).toHaveText("Activo");
  await openSection(page, "settings");
  await page.locator("#team-recycle-search").fill("Tomás Pérez");
  await expect(page.getByTestId("team-recycle-row").filter({ hasText: "Tomás Pérez" })).toHaveCount(0);
  await openSection(page, "services");
  await page.locator("#quote-treatment").selectOption("tr-lumbar");
  await expect(page.locator('#quote-professional option[value="pro-tomas"]')).toHaveCount(1);
  await serviceRow(page, "Rehabilitación lumbar").getByTestId("svc-edit").click();
  await expect(page.getByTestId("svc-assign-clinic-chip-pro-tomas")).toBeVisible();
  await page.getByTestId("svc-cancel").click();
});

test("quotes Consulta/Domicilio, coverage scenarios, snapshots and flat pricing", async ({
  page,
}) => {
  await signIn(page, "admin");
  await completeSetup(page, "Centro Catálogo Cotización");
  await openSection(page, "services");

  // Consulta: no address or sector.
  await page.locator("#quote-treatment").selectOption("tr-lumbar");
  await expect(page.locator("#quote-variant")).toHaveValue("clinic");
  await page.locator("#quote-professional").selectOption("pro-tomas");
  await expect(page.locator("#quote-address")).toHaveCount(0);
  await expect(page.locator("#quote-sector")).toHaveCount(0);
  await page.getByTestId("quote-generate").click();
  await expect(page.getByTestId("quote-snapshot")).toBeVisible();
  await expect(page.getByTestId("quote-base")).toHaveText("$30.000");
  await expect(page.getByTestId("quote-surcharge")).toHaveText("$0");
  await expect(page.getByTestId("quote-total")).toHaveText("$30.000");
  await expect(page.getByTestId("quote-duration")).toHaveText("45 min");
  await expect(page.getByTestId("quote-professional-name")).toContainText("Tomás Pérez");
  await expect(page.getByTestId("quote-snapshot-treatment")).toContainText("Consulta");

  // Domicilio with a zero surcharge sector.
  await page.locator("#quote-variant").selectOption("home");
  await expect(page.getByTestId("quote-coverage-text")).toContainText("Cobertura");
  await expect(page.getByTestId("quote-coverage-text")).toContainText(
    "sectores urbanos cercanos a la consulta",
  );
  await page.locator("#quote-professional").selectOption("pro-valentina");
  await page.locator("#quote-sector").selectOption("sec-centro");
  await page.locator("#quote-address").fill("Av. Demo 123, Santiago");
  await page.getByTestId("quote-coverage").check();
  await page.getByTestId("quote-generate").click();
  await expect(page.getByTestId("quote-base")).toHaveText("$45.000");
  await expect(page.getByTestId("quote-surcharge")).toHaveText("$0");
  await expect(page.getByTestId("quote-total")).toHaveText("$45.000");
  await expect(page.getByTestId("quote-duration")).toHaveText("60 min");

  // Domicilio with a nonzero surcharge.
  await page.locator("#quote-sector").selectOption("sec-norte");
  await page.getByTestId("quote-generate").click();
  await expect(page.getByTestId("quote-surcharge")).toHaveText("$5.000");
  await expect(page.getByTestId("quote-total")).toHaveText("$50.000");

  // Missing sector, address and coverage.
  await page.locator("#quote-variant").selectOption("clinic");
  await page.locator("#quote-variant").selectOption("home");
  await page.locator("#quote-professional").selectOption("pro-valentina");
  await page.locator("#quote-address").fill("Av. Demo 123, Santiago");
  await page.getByTestId("quote-coverage").check();
  await page.getByTestId("quote-generate").click();
  await expect(page.getByTestId("quote-error")).toContainText("Seleccione un sector");
  await page.locator("#quote-sector").selectOption("sec-centro");
  await page.locator("#quote-address").fill("");
  await page.getByTestId("quote-generate").click();
  await expect(page.getByTestId("quote-error")).toContainText("Ingrese la dirección");
  await page.locator("#quote-address").fill("Av. Demo 123, Santiago");
  await page.getByTestId("quote-coverage").uncheck();
  await page.getByTestId("quote-generate").click();
  await expect(page.getByTestId("quote-error")).toContainText("Confirme que la dirección");

  // Outside/mismatch gives contact guidance and no valid snapshot.
  await page.getByTestId("quote-coverage").check();
  await page.locator("#quote-sector").selectOption("outside");
  await page.getByTestId("quote-generate").click();
  await expect(page.getByTestId("quote-error")).toContainText("Contacte a la consulta");
  await expect(page.getByTestId("quote-snapshot")).toHaveCount(0);

  // Save a valid snapshot, then edit the catalog and verify it is unchanged.
  await page.locator("#quote-sector").selectOption("sec-norte");
  await page.getByTestId("quote-generate").click();
  await expect(page.getByTestId("quote-snapshot-treatment")).toContainText("Rehabilitación lumbar");
  await expect(page.getByTestId("quote-snapshot-total")).toContainText("$50.000");

  await page.locator("#svc-search").fill("Rehabilitación lumbar");
  await serviceRow(page, "Rehabilitación lumbar").getByTestId("svc-edit").click();
  await page.locator("#svc-name").fill("Rehabilitación lumbar editada");
  await fillMoney(page, "svc-home-price", "$47.000");
  await page.getByTestId("svc-save").click();
  await acceptAck(page, "actualizado");
  await page.locator("#svc-search").fill("Rehabilitación lumbar editada");
  await expect(serviceRow(page, "Rehabilitación lumbar editada")).toBeVisible();
  await expect(page.getByTestId("quote-snapshot-treatment")).toContainText("Rehabilitación lumbar");
  await expect(page.getByTestId("quote-snapshot-treatment")).not.toContainText("editada");
  await expect(page.getByTestId("quote-snapshot-total")).toContainText("$50.000");

  // Removing every sector makes Domicilio a flat base quote (updated base 47000).
  await page.getByTestId("coverage-edit").click();
  await expect(page.getByTestId("svc-sector-row")).toHaveCount(2);
  await page.getByTestId("svc-sector-remove-0").click();
  await page.getByTestId("svc-sector-remove-0").click();
  await expect(page.getByTestId("svc-sector-row")).toHaveCount(0);
  await page.getByTestId("coverage-save").click();
  await acceptAck(page, "Cobertura a domicilio guardada");
  await expect(page.locator("#quote-sector")).toHaveCount(0);
  await expect(page.getByTestId("quote-flat-note")).toBeVisible();
  await page.getByTestId("quote-generate").click();
  await expect(page.getByTestId("quote-surcharge")).toHaveText("$0");
  await expect(page.getByTestId("quote-total")).toHaveText("$47.000");

  // No booking anywhere in this view.
  await expect(page.getByTestId("quote-no-booking")).toBeVisible();
  await expect(page.getByTestId("booking-button")).toHaveCount(0);
});

test("keeps catalog role boundaries, unique navigation and direct adapter denials", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signIn(page, "dual");
  await expect(page.getByTestId("setup-title")).toBeVisible();
  await expect(page.getByTestId("nav-services")).toBeVisible();
  await expect(page.getByTestId("nav-team")).toBeVisible();

  await openSection(page, "services");
  await expect(page.getByTestId("nav-services")).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("nav-services")).toContainText("Tratamientos");
  await expect(
    page.locator('[data-testid="identity-sidebar"] button[aria-current="page"]'),
  ).toHaveCount(1);

  await page.getByTestId("theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await page.setViewportSize({ width: 390, height: 844 });
  const sidebar = page.getByTestId("identity-sidebar");
  await expect(sidebar).toBeHidden();
  await page.getByTestId("identity-nav-toggle").click();
  await expect(sidebar).toBeVisible();
  await expect(page.getByTestId("nav-services")).toBeVisible();
  await page.getByTestId("nav-services").click();
  await expect(sidebar).toBeHidden();
  await expect(page.getByTestId("services-panel")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);

  await signOutViaMenu(page);
  await page.locator("#preview-scenario").selectOption("professional");
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("nav-services")).toHaveCount(0);
  await expect(page.getByTestId("nav-team")).toHaveCount(0);
  await expect(page.getByTestId("nav-practice_settings")).toHaveCount(0);
  await expect(page.getByTestId("admin-recycle-bin")).toHaveCount(0);
  await page.getByTestId("qa-catalog-probe").click();
  const professionalProbe = page.getByTestId("qa-catalog-probe-result");
  await expect(professionalProbe).toContainText("Eliminar: denegado");
  await expect(professionalProbe).toContainText("Restaurar: denegado");
  await expect(professionalProbe).toContainText("Otra consulta eliminar: denegado");
  await expect(professionalProbe).toContainText("Otra consulta restaurar: denegado");

  await signOutViaMenu(page);
  await page.locator("#preview-scenario").selectOption("second_practice");
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("nav-services")).toHaveCount(0);
  await expect(page.getByTestId("nav-team")).toHaveCount(0);
  await page.getByTestId("qa-catalog-probe").click();
  const secondPracticeProbe = page.getByTestId("qa-catalog-probe-result");
  await expect(secondPracticeProbe).toContainText("Eliminar: denegado");
  await expect(secondPracticeProbe).toContainText("Restaurar: denegado");
  await expect(secondPracticeProbe).toContainText("Otra consulta eliminar: denegado");
  await expect(secondPracticeProbe).toContainText("Otra consulta restaurar: denegado");
  await page.getByTestId("attempt-cross-practice").click();
  await expect(page.getByTestId("access-denied")).toContainText("otra consulta");
});

test("D-086 manages consultation specialties, multi-assignment and preserves disabled history", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page, "admin");
  await completeSetup(page, "Centro Especialidades");
  await openSection(page, "team");
  await expect(page.getByTestId("team-specialty-row")).toHaveCount(4);
  await expect(page.locator('[data-testid^="team-specialty-delete"]')).toHaveCount(0);
  await expect(page.locator("#team-specialty-search")).toHaveCount(0);
  await expect(page.getByTestId("team-specialty-page-next")).toHaveCount(0);
  await expect(page.getByTestId("team-specialties")).not.toContainText("especialidad(es)");
  await expect(page.getByTestId("team-specialty-create")).toHaveText("Nueva especialidad");

  await page.getByTestId("team-specialty-create").click();
  await expect(page.getByRole("dialog", { name: "Nueva especialidad" })).toBeVisible();
  await expect(page.locator("#team-specialty-name")).toBeFocused();
  await page.getByTestId("team-specialty-save").click();
  await expect(page.getByTestId("team-specialty-form-error")).toContainText("nombre");
  await page.locator("#team-specialty-name").fill("Kinesiología pediátrica");
  await page.getByTestId("team-specialty-save").click();
  await acceptAck(page, "creada");
  const created = page.getByTestId("team-specialty-row").filter({ hasText: "Kinesiología pediátrica" });
  await expect(created).toBeVisible();
  const createdId = await created.getAttribute("data-specialty-id");
  expect(createdId).toBeTruthy();

  await page.getByTestId("team-specialty-create").click();
  await page.locator("#team-specialty-name").fill("kinesiología pediátrica");
  await page.getByTestId("team-specialty-save").click();
  await expect(page.getByTestId("team-specialty-form-error")).toContainText("Ya existe");
  await page.getByTestId("team-specialty-cancel").click();
  await expect(page.getByRole("dialog", { name: "Descartar cambios" })).toBeVisible();
  await page.getByTestId("team-specialty-discard-confirm").click();
  await expect(page.getByTestId("team-specialty-create")).toBeFocused();

  await created.getByTestId("team-specialty-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar especialidad" })).toBeVisible();
  await expect(page.locator("#team-specialty-name")).toBeFocused();
  await page.locator("#team-specialty-name").fill("Kinesiología infantil");
  await page.getByTestId("team-specialty-save").click();
  await acceptAck(page, "actualizada");
  const renamed = page.getByTestId("team-specialty-row").filter({ hasText: "Kinesiología infantil" });
  await expect(renamed).toBeVisible();

  await page.getByTestId("team-create").click();
  await expect(page.getByRole("dialog", { name: "Nuevo profesional" })).toBeVisible();
  await page.locator("#team-name").fill("Profesional Multi");
  await page.locator("#team-email").fill("multi.especialidades@demo.test");
  await pickAutocomplete(page, "team-professional-specialties", "Kinesiología", "esp-kinesiologia");
  await pickAutocomplete(page, "team-professional-specialties", "infantil", createdId!);
  await page.getByTestId("team-save").click();
  await acceptAck(page, "creado");
  const professional = teamRow(page, "Profesional Multi");
  await expect(professional.getByTestId("team-row-specialties")).toContainText("Kinesiología");
  await expect(professional.getByTestId("team-row-specialties")).toContainText(
    "Kinesiología infantil",
  );

  const manual = page.getByTestId("team-specialty-row").filter({ hasText: "Terapia manual" });
  await manual.getByTestId("team-specialty-toggle").click();
  await expect(page.getByTestId("operation-toast-message")).toContainText("desactivada");
  await expect(manual.getByTestId("team-specialty-status")).toHaveText("Inactiva");
  await expect(teamRow(page, "Camila Rojas").getByTestId("team-row-specialties")).toContainText(
    "Terapia manual (inactiva)",
  );
  await page.reload();
  await openSection(page, "team");
  const persisted = page.getByTestId("team-specialty-row").filter({ hasText: "Terapia manual" });
  await expect(persisted.getByTestId("team-specialty-status")).toHaveText("Inactiva");
  await expect(teamRow(page, "Camila Rojas").getByTestId("team-row-specialties")).toContainText(
    "Terapia manual (inactiva)",
  );
  await teamRow(page, "Camila Rojas").getByTestId("team-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar profesional" })).toBeVisible();
  await expect(
    page.getByTestId("team-professional-specialties-chip-esp-terapia-manual"),
  ).toContainText("Inactiva");
  await expect(
    page.getByTestId("team-professional-specialties-remove-esp-terapia-manual"),
  ).toHaveCount(0);
  await page.locator("#team-professional-specialties-input").fill("Terapia");
  await expect(
    page.getByTestId("team-professional-specialties-option-esp-terapia-manual"),
  ).toHaveCount(0);
  await page.locator("#team-professional-specialties-input").press("Escape");
  if (await page.getByTestId("team-cancel").count()) {
    await page.getByTestId("team-cancel").click();
  }
  await expect(page.getByRole("dialog", { name: "Editar profesional" })).toHaveCount(0);
  await persisted.getByTestId("team-specialty-toggle").click();
  await expect(persisted.getByTestId("team-specialty-status")).toHaveText("Activa");

  await page.getByTestId("team-specialty-create").click();
  await page.locator("#team-specialty-name").fill("Especialidad adicional");
  await page.getByTestId("team-specialty-save").click();
  await acceptAck(page, "creada");
  await expect(page.locator("#team-specialty-search")).toBeVisible();
  await expect(page.getByTestId("team-specialty-row")).toHaveCount(5);
  await page.locator("#team-specialty-search").fill("Terapia manual");
  await expect(page.getByTestId("team-specialty-row")).toHaveCount(1);
  await expect(page.getByTestId("team-specialty-page-next")).toHaveCount(0);
  await expect(page.getByTestId("team-specialty-page-status")).toHaveCount(0);
  await page.locator("#team-specialty-search").fill("");
  await expect(page.getByTestId("team-specialty-page-status")).toContainText("Página 1 de 2");
  await page.getByTestId("team-specialty-page-next").click();
  await expect(page.getByTestId("team-specialty-page-status")).toContainText("Página 2 de 2");
  const additional = page
    .getByTestId("team-specialty-row")
    .filter({ hasText: "Especialidad adicional" });
  await expect(additional).toBeVisible();

  // C28: active create/edit drafts preserve query/page and expose only local actions.
  await page.locator("#team-specialty-search").fill("a");
  await expect(page.getByTestId("team-specialty-page-status")).toContainText("Página 1 de 2");
  await page.getByTestId("team-specialty-page-next").click();
  await expect(page.getByTestId("team-specialty-page-status")).toContainText("Página 2 de 2");
  await expect(additional).toBeVisible();

  await page.getByTestId("team-specialty-create").click();
  await expect(page.getByRole("dialog", { name: "Nueva especialidad" })).toBeVisible();
  await expect(page.locator("#team-specialty-name")).toBeFocused();
  await page.getByTestId("team-specialty-cancel").click();
  await expect(page.getByTestId("team-specialty-create")).toBeFocused();
  await expect(page.locator("#team-specialty-search")).toHaveValue("a");
  await expect(page.getByTestId("team-specialty-page-status")).toContainText("Página 2 de 2");
  await expect(additional).toBeVisible();

  await additional.getByTestId("team-specialty-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar especialidad" })).toBeVisible();
  await expect(page.locator("#team-specialty-name")).toBeFocused();
  await page.locator("#team-specialty-name").fill("Especialidad adicional C28");
  await page.getByTestId("team-specialty-cancel").click();
  await expect(page.getByRole("dialog", { name: "Descartar cambios" })).toBeVisible();
  await page.getByTestId("team-specialty-discard-confirm").click();
  await expect(additional.getByTestId("team-specialty-edit")).toBeFocused();
  await expect(page.locator("#team-specialty-search")).toHaveValue("a");
  await expect(page.getByTestId("team-specialty-page-status")).toContainText("Página 2 de 2");
  await expect(additional).toBeVisible();
  await expect(
    teamRow(page, "Profesional Multi").getByTestId("team-row-specialties"),
  ).toContainText("Kinesiología infantil");
  await expect(
    teamRow(page, "Camila Rojas").getByTestId("team-row-specialties"),
  ).toContainText("Terapia manual");

  await additional.getByTestId("team-specialty-edit").click();
  await page.locator("#team-specialty-name").fill("Zzz");
  await page.getByTestId("team-specialty-save").click();
  await acceptAck(page, "actualizada");
  await expect(page.locator("#team-specialty-search")).toHaveValue("a");
  await expect(page.getByTestId("team-specialty-page-status")).toHaveCount(0);
  await expect(page.getByTestId("team-specialty-row").filter({ hasText: "Zzz" })).toHaveCount(0);
  await expect(page.getByTestId("team-specialty-create")).toBeFocused();
  await expect(
    teamRow(page, "Profesional Multi").getByTestId("team-row-specialties"),
  ).toContainText("Kinesiología infantil");
});

test("D-086 rejects non-admin specialty mutations and invalid professional specialty links", async () => {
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
  const { createMockCatalogAdapter } = await import(
    "../../resources/js/Features/Catalog/adapters"
  );
  const adapter = createMockCatalogAdapter();
  const professional = {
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
  const admin = {
    fixture: "admin",
    token: "mock-token-admin",
    userId: "u-admin",
    username: "admin",
    displayName: "Camila Rojas",
    role: "administrator",
    practiceId: "central",
    practiceIds: ["central"],
    expiresAt: "2037-01-01T00:00:00.000Z",
  } as unknown as MockSession;
  expect(
    adapter.saveSpecialty(professional, "central", { name: "No permitida" }).status,
  ).toBe("forbidden");
  expect(
    adapter.setSpecialtyActive(professional, "central", "esp-kinesiologia", false).status,
  ).toBe("forbidden");
  expect(
    adapter.saveSpecialty(admin, "norte", { name: "Fuera de consulta" }).status,
  ).toBe("forbidden");

  const created = adapter.saveSpecialty(admin, "central", { name: "Nueva Especialidad" });
  expect(created.status).toBe("valid");
  if (created.status !== "valid") return;
  expect(adapter.setSpecialtyActive(admin, "central", created.data.id, false).status).toBe(
    "valid",
  );
  const inactiveAssign = adapter.saveProfessional(admin, "central", {
    name: "Profesional Nueva",
    email: "nueva.especialidad@demo.test",
    specialtyIds: [created.data.id],
  });
  expect(inactiveAssign.status).toBe("invalid");
  expect(adapter.saveProfessional(admin, "central", {
    name: "Profesional Nueva",
    email: "nueva.especialidad@demo.test",
    specialtyIds: ["esp-inexistente"],
  }).status).toBe("invalid");
  const validAssign = adapter.saveProfessional(admin, "central", {
    name: "Profesional Nueva",
    email: "nueva.especialidad@demo.test",
    specialtyIds: ["esp-kinesiologia", "esp-terapia-manual"],
  });
  expect(validAssign.status).toBe("valid");
  if (validAssign.status === "valid") {
    expect(validAssign.data.specialtyIds).toEqual(["esp-kinesiologia", "esp-terapia-manual"]);
  }
});
