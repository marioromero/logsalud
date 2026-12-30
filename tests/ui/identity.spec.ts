import { expect, test, type Page } from "@playwright/test";

const LOGO = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAMgAAABQCAYAAABcbTqwAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAADrSURBVHhe7dMxDQAhAMBAjGDp9eMGxk8IqYIbbuneMb+1gbdxB+BnEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIBoFgEAgGgWAQCAaBYBAIXnACH5m9m0cAAAAAAElFTkSuQmCC",
  "base64",
);

const DARK_LOGO = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

const SESSION_KEY = "logsalud.identity.preview.v1.session";
const PRACTICES_KEY = "logsalud.identity.preview.v1.practices";
const RATIOS = ["5x2", "square", "vertical"];

async function signIn(page: Page, scenario: string): Promise<void> {
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption(scenario);
  await expect(page.locator("#signin-username")).not.toHaveValue("");
  await page.getByTestId("signin-submit").click();
}

async function enterGuestBooking(page: Page): Promise<void> {
  await page.getByTestId("booking-button").click();
  const dialog = page.getByRole("dialog", { name: "Reservar hora" });
  await expect(dialog).toBeVisible();
  await dialog.getByTestId("access-guest").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("booking-form")).toBeVisible();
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

async function openSettingsEdit(page: Page): Promise<void> {
  await page.getByTestId("settings-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar identidad y contacto" })).toBeVisible();
}

async function completeAdminSetup(page: Page, name = "Centro Kinésico Demo"): Promise<void> {
  await expect(page.getByTestId("setup-title")).toBeVisible();
  await page.getByTestId("setup-continue").click();
  await page.locator("#identity-name").fill(name);
  await page.getByTestId("settings-save").click();
  await acceptAck(page, "Identidad aplicada");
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

/** Contrast of the configured amber sun against the toggle's surface token. */
function sunContrast(page: Page): Promise<number> {
  return page.getByTestId("theme-toggle").evaluate((button) => {
    const parse = (value: string): number[] => {
      const trimmed = value.trim();
      if (trimmed.startsWith("rgb")) {
        const channels = trimmed.match(/[\d.]+/g) ?? [];
        return channels.slice(0, 3).map(Number);
      }
      const raw = trimmed.replace("#", "");
      const hex =
        raw.length === 3
          ? raw
              .split("")
              .map((channel) => channel + channel)
              .join("")
          : raw;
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
    const sun = button.getAttribute("data-sun-color") ?? "#b45309";
    const foreground = luminance(parse(sun));
    const background = luminance(parse(getComputedStyle(button).backgroundColor));
    const lighter = Math.max(foreground, background);
    const darker = Math.min(foreground, background);
    return (lighter + 0.05) / (darker + 0.05);
  });
}

interface StickyLayout {
  headerTop: number;
  headerBottom: number;
  sidebarTop: number;
  sidebarBottom: number;
  sidebarRight: number;
  sidebarWidth: number;
  mainLeft: number;
  footerLeft: number;
  viewportHeight: number;
  viewportWidth: number;
  scrollWidth: number;
  scrollY: number;
}

function readStickyLayout(page: Page): Promise<StickyLayout> {
  return page.evaluate(() => {
    const rect = (testId: string): DOMRect => {
      const element = document.querySelector(`[data-testid="${testId}"]`);
      if (!element) {
        throw new Error(`Missing ${testId}`);
      }
      return element.getBoundingClientRect();
    };
    const header = rect("identity-header");
    const sidebar = rect("identity-sidebar");
    const main = rect("identity-main");
    const footer = rect("identity-footer");
    return {
      headerTop: header.top,
      headerBottom: header.bottom,
      sidebarTop: sidebar.top,
      sidebarBottom: sidebar.bottom,
      sidebarRight: sidebar.right,
      sidebarWidth: sidebar.width,
      mainLeft: main.left,
      footerLeft: footer.left,
      viewportHeight: window.innerHeight,
      viewportWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      scrollY: window.scrollY,
    };
  });
}

function activeNavItems(page: Page) {
  return page.locator('[data-testid="identity-sidebar"] button[aria-current="page"]');
}

function sidebarNavOrder(page: Page): Promise<string[]> {
  return page
    .locator('[data-testid="identity-sidebar"] [data-testid^="nav-"]')
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("data-testid") ?? ""),
    );
}

interface HeaderLayout {
  height: number;
  compact: string | undefined;
  brandWidth: number;
  roleWidth: number;
  scrollY: number;
}

function readHeader(page: Page): Promise<HeaderLayout> {
  return page.evaluate(() => {
    const rect = (testId: string): DOMRect | null => {
      const element = document.querySelector(`[data-testid="${testId}"]`);
      return element ? element.getBoundingClientRect() : null;
    };
    const header = document.querySelector('[data-testid="identity-header"]') as HTMLElement;
    const headerRect = header.getBoundingClientRect();
    return {
      height: headerRect.height,
      compact: header.dataset.compact,
      brandWidth: rect("header-brand")?.width ?? 0,
      roleWidth: rect("header-role")?.width ?? 0,
      scrollY: window.scrollY,
    };
  });
}

async function waitForCompact(page: Page, compact: boolean): Promise<void> {
  await expect
    .poll(async () => (await readHeader(page)).compact)
    .toBe(compact ? "true" : "false");
}

/**
 * Scroll to an observable, settled position and let the shell's rAF scroll
 * handler process it. Back-to-back programmatic jumps otherwise coalesce on
 * slower runners and the compact state never sees the intermediate position.
 */
async function settleScroll(
  page: Page,
  position: "top" | "bottom" | number,
  compactState?: boolean,
): Promise<void> {
  // Read the applied position in the same evaluation: scrollTo is synchronous,
  // and a later frame may legitimately reflow the header/scroll anchoring.
  const applied = await page.evaluate((value) => {
    const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const target =
      value === "top" ? 0 : value === "bottom" ? max : Math.min(Math.max(0, Math.round(value)), max);
    window.scrollTo(0, target);
    return {
      target,
      y: window.scrollY,
      atBottom: window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1,
    };
  }, position);

  if (position === "top") {
    expect(applied.y).toBeLessThanOrEqual(1);
  } else if (position === "bottom") {
    expect(applied.atBottom).toBe(true);
  } else {
    expect(Math.abs(applied.y - applied.target)).toBeLessThanOrEqual(1);
  }

  // Two frames: the scroll event schedules the shell handler in the first, so
  // the second guarantees the state has been evaluated before the next action.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );

  if (compactState !== undefined) {
    await waitForCompact(page, compactState);
  }
}

async function expectHeaderHeight(page: Page, min: number, max: number): Promise<void> {
  await expect
    .poll(async () => {
      const height = (await readHeader(page)).height;
      return height >= min && height <= max;
    })
    .toBe(true);
}

async function expectSidebarAligned(page: Page): Promise<void> {
  await expect
    .poll(async () => {
      const layout = await readStickyLayout(page);
      return Math.abs(layout.sidebarTop - layout.headerBottom);
    })
    .toBeLessThanOrEqual(1);
}

async function openUserMenu(page: Page): Promise<void> {
  await page.getByTestId("user-menu-trigger").click();
  await expect(page.getByTestId("user-menu-panel")).toBeVisible();
}

async function signOutViaMenu(page: Page): Promise<void> {
  await openUserMenu(page);
  await page.getByTestId("session-signout").click();
}

async function expectStickySidebar(page: Page): Promise<void> {
  await page.evaluate(async () => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
  await expectSidebarAligned(page);
  const layout = await readStickyLayout(page);
  expect(layout.scrollY).toBeGreaterThan(0);
  expect(layout.sidebarBottom).toBeLessThanOrEqual(layout.viewportHeight + 1);
  // It never overlaps the main column or footer and does not overflow horizontally.
  expect(layout.sidebarRight).toBeLessThanOrEqual(layout.mainLeft + 1);
  expect(layout.footerLeft).toBeGreaterThanOrEqual(layout.sidebarRight - 1);
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.viewportWidth + 1);
}

