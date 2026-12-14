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

async function setWeekTime(page: Page, testid: string, value: string) {
  const input = page.getByTestId(testid);
  await input.fill(value);
  await input.dispatchEvent("change");
}

async function selectProfessional(page: Page, name: string, id: string) {
  await page.getByTestId("agenda-professional-input").fill(name);
  await page.getByTestId("agenda-professional-option-pro-" + id).click();
}

/** A weekday that is never "today", so closing it cannot touch the sample appointment. */
function spareDay(today: string, step = 3): number {
  return (weekdayOf(today) + step) % 7;
}

function weekdayOf(key: string): number {
  return (new Date(key + "T12:00:00").getDay() + 6) % 7;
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

test("weekly hours support split shifts and closed days on the calendar", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openAgenda(page, "professional");
  await page.getByTestId("weekly-hours-open").click();
  await expect(page.getByTestId("weekly-editor")).toBeVisible();
  await expect(page.getByTestId("weekly-start-0-0")).toHaveValue("08:00");
  await expect(page.getByTestId("weekly-end-0-0")).toHaveValue("18:00");
  await expect(page.getByTestId("weekly-start-0-0")).toHaveAttribute("step", "900");

  await setWeekTime(page, "weekly-end-0-0", "12:00");
  await page.getByTestId("weekly-add-0").click();
  await setWeekTime(page, "weekly-start-0-1", "14:00");
  await setWeekTime(page, "weekly-end-0-1", "18:00");
  await page.getByTestId("weekly-close-1").click();
  await expect(page.getByTestId("weekly-closed-1")).toBeVisible();
  await page.getByTestId("weekly-save").click();

  await expect(page.getByTestId("weekly-editor")).toHaveCount(0);
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("6 días con atención");
  const columns = page.locator("[data-day]");
  const monday = await columns.nth(0).getAttribute("data-day");
  const tuesday = await columns.nth(1).getAttribute("data-day");
  await expect(page.getByTestId("slot-" + monday + "T09:00")).toContainText("Libre");
  await expect(page.getByTestId("slot-" + monday + "T12:00")).toHaveAttribute("data-availability", "none");
  await expect(page.getByTestId("slot-" + monday + "T14:00")).toContainText("Libre");
  await expect(page.getByTestId("day-closed-" + tuesday)).toBeVisible();
  await expect(page.getByTestId("slot-" + tuesday + "T09:00")).toHaveAttribute("data-availability", "closed");
  await expect(page.getByTestId("agenda-event-consultation")).toBeVisible();
  await expect(page.getByTestId("agenda-event-break")).toBeVisible();
});

test("weekly hours copy a day to the selected days", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openAgenda(page, "professional");
  await page.getByTestId("weekly-hours-open").click();
  await setWeekTime(page, "weekly-start-4-0", "10:00");
  await setWeekTime(page, "weekly-end-4-0", "16:00");
  await page.getByTestId("weekly-copy-source").selectOption("4");
  await page.getByTestId("weekly-copy-5").check();
  await page.getByTestId("weekly-copy-6").check();
  await page.getByTestId("weekly-copy-apply").click();
  await expect(page.getByTestId("weekly-start-5-0")).toHaveValue("10:00");
  await expect(page.getByTestId("weekly-end-5-0")).toHaveValue("16:00");
  await expect(page.getByTestId("weekly-start-6-0")).toHaveValue("10:00");
  await page.getByTestId("weekly-save").click();

  const columns = page.locator("[data-day]");
  const saturday = await columns.nth(5).getAttribute("data-day");
  await expect(page.getByTestId("slot-" + saturday + "T09:00")).toHaveAttribute("data-availability", "none");
  await expect(page.getByTestId("slot-" + saturday + "T10:00")).toContainText("Libre");
  await expect(page.getByTestId("slot-" + saturday + "T16:00")).toHaveAttribute("data-availability", "none");
});

