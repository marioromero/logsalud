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

async function openPatients(page: Page): Promise<void> {
  await page.getByTestId("nav-patients").click();
  await expect(page.getByTestId("patients-panel")).toBeVisible();
  await expect(page.getByTestId("patients-content")).toBeVisible();
}

async function openConsentTokenInRuntime(page: Page, token: string): Promise<void> {
  await page.evaluate((value) => {
    const url = new URL(window.location.href);
    url.searchParams.set("consent", value);
    window.history.pushState({ consent: value }, "", url.toString());
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, token);
}

async function requestConsentEmailFromShortcut(page: Page): Promise<void> {
  await expect(page.getByTestId("invitation-request-only")).toBeVisible();
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  await expect(page.locator("#invitation-consent-care-accept")).toHaveCount(0);
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  await page.getByTestId("invitation-request-email").click();
  await expect(page.getByTestId("operation-ack")).toHaveCount(1);
  await acceptAck(page, "Si corresponde, recibirás un enlace en tu correo.");
}

async function openLatestConsentEmail(page: Page): Promise<void> {
  const links = page.locator('[data-testid^="qa-consent-email-link-"]');
  await expect(links.last()).toBeVisible();
  await links.last().click();
  await expect(page.getByTestId("invitation-enrollment")).toBeVisible();
  await expect(page.getByTestId("invitation-verified")).toBeVisible();
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
}

const FIXTURE_CONSENT = {
  patientManual: "consent-central-pac-central-002-1",
  patientDelivered: "email-cap-0f3c8e1a-5b2d-4f6a-9c71-2e8b4d6f1a02",
  representativeManual: "consent-central-pac-central-003-1",
  representativeDelivered: "email-cap-7a1d4c9b-2e6f-4b3a-8d52-9c0f1e7a3b03",
  norteManual: "consent-norte-pac-norte-002-1",
  norteDelivered: "email-cap-a8c2f5d1-6b4e-4a9c-8f73-1d2e9b6c4a05",
} as const;

function expectOpaqueDeliveredToken(token: string, manualToken?: string): void {
  expect(token).toMatch(/^email-cap-[0-9a-f-]{36}$/i);
  if (manualToken) {
    const suffix = manualToken.replace(/^consent-/, "");
    expect(token).not.toBe(manualToken);
    expect(token).not.toContain(suffix);
    expect(token).not.toBe(`direct-${suffix}`);
  }
}

async function openPatientByName(page: Page, name: string): Promise<void> {
  await page.locator("#patients-search").fill(name);
  const row = page.getByTestId("patients-row").filter({ hasText: name });
  await expect(row).toHaveCount(1);
  await row.getByTestId("patients-open").click();
  await expect(page.getByTestId("patient-detail")).toBeVisible();
  await expect(page.getByTestId("patient-detail-name")).toHaveText(name);
}

async function enterGuestBooking(page: Page): Promise<void> {
  await page.getByTestId("booking-button").click();
  const dialog = page.getByRole("dialog", { name: "Reservar hora" });
  await expect(dialog).toBeVisible();
  await dialog.getByTestId("access-guest").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("booking-form")).toBeVisible();
}

async function openPatientSignInForBooking(
  page: Page,
  email: string,
  password = "demo-paciente",
): Promise<void> {
  await page.getByTestId("booking-button").click();
  const dialog = page.getByRole("dialog", { name: "Reservar hora" });
  await expect(dialog).toBeVisible();
  await dialog.getByTestId("access-signin-open").click();
  await expect(page.getByRole("dialog", { name: "Iniciar sesión" })).toBeVisible();
  await page.locator("#patient-access-email").fill(email);
  await page.locator("#patient-access-password").fill(password);
  await page.getByTestId("access-signin-submit").click();
  await expect(page.getByTestId("booking-form")).toBeVisible();
}

async function fillPublicDraftForPatient(
  page: Page,
  givenName: string,
  rut: string,
  phone: string,
  date: string,
  slot: string,
  options?: {
    email?: string;
    onContactPresented?: () => Promise<void>;
  },
): Promise<void> {
  await page.locator("#booking-treatment-input").fill("lumbar");
  await page.getByTestId("booking-treatment-option-tr-lumbar").click();
  await page.locator("#booking-variant-clinic").check();
  await page.locator("#booking-professional-input").fill("Tomás");
  await page.getByTestId("booking-professional-option-pro-tomas").click();
  await page.locator("#booking-date").fill(date);
  await page.getByTestId("booking-slot-" + slot).click();
  await options?.onContactPresented?.();
  await page.locator("#booking-given-name").fill(givenName);
  await page.locator("#booking-rut").fill(rut);
  await page.locator("#booking-phone").fill(phone);
  if (options?.email) {
    await page.locator("#booking-email").fill(options.email);
  }
}

async function fillEnrollment(
  page: Page,
  name: string,
  rut: string,
  email: string,
  phone: string,
): Promise<void> {
  await page.locator("#patient-full-name").fill(name);
  await page.locator("#patient-rut").fill(rut);
  await page.locator("#patient-email").fill(email);
  await page.locator("#patient-phone").fill(phone);
}

async function switchProfile(page: Page, profile: string): Promise<void> {
  await page.getByTestId("user-menu-trigger").click();
  await page.getByTestId("session-signout").click();
  await page.locator("#preview-scenario").selectOption(profile);
  await page.getByTestId("signin-submit").click();
}

async function setTheme(page: Page, theme: "light" | "dark"): Promise<void> {
  const current = (await page.locator("html").getAttribute("data-theme")) ?? "light";
  if (current !== theme) {
    await page.getByTestId("theme-toggle").click();
  }
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
}

test("professional enrolls a patient, handles existing identities and invitation failure/retry/copy", async ({
  page,
}) => {
  test.setTimeout(45_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00"));
  await signIn(page, "professional");
  await openPatients(page);

  // D-054: bounded default list of five, searchable by name or RUT.
  await expect(page.getByTestId("patients-row")).toHaveCount(5);
  await expect(page.getByTestId("patients-status")).toContainText(
    "Mostrando 1–5 de 7 pacientes · Página 1 de 2",
  );
  await expect(page.getByTestId("patients-list")).not.toContainText("Isidora Paredes");
  await expect(page.getByTestId("patients-list")).not.toContainText("Sofía Araya");
  const matiasRow = page.getByTestId("patients-row").filter({ hasText: "Matías Rojas" });
  await expect(matiasRow.getByTestId("patients-row-invitation-status")).toHaveText("Expirada");
  await page.getByTestId("patients-next").click();
  await expect(page.getByTestId("patients-row")).toHaveCount(2);
  await expect(page.getByTestId("patients-status")).toContainText(
    "Mostrando 6–7 de 7 pacientes · Página 2 de 2",
  );
  const tomasRow = page.getByTestId("patients-row").filter({ hasText: "Tomás Bravo" });
  await expect(tomasRow.getByTestId("patients-row-invitation-status")).toHaveText("Invalidada");
  const isidoraRow = page.getByTestId("patients-row").filter({ hasText: "Isidora Paredes" });
  await expect(isidoraRow.getByTestId("patients-row-invitation-status")).toHaveText("Sin invitación");
  await page.locator("#patients-search").fill("Josefa");
  await expect(page.getByTestId("patients-row")).toHaveCount(1);
  await expect(page.getByTestId("patients-status")).toContainText(
    "Mostrando 1–1 de 1 pacientes · Página 1 de 1",
  );
  const josefaRow = page.getByTestId("patients-row").filter({ hasText: "Josefa Herrera" });
  await expect(josefaRow).toContainText("15432109-8");
  await expect(josefaRow.getByTestId("patients-row-patient-status")).toHaveText("Provisional");
  await expect(josefaRow.getByTestId("patients-row-invitation-status")).toHaveText("Pendiente");
  await page.locator("#patients-search").fill("13579246");
  await expect(page.getByTestId("patients-row")).toHaveCount(1);
  await expect(page.getByTestId("patients-row")).toContainText("Camila Muñoz");
  await page.locator("#patients-search").fill("sin coincidencias");
  await expect(page.getByTestId("patients-empty")).toContainText("Sin resultados");
  await page.locator("#patients-search").fill("");

  // Representative validation feedback on enrollment fields.
  await page.getByTestId("patients-create").click();
  await fillEnrollment(page, "Paciente Prueba", "12.345.678-9", "mal", "1");
  await page.getByTestId("patients-save").click();
  await expect(page.getByTestId("patients-form-error")).toContainText("RUT");
  await page.locator("#patient-rut").fill("12.345.678-5");
  await page.getByTestId("patients-save").click();
  await expect(page.getByTestId("patients-form-error")).toContainText("correo");
  await page.locator("#patient-email").fill("nuevo@demo.test");
  await page.getByTestId("patients-save").click();
  await expect(page.getByTestId("patients-form-error")).toContainText("teléfono");
  await page.locator("#patient-phone").fill("+56 9 7777 0001");

  // Existing provisional identity is surfaced without silent overwrite.
  await page.locator("#patient-rut").fill("15432109-8");
  await page.getByTestId("patients-save").click();
  await expect(page.getByTestId("patients-form-error")).toContainText("Provisional");
  await expect(page.getByTestId("patients-form-error")).toContainText("No se sobrescribió");
  await page.getByTestId("patients-open-conflict").click();
  await expect(page.getByTestId("patient-detail-name")).toHaveText("Josefa Herrera");
  await expect(page.getByTestId("patient-contact-email-value")).toHaveText(
    "josefa.herrera@demo.test",
  );
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Provisional");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await page.getByTestId("patient-consent-history-disclosure-toggle").click();
  await expect(page.getByTestId("patient-consent-empty")).toContainText("Sin declaraciones");
  await page.getByTestId("patient-back").click();

  // Existing verified identity is also surfaced without overwrite.
  await page.getByTestId("patients-create").click();
  await fillEnrollment(
    page,
    "Intento Duplicado",
    "13579246-2",
    "duplicado@demo.test",
    "+56 9 7777 0002",
  );
  await page.getByTestId("patients-save").click();
  await expect(page.getByTestId("patients-form-error")).toContainText("Verificado");
  await page.getByTestId("patients-open-conflict").click();
  await expect(page.getByTestId("patient-detail-name")).toHaveText("Camila Muñoz");
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Verificado");
  await page.getByTestId("patient-back").click();

  // An existing record outside the professional's scope is not disclosed.
  await page.getByTestId("patients-create").click();
  await fillEnrollment(
    page,
    "Fuera de Alcance",
    "11111111-1",
    "fuera@demo.test",
    "+56 9 7777 0003",
  );
  await page.getByTestId("patients-save").click();
  await expect(page.getByTestId("patients-form-error")).toContainText("No se sobrescribió");
  await expect(page.getByTestId("patients-form-error")).toContainText("no tienes acceso");
  await expect(page.getByTestId("patients-form-error")).not.toContainText("Sofía");
  await expect(page.getByTestId("patients-open-conflict")).toHaveCount(0);
  await page.getByTestId("patients-cancel").click();

  // New enrollment: provisional, no assumed consent, no clinical intake.
  await page.getByTestId("patients-create").click();
  await fillEnrollment(
    page,
    "Paciente Nuevo",
    "12.345.678-5",
    "nuevo@demo.test",
    "+56 9 7777 0001",
  );
  await page.getByTestId("patients-save").click();
  await acceptAck(page, "Paciente inscrito en estado provisional.");
  await expect(page.getByTestId("patient-detail")).toBeVisible();
  await expect(page.getByTestId("patient-detail-name")).toHaveText("Paciente Nuevo");
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Provisional");
  await expect(page.getByTestId("patient-clinical-status")).toContainText("bloqueado");
  await expect(page.getByRole("tab", { name: "Atenciones" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Programas" })).toHaveCount(0);
  await expect(page.getByTestId("clinical-record")).toHaveCount(0);
  await expect(page.getByTestId("programs-record")).toHaveCount(0);
  await expect(page.getByTestId("patient-invitation-none")).toBeVisible();
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-consent-panel")).toBeVisible();
  await expect(page.getByTestId("clinical-record")).toHaveCount(0);
  await expect(page.getByTestId("programs-record")).toHaveCount(0);
  await page.getByTestId("patient-consent-history-disclosure-toggle").click();
  await expect(page.getByTestId("patient-consent-empty")).toBeVisible();
  await page.getByRole("tab", { name: "Ficha" }).click();
  await expect(page.getByTestId("patient-invitation-none")).toBeVisible();

  // Invitation failure preserves enrollment; retry succeeds and exposes link code.
  await expect(page.getByTestId("patient-invite-simulate-failure")).toBeVisible();
  await page.getByTestId("patient-invite-simulate-failure").check();
  await page.getByTestId("patient-invite-send").click();
  await expect(
    page.getByRole("dialog", { name: "No se pudo enviar la invitación" }),
  ).toBeVisible();
  await acceptAck(page);
  await expect(page.getByTestId("patient-detail-name")).toHaveText("Paciente Nuevo");
  await expect(page.getByTestId("patient-invitation-none")).toBeVisible();
  await page.getByTestId("patient-invite-simulate-failure").uncheck();
  await page.getByTestId("patient-invite-send").click();
  await acceptAck(page, "Invitación enviada");
  await expect(page.getByTestId("patient-invitation-status")).toHaveText("Pendiente");
  const invitationInput = page.getByTestId("patient-invitation-code").locator("input");
  const invitationToken = await invitationInput.inputValue();
  expect(invitationToken).toMatch(/^invite-central-/);

  // Copy-link control copies the synthetic code without external URLs.
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page
    .getByTestId("patient-invitation-code")
    .getByTestId("copy-button")
    .click();
  await expect(page.getByTestId("patient-invitation-code")).toContainText("Copiado");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(invitationToken);

  // Resend keeps the flow alive with pending status.
  await page.getByTestId("patient-invite-send").click();
  await acceptAck(page, "reenviada");
  await expect(page.getByTestId("patient-invitation-status")).toHaveText("Pendiente");

  await page.getByTestId("patient-back").click();
  await page.locator("#patients-search").fill("Paciente Nuevo");
  await expect(page.getByTestId("patients-row")).toContainText("Paciente Nuevo");
  await expect(page.getByTestId("patients-row")).toContainText("Provisional");
  await expect(page.getByTestId("patients-row")).toContainText("Pendiente");
});

test("verifies patients and staff manages consent links without staff declaration", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page, "dual");
  await openPatients(page);
  await expect(page.getByTestId("patients-row")).toHaveCount(4);
  await openPatientByName(page, "Josefa Herrera");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-consent-panel")).toBeVisible();
  await expect(page.getByTestId("patient-consent-open")).toHaveCount(0);
  await expect(page.getByTestId("patient-consent-panel")).not.toContainText("Registrar declaración");
  await expect(page.getByTestId("patient-consent-panel")).not.toContainText("Código de baja de marketing");
  await expect(page.getByTestId("patient-preference-care")).toContainText("Sin respuesta");
  await expect(page.getByTestId("patient-preference-data")).toContainText("Sin respuesta");
  await expect(page.getByTestId("patient-preference-marketing")).toContainText("Sin respuesta");
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("No enviada");
  await page.getByTestId("patient-consent-history-disclosure-toggle").click();
  await expect(page.getByTestId("patient-consent-empty")).toBeVisible();

  // Delivery failure preserves the generated request; retry succeeds, copying is not a response.
  await page.getByTestId("patient-consent-simulate-failure").check();
  await page.getByTestId("patient-consent-send").click();
  await expect(
    page.getByRole("dialog", { name: "No se pudo enviar la solicitud" }),
  ).toBeVisible();
  await acceptAck(page);
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Error de envío");
  const consentMail = page.getByTestId("qa-consent-email-consentreq-pac-central-001-1");
  await expect(consentMail).toContainText("Solicitud de consentimiento");
  await expect(consentMail).toContainText("j***@demo.test");
  await expect(consentMail).toContainText("Fallo simulado");
  await expect(consentMail).toContainText("intento 1");
  await expect(
    page.getByTestId("qa-consent-email-link-consentreq-pac-central-001-1"),
  ).toHaveCount(0);
  await expect(page.getByTestId("qa-synthetic-inbox")).not.toContainText(
    "josefa.herrera@demo.test",
  );
  await expect(page.getByTestId("patient-preference-care")).toContainText("Sin respuesta");
  await page.getByTestId("patient-consent-simulate-failure").uncheck();
  await page.getByTestId("patient-consent-send").click();
  await acceptAck(page, "Solicitud de consentimiento simulada.");
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Enviada");
  await expect(consentMail).toContainText("Correo simulado enviado");
  await expect(consentMail).toContainText("intento 2");
  await expect(
    page.getByTestId("qa-consent-email-link-consentreq-pac-central-001-1"),
  ).toBeVisible();
  await expect(page.getByTestId("patient-consent-request-meta")).toContainText("Correo · j***@demo.test");
  await expect(page.getByTestId("patient-preference-care")).toContainText("Sin respuesta");
  await expect(page.getByTestId("patient-consent-request-history")).toContainText("Solicitud · Enviada");

  await page.getByTestId("patient-consent-copy").click();
  await expect(page.getByTestId("operation-toast-message")).toHaveText("Enlace copiado.");
  const copiedLink = await page.evaluate(() => navigator.clipboard.readText());
  expect(copiedLink).toContain("/preview?consent=");
  expect(copiedLink).toContain("consent-central-pac-central-001-1");
  expect(await page.getByTestId("patient-consent-panel").innerText()).not.toContain(
    "consent-central-pac-central-001-1",
  );
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Enviada");
  await expect(page.getByTestId("patient-preference-data")).toContainText("Sin respuesta");

  // Existing verification remains available from Ficha; no staff consent recording exists.
  await page.getByRole("tab", { name: "Ficha" }).click();
  await page.locator("#patient-verify-code").fill("000000");
  await page.getByTestId("patient-verify-submit").click();
  await expect(page.getByTestId("patient-verify-error")).toContainText("incorrecto");
  await expect(page.getByTestId("patient-verify-code-hint")).toContainText("482913");
  await page.locator("#patient-verify-code").fill("482913");
  await page.getByTestId("patient-verify-submit").click();
  await acceptAck(page, "Identidad y contacto verificados");
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Verificado");
  await expect(page.getByTestId("patient-verified-summary")).toContainText("verificados");
  await expect(page.getByRole("tab", { name: "Atenciones" })).toBeVisible();

  // Representative authority verification and expired request state for the same patient.
  await page.getByTestId("patient-back").click();
  await openPatientByName(page, "Matías Rojas");
  await expect(page.getByTestId("patient-detail-invitation-status")).toHaveText("Expirada");
  await page.locator("#patient-verify-method").selectOption("representative");
  await page.locator("#patient-rep-name").fill("Rosa Rojas");
  await page.locator("#patient-rep-relationship").selectOption("parent");
  await page.getByTestId("patient-verify-submit").click();
  await expect(page.getByTestId("patient-verify-error")).toContainText("declaración de autoridad");
  await page.getByTestId("patient-rep-declaration").check();
  await page.getByTestId("patient-verify-submit").click();
  await acceptAck(page, "Autoridad del representante verificada");
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Verificado");
  await expect(page.getByTestId("patient-representative-summary")).toContainText("Rosa Rojas");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-consent-panel")).toBeVisible();
  await expect(page.getByTestId("patient-consent-panel")).not.toContainText("Registrar declaración");
  await expect(page.getByTestId("patient-consent-recipient")).toHaveCount(0);
  await expect(page.getByTestId("patient-consent-recipient-note")).toHaveText(
    "Representante sin contacto verificado.",
  );
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Vencida");
  await page.getByTestId("patient-consent-history-disclosure-toggle").click();
  await expect(page.getByTestId("patient-consent-empty")).toBeVisible();

  // Historical staff-assisted events stay historical; withdrawn marketing remains visible.
  await page.getByTestId("patient-back").click();
  await openPatientByName(page, "Valentina Cruz");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-consent-panel")).toBeVisible();
  await expect(page.getByTestId("patient-preference-marketing")).toContainText("Retirado");
  await page.getByTestId("patient-consent-history-disclosure-toggle").click();
  const history = page.getByTestId("patient-consent-history");
  await expect(history).toContainText("Comunicaciones de marketing (opcional) · Retirado");
  await expect(history).toContainText("Enlace de baja");
  await expect(history).toContainText("05/12/2026 11:30");
  await expect(history).toContainText("Registra: Tomás Pérez (Registro asistido por personal)");
  await expect(history).toContainText("v1.0-borrador-2026-12");
});

test("verified contact change revokes and reissues scoped codes; withdrawal is explicit and idempotent", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00"));
  await signIn(page, "professional");
  await openPatients(page);
  await openPatientByName(page, "Camila Muñoz");
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Verificado");
  await page.getByTestId("patient-invitation-history-toggle").click();
  const oldInvitation = await page
    .getByTestId("patient-invitation-code")
    .locator("input")
    .inputValue();
  expect(oldInvitation).toBe("invite-central-pac-central-002-1");
  const oldUnsubscribe = "baja-central-pac-central-002-1";
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-consent-panel")).toBeVisible();
  await expect(page.getByTestId("patient-unsubscribe-code")).toHaveCount(0);
  await expect(page.getByTestId("patient-consent-panel")).not.toContainText("baja-central");

  await page.getByRole("tab", { name: "Ficha" }).click();
  await page.getByTestId("patient-contact-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar contacto" })).toBeVisible();
  await expect(page.getByTestId("patient-contact-verified-warning")).toContainText("revocarán");
  await page.locator("#patient-contact-email").fill("camila.nueva@demo.test");
  await page.getByTestId("patient-contact-save").click();
  await expect(page.getByTestId("operation-ack-message")).toContainText("revocaron");
  await expect(page.getByTestId("operation-ack-message")).toContainText("historial clínico");
  await expect(page.getByTestId("operation-ack-details")).toContainText(oldInvitation);
  await expect(page.getByTestId("operation-ack-details")).toContainText(oldUnsubscribe);
  await acceptAck(page);
  await expect(page.getByTestId("patient-contact-email-value")).toHaveText(
    "camila.nueva@demo.test",
  );
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Provisional");
  await expect(page.getByTestId("patient-clinical-status")).toContainText("bloqueado");

  const newInvitation = await page
    .getByTestId("patient-invitation-code")
    .locator("input")
    .inputValue();
  expect(newInvitation).not.toBe(oldInvitation);
  expect(newInvitation).toMatch(/^invite-central-/);
  const newUnsubscribe = "baja-central-pac-central-002-2";
  expect(newUnsubscribe).not.toBe(oldUnsubscribe);

  // Scoped withdrawal surface: revoked old code is rejected, new code works.
  await page.getByTestId("mode-public").click();
  await expect(page.getByTestId("public-practice-name")).toBeVisible();
  await expect(page.getByTestId("marketing-token-input")).toHaveCount(0);
  await page.getByTestId("marketing-open").click();
  await expect(page.getByRole("dialog", { name: "Preferencias de marketing y baja" })).toBeVisible();
  const preferences = page.getByTestId("marketing-preferences");
  await page.getByTestId("marketing-token-input").fill(oldUnsubscribe);
  await page.getByTestId("marketing-review").click();
  await expect(page.getByTestId("marketing-error")).toContainText("revocado");
  await page.getByTestId("marketing-token-input").fill("codigo-inexistente");
  await page.getByTestId("marketing-review").click();
  await expect(page.getByTestId("marketing-error")).toContainText("no es válido");

  await page.getByTestId("marketing-token-input").fill(newUnsubscribe);
  await page.getByTestId("marketing-review").click();
  await expect(page.getByTestId("marketing-preference")).toBeVisible();
  await expect(page.getByTestId("marketing-current")).toHaveText("Aceptado");
  await expect(page.getByTestId("marketing-scope")).toContainText("Paciente · consulta central");
  const preferenceText = (await preferences.textContent()) ?? "";
  expect(preferenceText).not.toContain("Camila");
  expect(preferenceText).not.toContain("camila.nueva@demo.test");

  await page.getByTestId("marketing-withdraw-open").click();
  const confirmDialog = page.getByRole("dialog", {
    name: "Confirmar baja de comunicaciones de marketing",
  });
  await expect(confirmDialog).toBeVisible();
  await page.getByTestId("marketing-withdraw-confirm").click();
  await expect(confirmDialog).toHaveCount(0);
  const marketingDialog = page.getByRole("dialog", { name: "Preferencias de marketing y baja" });
  await expect(marketingDialog).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(page.getByTestId("operation-ack-message")).toContainText(
    "Baja de comunicaciones de marketing registrada",
  );
  await expect(page.getByTestId("operation-ack-message")).toContainText(
    "comunicaciones necesarias de la reserva y la atención se mantienen",
  );
  await expect(page.getByTestId("marketing-token-input")).toHaveCount(0);
  await expect(page.getByTestId("marketing-review")).toHaveCount(0);
  await expect(page.getByTestId("marketing-preference")).toHaveCount(0);
  await expect(page.getByTestId("marketing-withdraw-open")).toHaveCount(0);
  const ackAccept = page.getByTestId("operation-ack-accept");
  await expect(ackAccept).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("operation-ack")).toHaveCount(0);
  await expect(page.getByTestId("marketing-current")).toHaveText("Retirado");
  await expect(page.getByTestId("marketing-preference")).toBeFocused();
  await expect(page.getByTestId("marketing-token-input")).toBeVisible();
  await expect(page.getByTestId("marketing-review")).toBeVisible();
  await expect(preferences).not.toContainText("Baja de marketing registrada");
  await expect(preferences).not.toContainText("Baja de comunicaciones de marketing registrada");
  await expect(page.getByTestId("marketing-transactional-note")).toContainText(
    "Comunicaciones necesarias de la reserva y la atención",
  );
  await expect(page.getByTestId("marketing-withdraw-open")).toHaveCount(0);

  await page.getByTestId("marketing-review").click();
  await expect(page.getByTestId("marketing-review-note")).toHaveCount(0);
  await expect(page.getByTestId("marketing-withdraw-note")).toHaveText(
    "Este código ya fue dado de baja.",
  );
  await expect(preferences).not.toContainText("idempotente");
  await expect(page.getByTestId("marketing-current")).toHaveText("Retirado");
});