test("default preview hides QA controls but supports normal sign-in, public view and sign-out", async ({
  page,
}) => {
  await page.goto("/preview");

  await expect(page.getByTestId("preview-root")).toHaveAttribute("data-qa-mode", "false");
  await expect(page.getByTestId("preview-toolbar")).toHaveCount(0);
  await expect(page.getByTestId("preview-banner")).toHaveCount(0);
  await expect(page.getByTestId("credentials-hint")).toHaveCount(0);

  await expect(page.getByRole("heading", { name: "Ingreso a la intranet" })).toBeVisible();
  await expect(page.locator("#signin-username")).toHaveValue("");
  await expect(page.locator("#signin-password")).toHaveValue("");
  await page.locator("#signin-username").fill("admin");
  await page.locator("#signin-password").fill("demo-admin");
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("setup-title")).toBeVisible();

  const normalText = (await page.locator("body").innerText()).toLowerCase();
  for (const forbidden of [
    "demostración",
    "preview",
    "sintétic",
    "mock",
    "f-003",
    "$nan",
    "simulad",
  ]) {
    expect(normalText).not.toContain(forbidden);
  }

  await page.getByTestId("nav-overview").click();
  await expect(page.getByTestId("overview-panel")).toBeVisible();
  const overviewText = (await page.locator("body").innerText()).toLowerCase();
  for (const forbidden of [
    "demostración",
    "preview",
    "sintétic",
    "mock",
    "(ejemplo)",
    "marcador de posición",
    "f-003",
    "simulad",
  ]) {
    expect(overviewText).not.toContain(forbidden);
  }

  await page.getByTestId("nav-services").click();
  await expect(page.getByTestId("services-panel")).toBeVisible();
  const servicesText = (await page.locator("body").innerText()).toLowerCase();
  for (const forbidden of ["demostración", "preview", "sintétic", "mock", "f-003"]) {
    expect(servicesText).not.toContain(forbidden);
  }
  await page.getByTestId("nav-overview").click();

  await page.getByTestId("user-menu-trigger").click();
  await page.getByTestId("view-public").click();
  await expect(page.getByTestId("public-practice-name")).toBeVisible();
  const publicText = (await page.locator("body").innerText()).toLowerCase();
  for (const forbidden of [
    "demostración",
    "preview",
    "sintétic",
    "mock",
    "(ejemplo)",
    "marcador de posición",
    "f-003",
  ]) {
    expect(publicText).not.toContain(forbidden);
  }
  await page.getByTestId("public-back-intranet").click();
  await expect(page.getByTestId("identity-shell")).toBeVisible();

  await page.getByTestId("user-menu-trigger").click();
  await page.getByTestId("session-signout").click();
  await expect(page.getByTestId("signin-signed-out")).toContainText("cerrada");
  await expect(page.locator("#signin-username")).toHaveValue("");
  await expect(page.locator("#signin-password")).toHaveValue("");
  await expect(page.getByTestId("credentials-hint")).toHaveCount(0);
  await expect(page.getByTestId("preview-toolbar")).toHaveCount(0);

  // Past expiry in normal mode also returns empty credentials (no QA prefill).
  await page.evaluate(() => {
    localStorage.setItem(
      "logsalud.identity.preview.v1.session",
      JSON.stringify({
        version: 1,
        fixture: "admin",
        expiresAt: "2000-01-01T00:00:00.000Z",
      }),
    );
  });
  await page.reload();
  await expect(page.getByTestId("session-expired")).toBeVisible();
  await page.getByTestId("session-recover").click();
  await expect(page.locator("#signin-username")).toHaveValue("");
  await expect(page.locator("#signin-password")).toHaveValue("");
  await page.locator("#signin-username").fill("pro");
  await page.locator("#signin-password").fill("demo-pro");
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("identity-shell")).toBeVisible();
  await page.getByTestId("nav-agenda").click();
  await expect(page.getByTestId("agenda-panel")).toBeVisible();
  const agendaText = (await page.locator("body").innerText()).toLowerCase();
  for (const forbidden of [
    "demostración",
    "preview",
    "sintétic",
    "mock",
    "(ejemplo)",
    "marcador de posición",
    "f-003",
  ]) {
    expect(agendaText).not.toContain(forbidden);
  }
});

