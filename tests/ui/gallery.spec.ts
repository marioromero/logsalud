import { expect, test } from "@playwright/test";

test("renders the master gallery and all required control sections", async ({ page }) => {
  await page.goto("/gallery");

  await expect(page.getByTestId("gallery-title")).toBeVisible();
  await expect(page.locator("[data-control]")).toHaveCount(21);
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

test("switches tabs and opens the modal with keyboard dismissal", async ({ page }) => {
  await page.goto("/gallery");

  await page.getByRole("tab", { name: "Notas" }).click();
  await expect(page.getByText("Notas de demostración")).toBeVisible();

  await page.getByRole("button", { name: "Abrir diálogo" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
