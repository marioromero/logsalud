import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, scenario: string): Promise<void> {
  await page.goto("/preview");
  await page.locator("#preview-scenario").selectOption(scenario);
  await expect(page.locator("#signin-username")).not.toHaveValue("");
  await page.getByTestId("signin-submit").click();
}

async function completeSetup(page: Page, name: string): Promise<void> {
  await expect(page.getByTestId("setup-title")).toBeVisible();
  await page.getByTestId("setup-continue").click();
  await page.locator("#identity-name").fill(name);
  await page.getByTestId("settings-save").click();
  await expect(page.getByTestId("settings-status")).toContainText("guardados");
  await page.getByTestId("setup-finish").click();
}

async function openSection(page: Page, section: "team" | "services"): Promise<void> {
  await page.getByTestId(`nav-${section}`).click();
  await expect(page.getByTestId(`${section === "team" ? "team" : "services"}-panel`)).toBeVisible();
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

test("manages professionals with validation, references and deterministic states", async ({
  page,
}) => {
  await signIn(page, "admin");
  await completeSetup(page, "Centro Catálogo Equipo");
  await openSection(page, "team");

  await expect(page.getByTestId("team-row")).toHaveCount(4);
  const tomas = teamRow(page, "Tomás Pérez");
  await expect(tomas.getByTestId("team-referenced")).toBeVisible();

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
  await expect(page.getByTestId("team-notice")).toContainText("creado");
  await expect(teamRow(page, "Nuevo Profesional")).toBeVisible();

  // Search and edit.
  await page.locator("#team-search").fill("Nuevo Profesional");
  await expect(page.getByTestId("team-row")).toHaveCount(1);
  await page.locator("#team-search").fill("sin coincidencias");
  await expect(page.getByTestId("team-empty")).toContainText("Sin resultados");
  await page.locator("#team-search").fill("");
  await expect(page.getByTestId("team-row")).toHaveCount(5);

  await teamRow(page, "Nuevo Profesional").getByTestId("team-edit").click();
  await page.locator("#team-name").fill("Nuevo Profesional Editado");
  await page.getByTestId("team-save").click();
  const edited = teamRow(page, "Nuevo Profesional Editado");
  await expect(edited).toBeVisible();

  // Deactivate/reactivate requires confirmation.
  await edited.getByTestId("team-toggle").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByTestId("team-confirm").click();
  await expect(edited.getByTestId("team-status")).toHaveText("Inactivo");
  await edited.getByTestId("team-toggle").click();
  await page.getByTestId("team-confirm").click();
  await expect(edited.getByTestId("team-status")).toHaveText("Activo");

  // Referenced professional is deactivated, never hard-deleted.
  await tomas.getByTestId("team-toggle").click();
  await page.getByTestId("team-confirm").click();
  await expect(tomas.getByTestId("team-status")).toHaveText("Inactivo");
  await expect(tomas.getByTestId("team-referenced")).toBeVisible();
  await expect(page.locator('[data-testid^="team-delete"]')).toHaveCount(0);

  await page.reload();
  await openSection(page, "team");
  await expect(teamRow(page, "Tomás Pérez").getByTestId("team-status")).toHaveText("Inactivo");

  const forced = page.locator("#preview-forced-state");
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

test("manages services with independent variants, validation and assignment preservation", async ({
  page,
}) => {
  // F-002-C01 authorizes a bounded per-test deadline for this long scenario;
  // measured isolated duration ~13.8s, while accumulated full-suite load can
  // exceed the global 30s without any assertion or app failure.
  test.setTimeout(45_000);
  await signIn(page, "admin");
  await completeSetup(page, "Centro Catálogo Servicios");
  await openSection(page, "services");
  await expect(page.getByTestId("service-row")).toHaveCount(3);
  await page.locator("#svc-search").fill("sin coincidencias");
  await expect(page.getByTestId("svc-empty")).toContainText("Sin resultados");
  await page.locator("#svc-search").fill("");

  await page.getByTestId("svc-create").click();
  await page.getByTestId("svc-save").click();
  await expect(page.getByTestId("svc-form-error")).toContainText("Indique el nombre");

  await page.locator("#svc-name").fill("Terapia de prueba");
  await page.locator("#svc-description").fill("Tratamiento sintético de prueba.");
  await page.getByTestId("svc-clinic-enabled").click();
  await page.locator("#svc-clinic-duration").fill("0");
  await page.locator("#svc-clinic-price").fill("20000");
  await page.getByTestId("svc-save").click();
  await expect(page.getByTestId("svc-form-error")).toContainText("CLINIC deben ser un entero positivo");

  await page.locator("#svc-clinic-duration").fill("40");
  await page.locator("#svc-clinic-price").fill("-5");
  await page.getByTestId("svc-save").click();
  await expect(page.getByTestId("svc-form-error")).toContainText("precio final de CLINIC");

  await page.locator("#svc-clinic-price").fill("20000");
  await page.getByTestId("svc-home-enabled").click();
  await page.locator("#svc-home-duration").fill("0");
  await page.locator("#svc-home-price").fill("45000");
  await page.getByTestId("svc-save").click();
  await expect(page.getByTestId("svc-form-error")).toContainText("HOME deben ser un entero positivo");

  await page.locator("#svc-home-duration").fill("70");
  await page.locator("#svc-home-price").fill("-1");
  await page.getByTestId("svc-save").click();
  await expect(page.getByTestId("svc-form-error")).toContainText("precio final de HOME");

  await page.locator("#svc-home-price").fill("45000");
  await page.getByTestId("svc-assign-clinic-pro-tomas").check();
  await page.getByTestId("svc-assign-home-pro-valentina").check();
  await page.getByTestId("svc-save").click();
  await expect(page.getByTestId("svc-notice")).toContainText("creado");

  const created = serviceRow(page, "Terapia de prueba");
  await expect(created).toBeVisible();
  const createdId = await created.getAttribute("data-treatment-id");
  expect(createdId).toBeTruthy();
  await expect(created.getByTestId("service-clinic-state")).toContainText("CLINIC · 40 min");
  await expect(created.getByTestId("service-clinic-state")).toContainText("$20.000");
  await expect(created.getByTestId("service-home-state")).toContainText("HOME · 70 min");
  await expect(created.getByTestId("service-home-state")).toContainText("$45.000");
  await expect(created.getByTestId("service-eligible-counts")).toContainText("CLINIC 1");
  await expect(created.getByTestId("service-eligible-counts")).toContainText("HOME 1");

  // Duplicate treatment names are rejected.
  await page.getByTestId("svc-create").click();
  await page.locator("#svc-name").fill("Terapia de prueba");
  await page.getByTestId("svc-save").click();
  await expect(page.getByTestId("svc-form-error")).toContainText("Ya existe un tratamiento");
  await page.getByTestId("svc-cancel").click();

  // Disable CLINIC, save, then verify the saved assignment is preserved and ineligible.
  await created.getByTestId("svc-edit").click();
  await page.getByTestId("svc-clinic-enabled").click();
  await page.getByTestId("svc-save").click();
  await expect(created.getByTestId("service-clinic-state")).toHaveText("CLINIC deshabilitada");
  await expect(created.getByTestId("service-eligible-counts")).toContainText("CLINIC 0");
  await expect(created.getByTestId("service-eligible-counts")).toContainText("HOME 1");
  await expect(created.getByTestId("service-clinic-unassigned")).toHaveCount(0);

  // Disabled variant is no longer offered as a quote option.
  await page.locator("#quote-treatment").selectOption(createdId!);
  await expect(page.locator('#quote-variant option[value="clinic"]')).toHaveCount(0);
  await expect(page.locator('#quote-variant option[value="home"]')).toHaveCount(1);

  await created.getByTestId("svc-edit").click();
  const clinicAssignment = page.getByTestId("svc-assign-clinic-pro-tomas");
  await expect(clinicAssignment).toBeChecked();
  await expect(clinicAssignment).toBeDisabled();
  await page.getByTestId("svc-clinic-enabled").click();
  await expect(clinicAssignment).toBeEnabled();
  await expect(clinicAssignment).toBeChecked();
  await page.getByTestId("svc-save").click();
  await expect(created.getByTestId("service-clinic-state")).toContainText("CLINIC · 40 min");
  await expect(created.getByTestId("service-eligible-counts")).toContainText("CLINIC 1");
  await expect(page.locator('#quote-variant option[value="clinic"]')).toHaveCount(1);

  // Negative sector surcharge is rejected.
  await page.locator("#svc-sector-surcharge-0").fill("-1");
  await page.getByTestId("coverage-save").click();
  await expect(page.getByTestId("coverage-error")).toContainText("recargo");
  await page.locator("#svc-sector-surcharge-0").fill("0");

  // Deactivation is confirmed and records are never deleted.
  await created.getByTestId("svc-toggle").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByTestId("svc-confirm").click();
  await expect(created.getByTestId("service-status")).toHaveText("Inactivo");
  await expect(created.getByTestId("service-eligible-counts")).toContainText("CLINIC 0");
  await expect(created.getByTestId("service-eligible-counts")).toContainText("HOME 0");
  await expect(created.getByTestId("service-inactive-note")).toBeVisible();
  await expect(page.locator(`#quote-treatment option[value="${createdId}"]`)).toHaveCount(0);
  await expect(page.locator('[data-testid^="svc-delete"]')).toHaveCount(0);
  await expect(page.getByTestId("svc-no-delete")).toBeVisible();

  await page.reload();
  await openSection(page, "services");
  const reloaded = serviceRow(page, "Terapia de prueba");
  await expect(reloaded.getByTestId("service-status")).toHaveText("Inactivo");
  await expect(reloaded.getByTestId("service-eligible-counts")).toContainText("CLINIC 0");
  await expect(reloaded.getByTestId("service-eligible-counts")).toContainText("HOME 0");
  await expect(reloaded.getByTestId("service-inactive-note")).toBeVisible();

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

test("deactivating a professional updates quote eligibility without losing assignments", async ({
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
  await page.getByTestId("team-confirm").click();
  await expect(tomas.getByTestId("team-status")).toHaveText("Inactivo");

  await openSection(page, "services");
  await page.locator("#quote-treatment").selectOption("tr-lumbar");
  await expect(page.locator('#quote-professional option[value="pro-tomas"]')).toHaveCount(0);
  await expect(page.locator("#quote-professional")).toContainText("Camila Rojas");

  await openSection(page, "team");
  const inactiveTomas = teamRow(page, "Tomás Pérez");
  await inactiveTomas.getByTestId("team-toggle").click();
  await page.getByTestId("team-confirm").click();
  await expect(inactiveTomas.getByTestId("team-status")).toHaveText("Activo");

  await openSection(page, "services");
  await page.locator("#quote-treatment").selectOption("tr-lumbar");
  await expect(page.locator('#quote-professional option[value="pro-tomas"]')).toHaveCount(1);
});

test("quotes independent variants, coverage scenarios, snapshots and no sectors flat", async ({
  page,
}) => {
  await signIn(page, "admin");
  await completeSetup(page, "Centro Catálogo Cotización");
  await openSection(page, "services");

  // CLINIC: no address or sector.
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

  // HOME with a zero surcharge sector.
  await page.locator("#quote-variant").selectOption("home");
  await expect(page.getByTestId("quote-coverage-text")).toContainText("Cobertura sintética");
  await page.locator("#quote-professional").selectOption("pro-valentina");
  await page.locator("#quote-sector").selectOption("sec-centro");
  await page.locator("#quote-address").fill("Av. Demo 123, Santiago");
  await page.getByTestId("quote-coverage").check();
  await page.getByTestId("quote-generate").click();
  await expect(page.getByTestId("quote-base")).toHaveText("$45.000");
  await expect(page.getByTestId("quote-surcharge")).toHaveText("$0");
  await expect(page.getByTestId("quote-total")).toHaveText("$45.000");
  await expect(page.getByTestId("quote-duration")).toHaveText("60 min");

  // HOME with a nonzero surcharge.
  await page.locator("#quote-sector").selectOption("sec-norte");
  await page.getByTestId("quote-generate").click();
  await expect(page.getByTestId("quote-surcharge")).toHaveText("$5.000");
  await expect(page.getByTestId("quote-total")).toHaveText("$50.000");

  // Missing sector (reset through the variant watcher), address and coverage.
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
  await expect(page.getByTestId("quote-error")).toContainText("Contacte a la práctica");
  await expect(page.getByTestId("quote-snapshot")).toHaveCount(0);

  // Save a valid snapshot, then edit the catalog and verify it is unchanged.
  await page.locator("#quote-sector").selectOption("sec-norte");
  await page.getByTestId("quote-generate").click();
  await expect(page.getByTestId("quote-snapshot-treatment")).toContainText("Rehabilitación lumbar");
  await expect(page.getByTestId("quote-snapshot-total")).toContainText("$50.000");

  await serviceRow(page, "Rehabilitación lumbar").getByTestId("svc-edit").click();
  await page.locator("#svc-name").fill("Rehabilitación lumbar editada");
  await page.locator("#svc-home-price").fill("47000");
  await page.getByTestId("svc-save").click();
  await expect(serviceRow(page, "Rehabilitación lumbar editada")).toBeVisible();
  await expect(page.getByTestId("quote-snapshot-treatment")).toContainText("Rehabilitación lumbar");
  await expect(page.getByTestId("quote-snapshot-treatment")).not.toContainText("editada");
  await expect(page.getByTestId("quote-snapshot-total")).toContainText("$50.000");

  // Removing every sector makes HOME a flat base quote (updated base 47000).
  await expect(page.getByTestId("svc-sector-row")).toHaveCount(2);
  await page.getByTestId("svc-sector-remove-0").click();
  await page.getByTestId("svc-sector-remove-0").click();
  await expect(page.getByTestId("svc-sector-row")).toHaveCount(0);
  await page.getByTestId("coverage-save").click();
  await expect(page.getByTestId("coverage-notice")).toBeVisible();
  await expect(page.locator("#quote-sector")).toHaveCount(0);
  await expect(page.getByTestId("quote-flat-note")).toBeVisible();
  await page.getByTestId("quote-generate").click();
  await expect(page.getByTestId("quote-surcharge")).toHaveText("$0");
  await expect(page.getByTestId("quote-total")).toHaveText("$47.000");

  // No booking anywhere in this view.
  await expect(page.getByTestId("quote-no-booking")).toBeVisible();
  await expect(page.getByTestId("booking-button")).toHaveCount(0);
});

test("keeps catalog role boundaries, unique active navigation and responsive shell", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signIn(page, "dual");
  await expect(page.getByTestId("setup-title")).toBeVisible();
  await expect(page.getByTestId("nav-services")).toBeVisible();
  await expect(page.getByTestId("nav-team")).toBeVisible();

  await openSection(page, "services");
  await expect(page.getByTestId("nav-services")).toHaveAttribute("aria-current", "page");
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

  await signOutViaMenu(page);
  await page.locator("#preview-scenario").selectOption("second_practice");
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("nav-services")).toHaveCount(0);
  await expect(page.getByTestId("nav-team")).toHaveCount(0);
  await page.getByTestId("attempt-cross-practice").click();
  await expect(page.getByTestId("access-denied")).toContainText("otra práctica");
});