test("D-080 public landing is concise and keeps booking, management and marketing independent", async ({
  page,
}) => {
  await page.goto("/preview");
  await page.getByTestId("signin-public").click();
  await expect(page.getByRole("heading", { name: "Reserva tu hora" })).toBeVisible();
  await expect(page.getByTestId("public-practice-name")).toBeVisible();
  await expect(page.getByTestId("public-back-intranet")).toHaveText("Acceso profesionales");
  await expect(page.getByTestId("public-back-intranet")).toHaveAccessibleName("Acceso profesionales");
  await expect(page.getByText("Atención profesional")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Inicio" })).toHaveCount(0);
  await expect(page.getByText("Atención presencial")).toHaveCount(0);
  await expect(page.getByText("Reservas en línea")).toHaveCount(0);
  await expect(page.getByText("Pagos en línea: próximamente")).toHaveCount(0);
  await expect(page.getByText("Confirmación inmediata de la reserva.")).toHaveCount(0);
  await expect(page.getByText("Lunes a viernes")).toHaveCount(0);
  await expect(page.getByTestId("public-email")).toHaveAttribute("href", /^mailto:/);
  await expect(page.getByTestId("public-phone")).toHaveAttribute("href", /^tel:/);
  await expect(page.getByTestId("booking-button")).toBeVisible();
  await expect(page.getByTestId("returning-booking-button")).toHaveCount(0);
  await expect(page.getByTestId("manage-booking-button")).toHaveCount(0);
  await expect(page.getByTestId("marketing-open")).toHaveText("Preferencias de marketing");
  await expect(page.getByTestId("booking-form")).toHaveCount(0);
  await expect(page.getByTestId("marketing-token-input")).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(page.getByTestId("booking-button")).toBeInViewport();

  // Independent marketing preference modal keeps the manual code fallback.
  await page.getByTestId("marketing-open").click();
  const marketingDialog = page.getByRole("dialog", { name: "Preferencias de marketing y baja" });
  await expect(marketingDialog).toBeVisible();
  await expect(marketingDialog.getByTestId("marketing-token-input")).toBeVisible();
  await expect(marketingDialog.getByTestId("marketing-review")).toBeVisible();
  await expect(marketingDialog.getByTestId("booking-form")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(marketingDialog).toHaveCount(0);
  await expect(page.getByTestId("marketing-open")).toBeFocused();

  // Private management opens only from an opaque manage link, with a neutral recipient header.
  await page.evaluate(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("manage", "gestion-inexistente");
    window.history.pushState({ manage: "gestion-inexistente" }, "", url.toString());
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  const manageDialog = page.getByRole("dialog", { name: "Gestionar mi reserva" });
  await expect(manageDialog).toBeVisible();
  await expect(manageDialog.getByTestId("manage-token-input")).toHaveCount(0);
  await expect(manageDialog.getByTestId("booking-form")).toHaveCount(0);
  await expect(manageDialog.getByTestId("marketing-token-input")).toHaveCount(0);
  await expect(manageDialog.getByTestId("manage-not-found")).toContainText(
    "No encontramos una reserva para este enlace.",
  );
  await expect(manageDialog.getByTestId("manage-summary")).toHaveCount(0);
  await expect(page.getByTestId("public-practice-name")).toHaveCount(0);
  await expect(page.getByTestId("public-logo-image")).toHaveCount(0);
  await expect(page.getByTestId("public-logo-fallback")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(manageDialog).toHaveCount(0);
  await expect(page.getByTestId("public-practice-name")).toBeVisible();
  await expect(page.getByTestId("booking-button")).toBeFocused();

  // The booking entry gates access before any appointment fields, with a direct guest route.
  await page.getByTestId("booking-button").click();
  const access = page.getByRole("dialog", { name: "Reservar hora" });
  await expect(access).toBeVisible();
  await expect(access.getByTestId("access-signin-open")).toHaveText("Iniciar sesión");
  await expect(access.getByTestId("access-register-open")).toHaveText("Crear una cuenta");
  await expect(access.getByTestId("access-guest")).toHaveText("Continuar sin iniciar sesión");
  await expect(access).not.toContainText("Ya soy paciente");
  await expect(page.getByTestId("booking-form")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(access).toHaveCount(0);
  await expect(page.getByTestId("booking-button")).toBeFocused();

  // Focused booking replaces landing content, closes back to the trigger and preserves the draft.
  await enterGuestBooking(page);
  await expect(page.getByRole("heading", { name: "Reservar hora" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Reserva tu hora" })).toHaveCount(0);
  await expect(page.getByTestId("booking-form-tab")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Nueva reserva" })).toHaveCount(0);
  await page.locator("#booking-treatment-input").fill("lumbar");
  await page.getByTestId("booking-treatment-option-tr-lumbar").click();
  await page.locator("#booking-variant-clinic").check();
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toBeVisible();
  await page.getByTestId("booking-close").click();
  await expect(page.getByTestId("public-booking")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Reserva tu hora" })).toBeVisible();
  await expect(page.getByTestId("booking-button")).toBeFocused();
  await enterGuestBooking(page);
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toBeVisible();
  await expect(page.locator("#booking-variant-clinic")).toBeChecked();
  await expect(page.getByTestId("booking-close")).toBeVisible();
  await page.getByTestId("booking-close").click();
  await expect(page.getByRole("heading", { name: "Reserva tu hora" })).toBeVisible();
});

test("D-090 focused public routes require one exclusive non-empty capability and keep invalid neutral", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 560 });
  const focusedParams = () => new URL(page.url()).searchParams;
  const invalid = page.getByTestId("public-route-invalid");

  await page.goto(
    "/preview?qa=tools&consent=consent-central-pac-central-003-1&marketing=baja-central-pac-central-002-1",
  );
  await expect(invalid).toBeVisible();
  await expect(page.getByRole("heading", { name: "Enlace no válido" })).toBeVisible();
  await expect(page.getByTestId("public-practice-name")).toHaveCount(0);
  await expect(
    page.locator('[data-testid="public-logo-image"], [data-testid="public-logo-fallback"]'),
  ).toHaveCount(0);
  await expect(page.getByTestId("invitation-enrollment")).toHaveCount(0);
  await expect(page.getByTestId("marketing-preferences")).toHaveCount(0);
  await expect(page.getByTestId("patient-management")).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Gestionar mi reserva" })).toHaveCount(0);
  await expect(page.getByTestId("manage-focused-route")).toHaveCount(0);
  await expect(page.getByTestId("booking-button")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Reserva tu hora" })).toHaveCount(0);
  const invalidText = (await invalid.innerText()) ?? "";
  expect(invalidText).not.toContain("consent-central-");
  expect(invalidText).not.toContain("baja-central-");
  await page.getByTestId("public-route-invalid-return").click();
  await expect(page.getByRole("heading", { name: "Reserva tu hora" })).toBeVisible();
  await expect(page.getByTestId("public-practice-name")).toBeVisible();
  await expect(page.getByTestId("booking-button")).toBeVisible();
  await expect(invalid).toHaveCount(0);
  expect(focusedParams().has("consent")).toBe(false);
  expect(focusedParams().has("marketing")).toBe(false);
  expect(focusedParams().has("manage")).toBe(false);

  // Empty focused value still activates public neutral state from the intranet default.
  await page.goto("/preview?qa=tools");
  await expect(page.getByRole("heading", { name: "Ingreso a la intranet" })).toBeVisible();
  await page.goto("/preview?qa=tools&consent=");
  await expect(invalid).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ingreso a la intranet" })).toHaveCount(0);
  await expect(page.getByTestId("invitation-enrollment")).toHaveCount(0);
  await expect(page.getByTestId("public-practice-name")).toHaveCount(0);
  await page.getByTestId("public-route-invalid-return").click();
  await expect(page.getByRole("heading", { name: "Reserva tu hora" })).toBeVisible();

  // Duplicate keys and later mixed popstate routes never open manager or recipient details.
  await page.evaluate(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("manage", "gestion-inexistente");
    url.searchParams.append("manage", "gestion-inexistente");
    window.history.pushState({ manage: "gestion-inexistente" }, "", url.toString());
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(invalid).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Gestionar mi reserva" })).toHaveCount(0);
  await expect(page.getByTestId("patient-management")).toHaveCount(0);
  await expect(page.getByTestId("public-practice-name")).toHaveCount(0);
  await page.getByTestId("public-route-invalid-return").click();
  await expect(page.getByRole("heading", { name: "Reserva tu hora" })).toBeVisible();
  await page.evaluate(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("marketing", "baja-central-pac-central-002-1");
    url.searchParams.append("consent", "consent-central-pac-central-003-1");
    window.history.pushState({ mixed: "1" }, "", url.toString());
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(invalid).toBeVisible();
  await expect(page.getByTestId("marketing-preferences")).toHaveCount(0);
  await expect(page.getByTestId("invitation-enrollment")).toHaveCount(0);
  await expect(page.getByTestId("public-practice-name")).toHaveCount(0);
  await page.getByTestId("public-route-invalid-return").click();

  // Isolated valid routes retain their recipient surfaces.
  await page.goto("/preview?qa=tools&consent=consent-central-pac-central-003-1");
  await expect(page.getByTestId("invitation-enrollment")).toBeVisible();
  await expect(invalid).toHaveCount(0);
  await expect(page.getByTestId("public-practice-name")).toHaveCount(0);
  await page.goto("/preview?qa=tools&marketing=baja-central-pac-central-002-1");
  await expect(page.getByTestId("marketing-preferences")).toBeVisible();
  await expect(page.getByTestId("marketing-current")).toHaveText("Aceptado");
  await expect(invalid).toHaveCount(0);
  await expect(page.getByTestId("public-practice-name")).toHaveCount(0);
  await page.goto("/preview?qa=tools&manage=gestion-inexistente");
  const manageDialog = page.getByRole("dialog", { name: "Gestionar mi reserva" });
  await expect(manageDialog).toBeVisible();
  await expect(manageDialog.getByTestId("manage-not-found")).toBeVisible();
  await expect(invalid).toHaveCount(0);
  await expect(page.getByTestId("public-practice-name")).toHaveCount(0);
});

test("loads the approved brand fonts and theme-aware wordmark tokens", async ({ page }) => {
  await signIn(page, "admin");

  const light = await page.evaluate(async () => {
    await document.fonts.ready;
    const wordmark = document.querySelector('[data-testid="shell-wordmark"]') as HTMLElement;
    const footer = document.querySelector('[data-testid="identity-footer"]') as HTMLElement;
    const children = Array.from(wordmark.children) as HTMLElement[];
    return {
      status: document.fonts.status,
      cabin: document.fonts.check('500 16px "LogSalud Cabin"'),
      inter400: document.fonts.check('400 16px "LogSalud Inter"'),
      inter500: document.fonts.check('500 16px "LogSalud Inter"'),
      inter600: document.fonts.check('600 16px "LogSalud Inter"'),
      family: getComputedStyle(wordmark).fontFamily,
      weight: getComputedStyle(wordmark).fontWeight,
      text: (wordmark.textContent ?? "").trim(),
      parentBg: getComputedStyle(wordmark.parentElement as HTMLElement).backgroundColor,
      footerBg: getComputedStyle(footer).backgroundColor,
      log: getComputedStyle(children[0]!).color,
      salud: getComputedStyle(children[1]!).color,
    };
  });

  expect(light.status).toBe("loaded");
  expect(light.cabin).toBe(true);
  expect(light.inter400).toBe(true);
  expect(light.inter500).toBe(true);
  expect(light.inter600).toBe(true);
  expect(light.family).toContain("LogSalud Cabin");
  expect(light.weight).toBe("500");
  expect(light.text).toBe("logsalud");
  expect(light.parentBg).toBe("rgba(0, 0, 0, 0)");
  expect(light.log).toBe("rgb(191, 98, 72)");
  expect(light.salud).toBe("rgb(57, 108, 145)");

  await page.getByTestId("theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  const dark = await page.evaluate(() => {
    const wordmark = document.querySelector('[data-testid="shell-wordmark"]') as HTMLElement;
    const footer = document.querySelector('[data-testid="identity-footer"]') as HTMLElement;
    const children = Array.from(wordmark.children) as HTMLElement[];
    const parse = (value: string): number[] =>
      (value.match(/\d+/g) ?? []).slice(0, 3).map(Number);
    const luminance = (rgb: number[]): number => {
      const channels = rgb.map((channel) => {
        const value = channel / 255;
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
    };
    const contrast = (foreground: string, background: string): number => {
      const first = luminance(parse(foreground));
      const second = luminance(parse(background));
      const lighter = Math.max(first, second);
      const darker = Math.min(first, second);
      return (lighter + 0.05) / (darker + 0.05);
    };
    const footerBg = getComputedStyle(footer).backgroundColor;
    const log = getComputedStyle(children[0]!).color;
    const salud = getComputedStyle(children[1]!).color;
    return {
      log,
      salud,
      footerBg,
      logContrast: contrast(log, footerBg),
      saludContrast: contrast(salud, footerBg),
      parentBg: getComputedStyle(wordmark.parentElement as HTMLElement).backgroundColor,
    };
  });

  expect(dark.parentBg).toBe("rgba(0, 0, 0, 0)");
  expect(dark.log).toBe("rgb(228, 155, 134)");
  expect(dark.salud).toBe("rgb(169, 217, 245)");
  expect(dark.logContrast).toBeGreaterThanOrEqual(4.5);
  expect(dark.saludContrast).toBeGreaterThanOrEqual(4.5);
});

test("uses an optional dark logo by theme with fallback, removal and legacy storage", async ({
  page,
}) => {
  await signIn(page, "admin");
  await completeAdminSetup(page, "Centro Logo Tema");
  await page.getByTestId("nav-practice_settings").click();
  await openSettingsEdit(page);

  await page.getByTestId("identity-logo-input").setInputFiles({
    name: "logo-claro.png",
    mimeType: "image/png",
    buffer: LOGO,
  });
  await expect(page.getByTestId("identity-logo-preview")).toBeVisible();
  await page.getByTestId("identity-dark-logo-input").setInputFiles({
    name: "logo-oscuro.png",
    mimeType: "image/png",
    buffer: DARK_LOGO,
  });
  await expect(page.getByTestId("identity-dark-logo-preview")).toBeVisible();
  const normalSrc = await page.getByTestId("identity-logo-preview").getAttribute("src");
  const darkSrc = await page.getByTestId("identity-dark-logo-preview").getAttribute("src");
  expect(normalSrc).toBeTruthy();
  expect(darkSrc).toBeTruthy();
  expect(darkSrc).not.toBe(normalSrc);

  // Settings preview follows the active theme in its bounded edit modal.
  await expect(page.getByTestId("logo-ratio-5x2-img")).toHaveAttribute("src", normalSrc ?? "");
  await page.getByTestId("settings-save").click();
  const savedAck = page.getByRole("dialog", { name: "Cambios guardados" });
  await expect(savedAck).toBeVisible();
  await expect(savedAck.getByTestId("operation-ack-message")).toHaveCount(0);
  expect((((await savedAck.innerText()) ?? "").match(/Cambios guardados/g) ?? []).length).toBe(1);
  await acceptAck(page, "Cambios guardados.");

  await page.getByTestId("theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await openSettingsEdit(page);
  await expect(page.getByTestId("logo-ratio-5x2-img")).toHaveAttribute("src", darkSrc ?? "");
  await page.getByTestId("settings-cancel").click();
  await page.getByTestId("theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  await page.getByTestId("nav-overview").click();
  await expect(page.getByTestId("shell-logo-image")).toHaveAttribute("src", normalSrc ?? "");
  await page.getByTestId("theme-toggle").click();
  await expect(page.getByTestId("shell-logo-image")).toHaveAttribute("src", darkSrc ?? "");
  await page.getByTestId("theme-toggle").click();
  await expect(page.getByTestId("shell-logo-image")).toHaveAttribute("src", normalSrc ?? "");

  // Public landing uses the same theme-aware logo.
  await page.getByTestId("user-menu-trigger").click();
  await page.getByTestId("view-public").click();
  await expect(page.getByTestId("public-logo-image")).toHaveAttribute("src", normalSrc ?? "");
  await page.getByTestId("theme-toggle").click();
  await expect(page.getByTestId("public-logo-image")).toHaveAttribute("src", darkSrc ?? "");
  await page.getByTestId("theme-toggle").click();
  await page.getByTestId("public-back-intranet").click();

  // Reload persists both logos and the dark theme.
  await page.getByTestId("theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByTestId("shell-logo-image")).toHaveAttribute("src", darkSrc ?? "");

  // Removing the dark logo falls back to the normal logo.
  await page.getByTestId("nav-practice_settings").click();
  await openSettingsEdit(page);
  await page.getByTestId("identity-dark-logo-clear").click();
  await page.getByTestId("settings-save").click();
  await acceptAck(page, "Cambios guardados.");
  await page.getByTestId("nav-overview").click();
  await expect(page.getByTestId("shell-logo-image")).toHaveAttribute("src", normalSrc ?? "");

  // Invalid dark upload is rejected and blocks saving.
  await page.getByTestId("nav-practice_settings").click();
  await openSettingsEdit(page);
  await page.getByTestId("identity-dark-logo-input").setInputFiles({
    name: "notas.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("x"),
  });
  await expect(page.getByTestId("identity-dark-logo-error")).toContainText("PNG, JPEG o WebP");
  await page.getByTestId("settings-save").click();
  await expect(page.getByTestId("settings-error")).toContainText("Corrija la selección de logo");

  // Legacy storage without darkLogo keeps working and falls back to the normal logo.
  await page.evaluate(() => {
    const key = "logsalud.identity.preview.v1.practices";
    const raw = localStorage.getItem(key);
    if (!raw) {
      return;
    }
    const store = JSON.parse(raw) as { practices?: Record<string, { darkLogo?: unknown }> };
    const central = store.practices?.central;
    if (central) {
      delete central.darkLogo;
      localStorage.setItem(key, JSON.stringify(store));
    }
  });
  await page.reload();
  await expect(page.getByTestId("shell-logo-image")).toHaveAttribute("src", normalSrc ?? "");
});

test("shows the QA banner and rejects invalid credentials", async ({ page }) => {
  await page.goto("/preview?qa=tools");

  await expect(page.getByTestId("preview-banner")).toContainText("sin autenticación real");
  await expect(page.getByTestId("preview-disclaimer")).toContainText("sin backend");
  await expect(
    page.getByRole("heading", { name: "Ingreso a la intranet" }),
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
  await expect(page.getByTestId("setup-note")).toContainText("locales");
  await expect(page.getByTestId("setup-provisioned-note")).toHaveCount(0);
});

test("persists admin identity, logo, colors and theme across reload", async ({ page }) => {
  // F-002-C01 authorizes a bounded per-test deadline for this long scenario;
  // measured isolated duration ~21-24s, while accumulated full-suite load can
  // exceed the global 30s without any assertion or app failure.
  test.setTimeout(45_000);
  await signIn(page, "admin");
  await completeAdminSetup(page, "Centro Kinésico Demo");

  await page.getByTestId("nav-practice_settings").click();
  await expect(page.getByTestId("identity-metadata")).toContainText("centro-kinesico-central");
  await expect(page.getByTestId("identity-metadata")).toContainText("Plan V1");
  await expect(page.getByTestId("identity-settings-summary")).toContainText("Centro Kinésico Demo");
  await openSettingsEdit(page);
  await page.locator("#identity-description").fill("Práctica de la vista previa.");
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
  await acceptAck(page, "Cambios guardados.");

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
  await openSettingsEdit(page);
  await page
    .locator("#identity-description")
    .fill("Descripción actualizada en la segunda edición.");
  await page.getByTestId("settings-save").click();
  await acceptAck(page, "Cambios guardados.");

  await page.getByTestId("mode-public").click();
  await expect(page.getByTestId("public-practice-name")).toHaveText("Centro Kinésico Demo");
  await expect(page.getByTestId("public-logo-image")).toBeVisible();
  await expect(page.getByTestId("public-email")).toHaveText("equipo@demo.test");
  await expect(page.getByTestId("public-email")).toHaveAttribute("href", "mailto:equipo@demo.test");
  await expect(page.getByTestId("public-wordmark")).toHaveText("logsalud");
  await expect(page.getByRole("heading", { name: "Reserva tu hora" })).toBeVisible();
  await expect(page.getByTestId("returning-booking-button")).toHaveCount(0);
  await expect(page.getByTestId("marketing-open")).toHaveText("Preferencias de marketing");
  await expect(page.getByTestId("booking-availability-note")).toHaveCount(0);
  await expect(page.getByText("Confirmación inmediata de la reserva.")).toHaveCount(0);
  await enterGuestBooking(page);
  await expect(page.getByTestId("public-booking")).toBeVisible();
  await expect(page.getByTestId("booking-form")).toBeVisible();
  await expect(page.locator("#booking-treatment-input")).toBeVisible();
  await expect(page.getByTestId("booking-privacy-note")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent")).toHaveCount(0);
  await expect(page.getByTestId("booking-submit")).toHaveCount(0);
  await page.getByTestId("booking-close").click();
  await expect(page.getByTestId("public-booking")).toHaveCount(0);
  await expect(page.getByTestId("booking-button")).toBeFocused();

  await page.reload();
  await page.getByTestId("nav-practice_settings").click();
  await expect(page.getByTestId("identity-settings-summary")).toContainText(
    "Descripción actualizada en la segunda edición.",
  );
  await openSettingsEdit(page);
  await expect(page.locator("#identity-description")).toHaveValue(
    "Descripción actualizada en la segunda edición.",
  );
  await page.getByTestId("settings-cancel").click();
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

  await signOutViaMenu(page);
  await expect(page.getByTestId("signin-signed-out")).toContainText("cerrada");
  await expect(page.getByTestId("identity-shell")).toHaveCount(0);

  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Ingreso a la intranet" }),
  ).toBeVisible();
});

test("applies role-specific navigation and denies unauthorized direct access", async ({ page }) => {
  await signIn(page, "professional");
  await expect(page.getByTestId("nav-agenda")).toBeVisible();
  expect(await sidebarNavOrder(page)).toEqual([
    "nav-overview",
    "nav-agenda",
    "nav-patients",
    "nav-clinical",
    "nav-programs",
    "nav-reports",
    "nav-messages",
  ]);
  await expect(page.getByTestId("nav-patients")).toBeVisible();
  await expect(page.getByTestId("nav-practice_settings")).toHaveCount(0);
  await expect(page.getByTestId("nav-team")).toHaveCount(0);
  await expect(page.getByTestId("nav-reports")).toBeDisabled();
  await expect(page.getByTestId("nav-reports")).toContainText("Próximamente");
  await expect(page.getByTestId("nav-reports")).not.toContainText("No disponible en V1");
  await expect(page.getByTestId("nav-messages")).toBeDisabled();
  await expect(page.getByTestId("nav-messages")).toContainText("Próximamente");
  await expect(page.getByTestId("nav-messages")).not.toContainText("No disponible en V1");
  await expect(page.getByTestId("nav-finance")).toHaveCount(0);
  await expect(page.getByTestId("nav-owner_tools")).toHaveCount(0);

  // Upcoming modules are labeled as product "Próximamente", not V1/unavailable.
  const futureCard = page.getByTestId("future-modules-card");
  await expect(futureCard).toBeVisible();
  await expect(futureCard).toContainText("Reportes");
  await expect(futureCard).toContainText("Próximamente");
  await expect(futureCard).not.toContainText("Área clínica");
  await expect(futureCard).not.toContainText("No disponible en V1");

  await page.getByTestId("attempt-settings").click();
  await expect(page.getByTestId("access-denied")).toContainText("Solo el rol administrativo");
  await page.getByTestId("denied-back").click();
  await expect(page.getByTestId("overview-panel")).toBeVisible();

  await signOutViaMenu(page);
  await page.locator("#preview-scenario").selectOption("dual");
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("nav-practice_settings")).toBeVisible();
  await expect(page.getByTestId("nav-team")).toBeVisible();
  await expect(page.getByTestId("nav-agenda")).toBeVisible();
  expect(await sidebarNavOrder(page)).toEqual([
    "nav-overview",
    "nav-agenda",
    "nav-team",
    "nav-services",
    "nav-patients",
    "nav-clinical",
    "nav-programs",
    "nav-reports",
    "nav-messages",
    "nav-practice_settings",
  ]);
  await expect(page.getByTestId("nav-clinical")).toBeEnabled();
  await expect(page.getByTestId("nav-clinical")).toContainText("Atenciones");
  await expect(page.getByTestId("nav-clinical")).not.toContainText("Próximamente");
  await page.getByTestId("nav-team").click();
  await expect(page.getByTestId("team-panel")).toBeVisible();
  await expect(page.getByTestId("nav-team")).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("team-row").first()).toBeVisible();

  await signOutViaMenu(page);
  await page.locator("#preview-scenario").selectOption("admin");
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("nav-clinical")).toBeVisible();
  await expect(page.getByTestId("nav-patients")).toBeVisible();
  await expect(page.getByTestId("nav-programs")).toBeVisible();
  await expect(page.getByTestId("nav-agenda")).toHaveText("Agendas del equipo");
  expect(await sidebarNavOrder(page)).toEqual([
    "nav-overview",
    "nav-agenda",
    "nav-team",
    "nav-services",
    "nav-patients",
    "nav-clinical",
    "nav-programs",
    "nav-reports",
    "nav-messages",
    "nav-practice_settings",
  ]);
  await page.getByTestId("nav-overview").click();
  await page.getByTestId("attempt-clinical").click();
  await expect(page.getByTestId("access-allowed")).toContainText("Atenciones");
});

test("limits the second-practice fixture to its own practice", async ({ page }) => {
  await signIn(page, "second_practice");
  await expect(page.getByTestId("shell-practice-name")).toHaveText("Clínica Norte");
  await expect(page.getByTestId("nav-practice_settings")).toHaveCount(0);

  await page.getByTestId("attempt-cross-practice").click();
  await expect(page.getByTestId("access-denied")).toContainText("otra consulta");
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
  await acceptAck(page, "Identidad aplicada");
  await page.getByTestId("setup-finish").click();

  await page.setViewportSize({ width: 390, height: 844 });
  const sidebar = page.getByTestId("identity-sidebar");
  await expect(sidebar).toBeHidden();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);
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
  await expect
    .poll(async () => (await sidebar.boundingBox())?.width ?? expandedWidth)
    .toBeLessThan(120);
  const collapsedWidth = (await sidebar.boundingBox())?.width ?? expandedWidth;
  expect(collapsedWidth).toBeLessThan(expandedWidth);
  expect(collapsedWidth).toBeLessThan(120);
});

test("keeps the staff sidebar fixed while scrolling long content on desktop and tablet", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await signIn(page, "admin");
  await completeAdminSetup(page, "Centro Kinésico Scroll");
  await page.getByTestId("nav-practice_settings").click();
  await expect(page.getByTestId("practice-settings-panel")).toBeVisible();
  await expectStickySidebar(page);

  await page.setViewportSize({ width: 820, height: 900 });
  await expect(page.getByTestId("identity-sidebar")).toBeVisible();
  await expectStickySidebar(page);
});

test("derives a single active destination from setup through navigation and denial", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signIn(page, "admin");

  // Initial setup: the rendered administrator destination is active.
  await expect(page.getByTestId("setup-title")).toBeVisible();
  await expect(page.getByTestId("nav-practice_settings")).toContainText("Administrador");
  await expect(page.getByTestId("settings-title")).toHaveText("Administrador");
  await expect(page.getByTestId("nav-practice_settings")).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("nav-practice_settings")).toHaveAttribute("data-active", "true");
  await expect(activeNavItems(page)).toHaveCount(1);

  // Administrative tabs keep the approved order and Consulta is the default.
  await expect(page.getByRole("tab")).toHaveText(["Consulta", "Agenda", "Papelera"]);
  await expect(page.getByRole("tab", { name: "Consulta" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("admin-consulta-tab")).toBeVisible();

  // The Agenda tab is reachable before initial setup completes.
  await page.getByRole("tab", { name: "Agenda" }).click();
  await expect(page.getByTestId("admin-agenda-panel")).toBeVisible();
  await expect(page.getByTestId("setup-title")).toBeHidden();
  await expect(activeNavItems(page)).toHaveCount(1);

  // The Papelera tab is reachable before initial setup completes.
  await page.getByRole("tab", { name: "Papelera" }).click();
  await expect(page.getByTestId("admin-recycle-bin")).toBeVisible();
  await expect(page.getByTestId("setup-title")).toBeHidden();
  await expect(activeNavItems(page)).toHaveCount(1);

  // Returning to Consulta still shows the uncompleted setup wizard.
  await page.getByRole("tab", { name: "Consulta" }).click();
  await expect(page.getByTestId("setup-title")).toBeVisible();
  await expect(page.getByTestId("settings-title")).toHaveText("Administrador");

  await completeAdminSetup(page, "Centro Kinésico Activo");
  await expect(page.getByTestId("nav-overview")).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("nav-overview")).toHaveAttribute("data-active", "true");
  await expect(page.getByTestId("nav-practice_settings")).not.toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(activeNavItems(page)).toHaveCount(1);

  await page.getByTestId("nav-team").click();
  await expect(page.getByTestId("team-panel")).toBeVisible();
  await expect(page.getByTestId("nav-team")).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("nav-overview")).not.toHaveAttribute("aria-current", "page");
  await expect(activeNavItems(page)).toHaveCount(1);

  await page.getByTestId("nav-overview").click();
  await expect(page.getByTestId("overview-panel")).toBeVisible();
  await expect(page.getByTestId("nav-overview")).toHaveAttribute("aria-current", "page");
  await expect(activeNavItems(page)).toHaveCount(1);

  // Disabled/unavailable destinations never become active.
  for (const moduleId of ["reports", "messages"]) {
    await expect(page.getByTestId(`nav-${moduleId}`)).toBeDisabled();
    await expect(page.getByTestId(`nav-${moduleId}`)).not.toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByTestId(`nav-${moduleId}`)).not.toHaveAttribute(
      "data-active",
      "true",
    );
  }

  // A denied direct action keeps the actual permitted view active.
  await signOutViaMenu(page);
  await page.locator("#preview-scenario").selectOption("professional");
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("overview-panel")).toBeVisible();
  await expect(page.getByTestId("nav-overview")).toHaveAttribute("aria-current", "page");

  await page.getByTestId("attempt-settings").click();
  await expect(page.getByTestId("access-denied")).toBeVisible();
  await expect(page.getByTestId("nav-overview")).toHaveAttribute("aria-current", "page");
  await expect(activeNavItems(page)).toHaveCount(1);

  await page.getByTestId("denied-back").click();
  await expect(page.getByTestId("overview-panel")).toBeVisible();
  await expect(page.getByTestId("nav-overview")).toHaveAttribute("aria-current", "page");
  await expect(activeNavItems(page)).toHaveCount(1);
});

test("keeps the active destination and bounded layout when the sidebar is collapsed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await signIn(page, "admin");
  await completeAdminSetup(page, "Centro Kinésico Plegado");
  await page.getByTestId("nav-practice_settings").click();
  await expect(page.getByTestId("practice-settings-panel")).toBeVisible();

  const sidebar = page.getByTestId("identity-sidebar");
  const expandedWidth = (await sidebar.boundingBox())?.width ?? 0;
  expect(expandedWidth).toBeGreaterThan(200);

  const collapse = page.getByTestId("identity-nav-collapse");
  await expect(collapse).toHaveAttribute("aria-pressed", "false");
  await collapse.click();
  await expect(collapse).toHaveAttribute("aria-pressed", "true");

  await expect
    .poll(async () => (await sidebar.boundingBox())?.width ?? expandedWidth)
    .toBeLessThan(120);
  const collapsedWidth = (await sidebar.boundingBox())?.width ?? expandedWidth;
  expect(collapsedWidth).toBeLessThan(expandedWidth);
  expect(collapsedWidth).toBeLessThan(120);

  const active = page.getByTestId("nav-practice_settings");
  await expect(active).toHaveAttribute("aria-current", "page");
  await expect(active).toHaveAttribute("data-active", "true");
  await expect(active).toHaveClass(/text-primary/);
  await expect(active).toHaveClass(/font-semibold/);
  await expect(activeNavItems(page)).toHaveCount(1);

  await expectStickySidebar(page);

  await collapse.click();
  await expect(collapse).toHaveAttribute("aria-pressed", "false");
  await expect
    .poll(async () => (await sidebar.boundingBox())?.width ?? 0)
    .toBeGreaterThanOrEqual(expandedWidth - 1);
  const restoredWidth = (await sidebar.boundingBox())?.width ?? 0;
  expect(restoredWidth).toBeGreaterThanOrEqual(expandedWidth - 1);
  const overflowFree = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1,
  );
  expect(overflowFree).toBe(true);
});

test("compacts the shared header on scroll and restores at top or on upward intent", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await signIn(page, "admin");
  await completeAdminSetup(page, "Centro Kinésico Compacto");
  await page.getByTestId("nav-practice_settings").click();
  await expect(page.getByTestId("practice-settings-panel")).toBeVisible();

  await settleScroll(page, "top", false);
  await expectHeaderHeight(page, 68, 80);
  const expanded = await readHeader(page);
  expect(expanded.brandWidth).toBeGreaterThan(40);
  expect(expanded.roleWidth).toBeGreaterThan(20);

  const maxScroll = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight,
  );
  expect(maxScroll).toBeGreaterThan(150);
  const down = Math.min(maxScroll - 20, Math.max(130, Math.round(maxScroll * 0.8)));
  const up = Math.max(25, down - 80);

  await settleScroll(page, down, true);
  await expectHeaderHeight(page, 36, 45);
  await expect.poll(async () => {
    const { brandWidth, roleWidth } = await readHeader(page);
    return Math.max(brandWidth, roleWidth);
  }).toBeLessThanOrEqual(1);
  await expectSidebarAligned(page);
  const layout = await readStickyLayout(page);
  expect(layout.sidebarRight).toBeLessThanOrEqual(layout.mainLeft + 1);
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.viewportWidth + 1);

  // Clear upward intent restores the institutional header.
  await settleScroll(page, up, false);
  await expectHeaderHeight(page, 68, 80);

  // Returning to the top also restores it and allows compacting again.
  await settleScroll(page, "bottom", true);
  await settleScroll(page, "top", false);
  await expectHeaderHeight(page, 68, 80);
});

test("offers scroll-to-top and home controls without losing the current destination", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await signIn(page, "admin");
  await completeAdminSetup(page, "Centro Kinésico Navegación");
  await page.getByTestId("nav-practice_settings").click();
  await expect(page.getByTestId("practice-settings-panel")).toBeVisible();

  await settleScroll(page, "top", false);
  await settleScroll(page, "bottom", true);
  await page.getByTestId("scroll-top").click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await settleScroll(page, "top", false);
  await expect(page.getByTestId("practice-settings-panel")).toBeVisible();
  await expect(page.getByTestId("nav-practice_settings")).toHaveAttribute("aria-current", "page");
  await expect(activeNavItems(page)).toHaveCount(1);

  await settleScroll(page, "bottom", true);
  await page.getByTestId("header-home").click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await settleScroll(page, "top", false);
  await expect(page.getByTestId("overview-panel")).toBeVisible();
  await expect(page.getByTestId("nav-overview")).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("nav-home")).toHaveCount(0);
  await expect(activeNavItems(page)).toHaveCount(1);
  await expect(page.getByTestId("public-practice-name")).toHaveCount(0);
});

