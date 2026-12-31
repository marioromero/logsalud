import { expect, test, type Page } from "@playwright/test";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

const WEEKDAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

function keyOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function shiftedKey(days: number): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return keyOf(date);
}

const TODAY = shiftedKey(0);
const TODAY_WEEKDAY = WEEKDAYS[new Date().getDay()];

function tokenContrast(page: Page, foreground: string, background: string): Promise<number> {
  return page.evaluate(
    ([fg, bg]) => {
      const parse = (value: string): number[] => {
        const trimmed = value.trim();
        if (trimmed.startsWith("rgb")) {
          const channels = trimmed.match(/\d+/g) ?? [];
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
      const style = getComputedStyle(document.documentElement);
      const first = luminance(parse(style.getPropertyValue(fg)));
      const second = luminance(parse(style.getPropertyValue(bg)));
      const lighter = Math.max(first, second);
      const darker = Math.min(first, second);
      return (lighter + 0.05) / (darker + 0.05);
    },
    [foreground, background],
  );
}

test("renders the master gallery and all required control sections", async ({ page }) => {
  await page.goto("/gallery");

  await expect(page.getByTestId("gallery-title")).toBeVisible();
  await expect(page.locator("[data-control]")).toHaveCount(26);
  await expect(page.getByTestId("wordmark")).toBeVisible();
});

test("demonstrates contextual information help with hover, pointer travel, focus and dismissal", async ({
  page,
}) => {
  await page.goto("/gallery");
  const control = page.locator("#control-context_help");
  await control.scrollIntoViewIfNeeded();
  await expect(control).toBeVisible();
  const trigger = control.getByRole("button", {
    name: "Información: Duración de ejemplo (min)",
  });
  const field = page.getByTestId("demo-context-help-field");
  const neighbor = page.getByTestId("demo-context-help-neighbor");
  const tooltip = page.getByRole("tooltip");
  await expect(field).toHaveValue("60");
  await expect(neighbor).not.toBeChecked();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");

  await trigger.hover();
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toContainText("Tiempo reservado para cada consulta inicial.");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await tooltip.hover();
  await expect(tooltip).toBeVisible();
  await expect(field).toHaveValue("60");
  await expect(neighbor).not.toBeChecked();
  await expect(field).not.toBeFocused();

  await page.mouse.move(0, 0);
  await expect(tooltip).toHaveCount(0);

  await trigger.click();
  await expect(tooltip).toBeVisible();
  await trigger.click();
  await expect(tooltip).toHaveCount(0);
  await page.keyboard.press("Tab");

  await trigger.focus();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tooltip).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(field).toHaveValue("60");
  await expect(neighbor).not.toBeChecked();

  await trigger.click();
  await expect(tooltip).toBeVisible();
  await page.getByTestId("gallery-title").click();
  await expect(tooltip).toHaveCount(0);
  await expect(field).toHaveValue("60");
  await expect(neighbor).not.toBeChecked();
});

test.describe("contextual information help on touch", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("opens by tap, stays inside the viewport and closes on tap or outside tap", async ({
    page,
  }) => {
    await page.goto("/gallery");
    const control = page.locator("#control-context_help");
    await control.scrollIntoViewIfNeeded();
    const trigger = control.getByRole("button", {
      name: "Información: Duración de ejemplo (min)",
    });
    const tooltip = page.getByRole("tooltip");
    const neighbor = page.getByTestId("demo-context-help-neighbor");

    await trigger.tap();
    await expect(tooltip).toBeVisible();
    const box = await tooltip.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
      expect(box.y + box.height).toBeLessThanOrEqual(844);
    }
    await expect(neighbor).not.toBeChecked();
    await trigger.tap();
    await expect(tooltip).toHaveCount(0);

    await trigger.tap();
    await expect(tooltip).toBeVisible();
    await page.getByTestId("wordmark").tap();
    await expect(tooltip).toHaveCount(0);
    await expect(neighbor).not.toBeChecked();
  });
});