test("weekly hours reject overlapping and off-step ranges", async ({ page }) => {
  await openAgenda(page, "professional");
  await page.getByTestId("weekly-hours-open").click();
  await page.getByTestId("weekly-add-0").click();
  await expect(page.getByTestId("weekly-start-0-1")).toHaveValue("18:00");
  await expect(page.getByTestId("weekly-save")).toBeEnabled();

  await setWeekTime(page, "weekly-start-0-1", "17:07");
  await expect(page.getByTestId("weekly-error")).toContainText("pasos de 15 minutos");
  await expect(page.getByTestId("weekly-save")).toBeDisabled();

  await setWeekTime(page, "weekly-start-0-1", "17:00");
  await expect(page.getByTestId("weekly-error")).toContainText("superponerse");
  await expect(page.getByTestId("weekly-save")).toBeDisabled();

  await setWeekTime(page, "weekly-start-0-1", "18:00");
  await expect(page.getByTestId("weekly-error")).toHaveCount(0);
  await expect(page.getByTestId("weekly-save")).toBeEnabled();
});

test("weekly hours cancellation keeps the saved week", async ({ page }) => {
  await openAgenda(page, "professional");
  await page.getByTestId("weekly-hours-open").click();
  await page.getByTestId("weekly-close-0").click();
  await expect(page.getByTestId("weekly-closed-0")).toBeVisible();
  await page.getByTestId("weekly-cancel").click();
  await expect(page.getByTestId("weekly-editor")).toHaveCount(0);
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("08:00–18:00 todos los días");

  await page.getByTestId("weekly-hours-open").click();
  await expect(page.getByTestId("weekly-closed-0")).toHaveCount(0);
  await expect(page.getByTestId("weekly-start-0-0")).toHaveValue("08:00");
});

test("weekly hours preview partially affected appointments until acknowledged", async ({ page }) => {
  await openAgenda(page, "professional");
  const today = await page.getByTestId("agenda-date").inputValue();
  const index = weekdayOf(today);
  await page.getByTestId("weekly-hours-open").click();
  await setWeekTime(page, "weekly-end-" + index + "-0", "10:30");
  await expect(page.getByTestId("weekly-affected")).toContainText("Camila R.");
  await expect(page.getByTestId("weekly-save")).toBeDisabled();

  await page.getByTestId("weekly-keep-bookings").check();
  await expect(page.getByTestId("weekly-save")).toBeEnabled();
  await page.getByTestId("weekly-save").click();

  await expect(page.getByTestId("agenda-event-consultation")).toContainText("45 min");
  await expect(page.getByTestId("agenda-event-break")).toBeVisible();
  const todayColumn = page.locator("[data-day='" + today + "']");
  await expect(todayColumn.getByTestId("slot-" + today + "T09:00")).toContainText("Libre");
  await expect(todayColumn.getByTestId("slot-" + today + "T11:00")).toHaveAttribute("data-availability", "none");
});

test("weekly hours apply outside the old grid and to the next week", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openAgenda(page, "professional");
  const columns = page.locator("[data-day]");
  const monday = await columns.nth(0).getAttribute("data-day");
  await page.getByTestId("weekly-hours-open").click();
  await setWeekTime(page, "weekly-start-0-0", "06:00");
  await setWeekTime(page, "weekly-end-0-0", "20:00");
  await page.getByTestId("weekly-save").click();

  await expect(page.getByTestId("slot-" + monday + "T06:00")).toContainText("Libre");
  await expect(page.getByTestId("slot-" + monday + "T19:00")).toContainText("Libre");
  await page.getByTestId("agenda-next").click();
  const nextMonday = await columns.nth(0).getAttribute("data-day");
  const nextTuesday = await columns.nth(1).getAttribute("data-day");
  expect(nextMonday).not.toBe(monday);
  await expect(page.getByTestId("slot-" + nextMonday + "T06:00")).toContainText("Libre");
  await expect(page.getByTestId("slot-" + nextMonday + "T19:00")).toContainText("Libre");
  await expect(page.getByTestId("slot-" + nextTuesday + "T06:00")).toHaveAttribute("data-availability", "none");
});