test("D-086 public booking captures fresh neutral choices without routine code or canonical overwrite", async ({
  page,
}) => {
  test.setTimeout(75_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.getByTestId("mode-public").click();
  await enterGuestBooking(page);
  await expect(page.getByTestId("booking-form")).toBeVisible();

  await expect(page.getByTestId("booking-privacy-notice")).toHaveCount(0);
  await expect(page.getByTestId("booking-transactional-note")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent-care")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent-data")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent-marketing")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent-representative")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent-simulate-failure")).toHaveCount(0);

  await page.locator("#booking-treatment-input").fill("lumbar");
  await page.getByTestId("booking-treatment-option-tr-lumbar").click();
  await page.locator("#booking-variant-clinic").check();
  await page.locator("#booking-professional-input").fill("Camila");
  await page.getByTestId("booking-professional-option-pro-camila").click();
  await expect(page.locator("#booking-given-name")).toHaveCount(0);
  await expect(page.getByTestId("booking-submit")).toHaveCount(0);
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await page.locator("#booking-given-name").fill("Ana");
  await page.locator("#booking-rut").fill("15432109-8");
  await page.locator("#booking-email").fill("ana@demo.test");
  await page.locator("#booking-phone").fill("+56 9 1234 5678");
  await expect(page.getByTestId("booking-submit")).toHaveText("Continuar");
  await page.getByTestId("booking-submit").click();

  const dialog = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("booking-confirmation")).toHaveCount(0);
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent-choices")).toBeVisible();
  await expect(page.getByTestId("booking-consent-use-existing")).toHaveCount(0);
  await expect(dialog).not.toContainText("Usar consentimientos vigentes");
  await expect(page.locator("#invitation-privacy-toggle")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(page.getByTestId("invitation-privacy-content")).toBeHidden();
  const preProofText = (await dialog.innerText()) ?? "";
  expect(preProofText).not.toContain("Josefa");
  expect(preProofText).not.toContain("direct-");
  await page.locator("#invitation-privacy-toggle").click();
  await expect(page.getByTestId("invitation-privacy-notice")).toContainText("v1.1-borrador-2026-12");
  await expect(page.getByTestId("invitation-privacy-notice")).toContainText("Centro Kinésico Central");
  await expect(page.getByTestId("invitation-privacy-notice")).toContainText(
    "El profesional responsable de la consulta actúa como responsable del tratamiento.",
  );
  await expect(page.getByTestId("invitation-privacy-notice")).not.toContainText(
    "El marketing es opcional.",
  );
  for (const purpose of ["care", "data", "marketing"]) {
    await expect(page.locator(`#invitation-consent-${purpose}-accept`)).not.toBeChecked();
    await expect(page.locator(`#invitation-consent-${purpose}-decline`)).not.toBeChecked();
  }
  await expect(page.getByTestId("booking-consent-confirm")).toBeDisabled();
  await page.locator("#invitation-consent-care-decline").check();
  await page.locator("#invitation-consent-data-accept").check();
  await expect(page.getByTestId("booking-consent-refusal")).toHaveText(
    "Para reservar en línea, se requieren las autorizaciones de atención y datos. Puedes contactar a la consulta.",
  );
  await expect(page.getByTestId("booking-consent-confirm")).toBeDisabled();
  await page.locator("#invitation-consent-care-accept").check();
  await expect(page.getByTestId("booking-consent-refusal")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent-confirm")).toBeEnabled();
  // Marketing left blank: no refusal and no gate; confirm commits booking and required decisions.
  await page.getByTestId("booking-consent-confirm").click();
  await expect(dialog).toHaveCount(0);
  const receipt = page.getByRole("dialog", { name: "Reserva confirmada" });
  await expect(receipt).toBeVisible();
  await expect(page.getByTestId("booking-confirmation")).toBeVisible();
  await expect(page.getByTestId("booking-consent-status")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent-error")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent-link")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent-retry")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent-sent")).toHaveCount(0);
  await expect(page.getByTestId("booking-token")).toHaveCount(0);
  await expect(page.getByTestId("booking-manage")).toHaveCount(0);
  await expect(receipt).not.toContainText("gestion-central-");
  await expect(receipt).not.toContainText("Código de gestión");
  await expect(page.getByTestId("booking-confirmation-email-message")).toHaveText(
    "Correo de confirmación simulado.",
  );
  await expect(receipt).not.toContainText("Josefa Herrera");
  expect(await receipt.innerText()).not.toContain("direct-");
  await page.getByTestId("booking-confirmation-accept").click();
  await expect(receipt).toHaveCount(0);
  await expect(page.getByTestId("booking-button")).toBeFocused();

  // Existing directory record with that RUT was neither disclosed nor overwritten.
  await signIn(page, "professional");
  await openPatients(page);
  await page.locator("#patients-search").fill("Josefa Herrera");
  const josefa = page.getByTestId("patients-row").filter({ hasText: "Josefa Herrera" });
  await expect(josefa).toHaveCount(1);
  await expect(josefa.getByTestId("patients-row-meta")).toContainText(
    "josefa.herrera@demo.test",
  );
  await expect(page.getByTestId("patients-list")).not.toContainText("ana@demo.test");
});

test("D-082 public booking modal preserves draft and rejects required refusal or conflict without consent fabrication", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.getByTestId("mode-public").click();
  await enterGuestBooking(page);
  await page.locator("#booking-treatment-input").fill("lumbar");
  await page.getByTestId("booking-treatment-option-tr-lumbar").click();
  await page.locator("#booking-variant-clinic").check();
  await page.locator("#booking-professional-input").fill("Camila");
  await page.getByTestId("booking-professional-option-pro-camila").click();
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await page.locator("#booking-given-name").fill("Ana Flujo");
  await page.locator("#booking-rut").fill("12.345.678-5");
  await page.locator("#booking-email").fill("ana.flujo@demo.test");
  await page.locator("#booking-phone").fill("+56 9 5555 0000");
  await page.getByTestId("booking-submit").click();

  const dialog = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(dialog).toBeVisible();
  await page.getByTestId("booking-consent-cancel").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("booking-confirmation")).toHaveCount(0);
  await expect(page.locator("#booking-given-name")).toHaveValue("Ana Flujo");

  // Reopening keeps the intact draft and offers only fresh neutral choices.
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent-use-existing")).toHaveCount(0);
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-decline").check();
  await expect(page.getByTestId("booking-consent-refusal")).toBeVisible();
  await expect(page.getByTestId("booking-consent-confirm")).toBeDisabled();
  await page.getByTestId("booking-consent-cancel").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("booking-confirmation")).toHaveCount(0);

  // Closed draft keeps choices; required refusal still blocks booking until corrected.
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await page.locator("#invitation-consent-data-accept").check();
  await page.getByTestId("booking-consent-cancel").click();

  // Failed slot conflict closes to inline error, keeps choices and fabricates no consent/booking.
  await page.getByTestId("booking-simulate-conflict").check();
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toBeVisible();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("booking-error")).toContainText("ya no está disponible");
  await expect(page.getByTestId("booking-confirmation")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent")).toHaveCount(0);
  await expect(page.getByTestId("booking-submit")).toHaveCount(0);
  await expect(page.getByTestId("booking-slot-2036-02-01T09:00")).toHaveCount(0);

  await page.getByTestId("booking-slot-2036-02-01T10:00").click();
  await expect(page.locator("#booking-given-name")).toHaveValue("Ana Flujo");
  await page.getByTestId("booking-simulate-conflict").uncheck();
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await expect(page.locator("#invitation-consent-care-accept")).toBeChecked();
  await expect(page.locator("#invitation-consent-data-accept")).toBeChecked();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Reserva confirmada" })).toBeVisible();
  await page.getByTestId("booking-confirmation-accept").click();
});

test("D-091 authenticated verified patient renews changed consent then reuses valid grants directly", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/preview?qa=tools");
  await page.getByTestId("mode-public").click();
  await openPatientSignInForBooking(page, "camila.munoz@demo.test");
  await fillPublicDraftForPatient(
    page,
    "Camila",
    "13579246-2",
    "+56 9 1111 0002",
    "2036-02-01",
    "2036-02-01T09:00",
    {
      onContactPresented: async () => {
        await expect(page.locator("#booking-email")).toHaveValue("camila.munoz@demo.test");
        await expect(page.locator("#booking-email")).toHaveAttribute("readonly", "");
      },
    },
  );
  await expect(page.locator("#booking-email")).toHaveValue("camila.munoz@demo.test");
  await expect(page.locator("#booking-email")).toHaveAttribute("readonly", "");
  await page.getByTestId("booking-submit").click();
  // Historical fixture grants use an older notice version, so renewal asks all three choices.
  const renewal = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(renewal).toBeVisible();
  await expect(page.getByTestId("invitation-choice-group-care")).toBeVisible();
  await expect(page.getByTestId("invitation-choice-group-data")).toBeVisible();
  await expect(page.getByTestId("invitation-choice-group-marketing")).toBeVisible();
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(renewal).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Reserva confirmada" })).toBeVisible();
  await page.getByTestId("booking-confirmation-accept").click();
  await expect(page.getByTestId("patient-access-signout")).toBeVisible();

  // Same authenticated subject now reuses the current grants and confirms explicitly without a modal.
  await page.getByTestId("booking-button").click();
  await expect(page.getByTestId("booking-form")).toBeVisible();
  await fillPublicDraftForPatient(
    page,
    "Camila",
    "13579246-2",
    "+56 9 1111 0002",
    "2036-02-02",
    "2036-02-02T09:00",
  );
  await expect(page.getByTestId("booking-submit")).toHaveText("Confirmar reserva");
  await page.getByTestId("booking-submit").click();
  await expect(page.getByRole("dialog", { name: "Consentimientos" })).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Reserva confirmada" })).toBeVisible();
  await page.getByTestId("booking-confirmation-accept").click();

  // Same runtime staff view sees the current renewal and no repeated Autoagenda event.
  await page.getByTestId("mode-intranet").click();
  await page.locator("#preview-scenario").selectOption("professional");
  await expect(page.locator("#signin-username")).not.toHaveValue("");
  await page.getByTestId("signin-submit").click();
  await openPatients(page);
  await openPatientByName(page, "Camila Muñoz");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-preference-care")).toContainText("Aceptado");
  await expect(page.getByTestId("patient-preference-data")).toContainText("Aceptado");
  await page.getByTestId("patient-consent-history-disclosure-toggle").click();
  await expect(page.getByTestId("patient-consent-history")).toContainText(
    "Autoagenda · v1.1-borrador-2026-12",
  );
  await page.getByTestId("nav-agenda").click();
  const rows = page.locator('[data-testid^="staff-appointment-cita-"]');
  await expect(rows).toHaveCount(2);
  for (const row of await rows.all()) {
    await expect(row).toContainText("Confirmada");
    await expect(row).not.toContainText("Consentimientos");
  }
});

test("D-091 partial verified consent prompts only missing purpose and records Autoagenda history once", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page, "professional");
  await openPatients(page);
  await openPatientByName(page, "Camila Muñoz");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await page.getByTestId("patient-consent-copy").click();
  await expect(page.getByTestId("operation-toast-message")).toHaveText("Enlace copiado.");
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const token = new URL(link).searchParams.get("consent") ?? "";
  await openConsentTokenInRuntime(page, token);
  await requestConsentEmailFromShortcut(page);
  await openLatestConsentEmail(page);
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-decline").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-saved-data")).toContainText("Retirado");
  await page.getByTestId("public-back-intranet").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  await page.getByTestId("mode-public").click();
  await openPatientSignInForBooking(page, "camila.munoz@demo.test");
  await fillPublicDraftForPatient(
    page,
    "Camila",
    "13579246-2",
    "+56 9 1111 0002",
    "2036-02-01",
    "2036-02-01T09:00",
  );
  await page.getByTestId("booking-submit").click();
  const dialog = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("invitation-choice-group-care")).toHaveCount(0);
  await expect(page.getByTestId("invitation-choice-group-marketing")).toHaveCount(0);
  await expect(page.getByTestId("invitation-choice-group-data")).toBeVisible();
  await page.locator("#invitation-consent-data-accept").check();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Reserva confirmada" })).toBeVisible();
  await expect(page.getByTestId("booking-confirmation")).toBeVisible();
  await page.getByTestId("booking-confirmation-accept").click();
  await page.getByTestId("mode-intranet").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  await openPatientByName(page, "Camila Muñoz");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-preference-data")).toContainText("Aceptado");
  await page.getByTestId("patient-consent-history-disclosure-toggle").click();
  await expect(page.getByTestId("patient-consent-history")).toContainText(
    "Autoagenda · v1.1-borrador-2026-12",
  );
});

