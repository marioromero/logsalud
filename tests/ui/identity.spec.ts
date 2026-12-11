import { expect, test, type Page } from "@playwright/test";

const LOGO = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAMgAAABQCAYAAABcbTqwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAADrSURBVHhe7dMxDQAhAMBAjGDp9eMGxk8IqYIbbuneMb+1gbdxB+BnEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIXnACH5m9m0cAAAAAAElFTkSuQmCC",
  "base64",
);

async function signIn(page: Page, scenario: string): Promise<void> {
  await page.goto("/preview");
  await page.locator("#preview-scenario").selectOption(scenario);
  await expect(page.locator("#signin-username")).not.toHaveValue("");
  await page.getByTestId("signin-submit").click();
}

async function completeAdminSetup(page: Page, name = "Centro Kinésico Demo"): Promise<void> {
  await expect(page.getByTestId("setup-title")).toBeVisible();
  await page.getByTestId("setup-continue").click();
  await page.locator("#identity-name").fill(name);
  await page.getByTestId("settings-save").click();
  await expect(page.getByTestId("settings-status")).toContainText("guardados");
  await page.getByTestId("setup-finish").click();
}

function scopedContrast(page: Page): Promise<number> {
  return page.getByTestId("preview-root").evaluate((element) => {
    const style = getComputedStyle(element);
    const parse = (value: string): number[] => {
      const hex = value.trim().replace("#", "");
      if (hex.length !== 6) {
        return [0, 0, 0];
      }
      return [0, 2, 4].map((index) => Number.parseInt(hex.slice(index, index + 2), 16));
    };
    const luminance = (rgb: number[]): number => {
      const channels = rgb.map((channel) => {
        const value = channel / 255;
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
    };
    const foreground = luminance(parse(style.getPropertyValue("--ls-primary")));
    const background = luminance(parse(style.getPropertyValue("--ls-surface")));
    const lighter = Math.max(foreground, background);
    const darker = Math.min(foreground, background);
    return (lighter + 0.05) / (darker + 0.05);
  });
}

test("shows the synthetic banner and rejects invalid credentials", async ({ page }) => {
  await page.goto("/preview");

  await expect(page.getByTestId("preview-banner")).toContainText("sin autenticación real");
  await expect(page.getByTestId("preview-disclaimer")).toContainText("sin backend");
  await expect(
    page.getByRole("heading", { name: "Ingreso sintético a la intranet" }),
  ).toBeVisible();
  await expect(page.getByTestId("credentials-hint")).toContainText("admin/demo-admin");

  await page.locator("#preview-scenario").selectOption("admin");
  await expect(page.locator("#signin-username")).toHaveValue("admin");
  await page.locator("#signin-password").fill("incorrecta");
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("signin-error")).toContainText("Usuario o contraseña incorrectos");
  await expect(page.getByTestId("identity-shell")).toHaveCount(0);

  await page.locator("#signin-password").fill("demo-admin");
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("setup-title")).toBeVisible();
  await expect(page.getByTestId("setup-note")).toContainText("sintéticos");
  await expect(page.getByTestId("setup-provisioned-note")).toHaveCount(0);
});

test("persists admin identity, logo, colors and theme across reload", async ({ page }) => {
  await signIn(page, "admin");
  await completeAdminSetup(page, "Centro Kinésico Demo");

  await page.getByTestId("nav-practice_settings").click();
  await page.locator("#identity-description").fill("Práctica sintética para la vista previa.");
  await page.locator("#identity-email").fill("equipo@demo.test");
  await page.locator("#identity-phone").fill("+56 2 2000 1000");
  await page.getByTestId("identity-primary-hex").fill("#1d4ed8");
  await page.getByTestId("identity-secondary-hex").fill("#b91c1c");
  await expect(page.getByTestId("color-contrast")).toContainText(":1");
  await page.getByTestId("identity-logo-input").setInputFiles({
    name: "logo.png",
    mimeType: "image/png",
    buffer: LOGO,
  });
  await expect(page.getByTestId("logo-ratio-5x2-img")).toBeVisible();
  await page.getByTestId("settings-save").click();
  await expect(page.getByTestId("settings-status")).toContainText("guardados");

  await page.getByTestId("nav-overview").click();
  await expect(page.getByTestId("shell-practice-name")).toHaveText("Centro Kinésico Demo");
  const savedLogo = await page.getByTestId("shell-logo-image").getAttribute("src");
  expect(savedLogo).toMatch(/^data:image\/png;base64,/);

  await page.getByTestId("theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();

  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByTestId("shell-practice-name")).toHaveText("Centro Kinésico Demo");
  await expect(page.getByTestId("shell-logo-image")).toHaveAttribute("src", savedLogo ?? "");
  const primaryVar = await page
    .getByTestId("preview-root")
    .evaluate((element) => getComputedStyle(element).getPropertyValue("--ls-brand-primary").trim());
  expect(primaryVar).toBe("#1d4ed8");
  expect(await scopedContrast(page)).toBeGreaterThanOrEqual(4.5);

  await page.getByTestId("nav-practice_settings").click();
  await expect(page.getByTestId("settings-title")).toBeVisible();
  await page
    .locator("#identity-description")
    .fill("Descripción actualizada en la segunda edición sintética.");
  await page.getByTestId("settings-save").click();
  await expect(page.getByTestId("settings-status")).toContainText("guardados");

  await page.getByTestId("mode-public").click();
  await expect(page.getByTestId("public-practice-name")).toHaveText("Centro Kinésico Demo");
  await expect(page.getByTestId("public-logo-image")).toBeVisible();
  await expect(page.getByTestId("public-email")).toHaveText("equipo@demo.test");
  await expect(page.getByTestId("public-wordmark")).toHaveText("logsalud");
  await expect(page.getByTestId("booking-placeholder")).toContainText("no está implementada");
  await page.getByTestId("booking-button").click();
  await expect(page.getByRole("dialog")).toContainText("no está implementada");
  await page.getByTestId("booking-close").click();

  await page.reload();
  await page.getByTestId("nav-practice_settings").click();
  await expect(page.locator("#identity-description")).toHaveValue(
    "Descripción actualizada en la segunda edición sintética.",
  );
});