test("weekly hours stay scoped to the practice and professional", async ({ page }) => {
  await openAgenda(page, "admin");
  await page.getByTestId("agenda-professional-input").fill("Valentina");
  await page.getByTestId("agenda-professional-option-pro-valentina").click();
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("08:00–18:00");
  const today = await page.getByTestId("agenda-date").inputValue();
  await page.getByTestId("weekly-hours-open").click();
  await page.getByTestId("weekly-close-" + weekdayOf(today)).click();
  await expect(page.getByTestId("weekly-affected")).toContainText("Cita");
  await expect(page.getByTestId("weekly-affected")).not.toContainText("Elisa M.");
  await page.getByTestId("weekly-keep-bookings").check();
  await page.getByTestId("weekly-save").click();
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("6 días con atención");

  await page.getByTestId("agenda-professional-input").fill("Tomás");
  await page.getByTestId("agenda-professional-option-pro-tomas").click();
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("08:00–18:00 todos los días");
  await switchProfile(page, "second_practice");
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("08:00–18:00 todos los días");
  await switchProfile(page, "professional");
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("08:00–18:00 todos los días");
  await switchProfile(page, "admin");
  await page.getByTestId("agenda-professional-input").fill("Valentina");
  await page.getByTestId("agenda-professional-option-pro-valentina").click();
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("6 días con atención");
});

