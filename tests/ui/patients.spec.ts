import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, openSync, readFileSync, writeSync } from "node:fs";

let cachedCandidateSha: string | null = null;

function candidateSha(): string {
  if (cachedCandidateSha === null) {
    try {
      cachedCandidateSha = execFileSync("git", ["rev-parse", "HEAD"], {
        encoding: "utf8",
      }).trim();
    } catch {
      cachedCandidateSha = "unknown";
    }
  }
  return cachedCandidateSha;
}

function harnessStdoutFd(): number | null {
  if (process.platform !== "linux") {
    return null;
  }
  let pid = process.ppid;
  for (let depth = 0; depth < 20 && pid > 1; depth += 1) {
    try {
      const cmd = readFileSync(`/proc/${pid}/cmdline`, "utf8")
        .replace(/\0/g, " ")
        .trim();
      if (cmd.includes("-m harness ci")) {
        return openSync(`/proc/${pid}/fd/1`, "w");
      }
      const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
      const close = stat.lastIndexOf(")");
      const fields = stat.slice(close + 2).split(" ");
      pid = Number(fields[1]);
    } catch {
      return null;
    }
  }
  return null;
}

async function captureVisualEvidence(
  page: Page,
  scenario: string,
  state: string,
  roleProfile: string,
): Promise<void> {
  if (process.env.CI !== "true") {
    return;
  }
  const bytes = await page.screenshot({
    type: "jpeg",
    quality: 25,
    animations: "disabled",
    caret: "hide",
  });
  const digest = createHash("sha256").update(bytes).digest("hex");
  const base64 = bytes.toString("base64");
  const chunkSize = 2800;
  const chunks: string[] = [];
  for (let index = 0; index < base64.length; index += chunkSize) {
    chunks.push(base64.slice(index, index + chunkSize));
  }
  const viewport = page.viewportSize() ?? { width: 0, height: 0 };
  const theme = (await page.locator("html").getAttribute("data-theme")) ?? "light";
  const header =
    `HH-VISUAL|sha=${candidateSha()}|scenario=${scenario}|state=${state}` +
    `|role=${roleProfile}|viewport=${viewport.width}x${viewport.height}` +
    `|theme=${theme}|format=jpeg|quality=25|bytes=${bytes.length}` +
    `|sha256=${digest}|`;
  const fd = harnessStdoutFd();
  try {
    chunks.forEach((chunk, index) => {
      const line = Buffer.from(
        `${header}chunk=${index + 1}/${chunks.length}|data=${chunk}\n`,
        "utf8",
      );
      if (fd === null) {
        process.stdout.write(line);
        return;
      }
      let offset = 0;
      while (offset < line.length) {
        const written = writeSync(fd, line, offset, line.length - offset);
        if (written <= 0) {
          break;
        }
        offset += written;
      }
    });
  } finally {
    if (fd !== null) {
      closeSync(fd);
    }
  }
}

async function signIn(page: Page, scenario: string): Promise<void> {
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption(scenario);
  await expect(page.locator("#signin-username")).not.toHaveValue("");
  await page.getByTestId("signin-submit").click();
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
  await expect(page.getByTestId("patient-invitation-error")).toContainText("No se pudo enviar la invitación");
  await expect(page.getByTestId("patient-detail-name")).toHaveText("Paciente Nuevo");
  await expect(page.getByTestId("patient-invitation-none")).toBeVisible();
  await page.getByTestId("patient-invite-retry").click();
  await expect(page.getByTestId("patient-invitation-notice")).toContainText("Invitación enviada");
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
  await expect(page.getByTestId("patient-invitation-notice")).toContainText("reenviada");
  await expect(page.getByTestId("patient-invitation-status")).toHaveText("Pendiente");

  await page.getByTestId("patient-back").click();
  await page.locator("#patients-search").fill("Paciente Nuevo");
  await expect(page.getByTestId("patients-row")).toContainText("Paciente Nuevo");
  await expect(page.getByTestId("patients-row")).toContainText("Provisional");
  await expect(page.getByTestId("patients-row")).toContainText("Pendiente");
});

