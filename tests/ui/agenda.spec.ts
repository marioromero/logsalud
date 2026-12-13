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

async function drag(page: Page, from: string, to: string) {
  const mode = page.getByTestId("block-mode");
  if (await mode.getAttribute("aria-pressed") === "false") await mode.click();
  await expect(page.getByTestId("block-guide")).toBeVisible();
  await page.getByTestId(from).evaluate(el => el.scrollIntoView({ block: "center" }));
  const a = await page.getByTestId(from).boundingBox();
  const b = await page.getByTestId(to).boundingBox();
  if (!a || !b) throw new Error("Calendar cells missing");
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await expect(page.getByTestId("drag-range")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.mouse.up();
  await expect(page.getByRole("dialog", { name: "Bloquear período" })).toBeVisible();
}

async function switchProfile(page: Page, profile: string) {
  await page.getByTestId("user-menu-trigger").click();
  await page.getByTestId("session-signout").click();
  await page.locator("#preview-scenario").selectOption(profile);
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-agenda").click();
}

test("the previous preview URL is clean, including after login", async ({page}) => {
  await page.goto("/preview?qa=1");
  await expect(page.getByTestId("preview-toolbar")).toHaveCount(0);
  await page.locator("#signin-username").fill("pro");
  await page.locator("#signin-password").fill("demo-pro");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-agenda").click();
  await expect(page.getByTestId("agenda-panel")).toBeVisible();
  await expect(page.getByTestId("preview-toolbar")).toHaveCount(0);
});

test("reverse hour drag, reserved reasons, grouped periods and release", async ({page}) => {
  await openAgenda(page,"professional");
  const today = await page.getByTestId("agenda-date").inputValue();
  const slot = "slot-" + today + "T";
  await drag(page, slot + "09:00", slot + "08:00");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("08:00–10:00");
  const reason = page.getByTestId("block-reason");
  await expect(reason).not.toHaveAttribute("list");
  const confirm = page.getByRole("button", { name: "Confirmar bloqueo" });
  for (const label of ["vacaciones", " LICENCIA MEDICA ", "Permiso especial"]) {
    await reason.fill(label);
    await expect(confirm).toBeDisabled();
  }
  await reason.fill("Trámite");
  await confirm.click();
  await expect(page.getByTestId("block-mode")).toHaveAttribute("aria-pressed","false");
  const list = page.getByTestId("block-list");
  await expect(list).not.toHaveAttribute("open");
  await expect(page.getByTestId("today-blocks")).toHaveText("2");
  for (const hour of ["08:00","09:00"]) await expect(page.getByTestId(slot+hour)).toHaveCount(0);
  const grouped = page.getByTestId("blocked-" + today + "T08:00");
  await expect(grouped).toContainText("08:00–10:00");
  await expect(page.getByTestId("blocked-" + today + "T09:00")).toHaveCount(0);
  await list.locator("summary").click();
  await expect(list.getByText(/Trámite/)).toBeVisible();
  await list.getByRole("button", { name: "Liberar" }).click();
  await page.getByRole("button", { name: "Confirmar liberación" }).click();
  await expect(page.getByTestId(slot+"09:00")).toBeVisible();
  await expect(page.getByTestId("today-blocks")).toHaveText("1");
  await page.getByTestId("agenda-view-day").click();
  await page.getByTestId("block-mode").click();
  await page.getByRole("button",{name:"Bloquear día completo"}).click();
  await expect(confirm).toBeDisabled();
  await page.getByTestId("keep-bookings").check();
  await confirm.click();
  await expect(page.getByTestId("agenda-event-consultation")).toContainText("Camila R.");
  await expect(page.getByTestId("agenda-event-break")).toBeVisible();
});

test("days and months can be dragged as single periods without expanding the list", async ({page}) => {
  await openAgenda(page,"professional");
  await page.getByTestId("agenda-date").fill("2036-02-01");
  await page.getByTestId("agenda-view-month").click();
  await drag(page,"agenda-month-day-2036-02-03","agenda-month-day-2036-02-05");
  const confirm = page.getByRole("button",{name:"Confirmar bloqueo"});
  await confirm.click();
  await expect(page.getByTestId("agenda-month-day-2036-02-04")).toHaveAttribute("data-count","1");
  await page.getByTestId("agenda-view-year").click();
  await drag(page,"agenda-year-month-2036-05","agenda-year-month-2036-03");
  await expect(page.getByRole("dialog")).toContainText("01/03/2036 al 31/05/2036");
  await confirm.click();
  await expect(page.getByTestId("today-blocks")).toHaveText("1");
  await expect(page.getByTestId("block-mode")).toHaveAttribute("aria-pressed","false");
  const list = page.getByTestId("block-list");
  await expect(list).not.toHaveAttribute("open");
  await list.locator("summary").click();
  await expect(list.getByRole("button",{name:"Liberar"})).toHaveCount(2);
  await drag(page,"agenda-year-month-2036-04","agenda-year-month-2036-06");
  await expect(confirm).toBeDisabled();
  await page.getByRole("button",{name:"Cancelar"}).click();
});

test("administrator manages scoped agendas and permissions without access to patient names", async ({page}) => {
  await openAgenda(page,"admin");
  const picker = page.getByTestId("agenda-professional");
  await page.getByTestId("agenda-professional-input").fill("Tomás");
  await page.getByTestId("agenda-professional-option-pro-tomas").click();
  await expect(page.getByTestId("agenda-panel")).not.toContainText("Camila R.");
  await page.getByTestId("agenda-professional-input").fill("Ignacio");
  await expect(page.getByTestId("agenda-professional-empty")).toBeVisible();
  await page.getByTestId("agenda-professional-input").press("Escape");
  async function setPolicy(mode: string, name?: string) {
    await page.getByRole("button",{name:"Permisos de bloqueo"}).click();
    await page.getByRole("radio",{name:mode}).check();
    if (name) {
      await page.getByTestId("block-allowed-input").fill(name);
      await page.getByTestId("block-allowed-option-pro-tomas").click();
    }
    await page.getByRole("button",{name:"Guardar permisos"}).click();
  }
  await setPolicy("Nadie");
  const create = page.getByTestId("block-mode");
  const today = await page.getByTestId("agenda-date").inputValue();
  await create.click();
  await page.getByTestId("slot-"+today+"T09:00").click();
  await expect(page.locator("#block-reasons option")).toHaveCount(3);
  await page.getByTestId("block-reason").fill("Capacitación");
  await page.getByRole("button",{name:"Confirmar bloqueo"}).click();
  await create.click();
  await page.getByTestId("slot-"+today+"T08:00").click();
  await expect(page.locator("#block-reasons option[value='Capacitación']")).toHaveCount(1);
  await page.getByRole("button",{name:"Cancelar"}).click();
  await switchProfile(page,"professional");
  await expect(create).toHaveCount(0);
  await expect(picker).toHaveCount(0);
  await expect(page.getByTestId("blocked-"+today+"T09:00")).toBeVisible();
  await switchProfile(page,"admin");
  await setPolicy("Solo los seleccionados","Tomás Pérez");
  await switchProfile(page,"professional");
  await expect(create).toBeVisible();
  await page.getByTestId("block-list").locator("summary").click();
  await expect(page.getByRole("button",{name:"Liberar"})).toHaveCount(0);
  await switchProfile(page,"admin");
  await setPolicy("Todos los profesionales");
  await switchProfile(page,"professional");
  await expect(create).toBeVisible();
  await switchProfile(page,"second_practice");
  await expect(page.getByTestId("slot-"+today+"T09:00")).toBeVisible();
});

test.describe("touch agenda", () => {
  test.use({ hasTouch: true });
  test("touch drag highlights a range and opens confirmation on release", async ({page}) => {
    await openAgenda(page, "professional");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId("agenda-view-day").tap();
    await page.getByTestId("block-mode").tap();
    const today = await page.getByTestId("agenda-date").inputValue();
    const start = page.getByTestId("slot-" + today + "T08:00");
    const end = page.getByTestId("slot-" + today + "T09:00");
    await start.evaluate(el => el.scrollIntoView({block: "center"}));
    const a = await start.boundingBox(), b = await end.boundingBox();
    if (!a || !b) throw new Error("Calendar cells missing");
    const cdp = await page.context().newCDPSession(page);
    const x = a.x + a.width / 2;
    await cdp.send("Input.dispatchTouchEvent", {type:"touchStart", touchPoints:[{x,y:a.y+a.height/2}]});
    await cdp.send("Input.dispatchTouchEvent", {type:"touchMove", touchPoints:[{x,y:b.y+b.height/2}]});
    await expect(page.getByTestId("drag-range")).toContainText("08:00–10:00");
    await cdp.send("Input.dispatchTouchEvent", {type:"touchEnd", touchPoints:[]});
    await expect(page.getByRole("dialog")).toContainText("08:00–10:00");
    await page.getByRole("button", {name:"Cancelar"}).tap();
    await expect(page.getByTestId("today-blocks")).toHaveText("1");
    await cdp.detach();
  });
  test("tap selects a free slot without forcing drag or overflowing", async ({ page }) => {
    await openAgenda(page, "professional");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId("agenda-view-day").tap();
    const today = await page.getByTestId("agenda-date").inputValue();
    await page.getByTestId("block-mode").tap();
    await page.getByTestId("slot-" + today + "T09:00").tap();

    await expect(page.getByRole("dialog")).toContainText("09:00–10:00");
    await page.getByRole("button", { name: "Confirmar bloqueo" }).tap();
    await expect(page.getByTestId("blocked-" + today + "T09:00")).toBeVisible();
    await page.getByTestId("agenda-view-year").tap();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});

test("blocking is explicit, cancellation keeps the mode and exiting restores navigation", async ({page}) => {
  await openAgenda(page, "professional");
  const mode = page.getByTestId("block-mode");
  await expect(mode).toHaveAccessibleName("Modo bloqueo");
  await expect(mode).toHaveAttribute("aria-pressed", "false");
  const today = await page.getByTestId("agenda-date").inputValue();
  const slot = page.getByTestId("slot-" + today + "T09:00");
  await slot.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Bloquear hora" })).toHaveCount(0);
  await page.getByTestId("agenda-availability").uncheck();
  await mode.click();
  await expect(slot).toBeVisible();
  await slot.press("Enter");
  await expect(page.getByRole("dialog")).toContainText("09:00–10:00");
  await page.getByTestId("block-reason").fill("Prueba");
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(mode).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("today-blocks")).toHaveText("1");
  await page.getByTestId("agenda-view-month").click();
  const day = page.getByTestId("agenda-month-day-" + today);
  await day.click();
  await expect(page.getByTestId("block-reason")).toHaveValue("");
  await page.getByRole("button", { name: "Cancelar" }).click();
  await mode.click();
  await day.click();
  await expect(page.getByTestId("agenda-view-day")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