test("recovers from expired sessions and signs out cleanly", async ({ page }) => {
  await signIn(page, "professional");
  await expect(page.getByTestId("shell-practice-name")).toHaveText("Centro Kinésico Central");

  await page.getByTestId("session-expire").click();
  await expect(page.getByTestId("session-expired")).toContainText("expiró");
  await expect(page.getByTestId("identity-shell")).toHaveCount(0);

  await page.getByTestId("session-recover").click();
  await expect(page.locator("#signin-username")).toHaveValue("pro");
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("identity-shell")).toBeVisible();

  await page.getByTestId("session-signout").click();
  await expect(page.getByTestId("signin-signed-out")).toContainText("cerrada");
  await expect(page.getByTestId("identity-shell")).toHaveCount(0);

  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Ingreso sintético a la intranet" }),
  ).toBeVisible();
});

test("applies role-specific navigation and denies unauthorized direct access", async ({ page }) => {
  await signIn(page, "professional");
  await expect(page.getByTestId("nav-agenda")).toBeVisible();
  await expect(page.getByTestId("nav-patients")).toBeVisible();
  await expect(page.getByTestId("nav-practice_settings")).toHaveCount(0);
  await expect(page.getByTestId("nav-team")).toHaveCount(0);
  await expect(page.getByTestId("nav-reports")).toBeDisabled();
  await expect(page.getByTestId("nav-reports")).toContainText("No disponible en V1");
  await expect(page.getByTestId("nav-finance")).toHaveCount(0);
  await expect(page.getByTestId("nav-owner_tools")).toHaveCount(0);

  await page.getByTestId("attempt-settings").click();
  await expect(page.getByTestId("access-denied")).toContainText("Solo el rol administrativo");
  await page.getByTestId("denied-back").click();
  await expect(page.getByTestId("overview-panel")).toBeVisible();

  await page.getByTestId("session-signout").click();
  await page.locator("#preview-scenario").selectOption("dual");
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("nav-practice_settings")).toBeVisible();
  await expect(page.getByTestId("nav-team")).toBeVisible();
  await expect(page.getByTestId("nav-agenda")).toBeVisible();
  await expect(page.getByTestId("nav-clinical")).toBeDisabled();
  await expect(page.getByTestId("nav-clinical")).toContainText("No disponible en V1");
  await page.getByTestId("nav-team").click();
  await expect(page.getByTestId("team-panel")).toBeVisible();
  await expect(page.getByTestId("nav-team")).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Invitaciones, permisos y bajas")).toBeVisible();

  await page.getByTestId("session-signout").click();
  await page.locator("#preview-scenario").selectOption("admin");
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("nav-clinical")).toHaveCount(0);
  await expect(page.getByTestId("nav-agenda")).toHaveCount(0);
  await page.getByTestId("nav-overview").click();
  await page.getByTestId("attempt-clinical").click();
  await expect(page.getByTestId("access-denied")).toContainText("área clínica");
});