test("exposes an accessible user menu with disclosure, dismissal and logout", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signIn(page, "professional");

  const trigger = page.getByTestId("user-menu-trigger");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  const panel = page.getByTestId("user-menu-panel");
  await expect(panel).toBeVisible();
  await expect(page.getByTestId("user-menu-name")).toHaveText("Tomás Pérez");
  await expect(page.getByTestId("user-menu-role")).toHaveText("Profesional");

  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(trigger).toBeFocused();

  // ArrowDown opens the menu and moves focus to the logout item.
  await trigger.focus();
  await page.keyboard.press("ArrowDown");
  await expect(panel).toBeVisible();
  await expect(page.getByTestId("session-signout")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();

  // Outside click dismisses without leaving the panel open.
  await trigger.click();
  await expect(panel).toBeVisible();
  await page.getByTestId("overview-panel").click({ position: { x: 10, y: 10 } });
  await expect(panel).toHaveCount(0);

  await openUserMenu(page);
  await page.getByTestId("session-signout").click();
  await expect(
    page.getByRole("heading", { name: "Ingreso a la intranet" }),
  ).toBeVisible();
  await expect(page.getByTestId("identity-shell")).toHaveCount(0);
});

test("keeps an amber sun, neutral moon and theme access in compact mode", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await signIn(page, "admin");
  await completeAdminSetup(page, "Centro Kinésico Tema");
  await page.getByTestId("nav-practice_settings").click();
  const toggle = page.getByTestId("theme-toggle");

  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(toggle).toHaveAttribute("data-sun-color", "#b45309");
  const sunColor = await toggle
    .locator("svg")
    .evaluate((element) => getComputedStyle(element).color);
  expect(sunColor).toBe("rgb(180, 83, 9)");
  expect(await sunContrast(page)).toBeGreaterThanOrEqual(3);

  await settleScroll(page, "top", false);
  await settleScroll(page, "bottom", true);
  await expect(toggle).toBeVisible();
  const box = await toggle.boundingBox();
  expect(box).not.toBeNull();
  if (box) {
    expect(box.width).toBeGreaterThanOrEqual(40);
    expect(box.height).toBeGreaterThanOrEqual(40);
  }

  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(toggle).toHaveAttribute("data-sun-color", "#fbbf24");
  expect(await sunContrast(page)).toBeGreaterThanOrEqual(3);
  // The moon keeps its inherited neutral appearance (no inline colour).
  await expect(toggle.locator("svg")).not.toHaveAttribute("style");
  const moonColor = await toggle
    .locator("svg")
    .evaluate((element) => getComputedStyle(element).color);
  const toggleColor = await toggle.evaluate((element) => getComputedStyle(element).color);
  expect(moonColor).toBe(toggleColor);
});