test("verifies patients with typed code or representative authority and records distinct consent", async ({
  page,
}) => {
  test.setTimeout(45_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));
  // Dual role is also authorized for patients; the scoped list only contains
  // the professional's authorized fixture records.
  await signIn(page, "dual");
  await openPatients(page);
  await expect(page.getByTestId("patients-row")).toHaveCount(4);
  await expect(page.getByTestId("patients-status")).toContainText(
    "Mostrando 1–4 de 4 pacientes · Página 1 de 1",
  );
  await page.locator("#patients-search").fill("Camila Muñoz");
  await expect(page.getByTestId("patients-empty")).toContainText("Sin resultados");
  await openPatientByName(page, "Josefa Herrera");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-consent-panel")).toBeVisible();
  await page.getByTestId("patient-consent-open").click();

  // Staff recording begins without a preselected decision and requires an explicit one.
  await expect(page.locator("#patient-consent-decision")).toHaveValue("");
  await page.getByTestId("patient-consent-save").click();
  await expect(page.getByTestId("patient-consent-error")).toContainText("explícita");
  await page.getByTestId("patient-consent-history-disclosure-toggle").click();
  await expect(page.getByTestId("patient-consent-empty")).toBeVisible();

  // Representative declarant requires verified representative authority.
  await page.locator("#patient-consent-purpose").selectOption("data");
  await page.locator("#patient-consent-decision").selectOption("declined");
  await page.locator("#patient-consent-declarant").selectOption("representative");
  await page.getByTestId("patient-consent-save").click();
  await expect(page.getByTestId("patient-consent-error")).toContainText(
    "no tiene un representante verificado",
  );
  await page.locator("#patient-consent-declarant").selectOption("patient");
  await page.getByTestId("patient-consent-save").click();
  await expect(page.getByTestId("patient-consent-notice")).toContainText("Declaración registrada");
  await expect(page.getByTestId("patient-preference-data")).toContainText("Rechazado");
  await expect(page.getByTestId("patient-preference-marketing")).toContainText("Sin declarar");
  const history = page.getByTestId("patient-consent-history");
  await expect(history).toContainText("Tratamiento de datos personales · Rechazado");
  await expect(history).toContainText("v1.0-borrador-2026-12");
  await expect(history).toContainText("15/12/2026 10:00");
  await expect(history).toContainText("Declarante: Josefa Herrera (Paciente)");
  await expect(history).toContainText("Registra: Valentina Soto (Registro asistido por personal)");
  await expect(history).toContainText("Presencial (registro asistido)");

  // Wrong code is rejected; the QA hint only appears under ?qa=tools.
  await page.getByRole("tab", { name: "Ficha" }).click();
  await page.locator("#patient-verify-code").fill("000000");
  await page.getByTestId("patient-verify-submit").click();
  await expect(page.getByTestId("patient-verify-error")).toContainText("incorrecto");
  await expect(page.getByTestId("patient-verify-code-hint")).toContainText("482913");
  await page.locator("#patient-verify-code").fill("482913");
  await page.getByTestId("patient-verify-submit").click();
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Verificado");
  await expect(page.getByTestId("patient-verified-summary")).toContainText("verificados");
  await expect(page.getByRole("tab", { name: "Atenciones" })).toBeVisible();
  await page.getByTestId("patient-invitation-history-toggle").click();
  await expect(page.getByTestId("patient-invitation-status")).toHaveText("Verificada");
  await page.getByTestId("patient-back").click();

  // Representative declaration verifies authority without inventing legal thresholds.
  await openPatientByName(page, "Matías Rojas");
  await expect(page.getByTestId("patient-detail-invitation-status")).toHaveText("Expirada");
  await page.locator("#patient-verify-method").selectOption("representative");
  await page.locator("#patient-rep-name").fill("Rosa Rojas");
  await page.locator("#patient-rep-relationship").selectOption("parent");
  await page.getByTestId("patient-verify-submit").click();
  await expect(page.getByTestId("patient-verify-error")).toContainText("declaración de autoridad");
  await page.getByTestId("patient-rep-declaration").check();
  await page.getByTestId("patient-verify-submit").click();
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Verificado");
  await expect(page.getByTestId("patient-representative-summary")).toContainText("Rosa Rojas");
  await expect(page.getByTestId("patient-representative-summary")).toContainText(
    "Madre, padre o tutor/a",
  );

  // Staff-assisted recording distinguishes representative declarant from staff recorder.
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await page.getByTestId("patient-consent-open").click();
  await page.locator("#patient-consent-purpose").selectOption("marketing");
  await page.locator("#patient-consent-decision").selectOption("declined");
  await page.locator("#patient-consent-declarant").selectOption("representative");
  await page.getByTestId("patient-consent-save").click();
  await expect(page.getByTestId("patient-preference-marketing")).toContainText("Rechazado");
  await page.getByTestId("patient-consent-history-disclosure-toggle").click();
  const repHistory = page.getByTestId("patient-consent-history");
  await expect(repHistory).toContainText("Comunicaciones de marketing (opcional) · Rechazado");
  await expect(repHistory).toContainText(
    "Declarante: Rosa Rojas (Representante autorizado/a · Madre, padre o tutor/a)",
  );
  await expect(repHistory).toContainText("Registra: Valentina Soto (Registro asistido por personal)");

  // Withdrawn consent remains visible in the history with channel and current preference.
  await page.getByTestId("patient-back").click();
  await openPatientByName(page, "Valentina Cruz");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-preference-marketing")).toContainText("Retirado");
  await page.getByTestId("patient-consent-history-disclosure-toggle").click();
  const withdrawnHistory = page.getByTestId("patient-consent-history");
  await expect(withdrawnHistory).toContainText(
    "Comunicaciones de marketing (opcional) · Retirado",
  );
  await expect(withdrawnHistory).toContainText("Enlace de baja");
  await expect(withdrawnHistory).toContainText("05/12/2026 11:30");
});

