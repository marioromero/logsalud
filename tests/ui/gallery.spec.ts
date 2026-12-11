import { expect, test, type Page } from "@playwright/test";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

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
  await expect(page.locator("[data-control]")).toHaveCount(21);
  await expect(page.getByTestId("wordmark")).toBeVisible();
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

  await expect(page.locator('[data-day="Lun"] [data-testid^="slot-"]')).toHaveCount(2);
  await page.getByTestId("slot-s1").click();
  await expect(page.getByTestId("calendar-selected")).toContainText("Lun 09:00");
  await expect(page.getByTestId("slot-s2")).toBeDisabled();
  await expect(page.getByTestId("slot-s4")).toBeDisabled();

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
  await agenda.getByTestId("agenda-event-detail-e1").click();
  await expect(agenda.getByTestId("agenda-event-panel-e1")).toContainText("Solo lectura");
  await expect(agenda.getByTestId("agenda-event-panel-e1")).toContainText("min");

  await agenda.getByTestId("agenda-view-month").click();
  await expect(agenda.getByTestId("agenda-month-day-2026-12-11")).toBeVisible();
  await agenda.getByTestId("agenda-month-day-2026-12-11").click();
  await expect(agenda.getByTestId("agenda-view-day")).toHaveAttribute("aria-pressed", "true");

  await agenda.getByTestId("agenda-today").click();
  const today = new Date();
  const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  await expect(agenda.getByTestId("agenda-date")).toHaveValue(key);

  await agenda.getByTestId("agenda-view-week").click();
  await expect(agenda.getByTestId("slot-s1")).toHaveCount(1);
  await agenda.getByTestId("agenda-availability").uncheck();
  await expect(agenda.getByTestId("slot-s1")).toHaveCount(0);
  await expect(agenda.getByTestId("slot-s2")).toHaveCount(1);
  await agenda.getByTestId("agenda-availability").check();
  await expect(agenda.getByTestId("slot-s1")).toHaveCount(1);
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