test("honours reduced motion while the compact header still works", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1280, height: 720 });
  await signIn(page, "admin");
  await completeAdminSetup(page, "Centro Kinésico Sin Movimiento");
  await page.getByTestId("nav-practice_settings").click();

  const transition = await page.getByTestId("identity-header").evaluate((element) => {
    const style = getComputedStyle(element);
    return { property: style.transitionProperty, duration: style.transitionDuration };
  });
  expect(transition.property === "none" || transition.duration === "0s").toBe(true);

  await settleScroll(page, "top", false);
  await settleScroll(page, "bottom", true);
  await expectHeaderHeight(page, 36, 45);
  await page.getByTestId("scroll-top").click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await settleScroll(page, "top", false);
});

test("keeps mobile controls usable, compact and the drawer accessible", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "admin");
  await completeAdminSetup(page, "Centro Kinésico Móvil");

  const controls = [
    "identity-nav-toggle",
    "theme-toggle",
    "user-menu-trigger",
    "scroll-top",
    "header-home",
  ];
  for (const id of controls) {
    const box = await page.getByTestId(id).boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.width).toBeGreaterThanOrEqual(40);
      expect(box.height).toBeGreaterThanOrEqual(40);
    }
  }

  const sidebar = page.getByTestId("identity-sidebar");
  await expect(sidebar).toBeHidden();
  await page.getByTestId("identity-nav-toggle").click();
  await expect(sidebar).toBeVisible();
  await page.getByTestId("nav-practice_settings").click();
  await expect(page.getByTestId("practice-settings-panel")).toBeVisible();
  await expect(sidebar).toBeHidden();

  await settleScroll(page, "top", false);
  await settleScroll(page, "bottom", true);
  for (const id of controls) {
    const box = await page.getByTestId(id).boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.width).toBeGreaterThanOrEqual(40);
      expect(box.height).toBeGreaterThanOrEqual(40);
    }
  }
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);

  await page.getByTestId("identity-nav-toggle").click();
  await expect(sidebar).toBeVisible();
  await page.getByTestId("identity-nav-close").click();
  await expect(sidebar).toBeHidden();
});