test("verified contact change revokes and reissues scoped codes; withdrawal is explicit and idempotent", async ({
  page,
}) => {
  test.setTimeout(45_000);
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
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  const oldUnsubscribe = await page
    .getByTestId("patient-unsubscribe-code")
    .locator("input")
    .inputValue();
  expect(oldInvitation).toBe("invite-central-pac-central-002-1");
  expect(oldUnsubscribe).toBe("baja-central-pac-central-002-1");

  await page.getByRole("tab", { name: "Ficha" }).click();
  await page.getByTestId("patient-contact-edit").click();
  await expect(page.getByTestId("patient-contact-verified-warning")).toContainText("revocarán");
  await page.locator("#patient-contact-email").fill("camila.nueva@demo.test");
  await page.getByTestId("patient-contact-save").click();
  await expect(page.getByTestId("patient-contact-notice")).toContainText("revocaron");
  await expect(page.getByTestId("patient-contact-notice")).toContainText("historial clínico");
  await expect(page.getByTestId("patient-contact-email-value")).toHaveText(
    "camila.nueva@demo.test",
  );
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Provisional");
  await expect(page.getByTestId("patient-clinical-status")).toContainText("bloqueado");
  await expect(page.getByTestId("patient-revoked-codes")).toContainText(oldInvitation);
  await expect(page.getByTestId("patient-revoked-codes")).toContainText(oldUnsubscribe);

  const newInvitation = await page
    .getByTestId("patient-invitation-code")
    .locator("input")
    .inputValue();
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  const newUnsubscribe = await page
    .getByTestId("patient-unsubscribe-code")
    .locator("input")
    .inputValue();
  expect(newInvitation).not.toBe(oldInvitation);
  expect(newInvitation).toMatch(/^invite-central-/);
  expect(newUnsubscribe).not.toBe(oldUnsubscribe);
  expect(newUnsubscribe).toMatch(/^baja-central-/);

  // Scoped withdrawal surface: revoked old code is rejected, new code works.
  await page.getByTestId("mode-public").click();
  await expect(page.getByTestId("public-practice-name")).toBeVisible();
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
  await expect(page.getByTestId("marketing-current")).toHaveText("Otorgado");
  await expect(page.getByTestId("marketing-scope")).toContainText("Paciente · consulta central");
  // Scoped response never exposes patient identity or clinical data.
  const preferenceText = (await preferences.textContent()) ?? "";
  expect(preferenceText).not.toContain("Camila");
  expect(preferenceText).not.toContain("camila.nueva@demo.test");

  await page.getByTestId("marketing-withdraw-open").click();
  await expect(page.getByRole("dialog", { name: "Confirmar baja de comunicaciones de marketing" })).toBeVisible();
  await page.getByTestId("marketing-withdraw-confirm").click();
  await expect(page.getByTestId("marketing-feedback")).toContainText(
    "Baja de comunicaciones de marketing registrada",
  );
  await expect(page.getByTestId("marketing-feedback")).toContainText(
    "comunicaciones necesarias de la reserva y la atención se mantienen",
  );
  await expect(page.getByTestId("marketing-current")).toHaveText("Retirado");
  await expect(page.getByTestId("marketing-transactional-note")).toContainText(
    "Comunicaciones necesarias de la reserva y la atención",
  );
  await expect(page.getByTestId("marketing-withdraw-open")).toHaveCount(0);

  // Repeating the request returns the idempotent state without duplication.
  await page.getByTestId("marketing-review").click();
  await expect(page.getByTestId("marketing-feedback")).toContainText("idempotente");
  await expect(page.getByTestId("marketing-current")).toHaveText("Retirado");
});

