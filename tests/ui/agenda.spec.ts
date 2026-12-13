import { expect, test, type Page } from "@playwright/test";

async function openAgenda(page: Page, profile: string) {
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption(profile);
  await expect(page.locator("#signin-username")).not.toHaveValue("");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-agenda").click();
  await expect(page.getByTestId("agenda-summary")).toBeVisible();
}

test("professional inspects the same day across views and clears a free hour", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openAgenda(page, "professional");
  const date = page.getByTestId("agenda-date");
  const today = await date.inputValue();
  const calendar = page.getByTestId("agenda");
  await expect(calendar.locator("[data-day]")).toHaveCount(7);
  await expect(page.getByTestId("agenda-event-consultation")).toContainText("Camila R.");
  const duration = page.getByTestId("agenda-event-consultation").getByText(/45 min/);
  await expect(duration).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  expect(await duration.evaluate((el) =>
    el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
  )).toBe(true);
  await page.getByTestId("agenda-detail-consultation").click();
  await expect(page.getByTestId("agenda-event-consultation")).toContainText("45 min");
  await expect(page.getByTestId("agenda-readonly-consultation")).toContainText("Ocupado");
  const free = page.getByTestId("slot-" + today + "T09:00");
  const selection = page.getByTestId("agenda-selection");
  await free.click();
  await expect(selection).toContainText("09:00");
  await page.getByTestId("agenda-next").click();
  await expect(selection).toHaveCount(0);
  await expect(date).not.toHaveValue(today);
  await page.getByTestId("agenda-today").click();
  await expect(free).toHaveAttribute("aria-pressed", "false");
  await free.click();
  await page.getByTestId("agenda-view-month").click();
  await expect(selection).toHaveCount(0);
  const day = page.getByTestId("agenda-month-day-" + today);
  await expect(day).toHaveAttribute("data-count", "2");
  await day.click();
  await page.getByTestId("agenda-detail-break").click();
  await expect(page.getByTestId("agenda-readonly-break")).toContainText("No disponible");
  for (const hour of ["10:00", "13:00"]) {
    await expect(page.getByTestId("slot-" + today + "T" + hour)).toHaveCount(0);
  }
  await free.click();
  await expect(page.getByTestId("agenda-selection")).toContainText("09:00");
  await page.getByRole("button", { name: "Limpiar selección" }).click();
  await expect(free).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("agenda-selection")).toHaveCount(0);
  await free.click();
  await expect(selection).toContainText("09:00");
  await date.fill(today === "2031-04-09" ? "2031-04-10" : "2031-04-09");
  await expect(selection).toHaveCount(0);
  await expect(page.getByTestId("agenda-empty")).toBeVisible();
});

for (const [profile, name] of [["dual", "Elisa M."], ["second_practice", "Nicolás V."]]) {
  test(profile + " has a separate calendar on a narrow screen", async ({ page }) => {
    await openAgenda(page, profile);
    await page.getByTestId("theme-toggle").click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId("agenda-view-day").click();
    await expect(page.getByTestId("agenda-event-consultation")).toContainText(name);
    await expect(page.getByTestId("agenda-panel")).not.toContainText("Camila R.");
    await page.getByTestId("agenda-availability").uncheck();
    await expect(page.locator('[data-testid^="slot-"]')).toHaveCount(0);
    await expect(page.getByTestId("agenda-event-break")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
}