test("limits the second-practice fixture to its own practice", async ({ page }) => {
  await signIn(page, "second_practice");
  await expect(page.getByTestId("shell-practice-name")).toHaveText("Clínica Norte");
  await expect(page.getByTestId("nav-practice_settings")).toHaveCount(0);

  await page.getByTestId("attempt-cross-practice").click();
  await expect(page.getByTestId("access-denied")).toContainText("otra práctica");
  await page.getByTestId("denied-back").click();

  await page.getByTestId("mode-public").click();
  await expect(page.getByTestId("public-practice-name")).toHaveText("Clínica Norte");
  await expect(page.getByTestId("public-practice-name")).not.toContainText("Centro Kinésico Central");
  await expect(page.getByTestId("public-email")).toHaveText("hola@clinica-norte.test");
});

test("validates logos, preserves proportions and keeps responsive accessible navigation", async ({
  page,
}) => {
  await page.goto("/preview");
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("skip-link")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#preview-content")).toBeFocused();

  await signIn(page, "admin");
  await page.getByTestId("setup-continue").click();

  const input = page.getByTestId("identity-logo-input");
  await input.setInputFiles({ name: "notas.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await expect(page.getByTestId("identity-logo-error")).toContainText("PNG, JPEG o WebP");
  await input.setInputFiles({
    name: "grande.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(2 * 1024 * 1024 + 1),
  });
  await expect(page.getByTestId("identity-logo-error")).toContainText("2 MB");
  await input.setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: LOGO });

  for (const ratio of ["5x2", "square", "vertical"]) {
    const box = page.getByTestId(`logo-ratio-${ratio}`);
    const image = page.getByTestId(`logo-ratio-${ratio}-img`);
    await expect(image).toBeVisible();
    const boxRect = await box.boundingBox();
    const imageRect = await image.boundingBox();
    expect(boxRect).not.toBeNull();
    expect(imageRect).not.toBeNull();
    if (boxRect && imageRect) {
      expect(imageRect.width).toBeLessThanOrEqual(boxRect.width + 1);
      expect(imageRect.height).toBeLessThanOrEqual(boxRect.height + 1);
      expect(Math.abs(imageRect.width / imageRect.height - 2.5)).toBeLessThan(0.08);
    }
  }

  const expectedRatios: Record<string, number> = { "5x2": 2.5, square: 1, vertical: 2 / 3 };
  for (const [ratio, expected] of Object.entries(expectedRatios)) {
    const boxRect = await page.getByTestId(`logo-ratio-${ratio}`).boundingBox();
    expect(boxRect).not.toBeNull();
    if (boxRect) {
      expect(Math.abs(boxRect.width / boxRect.height - expected)).toBeLessThan(0.15);
    }
  }

  await page.locator("#identity-name").fill("Centro Kinésico Móvil");
  await page.getByTestId("settings-save").click();
  await expect(page.getByTestId("settings-status")).toContainText("guardados");
  await page.getByTestId("setup-finish").click();

  await page.setViewportSize({ width: 390, height: 844 });
  const sidebar = page.getByTestId("identity-sidebar");
  await expect(sidebar).toBeHidden();
  const toggle = page.getByTestId("identity-nav-toggle");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(sidebar).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await page.getByTestId("identity-nav-close").click();
  await expect(sidebar).toBeHidden();

  await toggle.click();
  await page.getByTestId("nav-team").click();
  await expect(sidebar).toBeHidden();
  await expect(page.getByTestId("team-panel")).toBeVisible();
  await expect(page.getByTestId("nav-team")).toHaveAttribute("aria-current", "page");

  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(sidebar).toBeVisible();
  const expandedWidth = (await sidebar.boundingBox())?.width ?? 0;
  const collapse = page.getByTestId("identity-nav-collapse");
  await expect(collapse).toHaveAttribute("aria-pressed", "false");
  await collapse.click();
  await expect(collapse).toHaveAttribute("aria-pressed", "true");
  const collapsedWidth = (await sidebar.boundingBox())?.width ?? expandedWidth;
  expect(collapsedWidth).toBeLessThan(expandedWidth);
  expect(collapsedWidth).toBeLessThan(120);
});

test("surfaces deterministic adapter loading, error and forbidden states", async ({ page }) => {
  await signIn(page, "admin");
  await completeAdminSetup(page, "Centro Kinésico Estados");

  const forced = page.locator("#preview-forced-state");
  await forced.selectOption("loading");
  await expect(page.getByTestId("adapter-loading")).toBeVisible();
  await expect(page.getByTestId("shell-practice-name")).toBeVisible();

  await forced.selectOption("error");
  await expect(page.getByTestId("adapter-error")).toContainText("No fue posible cargar");
  await page.getByTestId("adapter-retry").click();
  await expect(page.getByTestId("overview-panel")).toBeVisible();

  await forced.selectOption("forbidden");
  await expect(page.getByTestId("adapter-forbidden")).toContainText("denegó la lectura");
  await page.getByTestId("adapter-retry").click();
  await expect(page.getByTestId("overview-panel")).toBeVisible();
  await expect(page.getByTestId("attempt-cross-practice")).toBeVisible();
});