test("demonstrates shared operation feedback toast and acknowledgement modal", async ({ page }) => {
  await page.goto("/gallery");
  const control = page.locator("#control-operation_feedback");
  await control.scrollIntoViewIfNeeded();
  await expect(control).toBeVisible();
  await page.getByTestId("gallery-operation-toast-trigger").click();
  await expect(page.getByTestId("operation-toast-message")).toHaveText("Profesional reactivado.");
  await expect(page.getByTestId("operation-toast")).toBeVisible();
  await page.getByTestId("operation-toast-close").click();
  await expect(page.getByTestId("operation-toast")).toHaveCount(0);

  await page.getByTestId("gallery-operation-ack-trigger").click();
  const ack = page.getByRole("dialog", { name: "Cambios guardados" });
  await expect(ack).toBeVisible();
  await expect(ack.getByTestId("operation-ack-message")).toHaveCount(0);
  const ackText = (await ack.innerText()).trim();
  expect(ackText.match(/Cambios guardados/g)).toHaveLength(1);
  await page.getByTestId("operation-ack-accept").click();
  await expect(ack).toHaveCount(0);

  await page.getByTestId("gallery-operation-ack-danger-trigger").click();
  const danger = page.getByRole("dialog", { name: "No se pudo completar la acción" });
  await expect(danger).toBeVisible();
  await expect(danger.getByTestId("operation-ack-message")).toContainText("Revisa los datos");
  await page.getByTestId("operation-ack-accept").click();
  await expect(danger).toHaveCount(0);
});

