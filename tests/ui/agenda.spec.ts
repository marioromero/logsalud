import { expect, test, type Page } from "@playwright/test";

async function openAgenda(page: Page, profile: string) {
  await page.goto("/preview?qa=1");
  await page.locator("#preview-scenario").selectOption(profile);
  await expect(page.locator("#signin-username")).not.toHaveValue("");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-agenda").click();
  await expect(page.getByTestId("agenda-summary")).toBeVisible();
}

test("professional inspects the same day across views and clears a free hour", async ({ page }) => {
  await openAgenda(page, "professional");
  const date = page.getByTestId("agenda-date");
  const today = await date.inputValue();
  const calendar = page.getByTestId("agenda");
  await expect(calendar.locator("[data-day]")).toHaveCount(7);
  await expect(page.getByTestId("agenda-event-consultation")).toContainText("Camila R.");
  await page.getByTestId("agenda-detail-consultation").click();
  await expect(page.getByTestId("agenda-event-consultation")).toContainText("45 min");
  await expect(page.getByTestId("agenda-readonly-consultation")).toContainText("Ocupado");
  await page.getByTestId("agenda-next").click();
  await expect(date).not.toHaveValue(today);
  await page.getByTestId("agenda-today").click();
  await page.getByTestId("agenda-view-month").click();
  const day = page.getByTestId("agenda-month-day-" + today);
  await expect(day).toHaveAttribute("data-count", "2");
  await day.click();
  await page.getByTestId("agenda-detail-break").click();
  await expect(page.getByTestId("agenda-readonly-break")).toContainText("No disponible");
  for (const hour of ["10:00", "13:00"]) {
    await expect(page.getByTestId("slot-" + today + "T" + hour)).toHaveCount(0);
  }
  const free = page.getByTestId("slot-" + today + "T09:00");
  await free.click();
  await expect(page.getByTestId("agenda-selection")).toContainText("09:00");
  await page.getByRole("button", { name: "Limpiar selección" }).click();
  await expect(free).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("agenda-selection")).toHaveCount(0);
  await date.fill(today === "2031-04-09" ? "2031-04-10" : "2031-04-09");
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