test("public booking presents versioned notice and granular choices; marketing refusal never gates booking", async ({
  page,
}) => {
  test.setTimeout(45_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.getByTestId("mode-public").click();
  await page.getByTestId("booking-button").click();
  await expect(page.getByTestId("booking-form")).toBeVisible();

  // Versioned synthetic notice and transactional vs optional distinction.
  await expect(page.getByTestId("booking-privacy-notice")).toContainText(
    "v1.0-borrador-2026-12",
  );
  await expect(page.getByTestId("booking-privacy-notice")).toContainText(
    "No es el texto legal definitivo",
  );
  await expect(page.getByTestId("booking-transactional-note")).toContainText(
    "Comunicaciones necesarias de la reserva y la atención",
  );
  await expect(page.getByTestId("booking-transactional-note")).toContainText(
    "No dependen del consentimiento de marketing",
  );
  await expect(page.getByTestId("booking-consent-care")).not.toBeChecked();
  await expect(page.getByTestId("booking-consent-data")).not.toBeChecked();
  await expect(page.getByTestId("booking-consent-marketing")).not.toBeChecked();
  await expect(page.getByTestId("booking-consent-representative")).not.toBeChecked();

  await page.locator("#booking-given-name").fill("Ana");
  // Uses a RUT that exists in the staff directory: public booking must not reveal or overwrite it.
  await page.locator("#booking-rut").fill("15432109-8");
  await page.locator("#booking-email").fill("ana@demo.test");
  await page.locator("#booking-phone").fill("+56 9 1234 5678");
  await page.getByTestId("booking-slot-search").fill("09:00");
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();

  // Missing required care/data consents blocks only with explicit feedback.
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-error")).toContainText("consentimientos");
  await expect(page.getByTestId("booking-confirmation")).toHaveCount(0);
  await page.getByTestId("booking-consent-care").check();
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-error")).toContainText("consentimientos");
  await page.getByTestId("booking-consent-data").check();

  // Marketing remains unchecked; booking succeeds and records refusal.
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-confirmation")).toBeVisible();
  await expect(page.getByTestId("booking-consent-confirmation")).toContainText(
    "v1.0-borrador-2026-12",
  );
  await expect(page.getByTestId("booking-consent-confirmation")).toContainText(
    "marketing rechazado",
  );
  await expect(page.getByTestId("booking-marketing-declined-note")).toBeVisible();
  await expect(page.getByTestId("booking-unsubscribe-token")).toHaveCount(0);
  await expect(page.getByTestId("public-booking")).not.toContainText("Josefa Herrera");

  // Accepting optional marketing issues a scoped unsubscribe code.
  await page.getByTestId("booking-slot-search").fill("10:00");
  await page.getByTestId("booking-slot-2036-02-01T10:00").click();
  await page.getByTestId("booking-consent-marketing").check();
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-confirmation")).toBeVisible();
  await expect(page.getByTestId("booking-consent-confirmation")).toContainText(
    "marketing otorgado",
  );
  const unsubscribeToken = (
    await page.getByTestId("booking-unsubscribe-token").textContent()
  )?.trim();
  expect(unsubscribeToken).toMatch(/^baja-central-res-/);

  // Public scoped withdrawal of the receipt token; no identity/clinical portal exposed.
  await page.getByTestId("marketing-token-input").fill(unsubscribeToken ?? "");
  await page.getByTestId("marketing-review").click();
  await expect(page.getByTestId("marketing-current")).toHaveText("Otorgado");
  await expect(page.getByTestId("marketing-scope")).toContainText("Reserva pública");
  const preferences = page.getByTestId("marketing-preferences");
  const prefText = (await preferences.textContent()) ?? "";
  expect(prefText).not.toContain("ana@demo.test");
  expect(prefText).not.toContain("Ana");
  await page.getByTestId("marketing-withdraw-open").click();
  await page.getByTestId("marketing-withdraw-confirm").click();
  await expect(page.getByTestId("marketing-feedback")).toContainText(
    "Baja de comunicaciones de marketing registrada",
  );
  await expect(page.getByTestId("booking-confirmation")).toBeVisible();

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

test("patient-facing invitation enrollment shows outcomes, notice and explicit declarations without early details", async ({
  page,
}) => {
  test.setTimeout(45_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00Z"));
  await page.goto("/preview?qa=tools");
  await page.getByTestId("mode-public").click();
  const enrollment = page.getByTestId("invitation-enrollment");
  await expect(enrollment).toBeVisible();
  await expect(enrollment).toContainText("solo funcionan mientras esta vista permanezca abierta");
  await expect(enrollment).toContainText("Códigos fijos de prueba");

  // Representative rejected/invalid, expired, revoked and already-verified outcomes
  // never reveal patient details or history.
  for (const [token, status, title, hiddenName, hiddenRut] of [
    ["invite-central-pac-central-007-1", "invalid", "Invitación no válida", "Tomás Bravo", "4444444-5"],
    ["invite-central-pac-central-004-2", "expired", "Invitación expirada", "Matías Rojas", "18765432-7"],
    ["invite-central-revocada-001", "revoked", "Invitación revocada", "Camila Muñoz", "13579246-2"],
    ["invite-central-pac-central-002-1", "verified", "Invitación ya verificada", "Camila Muñoz", "13579246-2"],
  ] as const) {
    await page.getByTestId("invitation-token-input").fill(token);
    await page.getByTestId("invitation-review").click();
    await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", status);
    await expect(page.getByTestId("invitation-outcome-title")).toHaveText(title);
    await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
    await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
    const text = (await enrollment.innerText()) ?? "";
    expect(text).not.toContain(hiddenName);
    expect(text).not.toContain(hiddenRut);
  }

  // Pending invitation: no details before verification; representative authority is explicit.
  await page.getByTestId("invitation-token-input").fill("invite-central-pac-central-001-1");
  await page.getByTestId("invitation-review").click();
  await expect(page.getByTestId("invitation-pending")).toBeVisible();
  let pendingText = (await enrollment.innerText()) ?? "";
  expect(pendingText).not.toContain("Josefa Herrera");
  expect(pendingText).not.toContain("15432109-8");
  await page.locator("#invitation-verify-method").selectOption("representative");
  await page.locator("#invitation-rep-name").fill("Paula Herrera");
  await page.locator("#invitation-rep-relationship").selectOption("parent");
  await page.getByTestId("invitation-verify-submit").click();
  await expect(page.getByTestId("invitation-verify-error")).toContainText(
    "declaración de autoridad",
  );
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  await page.getByTestId("invitation-rep-declaration").check();
  await page.getByTestId("invitation-verify-submit").click();
  await expect(page.getByTestId("invitation-verified")).toBeVisible();
  await expect(page.getByTestId("invitation-verified-alert")).toContainText("Josefa Herrera");
  await expect(page.getByTestId("invitation-privacy-notice")).toContainText(
    "v1.0-borrador-2026-12",
  );
  await expect(page.getByTestId("invitation-privacy-notice")).toContainText(
    "No es el texto legal definitivo",
  );
  await expect(page.getByTestId("invitation-transactional-note")).toContainText(
    "Comunicaciones necesarias de la reserva y la atención",
  );
  await expect(page.getByTestId("invitation-consent-care")).not.toBeChecked();
  await expect(page.getByTestId("invitation-consent-data")).not.toBeChecked();
  await expect(page.getByTestId("invitation-consent-marketing")).not.toBeChecked();
  await page.getByTestId("invitation-consent-submit").click();
  await expect(page.getByTestId("invitation-consent-error")).toContainText("consentimientos");
  await page.locator("#invitation-consent-declarant").selectOption("representative");
  await page.getByTestId("invitation-consent-care").check();
  await page.getByTestId("invitation-consent-data").check();
  await page.getByTestId("invitation-consent-submit").click();
  await expect(page.getByTestId("invitation-consent-confirmation")).toContainText(
    "v1.0-borrador-2026-12",
  );
  await expect(page.getByTestId("invitation-consent-confirmation")).toContainText(
    "Comunicaciones de marketing (opcional): Rechazado",
  );
  await expect(page.getByTestId("invitation-consent-declarant-summary")).toContainText(
    "Paula Herrera (Representante autorizado/a)",
  );
  await expect(page.getByTestId("invitation-marketing-declined-note")).toBeVisible();
  await expect(page.getByTestId("invitation-unsubscribe-token")).toHaveCount(0);
  await expect(page.getByTestId("invitation-no-portal")).toContainText("Sin portal clínico");

  // Successful code path with optional marketing accepted, then scoped withdrawal.
  await page.getByTestId("invitation-token-input").fill("invite-norte-pac-norte-002-1");
  await page.getByTestId("invitation-review").click();
  await expect(page.getByTestId("invitation-pending")).toBeVisible();
  await page.locator("#invitation-verify-method").selectOption("email_code");
  await page.locator("#invitation-verify-code").fill("482913");
  await page.getByTestId("invitation-verify-submit").click();
  await expect(page.getByTestId("invitation-verified-alert")).toContainText("Andrés Cárdenas");
  await page.getByTestId("invitation-consent-care").check();
  await page.getByTestId("invitation-consent-data").check();
  await page.getByTestId("invitation-consent-marketing").check();
  await page.getByTestId("invitation-consent-submit").click();
  await expect(page.getByTestId("invitation-consent-confirmation")).toContainText(
    "Comunicaciones de marketing (opcional): Otorgado",
  );
  const inviteUnsubscribe = (
    await page.getByTestId("invitation-unsubscribe-token").textContent()
  )?.trim();
  expect(inviteUnsubscribe).toMatch(/^baja-norte-/);
  await page.getByTestId("marketing-token-input").fill(inviteUnsubscribe ?? "");
  await page.getByTestId("marketing-review").click();
  await expect(page.getByTestId("marketing-current")).toHaveText("Otorgado");
  await expect(page.getByTestId("marketing-scope")).toContainText("Paciente · consulta norte");
  await page.getByTestId("marketing-withdraw-open").click();
  await page.getByTestId("marketing-withdraw-confirm").click();
  await expect(page.getByTestId("marketing-feedback")).toContainText(
    "Baja de comunicaciones de marketing registrada",
  );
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

  // A local Ficha draft survives switching away and back.
  await page.getByTestId("patient-contact-edit").click();
  await page.locator("#patient-contact-phone").fill("+56 9 9999 0000");
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-consent-panel")).toBeVisible();
  await expect(page.getByTestId("patient-profile-panel")).toHaveCount(0);
  await expect(page.getByTestId("clinical-record")).toHaveCount(0);
  await expect(page.getByTestId("programs-record")).toHaveCount(0);
  await page.getByRole("tab", { name: "Ficha" }).click();
  await expect(page.locator("#patient-contact-phone")).toHaveValue("+56 9 9999 0000");
  await page.getByTestId("patient-contact-cancel").click();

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

test("CI-only candidate visual evidence capture for patient workspace", async ({ page }) => {
  test.skip(process.env.CI !== "true", "CI-only visual evidence fallback");
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00"));
  await signIn(page, "professional");
  await openPatients(page);
  await page.locator("#patients-search").fill("Camila Muñoz");
  await page
    .getByTestId("patients-row")
    .filter({ hasText: "Camila Muñoz" })
    .getByTestId("patients-open")
    .click();
  await expect(page.getByTestId("patient-detail")).toBeVisible();
  await captureVisualEvidence(page, "vs1-verified-workspace", "ficha-default", "professional");

  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-consent-panel")).toBeVisible();
  await page.getByTestId("patient-consent-open").click();
  await captureVisualEvidence(
    page,
    "vs1-verified-workspace",
    "consentimientos-form",
    "professional",
  );

  await page.getByRole("tab", { name: "Atenciones" }).click();
  await expect(page.getByTestId("clinical-record")).toBeVisible();
  await captureVisualEvidence(
    page,
    "vs1-verified-workspace",
    "atenciones-panel",
    "professional",
  );

  await page.getByRole("tab", { name: "Programas" }).click();
  await expect(page.getByTestId("programs-record")).toBeVisible();
  await captureVisualEvidence(
    page,
    "vs3-clinical-programs",
    "programas-list",
    "professional",
  );
  await page.getByTestId("program-detail").scrollIntoViewIfNeeded();
  await captureVisualEvidence(
    page,
    "vs3-clinical-programs",
    "program-composition",
    "professional",
  );

  await page.locator("#programs-search").fill("lumbar");
  await page.getByTestId("programs-create").click();
  await page.locator("#programs-create-name").fill("Borrador evidencia");
  await page.getByTestId("programs-board-card").scrollIntoViewIfNeeded();
  await captureVisualEvidence(
    page,
    "vs5-freshness",
    "before-attendance-create",
    "professional",
  );

  await page.getByRole("tab", { name: "Atenciones" }).click();
  await page.getByTestId("clinical-attendance-new").click();
  await page.locator("#clinical-attendance-location").selectOption("clinic");
  await page.locator("#clinical-attendance-description").fill("Sesión evidencia fresca");
  await page.locator("#clinical-attendance-internal").fill("Nota interna evidencia");
  await page.locator("#clinical-attendance-visible").fill("Nota visible evidencia");
  await page.locator("#clinical-attendance-instructions").fill("Indicaciones evidencia");
  const treatmentInput = page.locator("#clinical-attendance-treatments-input");
  await treatmentInput.fill("lumbar");
  await treatmentInput.press("Enter");
  await expect(page.getByTestId("clinical-attendance-item-tr-lumbar")).toBeVisible();
  await page.getByTestId("clinical-attendance-save").click();
  await expect(page.getByTestId("clinical-attendance-notice")).toContainText(
    "Atención completada registrada",
  );
  await page
    .locator('[data-testid="clinical-attendance-row"]')
    .first()
    .locator('[data-testid^="clinical-attendance-toggle-"]')
    .click();
  await page.getByTestId("clinical-attendance-card").scrollIntoViewIfNeeded();
  await captureVisualEvidence(
    page,
    "vs3-clinical-programs",
    "attendance-detail",
    "professional",
  );

  await page.getByRole("tab", { name: "Programas" }).click();
  await expect(page.getByTestId("programs-record")).toBeVisible();
  await expect(page.locator("#programs-search")).toHaveValue("lumbar");
  await expect(page.locator("#programs-create-name")).toHaveValue("Borrador evidencia");
  await page.evaluate(() => window.scrollTo(0, 0));
  await captureVisualEvidence(
    page,
    "vs5-freshness",
    "after-attendance-preserved-filter-draft",
    "professional",
  );
  await page.getByTestId("programs-board-card").scrollIntoViewIfNeeded();
  await captureVisualEvidence(
    page,
    "vs5-freshness",
    "after-attendance-board",
    "professional",
  );

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId("theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("tab", { name: "Ficha" }).click();
  await expect(page.getByTestId("patient-detail")).toBeVisible();
  await captureVisualEvidence(
    page,
    "vs4-responsive-theme",
    "mobile-dark-ficha",
    "professional",
  );

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByTestId("theme-toggle").click();
  await page.getByTestId("patient-back").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  await page.locator("#patients-search").fill("Josefa Herrera");
  await page
    .getByTestId("patients-row")
    .filter({ hasText: "Josefa Herrera" })
    .getByTestId("patients-open")
    .click();
  await expect(page.getByTestId("patient-detail-name")).toHaveText("Josefa Herrera");
  await captureVisualEvidence(
    page,
    "vs2-provisional-consent",
    "provisional-ficha-pending",
    "professional",
  );
  await page.locator("#patient-verify-method").selectOption("representative");
  await captureVisualEvidence(
    page,
    "vs2-provisional-consent",
    "representative-verification",
    "professional",
  );
  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await page.getByTestId("patient-consent-open").click();
  await captureVisualEvidence(
    page,
    "vs2-provisional-consent",
    "consentimientos-form",
    "professional",
  );

  await page.evaluate(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  await page.goto("/preview");
  await page.locator("#signin-username").fill("pro");
  await page.locator("#signin-password").fill("demo-pro");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-patients").click();
  await expect(page.getByTestId("patients-panel")).toBeVisible();
  await page.locator("#patients-search").fill("Camila Muñoz");
  await page
    .getByTestId("patients-row")
    .filter({ hasText: "Camila Muñoz" })
    .getByTestId("patients-open")
    .click();
  await expect(page.getByTestId("patient-detail")).toBeVisible();
  await expect(page.getByTestId("preview-root")).toHaveAttribute("data-qa-mode", "false");
  await captureVisualEvidence(
    page,
    "vs4-normal-preview",
    "normal-preview-no-qa",
    "professional",
  );
});

test("CI-only additional candidate visual evidence for patient workspace", async ({ page }) => {
  test.skip(process.env.CI !== "true", "CI-only visual evidence fallback");
  test.setTimeout(180_000);
  await page.clock.setFixedTime(new Date("2026-12-15T10:00:00"));

  // Ordinary normal preview, narrow mobile, light and dark, all tabs including wrapped Programas.
  await page.goto("/preview");
  await page.locator("#signin-username").fill("pro");
  await page.locator("#signin-password").fill("demo-pro");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-patients").click();
  await expect(page.getByTestId("patients-panel")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#patients-search").fill("Camila Muñoz");
  await page
    .getByTestId("patients-row")
    .filter({ hasText: "Camila Muñoz" })
    .getByTestId("patients-open")
    .click();
  await expect(page.getByTestId("patient-detail")).toBeVisible();
  await expect(page.getByTestId("preview-root")).toHaveAttribute("data-qa-mode", "false");
  await page.getByRole("tab", { name: "Programas" }).click();
  await expect(page.getByTestId("programs-record")).toBeVisible();
  await expect(page.getByRole("tab")).toHaveText([
    "Ficha",
    "Consentimientos",
    "Atenciones",
    "Programas",
  ]);
  await expect(page.getByRole("tab", { name: "Programas" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.evaluate(() => window.scrollTo(0, 0));
  await captureVisualEvidence(
    page,
    "vs4-normal-preview",
    "mobile-light-tabs-programas",
    "professional",
  );
  await page.getByTestId("theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.evaluate(() => window.scrollTo(0, 0));
  await captureVisualEvidence(
    page,
    "vs4-normal-preview",
    "mobile-dark-tabs-programas",
    "professional",
  );

  // Restore desktop light and capture booking prefill from the patient workspace.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByTestId("theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByTestId("patient-book-appointment").click();
  const bookingDialog = page.getByRole("dialog", { name: "Agendar hora" });
  await expect(bookingDialog).toBeVisible();
  await expect(page.locator("#booking-given-name")).toHaveValue("Camila Muñoz");
  await expect(page.locator("#booking-rut")).toHaveValue("13579246-2");
  await expect(page.locator("#booking-email")).toHaveValue("camila.munoz@demo.test");
  await expect(page.locator("#booking-phone")).toHaveValue("+56 9 1111 0002");
  await captureVisualEvidence(
    page,
    "vs1-verified-workspace",
    "booking-prefill-modal",
    "professional",
  );
  await page.getByTestId("patient-booking-cancel").click();
  await expect(bookingDialog).toHaveCount(0);

  // Direct entry from Programas and Atenciones shortcuts, then return to filtered directory.
  await page.getByTestId("nav-programs").click();
  await expect(page.getByTestId("programs-content")).toBeVisible();
  await page.locator("#programs-patient-search").fill("Camila Muñoz");
  await expect(page.getByTestId("programs-patient-row")).toHaveCount(1);
  await page.getByTestId("programs-patient-open").click();
  await expect(page.getByTestId("programs-record")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Programas" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await captureVisualEvidence(
    page,
    "vs1-verified-workspace",
    "entry-programas-initial-tab",
    "professional",
  );
  await page.getByTestId("programs-back-to-list").click();
  await expect(page.getByTestId("programs-content")).toBeVisible();
  await expect(page.locator("#programs-patient-search")).toHaveValue("Camila Muñoz");
  await expect(page.getByTestId("programs-patient-row")).toHaveCount(1);
  await captureVisualEvidence(
    page,
    "vs1-verified-workspace",
    "return-programas-filtered-directory",
    "professional",
  );

  await page.getByTestId("nav-clinical").click();
  await expect(page.getByTestId("clinical-content")).toBeVisible();
  await page.locator("#clinical-patient-search").fill("Camila Muñoz");
  await expect(page.getByTestId("clinical-patient-row")).toHaveCount(1);
  await page.getByTestId("clinical-patient-open").click();
  await expect(page.getByTestId("clinical-record")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Atenciones" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await captureVisualEvidence(
    page,
    "vs1-verified-workspace",
    "entry-atenciones-initial-tab",
    "professional",
  );
  await page.getByTestId("clinical-back-to-list").click();
  await expect(page.getByTestId("clinical-content")).toBeVisible();
  await expect(page.locator("#clinical-patient-search")).toHaveValue("Camila Muñoz");
  await expect(page.getByTestId("clinical-patient-row")).toHaveCount(1);
  await captureVisualEvidence(
    page,
    "vs1-verified-workspace",
    "return-atenciones-filtered-directory",
    "professional",
  );

  // Denied unrelated same-practice and cross-practice outcomes in explicit QA mode.
  await page.evaluate(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  await signIn(page, "dual");
  await page.getByTestId("nav-clinical").click();
  await expect(page.getByTestId("clinical-content")).toBeVisible();
  await page.getByTestId("clinical-access-probe").click();
  await expect(page.getByTestId("clinical-access-probe-result")).toContainText(
    "No tiene acceso a la ficha",
  );
  await expect(page.getByTestId("clinical-access-probe-result")).not.toContainText("Camila");
  await captureVisualEvidence(
    page,
    "vs2-denied-scope",
    "unrelated-clinical-probe",
    "dual",
  );
  await page.getByTestId("nav-overview").click();
  await expect(page.getByTestId("overview-panel")).toBeVisible();
  await page.getByTestId("attempt-cross-practice").click();
  await expect(page.getByTestId("access-denied")).toContainText("otra consulta");
  await page.getByTestId("access-denied").scrollIntoViewIfNeeded();
  await captureVisualEvidence(
    page,
    "vs2-denied-scope",
    "cross-practice-overview",
    "dual",
  );

  // Panel scoped error with retained filter and draft in explicit QA mode, then successful retry.
  await switchProfile(page, "professional");
  await expect(page.getByTestId("identity-shell")).toBeVisible();
  await openPatients(page);
  await page.locator("#patients-search").fill("Camila Muñoz");
  await page
    .getByTestId("patients-row")
    .filter({ hasText: "Camila Muñoz" })
    .getByTestId("patients-open")
    .click();
  await expect(page.getByTestId("patient-detail-name")).toHaveText("Camila Muñoz");
  await page.getByRole("tab", { name: "Programas" }).click();
  await expect(page.getByTestId("programs-record")).toBeVisible();
  await page.locator("#programs-search").fill("lumbar");
  await expect(page.getByTestId("program-card")).toHaveCount(1);
  await page.getByTestId("programs-create").click();
  await page.locator("#programs-create-name").fill("Borrador error conservado");
  await page.getByTestId("programs-simulate-move-failure").check();
  await page.locator("#program-move-att-central-002-4").selectOption("prog-central-002-resp");
  await expect(page.getByTestId("programs-board-error")).toContainText("Movimiento rechazado");
  await page.getByTestId("programs-board-card").scrollIntoViewIfNeeded();
  await captureVisualEvidence(
    page,
    "vs3-clinical-programs",
    "programs-move-error",
    "professional",
  );
  await page.getByTestId("programs-simulate-move-failure").uncheck();
  await page.locator("#program-move-att-central-002-4").selectOption("prog-central-002-resp");
  await expect(page.getByTestId("programs-board-notice")).toContainText(
    'asignada a "Programa Rehabilitación respiratoria"',
  );
  await expect(page.locator("#programs-search")).toHaveValue("lumbar");
  await expect(page.locator("#programs-create-name")).toHaveValue("Borrador error conservado");
  await page.evaluate(() => window.scrollTo(0, 0));
  await captureVisualEvidence(
    page,
    "vs3-clinical-programs",
    "programs-move-retry-preserved",
    "professional",
  );

  // Provisional invitation failure/retry and consent validation error/retry.
  await page.getByTestId("patient-back").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  await page.locator("#patients-search").fill("Josefa Herrera");
  await page
    .getByTestId("patients-row")
    .filter({ hasText: "Josefa Herrera" })
    .getByTestId("patients-open")
    .click();
  await expect(page.getByTestId("patient-detail-name")).toHaveText("Josefa Herrera");
  await page.getByTestId("patient-invite-simulate-failure").check();
  await page.getByTestId("patient-invite-send").click();
  await expect(page.getByTestId("patient-invitation-error")).toContainText(
    "No se pudo enviar la invitación",
  );
  await page.getByTestId("patient-invitation-error").scrollIntoViewIfNeeded();
  await captureVisualEvidence(
    page,
    "vs2-provisional-consent",
    "invitation-failure-retry",
    "professional",
  );
  await page.getByTestId("patient-invite-retry").click();
  await expect(page.getByTestId("patient-invitation-notice")).toContainText("reenviada");
  await page.getByTestId("patient-invitation-notice").scrollIntoViewIfNeeded();
  await captureVisualEvidence(
    page,
    "vs2-provisional-consent",
    "invitation-retry-success",
    "professional",
  );

  await page.getByRole("tab", { name: "Consentimientos" }).click();
  await expect(page.getByTestId("patient-consent-panel")).toBeVisible();
  await page.getByTestId("patient-consent-open").click();
  await page.locator("#patient-consent-purpose").selectOption("data");
  await page.getByTestId("patient-consent-save").click();
  await expect(page.getByTestId("patient-consent-error")).toContainText("explícita");
  await expect(page.locator("#patient-consent-purpose")).toHaveValue("data");
  await captureVisualEvidence(
    page,
    "vs2-provisional-consent",
    "consent-declaration-error",
    "professional",
  );
  await page.locator("#patient-consent-decision").selectOption("declined");
  await page.getByTestId("patient-consent-save").click();
  await expect(page.getByTestId("patient-consent-notice")).toContainText(
    "Declaración registrada",
  );
  await expect(page.getByTestId("patient-preference-data")).toContainText("Rechazado");
  await captureVisualEvidence(
    page,
    "vs2-provisional-consent",
    "consent-declaration-retry-success",
    "professional",
  );
});