test("loads the locked brand fonts and theme-aware wordmark without white chips", async ({
  page,
}) => {
  await page.goto("/gallery");

  const light = await page.evaluate(async () => {
    await document.fonts.ready;
    const wordmark = document.querySelector('[data-testid="wordmark"]') as HTMLElement;
    const children = Array.from(wordmark.children) as HTMLElement[];
    const resources = performance
      .getEntriesByType("resource")
      .map((entry) => entry.name)
      .filter((name) => name.includes("cabin") || name.includes("inter-latin"));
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
      log: getComputedStyle(children[0]!).color,
      salud: getComputedStyle(children[1]!).color,
      resources,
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
  expect(light.resources.some((name) => name.includes("/build/assets/cabin-latin-500"))).toBe(true);
  expect(light.resources.some((name) => name.includes("/build/assets/inter-latin-400"))).toBe(true);
  expect(light.resources.every((name) => name.includes("/build/assets/"))).toBe(true);

  await page.getByTestId("theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  const dark = await page.evaluate(() => {
    const wordmark = document.querySelector('[data-testid="wordmark"]') as HTMLElement;
    const children = Array.from(wordmark.children) as HTMLElement[];
    const style = getComputedStyle(document.documentElement);
    const parse = (value: string): number[] => {
      const trimmed = value.trim();
      if (trimmed.startsWith("#")) {
        const hex = trimmed.slice(1);
        return [0, 2, 4].map((index) => Number.parseInt(hex.slice(index, index + 2), 16));
      }
      return (trimmed.match(/\d+/g) ?? []).slice(0, 3).map(Number);
    };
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
    const background = style.getPropertyValue("--ls-surface").trim();
    const log = getComputedStyle(children[0]!).color;
    const salud = getComputedStyle(children[1]!).color;
    return {
      log,
      salud,
      logContrast: contrast(log, background),
      saludContrast: contrast(salud, background),
      parentBg: getComputedStyle(wordmark.parentElement as HTMLElement).backgroundColor,
    };
  });

  expect(dark.log).toBe("rgb(228, 155, 134)");
  expect(dark.salud).toBe("rgb(169, 217, 245)");
  expect(dark.parentBg).toBe("rgba(0, 0, 0, 0)");
  expect(dark.logContrast).toBeGreaterThanOrEqual(4.5);
  expect(dark.saludContrast).toBeGreaterThanOrEqual(4.5);
});

test("autocompletes multiple selections, excludes unavailable options and removes chips", async ({
  page,
}) => {
  await page.goto("/gallery");
  const control = page.locator("#control-autocomplete_multi");
  await control.scrollIntoViewIfNeeded();
  const input = page.getByTestId("demo-autocomplete-input");

  await input.fill("Bru");
  await page.getByTestId("demo-autocomplete-option-bruno").click();
  await expect(page.getByTestId("demo-autocomplete-chip-bruno")).toBeVisible();

  await input.fill("Car");
  await page.getByTestId("demo-autocomplete-option-carla").click();
  await expect(page.getByTestId("demo-autocomplete-value")).toContainText("ana, bruno, carla");

  await input.fill("Diego");
  await expect(page.getByTestId("demo-autocomplete-empty")).toBeVisible();

  await page.getByTestId("demo-autocomplete-remove-ana").click();
  await expect(page.getByTestId("demo-autocomplete-chip-ana")).toHaveCount(0);
  await expect(page.getByTestId("demo-autocomplete-value")).toContainText("bruno, carla");

  await page.getByTestId("demo-autocomplete-remove-carla").click();
  await input.fill("Car");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("demo-autocomplete-chip-carla")).toBeVisible();

  // Loading, error and disabled states are visible and accessible.
  await expect(page.getByTestId("demo-autocomplete-loading-loading")).toBeVisible();
  await expect(page.getByTestId("demo-autocomplete-loading-input")).toBeDisabled();
  await expect(page.getByTestId("demo-autocomplete-error-error")).toContainText(
    "No se pudieron cargar",
  );
  await expect(page.getByTestId("demo-autocomplete-error-input")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(page.getByTestId("demo-autocomplete-error-input")).toHaveAttribute(
    "aria-describedby",
    "demo-autocomplete-error-error",
  );
  await expect(page.getByTestId("demo-autocomplete-disabled-input")).toBeDisabled();
  await expect(page.getByTestId("demo-autocomplete-disabled-chip-ana")).toBeVisible();
  await expect(page.getByTestId("demo-autocomplete-disabled-remove-ana")).toHaveCount(0);
});

test("preserves disclosure content while collapsing and expanding", async ({ page }) => {
  await page.goto("/gallery");
  const control = page.locator("#control-collapsible_section");
  await control.scrollIntoViewIfNeeded();
  const field = page.locator("#demo-disclosure-field");
  await field.fill("Nota conservada");
  await page.getByTestId("demo-disclosure-toggle").click();
  await expect(page.getByTestId("demo-disclosure-content")).toBeHidden();
  await expect(page.getByTestId("demo-disclosure-toggle")).toHaveAttribute("aria-expanded", "false");
  await page.getByTestId("demo-disclosure-toggle").click();
  await expect(page.getByTestId("demo-disclosure-content")).toBeVisible();
  await expect(field).toHaveValue("Nota conservada");
});

test("formats money zero and thousands separators and rejects invalid entry", async ({ page }) => {
  await page.goto("/gallery");
  const control = page.locator("#control-money_field");
  await control.scrollIntoViewIfNeeded();
  const field = page.locator("#demo-money");

  await field.fill("0");
  await field.blur();
  await expect(field).toHaveValue("$0");

  await field.fill("$25.000");
  await field.blur();
  await expect(page.getByTestId("demo-money-value")).toContainText("$25.000");

  await field.fill("abc");
  await expect(page.getByTestId("demo-money-error")).toBeVisible();
  await expect(page.getByTestId("demo-money-value")).toContainText("$25.000");
  await expect(page.getByTestId("demo-money-value")).not.toContainText("$NaN");
  await expect(field).toHaveValue("abc");

  await field.fill("1.2.3");
  await expect(page.getByTestId("demo-money-error")).toBeVisible();
  await field.fill("25.0000");
  await expect(page.getByTestId("demo-money-error")).toBeVisible();
  await expect(page.getByTestId("demo-money-value")).not.toContainText("$0");
  await expect(page.getByTestId("demo-money-value")).not.toContainText("$NaN");

  await field.fill("$0");
  await field.blur();
  await expect(page.getByTestId("demo-money-error")).toHaveCount(0);
  await expect(field).toHaveValue("$0");
  await expect(page.getByTestId("demo-money-value")).toContainText("$0");

  await field.fill("$25.000");
  await field.blur();
  await expect(field).toHaveValue("$25.000");
  await expect(page.getByTestId("demo-money-value")).toContainText("$25.000");
});

test("toggles between light and dark themes", async ({ page }) => {
  await page.goto("/gallery");

  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "light");

  await page.getByTestId("theme-toggle").click();
  await expect(html).toHaveAttribute("data-theme", "dark");

  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
});