test("D-091 guest repeats all three choices and account-only evidence reuses only its bound subject", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.getByTestId("mode-public").click();

  // Guest booking 1: all three neutral choices; provisional booking-bound evidence only.
  await enterGuestBooking(page);
  await fillPublicDraftForPatient(
    page,
    "Ana Reuso",
    "12.345.678-5",
    "+56 9 5555 1111",
    "2036-02-01",
    "2036-02-01T09:00",
    { email: "ana.reuso@demo.test" },
  );
  await page.getByTestId("booking-submit").click();
  const dialog = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(dialog).toBeVisible();
  for (const purpose of ["care", "data", "marketing"]) {
    await expect(page.locator(`#invitation-consent-${purpose}-accept`)).not.toBeChecked();
    await expect(page.locator(`#invitation-consent-${purpose}-decline`)).not.toBeChecked();
  }
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Reserva confirmada" })).toBeVisible();
  await page.getByTestId("booking-confirmation-accept").click();

  // Same guest contact again still receives the complete neutral choices for the new booking.
  await enterGuestBooking(page);
  await fillPublicDraftForPatient(
    page,
    "Ana Reuso",
    "12.345.678-5",
    "+56 9 5555 1111",
    "2036-02-02",
    "2036-02-02T09:00",
    { email: "ana.reuso@demo.test" },
  );
  await page.getByTestId("booking-submit").click();
  const repeatDialog = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(repeatDialog).toBeVisible();
  for (const purpose of ["care", "data", "marketing"]) {
    await expect(page.locator(`#invitation-consent-${purpose}-accept`)).not.toBeChecked();
    await expect(page.locator(`#invitation-consent-${purpose}-decline`)).not.toBeChecked();
  }
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(repeatDialog).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Reserva confirmada" })).toBeVisible();
  await page.getByTestId("booking-confirmation-accept").click();

  // Create and verify an optional account through the QA-only simulated inbox link.
  await page.getByTestId("booking-button").click();
  const choice = page.getByRole("dialog", { name: "Reservar hora" });
  await choice.getByTestId("access-register-open").click();
  const register = page.getByRole("dialog", { name: "Crear cuenta" });
  await expect(register).toBeVisible();
  await expect(register).toContainText("Al menos 15 caracteres");
  await page.locator("#patient-access-register-email").fill("ana.reuso@demo.test");
  await page.locator("#patient-access-register-password").fill("clave muy larga 123");
  await page.locator("#patient-access-register-confirmation").fill("clave muy larga 123");
  await page.getByTestId("access-register-submit").click();
  const verifyPending = page.getByRole("dialog", { name: "Revisa tu correo" });
  await expect(verifyPending).toBeVisible();
  await expect(verifyPending).toContainText("Solicitud de correo simulada.");
  await page.keyboard.press("Escape");
  await expect(verifyPending).toHaveCount(0);
  await expect(page.getByTestId("qa-access-email-access-email-verification-acc-1")).toBeVisible();
  await page.getByTestId("qa-access-email-link-access-email-verification-acc-1").click();
  const signIn = page.getByRole("dialog", { name: "Iniciar sesión" });
  await expect(signIn).toBeVisible();
  await expect(page.getByTestId("access-notice")).toContainText("Correo verificado");
  await page.locator("#patient-access-password").fill("clave muy larga 123");
  await page.getByTestId("access-signin-submit").click();
  await expect(page.getByTestId("booking-form")).toBeVisible();

  // First authenticated booking captures all three decisions bound to this account/practice/subject.
  await fillPublicDraftForPatient(
    page,
    "Ana Reuso",
    "12.345.678-5",
    "+56 9 5555 1111",
    "2036-02-03",
    "2036-02-03T09:00",
    {
      onContactPresented: async () => {
        await expect(page.locator("#booking-email")).toHaveValue("ana.reuso@demo.test");
        await expect(page.locator("#booking-email")).toHaveAttribute("readonly", "");
      },
    },
  );
  await expect(page.locator("#booking-email")).toHaveValue("ana.reuso@demo.test");
  await expect(page.locator("#booking-email")).toHaveAttribute("readonly", "");
  await page.getByTestId("booking-submit").click();
  const firstAccountConsent = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(firstAccountConsent).toBeVisible();
  await expect(page.getByTestId("invitation-choice-group-care")).toBeVisible();
  await expect(page.getByTestId("invitation-choice-group-data")).toBeVisible();
  await expect(page.getByTestId("invitation-choice-group-marketing")).toBeVisible();
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(firstAccountConsent).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Reserva confirmada" })).toBeVisible();
  await page.getByTestId("booking-confirmation-accept").click();
  await expect(page.getByTestId("patient-access-signout")).toBeVisible();

  // Repeat authenticated booking for the same subject reuses valid account-bound evidence and asks nothing.
  await page.getByTestId("booking-button").click();
  await expect(page.getByTestId("booking-form")).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Reservar hora" })).toHaveCount(0);
  await fillPublicDraftForPatient(
    page,
    "Ana Reuso",
    "12.345.678-5",
    "+56 9 5555 1111",
    "2036-02-04",
    "2036-02-04T09:00",
  );
  await expect(page.getByTestId("booking-submit")).toHaveText("Confirmar reserva");
  await page.getByTestId("booking-submit").click();
  await expect(page.getByRole("dialog", { name: "Consentimientos" })).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Reserva confirmada" })).toBeVisible();
  await page.getByTestId("booking-confirmation-accept").click();

  // A different subject/contact never reuses the previous account-bound evidence.
  await page.getByTestId("booking-button").click();
  await expect(page.getByTestId("booking-form")).toBeVisible();
  await fillPublicDraftForPatient(
    page,
    "Otra Persona",
    "11111111-1",
    "+56 9 5555 2222",
    "2036-02-05",
    "2036-02-05T09:00",
  );
  await expect(page.locator("#booking-email")).toHaveValue("ana.reuso@demo.test");
  await expect(page.locator("#booking-email")).toHaveAttribute("readonly", "");
  const guestSwitch = page.getByTestId("booking-guest-switch");
  await expect(guestSwitch).toHaveText("Continuar sin iniciar sesión");
  await expect(page.getByTestId("booking-slot-2036-02-05T09:00")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-error")).toContainText("no coinciden con la sesión");
  await expect(page.getByRole("dialog", { name: "Consentimientos" })).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Reserva confirmada" })).toHaveCount(0);
  await expect(page.locator("#booking-email")).toHaveValue("ana.reuso@demo.test");
  await expect(page.getByTestId("booking-slot-2036-02-05T09:00")).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // Explicit guest transition keeps the safe slot, clears session email and unlocks the guest recipient.
  await guestSwitch.click();
  await expect(page.locator("#booking-email")).not.toHaveAttribute("readonly", "");
  await expect(page.locator("#booking-email")).toHaveValue("");
  await expect(page.getByTestId("booking-slot-2036-02-05T09:00")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toBeVisible();
  await page.locator("#booking-email").fill("otra.persona@demo.test");
  await page.getByTestId("booking-submit").click();
  const otherSubject = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(otherSubject).toBeVisible();
  await expect(page.getByTestId("invitation-choice-group-care")).toBeVisible();
  await expect(page.getByTestId("invitation-choice-group-data")).toBeVisible();
  await expect(page.getByTestId("invitation-choice-group-marketing")).toBeVisible();
  for (const purpose of ["care", "data", "marketing"]) {
    await expect(page.locator(`#invitation-consent-${purpose}-accept`)).not.toBeChecked();
    await expect(page.locator(`#invitation-consent-${purpose}-decline`)).not.toBeChecked();
  }
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(otherSubject).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Reserva confirmada" })).toBeVisible();
  await expect(page.getByTestId("qa-synthetic-inbox")).toContainText("o***@demo.test");
  await page.getByTestId("booking-confirmation-accept").click();

  // The valid account session remains available for a subsequent scoped reuse booking.
  await expect(page.getByTestId("patient-access-signout")).toBeVisible();
  await page.getByTestId("booking-button").click();
  await expect(page.getByTestId("booking-form")).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Reservar hora" })).toHaveCount(0);
  await fillPublicDraftForPatient(
    page,
    "Ana Reuso",
    "12.345.678-5",
    "+56 9 5555 1111",
    "2036-02-06",
    "2036-02-06T09:00",
  );
  await expect(page.locator("#booking-email")).toHaveValue("ana.reuso@demo.test");
  await expect(page.locator("#booking-email")).toHaveAttribute("readonly", "");
  await expect(page.getByTestId("booking-submit")).toHaveText("Confirmar reserva");
  await page.getByTestId("booking-submit").click();
  await expect(page.getByRole("dialog", { name: "Consentimientos" })).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Reserva confirmada" })).toBeVisible();
  await page.getByTestId("booking-confirmation-accept").click();
});

test("D-091 patient session expiry clears private context and keeps the safe booking draft", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.getByTestId("mode-public").click();
  await openPatientSignInForBooking(page, "camila.munoz@demo.test");
  await fillPublicDraftForPatient(
    page,
    "Camila",
    "13579246-2",
    "+56 9 1111 0002",
    "2036-02-01",
    "2036-02-01T09:00",
  );
  await expect(page.locator("#booking-email")).toHaveValue("camila.munoz@demo.test");
  await expect(page.getByTestId("booking-slot-2036-02-01T09:00")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByTestId("patient-session-expire").click();
  await expect(page.getByTestId("preview-patient-session")).toHaveCount(0);
  await expect(page.locator("#booking-email")).toHaveValue("");
  await expect(page.locator("#booking-given-name")).toHaveValue("");
  await expect(page.locator("#booking-rut")).toHaveValue("");
  await expect(page.locator("#booking-phone")).toHaveValue("");
  await expect(page.getByTestId("booking-slot-2036-02-01T09:00")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByTestId("booking-close").click();
  await page.getByTestId("booking-button").click();
  await expect(page.getByRole("dialog", { name: "Reservar hora" })).toBeVisible();
  await expect(page.getByTestId("booking-form")).toHaveCount(0);
});

test("D-082 consent persistence failure rolls back booking and retry commits once", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.getByTestId("mode-public").click();
  await enterGuestBooking(page);
  await page.locator("#booking-treatment-input").fill("lumbar");
  await page.getByTestId("booking-treatment-option-tr-lumbar").click();
  await page.locator("#booking-variant-clinic").check();
  await page.locator("#booking-professional-input").fill("Tomás");
  await page.getByTestId("booking-professional-option-pro-tomas").click();
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await page.locator("#booking-given-name").fill("Ana Rollback");
  await page.locator("#booking-rut").fill("12.345.678-5");
  await page.locator("#booking-email").fill("ana.rollback@demo.test");
  await page.locator("#booking-phone").fill("+56 9 5555 2222");
  await page.getByTestId("booking-submit").click();
  const dialog = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.getByTestId("booking-consent-simulate-failure").check();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("booking-confirmation")).toHaveCount(0);
  await expect(page.getByTestId("booking-error")).toContainText("No se pudo guardar");
  await expect(page.locator("#booking-given-name")).toHaveValue("Ana Rollback");
  await expect(page.getByTestId("booking-slot-2036-02-01T09:00")).toBeVisible();

  // Retry with same draft/choices: failed attempt left no reserved slot or consent event.
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toBeVisible();
  await expect(page.locator("#invitation-consent-care-accept")).toBeChecked();
  await expect(page.locator("#invitation-consent-data-accept")).toBeChecked();
  await page.getByTestId("booking-consent-simulate-failure").uncheck();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Reserva confirmada" })).toBeVisible();
  await expect(page.getByTestId("booking-confirmation")).toBeVisible();
  await page.getByTestId("booking-confirmation-accept").click();

  await page.getByTestId("mode-intranet").click();
  await page.locator("#preview-scenario").selectOption("professional");
  await expect(page.locator("#signin-username")).not.toHaveValue("");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-agenda").click();
  await expect(page.getByTestId("agenda-summary")).toBeVisible();
  const rows = page.locator('[data-testid^="staff-appointment-cita-"]');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Confirmada");
  await expect(rows.first()).not.toContainText("Consentimientos");
});

test("D-090 public receipt, synthetic confirmation email retry and private management link", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.getByTestId("mode-public").click();
  await expect(page.getByTestId("returning-booking-button")).toHaveCount(0);
  await expect(page.getByTestId("manage-booking-button")).toHaveCount(0);
  await enterGuestBooking(page);
  await page.locator("#booking-treatment-input").fill("lumbar");
  await page.getByTestId("booking-treatment-option-tr-lumbar").click();
  await page.locator("#booking-variant-clinic").check();
  await page.locator("#booking-professional-input").fill("Camila");
  await page.getByTestId("booking-professional-option-pro-camila").click();
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await page.locator("#booking-given-name").fill("Ana Correo");
  await page.locator("#booking-rut").fill("12.345.678-5");
  await page.locator("#booking-email").fill("ana.correo@demo.test");
  await page.locator("#booking-phone").fill("+56 9 5555 9090");
  await page.getByTestId("booking-simulate-email-failure").check();
  await page.getByTestId("booking-submit").click();
  const consent = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(consent).toBeVisible();
  await expect(page.getByTestId("booking-consent-use-existing")).toHaveCount(0);
  await expect(consent).not.toContainText("Usar consentimientos vigentes");
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(consent).toHaveCount(0);

  const receipt = page.getByRole("dialog", { name: "Reserva confirmada" });
  await expect(receipt).toBeVisible();
  await expect(page.getByTestId("booking-confirmation")).toBeVisible();
  await expect(page.getByTestId("booking-confirmation-email")).toHaveAttribute(
    "data-status",
    "failed",
  );
  await expect(page.getByTestId("booking-confirmation-email-message")).toContainText("reintentar");
  await expect(page.getByTestId("booking-token")).toHaveCount(0);
  await expect(page.getByTestId("booking-manage")).toHaveCount(0);
  await expect(page.locator('[data-testid^="qa-synthetic-email-link-"]')).toHaveCount(0);
  await page.getByTestId("booking-email-retry").click();
  await expect(page.getByTestId("booking-confirmation-email")).toHaveAttribute(
    "data-status",
    "sent",
  );
  await expect(page.getByTestId("booking-confirmation-email-message")).toHaveText(
    "Correo de confirmación simulado.",
  );
  await expect(page.getByTestId("booking-email-retry")).toHaveCount(0);
  await expect(page.getByTestId("booking-confirmation")).toBeVisible();
  await expect(page.locator('[data-testid^="qa-synthetic-email-link-"]')).toHaveCount(1);
  await page.getByTestId("booking-confirmation-accept").click();
  await expect(receipt).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Reserva tu hora" })).toBeVisible();
  await expect(page.getByTestId("booking-button")).toBeFocused();

  await page.locator('[data-testid^="qa-synthetic-email-link-"]').click();
  const manageDialog = page.getByRole("dialog", { name: "Gestionar mi reserva" });
  await expect(manageDialog).toBeVisible();
  await expect(page.getByTestId("manage-summary")).toContainText("01/02/2036 09:00");
  await expect(page.getByTestId("manage-token-input")).toHaveCount(0);
  await expect(page.getByTestId("manage-back-entry")).toHaveCount(0);
  await expect(manageDialog).not.toContainText("gestion-central-");
  await manageDialog.getByRole("button", { name: "Cerrar" }).click();
  await expect(manageDialog).toHaveCount(0);
  await expect(page.getByTestId("booking-button")).toBeFocused();

  await page.evaluate(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("manage", "invalido-c32");
    window.history.pushState({ manage: "invalido-c32" }, "", url.toString());
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(manageDialog).toBeVisible();
  await expect(page.getByTestId("public-practice-name")).toHaveCount(0);
  await expect(manageDialog.getByTestId("manage-not-found")).toContainText(
    "No encontramos una reserva para este enlace.",
  );
  await page.keyboard.press("Escape");
  await expect(manageDialog).toHaveCount(0);
  await expect(page.getByTestId("public-practice-name")).toBeVisible();
});

test("D-091 account access links are single-use, neutral and recover password without auto sign-in", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.getByTestId("mode-public").click();

  await page.getByTestId("booking-button").click();
  await page.getByRole("dialog", { name: "Reservar hora" }).getByTestId("access-register-open").click();
  await page.locator("#patient-access-register-email").fill("lucia.enlace@demo.test");
  await page.locator("#patient-access-register-password").fill("clave muy larga 123");
  await page.locator("#patient-access-register-confirmation").fill("clave muy larga 123");
  await page.getByTestId("access-register-submit").click();
  const pending = page.getByRole("dialog", { name: "Revisa tu correo" });
  await expect(pending).toBeVisible();
  await expect(pending).not.toContainText("clave muy larga 123");
  await page.getByTestId("access-resend").click();
  await expect(page.getByTestId("operation-toast-message")).toHaveText("Solicitud de correo simulada.");
  await expect(page.getByTestId("qa-access-email-access-email-verification-acc-1")).toContainText(
    "intento 2",
  );
  await page.keyboard.press("Escape");
  await expect(pending).toHaveCount(0);

  // Verification link is single-use: opening it verifies and prefills sign-in, replay is neutral.
  const verifyLink = page.getByTestId("qa-access-email-link-access-email-verification-acc-1");
  await verifyLink.click();
  const signIn = page.getByRole("dialog", { name: "Iniciar sesión" });
  await expect(signIn).toBeVisible();
  await expect(page.getByTestId("access-notice")).toContainText("Correo verificado");
  await page.keyboard.press("Escape");
  await expect(signIn).toHaveCount(0);
  await verifyLink.click();
  const invalidLink = page.getByRole("dialog", { name: "Enlace no disponible" });
  await expect(invalidLink).toBeVisible();
  await expect(page.getByTestId("access-link-message")).toHaveText(
    "Este enlace ya no está disponible.",
  );
  await page.keyboard.press("Escape");
  await expect(invalidLink).toHaveCount(0);

  // Recovery is neutral for unknown accounts and never creates a simulated reset message.
  await page.getByTestId("booking-button").click();
  await page.getByRole("dialog", { name: "Reservar hora" }).getByTestId("access-signin-open").click();
  await page.getByTestId("access-forgot").click();
  await page.locator("#patient-access-recovery-email").fill("nadie@demo.test");
  await page.getByTestId("access-recovery-submit").click();
  const recoverySent = page.getByRole("dialog", { name: "Recuperar contraseña" });
  await expect(recoverySent).toBeVisible();
  await expect(page.getByTestId("access-recovery-message")).toHaveText(
    "Si corresponde, recibirás un enlace en tu correo.",
  );
  await expect(page.getByTestId("access-recovery-simulated")).toHaveText(
    "Solicitud de correo simulada.",
  );
  await page.keyboard.press("Escape");
  await expect(recoverySent).toHaveCount(0);

  // Known account receives a scoped reset link; saving a new password acknowledges without auto sign-in.
  await page.getByTestId("booking-button").click();
  await page.getByRole("dialog", { name: "Reservar hora" }).getByTestId("access-signin-open").click();
  await page.getByTestId("access-forgot").click();
  await page.locator("#patient-access-recovery-email").fill("lucia.enlace@demo.test");
  await page.getByTestId("access-recovery-submit").click();
  await expect(page.getByTestId("access-recovery-message")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Recuperar contraseña" })).toHaveCount(0);
  await expect(page.getByTestId("qa-access-email-access-email-reset-acc-1")).toBeVisible();
  await page.getByTestId("qa-access-email-link-access-email-reset-acc-1").click();
  const reset = page.getByRole("dialog", { name: "Nueva contraseña" });
  await expect(reset).toBeVisible();
  await page.locator("#patient-access-reset-password").fill("nueva clave muy larga 456");
  await page.locator("#patient-access-reset-confirmation").fill("nueva clave muy larga 456");
  await page.getByTestId("access-reset-submit").click();
  await expect(page.getByTestId("operation-ack")).toBeVisible();
  await expect(page.getByTestId("operation-ack-message")).toContainText("nueva contraseña");
  await page.getByTestId("operation-ack-accept").click();
  await expect(page.getByTestId("operation-ack")).toHaveCount(0);

  // Old password no longer works; new password signs in without automatic prior login.
  await page.getByTestId("booking-button").click();
  await page.getByRole("dialog", { name: "Reservar hora" }).getByTestId("access-signin-open").click();
  await page.locator("#patient-access-email").fill("lucia.enlace@demo.test");
  await page.locator("#patient-access-password").fill("clave muy larga 123");
  await page.getByTestId("access-signin-submit").click();
  await expect(page.getByTestId("access-error")).toContainText("No fue posible iniciar sesión");
  await page.locator("#patient-access-password").fill("nueva clave muy larga 456");
  await page.getByTestId("access-signin-submit").click();
  await expect(page.getByTestId("booking-form")).toBeVisible();
  await expect(page.getByTestId("patient-access-signout")).toHaveCount(0);
  await page.getByTestId("booking-close").click();
  await expect(page.getByTestId("patient-access-signout")).toBeVisible();
});