test("surfaces deterministic adapter loading, error and forbidden states", async ({ page }) => {
  await signIn(page, "admin");
  await completeAdminSetup(page, "Centro Kinésico Estados");

  const forced = page.locator("#preview-forced-state");
  await forced.selectOption("loading");
  await expect(page.getByTestId("adapter-loading")).toBeVisible();
  await expect(page.getByTestId("identity-shell")).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await waitForCompact(page, false);
  await expect(page.getByTestId("shell-practice-name")).toBeVisible();

  await forced.selectOption("error");
  await expect(page.getByTestId("adapter-error")).toContainText("No fue posible cargar");
  await page.getByTestId("adapter-retry").click();
  await expect(page.getByTestId("overview-panel")).toBeVisible();

  await forced.selectOption("forbidden");
  await expect(page.getByTestId("adapter-forbidden")).toContainText("No tiene permiso");
  await page.getByTestId("adapter-retry").click();
  await expect(page.getByTestId("overview-panel")).toBeVisible();
  await expect(page.getByTestId("attempt-cross-practice")).toBeVisible();
});

test("clears every logo preview and saved logo from either removal control", async ({ page }) => {
  await signIn(page, "admin");
  await completeAdminSetup(page, "Centro Kinésico Logo");
  await page.getByTestId("nav-practice_settings").click();
  await openSettingsEdit(page);

  const input = page.getByTestId("identity-logo-input");
  await input.setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: LOGO });
  await expect(page.getByTestId("identity-logo-preview")).toBeVisible();
  for (const ratio of RATIOS) {
    await expect(page.getByTestId(`logo-ratio-${ratio}-img`)).toBeVisible();
  }
  await page.getByTestId("settings-save").click();
  await acceptAck(page, "Cambios guardados.");

  // FileField "Quitar" clears the single authoritative selection and all previews.
  await openSettingsEdit(page);
  await page.getByTestId("identity-logo-clear").click();
  await expect(page.getByTestId("identity-logo-preview")).toHaveCount(0);
  for (const ratio of RATIOS) {
    await expect(page.getByTestId(`logo-ratio-${ratio}-img`)).toHaveCount(0);
  }
  await expect(page.getByTestId("logo-clear")).toHaveCount(0);
  await page.getByTestId("settings-save").click();
  await acceptAck(page, "Cambios guardados.");

  // Save + reload: the practice falls back to the neutral monogram.
  await page.reload();
  await expect(page.getByTestId("nav-overview")).toBeVisible();
  await expect(page.getByTestId("shell-logo-image")).toHaveCount(0);
  await expect(page.getByTestId("shell-logo-fallback")).toBeVisible();
  await page.getByTestId("nav-practice_settings").click();
  await openSettingsEdit(page);
  await expect(page.getByTestId("identity-logo-preview")).toHaveCount(0);
  for (const ratio of RATIOS) {
    await expect(page.getByTestId(`logo-ratio-${ratio}-img`)).toHaveCount(0);
  }

  // The parent "Quitar logo guardado" also clears the FileField preview.
  await page
    .getByTestId("identity-logo-input")
    .setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: LOGO });
  await expect(page.getByTestId("identity-logo-preview")).toBeVisible();
  await page.getByTestId("logo-clear").click();
  await expect(page.getByTestId("identity-logo-preview")).toHaveCount(0);
  for (const ratio of RATIOS) {
    await expect(page.getByTestId(`logo-ratio-${ratio}-img`)).toHaveCount(0);
  }
  await expect(page.getByTestId("logo-clear")).toHaveCount(0);

  // The native input was reset, so the same filename can be selected again.
  await page
    .getByTestId("identity-logo-input")
    .setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: LOGO });
  await expect(page.getByTestId("identity-logo-preview")).toBeVisible();
});