test("validates brand HEX, derives accessible contrast for extremes, and restores defaults", async ({ page }) => {
  await page.goto("/gallery");

  const primary = page.getByTestId("color-primary-hex");
  await primary.fill("#ffffff");
  await page.getByTestId("color-secondary-hex").fill("#000000");
  await page.getByRole("button", { name: "Aplicar colores" }).click();
  await expect(page.getByTestId("brand-status")).toContainText("aplicados");
  await expect(primary).toHaveValue("#ffffff");

  await expect
    .poll(() => tokenContrast(page, "--ls-primary", "--ls-surface"))
    .toBeGreaterThanOrEqual(4.5);
  await expect
    .poll(() => tokenContrast(page, "--ls-primary-line", "--ls-surface"))
    .toBeGreaterThanOrEqual(3);

  await primary.fill("#000000");
  await page.getByRole("button", { name: "Aplicar colores" }).click();
  await expect
    .poll(() => tokenContrast(page, "--ls-primary", "--ls-surface"))
    .toBeGreaterThanOrEqual(4.5);

  await page.getByTestId("theme-toggle").click();
  await expect
    .poll(() => tokenContrast(page, "--ls-primary", "--ls-surface"))
    .toBeGreaterThanOrEqual(4.5);
  await expect
    .poll(() => tokenContrast(page, "--ls-primary-line", "--ls-surface"))
    .toBeGreaterThanOrEqual(3);

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await page.getByRole("button", { name: "Restaurar predeterminados" }).click();
  await expect(primary).toHaveValue("#396c91");
  await expect(page.getByTestId("color-secondary-hex")).toHaveValue("#a94f39");
  const inlineBrand = await page.evaluate(() =>
    document.documentElement.style.getPropertyValue("--ls-brand-primary"),
  );
  expect(inlineBrand).toBe("");

  await primary.fill("#12345");
  await page.getByRole("button", { name: "Aplicar colores" }).click();
  await expect(page.getByText("Use un HEX de 6 dígitos")).toBeVisible();
});

test("validates logo type and size with local preview and clear", async ({ page }) => {
  await page.goto("/gallery");

  const input = page.getByTestId("upload-logo-input");
  await input.setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByTestId("upload-logo-preview")).toBeVisible();
  await expect(page.getByTestId("upload-logo-name")).toContainText("logo.png");

  await page.getByTestId("upload-logo-clear").click();
  await expect(page.getByTestId("upload-logo-preview")).toHaveCount(0);

  await input.setInputFiles({ name: "notas.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await expect(page.getByTestId("upload-logo-error")).toContainText("PNG, JPEG o WebP");

  await input.setInputFiles({
    name: "grande.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(2 * 1024 * 1024 + 1),
  });
  await expect(page.getByTestId("upload-logo-error")).toContainText("2 MB");
});

test("traps modal focus and restores it to the trigger", async ({ page }) => {
  await page.goto("/gallery");

  const trigger = page.getByTestId("modal-trigger");
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(page.getByRole("button", { name: "Cerrar" })).toBeFocused();

  for (let index = 0; index < 5; index += 1) {
    await page.keyboard.press("Tab");
    const inside = await page.evaluate(() =>
      Boolean(document.activeElement?.closest('[role="dialog"]')),
    );
    expect(inside).toBe(true);
  }
  await page.keyboard.press("Shift+Tab");
  expect(
    await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]'))),
  ).toBe(true);

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("supports keyboard tabs with ARIA relationships", async ({ page }) => {
  await page.goto("/gallery");

  const summary = page.getByRole("tab", { name: "Resumen" });
  await summary.focus();
  await page.keyboard.press("ArrowRight");

  const notes = page.getByRole("tab", { name: "Notas" });
  await expect(notes).toBeFocused();
  await expect(notes).toHaveAttribute("aria-selected", "true");

  const notesId = await notes.getAttribute("id");
  await expect(page.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", notesId ?? "");
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: "Archivos" })).toBeFocused();
});