test("D-091 account booking evidence, canonical session handles and scope invalidation", async () => {
  test.setTimeout(30_000);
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
  const pa = await import("../../resources/js/Features/Patients/patientAccess");
  const { createMockAgendaAdapter } = await import(
    "../../resources/js/Features/Agenda/appointments"
  );
  const { readPatientsState, writePatientsState } = await import(
    "../../resources/js/Features/Patients/storage"
  );
  const { resolveAppointmentConsent } = await import(
    "../../resources/js/Features/Patients/consentStatus"
  );
  const { LEGACY_NOTICE_VERSION } = await import(
    "../../resources/js/Features/Shared/patients"
  );
  pa.resetPatientAccessRuntimeForTests();
  const patientsStateBefore = readPatientsState("central");
  const now = new Date("2036-01-31T08:00:00");
  const agenda = createMockAgendaAdapter();
  const accountEmail = "cuenta.c39@demo.test";
  const accountPassword = "clave muy larga 123";
  const created = pa.createPatientAccount({
    email: accountEmail,
    password: accountPassword,
    confirmation: accountPassword,
    now,
  });
  expect(created.status).toBe("valid");
  const verification = pa.syntheticAccessEmails.value.find(
    (email) => email.accountEmail === accountEmail && email.kind === "verification",
  );
  expect(verification).toBeTruthy();
  if (!verification) return;
  expect(pa.activateAccessEmail(verification.id, now).status).toBe("valid");
  const signed = pa.signInWithPassword({
    email: accountEmail,
    password: accountPassword,
    practiceId: "central",
    now,
  });
  expect(signed.status).toBe("valid");
  if (signed.status !== "valid") return;
  const session = signed.data;
  const contact = {
    givenName: "Cuenta C39",
    rut: "11111111-1",
    email: accountEmail,
    phone: "+56 9 5555 3939",
  };
  const bookOn = (date: string) => {
    const request = {
      treatmentId: "tr-lumbar",
      variant: "clinic" as const,
      professionalId: "pro-tomas",
      date,
      sectorId: "",
      address: "",
      coverageConfirmed: true,
      patient: contact,
    };
    const slots = agenda.availableSlots("central", request, now);
    expect(slots.status).toBe("valid");
    if (slots.status !== "valid") throw new Error("slots unavailable");
    expect(slots.data.length).toBeGreaterThan(0);
    const issued = agenda.book(
      "central",
      { ...request, start: slots.data[0]!.start },
      now,
    );
    expect(issued.status).toBe("valid");
    if (issued.status !== "valid") throw new Error("booking failed");
    return issued.data;
  };
  const commit = (
    appointment: Awaited<ReturnType<typeof bookOn>>,
    choices: {
      care: "" | "accept" | "decline";
      data: "" | "accept" | "decline";
      marketing: "" | "accept" | "decline";
    },
  ) =>
    pa.commitAuthenticatedBookingConsent(
      session,
      {
        practiceId: "central",
        bookingId: appointment.id,
        privateToken: appointment.privateToken,
        professionalId: appointment.professionalId,
        patient: contact,
        choices,
      },
      now,
    );
  const staff = {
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

  expect(pa.validPatientSession(now)).not.toBeNull();
  expect(
    pa.resolveBookingConsent(
      session,
      "central",
      { givenName: "", rut: "", email: accountEmail, phone: "" },
      now,
    ).emailLocked,
  ).toBe(true);
  const firstContext = pa.resolveBookingConsent(session, "central", contact, now);
  expect(firstContext.source).toBe("account");
  expect(firstContext.needsConsent).toBe(true);
  expect(firstContext.emailLocked).toBe(true);
  expect(firstContext.permittedContact).toEqual({ email: accountEmail });

  const patientsBefore = JSON.stringify(readPatientsState("central").patients);
  const first = bookOn("2036-02-20");
  const firstCommit = commit(first, { care: "accept", data: "accept", marketing: "" });
  expect(firstCommit.status).toBe("valid");
  if (firstCommit.status !== "valid") return;
  expect(firstCommit.data.linkedPatientId).toBeNull();
  expect(firstCommit.data.events.map((event) => event.purpose)).toEqual(["care", "data"]);
  expect(firstCommit.data.current).toEqual({
    care: "granted",
    data: "granted",
    marketing: "undeclared",
  });
  let state = readPatientsState("central");
  let owner = state.bookingConsentRecords.find(
    (record) => record.bookingId === first.id && record.practiceId === "central",
  );
  expect(owner?.consent.map((event) => event.purpose)).toEqual(["care", "data"]);
  expect(owner?.patientId).toBeUndefined();
  expect(owner?.verifiedEmail).toBeUndefined();
  expect(owner?.consentOwnerBookingId).toBeUndefined();
  expect(JSON.stringify(state.patients)).toBe(patientsBefore);
  const staffView = resolveAppointmentConsent(staff, "central", {
    id: first.id,
    professionalId: "pro-tomas",
  });
  expect(staffView?.owner).toBe("booking");
  expect(staffView?.summary.status).toBe("none");
  expect(staffView?.summary.purposes).toEqual({
    care: "granted",
    data: "granted",
    marketing: "undeclared",
  });
  const committedState = readPatientsState("central");
  const retry = commit(first, { care: "accept", data: "accept", marketing: "" });
  expect(retry).toEqual({ status: "valid", data: { ...firstCommit.data, events: [] } });
  expect(readPatientsState("central")).toEqual(committedState);

  const second = bookOn("2036-02-21");
  const secondContext = pa.resolveBookingConsent(session, "central", contact, now);
  expect(secondContext.source).toBe("account");
  expect(secondContext.needsConsent).toBe(false);
  expect(secondContext.requiredPurposes).toEqual([]);
  const secondCommit = commit(second, { care: "", data: "", marketing: "" });
  expect(secondCommit.status).toBe("valid");
  if (secondCommit.status !== "valid") return;
  expect(secondCommit.data.events).toEqual([]);
  expect(secondCommit.data.linkedPatientId).toBeNull();
  state = readPatientsState("central");
  const linked = state.bookingConsentRecords.find((record) => record.bookingId === second.id);
  expect(linked?.consentOwnerBookingId).toBe(first.id);
  expect(linked?.consent).toEqual([]);
  expect(linked?.patientId).toBeUndefined();
  owner = state.bookingConsentRecords.find((record) => record.bookingId === first.id);
  expect(owner?.consent.map((event) => event.purpose)).toEqual(["care", "data"]);
  expect(JSON.stringify(state.patients)).toBe(patientsBefore);
  const secondStaffView = resolveAppointmentConsent(staff, "central", {
    id: second.id,
    professionalId: "pro-tomas",
  });
  expect(secondStaffView?.owner).toBe("booking");
  expect(secondStaffView?.summary.purposes.care).toBe("granted");

  const otherContact = { ...contact, givenName: "Otra Cuenta", phone: "+56 9 5555 4040" };
  const otherContext = pa.resolveBookingConsent(session, "central", otherContact, now);
  expect(otherContext.source).toBe("guest");
  expect(otherContext.needsConsent).toBe(true);
  expect(otherContext.emailLocked).toBe(true);
  expect(otherContext.current.care).toBe("undeclared");
  expect(pa.resolveBookingConsent(session, "norte", contact, now).source).toBe("guest");
  const forgedEmailContext = pa.resolveBookingConsent(
    session,
    "central",
    { ...contact, email: "otro@demo.test" },
    now,
  );
  expect(forgedEmailContext.source).toBe("guest");
  expect(forgedEmailContext.emailLocked).toBe(true);

  const withdrawn = pa.withdrawAccountBoundConsent(accountEmail, "central", contact, "care", now);
  expect(withdrawn.status).toBe("valid");
  if (withdrawn.status === "valid") {
    expect(withdrawn.data.care).toBe("withdrawn");
  }
  const afterWithdraw = pa.resolveBookingConsent(session, "central", contact, now);
  expect(afterWithdraw.source).toBe("account");
  expect(afterWithdraw.requiredPurposes).toEqual(["care"]);
  expect(pa.withdrawAccountBoundConsent(accountEmail, "norte", contact, "care", now).status).toBe(
    "invalid",
  );
  expect(
    pa.withdrawAccountBoundConsent(accountEmail, "central", otherContact, "care", now).status,
  ).toBe("invalid");
  const third = bookOn("2036-02-22");
  const thirdCommit = commit(third, { care: "accept", data: "accept", marketing: "" });
  expect(thirdCommit.status).toBe("valid");
  if (thirdCommit.status !== "valid") return;
  expect(thirdCommit.data.events.map((event) => event.purpose)).toEqual(["care"]);
  expect(thirdCommit.data.current).toEqual({
    care: "granted",
    data: "granted",
    marketing: "undeclared",
  });
  state = readPatientsState("central");
  owner = state.bookingConsentRecords.find((record) => record.bookingId === first.id);
  expect(owner?.consent).toHaveLength(4);
  for (const event of owner!.consent) {
    if (event.purpose === "care") {
      event.noticeVersion = LEGACY_NOTICE_VERSION;
    }
  }
  writePatientsState(state);
  const versionContext = pa.resolveBookingConsent(session, "central", contact, now);
  expect(versionContext.source).toBe("account");
  expect(versionContext.requiredPurposes).toEqual(["care"]);

  const staleCopy = { ...session };
  expect(pa.isSessionValid(session, now)).toBe(true);
  expect(pa.isSessionValid({ ...session, handle: "forged-handle" }, now)).toBe(false);
  expect(pa.isSessionValid({ ...session, practiceId: "norte" }, now)).toBe(false);
  expect(
    pa.isSessionValid(
      { ...session, binding: { practiceId: "central", patientId: "pac-central-002" } },
      now,
    ),
  ).toBe(false);
  pa.logoutPatientSession();
  expect(pa.isSessionValid(staleCopy, now)).toBe(false);
  expect(pa.validPatientSession(now)).toBeNull();
  expect(pa.resolveBookingConsent(staleCopy, "central", contact, now).emailLocked).toBe(false);
  const reSigned = pa.signInWithPassword({
    email: accountEmail,
    password: accountPassword,
    practiceId: "central",
    now,
  });
  expect(reSigned.status).toBe("valid");
  if (reSigned.status !== "valid") return;
  expect(pa.isSessionValid(staleCopy, now)).toBe(false);
  expect(pa.isSessionValid(reSigned.data, now)).toBe(true);
  pa.expirePatientSession();
  expect(pa.isSessionValid(reSigned.data, now)).toBe(false);
  expect(pa.validPatientSession(now)).toBeNull();
  const resetSession = pa.signInWithPassword({
    email: accountEmail,
    password: accountPassword,
    practiceId: "central",
    now,
  });
  expect(resetSession.status).toBe("valid");
  if (resetSession.status !== "valid") return;
  expect(pa.requestPasswordReset(accountEmail, now).status).toBe("valid");
  const resetEmail = pa.syntheticAccessEmails.value.find(
    (email) => email.accountEmail === accountEmail && email.kind === "reset",
  );
  expect(resetEmail).toBeTruthy();
  if (!resetEmail) return;
  const activatedReset = pa.activateAccessEmail(resetEmail.id, now);
  expect(activatedReset.status).toBe("valid");
  if (activatedReset.status !== "valid" || activatedReset.data.kind !== "reset") return;
  const newPassword = "nueva clave muy larga 456";
  const reset = pa.resetPasswordWithToken({
    token: activatedReset.data.token ?? "",
    password: newPassword,
    confirmation: newPassword,
    now,
  });
  expect(reset.status).toBe("valid");
  expect(pa.isSessionValid(resetSession.data, now)).toBe(false);
  expect(pa.validPatientSession(now)).toBeNull();
  const finalSignIn = pa.signInWithPassword({
    email: accountEmail,
    password: newPassword,
    practiceId: "central",
    now,
  });
  expect(finalSignIn.status).toBe("valid");

  const camilaSigned = pa.signInWithPassword({
    email: "camila.munoz@demo.test",
    password: "demo-paciente",
    practiceId: "central",
    now,
  });
  expect(camilaSigned.status).toBe("valid");
  if (camilaSigned.status !== "valid") return;
  const camilaContact = {
    givenName: "Camila",
    rut: "13579246-2",
    email: "camila.munoz@demo.test",
    phone: "+56 9 1111 0002",
  };
  const incompleteCamila = pa.resolveBookingConsent(
    camilaSigned.data,
    "central",
    { ...camilaContact, givenName: "", rut: "", phone: "" },
    now,
  );
  expect(incompleteCamila.source).toBe("guest");
  expect(incompleteCamila.emailLocked).toBe(true);
  expect(incompleteCamila.permittedContact).toEqual({ email: "camila.munoz@demo.test" });
  const verifiedCamila = pa.resolveBookingConsent(
    camilaSigned.data,
    "central",
    camilaContact,
    now,
  );
  expect(verifiedCamila.source).toBe("verified_patient");
  expect(verifiedCamila.emailLocked).toBe(true);
  const changedCamila = pa.resolveBookingConsent(
    camilaSigned.data,
    "central",
    { ...camilaContact, givenName: "Otra", phone: "+56 9 5555 3939" },
    now,
  );
  expect(changedCamila.source).toBe("guest");
  expect(changedCamila.emailLocked).toBe(true);
  const forgedBindingSession = {
    ...camilaSigned.data,
    binding: { practiceId: "central", patientId: "pac-central-003" },
  };
  expect(pa.isSessionValid(forgedBindingSession, now)).toBe(false);
  expect(
    pa.resolveBookingConsent(forgedBindingSession, "central", camilaContact, now).source,
  ).toBe("guest");
  pa.logoutPatientSession();
  writePatientsState(patientsStateBefore);
});

test("D-082 verified booking consent owner reuses, isolates and reconciles scoped history", async () => {
  test.setTimeout(30_000);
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
  const { readPatientsState } = await import(
    "../../resources/js/Features/Patients/storage"
  );
  const { resolveAppointmentConsent } = await import(
    "../../resources/js/Features/Patients/consentStatus"
  );
  const { createMockAgendaAdapter } = await import(
    "../../resources/js/Features/Agenda/appointments"
  );
  const agenda = createMockAgendaAdapter();
  const adapter = createMockPatientsAdapter();
  const contact = {
    givenName: "Nora",
    rut: "12.345.678-5",
    email: "nora@demo.test",
    phone: "+56 9 5555 0101",
  };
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

  const now = new Date("2036-01-31T08:00:00");
  const request = {
    treatmentId: "tr-lumbar",
    variant: "clinic" as const,
    professionalId: "pro-tomas",
    date: "2036-02-01",
    sectorId: "",
    address: "",
    coverageConfirmed: true,
    patient: contact,
  };
  const slots = agenda.availableSlots("central", request, now);
  expect(slots.status).toBe("valid");
  if (slots.status !== "valid") return;
  expect(slots.data.length).toBeGreaterThan(0);
  const issued = agenda.book("central", { ...request, start: slots.data[0]!.start }, now);
  expect(issued.status).toBe("valid");
  if (issued.status !== "valid") return;
  const firstBookingId = issued.data.id;
  const input = {
    bookingId: firstBookingId,
    privateToken: issued.data.privateToken,
    professionalId: "pro-tomas",
    patient: contact,
    choices: { care: "accept" as const, data: "accept" as const, marketing: "" as const },
  };
  const before = readPatientsState("central");
  const northBefore = readPatientsState("norte");
  const expectDenied = (practiceId: string, candidate: typeof input) => {
    expect(adapter.commitProvisionalSelfBookingConsent(practiceId, candidate)).toEqual({
      status: "invalid", message: "La reserva no está disponible.",
    });
  };
  expectDenied("central", { ...input, privateToken: "wrong-token" });
  expectDenied("central", { ...input, bookingId: "invented-booking" });
  expectDenied("central", { ...input, professionalId: "pro-camila" });
  expectDenied("central", { ...input, patient: { ...contact, email: "other@demo.test" } });
  expectDenied("norte", input);
  expect(readPatientsState("central")).toEqual(before);
  expect(readPatientsState("norte")).toEqual(northBefore);

  // A legitimate staff reservation/token must not authorize self-booking capture.
  const remaining = agenda.availableSlots("central", request, now);
  expect(remaining.status).toBe("valid");
  if (remaining.status !== "valid") return;
  expect(remaining.data.length).toBeGreaterThan(0);
  const staffBooking = agenda.bookAsStaff(session, "central", {
    ...request, start: remaining.data[0]!.start,
  }, now);
  expect(staffBooking.status).toBe("valid");
  if (staffBooking.status !== "valid") return;
  expectDenied("central", {
    ...input, bookingId: staffBooking.data.id, privateToken: staffBooking.data.privateToken,
  });
  expect(readPatientsState("central")).toEqual(before);

  const first = adapter.commitProvisionalSelfBookingConsent("central", input);
  expect(first.status).toBe("valid");
  if (first.status !== "valid") return;
  expect(first.data.linkedPatientId).toBeNull();
  expect(first.data.events.map((event) => event.purpose)).toEqual(["care", "data"]);
  expect(first.data.current).toEqual({
    care: "granted",
    data: "granted",
    marketing: "undeclared",
  });
  let state = readPatientsState("central");
  expect(state.patients.some((patient) => patient.email === contact.email)).toBe(false);
  const provisional = state.bookingConsentRecords.find(
    (item) => item.bookingId === firstBookingId,
  );
  expect(provisional?.verifiedEmail).toBeUndefined();
  expect(provisional?.patientId).toBeUndefined();
  expect(provisional?.consent).toHaveLength(2);
  const committedState = readPatientsState("central");
  expectDenied("central", { ...input, privateToken: "wrong-after-commit" });
  expectDenied("central", { ...input, patient: { ...contact, phone: "+56 9 5555 0199" } });
  expectDenied("central", { ...input, professionalId: "pro-camila" });
  expectDenied("norte", input);
  const retry = adapter.commitProvisionalSelfBookingConsent("central", input);
  expect(retry).toEqual({ status: "valid", data: { ...first.data, events: [] } });
  expect(readPatientsState("central")).toEqual(committedState);
  expect(readPatientsState("norte")).toEqual(northBefore);

  const secondStart = adapter.beginSelfBookingVerification("central", {
    professionalId: "pro-tomas",
    patient: contact,
  });
  expect(secondStart.status).toBe("valid");
  if (secondStart.status !== "valid") return;
  expect(secondStart.data.verified).toBe(false);
  const secondVerified = adapter.verifySelfBookingRecipient(
    secondStart.data.proofToken,
    "482913",
  );
  expect(secondVerified.status).toBe("valid");
  if (secondVerified.status !== "valid") return;
  expect(secondVerified.data.needsConsent).toBe(false);
  expect(secondVerified.data.requiredPurposes).toEqual([]);
  expect(secondVerified.data.optionalMarketing).toBe(false);
  expect(secondVerified.data.history).toHaveLength(2);
  const second = adapter.commitSelfBookingConsent(secondStart.data.proofToken, {
    bookingId: "cita-test-2",
    privateToken: "pt-test-2",
    professionalId: "pro-tomas",
    patient: contact,
    choices: { care: "", data: "", marketing: "" },
  });
  expect(second.status).toBe("valid");
  if (second.status !== "valid") return;
  expect(second.data.events).toEqual([]);
  state = readPatientsState("central");
  expect(state.patients.some((patient) => patient.email === contact.email)).toBe(false);
  const owner = state.bookingConsentRecords.find((item) => item.bookingId === firstBookingId);
  const linked = state.bookingConsentRecords.find((item) => item.bookingId === "cita-test-2");
  expect(owner?.verifiedEmail).toBe(contact.email);
  expect(owner?.consent).toHaveLength(2);
  expect(linked?.consentOwnerBookingId).toBe(firstBookingId);
  expect(linked?.verifiedEmail).toBe(contact.email);
  expect(linked?.consent).toEqual([]);

  const otherStart = adapter.beginSelfBookingVerification("central", {
    professionalId: "pro-tomas",
    patient: { ...contact, givenName: "Otra", email: "otra@demo.test" },
  });
  expect(otherStart.status).toBe("valid");
  if (otherStart.status !== "valid") return;
  expect(otherStart.data.verified).toBe(false);
  const otherVerified = adapter.verifySelfBookingRecipient(
    otherStart.data.proofToken,
    "482913",
  );
  expect(otherVerified.status).toBe("valid");
  if (otherVerified.status !== "valid") return;
  expect(otherVerified.data.needsConsent).toBe(true);
  expect(otherVerified.data.history).toEqual([]);

  const unverified = adapter.registerBookingContext("central", {
    id: "cita-unverified",
    privateToken: "pt-unverified",
    professionalId: "pro-tomas",
    patient: contact,
  });
  expect(unverified.status).toBe("valid");
  state = readPatientsState("central");
  const unknown = state.bookingConsentRecords.find(
    (item) => item.bookingId === "cita-unverified",
  );
  expect(unknown?.verifiedEmail).toBeUndefined();
  expect(unknown?.consentOwnerBookingId).toBeUndefined();
  const unverifiedView = resolveAppointmentConsent(session, "central", {
    id: "cita-unverified",
    professionalId: "pro-tomas",
  });
  expect(unverifiedView?.owner).toBe("booking");
  expect(unverifiedView?.summary.status).toBe("pending");
  expect(unverifiedView?.summary.pendingPurposes).toEqual(["care", "data"]);
  const sharedView = resolveAppointmentConsent(session, "central", {
    id: "cita-test-2",
    professionalId: "pro-tomas",
  });
  expect(sharedView?.owner).toBe("booking");
  expect(sharedView?.summary.status).toBe("none");

  const issue = adapter.createBookingConsentRequest("central", {
    id: "cita-legacy",
    privateToken: "pt-legacy",
    professionalId: "pro-tomas",
    patient: contact,
  });
  expect(issue.status).toBe("valid");
  if (issue.status !== "valid") return;
  const legacyToken = issue.data.request.token;
  const legacyDirectToken = issue.data.request.directToken;
  const legacyManualSuffix = legacyToken.replace(/^consent-/, "");
  expectOpaqueDeliveredToken(legacyDirectToken, legacyToken);
  const legacyGuess = `direct-${legacyManualSuffix}`;
  const guessedReview = adapter.reviewConsentRequest(legacyGuess);
  expect(guessedReview.status).toBe("valid");
  if (guessedReview.status === "valid") {
    expect(guessedReview.data.status).toBe("invalid");
  }
  const failedRenewal = adapter.requestConsentEmail(legacyToken, {
    simulateFailure: true,
  });
  expect(failedRenewal.status).toBe("valid");
  if (failedRenewal.status === "valid") {
    expect(failedRenewal.data.sent).toBe(false);
    expect(failedRenewal.data.message).toBe(
      "Si corresponde, recibirás un enlace en tu correo.",
    );
  }
  const stateBeforeRenewal = readPatientsState("central");
  const legacyBeforeRenewal = stateBeforeRenewal.bookingConsentRecords.find(
    (item) => item.bookingId === "cita-legacy",
  );
  expect(legacyBeforeRenewal?.requests.at(-1)?.directToken).toBe(legacyDirectToken);
  expect(adapter.reviewConsentRequest(legacyDirectToken)).toMatchObject({
    status: "valid",
    data: { status: "ready" },
  });
  const renewed = adapter.requestConsentEmail(legacyToken);
  expect(renewed.status).toBe("valid");
  if (renewed.status === "valid") {
    expect(renewed.data.sent).toBe(true);
  }
  const stateAfterRenewal = readPatientsState("central");
  const activeDirectToken = stateAfterRenewal.bookingConsentRecords
    .find((item) => item.bookingId === "cita-legacy")
    ?.requests.at(-1)?.directToken ?? "";
  expectOpaqueDeliveredToken(activeDirectToken, legacyToken);
  expect(activeDirectToken).not.toBe(legacyDirectToken);
  const supersededReview = adapter.reviewConsentRequest(legacyDirectToken);
  expect(supersededReview.status).toBe("valid");
  if (supersededReview.status === "valid") {
    expect(supersededReview.data.status).toBe("invalid");
  }
  expect(adapter.verifyConsentRequest(legacyDirectToken).status).toBe("invalid");
  const stateBeforeDirectOpen = readPatientsState("central");
  const manualReview = adapter.reviewConsentRequest(legacyToken);
  expect(manualReview.status).toBe("valid");
  if (manualReview.status === "valid") {
    expect(manualReview.data.status).toBe("request_only");
  }
  const review = adapter.reviewConsentRequest(activeDirectToken);
  expect(review.status).toBe("valid");
  if (review.status === "valid") {
    expect(review.data.status).toBe("ready");
  }
  const verifiedLink = adapter.verifyConsentRequest(activeDirectToken);
  expect(verifiedLink.status).toBe("valid");
  if (verifiedLink.status !== "valid") return;
  expect(verifiedLink.data.history).toHaveLength(0);
  expect(readPatientsState("central")).toEqual(stateBeforeDirectOpen);
  const response = adapter.recordConsentResponse(activeDirectToken, {
    care: "accept",
    data: "accept",
    marketing: "accept",
  });
  expect(response.status).toBe("valid");
  if (response.status !== "valid") return;
  expect(response.data.events).toHaveLength(1);
  expect(response.data.events[0]?.purpose).toBe("marketing");
  expect(response.data.events[0]?.channel).toBe("consent_link");
  expect(response.data.current).toEqual({
    care: "granted",
    data: "granted",
    marketing: "granted",
  });
  const marketingToken = response.data.unsubscribeToken ?? "";
  expect(marketingToken.startsWith(`baja-central-res-${firstBookingId}-`)).toBe(true);
  state = readPatientsState("central");
  const legacy = state.bookingConsentRecords.find(
    (item) => item.bookingId === "cita-legacy",
  );
  expect(legacy?.consentOwnerBookingId).toBe(firstBookingId);
  expect(legacy?.consent).toEqual([]);
  const canonical = state.bookingConsentRecords.find(
    (item) => item.bookingId === firstBookingId,
  );
  expect(canonical?.consent).toHaveLength(3);
  expect(canonical?.consent[2]?.channel).toBe("consent_link");
  expect(canonical?.consent.map((event) => event.id)).toEqual(
    first.data.events.concat(response.data.events).map((event) => event.id),
  );

  const createdPatient = adapter.createPatient(session, "central", {
    fullName: "Nora Reconciliada",
    rut: contact.rut,
    email: contact.email,
    phone: contact.phone,
  });
  expect(createdPatient.status).toBe("valid");
  if (createdPatient.status !== "valid") return;
  const patientId = createdPatient.data.id;
  const verifiedPatient = adapter.verifyPatient(session, "central", patientId, {
    method: "email_code",
    code: "482913",
  });
  expect(verifiedPatient.status).toBe("valid");
  state = readPatientsState("central");
  const patient = state.patients.find((item) => item.id === patientId);
  expect(patient?.status).toBe("verified");
  expect(patient?.consent.map((event) => event.id)).toEqual(
    canonical?.consent.map((event) => event.id),
  );
  expect(patient?.consent.map((event) => event.channel)).toEqual([
    "autoagenda",
    "autoagenda",
    "consent_link",
  ]);
  expect(patient?.unsubscribeToken).toBe(marketingToken);
  for (const record of state.bookingConsentRecords.filter((item) =>
    [firstBookingId, "cita-test-2", "cita-legacy"].includes(item.bookingId),
  )) {
    expect(record.patientId).toBe(patientId);
    expect(record.consent).toEqual([]);
    expect(record.consentOwnerBookingId).toBeUndefined();
  }

  const preference = adapter.reviewMarketingToken(marketingToken);
  expect(preference.status).toBe("valid");
  if (preference.status === "valid") {
    expect(preference.data.marketing).toBe("granted");
  }
  const withdrawn = adapter.withdrawMarketing(marketingToken);
  expect(withdrawn.status).toBe("valid");
  if (withdrawn.status === "valid") {
    expect(withdrawn.data.preference.marketing).toBe("withdrawn");
  }
  state = readPatientsState("central");
  const afterPatient = state.patients.find((item) => item.id === patientId);
  expect(afterPatient?.consent).toHaveLength(4);
  expect(afterPatient?.consent[0]?.id).toBe(canonical?.consent[0]?.id);
  expect(afterPatient?.consent[3]?.purpose).toBe("marketing");
  expect(afterPatient?.consent[3]?.decision).toBe("withdrawn");
  expect(afterPatient?.consent[3]?.channel).toBe("email_link");
});

test("D-082 stale linked booking recipient is denied after contact update while current contact uses history", async () => {
  test.setTimeout(30_000);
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
  const { readPatientsState } = await import(
    "../../resources/js/Features/Patients/storage"
  );
  const adapter = createMockPatientsAdapter();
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
  const oldEmail = "elena.old@demo.test";
  const newEmail = "elena.new@demo.test";
  const contact = {
    givenName: "Elena",
    rut: "20123456-5",
    email: oldEmail,
    phone: "+56 9 5555 0303",
  };

  const started = adapter.beginSelfBookingVerification("central", {
    professionalId: "pro-tomas",
    patient: contact,
  });
  expect(started.status).toBe("valid");
  if (started.status !== "valid") return;
  const verified = adapter.verifySelfBookingRecipient(started.data.proofToken, "482913");
  expect(verified.status).toBe("valid");
  const booked = adapter.commitSelfBookingConsent(started.data.proofToken, {
    bookingId: "cita-c15-1",
    privateToken: "pt-c15-1",
    professionalId: "pro-tomas",
    patient: contact,
    choices: { care: "accept", data: "accept", marketing: "" },
  });
  expect(booked.status).toBe("valid");

  const created = adapter.createPatient(session, "central", {
    fullName: "Elena Historial",
    rut: contact.rut,
    email: oldEmail,
    phone: contact.phone,
  });
  expect(created.status).toBe("valid");
  if (created.status !== "valid") return;
  const patientId = created.data.id;
  const verifiedPatient = adapter.verifyPatient(session, "central", patientId, {
    method: "email_code",
    code: "482913",
  });
  expect(verifiedPatient.status).toBe("valid");
  let state = readPatientsState("central");
  let booking = state.bookingConsentRecords.find(
    (item) => item.bookingId === "cita-c15-1",
  );
  expect(booking?.patientId).toBe(patientId);
  expect(booking?.verifiedEmail).toBe(oldEmail);
  const oldCopy = adapter.copyBookingConsentLink(session, "central", "cita-c15-1");
  expect(oldCopy.status).toBe("valid");
  if (oldCopy.status !== "valid") return;
  const oldToken = oldCopy.data.request.token;

  const updated = adapter.updateContact(session, "central", patientId, {
    email: newEmail,
    phone: "+56 9 5555 0304",
  });
  expect(updated.status).toBe("valid");
  state = readPatientsState("central");
  booking = state.bookingConsentRecords.find((item) => item.bookingId === "cita-c15-1");
  let patient = state.patients.find((item) => item.id === patientId);
  expect(patient?.status).toBe("provisional");
  expect(booking?.patientId).toBe(patientId);
  expect(booking?.verifiedEmail).toBeNull();
  expect(state.revokedTokens).toContain(oldToken);
  expect(patient?.unsubscribeToken).toBeTruthy();
  expect(patient?.contactVerificationRequired).toBe(true);
  const consentBefore = JSON.stringify(patient?.consent);
  const patientTokenBefore = patient?.unsubscribeToken ?? null;
  const requestsBefore = booking?.requests.length ?? 0;
  const patientRequestsBefore = patient?.consentRequests.length ?? 0;

  const oldReview = adapter.reviewConsentRequest(oldToken);
  expect(oldReview.status).toBe("valid");
  if (oldReview.status === "valid") {
    expect(oldReview.data.status).toBe("revoked");
  }
  const oldVerify = adapter.verifyConsentRequest(oldToken);
  expect(oldVerify.status).toBe("invalid");
  const oldResponse = adapter.recordConsentResponse(oldToken, {
    care: "decline",
    data: "decline",
    marketing: "accept",
  });
  expect(oldResponse.status).toBe("invalid");

  expect(adapter.copyBookingConsentLink(session, "central", "cita-c15-1").status).toBe(
    "invalid",
  );
  expect(
    adapter.sendBookingConsentRequest(session, "central", "cita-c15-1").status,
  ).toBe("invalid");
  expect(
    adapter.createBookingConsentRequest("central", {
      id: "cita-c15-1",
      privateToken: booking!.privateToken,
      professionalId: "pro-tomas",
      patient: contact,
    }).status,
  ).toBe("invalid");
  expect(
    adapter.retryBookingConsentSend("central", "cita-c15-1", booking!.privateToken)
      .status,
  ).toBe("invalid");

  // New unverified contact cannot request, redeem or overwrite canonical history.
  const blockedCopy = adapter.copyConsentLink(session, "central", patientId);
  expect(blockedCopy.status).toBe("invalid");
  if (blockedCopy.status === "invalid") {
    expect(blockedCopy.message).toContain("Verifica la identidad y el contacto");
  }
  const blockedSend = adapter.sendConsentRequest(session, "central", patientId);
  expect(blockedSend.status).toBe("invalid");
  if (blockedSend.status === "invalid") {
    expect(blockedSend.message).toContain("Verifica la identidad y el contacto");
  }
  const blockedRepresentative = adapter.verifyPatient(session, "central", patientId, {
    method: "representative",
    representativeName: "Elena Representante",
    representativeRelationship: "parent",
    declaration: true,
  });
  expect(blockedRepresentative.status).toBe("invalid");
  if (blockedRepresentative.status === "invalid") {
    expect(blockedRepresentative.message).toContain("contacto personal");
  }
  const afterRepresentativeState = readPatientsState("central");
  const afterRepresentativePatient = afterRepresentativeState.patients.find(
    (item) => item.id === patientId,
  );
  expect(afterRepresentativePatient?.status).toBe("provisional");
  expect(afterRepresentativePatient?.contactVerificationRequired).toBe(true);
  expect(afterRepresentativePatient?.verifiedEmail).toBeNull();
  expect(afterRepresentativePatient?.representative).toBeNull();
  expect(JSON.stringify(afterRepresentativePatient?.consent)).toBe(consentBefore);
  expect(afterRepresentativePatient?.consentRequests.length).toBe(patientRequestsBefore);
  const afterRepOldReview = adapter.reviewConsentRequest(oldToken);
  expect(afterRepOldReview.status).toBe("valid");
  if (afterRepOldReview.status === "valid") {
    expect(afterRepOldReview.data.status).toBe("revoked");
  }
  expect(adapter.verifyConsentRequest(oldToken).status).toBe("invalid");
  expect(adapter.copyConsentLink(session, "central", patientId).status).toBe("invalid");
  expect(adapter.sendConsentRequest(session, "central", patientId).status).toBe("invalid");
  const selfStart = adapter.beginSelfBookingVerification("central", {
    professionalId: "pro-tomas",
    patient: {
      givenName: "Elena",
      rut: contact.rut,
      email: newEmail,
      phone: "+56 9 5555 0304",
    },
  });
  expect(selfStart.status).toBe("valid");
  if (selfStart.status === "valid") {
    const selfVerified = adapter.verifySelfBookingRecipient(
      selfStart.data.proofToken,
      "482913",
    );
    expect(selfVerified.status).toBe("valid");
    if (selfVerified.status === "valid") {
      expect(selfVerified.data.patientName).not.toBe("Elena Historial");
      expect(selfVerified.data.history).toEqual([]);
      expect(selfVerified.data.current).toEqual({
        care: "undeclared",
        data: "undeclared",
        marketing: "undeclared",
      });
    }
  }

  state = readPatientsState("central");
  booking = state.bookingConsentRecords.find((item) => item.bookingId === "cita-c15-1");
  patient = state.patients.find((item) => item.id === patientId);
  expect(booking?.requests.length).toBe(requestsBefore);
  expect(patient?.consentRequests.length).toBe(patientRequestsBefore);
  expect(booking?.verifiedEmail).toBeNull();
  expect(JSON.stringify(patient?.consent)).toBe(consentBefore);
  expect(patient?.unsubscribeToken ?? null).toBe(patientTokenBefore);

  // Independent staff verification establishes the new contact; normal link preserves history.
  const reverified = adapter.verifyPatient(session, "central", patientId, {
    method: "email_code",
    code: "482913",
  });
  expect(reverified.status).toBe("valid");
  if (reverified.status === "valid") {
    expect(reverified.data.status).toBe("verified");
    expect(reverified.data.verifiedEmail).toBe(newEmail);
    expect(reverified.data.contactVerificationRequired).toBeUndefined();
  }
  const currentSend = adapter.sendConsentRequest(session, "central", patientId);
  expect(currentSend.status).toBe("valid");
  if (currentSend.status !== "valid") return;
  const currentManualToken = currentSend.data.request.token;
  const currentToken = currentSend.data.request.directToken;
  expectOpaqueDeliveredToken(currentToken, currentManualToken);
  const currentGuess = `direct-${currentManualToken.replace(/^consent-/, "")}`;
  const guessReview = adapter.reviewConsentRequest(currentGuess);
  expect(guessReview.status).toBe("valid");
  if (guessReview.status === "valid") {
    expect(guessReview.data.status).toBe("invalid");
  }
  const currentReview = adapter.reviewConsentRequest(currentToken);
  expect(currentReview.status).toBe("valid");
  if (currentReview.status === "valid") {
    expect(currentReview.data.status).toBe("ready");
  }
  const currentVerify = adapter.verifyConsentRequest(currentToken);
  expect(currentVerify.status).toBe("valid");
  if (currentVerify.status === "valid") {
    expect(currentVerify.data.patientName).toBe("Elena Historial");
    expect(currentVerify.data.history).toHaveLength(2);
    expect(currentVerify.data.current).toEqual({
      care: "granted",
      data: "granted",
      marketing: "undeclared",
    });
  }
  const currentResponse = adapter.recordConsentResponse(currentToken, {
    care: "decline",
    data: "accept",
    marketing: "decline",
  });
  expect(currentResponse.status).toBe("valid");
  if (currentResponse.status === "valid") {
    expect(currentResponse.data.current).toEqual({
      care: "withdrawn",
      data: "granted",
      marketing: "declined",
    });
  }
  expect(adapter.copyBookingConsentLink(session, "central", "cita-c15-1").status).toBe(
    "invalid",
  );
});

test("D-082 representative verified mailbox booking link records representative attribution", async () => {
  test.setTimeout(30_000);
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
  const { readPatientsState } = await import(
    "../../resources/js/Features/Patients/storage"
  );
  const adapter = createMockPatientsAdapter();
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
  const contact = {
    givenName: "Paula",
    rut: "11111111-1",
    email: "paula.araya@demo.test",
    phone: "+56 9 3333 0003",
  };
  const started = adapter.beginSelfBookingVerification("central", {
    professionalId: "pro-camila",
    patient: contact,
  });
  expect(started.status).toBe("valid");
  if (started.status !== "valid") return;
  const verified = adapter.verifySelfBookingRecipient(started.data.proofToken, "482913");
  expect(verified.status).toBe("valid");
  if (verified.status === "valid") {
    expect(verified.data.declarant).toBe("representative");
    expect(verified.data.declarantName).toBe("Paula Araya");
    expect(verified.data.representativeRelationship).toBe("parent");
  }
  const booked = adapter.commitSelfBookingConsent(started.data.proofToken, {
    bookingId: "cita-c15-rep-1",
    privateToken: "pt-c15-rep-1",
    professionalId: "pro-camila",
    patient: contact,
    choices: { care: "", data: "", marketing: "" },
  });
  expect(booked.status).toBe("valid");
  if (booked.status === "valid") {
    expect(booked.data.linkedPatientId).toBe("pac-central-003");
  }
  const copy = adapter.copyBookingConsentLink(admin, "central", "cita-c15-rep-1");
  expect(copy.status).toBe("valid");
  if (copy.status !== "valid") return;
  expect(copy.data.request.recipient).toBe("representative");
  expect(copy.data.request.recipientName).toBe("Paula Araya");
  const token = copy.data.request.token;
  const manualReview = adapter.reviewConsentRequest(token);
  expect(manualReview.status).toBe("valid");
  if (manualReview.status === "valid") {
    expect(manualReview.data.status).toBe("request_only");
  }
  const sent = adapter.sendBookingConsentRequest(admin, "central", "cita-c15-rep-1");
  expect(sent.status).toBe("valid");
  if (sent.status !== "valid") return;
  const directToken = sent.data.request.directToken;
  expectOpaqueDeliveredToken(directToken, token);
  const guessReview = adapter.reviewConsentRequest(
    `direct-${token.replace(/^consent-/, "")}`,
  );
  expect(guessReview.status).toBe("valid");
  if (guessReview.status === "valid") {
    expect(guessReview.data.status).toBe("invalid");
  }
  const review = adapter.reviewConsentRequest(directToken);
  expect(review.status).toBe("valid");
  if (review.status === "valid") {
    expect(review.data.status).toBe("ready");
  }
  const linked = adapter.verifyConsentRequest(directToken);
  expect(linked.status).toBe("valid");
  if (linked.status === "valid") {
    expect(linked.data.patientName).toBe("Sofía Araya");
    expect(linked.data.declarant).toBe("representative");
    expect(linked.data.declarantName).toBe("Paula Araya");
    expect(linked.data.representativeName).toBe("Paula Araya");
    expect(linked.data.representativeRelationship).toBe("parent");
  }
  const response = adapter.recordConsentResponse(directToken, {
    care: "accept",
    data: "accept",
    marketing: "accept",
  });
  expect(response.status).toBe("valid");
  if (response.status !== "valid") return;
  expect(response.data.declarant).toBe("representative");
  expect(response.data.declarantName).toBe("Paula Araya");
  expect(response.data.representativeRelationship).toBe("parent");
  expect(response.data.events.length).toBeGreaterThan(0);
  for (const event of response.data.events) {
    expect(event.channel).toBe("consent_link");
    expect(event.declarant).toBe("representative");
    expect(event.declarantName).toBe("Paula Araya");
    expect(event.representativeRelationship).toBe("parent");
    expect(event.declarantName).not.toBe("Paula");
  }
  const state = readPatientsState("central");
  const sofia = state.patients.find((item) => item.id === "pac-central-003");
  expect(sofia?.consent.slice(-response.data.events.length)).toEqual(response.data.events);
});

test("scoped practice isolation, forced states, normal preview hides QA controls, and responsive theme", async ({
  page,
}) => {
  test.setTimeout(45_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00"));
  await signIn(page, "second_practice");
  await openPatients(page);
  await expect(page.getByTestId("patients-row")).toHaveCount(2);
  await expect(page.getByTestId("patients-status")).toContainText(
    "Mostrando 1–2 de 2 pacientes · Página 1 de 1",
  );
  await expect(page.getByTestId("patients-list")).toContainText("Fernanda Lagos");
  await expect(page.getByTestId("patients-list")).toContainText("Andrés Cárdenas");
  await expect(page.getByTestId("patients-list")).not.toContainText("Josefa Herrera");

  // Clinical administrators see only care-related patients from their practice.
  await switchProfile(page, "admin");
  await expect(page.getByTestId("identity-shell")).toBeVisible();
  await openPatients(page);
  await expect(page.getByTestId("patients-row")).toHaveCount(2);
  await expect(page.getByTestId("patients-list")).toContainText("Sofía Araya");
  await expect(page.getByTestId("patients-list")).toContainText("Valentina Cruz");
  await expect(page.getByTestId("patients-list")).not.toContainText("Camila Muñoz");

  // Forced loading/error/forbidden states plus retry.
  await switchProfile(page, "professional");
  await openPatients(page);
  await expect(page.getByTestId("patients-qa-probe")).toBeVisible();
  await page.getByTestId("patients-access-probe").click();
  await expect(page.getByTestId("patients-access-probe-result")).toContainText(
    "No tiene acceso a la ficha",
  );
  const forced = page.locator("#preview-forced-state");
  await forced.selectOption("loading");
  await expect(page.getByTestId("patients-loading")).toBeVisible();
  await forced.selectOption("error");
  await expect(page.getByTestId("patients-error")).toContainText("No fue posible cargar");
  await page.getByTestId("patients-retry").click();
  await expect(page.getByTestId("patients-row").first()).toBeVisible();
  await forced.selectOption("forbidden");
  await expect(page.getByTestId("patients-forbidden")).toContainText("Permiso denegado");
  await page.getByTestId("patients-retry").click();
  await expect(page.getByTestId("patients-row").first()).toBeVisible();

  // Mobile layout and dark theme on the patient detail.
  await page.setViewportSize({ width: 390, height: 844 });
  await openPatientByName(page, "Isidora Paredes");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByTestId("theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByTestId("patient-detail")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  // Normal preview and ?qa=1 never expose QA-only synthetic controls.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  for (const url of ["/preview", "/preview?qa=1"]) {
    await page.goto(url);
    await page.locator("#signin-username").fill("pro");
    await page.locator("#signin-password").fill("demo-pro");
    await page.getByTestId("signin-submit").click();
    await page.getByTestId("nav-patients").click();
    await expect(page.getByTestId("patients-panel")).toBeVisible();
    await page.locator("#patients-search").fill("Isidora Paredes");
    const row = page.getByTestId("patients-row").filter({ hasText: "Isidora Paredes" });
    await row.getByTestId("patients-open").click();
    await expect(page.getByTestId("patient-detail")).toBeVisible();
    await expect(page.getByTestId("patient-access-probe")).toHaveCount(0);
    await expect(page.getByTestId("patients-access-probe")).toHaveCount(0);
    await expect(page.getByTestId("patient-invite-simulate-failure")).toHaveCount(0);
    await expect(page.getByTestId("patient-verify-code-hint")).toHaveCount(0);
  }
});

test("recipient consent link verifies identity, saves independent choices and keeps marketing scoped", async ({
  page,
}) => {
  test.setTimeout(75_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));

  // Cold fixture links: invalid, expired and revoked outcomes never leak patient data.
  for (const [token, status, title, hiddenName, hiddenRut] of [
    ["consent-invalid", "invalid", "Enlace no válido", "Sofía Araya", "11111111-1"],
    ["consent-central-pac-central-004-1", "expired", "Enlace vencido", "Matías Rojas", "18765432-7"],
    ["consent-central-revocada-001", "revoked", "Enlace revocado", "Camila Muñoz", "13579246-2"],
  ] as const) {
    await page.goto(`/preview?consent=${token}`);
    const enrollment = page.getByTestId("invitation-enrollment");
    await expect(enrollment).toBeVisible();
    await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", status);
    await expect(page.getByTestId("invitation-outcome-title")).toHaveText(title);
    await expect(page.getByTestId("invitation-token-input")).toHaveCount(0);
    const text = (await enrollment.innerText()) ?? "";
    expect(text).not.toContain(hiddenName);
    expect(text).not.toContain(hiddenRut);
  }

  // Copied representative shortcut is request-only: no proof code or early patient data.
  await page.goto("/preview?qa=tools&consent=consent-central-pac-central-003-1");
  const enrollment = page.getByTestId("invitation-enrollment");
  await expect(enrollment).toBeVisible();
  await expect(page.getByTestId("invitation-token-input")).toHaveCount(0);
  await expect(page.getByTestId("invitation-practice-name")).toHaveText("Centro Kinésico Central");
  await expect(page.getByTestId("invitation-request-only")).toBeVisible();
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  let pendingText = (await enrollment.innerText()) ?? "";
  expect(pendingText).not.toContain("Sofía");
  expect(pendingText).not.toContain("11111111-1");
  expect(pendingText).not.toContain("Paula Araya");
  await expect(page.locator("#invitation-rep-code")).toHaveCount(0);
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  await expect(page.getByTestId("invitation-request-email")).toHaveText(
    "Enviar enlace a mi correo",
  );
  await requestConsentEmailFromShortcut(page);
  await openLatestConsentEmail(page);
  await expect(page.getByTestId("invitation-verified-name")).toHaveText("Sofía Araya");
  await expect(page.getByTestId("invitation-privacy-summary")).toContainText(
    "El profesional responsable de la consulta actúa como responsable del tratamiento.",
  );
  await expect(page.getByTestId("invitation-privacy-toggle")).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("invitation-privacy-notice")).toContainText(
    "v1.1-borrador-2026-12",
  );
  await expect(page.getByTestId("invitation-privacy-notice")).toContainText(
    "Centro Kinésico Central",
  );
  await expect(page.getByTestId("invitation-privacy-notice")).toContainText(
    "El profesional responsable de la consulta actúa como responsable del tratamiento.",
  );
  await expect(page.getByTestId("invitation-transactional-note")).toHaveCount(0);
  await expect(page.getByTestId("invitation-privacy-notice")).toContainText(
    "comunicaciones necesarias de la reserva y la atención se mantienen",
  );
  for (const purpose of ["care", "data", "marketing"]) {
    await expect(page.locator(`#invitation-consent-${purpose}-accept`)).not.toBeChecked();
    await expect(page.locator(`#invitation-consent-${purpose}-decline`)).not.toBeChecked();
  }
  await expect(page.getByTestId("invitation-consent-submit")).toBeDisabled();

  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-decline").check();
  await page.locator("#invitation-consent-marketing-accept").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-consent-confirmation")).toContainText(
    "Resumen de tus decisiones",
  );
  await expect(page.getByTestId("invitation-saved-care")).toContainText("Aceptado");
  await expect(page.getByTestId("invitation-saved-data")).toContainText("Retirado");
  await expect(page.getByTestId("invitation-saved-marketing")).toContainText("Aceptado");
  await expect(page.getByTestId("invitation-consent-declarant-summary")).toContainText(
    "Paula Araya (Representante autorizado/a)",
  );
  await expect(page.getByTestId("invitation-consent-date")).toContainText("15/12/2026");
  const unsubscribeHref = await page
    .getByTestId("invitation-unsubscribe-link")
    .getAttribute("href");
  expect(unsubscribeHref).toContain("/preview?marketing=baja-central-pac-central-003-1");
  await expect(page.getByTestId("invitation-history")).toContainText("v1.0-borrador-2026-12");
  await expect(page.getByTestId("invitation-history")).toContainText(
    "Enlace de consentimiento · v1.1-borrador-2026-12",
  );
  const careHistory = page
    .getByTestId("invitation-history")
    .locator("li")
    .filter({ hasText: "Consentimiento para la atención · Aceptado" });
  await expect(careHistory).toHaveCount(2);
  await expect(careHistory.filter({ hasText: "v1.1-borrador-2026-12" })).toHaveCount(1);
  await expect(page.getByTestId("invitation-history")).not.toContainText("consent-central-");
  await expect(page.getByTestId("invitation-consent-submit")).toHaveCount(0);
  await expect(page.locator("#invitation-consent-care-accept")).toHaveCount(0);

  // Scoped marketing unsubscribe link opens its standalone confirmation without portal access.
  await page.getByTestId("invitation-unsubscribe-link").click();
  await expect(page.getByTestId("marketing-preferences")).toBeVisible();
  await expect(page.getByTestId("marketing-token-input")).toHaveCount(0);
  await expect(page.getByTestId("marketing-current")).toHaveText("Aceptado");
  const preferenceText = await page.getByTestId("marketing-preferences").innerText();
  expect(preferenceText).not.toContain("Sofía");
  expect(preferenceText).not.toContain("11111111-1");
  await page.getByTestId("marketing-withdraw-open").click();
  const directConfirm = page.getByRole("dialog", {
    name: "Confirmar baja de comunicaciones de marketing",
  });
  await expect(directConfirm).toBeVisible();
  await page.getByTestId("marketing-withdraw-confirm").click();
  await expect(directConfirm).toHaveCount(0);
  const ackDialog = page.getByRole("dialog", { name: "Baja de marketing registrada" });
  await expect(ackDialog).toBeVisible();
  await expect(ackDialog.getByTestId("operation-ack-message")).toContainText(
    "Baja de comunicaciones de marketing registrada",
  );
  await expect(ackDialog.getByTestId("operation-ack-message")).toContainText(
    "comunicaciones necesarias de la reserva y la atención se mantienen",
  );
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect.poll(() =>
    page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]'))),
  ).toBe(true);
  const directAccept = ackDialog.getByTestId("operation-ack-accept");
  await directAccept.focus();
  await page.keyboard.press("Enter");
  await expect(ackDialog).toHaveCount(0);
  await expect(page.getByTestId("marketing-current")).toHaveText("Retirado");
  await expect(page.getByTestId("marketing-preference")).toBeFocused();

  // Provisional recipient in the other practice renews via the same code-free delivered link.
  await page.goto("/preview?qa=tools&consent=consent-norte-pac-norte-002-1");
  await expect(enrollment).toBeVisible();
  await expect(page.getByTestId("invitation-practice-name")).toHaveText("Clínica Norte");
  await expect(page.getByTestId("invitation-request-only")).toBeVisible();
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  let nortePending = (await enrollment.innerText()) ?? "";
  expect(nortePending).not.toContain("Andrés");
  expect(nortePending).not.toContain("7777777-6");
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  await requestConsentEmailFromShortcut(page);
  await openLatestConsentEmail(page);
  await expect(page.getByTestId("invitation-verified-name")).toHaveText("Andrés Cárdenas");
  await expect(page.getByTestId("invitation-privacy-notice")).toContainText("Clínica Norte");
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-saved-marketing")).toContainText("Rechazado");
  await expect(page.getByTestId("invitation-unsubscribe-link")).toHaveCount(0);
  await expect(page.getByTestId("invitation-no-portal")).toContainText("Sin portal clínico");
});