test("weekly hours editor fits a narrow screen", async ({ page }) => {
  await openAgenda(page, "professional");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId("weekly-hours-open").click();
  await expect(page.getByTestId("weekly-editor")).toBeVisible();
  const box = await page.getByRole("dialog").boundingBox();
  expect(box?.width ?? 999).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await setWeekTime(page, "weekly-start-0-0", "06:00");
  await setWeekTime(page, "weekly-end-0-0", "20:00");
  await page.getByTestId("weekly-save").click();
  await expect(page.getByTestId("weekly-editor")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("a morning drag after a whole week uses only Wednesday and Thursday", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-20T12:00:00"));
  await openAgenda(page, "professional");
  await page.getByTestId("agenda-date").fill("2036-02-06");
  await page.getByTestId("block-mode").click();
  await page.getByRole("button", { name: "Bloquear semana completa" }).click();
  await page.getByTestId("block-reason").fill("Anterior");
  await page.getByRole("button", { name: "Cancelar" }).click();
  await drag(page, "slot-2036-02-06T08:00", "slot-2036-02-07T09:00");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("06/02/2036 al 07/02/2036 · 08:00–10:00 cada día");
  await expect(dialog.getByRole("checkbox", { name: "Todo el día" })).not.toBeChecked();
  await expect(page.getByTestId("block-reason")).toHaveValue("");
  await dialog.getByRole("button", { name: "Confirmar bloqueo" }).click();
  await expect(page.locator('[data-testid^="blocked-"]')).toHaveCount(2);
  for (const day of ["06", "07"]) {
    await expect(page.getByTestId("blocked-2036-02-" + day + "T08:00")).toContainText("08:00–10:00");
    await expect(page.getByTestId("slot-2036-02-" + day + "T10:00")).toBeEnabled();
  }
  for (const day of ["04", "05", "08", "09", "10"])
    await expect(page.getByTestId("slot-2036-02-" + day + "T08:00")).toBeEnabled();
  // A morning-only block must not expand every column to midnight.
  await expect(page.locator('[data-testid^="slot-"][data-testid$="T00:00"]')).toHaveCount(0);
});

test("an earlier saved week cannot replace a reverse drag in the next week", async ({ page }) => {
  await openAgenda(page, "admin");
  await page.getByTestId("agenda-date").fill("2036-01-30");
  await page.getByTestId("block-mode").click();
  await page.getByRole("button", { name: "Bloquear semana completa" }).click();
  await page.getByTestId("block-reason").fill("Vacaciones");
  await page.getByRole("button", { name: "Confirmar bloqueo de días completos" }).click();
  await page.getByTestId("agenda-next").click();
  await drag(page, "slot-2036-02-07T09:00", "slot-2036-02-06T08:00");
  await expect(page.getByTestId("block-reason")).toHaveValue("");
  await page.getByRole("button", { name: "Confirmar bloqueo", exact: true }).click();
  const list = page.getByTestId("block-list");
  await list.locator("summary").click();
  await expect(list).toContainText("06/02/2036 al 07/02/2036 · 08:00–10:00 cada día");
  await expect(list).toContainText("28/01/2036 al 03/02/2036 · Todo el día");
  await expect(page.locator('[data-testid^="blocked-"]')).toHaveCount(2);
});

test("admin can override and restore the practice booking limit without restricting blocks", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T12:00:00"));
  await openAgenda(page, "admin");
  const limit = page.getByTestId("booking-limit");
  const open = page.getByTestId("booking-open");
  const pick = async (name: string, id: string) => {
    await page.getByTestId("agenda-professional-input").fill(name);
    await page.getByTestId("agenda-professional-option-pro-" + id).click();
  };
  await pick("Tomás", "tomas");
  await expect(limit).toContainText("31/03/2036");
  await open.click();
  const save = page.getByRole("button", { name: "Guardar plazos" });
  const amounts = page.getByRole("spinbutton");
  await amounts.first().fill("0");
  await expect(save).toBeDisabled();
  await amounts.first().fill("1");
  await page.getByTestId("booking-override").check();
  await amounts.last().fill("15");
  await page.getByRole("dialog").getByRole("combobox").last().selectOption("days");
  await save.click();
  await expect(limit).toContainText("15/02/2036");
  await pick("Valentina", "valentina");
  await expect(limit).toContainText("29/02/2036");
  await open.click();
  await page.getByRole("dialog").getByRole("combobox").selectOption("weeks");
  await save.click();
  await expect(limit).toContainText("07/02/2036");
  await switchProfile(page, "professional");
  await expect(open).toHaveCount(0);
  await expect(limit).toContainText("15/02/2036");
  await page.getByTestId("agenda-date").fill("2036-02-15");
  await expect(page.getByTestId("slot-2036-02-15T08:00")).toBeEnabled();
  const outside = page.getByTestId("slot-2036-02-16T08:00");
  await expect(outside).toBeDisabled();
  await expect(outside).toContainText("Fuera de plazo");
  await page.getByTestId("block-mode").click();
  await outside.click();
  await page.getByRole("button", { name: "Confirmar bloqueo" }).click();
  await expect(page.getByTestId("blocked-2036-02-16T08:00")).toBeVisible();
  await switchProfile(page, "second_practice");
  await expect(limit).toContainText("31/03/2036");
  await switchProfile(page, "admin");
  await pick("Tomás", "tomas");
  await open.click();
  await page.getByTestId("booking-override").uncheck();
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(limit).toContainText("15/02/2036");
  await open.click();
  await page.getByTestId("booking-override").uncheck();
  await save.click();
  await expect(limit).toContainText("07/02/2036");
});

test("professionals inherit the practice default weekly hours", async ({ page }) => {
  await openAgenda(page, "admin");
  await selectProfessional(page, "Tomás", "tomas");
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("08:00–18:00 todos los días");
  await expect(page.getByTestId("weekly-hours-origin")).toHaveText("Heredado");

  const today = await page.getByTestId("agenda-date").inputValue();
  const closed = spareDay(today);
  await page.getByTestId("weekly-hours-open").click();
  await expect(page.getByTestId("weekly-origin")).toContainText("Heredado del horario de la consulta");
  await page.getByTestId("weekly-scope-practice").click();
  await expect(page.getByTestId("weekly-scope-practice")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("weekly-scope-hint")).toContainText("predeterminado de la consulta");
  await page.getByTestId("weekly-close-" + closed).click();
  await page.getByTestId("weekly-save").click();
  await expect(page.getByTestId("weekly-editor")).toHaveCount(0);

  await expect(page.getByTestId("weekly-hours-summary")).toContainText("6 días con atención");
  await expect(page.getByTestId("weekly-hours-origin")).toHaveText("Heredado");
  const column = page.locator("[data-day]").nth(closed);
  await expect(page.getByTestId("day-closed-" + (await column.getAttribute("data-day")))).toBeVisible();
  await expect(column.locator('[data-testid^="slot-"][data-testid$="T09:00"]')).toHaveAttribute("data-availability", "closed");

  await selectProfessional(page, "Valentina", "valentina");
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("6 días con atención");
  await expect(page.getByTestId("weekly-hours-origin")).toHaveText("Heredado");
  await page.getByTestId("weekly-hours-open").click();
  await expect(page.getByTestId("weekly-closed-" + closed)).toBeVisible();
  await page.getByTestId("weekly-cancel").click();
});

test("an individual override can be restored to inherit the practice default", async ({ page }) => {
  await openAgenda(page, "admin");
  await selectProfessional(page, "Valentina", "valentina");
  const today = await page.getByTestId("agenda-date").inputValue();
  const closed = spareDay(today);

  await page.getByTestId("weekly-hours-open").click();
  await expect(page.getByTestId("weekly-restore")).toHaveCount(0);
  await page.getByTestId("weekly-close-" + closed).click();
  await page.getByTestId("weekly-save").click();
  await expect(page.getByTestId("weekly-hours-origin")).toHaveText("Personalizado");
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("6 días con atención");

  await page.getByTestId("weekly-hours-open").click();
  await expect(page.getByTestId("weekly-restore")).toBeVisible();
  await page.getByTestId("weekly-restore").click();
  await expect(page.getByTestId("weekly-origin")).toContainText("Se restaurará el horario heredado");
  await page.getByTestId("weekly-save").click();
  await expect(page.getByTestId("weekly-hours-origin")).toHaveText("Heredado");
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("08:00–18:00 todos los días");

  await page.getByTestId("weekly-hours-open").click();
  await expect(page.getByTestId("weekly-restore")).toHaveCount(0);
  await expect(page.getByTestId("weekly-closed-" + closed)).toHaveCount(0);
  await page.getByTestId("weekly-cancel").click();
});

test("a new practice default reaches inheriting professionals only", async ({ page }) => {
  await openAgenda(page, "admin");
  const today = await page.getByTestId("agenda-date").inputValue();
  const own = spareDay(today, 1);
  const shared = spareDay(today, 3);

  await selectProfessional(page, "Valentina", "valentina");
  await page.getByTestId("weekly-hours-open").click();
  await page.getByTestId("weekly-close-" + own).click();
  await page.getByTestId("weekly-close-" + shared).click();
  await page.getByTestId("weekly-save").click();
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("5 días con atención");
  await expect(page.getByTestId("weekly-hours-origin")).toHaveText("Personalizado");

  // Same editor, practice scope: the override above must survive.
  await page.getByTestId("weekly-hours-open").click();
  await page.getByTestId("weekly-scope-practice").click();
  await page.getByTestId("weekly-close-" + shared).click();
  await page.getByTestId("weekly-save").click();

  await selectProfessional(page, "Tomás", "tomas");
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("6 días con atención");
  await expect(page.getByTestId("weekly-hours-origin")).toHaveText("Heredado");
  await expect(page.getByTestId("day-closed-" + (await page.locator("[data-day]").nth(shared).getAttribute("data-day")))).toBeVisible();

  await selectProfessional(page, "Valentina", "valentina");
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("5 días con atención");
  await expect(page.getByTestId("weekly-hours-origin")).toHaveText("Personalizado");
  for (const day of [own, shared])
    await expect(page.getByTestId("day-closed-" + (await page.locator("[data-day]").nth(day).getAttribute("data-day")))).toBeVisible();
});

test("practice default hours stay scoped to their practice", async ({ page }) => {
  await openAgenda(page, "admin");
  const today = await page.getByTestId("agenda-date").inputValue();
  const closed = spareDay(today);
  await page.getByTestId("weekly-hours-open").click();
  await page.getByTestId("weekly-scope-practice").click();
  await page.getByTestId("weekly-close-" + closed).click();
  await page.getByTestId("weekly-save").click();

  await selectProfessional(page, "Tomás", "tomas");
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("6 días con atención");
  await switchProfile(page, "second_practice");
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("08:00–18:00 todos los días");
  await expect(page.locator("[data-closed='true']")).toHaveCount(0);
  await switchProfile(page, "admin");
  await selectProfessional(page, "Tomás", "tomas");
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("6 días con atención");
});

test("professional self-edit stays individual and never touches the practice default", async ({ page }) => {
  await openAgenda(page, "professional");
  const today = await page.getByTestId("agenda-date").inputValue();
  const closed = spareDay(today);
  await expect(page.getByTestId("weekly-hours-origin")).toHaveText("Heredado");
  await page.getByTestId("weekly-hours-open").click();
  await expect(page.getByTestId("weekly-scope-practice")).toHaveCount(0);
  await expect(page.getByTestId("weekly-scope-individual")).toHaveCount(0);
  await page.getByTestId("weekly-close-" + closed).click();
  await page.getByTestId("weekly-save").click();
  await expect(page.getByTestId("weekly-hours-origin")).toHaveText("Personalizado");

  await switchProfile(page, "admin");
  await selectProfessional(page, "Valentina", "valentina");
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("08:00–18:00 todos los días");
  await expect(page.getByTestId("weekly-hours-origin")).toHaveText("Heredado");
  await selectProfessional(page, "Tomás", "tomas");
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("6 días con atención");
});

test("a practice-wide change asks for acknowledgement without patient data", async ({ page }) => {
  await openAgenda(page, "admin");
  const today = await page.getByTestId("agenda-date").inputValue();
  const closed = spareDay(today);
  // Valentina keeps an override, so the practice default must not touch her.
  await selectProfessional(page, "Valentina", "valentina");
  await page.getByTestId("weekly-hours-open").click();
  await page.getByTestId("weekly-close-" + closed).click();
  await page.getByTestId("weekly-save").click();
  await expect(page.getByTestId("weekly-hours-origin")).toHaveText("Personalizado");

  await selectProfessional(page, "Tomás", "tomas");
  await page.getByTestId("weekly-hours-open").click();
  await page.getByTestId("weekly-scope-practice").click();
  await page.getByTestId("weekly-close-" + weekdayOf(today)).click();
  const affected = page.getByTestId("weekly-affected");
  await expect(affected).toContainText("1 profesional");
  await expect(affected).toContainText("Tomás");
  await expect(affected).not.toContainText("Camila R.");
  await expect(affected).not.toContainText("10:00");
  await expect(page.getByTestId("weekly-save")).toBeDisabled();
  await page.getByTestId("weekly-keep-bookings").check();
  await expect(page.getByTestId("weekly-save")).toBeEnabled();
  await page.getByTestId("weekly-save").click();
  await expect(page.getByTestId("agenda-event-consultation")).toBeVisible();

  // Restoring inheritance must validate the same conflicts.
  await selectProfessional(page, "Valentina", "valentina");
  await expect(page.getByTestId("weekly-hours-origin")).toHaveText("Personalizado");
  await page.getByTestId("weekly-hours-open").click();
  await page.getByTestId("weekly-restore").click();
  await expect(page.getByTestId("weekly-affected")).toContainText("fuera del horario");
  await expect(page.getByTestId("weekly-save")).toBeDisabled();
  await page.getByTestId("weekly-keep-bookings").check();
  await page.getByTestId("weekly-save").click();
  await expect(page.getByTestId("weekly-hours-origin")).toHaveText("Heredado");
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("6 días con atención");
});

test("the calendar follows the configured opening hours", async ({ page }) => {
  await openAgenda(page, "professional");
  const today = await page.getByTestId("agenda-date").inputValue();
  await page.getByTestId("weekly-hours-open").click();
  for (let day = 0; day < 7; day += 1) {
    await setWeekTime(page, "weekly-start-" + day + "-0", "10:00");
    await setWeekTime(page, "weekly-end-" + day + "-0", "16:00");
  }
  await expect(page.getByTestId("weekly-affected")).toHaveCount(0);
  await page.getByTestId("weekly-save").click();

  await expect(page.getByTestId("slot-" + today + "T08:00")).toHaveCount(0);
  await expect(page.getByTestId("slot-" + today + "T09:00")).toHaveCount(0);
  await expect(page.getByTestId("slot-" + today + "T11:00")).toContainText("Libre");
  await expect(page.getByTestId("slot-" + today + "T15:00")).toContainText("Libre");
  await expect(page.getByTestId("slot-" + today + "T16:00")).toHaveCount(0);
  await expect(page.getByTestId("agenda-event-consultation")).toBeVisible();
  await expect(page.getByTestId("agenda-event-break")).toBeVisible();

  await page.getByTestId("agenda-view-day").click();
  await expect(page.getByTestId("slot-" + today + "T10:00")).toHaveCount(0);
  await expect(page.getByTestId("slot-" + today + "T14:00")).toContainText("Libre");
});

test("consecutive-day morning blocks keep the grid within working hours", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-20T12:00:00"));
  await openAgenda(page, "professional");
  await page.getByTestId("agenda-date").fill("2036-02-06");
  await drag(page, "slot-2036-02-06T08:00", "slot-2036-02-07T09:00");
  await page.getByRole("button", { name: "Confirmar bloqueo" }).click();

  for (const day of ["06", "07"])
    await expect(page.getByTestId("blocked-2036-02-" + day + "T08:00")).toContainText("08:00–10:00");
  await expect(page.getByTestId("slot-2036-02-07T10:00")).toBeEnabled();
  for (const hour of ["T00:00", "T07:00", "T18:00", "T23:00"])
    await expect(page.locator('[data-testid^="slot-"][data-testid$="' + hour + '"]')).toHaveCount(0);
  await expect(page.getByTestId("slot-2036-02-06T08:00")).toHaveCount(0);
  await expect(page.getByTestId("slot-2036-02-06T07:00")).toHaveCount(0);
});