test("offers collapsible mobile navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/gallery");

  const sidebar = page.getByTestId("sidebar");
  await expect(sidebar).toBeHidden();

  await page.getByTestId("nav-toggle").click();
  await expect(sidebar).toBeVisible();

  await page.getByRole("link", { name: "Botones" }).click();
  await expect(sidebar).toBeHidden();
});

test("groups the agenda, moves plans locally, and keeps choice states independent", async ({ page }) => {
  await page.goto("/gallery");

  const agenda = page.locator('[data-control="calendar"]');
  await expect(agenda.locator("[data-day]")).toHaveCount(7);
  const freeSlot = agenda.getByTestId(`slot-${TODAY}T09:00`);
  await expect(freeSlot).toHaveCount(1);
  await freeSlot.click();
  await expect(page.getByTestId("calendar-selected")).toContainText(TODAY_WEEKDAY);
  await expect(page.getByTestId("calendar-selected")).toContainText("09:00");
  // Las horas ocupadas se renderizan como sesión, no como cupo libre.
  await expect(agenda.getByTestId(`slot-${TODAY}T10:00`)).toHaveCount(0);
  await expect(agenda.getByTestId("agenda-event-e1")).toBeVisible();

  await expect(page.getByTestId("plan-order")).toContainText(
    "Plan lumbar · Rehabilitación hombro · Plan cervical",
  );
  await page.getByRole("button", { name: "Mover Rehabilitación hombro arriba" }).click();
  await expect(page.getByTestId("plan-order")).toContainText(
    "Rehabilitación hombro · Plan lumbar · Plan cervical",
  );

  const consent = page.getByTestId("choice-consent");
  await expect(consent).not.toBeChecked();
  const reminders = page.getByRole("switch", { name: "Recordatorios por correo" });
  await reminders.click();
  await expect(reminders).toHaveAttribute("aria-checked", "true");
  await expect(consent).not.toBeChecked();

  await page.getByRole("radio", { name: "Teléfono" }).check();
  await page.getByLabel("Servicio").selectOption("kinesiologia");
  await expect(page.getByRole("radio", { name: "Teléfono" })).toBeChecked();

  const segmented = page.getByTestId("choice-segmented-gallery");
  await expect(segmented).toBeVisible();
  await expect(page.getByTestId("choice-segmented-neutral-accept")).not.toBeChecked();
  await expect(page.getByTestId("choice-segmented-neutral-decline")).not.toBeChecked();
  await expect(page.getByTestId("choice-segmented-accepted-accept")).toBeChecked();
  await expect(page.getByTestId("choice-segmented-rejected-decline")).toBeChecked();
  await expect(page.getByTestId("choice-segmented-disabled-accept")).toBeDisabled();
  await expect(page.getByTestId("choice-segmented-disabled-decline")).toBeDisabled();
  await expect(segmented).toContainText("Selecciona una opción");
  await page.getByTestId("choice-segmented-neutral-decline").check();
  await expect(page.getByTestId("choice-segmented-neutral-decline")).toBeChecked();
  await expect(page.getByTestId("choice-segmented-neutral-accept")).not.toBeChecked();
});

test("keeps semantic status tones distinct and independent from the brand", async ({ page }) => {
  await page.goto("/gallery");

  const status = page.locator('[data-control="status"]');
  await expect(status).toBeVisible();

  const badges = await status.locator("[data-tone]").evaluateAll((elements) =>
    elements.map((element) => ({
      tone: element.getAttribute("data-tone"),
      label: (element.textContent ?? "").trim(),
      color: getComputedStyle(element).color,
    })),
  );

  const find = (label: string) => badges.find((badge) => badge.label === label);
  expect(find("Confirmada")?.tone).toBe("confirmed");
  expect(find("Completada")?.tone).toBe("completed");
  expect(find("Activo")?.tone).toBe("active");

  const colors = ["Confirmada", "Completada", "Activo"].map((label) => find(label)?.color);
  expect(new Set(colors).size).toBe(3);

  // Cambiar la marca no altera el significado de los estados.
  await page.getByTestId("color-primary-hex").fill("#7b1fa2");
  await page.getByRole("button", { name: "Aplicar colores" }).click();
  const afterBrand = await status.locator("[data-tone]").evaluateAll((elements) =>
    elements.map((element) => ({ tone: element.getAttribute("data-tone"), label: (element.textContent ?? "").trim(), color: getComputedStyle(element).color })),
  );
  const afterConfirmed = afterBrand.find((badge) => badge.label === "Confirmada")?.color;
  expect(afterConfirmed).toBe(find("Confirmada")?.color);
});