test("dynamic consent link opens in the same runtime and updates staff status without reload", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00"));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page, "professional");
  await openPatients(page);
  await openPatientByName(page, "Josefa Herrera");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-consent-panel")).toBeVisible();
  await page.getByTestId("patient-consent-copy").click();
  await expect(page.getByTestId("operation-toast-message")).toHaveText("Enlace copiado.");
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const token = new URL(link).searchParams.get("consent") ?? "";
  expect(token).toBe("consent-central-pac-central-001-1");
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Enlace generado");
  await page.evaluate(() => {
    (window as unknown as { __inRuntimeSentinel?: string }).__inRuntimeSentinel = "alive";
  });

  // Open the copied shortcut without reloading; it requests a fresh email and never shows choices.
  await openConsentTokenInRuntime(page, token);
  await expect(page.getByTestId("invitation-enrollment")).toBeVisible();
  await expect(page.getByTestId("invitation-token-input")).toHaveCount(0);
  await expect(page.getByTestId("invitation-practice-name")).toHaveText("Centro Kinésico Central");
  await requestConsentEmailFromShortcut(page);
  await openLatestConsentEmail(page);
  await expect(page.getByTestId("invitation-verified-name")).toHaveText("Josefa Herrera");
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("invitation-consent-simulate-failure").check();
  await page.getByTestId("invitation-consent-submit").click();
  await expect(page.getByTestId("invitation-consent-error")).toContainText("No se pudo guardar");
  await expect(page.getByTestId("invitation-consent-confirmation")).toHaveCount(0);
  await expect(page.locator("#invitation-consent-care-accept")).toBeChecked();
  await page.getByTestId("invitation-consent-simulate-failure").uncheck();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-consent-confirmation")).toContainText(
    "Resumen de tus decisiones",
  );
  await expect(page.getByTestId("invitation-saved-care")).toContainText("Aceptado");
  await expect(page.getByTestId("invitation-saved-data")).toContainText("Aceptado");
  await expect(page.getByTestId("invitation-saved-marketing")).toContainText("Rechazado");

  // Staff status reflects the recipient response in the same runtime without browser reload.
  await page.getByTestId("public-back-intranet").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  expect(
    await page.evaluate(
      () => (window as unknown as { __inRuntimeSentinel?: string }).__inRuntimeSentinel,
    ),
  ).toBe("alive");
  await openPatientByName(page, "Josefa Herrera");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-preference-care")).toContainText("Aceptado");
  await expect(page.getByTestId("patient-preference-data")).toContainText("Aceptado");
  await expect(page.getByTestId("patient-preference-marketing")).toContainText("Rechazado");
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Respondida");
  await page.getByTestId("patient-consent-history-disclosure-toggle").click();
  await expect(page.getByTestId("patient-consent-history")).toContainText(
    "Consentimiento para la atención · Aceptado",
  );
  await expect(page.getByTestId("patient-consent-history")).toContainText(
    "Enlace de consentimiento · v1.1-borrador-2026-12",
  );
  await expect(page.getByTestId("patient-consent-request-history")).toContainText(
    "Solicitud · Respondida",
  );

  const storage = await page.evaluate(() => {
    const entries: Record<string, string> = {};
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key) {
        entries[key] = localStorage.getItem(key) ?? "";
      }
    }
    return { keys: Object.keys(entries), values: Object.values(entries).join("|") };
  });
  expect(storage.keys.some((key) => key.includes("patients") || key.includes("consent"))).toBe(false);
  expect(storage.values).not.toContain("Josefa");
});
test("D-079 delivered email links open choices directly; copied shortcuts stay request-only and bounded", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));

  // Copied fixture shortcut is request-only and never reveals choices or identity.
  expectOpaqueDeliveredToken(FIXTURE_CONSENT.patientDelivered, FIXTURE_CONSENT.patientManual);
  await page.goto(`/preview?consent=${FIXTURE_CONSENT.patientManual}`);
  await expect(page.getByTestId("invitation-request-only")).toBeVisible();
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  await expect(page.locator("#invitation-consent-care-accept")).toHaveCount(0);
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  const shortcutText = (await page.getByTestId("invitation-enrollment").innerText()) ?? "";
  expect(shortcutText).not.toContain("Camila Muñoz");
  expect(shortcutText).not.toContain("13579246-2");

  // Legacy prefix-transformed guess is denied; only the opaque delivered link works.
  const legacyPatientGuess = `direct-${FIXTURE_CONSENT.patientManual.replace(/^consent-/, "")}`;
  await page.goto(`/preview?consent=${legacyPatientGuess}`);
  await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", "invalid");
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);

  // Direct email link for a previously verified patient opens choices without codes.
  await page.goto(`/preview?consent=${FIXTURE_CONSENT.patientDelivered}`);
  await expect(page.getByTestId("invitation-verified")).toBeVisible();
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  await expect(page.locator("#invitation-rep-code")).toHaveCount(0);
  await expect(page.getByTestId("invitation-verified-name")).toHaveText("Camila Muñoz");
  for (const purpose of ["care", "data", "marketing"]) {
    await expect(page.locator(`#invitation-consent-${purpose}-accept`)).not.toBeChecked();
    await expect(page.locator(`#invitation-consent-${purpose}-decline`)).not.toBeChecked();
  }
  await expect(page.getByTestId("invitation-consent-submit")).toBeDisabled();
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await expect(page.getByTestId("invitation-consent-submit")).toBeEnabled();
  await page.getByTestId("invitation-consent-submit").evaluate((element: HTMLElement) => {
    element.click();
    element.click();
  });
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-consent-confirmation")).toContainText(
    "Resumen de tus decisiones",
  );
  await expect(page.getByTestId("invitation-saved-care")).toContainText("Aceptado");
  await expect(page.getByTestId("invitation-saved-data")).toContainText("Aceptado");
  await expect(page.getByTestId("invitation-saved-marketing")).toContainText("Retirado");
  await expect(page.getByTestId("invitation-consent-error")).toHaveCount(0);
  await expect(page.getByTestId("invitation-consent-submit")).toHaveCount(0);
  await expect(page.locator("#invitation-consent-care-accept")).toHaveCount(0);
  await expect(page.getByTestId("invitation-consent-date")).toContainText("15/12/2026");
  await expect(page.getByTestId("invitation-no-portal")).toContainText("Sin portal clínico");

  // Used direct link is bounded on a later open and cannot overwrite the receipt.
  await page.evaluate(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("consent", "consent-invalid");
    window.history.pushState({ consent: "consent-invalid" }, "", url.toString());
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", "invalid");
  await page.evaluate((value) => {
    const url = new URL(window.location.href);
    url.searchParams.set("consent", value);
    window.history.pushState({ consent: value }, "", url.toString());
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, FIXTURE_CONSENT.patientDelivered);
  await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", "responded");
  await expect(page.getByTestId("invitation-outcome-title")).toHaveText("Enlace ya utilizado");
  await page.evaluate((value) => {
    const url = new URL(window.location.href);
    url.searchParams.set("consent", value);
    window.history.pushState({ consent: value }, "", url.toString());
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, FIXTURE_CONSENT.patientManual);
  await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", "responded");
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);

  // Copied representative shortcut never authenticates or discloses identity.
  expectOpaqueDeliveredToken(
    FIXTURE_CONSENT.representativeDelivered,
    FIXTURE_CONSENT.representativeManual,
  );
  await page.goto(`/preview?consent=${FIXTURE_CONSENT.representativeManual}`);
  await expect(page.getByTestId("invitation-request-only")).toBeVisible();
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  await expect(page.locator("#invitation-rep-name")).toHaveCount(0);
  await expect(page.locator("#invitation-rep-relationship")).toHaveCount(0);
  await expect(page.locator("#invitation-rep-declaration")).toHaveCount(0);
  await expect(page.locator("#invitation-rep-code")).toHaveCount(0);
  const repShortcutText = (await page.getByTestId("invitation-enrollment").innerText()) ?? "";
  expect(repShortcutText).not.toContain("Sofía");
  expect(repShortcutText).not.toContain("Paula Araya");

  // Direct email link for an existing authorized representative opens without codes or fields.
  await page.goto(`/preview?consent=${FIXTURE_CONSENT.representativeDelivered}`);
  await expect(page.getByTestId("invitation-verified")).toBeVisible();
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await expect(page.locator("#invitation-rep-name")).toHaveCount(0);
  await expect(page.locator("#invitation-rep-relationship")).toHaveCount(0);
  await expect(page.locator("#invitation-rep-declaration")).toHaveCount(0);
  await expect(page.locator("#invitation-rep-code")).toHaveCount(0);
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-consent-declarant-summary")).toContainText(
    "Paula Araya (Representante autorizado/a)",
  );
  await expect(page.getByTestId("invitation-saved-care")).toContainText("Aceptado");
  await expect(page.getByTestId("invitation-consent-submit")).toHaveCount(0);

  // Manual shortcut still never authenticates or shows choices.
  await page.goto(`/preview?qa=tools&consent=${FIXTURE_CONSENT.representativeManual}`);
  await expect(page.getByTestId("invitation-request-only")).toBeVisible();
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  await expect(page.locator("#invitation-consent-care-accept")).toHaveCount(0);

  // Successful delivered link also opens choices directly for a provisional recipient.
  expectOpaqueDeliveredToken(FIXTURE_CONSENT.norteDelivered, FIXTURE_CONSENT.norteManual);
  await page.goto(`/preview?consent=${FIXTURE_CONSENT.norteDelivered}`);
  await expect(page.getByTestId("invitation-verified")).toBeVisible();
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  await expect(page.getByTestId("invitation-verified-name")).toHaveText("Andrés Cárdenas");

  // A failed send generated no usable email capability; its copied shortcut can request a fresh email.
  await page.goto("/preview?qa=tools&consent=direct-central-pac-central-007-1");
  await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", "invalid");
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  const failedText = (await page.getByTestId("invitation-enrollment").innerText()) ?? "";
  expect(failedText).not.toContain("Tomás");
  expect(failedText).not.toContain("4444444-5");

  await page.goto("/preview?qa=tools&consent=consent-central-pac-central-007-1");
  await requestConsentEmailFromShortcut(page);
  await openLatestConsentEmail(page);
  await expect(page.getByTestId("invitation-verified-name")).toHaveText("Tomás Bravo");
  const failedDeliveredToken = new URL(page.url()).searchParams.get("consent") ?? "";
  expectOpaqueDeliveredToken(failedDeliveredToken, "consent-central-pac-central-007-1");
});