test("rejects an invalid logo replacement without saving over the valid one", async ({ page }) => {
  await signIn(page, "admin");
  await completeAdminSetup(page, "Centro Kinésico Reemplazo");
  await page.getByTestId("nav-practice_settings").click();
  await openSettingsEdit(page);

  const input = page.getByTestId("identity-logo-input");
  await input.setInputFiles({ name: "valido.png", mimeType: "image/png", buffer: LOGO });
  await expect(page.getByTestId("logo-ratio-5x2-img")).toBeVisible();
  const savedLogo = await page.getByTestId("logo-ratio-5x2-img").getAttribute("src");
  expect(savedLogo).toMatch(/^data:image\/png;base64,/);
  await page.getByTestId("settings-save").click();
  await acceptAck(page, "Cambios guardados.");
  await openSettingsEdit(page);

  await input.setInputFiles({ name: "notas.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await expect(page.getByTestId("identity-logo-error")).toContainText("PNG, JPEG o WebP");
  // The rejected replacement leaves the authoritative selection untouched.
  await expect(page.getByTestId("logo-ratio-5x2-img")).toHaveAttribute("src", savedLogo ?? "");

  await page.getByTestId("settings-save").click();
  await expect(page.getByTestId("settings-error")).toContainText(
    "Corrija la selección de logo antes de guardar",
  );
  await expect(page.getByTestId("operation-ack")).toHaveCount(0);

  // Reload keeps the previous valid logo, never the rejected replacement.
  await page.reload();
  await page.getByTestId("nav-practice_settings").click();
  await openSettingsEdit(page);
  await expect(page.getByTestId("logo-ratio-5x2-img")).toHaveAttribute("src", savedLogo ?? "");
  await expect(page.getByTestId("identity-logo-error")).toHaveCount(0);
});

test("restores a past-expiry session into the recovery state without renewal", async ({ page }) => {
  await page.goto("/preview?qa=tools");
  await page.evaluate(
    ([key]) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          fixture: "admin",
          expiresAt: "2000-01-01T00:00:00.000Z",
        }),
      );
    },
    [SESSION_KEY],
  );

  await page.reload();
  await expect(page.getByTestId("session-expired")).toContainText("expiró");
  await expect(page.getByTestId("preview-session")).toContainText("Sesión expirada");
  await expect(page.getByTestId("identity-shell")).toHaveCount(0);
  const stored = await page.evaluate(([key]) => localStorage.getItem(key), [SESSION_KEY]);
  expect(stored).toBeNull();

  // Recovery requires a new explicit sign-in; nothing is renewed silently.
  await page.getByTestId("session-recover").click();
  await page.locator("#preview-scenario").selectOption("admin");
  await expect(page.locator("#signin-username")).toHaveValue("admin");
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("identity-shell")).toBeVisible();
});