test("searches and navigates the grouped catalog", async ({ page }) => {
  await page.goto("/gallery");

  const search = page.getByTestId("catalog-search");
  await search.fill("agenda");
  const results = page.getByTestId("catalog-results");
  await expect(results).toBeVisible();
  await results.getByRole("link", { name: /Calendario y agenda/ }).click();
  await expect(page).toHaveURL(/#control-calendar$/);
  await expect(page.locator('[data-control="calendar"]')).toBeInViewport();

  const group = page.getByRole("button", { name: /Componentes/ });
  await expect(group).toHaveAttribute("aria-expanded", "true");
  await group.click();
  await expect(group).toHaveAttribute("aria-expanded", "false");
  await group.click();
  await expect(group).toHaveAttribute("aria-expanded", "true");
});

test("switches agenda views, expands read-only detail and navigates dates", async ({ page }) => {
  await page.goto("/gallery");

  const agenda = page.locator('[data-control="calendar"]');
  await expect(agenda.getByTestId("agenda-view-week")).toHaveAttribute("aria-pressed", "true");

  await agenda.getByTestId("agenda-view-day").click();
  await expect(agenda.getByTestId("agenda-view-day")).toHaveAttribute("aria-pressed", "true");
  await expect(agenda.getByTestId("agenda-event-e1")).toBeVisible();
  await expect(agenda.getByTestId("agenda-event-e1")).toContainText("10:00");
  await agenda.getByTestId("agenda-detail-e1").click();
  await expect(agenda.getByTestId("agenda-readonly-e1")).toContainText("Solo lectura");
  await expect(agenda.getByTestId("agenda-readonly-e1")).toContainText("45 min");

  // El bloqueo se conserva como detalle de solo lectura, sin acción de reserva.
  await expect(agenda.getByTestId("agenda-event-e2")).toContainText("No disponible");
  await agenda.getByTestId("agenda-detail-e2").click();
  await expect(agenda.getByTestId("agenda-readonly-e2")).toContainText("bloque confirmado");

  // El mes deriva sus conteos de las mismas sesiones y abre la vista diaria.
  await agenda.getByTestId("agenda-view-month").click();
  const todayCell = agenda.getByTestId(`agenda-month-day-${TODAY}`);
  await expect(todayCell).toBeVisible();
  // e7 is scheduled for the last day of the current month. When that day
  // is today or tomorrow the count must include it, not assume an empty day.
  const anchorDate = new Date(`${TODAY}T12:00:00`);
  const lastDay = keyOf(new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 0, 12));
  const tomorrow = shiftedKey(1);
  await expect(todayCell).toHaveAttribute("data-count", TODAY === lastDay ? "4" : "3");
  await expect(agenda.getByTestId(`agenda-month-day-${tomorrow}`)).toHaveAttribute("data-count", tomorrow === lastDay ? "1" : "0");
  // Keep a separate exact zero assertion even when e7 falls on tomorrow.
  if (tomorrow === lastDay) {
    await expect(agenda.getByTestId(`agenda-month-day-${shiftedKey(2)}`)).toHaveAttribute("data-count", "0");
  }

  // Un mes sin fixtures no inventa conteos.
  await agenda.getByTestId("agenda-next").click();
  await agenda.getByTestId("agenda-next").click();
  const counts = await agenda.locator("[data-count]").evaluateAll((cells) =>
    cells.map((cell) => cell.getAttribute("data-count")),
  );
  expect(counts.every((count) => count === "0")).toBe(true);

  await agenda.getByTestId("agenda-prev").click();
  await agenda.getByTestId("agenda-prev").click();
  await todayCell.click();
  await expect(agenda.getByTestId("agenda-view-day")).toHaveAttribute("aria-pressed", "true");

  await agenda.getByTestId("agenda-today").click();
  await expect(agenda.getByTestId("agenda-date")).toHaveValue(TODAY);

  await agenda.getByTestId("agenda-prev").click();
  await expect(agenda.getByTestId("agenda-date")).toHaveValue(shiftedKey(-1));
  await agenda.getByTestId("agenda-next").click();
  await expect(agenda.getByTestId("agenda-date")).toHaveValue(TODAY);

  // La disponibilidad solo alterna cupos libres; las sesiones permanecen.
  await agenda.getByTestId("agenda-view-week").click();
  await expect(agenda.getByTestId(`slot-${TODAY}T09:00`)).toHaveCount(1);
  await agenda.getByTestId("agenda-availability").uncheck();
  await expect(agenda.getByTestId(`slot-${TODAY}T09:00`)).toHaveCount(0);
  await expect(agenda.getByTestId("agenda-event-e1")).toBeVisible();
  await agenda.getByTestId("agenda-availability").check();
  await expect(agenda.getByTestId(`slot-${TODAY}T09:00`)).toHaveCount(1);
});