test("expired delivered consent link can explicitly renew by email without codes", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:16:00Z"));
  await page.goto(`/preview?qa=tools&consent=${FIXTURE_CONSENT.patientDelivered}`);
  await expect(page.getByTestId("invitation-request-only")).toHaveAttribute(
    "data-status",
    "link_expired",
  );
  await expect(page.getByTestId("invitation-request-only-message")).toContainText("expiró");
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  await expect(page.locator("#invitation-consent-care-accept")).toHaveCount(0);
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  const shortcutText = (await page.getByTestId("invitation-enrollment").innerText()) ?? "";
  expect(shortcutText).not.toContain("Camila Muñoz");
  await requestConsentEmailFromShortcut(page);
  await expect(page.locator('[data-testid^="qa-consent-email-link-"]')).toHaveCount(1);
  await openLatestConsentEmail(page);
  const renewedToken = new URL(page.url()).searchParams.get("consent") ?? "";
  expectOpaqueDeliveredToken(renewedToken, FIXTURE_CONSENT.patientManual);
  expect(renewedToken).not.toBe(FIXTURE_CONSENT.patientDelivered);
  await expect(page.getByTestId("invitation-verified-name")).toHaveText("Camila Muñoz");
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  await expect(page.locator("#invitation-consent-care-accept")).not.toBeChecked();
  await expect(page.getByTestId("invitation-consent-submit")).toBeDisabled();

  // The renewed opaque capability supersedes the old one; legacy derived guesses stay denied.
  await openConsentTokenInRuntime(page, FIXTURE_CONSENT.patientDelivered);
  await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", "invalid");
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  const legacyGuess = `direct-${FIXTURE_CONSENT.patientManual.replace(/^consent-/, "")}`;
  await openConsentTokenInRuntime(page, legacyGuess);
  await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", "invalid");
});