test("fully closed days and weeks stay readable", async ({ page }) => {
  await openAgenda(page, "professional");
  const today = await page.getByTestId("agenda-date").inputValue();
  await page.getByTestId("weekly-hours-open").click();
  for (let day = 0; day < 7; day += 1) await page.getByTestId("weekly-close-" + day).click();
  await expect(page.getByTestId("weekly-affected")).toContainText("Camila R.");
  await page.getByTestId("weekly-keep-bookings").check();
  await page.getByTestId("weekly-save").click();
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("todos los días cerrados");

  await expect(page.locator("[data-day][data-closed='true']")).toHaveCount(7);
  await expect(page.getByTestId("agenda-event-consultation")).toBeVisible();
  await expect(page.getByTestId("agenda-event-break")).toBeVisible();
  await expect(page.getByTestId("slot-" + today + "T11:00")).toHaveAttribute("data-availability", "closed");
  for (const hour of ["T00:00", "T23:00"])
    await expect(page.locator('[data-testid^="slot-"][data-testid$="' + hour + '"]')).toHaveCount(0);

  await page.getByTestId("agenda-next").click();
  await expect(page.getByTestId("agenda-no-hours")).toBeVisible();
  await expect(page.locator('[data-testid^="slot-"]')).toHaveCount(0);
  await expect(page.locator("[data-day]")).toHaveCount(7);
});

test("practice hours remain usable on a narrow screen", async ({ page }) => {
  await openAgenda(page, "admin");
  await selectProfessional(page, "Tomás", "tomas");
  const today = await page.getByTestId("agenda-date").inputValue();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId("weekly-hours-open").click();
  await expect(page.getByTestId("weekly-scope-practice")).toBeVisible();
  await expect(page.getByTestId("weekly-scope-individual")).toBeVisible();
  expect((await page.getByRole("dialog").boundingBox())?.width ?? 999).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.getByTestId("weekly-scope-practice").click();
  await page.getByTestId("weekly-close-" + spareDay(today)).click();
  await page.getByTestId("weekly-save").click();
  await expect(page.getByTestId("weekly-editor")).toHaveCount(0);
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("6 días con atención");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