test("drags a session between plans and moves another with the keyboard menu", async ({ page }) => {
  await page.goto("/gallery");

  const board = page.getByTestId("session-board");
  await board.scrollIntoViewIfNeeded();
  await expect(board.getByTestId("session-group-g1").getByTestId("session-s1")).toHaveCount(1);
  await expect(board.getByTestId("session-group-unassigned").getByTestId("session-s4")).toHaveCount(1);

  const handle = page.getByRole("button", { name: "Arrastrar Evaluación inicial" });
  const target = page.getByTestId("session-group-g2");
  await target.scrollIntoViewIfNeeded();
  await handle.scrollIntoViewIfNeeded();
  const from = await handle.boundingBox();
  const to = await target.boundingBox();
  expect(from).not.toBeNull();
  expect(to).not.toBeNull();
  if (from && to) {
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + 90, { steps: 12 });
    await page.mouse.up();
  }

  await expect(target.getByTestId("session-s1")).toHaveCount(1);
  await expect(page.getByTestId("session-s1")).toHaveCount(1);
  await expect(page.getByTestId("session-group-g1").getByTestId("session-s1")).toHaveCount(0);

  const menu = page.getByLabel("Mover Revisión de ejercicios a otro grupo");
  await menu.selectOption("g3");
  await expect(page.getByTestId("session-group-g3").getByTestId("session-s4")).toHaveCount(1);
  await expect(page.getByTestId("session-s4")).toHaveCount(1);
  await expect(page.getByTestId("session-status")).toContainText("Plan cervical");
});

test("filters, sorts, paginates, and shows table states", async ({ page }) => {
  await page.goto("/gallery");

  const search = page.getByTestId("table-search");
  await search.fill("Paciente sintético B");
  await expect(page.locator("table").first().locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("table").first().locator("tbody")).toContainText(
    "Paciente sintético B",
  );

  await search.fill("");
  const mainTable = page.locator("table").first();
  await mainTable.getByRole("button", { name: "Ordenar por Paciente" }).click();
  await expect(mainTable.getByRole("columnheader", { name: /Paciente/ })).toHaveAttribute(
    "aria-sort",
    "ascending",
  );

  await page.getByTestId("table-next").click();
  await expect(page.getByTestId("table-page")).toContainText("Página 2 de 2");
  await expect(page.locator("table").first().locator("tbody")).toContainText(
    "Paciente sintético D",
  );

  await page.getByTestId("table-filter").selectOption("Confirmada");
  await expect(page.locator("table").first().locator("tbody tr")).toHaveCount(2);
  await expect(page.getByText("No fue posible cargar la tabla")).toBeVisible();
});