test("representative-only patient consent uses the code-free delivered link without account or extra proof", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));
  await signIn(page, "professional");
  await openPatients(page);
  await page.getByTestId("patients-create").click();
  await fillEnrollment(
    page,
    "Paciente Representante",
    "12.345.678-5",
    "representante@demo.test",
    "+56 9 7777 1234",
  );
  await page.getByTestId("patients-save").click();
  await acceptAck(page, "Paciente inscrito en estado provisional.");
  await expect(page.getByTestId("patient-detail")).toBeVisible();
  await page.locator("#patient-verify-method").selectOption("representative");
  await page.locator("#patient-rep-name").fill("Rosa Rojas");
  await page.locator("#patient-rep-relationship").selectOption("parent");
  await page.getByTestId("patient-rep-declaration").check();
  await page.getByTestId("patient-verify-submit").click();
  await acceptAck(page, "Autoridad del representante verificada");
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Verificado");
  await expect(page.getByTestId("patient-representative-summary")).toContainText("Rosa Rojas");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-consent-recipient")).toHaveCount(0);
  await expect(page.getByTestId("patient-consent-recipient-note")).toHaveText(
    "Representante sin contacto verificado.",
  );
  await page.getByTestId("patient-consent-send").click();
  await acceptAck(page, "Solicitud de consentimiento simulada.");
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Enviada");

  // The explicitly delivered link opens neutral choices directly, without codes or an account.
  await expect(page.locator('[data-testid^="qa-consent-email-link-"]')).toHaveCount(1);
  await openLatestConsentEmail(page);
  await expect(page.getByTestId("invitation-verified-name")).toHaveText("Paciente Representante");
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  await expect(page.locator("#invitation-consent-care-accept")).not.toBeChecked();
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-saved-care")).toContainText("Aceptado");
  await expect(page.getByTestId("invitation-saved-data")).toContainText("Aceptado");
  await expect(page.getByTestId("invitation-saved-marketing")).toContainText("Rechazado");
});

test("delivered consent link opens code-free and changed contact requires staff verification before fresh consent", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));
  await signIn(page, "professional");
  await openPatients(page);
  await page.getByTestId("patients-create").click();
  await fillEnrollment(
    page,
    "Paciente Correo",
    "12.345.679-3",
    "correo.paciente@demo.test",
    "+56 9 7777 1235",
  );
  await page.getByTestId("patients-save").click();
  await acceptAck(page, "Paciente inscrito en estado provisional.");
  await expect(page.getByTestId("patient-detail")).toBeVisible();
  await page.locator("#patient-verify-code").fill("482913");
  await page.getByTestId("patient-verify-submit").click();
  await acceptAck(page, "Identidad y contacto verificados");
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Verificado");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await page.getByTestId("patient-consent-send").click();
  await acceptAck(page, "Solicitud de consentimiento simulada.");
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Enviada");

  await expect(page.locator('[data-testid^="qa-consent-email-link-"]')).toHaveCount(1);
  await openLatestConsentEmail(page);
  const deliveredToken = new URL(page.url()).searchParams.get("consent") ?? "";
  expectOpaqueDeliveredToken(deliveredToken);
  expect(deliveredToken).not.toContain("pac-custom-1");
  await expect(page.getByTestId("invitation-verified-name")).toHaveText("Paciente Correo");
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-saved-care")).toContainText("Aceptado");
  await expect(page.getByTestId("invitation-saved-data")).toContainText("Aceptado");
  await expect(page.getByTestId("invitation-saved-marketing")).toContainText("Rechazado");

  await page.getByTestId("public-back-intranet").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  await openPatientByName(page, "Paciente Correo");
  await page.getByTestId("patient-contact-edit").click();
  await page.locator("#patient-contact-email").fill("correo.nuevo@demo.test");
  await page.getByTestId("patient-contact-save").click();
  await acceptAck(page, "Contacto actualizado");
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Provisional");
  await openConsentTokenInRuntime(page, deliveredToken);
  await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", "revoked");
  await expect(page.getByTestId("invitation-outcome-title")).toHaveText("Enlace revocado");
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);

  // The new unverified destination is denied fresh canonical access until staff proof.
  await page.getByTestId("public-back-intranet").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  await openPatientByName(page, "Paciente Correo");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-preference-care")).toContainText("Aceptado");
  await expect(page.getByTestId("patient-preference-data")).toContainText("Aceptado");
  await page.getByTestId("patient-consent-send").click();
  await expect(page.getByTestId("operation-ack")).toHaveCount(1);
  await acceptAck(page, "Verifica la identidad y el contacto del paciente");
  await expect(page.locator('[data-testid^="qa-consent-email-link-"]')).toHaveCount(1);

  // A representative-only declaration fails closed for the changed personal mailbox.
  await page.getByRole("tab", { name: "Ficha" }).click();
  await page.locator("#patient-verify-method").selectOption("representative");
  await page.locator("#patient-rep-name").fill("Elena Representante");
  await page.locator("#patient-rep-relationship").selectOption("parent");
  await page.getByTestId("patient-rep-declaration").check();
  await page.getByTestId("patient-verify-submit").click();
  await expect(page.getByTestId("patient-verify-error")).toContainText("contacto personal");
  await expect(page.getByTestId("operation-ack")).toHaveCount(0);
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Provisional");
  await expect(page.getByTestId("patient-representative-summary")).toHaveCount(0);
  await expect(page.locator("#patient-verify-method")).toBeVisible();

  // The failed declaration cannot lift the guard, disclose history or issue a fresh link.
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await page.getByTestId("patient-consent-send").click();
  await expect(page.getByTestId("operation-ack")).toHaveCount(1);
  await acceptAck(page, "Verifica la identidad y el contacto del paciente");
  await expect(page.locator('[data-testid^="qa-consent-email-link-"]')).toHaveCount(1);
  await openConsentTokenInRuntime(page, deliveredToken);
  await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", "revoked");
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  await page.getByTestId("public-back-intranet").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  await openPatientByName(page, "Paciente Correo");

  // Existing independently verified current personal contact clears the guard.
  await page.getByRole("tab", { name: "Ficha" }).click();
  await page.locator("#patient-verify-method").selectOption("email_code");
  await page.locator("#patient-verify-code").fill("482913");
  await page.getByTestId("patient-verify-submit").click();
  await acceptAck(page, "Identidad y contacto verificados");
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Verificado");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await page.getByTestId("patient-consent-send").click();
  await acceptAck(page, "Solicitud de consentimiento simulada.");
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Enviada");
  await expect(page.locator('[data-testid^="qa-consent-email-link-"]')).toHaveCount(2);
  await openLatestConsentEmail(page);
  await expect(page.getByTestId("invitation-verified-name")).toHaveText("Paciente Correo");
  await page.getByTestId("invitation-history-toggle").click();
  const invitationHistory = page.getByTestId("invitation-history");
  await expect(invitationHistory.locator("li")).toHaveCount(3);
  await expect(invitationHistory).toContainText("Consentimiento para la atención · Aceptado");
  await expect(invitationHistory).toContainText("Tratamiento de datos personales y médicos · Aceptado");
  await expect(invitationHistory).toContainText(
    "Comunicaciones de marketing (opcional) · Rechazado",
  );
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-accept").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-saved-marketing")).toContainText("Aceptado");
});

test("verified representative recipient uses its own bound contact; staff selector and statuses stay bound", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00"));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page, "admin");
  await openPatients(page);
  await openPatientByName(page, "Sofía Araya");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-consent-panel")).toBeVisible();
  const recipientSelect = page.locator("#patient-consent-recipient");
  await expect(recipientSelect).toBeVisible();
  await expect(recipientSelect).toHaveValue("patient");
  await recipientSelect.selectOption("representative");
  await expect(recipientSelect.locator("option:not([disabled])")).toHaveText([
    "Paciente",
    "Representante · Paula Araya",
  ]);
  await page.getByTestId("patient-consent-copy").click();
  await expect(page.getByTestId("operation-toast-message")).toHaveText("Enlace copiado.");
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const token = new URL(link).searchParams.get("consent") ?? "";
  expect(token).toBe("consent-central-pac-central-003-1");
  await page.getByTestId("patient-consent-send").click();
  await acceptAck(page, "Solicitud de consentimiento simulada.");
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Enviada");
  await expect(page.getByTestId("patient-consent-request-meta")).toContainText(
    "Correo · p***@demo.test",
  );

  await openConsentTokenInRuntime(page, token);
  await expect(page.getByTestId("invitation-request-only")).toBeVisible();
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  await expect(page.locator("#invitation-consent-care-accept")).toHaveCount(0);
  await expect(page.locator("#invitation-rep-code")).toHaveCount(0);
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  await expect(page.getByTestId("invitation-request-email")).toBeVisible();
  await openLatestConsentEmail(page);
  await expect(page.getByTestId("invitation-privacy-summary")).toBeVisible();
  await expect(page.getByTestId("invitation-privacy-toggle")).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("invitation-practice-name")).toHaveText("Centro Kinésico Central");

  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-consent-confirmation")).toBeVisible();
  await expect(page.getByTestId("invitation-saved-care")).toContainText("Aceptado");
  await expect(page.getByTestId("invitation-saved-data")).toContainText("Aceptado");
  await expect(page.getByTestId("invitation-saved-marketing")).toContainText("Rechazado");
  await page.getByTestId("invitation-history-toggle").click();
  await expect(page.getByTestId("invitation-history")).toContainText(
    "Paula Araya (Representante autorizado/a",
  );
  await expect(page.getByTestId("invitation-consent-submit")).toHaveCount(0);
  await expect(page.locator("#invitation-consent-care-accept")).toHaveCount(0);

  await page.getByTestId("public-back-intranet").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  await openPatientByName(page, "Sofía Araya");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-preference-care")).toContainText("Aceptado");
  await expect(page.getByTestId("patient-preference-data")).toContainText("Aceptado");
  await expect(page.getByTestId("patient-preference-marketing")).toContainText("Rechazado");
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Respondida");
  await expect(page.getByTestId("patient-consent-request-meta")).toContainText(
    "Correo · p***@demo.test",
  );
  await expect(page.getByTestId("patient-consent-panel")).not.toContainText(token);
  await page.getByTestId("patient-consent-history-disclosure-toggle").click();
  await expect(page.getByTestId("patient-consent-request-history")).toContainText(
    "Representante autorizado/a · p***@demo.test",
  );
  await expect(page.getByTestId("patient-consent-request-history")).toContainText(
    "Solicitud · Respondida",
  );
  await expect(page.getByTestId("patient-consent-history")).toContainText("Paula Araya");
  await page.getByRole("tab", { name: "Atenciones" }).click();
  await expect(page.getByTestId("clinical-record")).toBeVisible();
  await expect(page.getByTestId("consent-status-alert")).toHaveCount(0);
});

test("failed resend keeps prior delivery, new notice response updates, and superseded token cannot overwrite", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page, "professional");
  await openPatients(page);
  await openPatientByName(page, "Josefa Herrera");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-consent-panel")).toBeVisible();
  await page.getByTestId("patient-consent-send").click();
  await acceptAck(page, "Solicitud de consentimiento simulada.");
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Enviada");
  await openLatestConsentEmail(page);
  const oldDirectToken = new URL(page.url()).searchParams.get("consent") ?? "";
  expectOpaqueDeliveredToken(oldDirectToken, "consent-central-pac-central-001-1");
  expect(oldDirectToken).not.toContain("pac-central-001");
  await page.getByTestId("public-back-intranet").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  await openPatientByName(page, "Josefa Herrera");
  await page.getByRole("tab", { name: "Consentimientos" }).click();

  await page.getByTestId("patient-consent-simulate-failure").check();
  await page.getByTestId("patient-consent-send").click();
  await expect(
    page.getByRole("dialog", { name: "No se pudo enviar la solicitud" }),
  ).toBeVisible();
  await acceptAck(page);
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Enviada");
  const retainedConsentMail = page.getByTestId(
    "qa-consent-email-consentreq-pac-central-001-1",
  );
  await expect(retainedConsentMail).toContainText("Fallo simulado");
  await expect(retainedConsentMail).toContainText("intento 2");
  await expect(
    page.getByTestId("qa-consent-email-link-consentreq-pac-central-001-1"),
  ).toHaveCount(0);
  await expect(page.getByTestId("patient-consent-latest-attempt-error")).toContainText(
    "15/12/2026 10:00",
  );
  await expect(page.getByTestId("patient-consent-latest-attempt-error")).toContainText(
    "Correo · j***@demo.test · Error de envío",
  );
  await expect(page.getByTestId("patient-preference-care")).toContainText("Sin respuesta");
  await page.getByTestId("patient-consent-history-disclosure-toggle").click();
  const requestHistory = page.getByTestId("patient-consent-request-history");
  await expect(requestHistory).toContainText("Solicitud · Enlace generado");
  await expect(requestHistory).toContainText("Solicitud · Enviada");
  await expect(requestHistory).toContainText("Solicitud · Error de envío");

  // The older valid delivery remains usable after the failed resend.
  await openConsentTokenInRuntime(page, oldDirectToken);
  await expect(page.getByTestId("invitation-verified")).toBeVisible();
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  await page.getByTestId("public-back-intranet").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  await openPatientByName(page, "Josefa Herrera");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await page.getByTestId("patient-consent-history-disclosure-toggle").click();
  const refreshedHistory = page.getByTestId("patient-consent-request-history");

  await page.getByTestId("patient-consent-simulate-failure").uncheck();
  await page.getByTestId("patient-consent-send").click();
  await acceptAck(page, "Solicitud de consentimiento simulada.");
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Enviada");
  await expect(retainedConsentMail).toContainText("Correo simulado enviado");
  await expect(retainedConsentMail).toContainText("intento 3");
  await expect(
    page.getByTestId("qa-consent-email-link-consentreq-pac-central-001-1"),
  ).toBeVisible();
  await expect(page.getByTestId("patient-consent-latest-attempt-error")).toHaveCount(0);
  await expect(
    refreshedHistory.locator("li").filter({ hasText: "Solicitud · Enviada" }),
  ).toHaveCount(2);
  await page.getByTestId("patient-consent-copy").click();
  await expect(page.getByTestId("operation-toast-message")).toHaveText("Enlace copiado.");
  const oldLink = await page.evaluate(() => navigator.clipboard.readText());
  const oldToken = new URL(oldLink).searchParams.get("consent") ?? "";
  expect(oldToken).toBe("consent-central-pac-central-001-1");

  // The superseded capability is invalid; the fresh delivered link carries the new response.
  await openConsentTokenInRuntime(page, oldDirectToken);
  await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", "invalid");
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  let outcomeText = (await page.getByTestId("invitation-enrollment").innerText()) ?? "";
  expect(outcomeText).not.toContain("Josefa");

  await openLatestConsentEmail(page);
  const retriedToken = new URL(page.url()).searchParams.get("consent") ?? "";
  expectOpaqueDeliveredToken(retriedToken, "consent-central-pac-central-001-1");
  expect(retriedToken).not.toBe(oldDirectToken);
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-consent-confirmation")).toBeVisible();
  await expect(page.getByTestId("invitation-consent-submit")).toHaveCount(0);
  await page.getByTestId("invitation-history-toggle").click();
  await expect(page.getByTestId("invitation-history")).toContainText("v1.1-borrador-2026-12");
  await page.getByTestId("public-back-intranet").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  await openPatientByName(page, "Josefa Herrera");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-preference-care")).toContainText("Aceptado");
  await expect(page.getByTestId("patient-preference-data")).toContainText("Aceptado");
  await expect(page.getByTestId("patient-preference-marketing")).toContainText("Rechazado");
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Respondida");

  await page.getByTestId("patient-consent-copy").click();
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Enlace generado");
  const newLink = await page.evaluate(() => navigator.clipboard.readText());
  const newToken = new URL(newLink).searchParams.get("consent") ?? "";
  expect(newToken).not.toBe(oldToken);

  await openConsentTokenInRuntime(page, oldToken);
  await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", "invalid");
  await expect(page.getByTestId("invitation-outcome-title")).toHaveText("Enlace no válido");
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  outcomeText = (await page.getByTestId("invitation-enrollment").innerText()) ?? "";
  expect(outcomeText).not.toContain("Josefa");

  await openConsentTokenInRuntime(page, newToken);
  await requestConsentEmailFromShortcut(page);
  await openLatestConsentEmail(page);
  const newDeliveredToken = new URL(page.url()).searchParams.get("consent") ?? "";
  expectOpaqueDeliveredToken(newDeliveredToken, newToken);
  expect(newDeliveredToken).not.toBe(retriedToken);
  expect(newDeliveredToken).not.toBe(oldDirectToken);
  await page.locator("#invitation-consent-care-decline").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-saved-care")).toContainText("Retirado");
  await expect(page.getByTestId("invitation-saved-data")).toContainText("Aceptado");
  await expect(page.getByTestId("invitation-saved-marketing")).toContainText("Rechazado");

  await openConsentTokenInRuntime(page, oldToken);
  await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", "invalid");
  outcomeText = (await page.getByTestId("invitation-enrollment").innerText()) ?? "";
  expect(outcomeText).not.toContain("Josefa");
  await page.getByTestId("public-back-intranet").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  await openPatientByName(page, "Josefa Herrera");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-preference-care")).toContainText("Retirado");
  await expect(page.getByTestId("patient-preference-data")).toContainText("Aceptado");
  await expect(page.getByTestId("patient-preference-marketing")).toContainText("Rechazado");
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Respondida");
  await expect(page.getByTestId("patient-consent-panel")).not.toContainText(newToken);
});