test("falls back to known fixtures when stored practices or session are corrupt", async ({ page }) => {
  await page.goto("/preview");
  // Malformed JSON and a null session must not crash module initialization.
  await page.evaluate(
    ([sessionKey, practicesKey]) => {
      localStorage.setItem(practicesKey, "{malformed json");
      localStorage.setItem(sessionKey, "null");
    },
    [SESSION_KEY, PRACTICES_KEY],
  );
  await page.reload();
  await expect(page.locator("#signin-username")).toBeVisible();
  await expect(page.getByTestId("session-expired")).toHaveCount(0);

  // Unknown practice ids and partial records are ignored, never created.
  await page.evaluate(
    ([sessionKey, practicesKey]) => {
      localStorage.setItem(
        practicesKey,
        JSON.stringify({
          version: 1,
          practices: {
            ghost: {
              id: "ghost",
              slug: "ghost",
              displayName: "Práctica Fantasma",
              description: "No debe renderizarse.",
              email: "ghost@example.test",
              phone: "+56 2 0000 0000",
              plan: "V1 · demostración",
              provisionedOn: "2026-01-01",
              primaryColor: "#396c91",
              secondaryColor: "#a94f39",
              logo: null,
              setupComplete: true,
            },
            central: { id: "central", displayName: "Corrupto" },
          },
        }),
      );
      localStorage.setItem(
        sessionKey,
        JSON.stringify({ version: 1, fixture: "ghost", expiresAt: "not-a-date" }),
      );
    },
    [SESSION_KEY, PRACTICES_KEY],
  );
  await page.reload();
  await expect(page.locator("#signin-username")).toBeVisible();
  await expect(page.getByText("Práctica Fantasma")).toHaveCount(0);

  await signIn(page, "admin");
  await expect(page.getByTestId("shell-practice-name")).toHaveText("Centro Kinésico Central");
  await expect(page.getByTestId("setup-title")).toBeVisible();
  await expect(page.getByText("Práctica Fantasma")).toHaveCount(0);
});