test("verified workspace tabs mount only authorized panels, preserve drafts/filters and return to the filtered directory", async ({
  page,
}) => {
  test.setTimeout(75_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00"));
  await signIn(page, "professional");
  await openPatients(page);
  await page.locator("#patients-search").fill("Camila Muñoz");
  const camilaRow = page.getByTestId("patients-row").filter({ hasText: "Camila Muñoz" });
  await expect(camilaRow).toHaveCount(1);
  await camilaRow.getByTestId("patients-open").click();
  await expect(page.getByTestId("patient-detail")).toBeVisible();
  await expect(page.getByTestId("patient-detail-name")).toHaveCount(1);
  await expect(page.getByTestId("patient-detail-name")).toHaveText("Camila Muñoz");
  await expect(page.getByRole("tab")).toHaveText([
    "Ficha",
    "Consentimientos",
    "Atenciones",
    "Programas",
  ]);
  await expect(page.getByTestId("patient-profile-panel")).toBeVisible();
  await expect(page.getByTestId("patient-consent-panel")).toHaveCount(0);
  await expect(page.getByTestId("clinical-record")).toHaveCount(0);
  await expect(page.getByTestId("programs-record")).toHaveCount(0);

  // Contact editing uses a dedicated modal and cancel discards without saving.
  await page.getByTestId("patient-contact-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar contacto" })).toBeVisible();
  await page.locator("#patient-contact-phone").fill("+56 9 9999 0000");
  await page.getByTestId("patient-contact-cancel").click();
  await expect(page.getByRole("dialog", { name: "Editar contacto" })).toHaveCount(0);
  await expect(page.getByTestId("patient-contact-phone-value")).toHaveText("+56 9 1111 0002");

  // Clinical and program adapters mount only on activation; searches survive tab switches.
  await page.getByRole("tab", { name: "Atenciones" }).click();
  await expect(page.getByTestId("clinical-record")).toBeVisible();
  await expect(page.getByTestId("patient-profile-panel")).toHaveCount(0);
  await expect(page.getByTestId("programs-record")).toHaveCount(0);
  await expect(page.getByTestId("clinical-record")).not.toContainText("Camila Muñoz");
  await page.locator("#clinical-attendance-search").fill("Sesión respiratoria 1");
  await expect(page.getByTestId("clinical-attendance-row")).toHaveCount(1);
  await page.getByRole("tab", { name: "Programas" }).click();
  await expect(page.getByTestId("programs-record")).toBeVisible();
  await expect(page.getByTestId("clinical-record")).toHaveCount(0);
  await expect(page.getByTestId("programs-record")).not.toContainText("Camila Muñoz");
  await page.locator("#programs-search").fill("respiratoria");
  await expect(page.getByTestId("program-card")).toHaveCount(1);
  await page.getByRole("tab", { name: "Atenciones" }).click();
  await expect(page.locator("#clinical-attendance-search")).toHaveValue("Sesión respiratoria 1");
  await expect(page.getByTestId("clinical-attendance-row")).toHaveCount(1);
  await page.getByRole("tab", { name: "Programas" }).click();
  await expect(page.locator("#programs-search")).toHaveValue("respiratoria");
  await expect(page.getByTestId("program-card")).toHaveCount(1);
  await expect(page.getByTestId("patient-detail-name")).toHaveCount(1);

  await page.getByTestId("patient-back").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  await expect(page.locator("#patients-search")).toHaveValue("Camila Muñoz");
  await expect(page.getByTestId("patients-row")).toHaveCount(1);
});

test("patient and consent state stays in memory without browser persistence", async ({
  page,
}) => {
  test.setTimeout(45_000);
  await page.addInitScript(() => {
    if (!window.localStorage.getItem("logsalud.sentinel")) {
      window.localStorage.setItem("logsalud.sentinel", "keep");
    }
  });
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));
  await signIn(page, "professional");
  await openPatients(page);
  await page.getByTestId("patients-create").click();
  await fillEnrollment(
    page,
    "Paciente Memoria",
    "12.345.678-5",
    "memoria@demo.test",
    "+56 9 8888 0001",
  );
  await page.getByTestId("patients-save").click();
  await acceptAck(page, "Paciente inscrito en estado provisional.");
  await expect(page.getByTestId("patient-detail-name")).toHaveText("Paciente Memoria");

  // In-memory state survives ordinary preview navigation and sign-out.
  await page.getByTestId("patient-back").click();
  await page.getByTestId("nav-overview").click();
  await openPatients(page);
  await page.locator("#patients-search").fill("Paciente Memoria");
  await expect(page.getByTestId("patients-row")).toHaveCount(1);
  await page.getByTestId("user-menu-trigger").click();
  await page.getByTestId("session-signout").click();
  await page.locator("#preview-scenario").selectOption("professional");
  await page.getByTestId("signin-submit").click();
  await openPatients(page);
  await page.locator("#patients-search").fill("Paciente Memoria");
  await expect(page.getByTestId("patients-row")).toHaveCount(1);

  // Nothing new is written to browser storage and pre-existing keys are untouched.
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
      sentinel: entries["logsalud.sentinel"] ?? "",
    };
  });
  expect(storage.keys.some((key) => key.includes("patients"))).toBe(false);
  expect(storage.values).not.toContain("Paciente Memoria");
  expect(storage.values).not.toContain("memoria@demo.test");
  expect(storage.sentinel).toBe("keep");

  // Reload resets synthetic state to fixed fixtures.
  await page.reload();
  await openPatients(page);
  await page.locator("#patients-search").fill("Paciente Memoria");
  await expect(page.getByTestId("patients-empty")).toContainText("Sin resultados");
  await page.locator("#patients-search").fill("Josefa Herrera");
  await expect(page.getByTestId("patients-row")).toHaveCount(1);
});

test("CI-only candidate visual evidence capture for staff and recipient consent", async ({ page }) => {
  test.skip(process.env.CI !== "true", "CI-only visual evidence fallback");
  test.setTimeout(240_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page, "professional");
  await openPatients(page);
  await openPatientByName(page, "Camila Muñoz");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-consent-panel")).toBeVisible();
  await page.getByTestId("patient-consent-decisions").scrollIntoViewIfNeeded();
  for (const purpose of ["care", "data", "marketing"]) {
    await expect(page.getByTestId(`patient-preference-${purpose}`)).toBeInViewport();
  }
  await page.getByTestId("patient-consent-history-disclosure-toggle").click();
  await expect(page.getByTestId("patient-consent-history")).toBeVisible();
  await page.getByTestId("patient-consent-history").scrollIntoViewIfNeeded();
  await expect(page.getByTestId("patient-consent-history")).toBeInViewport();

  await page.getByTestId("patient-back").click();
  await openPatientByName(page, "Josefa Herrera");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("No enviada");
  await page.getByTestId("patient-consent-copy").click();
  await expect(page.getByTestId("operation-toast-message")).toHaveText("Enlace copiado.");
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Enlace generado");
  await page.getByTestId("patient-consent-simulate-failure").check();
  await page.getByTestId("patient-consent-send").click();
  await expect(
    page.getByRole("dialog", { name: "No se pudo enviar la solicitud" }),
  ).toBeVisible();
  await acceptAck(page);
  await page.getByTestId("patient-consent-simulate-failure").uncheck();
  await page.getByTestId("patient-consent-send").click();
  await acceptAck(page, "Solicitud de consentimiento simulada.");
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Enviada");

  // Same-runtime recipient response reflected on staff return without reload.
  await expect(page.locator('[data-testid^="qa-consent-email-link-"]')).toHaveCount(1);
  await page.locator('[data-testid^="qa-consent-email-link-"]').click();
  await expect(page.getByTestId("invitation-verified")).toBeVisible();
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-consent-confirmation")).toBeVisible();
  await page.getByTestId("public-back-intranet").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  await openPatientByName(page, "Josefa Herrera");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-preference-care")).toContainText("Aceptado");
  await expect(page.getByTestId("patient-preference-data")).toContainText("Aceptado");
  await expect(page.getByTestId("patient-preference-marketing")).toContainText("Rechazado");
  await expect(page.getByTestId("patient-consent-request-status")).toHaveText("Respondida");
  await page.getByTestId("patient-consent-decisions").scrollIntoViewIfNeeded();

  // Direct delivered email link for a previously verified patient (no verification form).
  await page.goto(`/preview?consent=${FIXTURE_CONSENT.patientDelivered}`);
  await expect(page.getByTestId("invitation-verified")).toBeVisible();
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  await page.getByTestId("invitation-privacy-summary").scrollIntoViewIfNeeded();
  await expect(page.getByTestId("invitation-choice-group-care")).toBeInViewport();
  await setTheme(page, "light");
  await setTheme(page, "dark");
  await setTheme(page, "light");
  await page.locator("#invitation-consent-care-accept").focus();
  if (
    !(await page
      .locator("#invitation-consent-care-accept")
      .evaluate((element) => element.matches(":focus-visible")))
  ) {
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
  }
  await expect(page.locator("#invitation-consent-care-accept")).toBeFocused();
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-decline").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-consent-confirmation")).toBeVisible();
  await expect(page.getByTestId("invitation-consent-submit")).toHaveCount(0);

  // Direct delivered email link for an existing authorized representative.
  await page.goto(`/preview?consent=${FIXTURE_CONSENT.representativeDelivered}`);
  await expect(page.getByTestId("invitation-verified")).toBeVisible();
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await expect(page.locator("#invitation-rep-name")).toHaveCount(0);
  await expect(page.locator("#invitation-rep-code")).toHaveCount(0);
  await page.getByTestId("invitation-privacy-summary").scrollIntoViewIfNeeded();
  await expect(page.getByTestId("invitation-choice-group-care")).toBeInViewport();
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-saved-care")).toContainText("Aceptado");

  // Copied shortcut is request-only; explicit renewal delivers the code-free link.
  await page.goto("/preview?qa=tools&consent=consent-central-pac-central-003-1");
  await expect(page.getByTestId("invitation-request-only")).toBeVisible();
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  await expect(page.locator("#invitation-rep-code")).toHaveCount(0);
  await expect(page.locator("#invitation-rep-name")).toHaveCount(0);
  await expect(page.locator("#invitation-rep-relationship")).toHaveCount(0);
  await expect(page.locator("#invitation-rep-declaration")).toHaveCount(0);
  let deniedText = (await page.getByTestId("invitation-enrollment").innerText()) ?? "";
  expect(deniedText).not.toContain("Sofía");
  expect(deniedText).not.toContain("11111111-1");
  await requestConsentEmailFromShortcut(page);
  await openLatestConsentEmail(page);
  await expect(page.getByTestId("invitation-privacy-summary")).toBeVisible();
  await expect(page.getByTestId("invitation-privacy-toggle")).toHaveAttribute("aria-expanded", "false");
  await page.locator("#invitation-consent-care-accept").focus();
  if (
    !(await page
      .locator("#invitation-consent-care-accept")
      .evaluate((element) => element.matches(":focus-visible")))
  ) {
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
  }
  await expect(page.locator("#invitation-consent-care-accept")).toBeFocused();
  await expect(page.getByTestId("invitation-consent-submit")).toBeDisabled();
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-decline").check();
  await page.locator("#invitation-consent-marketing-accept").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-consent-confirmation")).toBeVisible();
  await expect(page.getByTestId("invitation-consent-submit")).toHaveCount(0);

  await page.goto("/preview?consent=consent-invalid");
  await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", "invalid");
  await page.goto("/preview?consent=consent-central-pac-central-004-1");
  await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", "expired");
  await page.goto("/preview?consent=consent-central-revocada-001");
  await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", "revoked");

  await page.goto("/preview?consent=consent-norte-pac-norte-002-1");
  await expect(page.getByTestId("invitation-request-only")).toBeVisible();
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId("invitation-request-email").focus();
  await page.getByTestId("theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  // Normal preview (no QA chrome) mobile staff and recipient consent surfaces.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  await page.goto("/preview");
  await page.locator("#signin-username").fill("pro");
  await page.locator("#signin-password").fill("demo-pro");
  await page.getByTestId("signin-submit").click();
  await openPatients(page);
  await openPatientByName(page, "Camila Muñoz");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-consent-panel")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId("patient-consent-panel").scrollIntoViewIfNeeded();
  await setTheme(page, "light");
  await expect(page.getByTestId("patient-consent-send")).toBeInViewport();
  await expect(page.getByTestId("patient-preference-marketing")).toBeInViewport();
  await setTheme(page, "dark");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.goto(`/preview?consent=${FIXTURE_CONSENT.representativeDelivered}`);
  await expect(page.getByTestId("invitation-verified")).toBeVisible();
  await setTheme(page, "light");
  await page.getByTestId("invitation-privacy-summary").scrollIntoViewIfNeeded();
  await expect(page.getByTestId("invitation-choice-group-care")).toBeInViewport();
  await setTheme(page, "dark");
  await setTheme(page, "light");
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-consent-confirmation")).toBeVisible();
  await page.getByTestId("invitation-consent-confirmation").scrollIntoViewIfNeeded();
  await expect(page.getByTestId("invitation-saved-care")).toBeInViewport();
  await setTheme(page, "dark");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  // Approved choice kit gallery: segmented neutral/accepted/rejected/focus/disabled/error.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/gallery");
  await setTheme(page, "light");
  await page.getByTestId("choice-segmented-gallery").scrollIntoViewIfNeeded();
  await expect(page.getByTestId("choice-segmented-gallery")).toBeInViewport();
  await page.locator("#choice-segmented-focus-accept").focus();
  if (
    !(await page
      .locator("#choice-segmented-focus-accept")
      .evaluate((element) => element.matches(":focus-visible")))
  ) {
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
  }
  await expect(page.locator("#choice-segmented-focus-accept")).toBeFocused();
  await setTheme(page, "dark");
});

test("C30 focused consent and marketing routes hide unrelated active-session branding", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));
  await signIn(page, "second_practice");
  async function expectNoPublicLogo(): Promise<void> {
    await expect(page.getByTestId("public-logo-image")).toHaveCount(0);
    await expect(page.getByTestId("public-logo-fallback")).toHaveCount(0);
  }

  await page.goto("/preview?qa=tools&consent=consent-central-pac-central-003-1");
  const enrollment = page.getByTestId("invitation-enrollment");
  await expect(enrollment).toBeVisible();
  await expect(page.getByTestId("public-practice-name")).toHaveCount(0);
  await expectNoPublicLogo();
  await expect(page.locator("header.sticky")).not.toContainText("Clínica Norte");
  await expect(page.locator("header.sticky")).not.toContainText("Centro Kinésico Central");
  await expect(page.getByTestId("invitation-practice-name")).toHaveText("Centro Kinésico Central");
  await expect(page.getByTestId("invitation-privacy-summary")).toContainText(
    "Centro Kinésico Central",
  );
  await expect(page.getByTestId("invitation-request-only")).toBeVisible();
  const pendingText = (await enrollment.innerText()) ?? "";
  expect(pendingText).not.toContain("Sofía");
  expect(pendingText).not.toContain("11111111-1");
  expect(pendingText).not.toContain("Paula Araya");
  await expect(page.locator("#invitation-rep-code")).toHaveCount(0);
  await requestConsentEmailFromShortcut(page);
  await openLatestConsentEmail(page);
  await expect(page.getByTestId("invitation-verified-name")).toHaveText("Sofía Araya");
  await expect(page.getByTestId("invitation-privacy-notice")).toContainText(
    "Centro Kinésico Central",
  );
  await expect(page.getByTestId("invitation-privacy-notice")).not.toContainText("Clínica Norte");
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-saved-care")).toContainText("Aceptado");
  await expect(page.getByTestId("invitation-consent-declarant-summary")).toContainText(
    "Paula Araya (Representante autorizado/a)",
  );

  await page.goto("/preview?qa=tools&marketing=baja-central-pac-central-002-1");
  await expect(page.getByTestId("marketing-preferences")).toBeVisible();
  await expect(page.getByTestId("marketing-token-input")).toHaveCount(0);
  await expect(page.getByTestId("public-practice-name")).toHaveCount(0);
  await expectNoPublicLogo();
  await expect(page.locator("header.sticky")).not.toContainText("Clínica Norte");
  await expect(page.getByTestId("marketing-current")).toHaveText("Aceptado");
  await expect(page.getByTestId("marketing-scope")).toContainText("consulta central");

  await page.goto("/preview?qa=tools&consent=consent-invalid");
  await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", "invalid");
  await expect(page.getByTestId("public-practice-name")).toHaveCount(0);
  await expectNoPublicLogo();
  await expect(page.locator("header.sticky")).not.toContainText("Clínica Norte");
  await expect(page.getByTestId("invitation-practice-name")).toHaveCount(0);
  const invalidText = (await page.getByTestId("invitation-enrollment").innerText()) ?? "";
  expect(invalidText).not.toContain("Clínica Norte");
  expect(invalidText).not.toContain("Centro Kinésico Central");

  await page.getByTestId("public-back-intranet").click();
  await page.getByTestId("mode-public").click();
  await expect(page.getByTestId("public-practice-name")).toHaveText("Clínica Norte");
  const realPublicLogo = page.locator(
    '[data-testid="public-logo-image"], [data-testid="public-logo-fallback"]',
  );
  await expect(realPublicLogo).toHaveCount(1);
  await expect(realPublicLogo).toBeVisible();
  if (await page.getByTestId("public-logo-fallback").count()) {
    await expect(page.getByTestId("public-logo-fallback")).toHaveAttribute(
      "aria-label",
      "Sin logo; inicial de Clínica Norte",
    );
  } else {
    await expect(page.getByTestId("public-logo-image")).toHaveAttribute(
      "alt",
      "Logo de Clínica Norte",
    );
  }
  await page.getByTestId("public-back-intranet").click();
  await expect(page.getByTestId("identity-shell")).toBeVisible();
});

test("CI-only candidate visual evidence for booking, agenda and attendance consent states", async ({ page }) => {
  test.skip(process.env.CI !== "true", "CI-only visual evidence fallback");
  test.setTimeout(240_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption("admin");
  await expect(page.locator("#signin-username")).not.toHaveValue("");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-agenda").click();
  await expect(page.getByTestId("agenda-summary")).toBeVisible();
  await page.getByTestId("mode-public").click();
  await expect(page.getByRole("heading", { name: "Reserva tu hora" })).toBeVisible();
  await setTheme(page, "light");
  await setTheme(page, "dark");
  await setTheme(page, "light");
  await enterGuestBooking(page);
  await expect(page.getByTestId("booking-form")).toBeVisible();
  await page.locator("#booking-treatment-input").fill("lumbar");
  await page.getByTestId("booking-treatment-option-tr-lumbar").click();
  await page.locator("#booking-variant-clinic").check();
  await page.locator("#booking-professional-input").fill("Camila");
  await page.getByTestId("booking-professional-option-pro-camila").click();
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await page.locator("#booking-given-name").fill("Ana");
  await page.locator("#booking-rut").fill("15432109-8");
  await page.locator("#booking-email").fill("ana@demo.test");
  await page.locator("#booking-phone").fill("+56 9 1234 5678");
  await page.getByTestId("booking-submit").click();
  const dialog = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await expect(page.locator("#invitation-privacy-toggle")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("booking-confirmation")).toBeVisible();
  await expect(page.getByTestId("booking-consent-link")).toHaveCount(0);
  await page.getByTestId("booking-confirmation-accept").click();
  await page.getByTestId("public-back-intranet").click();
  await expect(page.getByTestId("agenda-summary")).toBeVisible();
  const indicator = page.getByTestId("consent-indicator-cita-1");
  await expect(indicator).toHaveCount(0);
  await expect(page.getByTestId("staff-appointments-search")).toHaveCount(0);
  const row = page.getByTestId("staff-appointment-cita-1");
  await expect(row).toContainText("Confirmada");
  await expect(row).not.toContainText("Consentimientos");

  await page.getByTestId("user-menu-trigger").click();
  await page.getByTestId("session-signout").click();
  await page.locator("#preview-scenario").selectOption("dual");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-clinical").click();
  await expect(page.getByTestId("clinical-content")).toBeVisible();
  await page.getByTestId("clinical-access-probe").click();
  await expect(page.getByTestId("clinical-access-probe-result")).toContainText("No tiene acceso");

  await switchProfile(page, "professional");
  await openPatients(page);
  await page.getByTestId("patients-create").click();
  await fillEnrollment(
    page,
    "Paciente Evidencia",
    "12.345.678-5",
    "evidencia@demo.test",
    "+56 9 7777 1234",
  );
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
  await page.getByTestId("consent-status-alert").scrollIntoViewIfNeeded();
  await page.getByTestId("clinical-attendance-new").click();
  await expect(page.getByTestId("clinical-attendance-form")).toBeVisible();
  await page.getByTestId("consent-status-alert").scrollIntoViewIfNeeded();
  await page.setViewportSize({ width: 390, height: 844 });
  await setTheme(page, "dark");
  await page.getByTestId("consent-status-alert").scrollIntoViewIfNeeded();
  await expect(page.getByTestId("consent-status-alert")).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
