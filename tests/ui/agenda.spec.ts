import { expect, test, type Locator, type Page } from "@playwright/test";
import type { MockSession } from "../../resources/js/Features/Shared/identity";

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

async function acceptAckMaybe(page: Page): Promise<void> {
  if (await page.getByTestId("operation-ack-accept").count()) {
    await page.getByTestId("operation-ack-accept").click();
    await expect(page.getByTestId("operation-ack")).toHaveCount(0);
  }
}

async function openSidebarDestination(page: Page, testId: string): Promise<void> {
  const sidebar = page.getByTestId("identity-sidebar");
  if (!(await sidebar.isVisible())) {
    const toggle = page.getByTestId("identity-nav-toggle");
    await expect(toggle).toBeVisible();
    await toggle.click();
    await expect(sidebar).toBeVisible();
  }
  await page.getByTestId(testId).click();
  await expect(page.getByTestId(testId)).toHaveAttribute("aria-current", "page");
}

async function openAgenda(page: Page, profile: string) {
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption(profile);
  await expect(page.locator("#signin-username")).not.toHaveValue("");
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("identity-shell")).toBeVisible();
  await openSidebarDestination(page, "nav-agenda");
  await expect(page.getByTestId("agenda-summary")).toBeVisible();
}

/** Administrative agenda configuration now lives in Administrador > Agenda. */
async function openAdminAgenda(page: Page, profile = "admin") {
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption(profile);
  await expect(page.locator("#signin-username")).not.toHaveValue("");
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("identity-shell")).toBeVisible();
  await openSidebarDestination(page, "nav-practice_settings");
  await page.getByRole("tab", { name: "Agenda" }).click();
  await expect(page.getByTestId("admin-agenda-panel")).toBeVisible();
}

async function openAdminAgendaFromAgenda(page: Page) {
  await openSidebarDestination(page, "nav-practice_settings");
  await page.getByRole("tab", { name: "Agenda" }).click();
  await expect(page.getByTestId("admin-agenda-panel")).toBeVisible();
}

async function enterGuestBooking(page: Page): Promise<void> {
  await page.getByTestId("booking-button").click();
  const dialog = page.getByRole("dialog", { name: "Reservar hora" });
  await expect(dialog).toBeVisible();
  await dialog.getByTestId("access-guest").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("booking-form")).toBeVisible();
}

async function currentDay(page: Page): Promise<string> {
  return page.evaluate(() => {
    const now = new Date();
    return [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");
  });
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
  const calendarBox = await calendar.boundingBox();
  await page.getByTestId("agenda-detail-consultation").click();
  const eventModal = page.getByTestId("agenda-event-modal");
  await expect(eventModal).toBeVisible();
  await expect(page.getByTestId("staff-appointment-detail-consultation")).toHaveCount(0);
  await expect(page.getByTestId("event-cancel-appointment")).toHaveCount(0);
  await expect(page.getByTestId("event-reschedule-appointment")).toHaveCount(0);
  await expect(page.getByTestId("event-modal-patient")).toContainText("Camila R.");
  await expect(page.getByTestId("event-modal-time")).toContainText("10:00");
  await expect(page.getByTestId("event-modal-time")).toContainText("10:45");
  await expect(page.getByTestId("event-modal-duration")).toContainText("45 min");
  await expect(page.getByTestId("event-modal-service")).toContainText("Kinesiología");
  await expect(page.getByTestId("event-modal-status")).toContainText("Confirmada");
  await page.keyboard.press("Escape");
  await expect(eventModal).toHaveCount(0);
  expect(await calendar.boundingBox()).toEqual(calendarBox);
  const free = page.getByTestId("slot-" + today + "T09:00");
  const popover = page.getByTestId("slot-popover");
  await free.click();
  await expect(popover).toBeVisible();
  await expect(page.getByTestId("slot-popover-book")).toBeVisible();
  await expect(page.getByTestId("slot-popover-block")).toBeVisible();
  await expect(free).toHaveAttribute("aria-expanded", "true");
  expect(await calendar.boundingBox()).toEqual(calendarBox);
  await page.keyboard.press("Escape");
  await expect(popover).toHaveCount(0);
  await free.click();
  await page.getByTestId("slot-popover-block").click();
  await expect(page.getByRole("dialog")).toContainText("09:00–10:00");
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByTestId("block-mode")).toHaveAttribute("aria-pressed", "false");
  expect(await calendar.boundingBox()).toEqual(calendarBox);
  await page.getByTestId("agenda-next").click();
  await expect(date).not.toHaveValue(today);
  await page.getByTestId("agenda-today").click();
  await free.click();
  await expect(popover).toBeVisible();
  await page.getByTestId("agenda-view-month").click();
  await expect(popover).toHaveCount(0);
  const day = page.getByTestId("agenda-month-day-" + today);
  await expect(day).toHaveAttribute("data-count", "2");
  await day.click();
  await page.getByTestId("agenda-detail-break").click();
  await expect(page.getByTestId("agenda-event-modal")).toContainText("Almuerzo");
  await expect(page.getByTestId("event-modal-status")).toContainText("Bloqueado");
  await page.keyboard.press("Escape");
  for (const hour of ["10:00", "13:00"]) {
    await expect(page.getByTestId("slot-" + today + "T" + hour)).toHaveCount(0);
  }
  await free.click();
  await expect(popover).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(popover).toHaveCount(0);
  await free.click();
  await expect(popover).toBeVisible();
  await date.fill(today === "2031-04-09" ? "2031-04-10" : "2031-04-09");
  await expect(popover).toHaveCount(0);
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
  await acceptAck(page, "Bloqueo creado");
  await expect(page.getByTestId("block-mode")).toHaveAttribute("aria-pressed","false");
  await expect(page.getByTestId("block-list")).toHaveCount(0);
  await expect(page.getByTestId("today-blocks")).toHaveText("2");
  for (const hour of ["08:00","09:00"]) await expect(page.getByTestId(slot+hour)).toHaveCount(0);
  const grouped = page.getByTestId("blocked-" + today + "T08:00");
  await expect(grouped).toContainText("08:00–10:00");
  await expect(page.getByTestId("blocked-" + today + "T09:00")).toHaveCount(0);
  await grouped.click();
  await expect(page.getByRole("dialog")).toContainText("08:00–10:00");
  await expect(page.getByTestId("block-detail-modal")).toContainText("Trámite");
  await page.keyboard.press("Escape");
  await page.getByTestId("open-blocks").click();
  const list = page.getByTestId("block-list");
  await expect(list).toBeVisible();
  await expect(list.getByText(/Trámite/)).toBeVisible();
  await list.getByRole("button", { name: "Liberar" }).click();
  await page.getByRole("button", { name: "Confirmar liberación" }).click();
  await acceptAck(page, "Bloqueo eliminado");
  await expect(page.getByTestId(slot+"09:00")).toBeVisible();
  await expect(page.getByTestId("today-blocks")).toHaveText("1");
  await page.getByTestId("agenda-view-day").click();
  await page.getByTestId("block-mode").click();
  await page.getByRole("button",{name:"Bloquear día completo"}).click();
  await expect(confirm).toBeDisabled();
  await page.getByTestId("keep-bookings").check();
  await confirm.click();
  await acceptAck(page, "Bloqueo creado");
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
  await acceptAck(page, "Bloqueo creado");
  await expect(page.getByTestId("agenda-month-day-2036-02-04")).toHaveAttribute("data-count","1");
  await page.getByTestId("agenda-view-year").click();
  await drag(page,"agenda-year-month-2036-05","agenda-year-month-2036-03");
  await expect(page.getByRole("dialog")).toContainText("01/03/2036 al 31/05/2036");
  await confirm.click();
  await acceptAck(page, "Bloqueo creado");
  await expect(page.getByTestId("today-blocks")).toHaveText("1");
  await expect(page.getByTestId("block-mode")).toHaveAttribute("aria-pressed","false");
  await page.getByTestId("open-blocks").click();
  const list = page.getByTestId("block-list");
  await expect(list).toBeVisible();
  await expect(list.getByRole("button",{name:"Liberar"})).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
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
    await openAdminAgendaFromAgenda(page);
    await page.getByTestId("general-permissions-edit").click();
    await page.getByRole("radio",{name:mode}).check();
    if (name) {
      await page.getByTestId("block-allowed-input").fill(name);
      await page.getByTestId("block-allowed-option-pro-tomas").click();
    }
    await page.getByTestId("general-policy-save").click();
    await acceptAck(page, "actualizados");
    await page.getByTestId("nav-agenda").click();
    await expect(page.getByTestId("agenda-summary")).toBeVisible();
  }
  await setPolicy("Nadie");
  // Administrative settings open their own view, so restore the target professional.
  await selectProfessional(page, "Tomás", "tomas");
  const create = page.getByTestId("block-mode");
  const today = await page.getByTestId("agenda-date").inputValue();
  await create.click();
  await page.getByTestId("slot-"+today+"T09:00").click();
  await expect(page.locator("#block-reasons option")).toHaveCount(3);
  await page.getByTestId("block-reason").fill("Capacitación");
  await page.getByRole("button",{name:"Confirmar bloqueo"}).click();
  await acceptAck(page, "Bloqueo creado");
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
  await page.getByTestId("open-blocks").click();
  await expect(page.getByTestId("block-list")).toBeVisible();
  await expect(page.getByTestId("block-list").getByRole("button",{name:"Liberar"})).toHaveCount(0);
  await page.keyboard.press("Escape");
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
    await acceptAck(page, "Bloqueo creado");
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
  const popover = page.getByTestId("slot-popover");
  await expect(popover).toBeVisible();
  await expect(page.getByTestId("slot-popover-book")).toBeVisible();
  await expect(page.getByTestId("slot-popover-block")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(popover).toHaveCount(0);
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
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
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
  await page.getByTestId("weekly-save-0").click();
  await expect(page.getByTestId("operation-toast")).toHaveCount(0);
  await acceptAck(page, "Lunes");
  await page.getByTestId("weekly-save-1").click();
  await acceptAck(page, "Martes");
  await page.getByTestId("weekly-cancel").click();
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

test("weekly hours replicate a day to the selected days", async ({ page }) => {
  // Keep the synthetic appointment for today off the Saturday under test.
  await page.clock.setFixedTime(new Date("2036-01-16T12:00:00"));
  await page.setViewportSize({ width: 1280, height: 900 });
  await openAgenda(page, "professional");
  await page.getByTestId("weekly-hours-open").click();
  await setWeekTime(page, "weekly-start-4-0", "10:00");
  await setWeekTime(page, "weekly-end-4-0", "16:00");
  await page.getByTestId("weekly-save-4").click();
  await acceptAck(page, "Viernes");
  await page.getByTestId("weekly-replicate-4").click();
  const replicate = page.getByTestId("weekly-replicate-modal");
  await expect(replicate).toBeVisible();
  await page.getByTestId("weekly-replicate-target-5").check();
  await page.getByTestId("weekly-replicate-target-6").check();
  await page.getByTestId("weekly-replicate-apply").click();
  await expect(replicate).toHaveCount(0);
  const replicateAck = page.getByTestId("operation-ack");
  await expect(replicateAck).toContainText("borrador");
  await expect(replicateAck).toContainText("Guarda cada día");
  await acceptAck(page, "Guarda cada día");
  await expect(page.getByTestId("weekly-start-5-0")).toHaveValue("10:00");
  await expect(page.getByTestId("weekly-end-5-0")).toHaveValue("16:00");
  await expect(page.getByTestId("weekly-start-6-0")).toHaveValue("10:00");
  await page.getByTestId("weekly-save-5").click();
  await acceptAck(page, "Sábado");
  await page.getByTestId("weekly-save-6").click();
  await acceptAck(page, "Domingo");
  await page.getByTestId("weekly-cancel").click();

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
  await expect(page.getByTestId("weekly-save-0")).toBeEnabled();

  await setWeekTime(page, "weekly-start-0-1", "17:07");
  await expect(page.getByTestId("weekly-error-0")).toContainText("pasos de 15 minutos");
  await expect(page.getByTestId("weekly-save-0")).toBeDisabled();

  await setWeekTime(page, "weekly-start-0-1", "17:00");
  await expect(page.getByTestId("weekly-error-0")).toContainText("superponerse");
  await expect(page.getByTestId("weekly-save-0")).toBeDisabled();

  await setWeekTime(page, "weekly-start-0-1", "18:00");
  await expect(page.getByTestId("weekly-error-0")).toHaveCount(0);
  await expect(page.getByTestId("weekly-save-0")).toBeEnabled();
});

test("weekly hours cancellation keeps the saved week", async ({ page }) => {
  await openAgenda(page, "professional");
  await page.getByTestId("weekly-hours-open").click();
  await page.getByTestId("weekly-close-0").click();
  await expect(page.getByTestId("weekly-closed-0")).toBeVisible();
  await page.getByTestId("weekly-cancel").click();
  await expect(page.getByTestId("weekly-unsaved-confirm")).toBeVisible();
  await expect(page.getByTestId("weekly-closed-0")).toBeVisible();
  await page.getByTestId("weekly-unsaved-keep").click();
  await expect(page.getByTestId("weekly-unsaved-confirm")).toHaveCount(0);
  await expect(page.getByTestId("weekly-closed-0")).toBeVisible();
  await page.getByTestId("weekly-cancel").click();
  await expect(page.getByTestId("weekly-unsaved-confirm")).toBeVisible();
  await page.getByTestId("weekly-unsaved-discard").click();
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
  await expect(page.getByTestId("weekly-affected")).toHaveCount(0);
  await page.getByTestId("weekly-save-" + index).click();
  await expect(page.getByTestId("weekly-affected")).toContainText("Camila R.");
  await expect(page.getByTestId("weekly-conflict-confirm")).toBeDisabled();

  await page.getByTestId("weekly-keep-bookings").check();
  await expect(page.getByTestId("weekly-conflict-confirm")).toBeEnabled();
  await page.getByTestId("weekly-conflict-confirm").click();
  await expect(page.getByTestId("weekly-affected")).toHaveCount(0);
  await acceptAck(page, "Horario personalizado");
  await page.getByTestId("weekly-cancel").click();
  await expect(page.getByTestId("weekly-editor")).toHaveCount(0);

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
  await page.getByTestId("weekly-save-0").click();
  await acceptAck(page, "Lunes");
  await page.getByTestId("weekly-cancel").click();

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

test("general hours apply without a selected professional and only reach inheriting professionals", async ({ page }) => {
  await openAdminAgenda(page, "admin");
  await expect(page.getByTestId("admin-agenda-empty")).toHaveCount(0);
  await expect(page.getByText("Elige un profesional para ajustar su configuración.")).toHaveCount(0);
  const today = await currentDay(page);
  const closed = spareDay(today);

  await page.getByTestId("general-hours-edit").click();
  await page.getByTestId("weekly-close-" + closed).click();
  await page.getByTestId("weekly-save-" + closed).click();
  await expect(page.getByTestId("operation-toast")).toHaveCount(0);
  await acceptAck(page, "Horario general");
  await page.getByTestId("general-hours-cancel").click();
  await expect(page.getByTestId("general-hours-summary")).toContainText("6 días con atención");

  await selectProfessional(page, "Tomás", "tomas");
  await expect(page.getByTestId("person-hours-summary")).toContainText("6 días con atención");
  await expect(page.getByTestId("person-hours-origin")).toHaveText("General");

  await page.getByTestId("person-hours-edit").click();
  await page.getByTestId("weekly-close-" + spareDay(today, 4)).click();
  await page.getByTestId("weekly-save-" + spareDay(today, 4)).click();
  await acceptAck(page, "Horario personalizado");
  await page.getByTestId("person-hours-cancel").click();
  await expect(page.getByTestId("person-hours-summary")).toContainText("5 días con atención");
  await expect(page.getByTestId("person-hours-origin")).toHaveText("Personalizado");

  await selectProfessional(page, "Valentina", "valentina");
  await expect(page.getByTestId("person-hours-summary")).toContainText("6 días con atención");
  await expect(page.getByTestId("person-hours-origin")).toHaveText("General");
});

test("general lead time changes preserve individual overrides and restore independently", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T12:00:00"));
  await openAdminAgenda(page, "admin");
  await expect(page.getByTestId("general-lead-summary")).toContainText("31/03/2036");

  await selectProfessional(page, "Tomás", "tomas");
  await expect(page.getByTestId("person-lead-summary")).toContainText("31/03/2036");
  await page.getByTestId("person-lead-edit").click();
  await page.getByTestId("person-lead-override").check();
  const personEditor = page.getByTestId("person-lead-editor");
  await personEditor.getByRole("spinbutton").fill("15");
  await personEditor.getByRole("combobox").selectOption("days");
  await page.getByTestId("person-lead-save").click();
  await acceptAck(page, "personalizada");
  await expect(page.getByTestId("person-lead-summary")).toContainText("15/02/2036");
  await expect(page.getByTestId("person-lead-origin")).toHaveText("Personalizado");

  await selectProfessional(page, "Valentina", "valentina");
  await expect(page.getByTestId("person-lead-origin")).toHaveText("General");
  await expect(page.getByTestId("person-lead-summary")).toContainText("31/03/2036");

  await page.getByTestId("general-lead-edit").click();
  const generalEditor = page.getByTestId("general-lead-editor");
  await generalEditor.getByRole("spinbutton").fill("0");
  await page.getByTestId("general-lead-save").click();
  await expect(generalEditor.getByRole("alert")).toContainText("entero positivo");
  await expect(page.getByTestId("general-lead-summary")).toContainText("31/03/2036");

  await generalEditor.getByRole("spinbutton").fill("1");
  await generalEditor.getByRole("combobox").selectOption("months");
  await page.getByTestId("general-lead-save").click();
  await acceptAck(page, "actualizada");
  await expect(page.getByTestId("general-lead-summary")).toContainText("29/02/2036");
  await expect(page.getByTestId("person-lead-summary")).toContainText("29/02/2036");

  await page.getByTestId("general-lead-edit").click();
  const generalEditorWeeks = page.getByTestId("general-lead-editor");
  await generalEditorWeeks.getByRole("spinbutton").fill("1");
  await generalEditorWeeks.getByRole("combobox").selectOption("weeks");
  await page.getByTestId("general-lead-save").click();
  await acceptAck(page, "actualizada");
  await expect(page.getByTestId("general-lead-summary")).toContainText("07/02/2036");
  await expect(page.getByTestId("person-lead-summary")).toContainText("07/02/2036");

  await selectProfessional(page, "Tomás", "tomas");
  await expect(page.getByTestId("person-lead-summary")).toContainText("15/02/2036");
  await expect(page.getByTestId("person-lead-origin")).toHaveText("Personalizado");

  await switchProfile(page, "professional");
  await expect(page.getByTestId("booking-limit")).toContainText("15/02/2036");
  await page.getByTestId("agenda-date").fill("2036-02-15");
  await expect(page.getByTestId("slot-2036-02-15T08:00")).toBeEnabled();
  await expect(page.getByTestId("block-mode")).toBeVisible();
  const outside = page.getByTestId("slot-2036-02-16T08:00");
  await expect(outside).toBeDisabled();
  await expect(outside).toContainText("Fuera de plazo");
  await page.getByTestId("block-mode").click();
  await outside.click();
  await page.getByRole("button", { name: "Confirmar bloqueo" }).click();
  await acceptAck(page, "Bloqueo creado");
  await expect(page.getByTestId("blocked-2036-02-16T08:00")).toBeVisible();

  await switchProfile(page, "admin");
  await openAdminAgendaFromAgenda(page);
  await selectProfessional(page, "Tomás", "tomas");
  await expect(page.getByTestId("person-lead-restore")).toBeVisible();
  await page.getByTestId("person-lead-restore").click();
  await acceptAck(page, "general");
  await expect(page.getByTestId("person-lead-origin")).toHaveText("General");
  await expect(page.getByTestId("person-lead-summary")).toContainText("07/02/2036");
});

test("professionals inherit the practice default weekly hours", async ({ page }) => {
  await openAdminAgenda(page, "admin");
  await selectProfessional(page, "Tomás", "tomas");
  await expect(page.getByTestId("person-hours-summary")).toContainText("08:00–18:00 todos los días");
  await expect(page.getByTestId("person-hours-origin")).toHaveText("General");

  const today = await currentDay(page);
  const closed = spareDay(today);
  await page.getByTestId("general-hours-edit").click();
  await page.getByTestId("weekly-close-" + closed).click();
  await page.getByTestId("weekly-save-" + closed).click();
  await expect(page.getByTestId("operation-toast")).toHaveCount(0);
  await acceptAck(page, "Horario general");
  await page.getByTestId("general-hours-cancel").click();

  await expect(page.getByTestId("person-hours-summary")).toContainText("6 días con atención");
  await expect(page.getByTestId("person-hours-origin")).toHaveText("General");
  await page.getByTestId("nav-agenda").click();
  await expect(page.getByTestId("agenda-summary")).toBeVisible();
  const column = page.locator("[data-day]").nth(closed);
  await expect(page.getByTestId("day-closed-" + (await column.getAttribute("data-day")))).toBeVisible();
  await expect(column.locator('[data-testid^="slot-"][data-testid$="T09:00"]')).toHaveAttribute("data-availability", "closed");

  await openAdminAgendaFromAgenda(page);
  await selectProfessional(page, "Valentina", "valentina");
  await expect(page.getByTestId("person-hours-summary")).toContainText("6 días con atención");
  await expect(page.getByTestId("person-hours-origin")).toHaveText("General");
  await page.getByTestId("person-hours-edit").click();
  await expect(page.getByTestId("weekly-closed-" + closed)).toBeVisible();
});

test("an individual hours override restores inheritance independently", async ({ page }) => {
  await openAdminAgenda(page, "admin");
  await selectProfessional(page, "Valentina", "valentina");
  const today = await currentDay(page);
  const closed = spareDay(today);

  await page.getByTestId("person-hours-edit").click();
  await expect(page.getByTestId("person-hours-restore")).toHaveCount(0);
  await page.getByTestId("weekly-close-" + closed).click();
  await page.getByTestId("weekly-save-" + closed).click();
  await acceptAck(page, "Horario personalizado");
  await page.getByTestId("person-hours-cancel").click();
  await expect(page.getByTestId("person-hours-origin")).toHaveText("Personalizado");
  await expect(page.getByTestId("person-hours-summary")).toContainText("6 días con atención");

  await expect(page.getByTestId("person-hours-restore")).toBeVisible();
  await page.getByTestId("person-hours-restore").click();
  await expect(page.getByTestId("weekly-origin")).toContainText("Se restaurará el horario heredado");
  await page.getByTestId("weekly-restore-save").click();
  await expect(page.getByTestId("operation-toast")).toHaveCount(0);
  await acceptAck(page, "Horario heredado restaurado");
  await expect(page.getByTestId("person-hours-origin")).toHaveText("General");
  await expect(page.getByTestId("person-hours-summary")).toContainText("08:00–18:00 todos los días");

  await expect(page.getByTestId("person-hours-restore")).toHaveCount(0);
  await expect(page.getByTestId("weekly-closed-" + closed)).toHaveCount(0);
  await page.getByTestId("person-hours-cancel").click();
  await expect(page.getByTestId("person-hours-editor")).toHaveCount(0);
});

test("manual edits after restoring inheritance are saved instead of discarded", async ({ page }) => {
  await openAdminAgenda(page, "admin");
  await selectProfessional(page, "Valentina", "valentina");
  const today = await currentDay(page);
  const customDay = spareDay(today, 2);
  const editedDay = spareDay(today, 4);

  await page.getByTestId("person-hours-edit").click();
  await page.getByTestId("weekly-close-" + customDay).click();
  await page.getByTestId("weekly-save-" + customDay).click();
  await acceptAck(page, "Horario personalizado");
  await page.getByTestId("person-hours-cancel").click();
  await expect(page.getByTestId("person-hours-origin")).toHaveText("Personalizado");

  await page.getByTestId("person-hours-restore").click();
  await expect(page.getByTestId("weekly-origin")).toContainText("Se restaurará el horario heredado");
  await setWeekTime(page, "weekly-start-" + editedDay + "-0", "06:00");
  await setWeekTime(page, "weekly-end-" + editedDay + "-0", "20:00");
  await expect(page.getByTestId("weekly-origin")).not.toContainText("Se restaurará el horario heredado");
  await page.getByTestId("weekly-save-" + editedDay).click();
  await acceptAck(page, "Horario personalizado");
  await page.getByTestId("person-hours-cancel").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toBeVisible();
  await page.getByTestId("admin-unsaved-discard").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toHaveCount(0);
  await expect(page.getByTestId("person-hours-editor")).toHaveCount(0);

  await expect(page.getByTestId("person-hours-origin")).toHaveText("Personalizado");
  await page.getByTestId("person-hours-edit").click();
  await expect(page.getByTestId("weekly-start-" + editedDay + "-0")).toHaveValue("06:00");
  await expect(page.getByTestId("weekly-end-" + editedDay + "-0")).toHaveValue("20:00");
});

test("switching admin editors keeps unsaved weekly changes until confirmed", async ({ page }) => {
  await openAdminAgenda(page, "admin");
  await selectProfessional(page, "Tomás", "tomas");

  await page.getByTestId("person-hours-edit").click();
  await expect(page.getByRole("dialog", { name: "Horario semanal" })).toBeVisible();
  await setWeekTime(page, "weekly-start-0-0", "06:00");
  await page.getByTestId("person-hours-cancel").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toBeVisible();
  await expect(page.getByTestId("person-hours-editor")).toBeVisible();
  await expect(page.getByTestId("weekly-start-0-0")).toHaveValue("06:00");

  await page.getByTestId("admin-unsaved-keep").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toHaveCount(0);
  await expect(page.getByTestId("weekly-start-0-0")).toHaveValue("06:00");

  await page.getByTestId("person-hours-cancel").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toBeVisible();
  await page.getByTestId("admin-unsaved-discard").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toHaveCount(0);
  await expect(page.getByTestId("person-hours-editor")).toHaveCount(0);
  await page.getByTestId("general-hours-edit").click();
  await expect(page.getByTestId("general-hours-editor")).toBeVisible();
  await expect(page.getByTestId("person-hours-editor")).toHaveCount(0);
  await expect(page.getByTestId("weekly-start-0-0")).toHaveValue("08:00");
});

test("restoring inheritance inside the weekly editor protects unsaved changes", async ({ page }) => {
  await openAdminAgenda(page, "admin");
  await selectProfessional(page, "Valentina", "valentina");
  const today = await currentDay(page);
  const customDay = spareDay(today, 2);
  const editedDay = spareDay(today, 4);

  await page.getByTestId("person-hours-edit").click();
  await page.getByTestId("weekly-close-" + customDay).click();
  await page.getByTestId("weekly-save-" + customDay).click();
  await acceptAck(page, "Horario personalizado");
  await page.getByTestId("person-hours-cancel").click();
  await expect(page.getByTestId("person-hours-origin")).toHaveText("Personalizado");

  // A clean draft restores immediately without asking for confirmation.
  await page.getByTestId("person-hours-edit").click();
  await expect(page.getByTestId("weekly-origin")).toContainText("Personalizado");
  await page.getByTestId("weekly-restore").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toHaveCount(0);
  await expect(page.getByTestId("weekly-origin")).toContainText("Se restaurará el horario heredado");
  await page.getByTestId("person-hours-cancel").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toBeVisible();
  await page.getByTestId("admin-unsaved-discard").click();
  await expect(page.getByTestId("person-hours-editor")).toHaveCount(0);
  await expect(page.getByTestId("person-hours-origin")).toHaveText("Personalizado");

  // Unsaved edits are protected when restoring from inside the editor.
  await page.getByTestId("person-hours-edit").click();
  await setWeekTime(page, "weekly-start-" + editedDay + "-0", "06:00");
  await expect(page.getByTestId("weekly-start-" + editedDay + "-0")).toHaveValue("06:00");

  await page.getByTestId("weekly-restore").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toBeVisible();
  await expect(page.getByTestId("weekly-origin")).toContainText("Personalizado");
  await expect(page.getByTestId("weekly-start-" + editedDay + "-0")).toHaveValue("06:00");

  await page.getByTestId("admin-unsaved-keep").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toHaveCount(0);
  await expect(page.getByTestId("weekly-origin")).toContainText("Personalizado");
  await expect(page.getByTestId("weekly-start-" + editedDay + "-0")).toHaveValue("06:00");

  await page.getByTestId("weekly-restore").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toBeVisible();
  await page.getByTestId("admin-unsaved-discard").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toHaveCount(0);
  await expect(page.getByTestId("weekly-origin")).toContainText("Se restaurará el horario heredado");
  await expect(page.getByTestId("weekly-closed-" + customDay)).toHaveCount(0);
  await expect(page.getByTestId("weekly-start-" + editedDay + "-0")).toHaveValue("08:00");
  await expect(page.getByTestId("weekly-end-" + editedDay + "-0")).toHaveValue("18:00");
  await page.getByTestId("weekly-restore-save").click();
  await acceptAck(page, "Horario heredado restaurado");
  await expect(page.getByTestId("person-hours-origin")).toHaveText("General");
  await expect(page.getByTestId("person-hours-summary")).toContainText("08:00–18:00 todos los días");
});

test("repeated admin restoration reloads inherited Friday hours after keep and discard", async ({ page }) => {
  await openAdminAgenda(page, "admin");
  await selectProfessional(page, "Valentina", "valentina");
  const today = await currentDay(page);
  const customDay = spareDay(today, 2) === 4 ? spareDay(today, 3) : spareDay(today, 2);
  const friday = 4;

  await page.getByTestId("person-hours-edit").click();
  await page.getByTestId("weekly-close-" + customDay).click();
  await page.getByTestId("weekly-save-" + customDay).click();
  await acceptAck(page, "Horario personalizado");
  await page.getByTestId("person-hours-cancel").click();
  await expect(page.getByTestId("person-hours-origin")).toHaveText("Personalizado");

  // Restore a customized schedule, then edit Friday from 08:00 to 06:00 in the same editor.
  await page.getByTestId("person-hours-restore").click();
  await expect(page.getByTestId("weekly-origin")).toContainText("Se restaurará el horario heredado");
  await expect(page.getByTestId("weekly-start-" + friday + "-0")).toHaveValue("08:00");
  await setWeekTime(page, "weekly-start-" + friday + "-0", "06:00");
  await expect(page.getByTestId("weekly-origin")).not.toContainText("Se restaurará el horario heredado");
  await expect(page.getByTestId("weekly-start-" + friday + "-0")).toHaveValue("06:00");

  // Keep editing preserves the draft; discarding reloads inherited hours and pending inheritance.
  await page.getByTestId("weekly-restore").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toBeVisible();
  await expect(page.getByTestId("weekly-start-" + friday + "-0")).toHaveValue("06:00");
  await page.getByTestId("admin-unsaved-keep").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toHaveCount(0);
  await expect(page.getByTestId("weekly-start-" + friday + "-0")).toHaveValue("06:00");

  await page.getByTestId("weekly-restore").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toBeVisible();
  await page.getByTestId("admin-unsaved-discard").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toHaveCount(0);
  await expect(page.getByTestId("weekly-origin")).toContainText("Se restaurará el horario heredado");
  await expect(page.getByTestId("weekly-start-" + friday + "-0")).toHaveValue("08:00");
  await expect(page.getByTestId("weekly-end-" + friday + "-0")).toHaveValue("18:00");

  // A second attempt must reload again even though restore was already accepted once.
  await setWeekTime(page, "weekly-start-" + friday + "-0", "06:00");
  await page.getByTestId("weekly-restore").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toBeVisible();
  await page.getByTestId("admin-unsaved-keep").click();
  await expect(page.getByTestId("weekly-start-" + friday + "-0")).toHaveValue("06:00");
  await page.getByTestId("weekly-restore").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toBeVisible();
  await page.getByTestId("admin-unsaved-discard").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toHaveCount(0);
  await expect(page.getByTestId("weekly-origin")).toContainText("Se restaurará el horario heredado");
  await expect(page.getByTestId("weekly-start-" + friday + "-0")).toHaveValue("08:00");
  await expect(page.getByTestId("weekly-closed-" + customDay)).toHaveCount(0);

  await page.getByTestId("weekly-restore-save").click();
  await acceptAck(page, "Horario heredado restaurado");
  await expect(page.getByTestId("person-hours-origin")).toHaveText("General");
  await expect(page.getByTestId("person-hours-restore")).toHaveCount(0);
  await expect(page.getByTestId("weekly-origin")).toContainText("Heredado del horario de la consulta");
  await expect(page.getByTestId("weekly-start-" + friday + "-0")).toHaveValue("08:00");
  await expect(page.getByTestId("weekly-end-" + friday + "-0")).toHaveValue("18:00");
});

test("a new practice default reaches inheriting professionals only", async ({ page }) => {
  await openAdminAgenda(page, "admin");
  const today = await currentDay(page);
  const own = spareDay(today, 1);
  const shared = spareDay(today, 3);

  await selectProfessional(page, "Valentina", "valentina");
  await page.getByTestId("person-hours-edit").click();
  await page.getByTestId("weekly-close-" + own).click();
  await page.getByTestId("weekly-close-" + shared).click();
  await page.getByTestId("weekly-save-" + own).click();
  await acceptAck(page, "Horario personalizado");
  await page.getByTestId("weekly-save-" + shared).click();
  await acceptAck(page, "Horario personalizado");
  await page.getByTestId("person-hours-cancel").click();
  await expect(page.getByTestId("person-hours-summary")).toContainText("5 días con atención");
  await expect(page.getByTestId("person-hours-origin")).toHaveText("Personalizado");

  await page.getByTestId("general-hours-edit").click();
  await page.getByTestId("weekly-close-" + shared).click();
  await page.getByTestId("weekly-save-" + shared).click();
  await acceptAck(page, "Horario general");
  await page.getByTestId("general-hours-cancel").click();

  await selectProfessional(page, "Tomás", "tomas");
  await expect(page.getByTestId("person-hours-summary")).toContainText("6 días con atención");
  await expect(page.getByTestId("person-hours-origin")).toHaveText("General");
  await selectProfessional(page, "Valentina", "valentina");
  await expect(page.getByTestId("person-hours-summary")).toContainText("5 días con atención");
  await expect(page.getByTestId("person-hours-origin")).toHaveText("Personalizado");

  await page.getByTestId("nav-agenda").click();
  await expect(page.getByTestId("agenda-summary")).toBeVisible();
  await selectProfessional(page, "Tomás", "tomas");
  await expect(page.getByTestId("day-closed-" + (await page.locator("[data-day]").nth(shared).getAttribute("data-day")))).toBeVisible();
  await selectProfessional(page, "Valentina", "valentina");
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("5 días con atención");
  for (const day of [own, shared])
    await expect(page.getByTestId("day-closed-" + (await page.locator("[data-day]").nth(day).getAttribute("data-day")))).toBeVisible();
});

test("practice default hours stay scoped to their practice", async ({ page }) => {
  await openAdminAgenda(page, "admin");
  const today = await currentDay(page);
  const closed = spareDay(today);
  await page.getByTestId("general-hours-edit").click();
  await page.getByTestId("weekly-close-" + closed).click();
  await page.getByTestId("weekly-save-" + closed).click();
  await acceptAck(page, "Horario general");
  await page.getByTestId("general-hours-cancel").click();
  await expect(page.getByTestId("general-hours-summary")).toContainText("6 días con atención");

  await selectProfessional(page, "Tomás", "tomas");
  await expect(page.getByTestId("person-hours-summary")).toContainText("6 días con atención");
  await switchProfile(page, "second_practice");
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("08:00–18:00 todos los días");
  await expect(page.locator("[data-closed='true']")).toHaveCount(0);
  await switchProfile(page, "admin");
  await openAdminAgendaFromAgenda(page);
  await selectProfessional(page, "Tomás", "tomas");
  await expect(page.getByTestId("person-hours-summary")).toContainText("6 días con atención");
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
  await page.getByTestId("weekly-save-" + closed).click();
  await acceptAck(page, "Horario personalizado");
  await page.getByTestId("weekly-cancel").click();
  await expect(page.getByTestId("weekly-hours-origin")).toHaveText("Personalizado");

  await switchProfile(page, "admin");
  await openAdminAgendaFromAgenda(page);
  await selectProfessional(page, "Valentina", "valentina");
  await expect(page.getByTestId("person-hours-summary")).toContainText("08:00–18:00 todos los días");
  await expect(page.getByTestId("person-hours-origin")).toHaveText("General");
  await selectProfessional(page, "Tomás", "tomas");
  await expect(page.getByTestId("person-hours-summary")).toContainText("6 días con atención");
  await expect(page.getByTestId("person-hours-origin")).toHaveText("Personalizado");
});

test("professional unsaved weekly edits confirm before restoring current practice hours", async ({ page }) => {
  await openAgenda(page, "professional");
  const today = await page.getByTestId("agenda-date").inputValue();
  const customDay = spareDay(today);
  const editedDay = spareDay(today, 4);

  await page.getByTestId("weekly-hours-open").click();
  await page.getByTestId("weekly-close-" + customDay).click();
  await page.getByTestId("weekly-save-" + customDay).click();
  await acceptAck(page, "Horario personalizado");
  await page.getByTestId("weekly-cancel").click();
  await expect(page.getByTestId("weekly-hours-origin")).toHaveText("Personalizado");

  // A clean custom draft restores immediately without asking.
  await page.getByTestId("weekly-hours-open").click();
  await page.getByTestId("weekly-restore").click();
  await expect(page.getByTestId("weekly-unsaved-confirm")).toHaveCount(0);
  await expect(page.getByTestId("weekly-origin")).toContainText("Se restaurará el horario heredado");
  await expect(page.getByTestId("weekly-closed-" + customDay)).toHaveCount(0);
  await page.getByTestId("weekly-restore-cancel").click();
  await expect(page.getByTestId("weekly-origin")).toContainText("Personalizado");
  await page.getByTestId("weekly-cancel").click();
  await expect(page.getByTestId("weekly-editor")).toHaveCount(0);

  // Unsaved edits require confirmation before replacing the draft.
  await page.getByTestId("weekly-hours-open").click();
  await expect(page.getByTestId("weekly-closed-" + customDay)).toBeVisible();
  await setWeekTime(page, "weekly-start-" + editedDay + "-0", "06:00");
  await page.getByTestId("weekly-restore").click();
  await expect(page.getByTestId("weekly-unsaved-confirm")).toBeVisible();
  await expect(page.getByTestId("weekly-origin")).toContainText("Personalizado");
  await expect(page.getByTestId("weekly-start-" + editedDay + "-0")).toHaveValue("06:00");

  await page.getByTestId("weekly-unsaved-keep").click();
  await expect(page.getByTestId("weekly-unsaved-confirm")).toHaveCount(0);
  await expect(page.getByTestId("weekly-start-" + editedDay + "-0")).toHaveValue("06:00");

  await page.getByTestId("weekly-restore").click();
  await expect(page.getByTestId("weekly-unsaved-confirm")).toBeVisible();
  await page.getByTestId("weekly-unsaved-discard").click();
  await expect(page.getByTestId("weekly-unsaved-confirm")).toHaveCount(0);
  await expect(page.getByTestId("weekly-origin")).toContainText("Se restaurará el horario heredado");
  await expect(page.getByTestId("weekly-start-" + editedDay + "-0")).toHaveValue("08:00");
  await expect(page.getByTestId("weekly-closed-" + customDay)).toHaveCount(0);

  await page.getByTestId("weekly-restore-save").click();
  await acceptAck(page, "Horario heredado restaurado");
  await page.getByTestId("weekly-cancel").click();
  await expect(page.getByTestId("weekly-editor")).toHaveCount(0);
  await expect(page.getByTestId("weekly-hours-origin")).toHaveText("Heredado");
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("08:00–18:00 todos los días");
});

test("a practice-wide change asks for acknowledgement without patient data", async ({ page }) => {
  await openAdminAgenda(page, "admin");
  const today = await currentDay(page);
  const closed = spareDay(today);
  // Valentina keeps an override, so the practice default must not touch her.
  await selectProfessional(page, "Valentina", "valentina");
  await page.getByTestId("person-hours-edit").click();
  await page.getByTestId("weekly-close-" + closed).click();
  await page.getByTestId("weekly-save-" + closed).click();
  await acceptAck(page, "Horario personalizado");
  await page.getByTestId("person-hours-cancel").click();
  await expect(page.getByTestId("person-hours-origin")).toHaveText("Personalizado");

  await page.getByTestId("general-hours-edit").click();
  await page.getByTestId("weekly-close-" + weekdayOf(today)).click();
  await expect(page.getByTestId("weekly-affected")).toHaveCount(0);
  await page.getByTestId("weekly-save-" + weekdayOf(today)).click();
  const affected = page.getByTestId("weekly-affected");
  await expect(affected).toContainText("1 profesional");
  await expect(affected).toContainText("Tomás");
  await expect(affected).not.toContainText("Camila R.");
  await expect(affected).not.toContainText("10:00");
  await expect(page.getByTestId("weekly-conflict-confirm")).toBeDisabled();
  await page.getByTestId("weekly-keep-bookings").check();
  await expect(page.getByTestId("weekly-conflict-confirm")).toBeEnabled();
  await page.getByTestId("weekly-conflict-confirm").click();
  await acceptAck(page, "Horario general");
  await page.getByTestId("general-hours-cancel").click();

  await page.getByTestId("nav-agenda").click();
  await expect(page.getByTestId("agenda-summary")).toBeVisible();
  await selectProfessional(page, "Tomás", "tomas");
  await expect(page.getByTestId("agenda-event-consultation")).toBeVisible();

  // Restoring inheritance must validate the same conflicts.
  await openAdminAgendaFromAgenda(page);
  await selectProfessional(page, "Valentina", "valentina");
  await expect(page.getByTestId("person-hours-origin")).toHaveText("Personalizado");
  await page.getByTestId("person-hours-restore").click();
  await page.getByTestId("weekly-restore-save").click();
  await expect(page.getByTestId("weekly-affected")).toContainText("fuera del horario");
  await expect(page.getByTestId("weekly-conflict-confirm")).toBeDisabled();
  await page.getByTestId("weekly-keep-bookings").check();
  await page.getByTestId("weekly-conflict-confirm").click();
  await acceptAck(page, "Horario heredado restaurado");
  await expect(page.getByTestId("person-hours-origin")).toHaveText("General");
  await expect(page.getByTestId("person-hours-summary")).toContainText("6 días con atención");
});

test("the calendar follows the configured opening hours", async ({ page }) => {
  await openAgenda(page, "professional");
  const today = await page.getByTestId("agenda-date").inputValue();
  await page.getByTestId("weekly-hours-open").click();
  for (let day = 0; day < 7; day += 1) {
    await setWeekTime(page, "weekly-start-" + day + "-0", "10:00");
    await setWeekTime(page, "weekly-end-" + day + "-0", "16:00");
  }
  for (let day = 0; day < 7; day += 1) {
    await page.getByTestId("weekly-save-" + day).click();
    await acceptAck(page);
  }
  await page.getByTestId("weekly-cancel").click();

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
  await acceptAck(page, "Bloqueo creado");

  for (const day of ["06", "07"])
    await expect(page.getByTestId("blocked-2036-02-" + day + "T08:00")).toContainText("08:00–10:00");
  await expect(page.getByTestId("slot-2036-02-07T10:00")).toBeEnabled();
  for (const day of ["04", "05", "08", "09", "10"])
    await expect(page.getByTestId("slot-2036-02-" + day + "T08:00")).toBeEnabled();
  for (const hour of ["T00:00", "T07:00", "T18:00", "T23:00"])
    await expect(page.locator('[data-testid^="slot-"][data-testid$="' + hour + '"]')).toHaveCount(0);
  await expect(page.getByTestId("slot-2036-02-06T08:00")).toHaveCount(0);
  await expect(page.getByTestId("slot-2036-02-06T07:00")).toHaveCount(0);
});

test("an earlier saved week cannot replace a reverse drag in the next week", async ({ page }) => {
  await openAgenda(page, "admin");
  await page.getByTestId("agenda-date").fill("2036-01-30");
  await page.getByTestId("block-mode").click();
  await page.getByRole("button", { name: "Bloquear semana completa" }).click();
  await page.getByTestId("block-reason").fill("Vacaciones");
  await page.getByRole("button", { name: "Confirmar bloqueo de días completos" }).click();
  await acceptAck(page, "Bloqueo creado");
  await page.getByTestId("agenda-next").click();
  await drag(page, "slot-2036-02-07T09:00", "slot-2036-02-06T08:00");
  await expect(page.getByTestId("block-reason")).toHaveValue("");
  await page.getByRole("button", { name: "Confirmar bloqueo", exact: true }).click();
  await acceptAck(page, "Bloqueo creado");
  await page.getByTestId("open-blocks").click();
  const list = page.getByTestId("block-list");
  await expect(list).toContainText("06/02/2036 al 07/02/2036 · 08:00–10:00 cada día");
  await expect(list).toContainText("28/01/2036 al 03/02/2036 · Todo el día");
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-testid^="blocked-"]')).toHaveCount(2);
});

test("fully closed days and weeks stay readable", async ({ page }) => {
  await openAgenda(page, "professional");
  const today = await page.getByTestId("agenda-date").inputValue();
  await page.getByTestId("weekly-hours-open").click();
  for (let day = 0; day < 7; day += 1) await page.getByTestId("weekly-close-" + day).click();
  const todayDay = weekdayOf(today);
  for (let day = 0; day < 7; day += 1) {
    await page.getByTestId("weekly-save-" + day).click();
    if (day === todayDay) {
      await expect(page.getByTestId("weekly-affected")).toContainText("Camila R.");
      await page.getByTestId("weekly-keep-bookings").check();
      await page.getByTestId("weekly-conflict-confirm").click();
    }
    await acceptAck(page);
  }
  await page.getByTestId("weekly-cancel").click();
  await expect(page.getByTestId("weekly-hours-summary")).toContainText("Todos los días cerrados");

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

test("individual blocking permissions override and restore against the general policy", async ({ page }) => {
  await openAdminAgenda(page, "admin");
  await selectProfessional(page, "Tomás", "tomas");
  await page.getByTestId("person-permissions-edit").click();
  await page.getByTestId("permission-deny").check();
  await page.getByTestId("person-permissions-save").click();
  await acceptAck(page, "Bloqueos propios no permitidos.");
  await expect(page.getByTestId("person-permissions-summary")).toContainText("No permitir");
  await expect(page.getByTestId("person-permissions-origin")).toHaveText("Personalizado");

  await switchProfile(page, "professional");
  await expect(page.getByTestId("block-mode")).toHaveCount(0);

  await switchProfile(page, "admin");
  await openAdminAgendaFromAgenda(page);
  await selectProfessional(page, "Tomás", "tomas");
  await page.getByTestId("person-permissions-edit").click();
  await page.getByTestId("permission-allow").check();
  await page.getByTestId("person-permissions-save").click();
  await acceptAck(page, "Bloqueos propios permitidos.");
  await expect(page.getByTestId("person-permissions-summary")).toContainText("Permitir");
  await switchProfile(page, "professional");
  await expect(page.getByTestId("block-mode")).toBeVisible();

  await switchProfile(page, "admin");
  await openAdminAgendaFromAgenda(page);
  await page.getByTestId("general-permissions-edit").click();
  await page.getByRole("radio", { name: "Nadie" }).check();
  await page.getByTestId("general-policy-save").click();
  await acceptAck(page, "actualizados");
  await selectProfessional(page, "Tomás", "tomas");
  await expect(page.getByTestId("person-permissions-summary")).toContainText("Permitir");
  await expect(page.getByTestId("person-permissions-origin")).toHaveText("Personalizado");
  await switchProfile(page, "professional");
  await expect(page.getByTestId("block-mode")).toBeVisible();

  await switchProfile(page, "admin");
  await openAdminAgendaFromAgenda(page);
  await selectProfessional(page, "Tomás", "tomas");
  await page.getByTestId("person-permissions-edit").click();
  await page.getByTestId("permission-inherit").check();
  await page.getByTestId("person-permissions-save").click();
  await acceptAck(page, "Se usa la configuración general.");
  await expect(page.getByTestId("person-permissions-summary")).toContainText("Usar configuración general");
  await expect(page.getByTestId("person-permissions-origin")).toHaveText("General");
  await switchProfile(page, "professional");
  await expect(page.getByTestId("block-mode")).toHaveCount(0);

  await switchProfile(page, "admin");
  await openAdminAgendaFromAgenda(page);
  await page.getByTestId("general-permissions-edit").click();
  await page.getByRole("radio", { name: "Todos los profesionales" }).check();
  await page.getByTestId("general-policy-save").click();
  await acceptAck(page, "actualizados");
});

test("practice hours remain usable on a narrow admin screen", async ({ page }) => {
  await openAdminAgenda(page, "admin");
  await selectProfessional(page, "Tomás", "tomas");
  const today = await currentDay(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId("general-hours-edit").click();
  await expect(page.getByRole("dialog", { name: "Horario semanal" })).toBeVisible();
  await expect(page.getByTestId("weekly-editor")).toBeVisible();
  expect((await page.getByTestId("weekly-editor").boundingBox())?.width ?? 999).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.getByTestId("weekly-close-" + spareDay(today)).click();
  await page.getByTestId("weekly-save-" + spareDay(today)).click();
  await expect(page.getByTestId("operation-toast")).toHaveCount(0);
  await acceptAck(page, "Horario general");
  await page.getByTestId("general-hours-cancel").click();
  await expect(page.getByTestId("general-hours-summary")).toContainText("6 días con atención");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("per-day save, cancel and replicate keep unrelated drafts", async ({ page }) => {
  await openAgenda(page, "professional");
  await page.getByTestId("weekly-hours-open").click();
  await setWeekTime(page, "weekly-start-0-0", "07:00");
  await setWeekTime(page, "weekly-end-0-0", "17:00");
  await setWeekTime(page, "weekly-start-1-0", "09:00");
  await setWeekTime(page, "weekly-end-1-0", "15:00");
  await page.getByTestId("weekly-cancel-0").click();
  await expect(page.getByTestId("weekly-start-0-0")).toHaveValue("08:00");
  await expect(page.getByTestId("weekly-end-0-0")).toHaveValue("18:00");
  await expect(page.getByTestId("weekly-start-1-0")).toHaveValue("09:00");
  await expect(page.getByTestId("weekly-end-1-0")).toHaveValue("15:00");
  await page.getByTestId("weekly-save-1").click();
  await acceptAck(page, "Martes");
  await expect(page.getByTestId("weekly-save-1")).toBeDisabled();
  await page.getByTestId("weekly-cancel").click();
  await expect(page.getByTestId("weekly-editor")).toHaveCount(0);

  await page.getByTestId("weekly-hours-open").click();
  await expect(page.getByTestId("weekly-start-1-0")).toHaveValue("09:00");
  await expect(page.getByTestId("weekly-end-1-0")).toHaveValue("15:00");
  await setWeekTime(page, "weekly-start-6-0", "07:30");
  await page.getByTestId("weekly-replicate-1").click();
  await expect(page.getByTestId("weekly-replicate-modal")).toBeVisible();
  await expect(page.getByTestId("weekly-replicate-target-1")).toHaveCount(0);
  await page.getByTestId("weekly-replicate-target-3").check();
  await page.getByTestId("weekly-replicate-target-4").check();
  await page.getByTestId("weekly-replicate-apply").click();
  await expect(page.getByTestId("operation-ack")).toContainText("Guarda cada día");
  await acceptAck(page, "Guarda cada día");
  await expect(page.getByTestId("weekly-start-3-0")).toHaveValue("09:00");
  await expect(page.getByTestId("weekly-end-4-0")).toHaveValue("15:00");
  await page.getByTestId("weekly-save-3").click();
  await acceptAck(page, "Jueves");
  await page.getByTestId("weekly-save-4").click();
  await acceptAck(page, "Viernes");
  await expect(page.getByTestId("weekly-start-6-0")).toHaveValue("07:30");
  await expect(page.getByTestId("weekly-save-6")).toBeEnabled();
  await page.getByTestId("weekly-cancel-6").click();
  await expect(page.getByTestId("weekly-start-6-0")).toHaveValue("08:00");
  await page.getByTestId("weekly-cancel").click();
  await expect(page.getByTestId("weekly-editor")).toHaveCount(0);

  await page.getByTestId("weekly-hours-open").click();
  await expect(page.getByTestId("weekly-start-3-0")).toHaveValue("09:00");
  await expect(page.getByTestId("weekly-end-4-0")).toHaveValue("15:00");
  await expect(page.getByTestId("weekly-start-6-0")).toHaveValue("08:00");
});

test("D-089 professional weekly commits acknowledge without losing other drafts", async ({ page }) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.setViewportSize({ width: 390, height: 560 });
  const dayNames = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

  await openAgenda(page, "professional");
  const today = await page.getByTestId("agenda-date").inputValue();
  const todayIndex = weekdayOf(today);
  await page.getByTestId("weekly-hours-open").click();
  const professionalDialog = page.getByRole("dialog", { name: "Horario semanal" });
  await expect(professionalDialog).toBeVisible();
  await setWeekTime(page, "weekly-start-0-0", "07:00");
  await setWeekTime(page, "weekly-start-1-0", "09:00");
  await setWeekTime(page, "weekly-start-2-0", "10:00");
  await page.getByTestId("weekly-save-0").click();
  const professionalAck = professionalDialog.getByTestId("operation-ack");
  await expect(professionalAck).toHaveCount(1);
  await expect(professionalAck).toContainText("Horario personalizado del Lunes guardado");
  await expect(professionalAck).toContainText("ya usa este horario");
  await expect(page.getByTestId("operation-toast")).toHaveCount(0);
  await expect(page.getByTestId("weekly-save-0")).toHaveCount(0);
  await expect(page.getByTestId("weekly-cancel")).toHaveCount(0);
  await expect(page.getByTestId("operation-ack-accept")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(professionalAck).toHaveCount(0);
  await expect(page.getByTestId("weekly-day-0")).toBeFocused();
  await expect(page.getByTestId("weekly-start-0-0")).toHaveValue("07:00");
  await expect(page.getByTestId("weekly-start-1-0")).toHaveValue("09:00");
  await expect(page.getByTestId("weekly-start-2-0")).toHaveValue("10:00");
  await expect(page.getByTestId("weekly-cancel")).toBeVisible();

  await setWeekTime(page, `weekly-end-${todayIndex}-0`, "10:30");
  await page.getByTestId(`weekly-save-${todayIndex}`).click();
  await expect(page.getByTestId("weekly-conflict-confirm")).toBeDisabled();
  await page.getByTestId("weekly-keep-bookings").check();
  await page.getByTestId("weekly-conflict-confirm").click();
  await expect(professionalAck).toHaveCount(1);
  await expect(professionalAck).toContainText(
    `Horario personalizado del ${dayNames[todayIndex]} guardado`,
  );
  await expect(page.getByTestId("weekly-cancel")).toHaveCount(0);
  await expect(page.getByTestId("operation-ack-accept")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId(`weekly-day-${todayIndex}`)).toBeFocused();
  await expect(page.getByTestId("weekly-start-1-0")).toHaveValue("09:00");
  await expect(page.getByTestId("weekly-start-2-0")).toHaveValue("10:00");

  await page.getByTestId("weekly-replicate-1").click();
  await page.getByTestId("weekly-replicate-target-4").check();
  await page.getByTestId("weekly-replicate-apply").click();
  await expect(professionalAck).toHaveCount(1);
  await expect(professionalAck).toContainText("Horario replicado en borrador");
  await expect(professionalAck).toContainText("Guarda cada día para confirmar.");
  await expect(page.getByTestId("weekly-cancel")).toHaveCount(0);
  await expect(page.getByTestId("operation-ack-accept")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("weekly-day-4")).toBeFocused();
  await expect(page.getByTestId("weekly-start-4-0")).toHaveValue("09:00");
  await expect(page.getByTestId("weekly-start-2-0")).toHaveValue("10:00");
  await expect(page.getByTestId("weekly-save-4")).toBeEnabled();

  const scroller = professionalDialog.locator(".dialog-body");
  await page.getByTestId("weekly-day-5").scrollIntoViewIfNeeded();
  const scrollBefore = await scroller.evaluate((element) => element.scrollTop);
  await setWeekTime(page, "weekly-start-5-0", "11:00");
  await page.getByTestId("weekly-save-5").click();
  await acceptAck(page, "Horario personalizado del Sábado guardado");
  await expect(page.getByTestId("weekly-day-5")).toBeFocused();
  expect(Math.abs((await scroller.evaluate((element) => element.scrollTop)) - scrollBefore)).toBeLessThanOrEqual(2);
  await expect(page.getByTestId("weekly-start-1-0")).toHaveValue("09:00");
  await expect(page.getByTestId("weekly-start-2-0")).toHaveValue("10:00");
  await page.getByTestId("weekly-cancel").click();
  await expect(page.getByTestId("weekly-unsaved-confirm")).toBeVisible();
  await page.getByTestId("weekly-unsaved-discard").click();
  await expect(page.getByTestId("weekly-editor")).toHaveCount(0);
});

test("D-089 admin general weekly commit acknowledges in the same modal", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.setViewportSize({ width: 390, height: 560 });
  await openAdminAgenda(page, "admin");
  await page.getByTestId("general-hours-edit").click();
  const generalDialog = page.getByRole("dialog", { name: "Horario semanal" });
  await setWeekTime(page, "weekly-start-0-0", "08:30");
  await page.getByTestId("weekly-save-0").click();
  const generalAck = generalDialog.getByTestId("operation-ack");
  await expect(generalAck).toHaveCount(1);
  await expect(generalAck).toContainText("Horario general del Lunes guardado");
  await expect(generalAck).toContainText("La agenda de la consulta ya usa este horario.");
  await expect(page.getByTestId("operation-toast")).toHaveCount(0);
  await expect(page.getByTestId("general-hours-cancel")).toHaveCount(0);
  await expect(page.getByTestId("operation-ack-accept")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("weekly-day-0")).toBeFocused();
  await expect(page.getByTestId("general-hours-cancel")).toBeVisible();
  await page.getByTestId("general-hours-cancel").click();
  await expect(page.getByTestId("general-hours-editor")).toHaveCount(0);
});

test("D-089 admin individual restore acknowledges in the same modal", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.setViewportSize({ width: 390, height: 560 });
  const dayNames = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
  await openAdminAgenda(page, "admin");
  await selectProfessional(page, "Valentina", "valentina");
  const today = await currentDay(page);
  const customDay = spareDay(today, 2);
  await page.getByTestId("person-hours-edit").click();
  await page.getByTestId("weekly-close-" + customDay).click();
  await page.getByTestId("weekly-save-" + customDay).click();
  await acceptAck(page, `Horario personalizado del ${dayNames[customDay]} guardado`);
  await page.getByTestId("person-hours-cancel").click();
  await expect(page.getByTestId("person-hours-origin")).toHaveText("Personalizado");

  await page.getByTestId("person-hours-restore").click();
  await page.getByTestId("weekly-restore-save").click();
  const restoreDialog = page.getByRole("dialog", { name: "Horario semanal" });
  const restoreAck = restoreDialog.getByTestId("operation-ack");
  await expect(restoreAck).toHaveCount(1);
  await expect(restoreAck).toContainText("Horario heredado restaurado");
  await expect(restoreAck).toContainText("Valentina Soto vuelve a usar el horario general de la consulta.");
  await expect(page.getByTestId("operation-toast")).toHaveCount(0);
  await expect(page.getByTestId("person-hours-cancel")).toHaveCount(0);
  await expect(page.getByTestId("operation-ack-accept")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("weekly-day-0")).toBeFocused();
  await expect(page.getByTestId("weekly-origin")).toContainText("Heredado del horario de la consulta");
  await expect(page.getByTestId("person-hours-cancel")).toBeVisible();
  await page.getByTestId("person-hours-cancel").click();
  await expect(page.getByTestId("person-hours-editor")).toHaveCount(0);
});

test("staff configures 50 minutes and books manual minutes with suggestions and proportional events", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption("admin");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-services").click();
  const treatment = page.getByTestId("service-row").filter({ hasText: "Rehabilitación lumbar" });
  await treatment.getByTestId("svc-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar tratamiento" })).toBeVisible();
  await expect(page.getByTestId("svc-editor")).toBeVisible();
  await page.locator("#svc-clinic-duration").fill("50");
  await page.getByTestId("svc-save").click();
  await acceptAck(page, "actualizado");
  await expect(treatment.getByTestId("service-clinic-state")).toContainText("50 min");

  await switchProfile(page, "professional");
  await page.getByTestId("slot-2036-02-01T15:00").click();
  await page.getByTestId("slot-popover-book").click();
  const dialog = page.getByRole("dialog", { name: "Nueva reserva" });
  await expect(dialog).toBeVisible();
  await chooseStaffTreatment(page);
  await expect(page.getByTestId("booking-date")).toHaveValue("2036-02-01");
  await expect(page.getByTestId("staff-booking-time")).toHaveValue("15:00");
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toContainText("50 min");
  await expect(page.getByTestId("booking-duration")).toHaveCount(0);
  await expect(page.getByTestId("staff-booking-span")).toContainText("15:00–15:50");

  const timeInput = page.getByTestId("staff-booking-time");
  await timeInput.fill("15:2");
  await expect(page.getByTestId("staff-time-suggestion-15:20")).toBeVisible();
  await timeInput.press("ArrowDown");
  await timeInput.press("Enter");
  await expect(timeInput).toHaveValue("15:20");
  await expect(page.getByTestId("staff-booking-span")).toContainText("15:20–16:10");
  await timeInput.click();
  await page.getByTestId("staff-time-suggestion-15:30").click();
  await expect(timeInput).toHaveValue("15:30");
  await timeInput.fill("15:20");
  await fillPatient(page, "Paciente Manual", "12.345.678-5", "manual@demo.test", "+56 9 4444 1234");
  await page.getByTestId("booking-submit").click();
  await acceptAck(page, "Paciente Manual");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("agenda-event-cita-1")).toContainText("15:20");
  const eventBlock = page.getByTestId("agenda-detail-cita-1");
  const eventBox = await eventBlock.boundingBox();
  const referenceHour = await page.getByTestId("slot-2036-02-01T14:00").boundingBox();
  if (!eventBox || !referenceHour) throw new Error("Calendar geometry missing");
  expect(eventBox.height).toBeGreaterThan(50);
  expect(eventBox.height).toBeLessThan(60);
  const offset = eventBox.y - (referenceHour.y + 68);
  expect(offset).toBeGreaterThan(18);
  expect(offset).toBeLessThan(25);
  await eventBlock.click();
  await expect(page.getByTestId("staff-detail-when")).toContainText("15:20–16:10");
  await expect(page.getByTestId("staff-appointment-duration-cita-1")).toContainText("50 min");
  await expect(page.getByTestId("staff-appointment-treatments-cita-1")).toContainText(
    "Rehabilitación lumbar",
  );
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Detalle de la cita" })).toHaveCount(0);
  await expect(eventBlock).toBeFocused();

  const fragment = page.getByTestId("free-2036-02-01T16:10");
  await expect(fragment).toBeVisible();
  await expect(page.getByTestId("free-2036-02-01T15:20")).toHaveCount(0);
  const popover = page.getByTestId("slot-popover");
  await fragment.click();
  await expect(popover).toContainText("16:10–17:00");
  await page.getByTestId("slot-popover-block").click();
  await expect(page.getByRole("dialog")).toContainText("16:10–17:00");
  await page.getByRole("button", { name: "Cancelar" }).click();
  await fragment.click();
  await expect(popover).toContainText("16:10–17:00");
  await page.getByTestId("slot-popover-book").click();
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("staff-booking-time")).toHaveValue("16:10");
  await expect(page.getByTestId("booking-date")).toHaveValue("2036-02-01");
  await page.getByTestId("staff-booking-cancel").click();
  await expect(dialog).toHaveCount(0);

  await page.getByTestId("slot-2036-02-02T15:00").click();
  await page.getByTestId("slot-popover-book").click();
  await expect(dialog).toBeVisible();
  await chooseStaffTreatment(page);
  await page.getByTestId("staff-booking-time").fill("15:23");
  await expect(page.getByTestId("staff-booking-span")).toContainText("15:23–16:13");
  await fillPatient(page, "Paciente 1523", "12.345.678-5", "minuto@demo.test", "+56 9 4444 2222");
  await page.getByTestId("booking-submit").click();
  await acceptAck(page, "Paciente 1523");
  await expect(page.getByTestId("agenda-event-cita-2")).toContainText("15:23");

  await page.getByTestId("staff-booking-open").click();
  await expect(dialog).toBeVisible();
  await chooseStaffTreatment(page);
  await page.getByTestId("staff-booking-time").fill("15:30");
  await fillPatient(page, "Paciente Rechazo", "12.345.678-5", "rechazo@demo.test", "+56 9 4444 3333");
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-error")).toContainText("ya no está disponible");
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("staff-booking-time")).toHaveValue("15:30");
  await expect(page.locator("#booking-given-name")).toHaveValue("Paciente Rechazo");
  await page.getByTestId("staff-booking-cancel").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("agenda-event-cita-3")).toHaveCount(0);
});

test("short adjacent appointments keep minute geometry and staff start draft survives changes", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption("admin");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-services").click();
  const treatment = page.getByTestId("service-row").filter({ hasText: "Rehabilitación lumbar" });
  await treatment.getByTestId("svc-edit").click();
  await page.locator("#svc-clinic-duration").fill("10");
  await page.getByTestId("svc-save").click();
  await acceptAck(page, "actualizado");
  await expect(treatment.getByTestId("service-clinic-state")).toContainText("10 min");

  await switchProfile(page, "professional");
  const booking = page.getByRole("dialog", { name: "Nueva reserva" });
  for (const [start, name] of [["15:20", "Corte A"], ["15:30", "Corte B"]] as const) {
    await page.getByTestId("staff-booking-open").click();
    await expect(booking).toBeVisible();
    await chooseStaffTreatment(page);
    await page.getByTestId("staff-booking-time").fill(start);
    await fillPatient(page, name, "12.345.678-5", "corte@demo.test", "+56 9 4444 5555");
    await page.getByTestId("booking-submit").click();
    await acceptAck(page, name);
    await expect(booking).toHaveCount(0);
  }

  const first = page.getByTestId("agenda-detail-cita-1");
  const second = page.getByTestId("agenda-detail-cita-2");
  await expect(first).toHaveAttribute("aria-label", /15:20–15:30/);
  await expect(first).toHaveAttribute("aria-label", /Corte A/);
  const firstBox = await first.boundingBox();
  const secondBox = await second.boundingBox();
  if (!firstBox || !secondBox) throw new Error("Short appointment geometry missing");
  expect(firstBox.height).toBeGreaterThan(9);
  expect(firstBox.height).toBeLessThan(12);
  expect(secondBox.height).toBeGreaterThan(9);
  expect(secondBox.height).toBeLessThan(12);
  expect(secondBox.y).toBeGreaterThanOrEqual(firstBox.y + firstBox.height - 0.5);
  expect(Math.abs(firstBox.y + firstBox.height - secondBox.y)).toBeLessThan(1);
  await first.click();
  await expect(page.getByTestId("staff-detail-when")).toContainText("15:20–15:30");
  await expect(page.getByTestId("staff-appointment-duration-cita-1")).toContainText("10 min");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Detalle de la cita" })).toHaveCount(0);
  await expect(first).toBeFocused();

  await page.getByTestId("staff-booking-open").click();
  await expect(booking).toBeVisible();
  await chooseStaffTreatment(page);
  const timeInput = page.getByTestId("staff-booking-time");
  await timeInput.fill("15:23");
  await expect(page.getByTestId("staff-booking-span")).toContainText("15:23–15:33");
  await page.getByTestId("booking-treatment-remove-tr-lumbar").click();
  await page.locator("#booking-treatment-input").fill("Evaluación");
  await page.getByTestId("booking-treatment-option-tr-evaluacion").click();
  await expect(timeInput).toHaveValue("15:23");
  await expect(page.getByTestId("booking-duration")).toHaveCount(0);
  await expect(page.getByTestId("staff-booking-span")).toContainText("15:23–15:53");
  await page.getByTestId("booking-date").fill("2036-02-02");
  await expect(timeInput).toHaveValue("15:23");
  await expect(page.getByTestId("staff-booking-span")).toContainText("15:23–15:53");
  await page.getByTestId("booking-date").fill("2036-02-01");
  await expect(timeInput).toHaveValue("15:23");
  await fillPatient(page, "Paciente Borrador", "12.345.678-5", "borrador@demo.test", "+56 9 4444 6666");
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-error")).toContainText("ya no está disponible");
  await expect(booking).toBeVisible();
  await expect(timeInput).toHaveValue("15:23");
  await expect(page.locator("#booking-given-name")).toHaveValue("Paciente Borrador");
  await page.getByTestId("staff-booking-cancel").click();
  await expect(booking).toHaveCount(0);
});

test("patient record action prefills booking identity and keeps it unchanged", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await openAgenda(page, "professional");
  await page.getByTestId("nav-patients").click();
  await expect(page.getByTestId("patients-content")).toBeVisible();
  const row = page.getByTestId("patients-row").filter({ hasText: "Camila Muñoz" });
  await row.getByTestId("patients-open").click();
  await expect(page.getByTestId("patient-detail")).toBeVisible();
  await page.getByTestId("patient-book-appointment").click();
  const dialog = page.getByRole("dialog", { name: "Agendar hora" });
  await expect(dialog).toBeVisible();
  await expect(page.locator("#booking-given-name")).toHaveValue("Camila Muñoz");
  await expect(page.locator("#booking-given-name")).toBeDisabled();
  await expect(page.locator("#booking-rut")).toHaveValue("13579246-2");
  await expect(page.locator("#booking-email")).toHaveValue("camila.munoz@demo.test");
  await expect(page.locator("#booking-phone")).toHaveValue("+56 9 1111 0002");
  await expect(page.getByTestId("booking-programs")).toBeVisible();
  await expect(page.getByTestId("booking-program-prog-central-002-lumbar")).toBeVisible();
  await expect(page.getByTestId("booking-program-prog-central-002-resp")).toBeVisible();
  await expect(page.getByTestId("booking-date")).toHaveValue("2036-02-01");
  await chooseStaffTreatment(page);
  await expect(page.locator("#booking-variant")).toHaveValue("clinic");
  await page.getByTestId("staff-booking-time").fill("15:23");
  await expect(page.getByTestId("staff-booking-span")).toContainText("15:23–16:08");
  await page.getByTestId("booking-submit").click();
  await acceptAck(page, "Reserva confirmada");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("patient-contact-email-value")).toHaveText("camila.munoz@demo.test");
  await expect(page.getByTestId("patient-detail-name")).toHaveText("Camila Muñoz");
  await expect(page.getByTestId("patient-detail-status")).toHaveText("Verificado");
  await expect(page.getByTestId("patient-verified-summary")).toContainText("verificados");
});

test("administrator books eligible professionals with predictive patient, program and preserved record", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption("admin");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-agenda").click();
  await expect(page.getByTestId("staff-clinical-card")).toBeVisible();
  await page.getByTestId("staff-booking-open").click();
  const dialog = page.getByRole("dialog", { name: "Nueva reserva" });
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box?.width ?? 0).toBeGreaterThan(700);
  for (const id of ["booking-given-name", "booking-rut", "booking-email", "booking-phone"]) {
    await expect(page.locator("#" + id)).toBeVisible();
  }
  await expect(page.getByTestId("booking-programs")).toHaveCount(0);

  // Existing patient: keyboard selection by name fills all four fields.
  await page.locator("#booking-given-name").fill("Camila");
  await expect(page.getByTestId("booking-patient-option-pac-central-002")).toContainText("13579246-2");
  await page.locator("#booking-given-name").press("Enter");
  await expect(page.locator("#booking-given-name")).toHaveValue("Camila Muñoz");
  await expect(page.locator("#booking-rut")).toHaveValue("13579246-2");
  await expect(page.locator("#booking-email")).toHaveValue("camila.munoz@demo.test");
  await expect(page.locator("#booking-phone")).toHaveValue("+56 9 1111 0002");
  await expect(page.getByTestId("booking-programs")).toBeVisible();
  await expect(page.getByTestId("booking-program-none")).toBeChecked();
  await expect(page.getByTestId("booking-program-prog-central-002-lumbar")).toBeVisible();
  await expect(page.getByTestId("booking-program-prog-central-002-resp")).toBeVisible();
  await page.getByTestId("booking-program-prog-central-002-lumbar").check();

  // Editing the lookup value clears the linked patient and stale program.
  await page.locator("#booking-rut").fill("13579246");
  await expect(page.getByTestId("booking-programs")).toHaveCount(0);
  await expect(page.getByTestId("booking-patient-option-pac-central-002")).toBeVisible();
  await page.getByTestId("booking-patient-option-pac-central-002").click();
  await expect(page.getByTestId("booking-programs")).toBeVisible();
  await expect(page.getByTestId("booking-program-none")).toBeChecked();
  await page.getByTestId("booking-program-prog-central-002-lumbar").check();

  // Predictive professional/treatment with actual duration labels.
  await choosePredictive(page, "booking-professional", "Tomás", "pro-tomas");
  await chooseStaffTreatment(page);
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toContainText("Rehabilitación lumbar - 45 min");
  await expect(page.locator("#booking-variant")).toHaveValue("clinic");
  await page.locator("#booking-treatment-input").fill("Evaluación");
  await expect(page.getByTestId("booking-treatment-option-tr-evaluacion")).toContainText("30 min");
  await page.locator("#booking-treatment-input").press("Enter");
  await expect(page.getByTestId("booking-treatment-chip-tr-evaluacion")).toContainText("Evaluación inicial - 30 min");
  await expect(page.getByTestId("booking-duration")).toContainText("75 min");
  await page.getByTestId("booking-treatment-remove-tr-evaluacion").click();
  await expect(page.getByTestId("booking-treatment-chip-tr-evaluacion")).toHaveCount(0);
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toContainText("45 min");
  await expect(page.getByTestId("booking-duration")).toHaveCount(0);

  // Clicking a free calendar interval sets date and start; duration drives the end.
  await expect(page.getByTestId("booking-agenda")).toBeVisible();
  await page.getByTestId("booking-slot-2036-02-01T15:00").click();
  await expect(page.getByTestId("booking-date")).toHaveValue("2036-02-01");
  await expect(page.getByTestId("staff-booking-time")).toHaveValue("15:00");
  await expect(page.getByTestId("staff-booking-span")).toContainText("15:00–15:45");
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("operation-ack-message")).toContainText("Camila Muñoz");
  await expect(page.getByTestId("operation-ack-message")).toContainText("Programa Rehabilitación lumbar");
  await acceptAck(page);

  // Administrator books a second eligible professional for a new patient with home-only section.
  await page.getByTestId("staff-booking-open").click();
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("booking-programs")).toHaveCount(0);
  await fillPatient(page, "Paciente Nueva", "12.345.678-5", "nueva@demo.test", "+56 9 4444 7777");
  await chooseStaffTreatment(page);
  await choosePredictive(page, "booking-professional", "Valentina", "pro-valentina");
  await expect(page.locator("#booking-variant")).toHaveValue("clinic");
  await expect(page.getByTestId("booking-incompatibility")).toBeVisible();
  await expect(page.getByTestId("booking-home-fields")).toHaveCount(0);
  await page.locator("#booking-variant").selectOption("home");
  await expect(page.locator("#booking-variant")).toHaveValue("home");
  await expect(page.getByTestId("booking-incompatibility")).toHaveCount(0);
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toContainText("60 min");
  await expect(page.getByTestId("booking-duration")).toHaveCount(0);
  await expect(page.getByTestId("booking-home-fields")).toBeVisible();
  await expect(page.getByTestId("booking-home-fields")).toContainText("Información domiciliaria");
  await page.locator("#booking-address").fill("Av. Siempre Viva 123");
  await page.locator("#booking-sector").selectOption("sec-norte");
  await page.getByTestId("booking-coverage-confirm").check();
  await expect(page.getByTestId("booking-total")).toContainText("$50.000");
  await page.getByTestId("booking-slot-2036-02-01T10:00").click();
  await expect(page.getByTestId("staff-booking-time")).toHaveValue("10:00");
  await expect(page.getByTestId("staff-booking-span")).toContainText("10:00–11:00");
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toHaveCount(0);
  await acceptAck(page, "Paciente Nueva");

  // Treating professional, acting user and linked program are preserved; record and progress stay unchanged.
  await switchProfile(page, "professional");
  await expect(page.getByTestId("staff-appointment-cita-1")).toBeVisible();
  await page.getByTestId("staff-appointment-open-cita-1").click();
  const detail = page.getByTestId("staff-appointment-detail-cita-1");
  await expect(detail).toContainText("Tomás Pérez");
  await expect(page.getByTestId("staff-appointment-program-cita-1")).toContainText("Programa Rehabilitación lumbar");
  await openStaffHistory(page);
  await expect(page.getByTestId("staff-history")).toContainText("Reserva creada");
  await expect(page.getByTestId("staff-history")).toContainText("Camila Rojas");
  await expect(page.getByTestId("staff-history")).toContainText("Administrador/a");
  await closeDetailDialog(page);
  await page.getByTestId("nav-patients").click();
  await page.locator("#patients-search").fill("Camila Muñoz");
  const row = page.getByTestId("patients-row").filter({ hasText: "Camila Muñoz" });
  await row.getByTestId("patients-open").click();
  await expect(page.getByTestId("patient-contact-email-value")).toHaveText("camila.munoz@demo.test");
  await page.getByTestId("nav-programs").click();
  await page.locator("#programs-patient-search").fill("Camila Muñoz");
  await page
    .getByTestId("programs-patient-row")
    .filter({ hasText: "Camila Muñoz" })
    .getByTestId("programs-patient-open")
    .click();
  await expect(page.getByTestId("program-card-counts-prog-central-002-lumbar")).toContainText(
    "4 completadas · 2 restantes · 6 planificadas",
  );

  await switchProfile(page, "dual");
  await expect(page.getByTestId("staff-appointments")).toContainText("Paciente Nueva");
});

test("internal booking shows modality durations, strict copy and responsive modal", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption("admin");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-services").click();
  const treatment = page.getByTestId("service-row").filter({ hasText: "Rehabilitación lumbar" });
  await treatment.getByTestId("svc-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar tratamiento" })).toBeVisible();
  await page.locator("#svc-clinic-duration").fill("50");
  const homeAssign = page.locator("#svc-assign-home-input");
  await homeAssign.fill("Tomás");
  await expect(page.getByTestId("svc-assign-home-option-pro-tomas")).toBeVisible();
  await page.getByTestId("svc-assign-home-option-pro-tomas").click();
  await expect(page.getByTestId("svc-assign-home-chip-pro-tomas")).toBeVisible();
  await page.getByTestId("svc-save").click();
  await acceptAck(page, "actualizado");
  await expect(treatment.getByTestId("service-clinic-state")).toContainText("50 min");

  await switchProfile(page, "professional");
  await page.getByTestId("staff-booking-open").click();
  const dialog = page.getByRole("dialog", { name: "Nueva reserva" });
  await expect(dialog).toBeVisible();
  await chooseStaffTreatment(page);
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toContainText(
    "Consulta 50 min / Domicilio 60 min",
  );
  await expect(page.getByTestId("booking-duration")).toHaveCount(0);
  await expect(page.getByTestId("booking-home-fields")).toHaveCount(0);
  const copy = await page.getByTestId("booking-form").innerText();
  for (const phrase of ABSENT_BOOKING_COPY) {
    expect(copy).not.toContain(phrase);
  }

  // Booking calendar shows redacted occupied/blocked states and precise partial hours.
  await expect(page.locator('[data-testid="booking-agenda-date"]')).toHaveCount(0);
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.getByTestId("booking-agenda-next").click();
  await expect(page.getByTestId("booking-date")).toHaveValue("2036-02-01");
  await page.getByTestId("booking-agenda-today").click();
  await expect(page.getByTestId("booking-date")).toHaveValue("2036-02-01");
  await page.getByTestId("booking-date").fill("2036-01-31");
  const occupied = page.getByTestId("booking-agenda-detail-consultation");
  await expect(occupied).toContainText("Ocupado");
  await expect(occupied).not.toContainText("Camila");
  const blocked = page.getByTestId("booking-agenda-detail-break");
  await expect(blocked).toContainText("No disponible");
  await expect(blocked).not.toContainText("Pausa");
  await page.getByTestId("booking-free-2036-01-31T10:45").click();
  await expect(page.getByTestId("staff-booking-time")).toHaveValue("10:45");
  await expect(page.getByTestId("booking-date")).toHaveValue("2036-01-31");
  await page.getByTestId("booking-date").fill("2036-02-01");

  await page.locator("#booking-variant").selectOption("clinic");
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toContainText(
    "Rehabilitación lumbar - 50 min",
  );
  await expect(page.getByTestId("booking-duration")).toHaveCount(0);
  await expect(page.getByTestId("booking-home-fields")).toHaveCount(0);
  await page.getByTestId("staff-booking-time").fill("15:20");
  await expect(page.getByTestId("staff-booking-span")).toContainText("15:20–16:10");

  await page.locator("#booking-variant").selectOption("home");
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toContainText(
    "Rehabilitación lumbar - 60 min",
  );
  await expect(page.getByTestId("booking-duration")).toHaveCount(0);
  await expect(page.getByTestId("booking-home-fields")).toBeVisible();
  await expect(page.getByTestId("staff-booking-span")).toContainText("15:20–16:20");
  await page.locator("#booking-variant").selectOption("clinic");
  await expect(page.getByTestId("booking-home-fields")).toHaveCount(0);
  await expect(page.getByTestId("staff-booking-span")).toContainText("15:20–16:10");

  await page.getByTestId("booking-treatment-remove-tr-lumbar").click();
  await choosePredictive(page, "booking-treatment", "Evaluación", "tr-evaluacion");
  await expect(page.locator("#booking-variant")).toHaveValue("clinic");
  await expect(page.locator('#booking-variant option[value="home"]')).toHaveCount(0);
  await expect(page.getByTestId("booking-treatment-chip-tr-evaluacion")).toContainText(
    "Evaluación inicial - 30 min",
  );
  await expect(page.getByTestId("booking-duration")).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(dialog).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByTestId("staff-booking-cancel").click();
  await expect(dialog).toHaveCount(0);

  // Default-sized modal remains unchanged outside the wide booking modal.
  await page.getByTestId("block-mode").click();
  await page.getByTestId("slot-2036-02-01T09:00").click();
  const blockDialog = page.getByRole("dialog", { name: "Bloquear período" });
  await expect(blockDialog).toBeVisible();
  const blockBox = await blockDialog.boundingBox();
  expect(blockBox?.width ?? 0).toBeLessThan(500);
  await page.getByRole("button", { name: "Cancelar" }).click();
});

test("internal booking keeps professional scope and excludes inactive or deleted professionals", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption("admin");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-team").click();
  await page.getByTestId("team-create").click();
  await expect(page.getByRole("dialog", { name: "Nuevo profesional" })).toBeVisible();
  await page.locator("#team-name").fill("Borrador Booking");
  await page.locator("#team-email").fill("borrador.booking@demo.test");
  await page.getByTestId("team-save").click();
  await acceptAck(page, "creado");

  await page.getByTestId("nav-agenda").click();
  await page.getByTestId("staff-booking-open").click();
  const dialog = page.getByRole("dialog", { name: "Nueva reserva" });
  await expect(dialog).toBeVisible();
  await page.locator("#booking-given-name").fill("Valentina Cruz");
  await expect(page.getByTestId("booking-patient-option-pac-central-006")).toBeVisible();
  await page.getByTestId("booking-patient-option-pac-central-006").click();
  await expect(page.getByTestId("booking-programs")).toBeVisible();
  await expect(page.getByTestId("booking-program-prog-central-006-cervical")).toHaveCount(0);
  await expect(page.getByTestId("booking-program-none")).toBeChecked();
  await page.locator("#booking-given-name").fill("");
  await page.locator("#booking-professional-input").fill("Borrador");
  await expect(page.getByTestId("booking-professional-option-pro-custom-1")).toBeVisible();
  await page.getByTestId("staff-booking-cancel").click();
  await expect(dialog).toHaveCount(0);

  await page.getByTestId("nav-team").click();
  const created = page.getByTestId("team-row").filter({ hasText: "Borrador Booking" });
  await created.getByTestId("team-delete").click();
  await page.getByTestId("team-confirm").click();
  await acceptAck(page, "papelera");
  await expect(page.getByTestId("team-row").filter({ hasText: "Borrador Booking" })).toHaveCount(0);

  await page.getByTestId("nav-agenda").click();
  await page.getByTestId("staff-booking-open").click();
  await expect(dialog).toBeVisible();
  await page.locator("#booking-professional-input").fill("Borrador");
  await expect(page.getByTestId("booking-professional-option-pro-custom-1")).toHaveCount(0);
  await expect(page.getByTestId("booking-professional-empty")).toBeVisible();
  await page.locator("#booking-professional-input").fill("Paula");
  await expect(page.getByTestId("booking-professional-empty")).toBeVisible();
  await page.getByTestId("staff-booking-cancel").click();
  await expect(dialog).toHaveCount(0);

  // Calendar entry preselects the selected professional agenda, date and start.
  await selectProfessional(page, "Tomás", "tomas");
  await page.getByTestId("slot-2036-02-01T09:00").click();
  await page.getByTestId("slot-popover-book").click();
  await expect(dialog).toBeVisible();
  await chooseStaffTreatment(page);
  await expect(page.getByTestId("booking-professional-chip-pro-tomas")).toBeVisible();
  await expect(page.getByTestId("booking-date")).toHaveValue("2036-02-01");
  await expect(page.getByTestId("staff-booking-time")).toHaveValue("09:00");
  await expect(page.getByTestId("staff-booking-span")).toContainText("09:00–09:45");
  await page.getByTestId("staff-booking-cancel").click();
  await expect(dialog).toHaveCount(0);

  // Professional cannot select another professional in the same practice.
  await switchProfile(page, "professional");
  await page.getByTestId("staff-booking-open").click();
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("booking-professional-chip-pro-tomas")).toBeVisible();
  await page.locator("#booking-professional-input").fill("Valentina");
  await expect(page.getByTestId("booking-professional-option-pro-valentina")).toHaveCount(0);
  await expect(page.getByTestId("booking-professional-empty")).toBeVisible();
  await page.getByTestId("staff-booking-cancel").click();
  await expect(dialog).toHaveCount(0);

  // Another practice sees only its own active professional.
  await switchProfile(page, "second_practice");
  await page.getByTestId("staff-booking-open").click();
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("booking-professional-chip-pro-ignacio")).toBeVisible();
  await page.locator("#booking-professional-input").fill("Tomás");
  await expect(page.getByTestId("booking-professional-option-pro-tomas")).toHaveCount(0);
  await expect(page.getByTestId("booking-professional-empty")).toBeVisible();
  await page.getByTestId("staff-booking-cancel").click();
  await expect(dialog).toHaveCount(0);
});

test("staff books multiple treatments with summed interval, collapsed breakdown and preserved snapshot", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await openAgenda(page, "professional");
  await page.getByTestId("staff-booking-open").click();
  const dialog = page.getByRole("dialog", { name: "Nueva reserva" });
  await expect(dialog).toBeVisible();
  await chooseStaffTreatment(page);
  await expect(page.getByTestId("booking-total")).toHaveText("$30.000");
  await expect(page.getByTestId("booking-breakdown-toggle")).toContainText("Ver desglose");
  await expect(page.getByTestId("booking-breakdown-content")).toBeHidden();
  await expect(page.getByTestId("booking-duration")).toHaveCount(0);

  const treatmentInput = page.locator("#booking-treatment-input");
  await treatmentInput.fill("Evaluación");
  await expect(page.getByTestId("booking-treatment-option-tr-evaluacion")).toContainText("30 min");
  await page.getByTestId("booking-treatment-option-tr-evaluacion").click();
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toBeVisible();
  await expect(page.getByTestId("booking-treatment-chip-tr-evaluacion")).toContainText("30 min");
  await expect(page.getByTestId("booking-duration")).toContainText("75 min");
  await expect(page.getByTestId("booking-total")).toHaveText("$50.000");

  // Duplicate treatment ids are excluded from suggestions.
  await treatmentInput.fill("lumbar");
  await expect(page.getByTestId("booking-treatment-option-tr-lumbar")).toHaveCount(0);
  await treatmentInput.fill("");

  await page.getByTestId("booking-breakdown-toggle").click();
  await expect(page.getByTestId("booking-breakdown-toggle")).toContainText("Ocultar desglose");
  await expect(page.getByTestId("booking-breakdown-content")).toBeVisible();
  const lumbarRow = page.getByTestId("booking-breakdown-item-tr-lumbar");
  await expect(lumbarRow).toContainText("45 min");
  await expect(lumbarRow).toContainText("$30.000");
  const evalRow = page.getByTestId("booking-breakdown-item-tr-evaluacion");
  await expect(evalRow).toContainText("30 min");
  await expect(evalRow).toContainText("$20.000");

  // Collapsed state still recomputes live totals while preserving selections.
  await page.getByTestId("booking-breakdown-toggle").click();
  await expect(page.getByTestId("booking-breakdown-content")).toBeHidden();
  await page.getByTestId("booking-treatment-remove-tr-evaluacion").click();
  await expect(page.getByTestId("booking-total")).toHaveText("$30.000");
  await expect(page.getByTestId("booking-duration")).toHaveCount(0);
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toContainText("45 min");
  await page.getByTestId("booking-treatment-remove-tr-lumbar").click();
  await expect(page.getByTestId("booking-quote")).toHaveCount(0);
  await expect(page.getByTestId("booking-duration")).toHaveCount(0);
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-error")).toContainText("al menos un tratamiento");
  await treatmentInput.fill("lumbar");
  await page.getByTestId("booking-treatment-option-tr-lumbar").click();
  await treatmentInput.fill("Evaluación");
  await page.getByTestId("booking-treatment-option-tr-evaluacion").click();
  await expect(page.getByTestId("booking-total")).toHaveText("$50.000");
  await expect(page.getByTestId("booking-duration")).toContainText("75 min");

  await page.getByTestId("booking-slot-2036-02-01T15:00").click();
  await expect(page.getByTestId("staff-booking-time")).toHaveValue("15:00");
  await expect(page.getByTestId("staff-booking-span")).toContainText("15:00–16:15");
  await fillPatient(page, "Paciente Multi", "12.345.678-5", "multi@demo.test", "+56 9 4444 8888");
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toHaveCount(0);
  await acceptAck(page, "Paciente Multi");
  const multiEvent = await page.getByTestId("agenda-detail-cita-1").boundingBox();
  expect(multiEvent?.height ?? 0).toBeGreaterThan(75);
  expect(multiEvent?.height ?? 0).toBeLessThan(95);

  await page.getByTestId("staff-appointment-open-cita-1").click();
  const detail = page.getByTestId("staff-appointment-detail-cita-1");
  await expect(page.getByTestId("staff-appointment-total-cita-1")).toHaveText("$50.000");
  const detailToggle = page.getByTestId("staff-cita-1-breakdown-toggle");
  await expect(detailToggle).toContainText("Ver desglose");
  await expect(page.getByTestId("staff-cita-1-breakdown-content")).toBeHidden();
  await detailToggle.click();
  await expect(page.getByTestId("staff-cita-1-breakdown-content")).toBeVisible();
  await expect(page.getByTestId("staff-cita-1-breakdown-item-tr-lumbar")).toContainText("45 min");
  await expect(page.getByTestId("staff-cita-1-breakdown-item-tr-lumbar")).toContainText("$30.000");
  await expect(page.getByTestId("staff-cita-1-breakdown-item-tr-evaluacion")).toContainText("30 min");
  await expect(page.getByTestId("staff-cita-1-breakdown-item-tr-evaluacion")).toContainText("$20.000");
  await closeDetailDialog(page);

  // Snapshot stays unchanged after catalog changes and ordinary reschedule success/failure.
  await switchProfile(page, "admin");
  await page.getByTestId("nav-services").click();
  const lumbarService = page.getByTestId("service-row").filter({ hasText: "Rehabilitación lumbar" });
  await lumbarService.getByTestId("svc-edit").click();
  await page.locator("#svc-clinic-price").fill("$35.000");
  await page.locator("#svc-clinic-price").blur();
  await page.getByTestId("svc-save").click();
  await acceptAck(page, "actualizado");
  await expect(lumbarService.getByTestId("service-clinic-state")).toContainText("$35.000");

  await switchProfile(page, "professional");
  await page.getByTestId("staff-appointment-open-cita-1").click();
  await expect(page.getByTestId("staff-appointment-total-cita-1")).toHaveText("$50.000");
  await page.getByTestId("staff-action-reschedule-cita-1").click();
  await page.getByTestId("staff-reschedule-date").fill("2036-02-02");
  await page.getByTestId("staff-reschedule-slot-2036-02-02T09:00").click();
  await page.getByTestId("staff-reschedule-submit").click();
  await acceptAck(page, "reprogramada");
  await expect(page.getByTestId("staff-appointment-total-cita-1")).toHaveText("$50.000");
  await expect(page.getByTestId("staff-cita-1-breakdown-content")).toContainText("$30.000");

  await page.getByTestId("staff-action-reschedule-cita-1").click();
  await expect(page.getByTestId("staff-reschedule-panel")).toBeVisible();
  await expect(page.getByTestId("staff-reschedule-date")).toHaveValue("2036-02-02");
  await expect(page.getByTestId("staff-reschedule-search")).toHaveCount(0);
  await expect(page.getByTestId("staff-reschedule-slots-pager")).toHaveCount(0);
  await expect(page.getByTestId("staff-reschedule-slot-2036-02-02T09:00")).toHaveCount(0);
  await page.getByTestId("staff-reschedule-date").fill("2036-02-03");
  await page.getByTestId("staff-reschedule-slot-2036-02-03T09:00").click();
  await page.getByTestId("staff-reschedule-conflict").check();
  await page.getByTestId("staff-reschedule-submit").click();
  await expect(page.getByTestId("staff-reschedule-error")).toContainText(
    "La reserva original se mantiene",
  );
  await page.getByTestId("staff-reschedule-cancel").click();
  await expect(page.getByTestId("staff-appointment-total-cita-1")).toHaveText("$50.000");
  await expect(page.getByTestId("staff-cita-1-breakdown-item-tr-lumbar")).toContainText("$30.000");
});

test("multi-treatment overlap checks the whole summed interval and preserves draft on conflict", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await openAgenda(page, "professional");
  await page.getByTestId("staff-booking-open").click();
  const dialog = page.getByRole("dialog", { name: "Nueva reserva" });
  await chooseStaffTreatment(page);
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.getByTestId("staff-booking-time").fill("15:50");
  await expect(page.getByTestId("staff-booking-span")).toContainText("15:50–16:35");
  await fillPatient(page, "Primera Cita", "12.345.678-5", "primera@demo.test", "+56 9 4444 1111");
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toHaveCount(0);
  await acceptAck(page, "Primera Cita");

  await page.getByTestId("staff-booking-open").click();
  await expect(dialog).toBeVisible();
  const treatmentInput = page.locator("#booking-treatment-input");
  await chooseStaffTreatment(page);
  await treatmentInput.fill("Evaluación");
  await page.getByTestId("booking-treatment-option-tr-evaluacion").click();
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.getByTestId("staff-booking-time").fill("15:00");
  await expect(page.getByTestId("staff-booking-span")).toContainText("15:00–16:15");
  await fillPatient(page, "Segunda Cita", "12.345.678-5", "segunda@demo.test", "+56 9 4444 2222");
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-error")).toContainText("ya no está disponible");
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("staff-booking-time")).toHaveValue("15:00");
  await expect(page.getByTestId("booking-treatment-chip-tr-evaluacion")).toBeVisible();
  await expect(page.locator("#booking-given-name")).toHaveValue("Segunda Cita");
  await page.getByTestId("staff-booking-cancel").click();
});

test("public booking supports multiple treatments, one home fee and collapsed breakdown", async ({ page }) => {
  test.setTimeout(60_000);
  page.setDefaultTimeout(10_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await openPublicBooking(page);
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toHaveCount(0);
  await expect(page.getByTestId("booking-professional-chip-pro-camila")).toHaveCount(0);
  await expect(page.getByTestId("booking-date")).toHaveCount(0);
  await expect(page.getByTestId("booking-submit")).toHaveCount(0);

  await selectPublicTreatment(page, "lumbar", "tr-lumbar");
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toContainText(
    "Rehabilitación lumbar",
  );
  await selectPublicVariant(page, "clinic");
  await expect(page.getByTestId("booking-professional-chip-pro-camila")).toHaveCount(0);
  await selectPublicProfessional(page, "Camila", "pro-camila");
  await expect(page.getByTestId("booking-total")).toHaveText("$30.000");
  await expect(page.getByTestId("booking-breakdown-toggle")).toContainText("Ver desglose");
  await expect(page.getByTestId("booking-breakdown-content")).toBeHidden();
  await expect(page.getByTestId("booking-programs")).toHaveCount(0);

  const treatmentInput = page.locator("#booking-treatment-input");
  await treatmentInput.fill("deportiva");
  await expect(page.getByTestId("booking-treatment-option-tr-deportiva")).toContainText("40 min");
  await page.getByTestId("booking-treatment-option-tr-deportiva").click();
  await expect(page.getByTestId("booking-treatment-chip-tr-deportiva")).toBeVisible();
  // Incompatible professional is preserved; user resolves explicitly.
  await expect(page.getByTestId("booking-professional-chip-pro-camila")).toBeVisible();
  await expect(page.getByTestId("booking-incompatibility")).toBeVisible();
  await expect(page.getByTestId("booking-quote")).toHaveCount(0);
  await selectPublicProfessional(page, "Tomás", "pro-tomas");
  await expect(page.getByTestId("booking-incompatibility")).toHaveCount(0);
  await expect(page.getByTestId("booking-duration")).toContainText("85 min");
  await expect(page.getByTestId("booking-total")).toHaveText("$65.000");
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await page.locator("#booking-given-name").fill("Ana Catálogo");
  await treatmentInput.fill("lumbar");
  await expect(page.getByTestId("booking-treatment-option-tr-lumbar")).toHaveCount(0);
  await treatmentInput.fill("");
  await treatmentInput.press("Escape");

  await selectPublicVariant(page, "home");
  await expect(page.getByTestId("booking-professional-chip-pro-tomas")).toBeVisible();
  await expect(page.getByTestId("booking-incompatibility")).toBeVisible();
  await expect(page.getByTestId("booking-date")).toHaveCount(0);
  await expect(page.getByTestId("booking-slots")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent")).toHaveCount(0);
  await expect(page.getByTestId("booking-submit")).toHaveCount(0);
  await selectPublicProfessional(page, "Valentina", "pro-valentina");
  await expect(page.getByTestId("booking-home-fields")).toBeVisible();
  await expect(page.getByTestId("booking-date")).toHaveValue("2036-02-01");
  await expect(page.getByTestId("booking-slot-2036-02-01T09:00")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.getByTestId("booking-consent")).toHaveCount(0);
  await expect(page.getByTestId("booking-duration")).toContainText("120 min");
  await page.locator("#booking-address").fill("Av. Siempre Viva 123");
  await page.locator("#booking-sector").selectOption("sec-norte");
  await page.getByTestId("booking-coverage-confirm").check();
  await expect(page.getByTestId("booking-total")).toHaveText("$100.000");
  await page.getByTestId("booking-breakdown-toggle").click();
  await expect(page.getByTestId("booking-breakdown-content")).toBeVisible();
  await expect(page.getByTestId("booking-breakdown-item-tr-lumbar")).toContainText("60 min");
  await expect(page.getByTestId("booking-breakdown-item-tr-lumbar")).toContainText("$45.000");
  await expect(page.getByTestId("booking-breakdown-item-tr-deportiva")).toContainText("60 min");
  await expect(page.getByTestId("booking-breakdown-item-tr-deportiva")).toContainText("$50.000");
  await expect(page.getByTestId("booking-breakdown-content")).toContainText("$5.000");
  await expect(page.getByTestId("booking-breakdown-content")).not.toContainText("Total");
  await expect(page.getByTestId("booking-base")).toHaveText("$95.000");
  await expect(page.getByTestId("booking-surcharge")).toHaveText("$5.000");
  await expect(page.getByTestId("booking-breakdown-content")).toContainText("Recargo");

  // Configured public start interval applies to the summed duration; all daily starts are visible.
  await page.getByTestId("booking-date").fill("2036-02-01");
  await expect(page.getByTestId("booking-slot-2036-02-01T08:00")).toBeVisible();
  await expect(page.getByTestId("booking-slot-2036-02-01T16:00")).toBeVisible();
  await expect(page.getByTestId("booking-slot-2036-02-01T16:15")).toHaveCount(0);
  await expect(page.getByTestId("booking-slot-search")).toHaveCount(0);
  await expect(page.getByTestId("booking-slots-next")).toHaveCount(0);
  await expect(page.getByTestId("booking-slot-2036-02-01T09:00")).toBeVisible();
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await expect(page.locator("#booking-given-name")).toHaveValue("Ana Catálogo");
  await fillPatient(page, "Ana Multi", "12.345.678-5", "ana.multi@demo.test", "+56 9 1234 5678");
  await page.getByTestId("booking-submit").click();
  await completePublicBookingConsent(page);
  await expect(page.getByTestId("booking-confirmation")).toBeVisible();
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText(
    "Rehabilitación lumbar + Kinesiología deportiva",
  );
  await expect(page.getByTestId("confirmation-breakdown-toggle")).toContainText("Ver desglose");
  await expect(page.getByTestId("confirmation-breakdown-content")).toBeHidden();
  await expect(page.getByTestId("confirmation-breakdown-total")).toHaveText("$100.000");
  await page.getByTestId("confirmation-breakdown-toggle").click();
  await expect(page.getByTestId("confirmation-breakdown-item-tr-lumbar")).toContainText("$45.000");
  await expect(page.getByTestId("confirmation-breakdown-item-tr-deportiva")).toContainText("$50.000");

  await expect(page.getByTestId("booking-manage")).toHaveCount(0);
  await expect(page.getByTestId("booking-token")).toHaveCount(0);
  await openManageFromLanding(page);
  await expect(page.getByTestId("manage-total")).toHaveText("$100.000");
  await expect(page.getByTestId("manage-summary")).toContainText(
    "Rehabilitación lumbar + Kinesiología deportiva",
  );
  await expect(page.getByTestId("manage-breakdown-toggle")).toContainText("Ver desglose");
  await expect(page.getByTestId("manage-breakdown-content")).toBeHidden();
  await expect(page.getByTestId("manage-breakdown-toggle")).toBeVisible();
  await page.getByTestId("manage-breakdown-toggle").click();
  await expect(page.getByTestId("manage-breakdown-item-tr-lumbar")).toContainText("$45.000");
  await expect(page.getByTestId("manage-breakdown-item-tr-deportiva")).toContainText("$50.000");
  await expect(page.getByTestId("manage-breakdown-content")).toContainText("$5.000");
  await expect(page.getByTestId("manage-summary")).not.toContainText("Motivo");
});

test("multi-treatment home booking without configured sectors applies no surcharge", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption("admin");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-services").click();
  await page.getByTestId("coverage-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar cobertura a domicilio" })).toBeVisible();
  await page.getByTestId("svc-sector-remove-0").click();
  if (await page.getByTestId("svc-sector-remove-0").count()) {
    await page.getByTestId("svc-sector-remove-0").click();
  }
  await page.getByTestId("coverage-save").click();
  await acceptAck(page, "Cobertura a domicilio guardada");
  await page.getByTestId("mode-public").click();
  await enterGuestBooking(page);
  await expect(page.getByTestId("booking-form")).toBeVisible();
  await selectPublicTreatment(page, "lumbar", "tr-lumbar");
  await selectPublicTreatment(page, "deportiva", "tr-deportiva");
  await selectPublicVariant(page, "home");
  await expect(page.getByTestId("booking-professional-chip-pro-valentina")).toBeVisible();
  await expect(page.getByTestId("booking-home-fields")).toBeVisible();
  await expect(page.getByTestId("booking-flat-note")).toHaveCount(0);
  await expect(page.getByText("Sin recargos por sector")).toHaveCount(0);
  await page.locator("#booking-address").fill("Av. Siempre Viva 123");
  await page.getByTestId("booking-coverage-confirm").check();
  await expect(page.getByTestId("booking-total")).toHaveText("$95.000");
  await page.getByTestId("booking-breakdown-toggle").click();
  await expect(page.getByTestId("booking-surcharge")).toHaveText("$0");
  await expect(page.getByTestId("booking-base")).toHaveText("$95.000");
});

test("administrator edits colleague booking, sets negotiated prices and preserves history and public view", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption("admin");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-agenda").click();
  await page.getByTestId("staff-booking-open").click();
  const dialog = page.getByRole("dialog", { name: "Nueva reserva" });
  await expect(dialog).toBeVisible();
  await page.locator("#booking-given-name").fill("Camila");
  await expect(page.getByTestId("booking-patient-option-pac-central-002")).toBeVisible();
  await page.locator("#booking-given-name").press("Enter");
  await expect(page.getByTestId("booking-programs")).toBeVisible();
  await expect(page.getByTestId("booking-program-prog-central-002-lumbar")).toBeVisible();
  await page.getByTestId("booking-program-prog-central-002-lumbar").check();
  await chooseStaffTreatment(page);
  await choosePredictive(page, "booking-professional", "Tomás", "pro-tomas");
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("operation-ack-message")).toContainText("Programa Rehabilitación lumbar");
  await expect(page.getByTestId("operation-ack-message")).toContainText("Camila Muñoz");
  await acceptAck(page);

  await switchProfile(page, "professional");
  await page.getByTestId("staff-appointment-open-cita-1").click();
  await expect(page.getByTestId("staff-appointment-token-cita-1")).toHaveCount(0);
  await closeDetailDialog(page);

  await switchProfile(page, "admin");
  await selectProfessional(page, "Tomás", "tomas");
  await page.getByTestId("agenda-detail-cita-1").click();
  await expect(page.getByTestId("event-edit-appointment")).toBeVisible();
  await page.getByTestId("event-edit-appointment").click();
  const editDialog = page.getByRole("dialog", { name: "Editar reserva" });
  await expect(editDialog).toBeVisible();
  await expect(page.locator("#booking-given-name")).toHaveValue("Camila Muñoz");
  await expect(page.locator("#booking-given-name")).toBeDisabled();
  await expect(page.getByTestId("booking-professional-chip-pro-tomas")).toBeVisible();
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toContainText("45 min");
  await expect(page.getByTestId("booking-date")).toHaveValue("2036-02-01");
  await expect(page.getByTestId("staff-booking-time")).toHaveValue("09:00");
  await expect(page.getByTestId("booking-program-prog-central-002-lumbar")).toBeChecked();
  await expect(page.getByTestId("booking-total")).toHaveText("$30.000");
  await expect(page.getByTestId("booking-breakdown-content")).toBeHidden();
  await page.getByTestId("booking-breakdown-toggle").click();
  await expect(page.getByTestId("booking-price-tr-lumbar")).toHaveValue("$30.000");
  await expect(page.locator("#booking-price-reason")).toBeVisible();

  // Hidden invalid price field expands and receives focus on submit.
  await page.getByTestId("booking-price-tr-lumbar").fill("abc");
  await expect(page.getByTestId("booking-price-tr-lumbar-error")).toBeVisible();
  await page.getByTestId("booking-breakdown-toggle").click();
  await expect(page.getByTestId("booking-breakdown-content")).toBeHidden();
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-breakdown-content")).toBeVisible();
  await expect(page.getByTestId("booking-price-tr-lumbar")).toBeFocused();
  await expect(page.getByTestId("booking-error")).toContainText("Corrige los precios acordados");

  await page.getByTestId("booking-price-tr-lumbar").fill("$25.000");
  await page.getByTestId("booking-price-tr-lumbar").blur();
  await page.locator("#booking-treatment-input").fill("Evaluación");
  await expect(page.getByTestId("booking-treatment-option-tr-evaluacion")).toContainText("30 min");
  await page.getByTestId("booking-treatment-option-tr-evaluacion").click();
  await expect(page.getByTestId("booking-price-tr-evaluacion")).toHaveValue("$20.000");
  await expect(page.getByTestId("booking-total")).toHaveText("$45.000");
  await page.getByTestId("booking-price-tr-evaluacion").fill("$18.000");
  await page.getByTestId("booking-price-tr-evaluacion").blur();
  await expect(page.getByTestId("booking-total")).toHaveText("$43.000");
  await expect(page.getByTestId("booking-total-change")).toContainText("$30.000");
  await expect(page.getByTestId("booking-total-change")).toContainText("$43.000");

  // Required reason reveals the collapsed breakdown and focuses it.
  await page.getByTestId("booking-breakdown-toggle").click();
  await expect(page.getByTestId("booking-breakdown-content")).toBeHidden();
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-breakdown-content")).toBeVisible();
  await expect(page.locator("#booking-price-reason")).toBeFocused();
  await expect(page.getByTestId("booking-error")).toContainText("motivo del precio acordado");
  await page.locator("#booking-price-reason").fill("Convenio prepago");
  await page.getByTestId("booking-program-prog-central-002-resp").check();
  await page.getByTestId("booking-slot-2036-02-01T10:00").click();
  await expect(page.getByTestId("staff-booking-time")).toHaveValue("10:00");
  await expect(page.getByTestId("staff-booking-span")).toContainText("10:00–11:15");
  await page.getByTestId("booking-breakdown-toggle").click();
  await expect(page.getByTestId("booking-total")).toHaveText("$43.000");
  await page.getByTestId("booking-submit").click();
  await expect(editDialog).toHaveCount(0);
  await acceptAck(page, "Reserva actualizada");

  // Store unchanged on reschedule, catalog untouched, public view shows current total without reason.
  await switchProfile(page, "professional");
  await expect(page.getByTestId("staff-appointment-cita-1")).toContainText("10:00");
  await page.getByTestId("staff-appointment-open-cita-1").click();
  await expect(page.getByTestId("staff-appointment-token-cita-1")).toHaveCount(0);
  await expect(page.getByTestId("staff-appointment-treatments-cita-1")).toContainText(
    "Rehabilitación lumbar + Evaluación inicial",
  );
  await expect(page.getByTestId("staff-appointment-detail-cita-1")).toContainText("75 min");
  await expect(page.getByTestId("staff-appointment-program-cita-1")).toContainText(
    "Programa Rehabilitación respiratoria",
  );
  await expect(page.getByTestId("staff-appointment-total-cita-1")).toHaveText("$43.000");
  await expect(page.getByTestId("staff-appointment-detail-cita-1")).not.toContainText(
    "Convenio prepago",
  );
  const detailToggle = page.getByTestId("staff-cita-1-breakdown-toggle");
  await detailToggle.click();
  const staffBreakdown = page.getByTestId("staff-cita-1-breakdown-content");
  await expect(staffBreakdown).toBeVisible();
  await expect(staffBreakdown).not.toContainText("Convenio prepago");
  await expect(staffBreakdown).not.toContainText("Camila Rojas");
  await expect(page.getByTestId("staff-cita-1-breakdown-item-tr-lumbar")).toContainText("Descuento");
  await expect(page.getByTestId("staff-cita-1-breakdown-item-tr-lumbar")).toContainText("$25.000");
  await expect(page.getByTestId("staff-cita-1-breakdown-item-tr-evaluacion")).toContainText(
    "$18.000",
  );
  await openStaffHistory(page);
  await expect(page.getByTestId("staff-history")).toContainText("Reserva editada");
  await expect(page.getByTestId("staff-history")).toContainText("Camila Rojas");
  await expect(page.getByTestId("staff-history")).toContainText("Administrador/a");
  await expect(page.getByTestId("staff-history")).toContainText("Total $30.000 → $43.000");
  await page.getByTestId("staff-action-reschedule-cita-1").click();
  await page.getByTestId("staff-reschedule-date").fill("2036-02-02");
  await page.getByTestId("staff-reschedule-slot-2036-02-02T09:00").click();
  await page.getByTestId("staff-reschedule-submit").click();
  await acceptAck(page, "reprogramada");
  await expect(page.getByTestId("staff-appointment-total-cita-1")).toHaveText("$43.000");
  await expect(page.getByTestId("staff-cita-1-breakdown-item-tr-lumbar")).toContainText("$25.000");
  await closeDetailDialog(page);

  await switchProfile(page, "admin");
  await page.getByTestId("nav-services").click();
  const lumbarService = page.getByTestId("service-row").filter({ hasText: "Rehabilitación lumbar" });
  const evalService = page.getByTestId("service-row").filter({ hasText: "Evaluación inicial" });
  await expect(lumbarService.getByTestId("service-clinic-state")).toContainText("$30.000");
  await expect(evalService.getByTestId("service-clinic-state")).toContainText("$20.000");

  await page.getByTestId("mode-public").click();
  await expect(page.getByTestId("public-practice-name")).toBeVisible();
  await expect(page.getByTestId("manage-booking-button")).toHaveCount(0);
  await expect(page.getByTestId("manage-token-input")).toHaveCount(0);
  await expect(page.getByTestId("returning-booking-button")).toHaveCount(0);
  // Staff booking detail keeps no raw patient management code or internal reason.
  await page.getByTestId("mode-intranet").click();
  await page.getByTestId("nav-agenda").click();
  await selectProfessional(page, "Tomás", "tomas");
  await page.getByTestId("agenda-date").fill("2036-02-02");
  await page.getByTestId("agenda-view-day").click();
  await page.getByTestId("agenda-detail-cita-1").click();
  const adminEventModal = page.getByTestId("agenda-event-modal");
  await expect(adminEventModal).toBeVisible();
  await expect(page.getByTestId("event-modal-token")).toHaveCount(0);
  await page.getByTestId("event-cita-1-breakdown-toggle").click();
  const adminBreakdown = page.getByTestId("event-cita-1-breakdown-content");
  await expect(adminBreakdown).toBeVisible();
  await expect(adminBreakdown).toContainText("Convenio prepago");
  await expect(adminBreakdown).toContainText("Camila Rojas");
  await expect(adminBreakdown).toContainText("$25.000");
});

test("crafted agreed-price overrides are denied for public and professional bookings", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption("professional");
  await expect(page.locator("#signin-username")).not.toHaveValue("");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("qa-booking-price-probe").click();
  await expect(page.getByTestId("qa-booking-price-probe-result")).toContainText(
    "Público: denegado",
  );
  await expect(page.getByTestId("qa-booking-price-probe-result")).toContainText(
    "Profesional: denegado",
  );
  await page.getByTestId("nav-agenda").click();
  await expect(page.getByTestId("staff-appointments")).not.toContainText("Total:");
  await expect(page.getByTestId("staff-appointments-empty")).toContainText("Aún no hay citas.");
});

test("administrator reassigns booking and incompatible edit preserves original and draft", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption("admin");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-agenda").click();
  await page.getByTestId("staff-booking-open").click();
  const dialog = page.getByRole("dialog", { name: "Nueva reserva" });
  await chooseStaffTreatment(page);
  await choosePredictive(page, "booking-professional", "Tomás", "pro-tomas");
  await page.locator("#booking-given-name").fill("Camila");
  await expect(page.getByTestId("booking-patient-option-pac-central-002")).toBeVisible();
  await page.locator("#booking-given-name").press("Enter");
  await page.getByTestId("booking-slot-2036-02-01T10:00").click();
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toHaveCount(0);
  await acceptAck(page, "Reserva confirmada");

  await selectProfessional(page, "Tomás", "tomas");
  await page.getByTestId("agenda-detail-cita-1").click();
  await page.getByTestId("event-edit-appointment").click();
  const editDialog = page.getByRole("dialog", { name: "Editar reserva" });
  await expect(editDialog).toBeVisible();
  await choosePredictive(page, "booking-professional", "Camila", "pro-camila");
  await expect(page.getByTestId("booking-professional-chip-pro-camila")).toBeVisible();
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toBeVisible();
  await page.getByTestId("booking-submit").click();
  await expect(editDialog).toHaveCount(0);
  await acceptAck(page, "Reserva actualizada");

  // Camila is the administrator's linked profile, so own list now contains the reassigned booking.
  await selectProfessional(page, "Camila", "camila");
  await expect(page.getByTestId("staff-appointment-cita-1")).toContainText("Camila Muñoz");
  await page.getByTestId("agenda-detail-cita-1").click();
  await expect(page.getByTestId("staff-appointment-detail-cita-1")).toBeVisible();
  await page.getByTestId("staff-action-edit-cita-1").click();
  await expect(editDialog).toBeVisible();
  await expect(page.getByTestId("booking-professional-chip-pro-camila")).toBeVisible();
  await choosePredictive(page, "booking-professional", "Tomás", "pro-tomas");
  await page.locator("#booking-treatment-input").fill("Evaluación");
  await page.getByTestId("booking-treatment-option-tr-evaluacion").click();
  await choosePredictive(page, "booking-professional", "Camila", "pro-camila");
  await expect(page.getByTestId("booking-incompatibility")).toContainText("Sin modalidad común");
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toBeVisible();
  await expect(page.getByTestId("booking-treatment-chip-tr-evaluacion")).toBeVisible();
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-error")).toContainText("Sin modalidad común");
  await expect(editDialog).toBeVisible();
  await page.getByTestId("staff-edit-cancel").click();
  await expect(editDialog).toHaveCount(0);
  await expect(page.getByTestId("staff-appointment-detail-cita-1")).toBeVisible();
  await page.getByTestId("staff-action-edit-cita-1").click();
  await expect(editDialog).toBeVisible();
  await expect(page.getByTestId("booking-professional-chip-pro-camila")).toBeVisible();
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toBeVisible();
  await expect(page.getByTestId("booking-treatment-chip-tr-evaluacion")).toHaveCount(0);
  await page.getByTestId("staff-edit-cancel").click();
  await expect(editDialog).toHaveCount(0);
  await expect(page.getByTestId("staff-appointment-detail-cita-1")).toBeVisible();
});

test("professional edits own booking read-only prices and loses edit on completed history", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await openAgenda(page, "professional");
  await page.getByTestId("staff-booking-open").click();
  const dialog = page.getByRole("dialog", { name: "Nueva reserva" });
  await chooseStaffTreatment(page);
  await page.getByTestId("booking-slot-2036-02-01T11:00").click();
  await fillPatient(page, "Paciente Propio", "12.345.678-5", "propio@demo.test", "+56 9 4444 9999");
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toHaveCount(0);
  await acceptAck(page, "Reserva confirmada");
  await page.getByTestId("staff-appointment-open-cita-1").click();
  const totalBefore = await page.getByTestId("staff-appointment-total-cita-1").textContent();
  await expect(page.getByTestId("staff-action-edit-cita-1")).toBeVisible();
  await page.getByTestId("staff-action-edit-cita-1").click();
  const editDialog = page.getByRole("dialog", { name: "Editar reserva" });
  await expect(editDialog).toBeVisible();
  await expect(page.locator("#booking-given-name")).toHaveValue("Paciente Propio");
  await expect(page.locator("#booking-given-name")).toBeDisabled();
  await expect(page.locator('[data-testid^="booking-price-"]')).toHaveCount(0);
  await page.getByTestId("booking-breakdown-toggle").click();
  await expect(page.getByTestId("booking-breakdown-item-tr-lumbar")).toContainText("$30.000");
  await page.getByTestId("booking-breakdown-toggle").click();
  const treatmentInput = page.locator("#booking-treatment-input");
  await treatmentInput.fill("Evaluación");
  await page.getByTestId("booking-treatment-option-tr-evaluacion").click();
  await expect(page.getByTestId("booking-total")).toHaveText("$50.000");
  await page.getByTestId("staff-booking-time").fill("12:00");
  await page.getByTestId("booking-submit").click();
  await expect(editDialog).toHaveCount(0);
  await acceptAck(page, "Reserva actualizada");
  await expect(page.getByTestId("staff-appointment-total-cita-1")).toHaveText("$50.000");
  await openStaffHistory(page);
  await expect(page.getByTestId("staff-history")).toContainText("Reserva editada");
  await expect(page.getByTestId("staff-appointment-token-cita-1")).toHaveCount(0);
  expect(totalBefore).toContain("$30.000");

  await page.getByTestId("staff-action-complete-cita-1").click();
  await expect(page.getByTestId("staff-action-edit-cita-1")).toHaveCount(0);
  await expect(page.getByTestId("staff-action-reschedule-cita-1")).toHaveCount(0);
  await expect(page.getByTestId("staff-action-cancel-cita-1")).toHaveCount(0);
});

test("C30 QA full edit omits unsupported conflict simulator and enforces real overlap", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await openAgenda(page, "professional");
  for (const [start, name] of [
    ["11:00", "Paciente Base"],
    ["12:00", "Paciente Ocupa"],
  ] as const) {
    await page.getByTestId("staff-booking-open").click();
    const dialog = page.getByRole("dialog", { name: "Nueva reserva" });
    await expect(dialog).toBeVisible();
    await chooseStaffTreatment(page);
    await page.getByTestId("booking-date").fill("2036-02-01");
    await page.getByTestId("staff-booking-time").fill(start);
    await fillPatient(
      page,
      name,
      "12.345.678-5",
      `${start.replace(":", "")}@demo.test`,
      "+56 9 4444 0000",
    );
    await page.getByTestId("booking-submit").click();
    await expect(dialog).toHaveCount(0);
    await acceptAck(page, name);
  }

  await page.getByTestId("staff-booking-open").click();
  const newDialog = page.getByRole("dialog", { name: "Nueva reserva" });
  await expect(newDialog).toBeVisible();
  await expect(page.getByTestId("booking-simulate-conflict")).toBeVisible();
  await page.getByTestId("staff-booking-cancel").click();
  await expect(newDialog).toHaveCount(0);

  await page.getByTestId("staff-appointment-open-cita-1").click();
  await page.getByTestId("staff-action-edit-cita-1").click();
  const editDialog = page.getByRole("dialog", { name: "Editar reserva" });
  await expect(editDialog).toBeVisible();
  await expect(page.getByTestId("booking-simulate-conflict")).toHaveCount(0);
  await page.getByTestId("staff-booking-time").fill("12:00");
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-error")).toContainText("ya no está disponible");
  await expect(editDialog).toBeVisible();
  await expect(page.getByTestId("staff-booking-time")).toHaveValue("12:00");
  await page.getByTestId("staff-edit-cancel").click();
  await expect(editDialog).toHaveCount(0);
  await expect(page.getByTestId("staff-appointment-detail-cita-1")).toContainText("11:00–11:45");
  await expect(page.getByTestId("staff-appointment-total-cita-1")).toHaveText("$30.000");
  await openStaffHistory(page);
  await expect(page.getByTestId("staff-history")).toContainText("Reserva creada");
  await expect(page.getByTestId("staff-history")).not.toContainText("Reserva editada");

  await page.getByTestId("staff-action-edit-cita-1").click();
  await expect(editDialog).toBeVisible();
  await page.getByTestId("staff-booking-time").fill("13:00");
  await page.getByTestId("booking-submit").click();
  await expect(editDialog).toHaveCount(0);
  await acceptAck(page, "Reserva actualizada");
  await expect(page.getByTestId("staff-appointment-detail-cita-1")).toContainText("13:00–13:45");
  await expect(page.getByTestId("staff-appointment-total-cita-1")).toHaveText("$30.000");
  await expect(page.getByTestId("staff-history")).toContainText("Reserva editada");
});

test("ordinary and QA previews expose current public booking", async ({ page }) => {
  for (const url of ["/preview", "/preview?qa=1"]) {
    await page.goto(url);
    await page.getByTestId("signin-public").click();
    await expect(page.getByTestId("public-practice-name")).toBeVisible();
    await expect(page.getByText("Reserva en línea: próximamente")).toHaveCount(0);
    await expect(page.getByTestId("booking-placeholder")).toHaveCount(0);
    await enterGuestBooking(page);
    await expect(page.getByTestId("booking-form")).toBeVisible();
    await expect(page.getByTestId("booking-submit")).toHaveCount(0);
    await expect(page.locator("#booking-given-name")).toHaveCount(0);
    await expect(page.locator("#booking-patient-listbox")).toHaveCount(0);
    await expect(page.getByTestId("booking-programs")).toHaveCount(0);
    const copy = await page.getByTestId("booking-form").innerText();
    for (const phrase of ABSENT_BOOKING_COPY) {
      expect(copy).not.toContain(phrase);
    }
  }
});

const CENTRAL_PROFESSIONALS = [
  { id: "pro-camila", name: "Camila Rojas", email: "camila.rojas@centro-central.test" },
  { id: "pro-tomas", name: "Tomás Pérez", email: "tomas.perez@centro-central.test" },
  { id: "pro-valentina", name: "Valentina Soto", email: "valentina.soto@centro-central.test" },
  { id: "pro-paula", name: "Paula Fuentes", email: "paula.fuentes@centro-central.test" },
];

function agendaSettingsFixture(overrides: Record<string, unknown> = {}) {
  return {
    cutoffHours: 3,
    startIntervalMinutes: 15,
    requireInProgress: false,
    bookingMode: "initial",
    showPublicPrices: false,
    initialDurationMinutes: 60,
    initialClinicEnabled: true,
    initialHomeEnabled: false,
    initialHomeSurchargeClp: null,
    initialBasePriceClp: null,
    ...overrides,
  };
}

async function seedCentralPractice(
  page: Page,
  activeIds: string[],
  settings?: Record<string, unknown>,
  options?: {
    specialties?: { id: string; name: string; active: boolean }[];
    specialtyIds?: Record<string, string[]>;
  },
): Promise<void> {
  const catalog = {
    version: 1,
    practiceId: "central",
    specialties: options?.specialties ?? [],
    professionals: CENTRAL_PROFESSIONALS.map((person) => ({
      ...person,
      active: activeIds.includes(person.id),
      deleted: false,
      specialtyIds: options?.specialtyIds?.[person.id] ?? [],
    })),
    treatments: [
      {
        id: "tr-lumbar",
        name: "Rehabilitación lumbar",
        description: "",
        active: true,
        clinic: { enabled: true, durationMinutes: 45, priceClp: 30000 },
        home: { enabled: false, durationMinutes: 0, priceClp: 0 },
      },
    ],
    assignments: [
      { treatmentId: "tr-lumbar", professionalId: "pro-camila", variant: "clinic" },
      { treatmentId: "tr-lumbar", professionalId: "pro-tomas", variant: "clinic" },
      { treatmentId: "tr-lumbar", professionalId: "pro-valentina", variant: "clinic" },
    ],
    homeCoverage: {
      text: "",
      sectors: [{ id: "sec-norte", description: "Sector Norte", surchargeClp: 5000 }],
    },
  };
  await page.addInitScript(
    (payload: { catalog: unknown; settings: unknown }) => {
      localStorage.setItem(
        "logsalud.catalog.preview.v1",
        JSON.stringify({ version: 1, practices: { central: payload.catalog } }),
      );
      if (payload.settings) {
        localStorage.setItem(
          "logsalud.agenda.settings.v1",
          JSON.stringify({ version: 1, practices: { central: payload.settings } }),
        );
      }
    },
    { catalog, settings: settings ?? null },
  );
}

async function openPublicBooking(page: Page): Promise<void> {
  await page.getByTestId("mode-public").click();
  await enterGuestBooking(page);
  await expect(page.getByTestId("public-booking")).toBeVisible();
  await expect(page.getByTestId("booking-form")).toBeVisible();
}

async function openPatientSignInForBooking(page: Page, email: string): Promise<void> {
  await page.getByTestId("booking-button").click();
  const choice = page.getByRole("dialog", { name: "Reservar hora" });
  await expect(choice).toBeVisible();
  await choice.getByTestId("access-signin-open").click();
  await expect(page.getByRole("dialog", { name: "Iniciar sesión" })).toBeVisible();
  await page.locator("#patient-access-email").fill(email);
  await page.locator("#patient-access-password").fill("demo-paciente");
  await page.getByTestId("access-signin-submit").click();
  await expect(page.getByTestId("booking-form")).toBeVisible();
}

async function selectPublicTreatment(page: Page, query: string, value: string): Promise<void> {
  const input = page.locator("#booking-treatment-input");
  await input.fill(query);
  await expect(page.getByTestId(`booking-treatment-option-${value}`)).toBeVisible();
  await page.getByTestId(`booking-treatment-option-${value}`).click();
}

async function selectPublicVariant(page: Page, variant: "clinic" | "home"): Promise<void> {
  await page.locator(`#booking-variant-${variant}`).check();
}

async function selectPublicProfessional(page: Page, query: string, value: string): Promise<void> {
  await choosePredictive(page, "booking-professional", query, value);
}

/** Completes the single pre-confirmation consent modal for public booking. */
async function completePublicBookingConsent(
  page: Page,
  marketing: "accept" | "decline" | "" = "decline",
): Promise<void> {
  const dialog = page.getByRole("dialog", { name: "Consentimientos" });
  if (!(await dialog.count())) {
    return;
  }
  for (const purpose of ["care", "data"] as const) {
    const accept = page.locator(`#invitation-consent-${purpose}-accept`);
    if ((await accept.count()) && !(await accept.isChecked())) {
      await accept.check();
    }
  }
  if (marketing) {
    const option = page.locator(`#invitation-consent-marketing-${marketing}`);
    if ((await option.count()) && !(await option.isChecked())) {
      await option.check();
    }
  }
  const confirm = page.getByTestId("booking-consent-confirm");
  if (await confirm.count()) {
    await confirm.click();
  }
  await expect(dialog).toHaveCount(0);
}

async function fillPublicBookingDraft(
  page: Page,
  name: string,
  email: string,
  start = "09:00",
): Promise<void> {
  await selectPublicTreatment(page, "lumbar", "tr-lumbar");
  await selectPublicVariant(page, "clinic");
  await selectPublicProfessional(page, "Tomás", "pro-tomas");
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.getByTestId(`booking-slot-2036-02-01T${start}`).click();
  await fillPatient(page, name, "12.345.678-5", email, "+56 9 5555 3333");
}

async function scrollToBookingSubmit(page: Page): Promise<void> {
  await page.getByTestId("booking-submit").evaluate((el) => el.scrollIntoView({ block: "end" }));
  await expect(page.getByTestId("booking-submit")).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
}

async function expectConfirmationRevealed(page: Page): Promise<void> {
  const receipt = page.getByRole("dialog", { name: "Reserva confirmada" });
  await expect(receipt).toBeVisible();
  const confirmation = page.getByTestId("booking-confirmation");
  await expect(confirmation).toBeVisible();
  await expect(page.getByTestId("booking-form")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent")).toHaveCount(0);
  const confirmationText = await confirmation.innerText();
  expect(confirmationText).not.toContain("Reserva inicial");
  await expect(page.getByTestId("booking-manage")).toHaveCount(0);
  await expect(page.getByTestId("booking-token")).toHaveCount(0);
  await expect(page.getByTestId("booking-confirmation")).toHaveCount(1);
  await expect(page.getByTestId("booking-confirmation-accept")).toBeVisible();
  await expect(page.getByTestId("booking-submit")).toHaveCount(0);
  await expect(page.getByTestId("booking-confirmation-summary")).toBeInViewport();
}

async function closeReceipt(page: Page): Promise<void> {
  if (await page.getByTestId("booking-confirmation-accept").count()) {
    await page.getByTestId("booking-confirmation-accept").click();
    await expect(page.getByRole("dialog", { name: "Reserva confirmada" })).toHaveCount(0);
  }
}

async function openManageFromLanding(page: Page): Promise<void> {
  await closeReceipt(page);
  const link = page.locator('[data-testid^="qa-synthetic-email-link-"]').last();
  await expect(link).toBeVisible();
  await link.click();
  await expect(page.getByRole("dialog", { name: "Gestionar mi reserva" })).toBeVisible();
}

async function fillPatient(
  page: Page,
  name: string,
  rut: string,
  email: string,
  phone: string,
): Promise<void> {
  await page.locator("#booking-given-name").fill(name);
  await page.locator("#booking-rut").fill(rut);
  await page.locator("#booking-email").fill(email);
  await page.locator("#booking-phone").fill(phone);
}

async function choosePredictive(
  page: Page,
  id: string,
  query: string,
  value: string,
): Promise<void> {
  const input = page.locator(`#${id}-input`);
  await input.fill(query);
  await expect(page.getByTestId(`${id}-option-${value}`)).toBeVisible();
  await page.getByTestId(`${id}-option-${value}`).click();
  await expect(page.getByTestId(`${id}-chip-${value}`)).toBeVisible();
}

async function chooseStaffTreatment(page: Page): Promise<void> {
  await choosePredictive(page, "booking-treatment", "lumbar", "tr-lumbar");
}

async function openStaffCorrection(page: Page): Promise<void> {
  const toggle = page.getByTestId("staff-correction-disclosure-toggle");
  if ((await toggle.getAttribute("aria-expanded")) !== "true") {
    await toggle.click();
  }
}

async function openManageHistory(page: Page): Promise<void> {
  const toggle = page.getByTestId("manage-history-toggle");
  if ((await toggle.getAttribute("aria-expanded")) !== "true") {
    await toggle.click();
  }
}

async function closeDetailDialog(page: Page): Promise<void> {
  const dialog = page.getByRole("dialog", { name: "Detalle de la cita" });
  if (await dialog.count()) {
    await dialog.getByRole("button", { name: "Cerrar", exact: true }).click();
  }
  await expect(dialog).toHaveCount(0);
}

async function openStaffHistory(page: Page): Promise<void> {
  const toggle = page.getByTestId("staff-history-disclosure-toggle");
  if ((await toggle.getAttribute("aria-expanded")) !== "true") {
    await toggle.click();
  }
  await expect(page.getByTestId("staff-history-disclosure-content")).toBeVisible();
}

const ABSENT_BOOKING_COPY = [
  "Inicio cada",
  "Reservas hasta",
  "No se solicita información clínica",
  "El RUT solo valida",
  "Solo dirección",
  "Sugerencias cada 10 min",
  "Cobertura en sectores urbanos cercanos a la consulta",
];



test("public booking validates data, enforces home coverage, quotes CLP and keeps an immutable snapshot", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await openPublicBooking(page);

  // No arbitrary default treatment, modality or professional.
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toHaveCount(0);
  await expect(page.locator("#booking-variant-clinic")).toHaveCount(0);
  await expect(page.getByTestId("booking-date")).toHaveCount(0);
  await expect(page.getByTestId("booking-submit")).toHaveCount(0);
  await selectPublicTreatment(page, "lumbar", "tr-lumbar");
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toContainText("Rehabilitación lumbar");
  await expect(page.locator("#booking-professional-input")).toHaveCount(0);
  await selectPublicVariant(page, "clinic");
  await expect(page.getByTestId("booking-professional-chip-pro-camila")).toHaveCount(0);
  await selectPublicProfessional(page, "Camila", "pro-camila");
  await expect(page.getByTestId("booking-home-fields")).toHaveCount(0);
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toContainText("45 min");
  await expect(page.getByTestId("booking-duration")).toHaveCount(0);
  await expect(page.getByTestId("booking-interval")).toHaveCount(0);
  await expect(page.getByTestId("booking-horizon")).toHaveCount(0);
  await expect(page.getByTestId("booking-date")).toHaveValue("2036-01-31");
  await expect(page.getByTestId("booking-quote")).toContainText("$30.000");

  // All finite daily starts are shown chronologically, grouped by morning/afternoon.
  await page.getByTestId("booking-date").fill("2036-02-01");
  await expect(page.locator('button[data-testid^="booking-slot-"]')).toHaveCount(38);
  await expect(page.getByTestId("booking-slot-search")).toHaveCount(0);
  await expect(page.getByTestId("booking-slots-next")).toHaveCount(0);
  await expect(page.getByText("Mañana", { exact: true })).toBeVisible();
  await expect(page.getByText("Tarde", { exact: true })).toBeVisible();
  await expect(page.getByTestId("booking-slot-2036-02-01T08:00")).toBeVisible();
  await expect(page.getByTestId("booking-slot-2036-02-01T16:45")).toBeVisible();
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await expect(page.getByTestId("booking-slot-2036-02-01T09:00")).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // Required given name, RUT check digit, email and phone are validated.
  await fillPatient(page, "Ana", "12.345.678-9", "ana@demo.test", "+56 9 1234 5678");
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-error")).toContainText("RUT");
  await expect(page.getByTestId("booking-confirmation")).toHaveCount(0);
  await page.locator("#booking-rut").fill("12.345.678-5");
  await page.locator("#booking-email").fill("correo-invalido");
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-error")).toContainText("correo");
  await page.locator("#booking-email").fill("ana@demo.test");
  await page.locator("#booking-phone").fill("123");
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-error")).toContainText("teléfono");
  await page.locator("#booking-phone").fill("+56 9 1234 5678");
  await page.locator("#booking-given-name").fill("A");
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-error")).toContainText("nombre");
  await page.locator("#booking-given-name").fill("Ana");

  // Home-only address/sector/coverage, including outside-coverage rejection.
  await selectPublicVariant(page, "home");
  await expect(page.getByTestId("booking-professional-chip-pro-camila")).toBeVisible();
  await expect(page.getByTestId("booking-incompatibility")).toBeVisible();
  await selectPublicProfessional(page, "Valentina", "pro-valentina");
  await expect(page.getByTestId("booking-home-fields")).toBeVisible();
  await expect(page.getByTestId("booking-professional-chip-pro-valentina")).toBeVisible();
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toContainText("60 min");
  await expect(page.getByTestId("booking-duration")).toHaveCount(0);
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await page.locator("#booking-address").fill("Av. Siempre Viva 123");
  await page.locator("#booking-sector").selectOption("outside");
  await page.getByTestId("booking-coverage-confirm").check();
  await expect(page.getByTestId("booking-quote-error")).toContainText("fuera de la cobertura");
  await expect(page.getByTestId("booking-consent")).toHaveCount(0);
  await expect(page.getByTestId("booking-submit")).toHaveCount(0);
  await expect(page.getByTestId("booking-confirmation")).toHaveCount(0);

  await page.locator("#booking-sector").selectOption("sec-norte");
  await expect(page.getByTestId("booking-total")).toHaveText("$50.000");
  await expect(page.getByTestId("booking-base")).toHaveCount(0);
  await expect(page.getByTestId("booking-surcharge")).toHaveText("$5.000");
  await expect(page.getByTestId("booking-consent")).toBeVisible();
  await page.getByTestId("booking-submit").click();
  await completePublicBookingConsent(page);
  await expect(page.getByTestId("booking-confirmation")).toBeVisible();
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText(
    "01/02/2036 09:00",
  );
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText(
    "Rehabilitación lumbar",
  );
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText("Domicilio");
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText("Valentina Soto");
  await expect(page.getByTestId("confirmation-breakdown-total")).toContainText("$50.000");
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText("60 min");
  await expect(page.getByTestId("booking-token")).toHaveCount(0);

  // Editing the catalog later must not mutate the reservation snapshot.
  await closeReceipt(page);
  await page.getByTestId("mode-intranet").click();
  await page.locator("#preview-scenario").selectOption("admin");
  await expect(page.locator("#signin-username")).not.toHaveValue("");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-services").click();
  await expect(page.getByTestId("services-panel")).toBeVisible();
  const row = page.getByTestId("service-row").filter({ hasText: "Rehabilitación lumbar" });
  await row.getByTestId("svc-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar tratamiento" })).toBeVisible();
  await page.locator("#svc-home-duration").fill("90");
  const priceField = page.locator("#svc-home-price");
  await priceField.fill("$60.000");
  await priceField.blur();
  await page.getByTestId("svc-save").click();
  await acceptAck(page, "actualizado");
  await expect(row.getByTestId("service-home-state")).toContainText("$60.000");
  await expect(row.getByTestId("service-home-state")).toContainText("90 min");

  await page.getByTestId("mode-public").click();
  await openManageFromLanding(page);
  await expect(page.getByTestId("manage-summary")).toContainText("01/02/2036 09:00");
  await expect(page.getByTestId("manage-summary")).toContainText("Rehabilitación lumbar");
  await expect(page.getByTestId("manage-summary")).toContainText("Valentina Soto");
  await expect(page.getByTestId("manage-summary")).toContainText("60 min");
  await expect(page.getByTestId("manage-total")).toHaveText("$50.000");
  await expect(page.getByTestId("manage-total")).toHaveCount(1);
  await expect(page.getByTestId("manage-base")).toHaveCount(0);
  await page.getByTestId("manage-breakdown-toggle").click();
  await expect(page.getByTestId("manage-surcharge")).toHaveText("$5.000");
  await expect(page.getByTestId("manage-address")).toHaveText("Av. Siempre Viva 123");
});

test("booking respects blocks, breaks, conflict simulation and patient cutoff/reschedule rules", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await openAgenda(page, "professional");

  // A staff block on the next day removes overlapping candidate starts.
  await page.getByTestId("agenda-date").fill("2036-02-01");
  await page.getByTestId("agenda-view-day").click();
  await page.getByTestId("block-mode").click();
  await page.getByTestId("slot-2036-02-01T10:00").click();
  await page.getByRole("button", { name: "Confirmar bloqueo" }).click();
  await acceptAck(page, "Bloqueo creado");
  await expect(page.getByTestId("blocked-2036-02-01T10:00")).toBeVisible();

  await page.getByTestId("mode-public").click();
  await enterGuestBooking(page);
  await expect(page.getByTestId("booking-form")).toBeVisible();
  await selectPublicTreatment(page, "lumbar", "tr-lumbar");
  await selectPublicVariant(page, "clinic");
  await selectPublicProfessional(page, "Tomás", "pro-tomas");
  await page.getByTestId("booking-date").fill("2036-02-01");
  await expect(page.getByTestId("booking-slot-2036-02-01T10:00")).toHaveCount(0);
  await expect(page.getByTestId("booking-slot-2036-02-01T09:30")).toHaveCount(0);
  await expect(page.getByTestId("booking-slot-2036-02-01T11:00")).toBeVisible();
  await expect(page.getByTestId("booking-slot-2036-02-01T09:00")).toBeVisible();

  // Today's sample event and lunch break reserve their full durations.
  await page.getByTestId("booking-date").fill("2036-01-31");
  await expect(page.getByTestId("booking-slot-2036-01-31T10:45")).toBeVisible();
  await expect(page.getByTestId("booking-slot-2036-01-31T10:00")).toHaveCount(0);
  await expect(page.getByTestId("booking-slot-2036-01-31T13:00")).toHaveCount(0);
  await expect(page.getByTestId("booking-slot-2036-01-31T14:00")).toBeVisible();

  await page.getByTestId("booking-slot-2036-01-31T14:00").click();
  await fillPatient(page, "Paciente Flujo", "12.345.678-5", "flujo@demo.test", "+56 9 5555 0000");
  await page.getByTestId("booking-simulate-conflict").check();
  await page.getByTestId("booking-submit").click();
  await completePublicBookingConsent(page);
  await expect(page.getByTestId("booking-error")).toContainText("ya no está disponible");
  await expect(page.getByTestId("booking-confirmation")).toHaveCount(0);
  await expect(page.getByTestId("booking-slot-2036-01-31T14:00")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent")).toHaveCount(0);
  await expect(page.getByTestId("booking-submit")).toHaveCount(0);

  await page.getByTestId("booking-slot-2036-01-31T14:45").click();
  await expect(page.locator("#booking-given-name")).toHaveValue("Paciente Flujo");
  await page.getByTestId("booking-simulate-conflict").uncheck();
  await page.getByTestId("booking-submit").click();
  await completePublicBookingConsent(page);
  await expect(page.getByTestId("booking-confirmation")).toBeVisible();
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText(
    "31/01/2036 14:45",
  );
  await openManageFromLanding(page);
  await expect(page.getByTestId("manage-summary")).toContainText("31/01/2036 14:45");
  await expect(page.getByTestId("manage-total")).toHaveText("$30.000");

  // Failed patient reschedule preserves the original appointment.
  await page.getByTestId("manage-reschedule-open").click();
  await expect(page.getByTestId("manage-reschedule-panel")).toBeVisible();
  await expect(page.getByTestId("manage-date")).toHaveValue("2036-01-31");
  await page.getByTestId("manage-date").fill("2036-02-01");
  await page.getByTestId("manage-slot-2036-02-01T09:00").click();
  await page.getByTestId("manage-simulate-conflict").check();
  await page.getByTestId("manage-reschedule-submit").click();
  await expect(page.getByTestId("manage-reschedule-error")).toContainText(
    "La reserva original se mantiene",
  );
  await expect(page.getByTestId("manage-summary")).toContainText("31/01/2036 14:45");
  await expect(page.getByTestId("manage-status")).toHaveText("Confirmada");

  await page.getByTestId("manage-simulate-conflict").uncheck();
  await page.getByTestId("manage-slot-2036-02-01T11:00").click();
  await page.getByTestId("manage-reschedule-submit").click();
  await acceptAck(page, "Reserva reprogramada.");
  await expect(page.getByTestId("manage-summary")).toContainText("01/02/2036 11:00");
  await expect(page.getByTestId("manage-total")).toHaveText("$30.000");
  await openManageHistory(page);
  await expect(page.getByTestId("manage-history")).toContainText("Reprogramada");
  await expect(page.getByTestId("manage-history")).toContainText("Reserva creada");

  await page.getByTestId("manage-cancel").click();
  await expect(page.getByTestId("manage-cancel-confirm")).toBeVisible();
  await page.getByTestId("manage-cancel-confirm-yes").click();
  await acceptAck(page, "Cita cancelada");
  await expect(page.getByTestId("manage-status")).toHaveText("Cancelada");
  await expect(page.getByTestId("manage-summary")).toContainText("01/02/2036 11:00");
  await expect(page.getByTestId("manage-reschedule-open")).toHaveCount(0);
  await expect(page.getByTestId("manage-cancel")).toHaveCount(0);
  await openManageHistory(page);
  await expect(page.getByTestId("manage-history")).toContainText("Cancelada");
  await page
    .getByRole("dialog", { name: "Gestionar mi reserva" })
    .getByRole("button", { name: "Cerrar" })
    .click();
  await expect(page.getByRole("dialog", { name: "Gestionar mi reserva" })).toHaveCount(0);
  await expect(page.getByTestId("booking-form")).toHaveCount(0);

  // A new booking starts clean, then a slot within the default three-hour cutoff cannot be modified.
  await enterGuestBooking(page);
  await expect(page.getByTestId("booking-form")).toBeVisible();
  await selectPublicTreatment(page, "lumbar", "tr-lumbar");
  await selectPublicVariant(page, "clinic");
  await selectPublicProfessional(page, "Tomás", "pro-tomas");
  await page.getByTestId("booking-date").fill("2036-01-31");
  await page.getByTestId("booking-slot-2036-01-31T09:00").click();
  await expect(page.locator("#booking-given-name")).toHaveValue("");
  await fillPatient(page, "Paciente Flujo", "12.345.678-5", "flujo@demo.test", "+56 9 5555 0000");
  await page.getByTestId("booking-submit").click();
  await completePublicBookingConsent(page);
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText(
    "31/01/2036 09:00",
  );
  await openManageFromLanding(page);
  await expect(page.getByTestId("manage-summary")).toContainText("31/01/2036 09:00");
  await expect(page.getByTestId("manage-cutoff")).toContainText("Faltan menos de 3 horas");
  await expect(page.getByTestId("manage-reschedule-open")).toHaveCount(0);
  await expect(page.getByTestId("manage-cancel")).toHaveCount(0);
});

test("public booking reveals and focuses confirmation after consent modal and keeps repeat guest choices", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await openPublicBooking(page);
  await fillPublicBookingDraft(page, "Ana Enfoque", "ana.enfoque@demo.test", "09:00");
  await scrollToBookingSubmit(page);

  await page.getByTestId("booking-submit").click();
  const dialog = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await expect(page.locator("#invitation-privacy-toggle")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(page.locator("#invitation-consent-care-accept")).not.toBeChecked();
  await expect(page.locator("#invitation-consent-data-accept")).not.toBeChecked();
  await expect(page.locator("#invitation-consent-marketing-accept")).not.toBeChecked();
  await expect(page.locator("#invitation-consent-marketing-decline")).not.toBeChecked();
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(dialog).toHaveCount(0);
  await expectConfirmationRevealed(page);
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText(
    "01/02/2036 09:00",
  );

  // A repeat guest booking still asks all three neutral decisions for the new reservation.
  await closeReceipt(page);
  await page.getByTestId("mode-intranet").click();
  await page.getByTestId("mode-public").click();
  await enterGuestBooking(page);
  await fillPublicBookingDraft(page, "Ana Enfoque", "ana.enfoque@demo.test", "10:00");
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  const repeatDialog = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(repeatDialog).toBeVisible();
  for (const purpose of ["care", "data", "marketing"]) {
    await expect(page.locator(`#invitation-consent-${purpose}-accept`)).not.toBeChecked();
    await expect(page.locator(`#invitation-consent-${purpose}-decline`)).not.toBeChecked();
  }
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(repeatDialog).toHaveCount(0);
  await expectConfirmationRevealed(page);
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText(
    "01/02/2036 10:00",
  );
  await expect(page.getByTestId("booking-slot-2036-02-01T10:00")).toHaveCount(0);
  await closeReceipt(page);
});

test("public booking cancel, refusal, failed consent and retry keep draft and reveal confirmation on mobile", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await openPublicBooking(page);
  await fillPublicBookingDraft(page, "Ana Móvil", "ana.movil@demo.test", "09:00");
  await scrollToBookingSubmit(page);

  const dialog = page.getByRole("dialog", { name: "Consentimientos" });
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toBeVisible();
  await page.getByTestId("booking-consent-cancel").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("booking-confirmation")).toHaveCount(0);
  await expect(page.locator("#booking-given-name")).toHaveValue("Ana Móvil");
  await expect(page.getByTestId("booking-submit")).toBeInViewport();

  await page.getByTestId("booking-submit").click();
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await page.locator("#invitation-consent-care-decline").check();
  await page.locator("#invitation-consent-data-accept").check();
  await expect(page.getByTestId("booking-consent-refusal")).toBeVisible();
  await expect(page.getByTestId("booking-consent-confirm")).toBeDisabled();
  await page.locator("#invitation-consent-care-accept").check();
  await expect(page.getByTestId("booking-consent-refusal")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent-confirm")).toBeEnabled();
  await page.getByTestId("booking-consent-simulate-failure").check();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("booking-confirmation")).toHaveCount(0);
  await expect(page.getByTestId("booking-error")).toContainText("No se pudo guardar");
  await expect(page.locator("#booking-given-name")).toHaveValue("Ana Móvil");
  await expect(page.getByTestId("booking-slot-2036-02-01T09:00")).toBeVisible();
  await expect(page.getByTestId("booking-submit")).toBeInViewport();

  await page.getByTestId("booking-submit").click();
  await expect(dialog).toBeVisible();
  await expect(page.locator("#invitation-consent-care-accept")).toBeChecked();
  await expect(page.locator("#invitation-consent-data-accept")).toBeChecked();
  await page.getByTestId("booking-consent-simulate-failure").uncheck();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(dialog).toHaveCount(0);
  await expectConfirmationRevealed(page);
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText(
    "01/02/2036 09:00",
  );
});

test("D-084 admin manages initial booking settings, validation, prices and persistent reload", async ({
  page,
}) => {
  await seedCentralPractice(page, ["pro-camila"]);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await openAdminAgenda(page, "admin");
  await expect(page.getByTestId("general-booking-summary")).toContainText("Fecha y hora");
  await expect(page.getByTestId("general-booking-summary")).toContainText(
    "Precios públicos ocultos",
  );
  await expect(page.getByTestId("general-booking-summary")).toContainText("Cambios hasta 3 h antes");
  await expect(page.getByText("Elige un profesional para ajustar su configuración.")).toHaveCount(0);
  await page.getByTestId("general-booking-edit").click();
  const bookingDialog = page.getByRole("dialog", { name: "Reservas en línea" });
  await expect(bookingDialog).toBeVisible();
  await expect(bookingDialog.getByText("Ajustes generales")).toHaveCount(0);
  await expect(
    bookingDialog.getByLabel("Antelación mínima para cancelar o reprogramar (horas)", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    bookingDialog.getByLabel("Intervalo entre horas de inicio (minutos)", { exact: true }),
  ).toBeVisible();
  await expect(
    bookingDialog.getByText("Antelación para cambios del paciente (horas)"),
  ).toHaveCount(0);
  await expect(
    bookingDialog.getByText("Intervalo de inicio (minutos, pasos de 5)"),
  ).toHaveCount(0);
  await expect(page.getByText("El recargo a domicilio se informa siempre.")).toHaveCount(0);
  await expect(page.getByTestId("general-booking-mode-initial")).toBeChecked();
  await expect(page.getByTestId("general-initial-duration")).toHaveValue("60");
  await expect(page.getByTestId("general-initial-clinic")).toBeChecked();
  await expect(page.getByTestId("general-initial-home")).not.toBeChecked();
  await expect(page.getByTestId("general-show-public-prices")).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await expect(page.getByTestId("general-initial-base-price")).toHaveValue("");

  await page.getByTestId("general-initial-duration").fill("45");
  await page.getByTestId("general-booking-cancel").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toBeVisible();
  await page.getByTestId("admin-unsaved-discard").click();
  await expect(page.getByTestId("general-booking-editor")).toHaveCount(0);
  await expect(page.getByTestId("general-booking-summary")).toContainText("Fecha y hora");

  await page.getByTestId("general-booking-edit").click();
  await expect(page.getByTestId("general-initial-duration")).toHaveValue("60");
  await page.getByTestId("general-initial-duration").fill("0");
  await page.getByTestId("general-booking-save").click();
  await expect(page.getByTestId("general-initial-duration-error")).toContainText("duración");
  await page.getByTestId("general-initial-duration").fill("50");
  await page.locator('label[for="general-initial-home"]').click();
  await expect(page.getByTestId("general-initial-home-fee")).toBeVisible();
  await expect(page.getByText("El recargo a domicilio se informa siempre.")).toBeVisible();
  await page.getByTestId("general-booking-save").click();
  await expect(page.getByTestId("general-initial-home-fee-error")).toContainText("recargo");
  await page.getByTestId("general-initial-home-fee").fill("0");
  await page.getByTestId("general-booking-save").click();
  await acceptAck(page, "actualizada");

  await page.reload();
  await page.getByTestId("nav-practice_settings").click();
  await page.getByRole("tab", { name: "Agenda" }).click();
  await expect(page.getByTestId("admin-agenda-panel")).toBeVisible();
  await expect(page.getByTestId("general-booking-summary")).toContainText("Fecha y hora");
  await page.getByTestId("general-booking-edit").click();
  await expect(page.getByTestId("general-initial-duration")).toHaveValue("50");
  await expect(page.getByTestId("general-initial-home")).toBeChecked();
  await expect(page.getByTestId("general-initial-home-fee")).toHaveValue("$0");
  await expect(page.getByTestId("general-initial-base-price")).toHaveValue("");
  await page.getByTestId("general-initial-base-price").fill("0");
  await page.getByTestId("general-show-public-prices").click();
  await expect(page.getByText("El recargo a domicilio se informa siempre.")).toHaveCount(0);
  await page.getByTestId("general-booking-save").click();
  await acceptAck(page, "actualizada");
  await expect(page.getByTestId("general-booking-summary")).toContainText(
    "Precios públicos visibles",
  );
  await page.reload();
  await page.getByTestId("nav-practice_settings").click();
  await page.getByRole("tab", { name: "Agenda" }).click();
  await expect(page.getByTestId("admin-agenda-panel")).toBeVisible();
  await page.getByTestId("general-booking-edit").click();
  await expect(page.getByTestId("general-initial-base-price")).toHaveValue("$0");
  await expect(page.getByTestId("general-show-public-prices")).toHaveAttribute(
    "aria-checked",
    "true",
  );
});

test("D-086 admin requires usable specialty association for multi Fecha y hora and preserves settings when invalid", async ({
  page,
}) => {
  await seedCentralPractice(page, ["pro-camila", "pro-tomas"]);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await openAdminAgenda(page, "admin");
  const summary = page.getByTestId("general-booking-summary");
  await expect(summary).toContainText("Por tratamiento");
  await expect(summary).toContainText("Precios públicos visibles");
  await page.getByTestId("general-booking-edit").click();
  await page.locator('label[for="general-booking-mode-initial"]').click();
  const invalidMessage =
    "Asigna al menos una especialidad activa a un profesional activo para usar Fecha y hora.";
  await expect(page.getByTestId("general-booking-mode-error")).toContainText(invalidMessage);
  await page.getByTestId("general-booking-save").click();
  await expect(page.getByTestId("general-booking-editor")).toBeVisible();
  await expect(page.getByTestId("general-booking-mode-error")).toContainText(invalidMessage);
  await expect(page.getByText(invalidMessage)).toHaveCount(1);
  await expect(page.getByTestId("general-require-inprogress")).toHaveCount(0);
  await page.getByTestId("general-booking-cancel").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toBeVisible();
  await page.getByTestId("admin-unsaved-discard").click();
  await expect(summary).toContainText("Por tratamiento");
  await page.reload();
  await page.getByTestId("nav-practice_settings").click();
  await page.getByRole("tab", { name: "Agenda" }).click();
  await expect(page.getByTestId("general-booking-summary")).toContainText("Por tratamiento");
});

test("D-084 public initial booking hides prices by default, always shows home fee and preserves C16 management snapshot", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await seedCentralPractice(
    page,
    ["pro-camila"],
    agendaSettingsFixture({
      initialHomeEnabled: true,
      initialHomeSurchargeClp: 2000,
      initialBasePriceClp: 30000,
      showPublicPrices: false,
    }),
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await openPublicBooking(page);

  await expect(page.getByTestId("booking-treatment")).toHaveCount(0);
  await expect(page.getByTestId("booking-professional")).toHaveCount(0);
  await expect(page.getByTestId("booking-duration")).toHaveCount(0);
  await page.getByTestId("booking-date").fill("2036-02-01");
  await expect(page.locator('button[data-testid^="booking-slot-"]')).toHaveCount(37);
  await expect(page.getByTestId("booking-slot-2036-02-01T08:00")).toBeVisible();
  await expect(page.getByTestId("booking-slot-2036-02-01T17:00")).toBeVisible();
  await expect(page.getByTestId("booking-slot-2036-02-01T17:15")).toHaveCount(0);
  await page.locator('label[for="booking-variant-home"]').click();
  await expect(page.getByTestId("booking-home-fields")).toBeVisible();
  await expect(page.locator("#booking-sector")).not.toContainText("$5.000");
  await page.locator("#booking-address").fill("Av. Siempre Viva 742");
  await page.locator("#booking-sector").selectOption("sec-norte");
  await page.getByTestId("booking-coverage-confirm").check();
  await expect(page.getByTestId("booking-quote")).toContainText("Recargo a domicilio");
  await expect(page.getByTestId("booking-quote")).toContainText("$2.000");
  await expect(page.getByTestId("booking-quote")).not.toContainText("Total");
  await expect(page.getByTestId("booking-quote")).not.toContainText("$30.000");
  await expect(page.getByTestId("booking-total")).toHaveCount(0);
  await expect(page.getByTestId("booking-base")).toHaveCount(0);

  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await fillPatient(page, "Ana Inicial", "12.345.678-5", "ana.inicial@demo.test", "+56 9 5555 7777");
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  const dialog = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(dialog).toHaveCount(0);
  await expectConfirmationRevealed(page);
  const summary = page.getByTestId("booking-confirmation-summary");
  await expect(summary).not.toContainText("Reserva inicial");
  await expect(page.getByRole("dialog", { name: "Reserva confirmada" })).toBeVisible();
  await expect(summary).toContainText("01/02/2036 09:00");
  await expect(summary).toContainText("Domicilio");
  await expect(summary).toContainText("Camila Rojas");
  await expect(summary).not.toContainText("60 min");
  await expect(page.getByTestId("confirmation-breakdown-surcharge")).toContainText("$2.000");
  await expect(page.getByTestId("confirmation-breakdown-total")).toHaveCount(0);
  await expect(page.getByTestId("booking-confirmation")).not.toContainText("$30.000");
  await expect(page.getByTestId("booking-token")).toHaveCount(0);

  // Admin changes configured fee/base and enables prices: the old reservation keeps its snapshot.
  await closeReceipt(page);
  await page.getByTestId("mode-intranet").click();
  await page.locator("#preview-scenario").selectOption("admin");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-practice_settings").click();
  await page.getByRole("tab", { name: "Agenda" }).click();
  await page.getByTestId("general-booking-edit").click();
  await page.getByTestId("general-initial-home-fee").fill("7000");
  await page.getByTestId("general-initial-base-price").fill("40000");
  await page.getByTestId("general-show-public-prices").click();
  await page.getByTestId("general-booking-save").click();
  await acceptAck(page, "actualizada");

  await page.getByTestId("mode-public").click();
  await openManageFromLanding(page);
  await expect(page.getByTestId("manage-summary")).not.toContainText("Reserva inicial");
  await expect(page.getByTestId("manage-summary")).toContainText("01/02/2036 09:00");
  await expect(page.getByTestId("manage-summary")).toContainText("Camila Rojas");
  await expect(page.getByTestId("manage-summary")).not.toContainText("60 min");
  await expect(page.getByTestId("manage-base")).toHaveText("$30.000");
  await expect(page.getByTestId("manage-surcharge")).toHaveText("$2.000");
  await expect(page.getByTestId("manage-total")).toHaveText("$32.000");
  await page
    .getByRole("dialog", { name: "Gestionar mi reserva" })
    .getByRole("button", { name: "Cerrar" })
    .click();

  // A new booking uses the new configured fee/base under the enabled visibility switch.
  await enterGuestBooking(page);
  await expect(page.getByTestId("booking-form")).toBeVisible();
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.locator('label[for="booking-variant-home"]').click();
  await page.locator("#booking-address").fill("Av. Siempre Viva 742");
  await page.locator("#booking-sector").selectOption("sec-norte");
  await page.getByTestId("booking-coverage-confirm").check();
  await expect(page.getByTestId("booking-total")).toHaveText("$47.000");
  await expect(page.getByTestId("booking-base")).toHaveText("$40.000");
  await expect(page.getByTestId("booking-surcharge")).toHaveText("$7.000");
});

test("D-084 public initial booking works for sole active collaborator with default prices off", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await seedCentralPractice(page, ["pro-tomas"]);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await openPublicBooking(page);
  await expect(page.getByTestId("booking-treatment")).toHaveCount(0);
  await expect(page.getByTestId("booking-professional")).toHaveCount(0);
  await expect(page.getByTestId("booking-duration")).toHaveCount(0);
  await expect(page.getByTestId("booking-variant")).toHaveCount(0);
  await expect(page.getByTestId("booking-quote")).toHaveCount(0);
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await fillPatient(page, "Ana Colaboradora", "12.345.678-5", "ana.colab@demo.test", "+56 9 5555 8888");
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  await completePublicBookingConsent(page);
  await expectConfirmationRevealed(page);
  await expect(page.getByTestId("booking-confirmation")).not.toContainText("Reserva inicial");
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText("Consulta");
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText("Tomás Pérez");
  await expect(page.getByTestId("booking-confirmation-summary")).not.toContainText("60 min");
  await expect(page.getByTestId("confirmation-breakdown")).toHaveCount(0);
});

test("D-086 multi initial without a usable specialty association stays unavailable", async ({
  page,
}) => {
  await seedCentralPractice(
    page,
    ["pro-camila", "pro-tomas"],
    agendaSettingsFixture({
      initialHomeEnabled: true,
      initialHomeSurchargeClp: 0,
      initialBasePriceClp: 0,
      showPublicPrices: true,
    }),
  );
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await openPublicBooking(page);
  const unavailable = page.getByTestId("booking-initial-unavailable");
  await expect(unavailable).toContainText(
    "No hay horas disponibles para reservar en línea. Contacta a la consulta.",
  );
  await expect(unavailable.locator('a[href^="mailto:"]')).toBeVisible();
  await expect(page.getByTestId("booking-treatment")).toHaveCount(0);
  await expect(page.getByTestId("booking-professional")).toHaveCount(0);
  await expect(page.getByTestId("booking-submit")).toHaveCount(0);
});

test("D-086 multi initial chooses specialty then es-CL professional and preserves compatible draft", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await seedCentralPractice(
    page,
    ["pro-camila", "pro-tomas", "pro-valentina"],
    agendaSettingsFixture({
      initialHomeEnabled: true,
      initialHomeSurchargeClp: 2000,
      initialBasePriceClp: 30000,
      showPublicPrices: false,
    }),
    {
      specialties: [
        { id: "esp-kinesiologia", name: "Kinesiología", active: true },
        { id: "esp-terapia-manual", name: "Terapia manual", active: true },
        { id: "esp-deportiva", name: "Rehabilitación deportiva", active: true },
        { id: "esp-respiratoria", name: "Rehabilitación respiratoria", active: false },
      ],
      specialtyIds: {
        "pro-camila": ["esp-kinesiologia", "esp-terapia-manual"],
        "pro-tomas": ["esp-kinesiologia", "esp-deportiva", "esp-respiratoria"],
      },
    },
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await openPublicBooking(page);

  await expect(page.getByTestId("booking-treatment")).toHaveCount(0);
  await expect(page.getByTestId("booking-duration")).toHaveCount(0);
  const specialty = page.locator("#booking-specialty");
  const professional = page.locator("#booking-professional");
  await expect(specialty).toHaveValue("");
  await expect(professional).toBeDisabled();
  const specialtyOptions = (await specialty.locator("option").allTextContents()).map((text) =>
    text.trim(),
  );
  expect(specialtyOptions).toEqual([
    "Seleccionar especialidad",
    "Kinesiología",
    "Rehabilitación deportiva",
    "Terapia manual",
  ]);

  await specialty.selectOption("esp-terapia-manual");
  await expect(professional).toBeEnabled();
  await expect(professional).toHaveValue("");
  expect(
    (await professional.locator("option").allTextContents()).map((text) => text.trim()),
  ).toEqual(["Seleccionar profesional", "Camila Rojas"]);
  await professional.selectOption("pro-camila");
  await page.locator('label[for="booking-variant-clinic"]').click();
  await expect(page.locator("#booking-variant-clinic")).toBeChecked();
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await page.locator("#booking-given-name").fill("Ana Especialidad");

  // Shared specialty keeps compatible professional, date/time and identity draft.
  await specialty.selectOption("esp-kinesiologia");
  await expect(professional).toHaveValue("pro-camila");
  await expect(page.getByTestId("booking-slot-2036-02-01T09:00")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(
    (await professional.locator("option").allTextContents()).map((text) => text.trim()),
  ).toEqual(["Seleccionar profesional", "Camila Rojas", "Tomás Pérez"]);

  // Incompatible specialty clears dependent professional, date/slots and later controls,
  // preserving the valid date and identity draft for repair.
  await specialty.selectOption("esp-deportiva");
  await expect(professional).toHaveValue("");
  await expect(page.getByTestId("booking-date")).toHaveCount(0);
  await expect(page.getByTestId("booking-slots")).toHaveCount(0);
  await expect(page.getByTestId("booking-slot-2036-02-01T09:00")).toHaveCount(0);
  await expect(page.getByTestId("booking-consent")).toHaveCount(0);
  await expect(page.getByTestId("booking-submit")).toHaveCount(0);
  expect(
    (await professional.locator("option").allTextContents()).map((text) => text.trim()),
  ).toEqual(["Seleccionar profesional", "Tomás Pérez"]);
  await professional.selectOption("pro-tomas");
  await expect(page.getByTestId("booking-date")).toHaveValue("2036-02-01");
  await expect(page.getByTestId("booking-slot-2036-02-01T09:00")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.getByTestId("booking-consent")).toHaveCount(0);
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await expect(page.locator("#booking-given-name")).toHaveValue("Ana Especialidad");
  await page.locator("#booking-rut").fill("12.345.678-5");
  await page.locator("#booking-email").fill("ana.especialidad@demo.test");
  await page.locator("#booking-phone").fill("+56 9 5555 3333");
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  const dialog = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await expect(page.getByTestId("invitation-privacy-toggle")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await completePublicBookingConsent(page);
  await expectConfirmationRevealed(page);
  const summary = page.getByTestId("booking-confirmation-summary");
  await expect(summary).not.toContainText("Reserva inicial");
  await expect(summary).toContainText("Rehabilitación deportiva");
  await expect(summary).toContainText("Tomás Pérez");
  await expect(summary).toContainText("01/02/2036 09:00");
  await expect(summary).not.toContainText("60 min");
});

test("D-086 admin saves valid multi Fecha y hora without redundant copy", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await seedCentralPractice(
    page,
    ["pro-camila", "pro-tomas"],
    undefined,
    {
      specialties: [
        { id: "esp-kinesiologia", name: "Kinesiología", active: true },
        { id: "esp-deportiva", name: "Rehabilitación deportiva", active: true },
      ],
      specialtyIds: {
        "pro-camila": ["esp-kinesiologia"],
        "pro-tomas": ["esp-kinesiologia", "esp-deportiva"],
      },
    },
  );
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await openAdminAgenda(page, "admin");
  await page.getByTestId("general-booking-edit").click();
  await page.locator('label[for="general-booking-mode-initial"]').click();
  await expect(page.getByTestId("general-booking-mode-error")).toHaveCount(0);
  await expect(page.getByText("Disponible cuando hay un solo profesional activo.")).toHaveCount(0);
  await expect(page.getByTestId("general-require-inprogress")).toHaveCount(0);
  await expect(page.getByTestId("general-initial-duration")).toBeVisible();
  await page.getByTestId("general-booking-save").click();
  await acceptAck(page, "actualizada");
  await expect(page.getByTestId("general-booking-summary")).toContainText("Fecha y hora");
  await expect(page.getByTestId("general-booking-summary")).not.toContainText("En curso");
  await page.reload();
  await page.getByTestId("nav-practice_settings").click();
  await page.getByRole("tab", { name: "Agenda" }).click();
  await expect(page.getByTestId("admin-agenda-panel")).toBeVisible();
  await expect(page.getByTestId("general-booking-summary")).toContainText("Fecha y hora");
});

test("C41 single practitioner kinesiology scenario keeps staff identity consistent", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const professionalName = "Kiara Prueba Demo";
  const professionalEmail = "kiara.prueba@centro-central.test";
  const patientName = "Paciente Prueba C41";
  await seedCentralPractice(page, ["pro-camila"]);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption("admin");
  await expect(page.locator("#signin-username")).not.toHaveValue("");
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("identity-shell")).toBeVisible();

  // Set up the sole linked professional with one active specialty through the UI.
  await openSidebarDestination(page, "nav-team");
  await expect(page.getByTestId("team-content")).toBeVisible();
  await page.getByTestId("team-specialty-create").click();
  await expect(page.getByRole("dialog", { name: "Nueva especialidad" })).toBeVisible();
  await page.locator("#team-specialty-name").fill("Kinesiología");
  await page.getByTestId("team-specialty-save").click();
  await acceptAck(page, "creada");
  const specialtyRow = page.getByTestId("team-specialty-row").filter({ hasText: "Kinesiología" });
  await expect(specialtyRow).toBeVisible();
  await expect(specialtyRow.getByTestId("team-specialty-status")).toHaveText("Activa");
  const specialtyId = await specialtyRow.getAttribute("data-specialty-id");
  expect(specialtyId).toBeTruthy();

  const originalRow = page.getByTestId("team-row").filter({ hasText: "Camila Rojas" });
  await expect(originalRow).toBeVisible();
  await originalRow.getByTestId("team-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar profesional" })).toBeVisible();
  await page.locator("#team-name").fill(professionalName);
  await page.locator("#team-email").fill(professionalEmail);
  await choosePredictive(page, "team-professional-specialties", "Kinesiología", specialtyId!);
  await page.getByTestId("team-save").click();
  await acceptAck(page, "actualizado");
  const editedRow = page.getByTestId("team-row").filter({ hasText: professionalName });
  await expect(editedRow).toBeVisible();
  await expect(editedRow.getByTestId("team-row-specialties")).toContainText("Kinesiología");

  const expectStaffIdentity = async () => {
    await expect(page.getByTestId("preview-session")).toContainText(
      `Sesión activa: ${professionalName}`,
    );
    await expect(page.getByTestId("user-menu-trigger")).toContainText(professionalName);
    await expect(page.getByTestId("user-menu-trigger")).toHaveAttribute(
      "aria-label",
      `Menú de usuario: ${professionalName}`,
    );
    await expect(page.getByTestId("identity-sidebar")).toContainText(
      `Sesión de ${professionalName}`,
    );
  };
  await expectStaffIdentity();
  await page.getByTestId("user-menu-trigger").click();
  await expect(page.getByTestId("user-menu-panel")).toBeVisible();
  await expect(page.getByTestId("user-menu-name")).toHaveText(professionalName);

  // The linked profile name persists when the administrator signs back in.
  await page.getByTestId("session-signout").click();
  await expect(page.locator("#signin-username")).not.toHaveValue("");
  await page.locator("#preview-scenario").selectOption("admin");
  await page.getByTestId("signin-submit").click();
  await expect(page.getByTestId("identity-shell")).toBeVisible();
  await expectStaffIdentity();

  // Create and assign two sample treatments to the sole professional.
  await openSidebarDestination(page, "nav-services");
  await expect(page.getByTestId("services-content")).toBeVisible();
  const treatments = [
    { name: "Kinesiología muestra uno", duration: "40", price: "$25.000" },
    { name: "Kinesiología muestra dos", duration: "50", price: "$32.000" },
  ];
  const treatmentIds: string[] = [];
  for (const treatment of treatments) {
    await page.getByTestId("svc-create").click();
    await expect(page.getByRole("dialog", { name: "Nuevo tratamiento" })).toBeVisible();
    await page.locator("#svc-name").fill(treatment.name);
    await page.getByTestId("svc-clinic-enabled").click();
    await page.locator("#svc-clinic-duration").fill(treatment.duration);
    const price = page.locator("#svc-clinic-price");
    await price.fill(treatment.price);
    await price.blur();
    await choosePredictive(page, "svc-assign-clinic", professionalName, "pro-camila");
    await page.getByTestId("svc-save").click();
    await acceptAck(page, "creado");
    await page.locator("#svc-search").fill(treatment.name);
    const row = page.getByTestId("service-row").filter({ hasText: treatment.name });
    await expect(row).toBeVisible();
    const treatmentId = await row.getAttribute("data-treatment-id");
    expect(treatmentId).toBeTruthy();
    treatmentIds.push(treatmentId!);
    await expect(row.getByTestId("service-clinic-state")).toContainText(
      `${treatment.duration} min`,
    );
    await expect(row.getByTestId("service-clinic-state")).toContainText(treatment.price);
    await expect(row.getByTestId("service-eligible-counts")).toContainText("Consulta 1");
  }

  // The sole professional's public mode is Fecha y hora.
  await openSidebarDestination(page, "nav-practice_settings");
  await page.getByRole("tab", { name: "Agenda" }).click();
  await expect(page.getByTestId("admin-agenda-panel")).toBeVisible();
  await expect(page.getByTestId("general-booking-summary")).toContainText("Fecha y hora");

  // Public booking offers date and time directly, without extra selectors.
  await openPublicBooking(page);
  await expect(page.getByTestId("booking-treatment")).toHaveCount(0);
  await expect(page.getByTestId("booking-specialty")).toHaveCount(0);
  await expect(page.getByTestId("booking-professional")).toHaveCount(0);
  await expect(page.getByTestId("booking-duration")).toHaveCount(0);
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await fillPatient(
    page,
    patientName,
    "12.345.678-5",
    "paciente.c41@demo.test",
    "+56 9 5555 4141",
  );
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  const consent = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(consent).toBeVisible();
  await completePublicBookingConsent(page);
  await expectConfirmationRevealed(page);
  await expect(page.getByTestId("booking-confirmation")).toHaveCount(1);
  await expect(page.getByTestId("booking-confirmation-when")).toHaveText(
    "01/02/2036 09:00",
  );
  await expect(page.getByTestId("booking-confirmation-professional")).toHaveText(
    professionalName,
  );

  // Acknowledge and return to the same administrator agenda.
  await closeReceipt(page);
  await page.getByTestId("mode-intranet").click();
  await expect(page.getByTestId("identity-shell")).toBeVisible();
  await expectStaffIdentity();
  await openSidebarDestination(page, "nav-agenda");
  await expect(page.getByTestId("agenda-summary")).toBeVisible();
  const bookedRow = page.getByTestId("staff-appointment-cita-1");
  await expect(bookedRow).toBeVisible();
  await expect(bookedRow).toContainText("01/02/2036 09:00");
  await expect(bookedRow).toContainText(patientName);
  await expect(bookedRow).toContainText("Confirmada");
  await bookedRow.getByTestId("staff-appointment-open-cita-1").click();
  const detail = page.getByTestId("staff-appointment-detail-cita-1");
  await expect(detail).toBeVisible();
  await expect(page.getByTestId("staff-detail-when")).toHaveText(
    "01/02/2036 09:00–10:00",
  );
  await expect(page.getByTestId("staff-detail-status")).toHaveText("Confirmada");
  await expect(detail.locator("dd", { hasText: professionalName })).toHaveText(
    professionalName,
  );
  await expect(detail).not.toContainText("Camila Rojas");

  // C42: newly generated staff appointment history uses the linked acting identity.
  await closeDetailDialog(page);
  await page.getByTestId("staff-booking-open").click();
  const staffBookingDialog = page.getByRole("dialog", { name: "Nueva reserva" });
  await expect(staffBookingDialog).toBeVisible();
  const staffTreatmentName = "Kinesiología muestra uno";
  const staffTreatmentId = treatmentIds[0]!;
  const treatmentInput = page.locator("#booking-treatment-input");
  await treatmentInput.fill(staffTreatmentName);
  await page.getByTestId(`booking-treatment-option-${staffTreatmentId}`).click();
  await expect(page.getByTestId(`booking-treatment-chip-${staffTreatmentId}`)).toBeVisible();
  await expect(page.locator("#booking-variant")).toHaveValue("clinic");
  await page.getByTestId("booking-date").fill("2036-02-02");
  await page.getByTestId("staff-booking-time").fill("10:00");
  await fillPatient(
    page,
    "Paciente Staff C42",
    "12.345.678-5",
    "paciente.c42@demo.test",
    "+56 9 5555 4242",
  );
  await page.getByTestId("booking-submit").click();
  await expect(staffBookingDialog).toHaveCount(0);
  await expect(page.getByTestId("operation-ack")).toHaveCount(1);
  await acceptAck(page, "Reserva confirmada");

  const staffRow = page.getByTestId("staff-appointment-cita-2");
  await expect(staffRow).toBeVisible();
  await expect(staffRow).toContainText("02/02/2036 10:00");
  await expect(staffRow).toContainText("Paciente Staff C42");
  await expect(staffRow).toContainText("Confirmada");
  await staffRow.getByTestId("staff-appointment-open-cita-2").click();
  const staffDetail = page.getByTestId("staff-appointment-detail-cita-2");
  await expect(staffDetail).toBeVisible();
  await expect(page.getByTestId("staff-detail-status")).toHaveText("Confirmada");
  await expect(page.getByTestId("staff-detail-when")).toHaveText(
    "02/02/2036 10:00–10:40",
  );

  // C43/C44: explicit consent send and copied shortcut share the code-free delivered link.
  await expect(page.getByTestId("consent-status-alert")).toContainText(
    "Consentimientos pendientes",
  );
  await expect(page.getByTestId("consent-status-purposes")).toContainText(
    "Pendiente: Atención, Datos personales y médicos",
  );
  await expect(page.getByTestId("consent-status-send")).toHaveText("Enviar enlace");
  await expect(page.locator('[data-testid^="qa-consent-email-consentreq-"]')).toHaveCount(0);
  await page.getByTestId("consent-status-send").click();
  await expect(page.getByTestId("operation-ack")).toHaveCount(1);
  await acceptAck(page, "Solicitud de consentimiento simulada");
  const consentMail = page.locator('[data-testid^="qa-consent-email-consentreq-"]');
  await expect(consentMail).toHaveCount(1);
  await expect(consentMail).toContainText("Solicitud de consentimiento");
  await expect(consentMail).toContainText("p***@demo.test");
  await expect(consentMail).toContainText("Correo simulado enviado");
  await expect(consentMail).toContainText("intento 1");
  await expect(consentMail).not.toContainText("paciente.c42@demo.test");
  await expect(consentMail).not.toContainText("Paciente Staff C42");
  await expect(consentMail).not.toContainText("direct-");

  // Copied shortcut is request-only and never exposes choices or private data.
  await page.getByTestId("consent-status-copy").click();
  await expect(page.getByTestId("operation-toast-message")).toHaveText("Enlace copiado.");
  const manualLink = await page.evaluate(() => navigator.clipboard.readText());
  const manualToken = new URL(manualLink).searchParams.get("consent") ?? "";
  expect(manualToken).toMatch(/^consent-central-res-cita-2-/);
  await closeDetailDialog(page);
  await page.evaluate((value) => {
    const url = new URL(window.location.href);
    url.searchParams.set("consent", value);
    window.history.pushState({ consent: value }, "", url.toString());
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, manualToken);
  await expect(page.getByTestId("invitation-enrollment")).toBeVisible();
  await expect(page.getByTestId("invitation-request-only")).toBeVisible();
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  await expect(page.locator("#invitation-consent-care-accept")).toHaveCount(0);
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  await expect(page.getByTestId("invitation-token-input")).toHaveCount(0);
  const manualText = (await page.getByTestId("invitation-enrollment").innerText()) ?? "";
  expect(manualText).not.toContain("Paciente Staff C42");
  expect(manualText).not.toContain(manualToken);
  await expect(page.getByTestId("invitation-request-email")).toHaveText(
    "Enviar enlace a mi correo",
  );
  await page.getByTestId("invitation-request-email").click();
  await expect(page.getByTestId("operation-ack")).toHaveCount(1);
  await acceptAck(page, "Si corresponde, recibirás un enlace en tu correo.");
  await expect(consentMail).toContainText("intento 2");
  await expect(page.getByTestId("invitation-request-only")).toBeVisible();
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  const legacyDirectGuess = manualToken.replace(/^consent-/, "direct-");
  await page.evaluate((value) => {
    const url = new URL(window.location.href);
    url.searchParams.set("consent", value);
    window.history.pushState({ consent: value }, "", url.toString());
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, legacyDirectGuess);
  await expect(page.getByTestId("invitation-outcome")).toHaveAttribute("data-status", "invalid");
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);

  const consentLinks = page.locator('[data-testid^="qa-consent-email-link-"]');
  await expect(consentLinks).toHaveCount(1);
  await expect(consentLinks).toContainText("Abrir enlace de consentimiento");
  await consentLinks.click();
  await expect(page.getByTestId("invitation-enrollment")).toBeVisible();
  const deliveredToken = new URL(page.url()).searchParams.get("consent") ?? "";
  expect(deliveredToken).not.toBe(manualToken);
  expect(deliveredToken).not.toBe(legacyDirectGuess);
  expect(deliveredToken).not.toContain(manualToken.replace(/^consent-/, ""));
  expect(deliveredToken).toMatch(/^email-cap-[0-9a-f-]{36}$/i);
  await expect(page.getByTestId("invitation-verified")).toBeVisible();
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  await expect(page.getByTestId("invitation-verify-code-hint")).toHaveCount(0);
  await expect(page.getByTestId("invitation-verified-name")).toHaveText("Paciente Staff C42");
  for (const purpose of ["care", "data", "marketing"]) {
    await expect(page.locator(`#invitation-consent-${purpose}-accept`)).not.toBeChecked();
    await expect(page.locator(`#invitation-consent-${purpose}-decline`)).not.toBeChecked();
  }
  await expect(page.getByTestId("invitation-consent-submit")).toBeDisabled();
  await expect(page.getByTestId("invitation-consent-confirmation")).toHaveCount(0);
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-consent-confirmation")).toHaveCount(1);
  await expect(page.getByTestId("invitation-saved-care")).toContainText("Aceptado");
  await expect(page.getByTestId("invitation-saved-data")).toContainText("Aceptado");
  await expect(page.getByTestId("invitation-saved-marketing")).toContainText("Rechazado");
  await expect(page.getByTestId("invitation-consent-submit")).toHaveCount(0);
  await page.getByTestId("invitation-history-toggle").click();
  const invitationHistory = page.getByTestId("invitation-history");
  await expect(invitationHistory.locator("li")).toHaveCount(3);
  await expect(
    invitationHistory.locator("li", { hasText: "Consentimiento para la atención · Aceptado" }),
  ).toHaveCount(1);
  await expect(
    invitationHistory.locator("li", {
      hasText: "Tratamiento de datos personales y médicos · Aceptado",
    }),
  ).toHaveCount(1);
  await expect(
    invitationHistory.locator("li", {
      hasText: "Comunicaciones de marketing (opcional) · Rechazado",
    }),
  ).toHaveCount(1);
  await page.getByTestId("public-back-intranet").click();
  await expect(page.getByTestId("agenda-summary")).toBeVisible();
  await expect(staffRow).toBeVisible();
  await expect(staffRow).not.toContainText("Consentimientos");
  await expect(page.getByTestId("staff-appointment-consent-cita-2")).toHaveCount(0);
  await expect(page.locator('[data-testid^="qa-consent-email-consentreq-"]')).toHaveCount(1);
  await staffRow.getByTestId("staff-appointment-open-cita-2").click();
  await expect(staffDetail).toBeVisible();
  await expect(page.getByTestId("consent-status-alert")).toHaveCount(0);

  await page.getByTestId("staff-action-edit-cita-2").click();
  const staffEditDialog = page.getByRole("dialog", { name: "Editar reserva" });
  await expect(staffEditDialog).toBeVisible();
  await page.getByTestId("staff-booking-time").fill("11:00");
  await page.getByTestId("booking-submit").click();
  await expect(staffEditDialog).toHaveCount(0);
  await expect(page.getByTestId("operation-ack")).toHaveCount(1);
  await acceptAck(page, "Reserva actualizada");
  await expect(staffDetail).toBeVisible();
  await expect(page.getByTestId("staff-detail-when")).toHaveText(
    "02/02/2036 11:00–11:40",
  );

  await page.getByTestId("staff-action-complete-cita-2").click();
  await expect(page.getByTestId("staff-detail-status")).toHaveText("Completada");
  await expect(staffRow).toContainText("Completada");
  await openStaffHistory(page);
  const staffHistory = page.getByTestId("staff-history");
  await expect(staffHistory.locator("li")).toHaveCount(3);
  for (const action of ["Reserva creada", "Reserva editada", "Estado actualizado"]) {
    const entry = staffHistory.locator("li", { hasText: action });
    await expect(entry).toContainText(professionalName);
    await expect(entry).toContainText("Administrador/a");
    await expect(entry).not.toContainText("Camila Rojas");
  }
  await expect(staffHistory).not.toContainText("Camila Rojas");
});

test("D-084 initial booking reschedule, staff edit and completion keep snapshot and avoid fake clinical treatment", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await seedCentralPractice(
    page,
    ["pro-camila"],
    agendaSettingsFixture({
      initialHomeEnabled: true,
      initialHomeSurchargeClp: 2000,
      initialBasePriceClp: 30000,
      showPublicPrices: false,
    }),
  );
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await openPublicBooking(page);
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.locator('label[for="booking-variant-clinic"]').click();
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await fillPatient(page, "Ana Staff", "12.345.678-5", "ana.staff@demo.test", "+56 9 5555 9999");
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  await completePublicBookingConsent(page);
  await expectConfirmationRevealed(page);
  await closeReceipt(page);

  await page.getByTestId("mode-intranet").click();
  await page.locator("#preview-scenario").selectOption("admin");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-agenda").click();
  await expect(page.getByTestId("staff-clinical-card")).toBeVisible();
  const row = page.getByTestId("staff-appointment-cita-1");
  await expect(row).toContainText("Reserva inicial");
  await expect(row).toContainText("Consulta");
  await expect(row).toContainText("60 min");
  await expect(row).toContainText("$30.000");
  await row.getByTestId("staff-appointment-open-cita-1").click();
  await expect(page.getByTestId("staff-appointment-total-cita-1")).toHaveText("$30.000");
  await expect(page.getByTestId("staff-detail-when")).toContainText("01/02/2036 09:00–10:00");
  await expect(page.getByTestId("staff-appointment-kind-cita-1")).toHaveText("Reserva inicial");
  await expect(page.getByTestId("staff-appointment-modality-cita-1")).toHaveText("Consulta");
  await expect(page.getByTestId("staff-appointment-duration-cita-1")).toHaveText("60 min");
  await expect(page.getByTestId("staff-appointment-treatments-cita-1")).toHaveCount(0);
  await page.getByTestId("staff-action-edit-cita-1").click();
  const editDialog = page.getByRole("dialog", { name: "Editar reserva" });
  await expect(editDialog).toBeVisible();
  await expect(editDialog.getByTestId("booking-treatment")).toHaveCount(0);
  await expect(editDialog.getByTestId("booking-duration")).toContainText("60 min");
  await expect(page.getByTestId("booking-price-reason")).toHaveCount(0);
  await page.locator("#booking-date").fill("2036-02-02");
  await page.getByTestId("staff-booking-time").fill("10:00");
  await page.locator("#booking-variant").selectOption("home");
  await page.locator("#booking-address").fill("Av. Siempre Viva 742");
  await page.locator("#booking-sector").selectOption("sec-norte");
  await page.getByTestId("booking-coverage-confirm").check();
  await expect(page.getByTestId("booking-total")).toHaveText("$32.000");
  await expect(page.getByTestId("booking-total-change")).toContainText("$30.000");
  await page.getByTestId("booking-submit").click();
  await expect(editDialog).toHaveCount(0);
  await acceptAck(page, "Reserva actualizada");
  await expect(page.getByTestId("staff-detail-when")).toContainText("02/02/2036 10:00–11:00");
  await expect(page.getByTestId("staff-appointment-kind-cita-1")).toHaveText("Reserva inicial");
  await expect(page.getByTestId("staff-appointment-modality-cita-1")).toHaveText("Domicilio");
  await expect(page.getByTestId("staff-appointment-duration-cita-1")).toHaveText("60 min");
  await expect(row).toContainText("02/02/2036 10:00");
  await expect(row).toContainText("Domicilio");
  await expect(row).toContainText("$32.000");
  await expect(row).toContainText("60 min");
  await page.getByTestId("staff-action-complete-cita-1").click();
  await expect(row).toContainText("Completada");
  await expect(page.getByTestId("staff-open-clinical-cita-1")).toHaveCount(0);
  await expect(page.getByTestId("staff-appointment-detail-cita-1")).toContainText("Completada");
  await closeDetailDialog(page);
  await page.getByTestId("agenda-date").fill("2036-02-02");
  await page.getByTestId("agenda-view-day").click();
  await page.getByTestId("agenda-detail-cita-1").click();
  await expect(page.getByTestId("staff-appointment-detail-cita-1")).toBeVisible();
  await expect(page.getByTestId("staff-open-clinical-cita-1")).toHaveCount(0);
  await expect(page.getByTestId("staff-appointment-detail-cita-1")).toContainText("Completada");
});

test("D-084 completed initial appointment keeps authorized clinical recording with blank treatment and denies unauthorized patient", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await seedCentralPractice(page, ["pro-tomas"]);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.getByTestId("mode-public").click();
  await openPatientSignInForBooking(page, "camila.munoz@demo.test");
  await page.locator("#booking-date").fill("2036-02-01");
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await page.locator("#booking-given-name").fill("Camila");
  await page.locator("#booking-rut").fill("13579246-2");
  await page.locator("#booking-phone").fill("+56 9 1111 0002");
  await expect(page.locator("#booking-email")).toHaveValue("camila.munoz@demo.test");
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  const camilaConsent = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(camilaConsent).toBeVisible();
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(camilaConsent).toHaveCount(0);
  await expectConfirmationRevealed(page);
  await closeReceipt(page);
  await page.getByTestId("patient-access-signout").click();
  await openPatientSignInForBooking(page, "sofia.araya@demo.test");
  await page.locator("#booking-date").fill("2036-02-01");
  await page.getByTestId("booking-slot-2036-02-01T11:00").click();
  await page.locator("#booking-given-name").fill("Sofía");
  await page.locator("#booking-rut").fill("11111111-1");
  await page.locator("#booking-phone").fill("+56 9 1111 0003");
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  const sofiaConsent = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(sofiaConsent).toBeVisible();
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.getByTestId("booking-consent-confirm").click();
  await expect(sofiaConsent).toHaveCount(0);
  await expectConfirmationRevealed(page);
  await closeReceipt(page);

  await page.getByTestId("mode-intranet").click();
  await page.locator("#preview-scenario").selectOption("professional");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-agenda").click();
  await expect(page.getByTestId("agenda-summary")).toBeVisible();
  for (const id of ["cita-1", "cita-2"]) {
    const row = page.getByTestId("staff-appointment-" + id);
    await row.getByTestId("staff-appointment-open-" + id).click();
    await page.getByTestId("staff-action-complete-" + id).click();
    await expect(row).toContainText("Completada");
    await closeDetailDialog(page);
  }

  // Authorized verified patient: existing clinical entry prefilled with blank treatment.
  await page.getByTestId("staff-appointment-open-cita-1").click();
  await page.getByTestId("staff-open-clinical-cita-1").click();
  const form = page.getByTestId("clinical-attendance-form");
  await expect(form).toBeVisible();
  await expect(page.locator("#clinical-attendance-description")).toHaveValue("");
  await expect(page.locator("#clinical-attendance-date")).toHaveValue("2036-02-01");
  await expect(page.locator("#clinical-attendance-time")).toHaveValue("09:00");
  await expect(page.locator("#clinical-attendance-location")).toHaveValue("clinic");
  await expect(page.locator("#clinical-attendance-appointment")).toHaveValue("cita-1");
  await expect(page.locator('[data-testid^="clinical-attendance-chip-"]')).toHaveCount(0);
  await page.locator("#clinical-attendance-description").fill("Atención inicial real registrada");
  const treatmentInput = page.locator("#clinical-attendance-treatments-input");
  await treatmentInput.fill("lumbar");
  await expect(page.getByTestId("clinical-attendance-treatments-listbox")).toBeVisible();
  await treatmentInput.press("Enter");
  await expect(page.getByTestId("clinical-attendance-treatments-chip-tr-lumbar")).toBeVisible();
  await page.getByTestId("clinical-attendance-save").click();
  await acceptAck(page, "Atención completada registrada");
  await expect(page.getByTestId("clinical-attendance-form")).toHaveCount(0);

  // Authorized verified appointment also exposes the clinical action from the calendar detail.
  await page.getByTestId("nav-agenda").click();
  await expect(page.getByTestId("agenda-summary")).toBeVisible();
  await page.getByTestId("agenda-date").fill("2036-02-01");
  await page.getByTestId("agenda-view-day").click();
  await page.getByTestId("agenda-detail-cita-1").click();
  await expect(page.getByTestId("staff-appointment-detail-cita-1")).toBeVisible();
  await expect(page.getByTestId("staff-open-clinical-cita-1")).toBeVisible();
  await closeDetailDialog(page);

  // Unauthorized verified patient: absent clinical action from list and calendar detail.
  await page.getByTestId("staff-appointment-open-cita-2").click();
  await expect(page.getByTestId("staff-appointment-detail-cita-2")).toBeVisible();
  await expect(page.getByTestId("staff-open-clinical-cita-2")).toHaveCount(0);
  await expect(page.getByTestId("clinical-context-denied")).toHaveCount(0);
  await closeDetailDialog(page);
  await page.getByTestId("agenda-detail-cita-2").click();
  await expect(page.getByTestId("staff-appointment-detail-cita-2")).toBeVisible();
  await expect(page.getByTestId("staff-open-clinical-cita-2")).toHaveCount(0);
});

test("C21 admin booking settings modal stays bounded and operable at narrow light and dark viewports", async ({
  page,
}) => {
  test.setTimeout(150_000);
  await seedCentralPractice(page, ["pro-camila", "pro-tomas"]);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await openAdminAgenda(page, "admin");
  await page.setViewportSize({ width: 390, height: 560 });

  const edit = page.getByTestId("general-booking-edit");
  const dialog = page.getByRole("dialog", { name: "Reservas en línea" });
  const close = dialog.getByRole("button", { name: "Cerrar" });
  const save = page.getByTestId("general-booking-save");
  const cancel = page.getByTestId("general-booking-cancel");
  const guardText = page.getByText(
    "Asigna al menos una especialidad activa a un profesional activo para usar Fecha y hora.",
  );
  async function expectControlsVisible() {
    for (const item of [close, save, cancel]) {
      await expect(item).toBeInViewport();
      const box = await item.boundingBox();
      expect(box).not.toBeNull();
      if (box) {
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(560);
      }
    }
  }

  await edit.click();
  await expect(dialog).toBeVisible();
  await page.locator('label[for="general-booking-mode-initial"]').click();
  await page.locator('label[for="general-initial-home"]').click();
  const fee = page.getByTestId("general-initial-home-fee");
  await expect(fee).toBeVisible();
  await expect(guardText).toHaveCount(1);
  await expectControlsVisible();
  await fee.scrollIntoViewIfNeeded();
  await expect(fee).toBeInViewport();
  await expectControlsVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await save.click();
  await expect(guardText).toHaveCount(1);
  await expect(dialog).toBeVisible();
  await close.click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toBeVisible();
  await page.getByTestId("admin-unsaved-discard").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("general-booking-summary")).toContainText("Por tratamiento");
  await expect(edit).toBeFocused();

  // Dark theme: same bounded controls, real dirty guard and keyboard/Escape paths.
  await page.getByTestId("theme-toggle").first().click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await edit.click();
  await expect(dialog).toBeVisible();
  await page.locator('label[for="general-booking-mode-initial"]').click();
  await page.locator('label[for="general-initial-home"]').click();
  await expectControlsVisible();
  const feeDark = page.getByTestId("general-initial-home-fee");
  await feeDark.scrollIntoViewIfNeeded();
  await expect(feeDark).toBeInViewport();
  await expectControlsVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("admin-unsaved-confirm")).toBeVisible();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("admin-unsaved-confirm")).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await close.click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toBeVisible();
  await page.getByTestId("admin-unsaved-discard").click();
  await expect(dialog).toHaveCount(0);
  await expect(edit).toBeFocused();
  await expect(page.getByTestId("general-booking-summary")).toContainText("Por tratamiento");

  // Clean Escape closes and returns focus.
  await edit.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(edit).toBeFocused();
});

test("C21 admin bounded modal preserves valid sole-clinician save/reload, draft cancel and desktop short form", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await seedCentralPractice(page, ["pro-camila"]);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await openAdminAgenda(page, "admin");
  await page.setViewportSize({ width: 1280, height: 800 });
  const edit = page.getByTestId("general-booking-edit");
  const dialog = page.getByRole("dialog", { name: "Reservas en línea" });
  await edit.click();
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box?.width ?? 0).toBeLessThanOrEqual(448);
  await page.locator('label[for="general-initial-home"]').click();
  await page.getByTestId("general-initial-home-fee").fill("2500");
  await page.getByTestId("general-booking-save").click();
  await acceptAck(page, "actualizada");
  await expect(page.getByTestId("general-booking-summary")).toContainText("Fecha y hora");
  await page.reload();
  await page.getByTestId("nav-practice_settings").click();
  await page.getByRole("tab", { name: "Agenda" }).click();
  await expect(page.getByTestId("admin-agenda-panel")).toBeVisible();
  await page.getByTestId("general-booking-edit").click();
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("general-initial-home")).toBeChecked();
  await expect(page.getByTestId("general-initial-home-fee")).toHaveValue("$2.500");

  // Cancel preserves persisted draft; keep-editing retains in-progress value.
  await page.getByTestId("general-initial-home-fee").fill("9999");
  await page.getByTestId("general-booking-cancel").click();
  await expect(page.getByTestId("admin-unsaved-confirm")).toBeVisible();
  await page.getByTestId("admin-unsaved-keep").click();
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("general-initial-home-fee")).toHaveValue("9999");
  await page.getByTestId("general-booking-cancel").click();
  await page.getByTestId("admin-unsaved-discard").click();
  await expect(dialog).toHaveCount(0);
  await page.getByTestId("general-booking-edit").click();
  await expect(page.getByTestId("general-initial-home-fee")).toHaveValue("$2.500");

  // Desktop short catalog form fits without unnecessary vertical scrollbar.
  await page.locator('label[for="general-booking-mode-catalog"]').click();
  await expect(page.getByTestId("general-initial-settings")).toHaveCount(0);
  const bodyMetrics = await dialog.evaluate((el) => {
    const body = el.querySelector<HTMLElement>("div.flex-1");
    return body
      ? { scrollHeight: body.scrollHeight, clientHeight: body.clientHeight }
      : null;
  });
  expect(bodyMetrics).not.toBeNull();
  if (bodyMetrics) {
    expect(bodyMetrics.scrollHeight).toBeLessThanOrEqual(bodyMetrics.clientHeight + 1);
  }
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("admin-unsaved-confirm")).toBeVisible();
  await page.getByTestId("admin-unsaved-discard").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("general-booking-summary")).toContainText("Fecha y hora");
  await expect(edit).toBeFocused();
});

test("D-100 contextual help explains agenda settings without changing values or saving", async ({
  page,
}) => {
  test.setTimeout(150_000);
  await seedCentralPractice(page, ["pro-camila"]);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openAdminAgenda(page, "admin");
  const panel = page.getByTestId("admin-agenda-panel");
  const tooltip = page.getByRole("tooltip");

  for (const name of [
    "Horario semanal",
    "Anticipación de reservas",
    "Reservas en línea y gestión de citas",
    "Permisos de bloqueo",
    "Profesional",
  ]) {
    await expect(
      panel.getByRole("button", { name: `Información: ${name}`, exact: true }),
    ).toBeVisible();
  }
  const summaryBefore = await panel.innerText();
  const hoursHelp = panel.getByRole("button", {
    name: "Información: Horario semanal",
    exact: true,
  });
  await hoursHelp.hover();
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toContainText("Define los días y las horas de atención de la consulta.");
  await tooltip.hover();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tooltip).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await hoursHelp.focus();
  await expect(tooltip).toBeVisible();
  await expect(hoursHelp).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(tooltip).toHaveCount(0);
  await expect(hoursHelp).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await panel.innerText()).toBe(summaryBefore);

  await selectProfessional(page, "Camila", "camila");
  for (const name of [
    "Horario semanal propio",
    "Anticipación de reservas propia",
    "Permisos de bloqueo propios",
  ]) {
    await expect(
      panel.getByRole("button", { name: `Información: ${name}`, exact: true }),
    ).toBeVisible();
  }

  const summaryBeforeModal = await page.getByTestId("general-booking-summary").innerText();
  await page.getByTestId("general-booking-edit").click();
  const dialog = page.getByRole("dialog", { name: "Reservas en línea" });
  await expect(dialog).toBeVisible();
  for (const name of [
    "Forma de reserva",
    "Duración predeterminada (min)",
    "Modalidades",
    "Precio de la consulta (opcional)",
    "Mostrar precios en reservas públicas",
    "Antelación mínima para cancelar o reprogramar (horas)",
    "Intervalo entre horas de inicio (minutos)",
  ]) {
    await expect(
      dialog.getByRole("button", { name: `Información: ${name}`, exact: true }),
    ).toBeVisible();
  }
  await expect(
    dialog.getByRole("button", { name: "Información: Recargo a domicilio", exact: true }),
  ).toHaveCount(0);
  await page.locator('label[for="general-initial-home"]').click();
  await expect(page.getByTestId("general-initial-home-fee")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Información: Recargo a domicilio", exact: true }),
  ).toBeVisible();

  const modeHelp = dialog.getByRole("button", {
    name: "Información: Forma de reserva",
    exact: true,
  });
  const durationHelp = dialog.getByRole("button", {
    name: "Información: Duración predeterminada (min)",
    exact: true,
  });
  await modeHelp.focus();
  await expect(tooltip).toContainText("Por tratamiento, el paciente elige el tratamiento antes de ver los horarios.");
  await durationHelp.focus();
  await expect(page.getByRole("tooltip")).toHaveCount(1);
  await expect(tooltip).toContainText("Tiempo reservado para cada consulta inicial.");
  await page.keyboard.press("Escape");
  await expect(tooltip).toHaveCount(0);
  await expect(dialog).toBeVisible();

  await dialog.getByRole("button", { name: "Información: Forma de reserva", exact: true }).click();
  await expect(tooltip).toBeVisible();
  await dialog.getByRole("heading", { name: "Reservas en línea" }).click();
  await expect(tooltip).toHaveCount(0);
  await expect(dialog).toBeVisible();

  await dialog.getByRole("button", { name: "Información: Recargo a domicilio", exact: true }).click();
  await expect(tooltip).toContainText("Monto adicional por la atención a domicilio");
  await page.keyboard.press("Escape");
  await expect(tooltip).toHaveCount(0);
  await expect(dialog).toBeVisible();

  await expect(page.getByTestId("general-initial-duration")).toHaveValue("60");
  await expect(page.getByTestId("general-initial-home-fee")).toHaveValue("");
  await expect(page.getByTestId("general-cutoff-input")).toHaveValue("3");
  await expect(page.getByTestId("general-interval-input")).toHaveValue("15");
  await expect(page.getByTestId("operation-ack")).toHaveCount(0);
  await expect(page.getByTestId("general-booking-summary")).toHaveText(summaryBeforeModal);
});

test.describe("D-100 contextual help on touch in admin agenda", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 560 } });

  test("opens by tap, closes outside and keeps the parent modal open on Escape", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await seedCentralPractice(page, ["pro-camila"]);
    await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
    await openAdminAgenda(page, "admin");
    await page.getByTestId("theme-toggle").first().tap();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    const panel = page.getByTestId("admin-agenda-panel");
    const help = panel.getByRole("button", {
      name: "Información: Horario semanal",
      exact: true,
    });
    const tooltip = page.getByRole("tooltip");
    await help.scrollIntoViewIfNeeded();
    await help.tap();
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText("Define los días y las horas de atención de la consulta.");
    const summaryBox = await tooltip.boundingBox();
    expect(summaryBox).not.toBeNull();
    if (summaryBox) {
      expect(summaryBox.x).toBeGreaterThanOrEqual(0);
      expect(summaryBox.y).toBeGreaterThanOrEqual(0);
      expect(summaryBox.x + summaryBox.width).toBeLessThanOrEqual(390);
      expect(summaryBox.y + summaryBox.height).toBeLessThanOrEqual(560);
    }
    await help.tap();
    await expect(tooltip).toHaveCount(0);

    await help.tap();
    await expect(tooltip).toBeVisible();
    await panel.getByText("Ajustes generales", { exact: true }).tap();
    await expect(tooltip).toHaveCount(0);

    await page.getByTestId("general-booking-edit").tap();
    const dialog = page.getByRole("dialog", { name: "Reservas en línea" });
    await expect(dialog).toBeVisible();
    const intervalHelp = dialog.getByRole("button", {
      name: "Información: Intervalo entre horas de inicio (minutos)",
      exact: true,
    });
    await intervalHelp.scrollIntoViewIfNeeded();
    await intervalHelp.tap();
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText("Separación entre las horas ofrecidas para empezar.");
    const modalBox = await tooltip.boundingBox();
    expect(modalBox).not.toBeNull();
    if (modalBox) {
      expect(modalBox.x).toBeGreaterThanOrEqual(0);
      expect(modalBox.y).toBeGreaterThanOrEqual(0);
      expect(modalBox.x + modalBox.width).toBeLessThanOrEqual(390);
      expect(modalBox.y + modalBox.height).toBeLessThanOrEqual(560);
    }
    await page.keyboard.press("Escape");
    await expect(tooltip).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId("general-interval-input")).toHaveValue("15");
    await expect(page.getByTestId("operation-ack")).toHaveCount(0);
    await page.getByTestId("general-booking-cancel").tap();
    await expect(dialog).toHaveCount(0);
  });
});

test("C23 public consent modal stays bounded with refusal, cancel/close, Escape, failure and retry in light narrow viewport", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.setViewportSize({ width: 390, height: 560 });
  await page.goto("/preview?qa=tools");
  await openPublicBooking(page);
  await fillPublicBookingDraft(page, "Ana Consent", "ana.consent@demo.test", "09:00");
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  const dialog = page.getByRole("dialog", { name: "Consentimientos" });
  const close = dialog.getByRole("button", { name: "Cerrar" });
  const heading = dialog.getByRole("heading", { name: "Consentimientos" });
  const cancel = page.getByTestId("booking-consent-cancel");
  const confirm = page.getByTestId("booking-consent-confirm");
  async function expectChromeVisible(includeConfirm = true) {
    for (const item of [heading, close, cancel, ...(includeConfirm ? [confirm] : [])]) {
      await expect(item).toBeInViewport();
      const box = await item.boundingBox();
      expect(box).not.toBeNull();
      if (box) {
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(560);
      }
    }
  }

  await expect(dialog).toBeVisible();
  await expectChromeVisible();
  await expect(confirm).toBeDisabled();
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await expect(page.locator("#invitation-privacy-toggle")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  for (const purpose of ["care", "data", "marketing"]) {
    await expect(page.locator(`#invitation-consent-${purpose}-accept`)).not.toBeChecked();
    await expect(page.locator(`#invitation-consent-${purpose}-decline`)).not.toBeChecked();
  }
  const lastChoice = page.locator("#invitation-consent-marketing-decline");
  await lastChoice.scrollIntoViewIfNeeded();
  await expect(lastChoice).toBeInViewport();
  await expectChromeVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

  await page.locator("#invitation-privacy-toggle").click();
  await expect(page.locator("#invitation-privacy-content")).toBeVisible();
  await expect(page.getByTestId("invitation-privacy-notice")).toContainText(
    "v1.1-borrador-2026-12",
  );
  await expectChromeVisible();
  await page.locator("#invitation-consent-care-decline").check();
  await page.locator("#invitation-consent-data-accept").check();
  const refusal = page.getByTestId("booking-consent-refusal");
  await refusal.scrollIntoViewIfNeeded();
  await expect(refusal).toBeVisible();
  await expect(refusal).toContainText(
    "Para reservar en línea, se requieren las autorizaciones de atención y datos. Puedes contactar a la consulta.",
  );
  await expect(confirm).toBeDisabled();
  await expectChromeVisible();

  // Pointer Cancelar preserves draft and returns focus to the submit trigger.
  await cancel.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("booking-confirmation")).toHaveCount(0);
  await expect(page.locator("#booking-given-name")).toHaveValue("Ana Consent");
  await expect(page.getByTestId("booking-slot-2036-02-01T09:00")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByTestId("booking-submit")).toBeFocused();

  // Reopen: choices retained; pointer Close returns focus and preserves draft.
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toBeVisible();
  await expect(confirm).toBeDisabled();
  await expectChromeVisible();
  await close.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("#booking-given-name")).toHaveValue("Ana Consent");
  await expect(page.getByTestId("booking-submit")).toBeFocused();

  // Reopen for focus containment and Escape.
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toBeVisible();
  for (let index = 0; index < 6; index += 1) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() =>
        Boolean(document.activeElement?.closest('[role="dialog"]')),
      ),
    ).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("#booking-given-name")).toHaveValue("Ana Consent");
  await expect(page.getByTestId("booking-submit")).toBeFocused();

  // Correct choices, optional marketing declined, simulated save failure, retry once.
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toBeVisible();
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await expect(page.getByTestId("booking-consent-refusal")).toHaveCount(0);
  await expect(confirm).toBeEnabled();
  const failure = page.getByTestId("booking-consent-simulate-failure");
  await failure.scrollIntoViewIfNeeded();
  await failure.check();
  await expectChromeVisible();
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("booking-confirmation")).toHaveCount(0);
  await expect(page.getByTestId("booking-error")).toContainText("No se pudo guardar");
  await expect(page.locator("#booking-given-name")).toHaveValue("Ana Consent");
  await expect(page.getByTestId("booking-slot-2036-02-01T09:00")).toBeVisible();

  await page.getByTestId("booking-submit").click();
  await expect(dialog).toBeVisible();
  await expect(page.locator("#invitation-consent-care-accept")).toBeChecked();
  await expect(page.locator("#invitation-consent-data-accept")).toBeChecked();
  await expect(page.locator("#invitation-consent-marketing-decline")).toBeChecked();
  await page.getByTestId("booking-consent-simulate-failure").uncheck();
  await expectChromeVisible();
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  await expectConfirmationRevealed(page);
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText(
    "01/02/2036 09:00",
  );

  // Exactly one persisted record after rollback/retry.
  await closeReceipt(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByTestId("mode-intranet").click();
  await page.locator("#preview-scenario").selectOption("professional");
  await expect(page.locator("#signin-username")).not.toHaveValue("");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-agenda").click();
  await expect(page.getByTestId("agenda-summary")).toBeVisible();
  await expect(page.locator('[data-testid^="staff-appointment-cita-"]')).toHaveCount(1);
});

test("C23 public initial consent modal bounded dark narrow and desktop proof stage short appearance", async ({
  page,
}) => {
  test.setTimeout(150_000);
  await seedCentralPractice(page, ["pro-camila"]);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.setViewportSize({ width: 390, height: 560 });
  await page.goto("/preview?qa=tools");
  await page.getByTestId("mode-public").click();
  await page.getByTestId("theme-toggle").first().click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await openPublicBooking(page);
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await fillPatient(page, "Ana Inicial Modal", "12.345.678-5", "ana.inicial.modal@demo.test", "+56 9 5555 3333");
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  const dialog = page.getByRole("dialog", { name: "Consentimientos" });
  const close = dialog.getByRole("button", { name: "Cerrar" });
  const cancel = page.getByTestId("booking-consent-cancel");
  const confirm = page.getByTestId("booking-consent-confirm");
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("invitation-pending")).toHaveCount(0);
  await expect(page.locator("#invitation-privacy-toggle")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  for (const item of [
    dialog.getByRole("heading", { name: "Consentimientos" }),
    close,
    cancel,
    confirm,
  ]) {
    await expect(item).toBeInViewport();
  }
  for (const purpose of ["care", "data", "marketing"]) {
    await expect(page.locator(`#invitation-consent-${purpose}-accept`)).not.toBeChecked();
    await expect(page.locator(`#invitation-consent-${purpose}-decline`)).not.toBeChecked();
  }
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-accept").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  for (const item of [close, cancel, confirm]) {
    await expect(item).toBeInViewport();
  }
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  await expectConfirmationRevealed(page);
  await expect(page.getByTestId("booking-confirmation")).not.toContainText("Reserva inicial");
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText(
    "01/02/2036 09:00",
  );

  // Short desktop proof stage keeps existing modal width and no unnecessary scrollbar.
  await closeReceipt(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByTestId("mode-intranet").click();
  await page.getByTestId("mode-public").click();
  await openPublicBooking(page);
  await page.getByTestId("booking-date").fill("2036-02-02");
  await page.getByTestId("booking-slot-2036-02-02T09:00").click();
  await fillPatient(page, "Ana Desktop Proof", "12.345.678-5", "ana.desktop.proof@demo.test", "+56 9 5555 4444");
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  const desktopDialog = page.getByRole("dialog", { name: "Consentimientos" });
  await expect(desktopDialog).toBeVisible();
  const box = await desktopDialog.boundingBox();
  expect(box?.width ?? 0).toBeLessThanOrEqual(448);
  const bodyMetrics = await desktopDialog.evaluate((el) => {
    const body = el.querySelector<HTMLElement>("div.flex-1");
    return body
      ? { scrollHeight: body.scrollHeight, clientHeight: body.clientHeight }
      : null;
  });
  expect(bodyMetrics).not.toBeNull();
  if (bodyMetrics) {
    expect(bodyMetrics.scrollHeight).toBeLessThanOrEqual(bodyMetrics.clientHeight + 1);
  }
  for (const item of [
    desktopDialog.getByRole("button", { name: "Cerrar" }),
    page.getByTestId("booking-consent-cancel"),
  ]) {
    await expect(item).toBeInViewport();
  }
  await page.getByTestId("booking-consent-cancel").click();
  await expect(desktopDialog).toHaveCount(0);
  await expect(page.getByTestId("booking-submit")).toBeFocused();
  await expect(page.locator("#booking-given-name")).toHaveValue("Ana Desktop Proof");
});

test("C19 public initial confirmation syncs matching reschedule/cancel and isolates other tokens and failures", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await seedCentralPractice(
    page,
    ["pro-camila"],
    agendaSettingsFixture({
      initialHomeEnabled: true,
      initialHomeSurchargeClp: 2000,
      initialBasePriceClp: 30000,
      showPublicPrices: false,
    }),
  );
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await openPublicBooking(page);
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.locator('label[for="booking-variant-clinic"]').click();
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await fillPatient(page, "Ana Sync", "12.345.678-5", "ana.sync@demo.test", "+56 9 5555 1111");
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  await completePublicBookingConsent(page);
  await expectConfirmationRevealed(page);
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText(
    "01/02/2036 09:00",
  );
  await expect(page.getByTestId("booking-confirmation")).not.toContainText("$30.000");

  // Return home for a clean second booking B while A remains modifiable by its private link.
  await closeReceipt(page);
  await expect(page.getByTestId("booking-form")).toHaveCount(0);
  await enterGuestBooking(page);
  await expect(page.getByTestId("booking-form")).toBeVisible();
  await expect(page.locator("#booking-given-name")).toHaveCount(0);
  await expect(page.getByTestId("booking-submit")).toHaveCount(0);
  await page.locator('label[for="booking-variant-home"]').click();
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.locator("#booking-address").fill("Av. Siempre Viva 742");
  await page.locator("#booking-sector").selectOption("sec-norte");
  await page.getByTestId("booking-coverage-confirm").check();
  await page.getByTestId("booking-slot-2036-02-01T10:00").click();
  await expect(page.locator("#booking-given-name")).toHaveValue("");
  await fillPatient(page, "Ana Sync", "12.345.678-5", "ana.sync@demo.test", "+56 9 5555 1111");
  await page.getByTestId("booking-submit").click();
  await completePublicBookingConsent(page);
  await expectConfirmationRevealed(page);
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText(
    "01/02/2036 10:00",
  );
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText("Domicilio");
  await expect(page.getByTestId("confirmation-breakdown-surcharge")).toHaveText("$2.000");
  await expect(page.getByTestId("confirmation-breakdown-total")).toHaveCount(0);
  await expect(page.getByTestId("booking-confirmation")).not.toContainText("$30.000");

  const manageDialog = page.getByRole("dialog", { name: "Gestionar mi reserva" });
  await closeReceipt(page);
  const links = page.locator('[data-testid^="qa-synthetic-email-link-"]');
  await expect(links).toHaveCount(2);
  // Opening A's private link keeps B's summary untouched.
  await links.nth(0).click();
  await expect(manageDialog).toBeVisible();
  await expect(page.getByTestId("manage-token-input")).toHaveCount(0);
  await expect(page.getByTestId("manage-summary")).toContainText("01/02/2036 09:00");
  await page.getByTestId("manage-reschedule-open").click();
  await expect(page.getByTestId("manage-reschedule-panel")).not.toContainText("Conserva profesional");
  await page.getByTestId("manage-date").fill("2036-02-03");
  await page.getByTestId("manage-slot-2036-02-03T09:00").click();
  await page.getByTestId("manage-reschedule-submit").click();
  await acceptAck(page, "reprogramada");
  await expect(page.getByTestId("manage-summary")).toContainText("03/02/2036 09:00");
  await manageDialog.getByRole("button", { name: "Cerrar" }).click();
  await expect(manageDialog).toHaveCount(0);
  await expect(page.getByTestId("booking-button")).toBeFocused();

  // Opening B's link shows its own unchanged slot and hidden price policy.
  await links.nth(1).click();
  await expect(manageDialog).toBeVisible();
  await expect(page.getByTestId("manage-summary")).toContainText("01/02/2036 10:00");
  await expect(page.getByTestId("manage-summary")).toContainText("Domicilio");
  await expect(page.getByTestId("manage-total")).toHaveCount(0);
  await page.getByTestId("manage-reschedule-open").click();
  await page.getByTestId("manage-date").fill("2036-02-02");
  await page.getByTestId("manage-slot-2036-02-02T08:00").click();
  await page.getByTestId("manage-reschedule-submit").click();
  await acceptAck(page, "reprogramada");
  await expect(page.getByTestId("manage-summary")).toContainText("02/02/2036 08:00");
  await expect(page.getByTestId("manage-summary")).toContainText("Domicilio");
  await expect(page.getByTestId("manage-total")).toHaveCount(0);

  // Conflict keeps the original scheduled slot.
  await page.getByTestId("manage-reschedule-open").click();
  await page.getByTestId("manage-date").fill("2036-02-04");
  await page.getByTestId("manage-slot-2036-02-04T09:00").click();
  await page.getByTestId("manage-simulate-conflict").check();
  await page.getByTestId("manage-reschedule-submit").click();
  await expect(page.getByTestId("manage-reschedule-error")).toContainText(
    "La reserva original se mantiene",
  );
  await expect(page.getByTestId("manage-summary")).toContainText("02/02/2036 08:00");
  await expect(page.getByTestId("manage-status")).toHaveText("Confirmada");
  await page.getByTestId("manage-reschedule-cancel").click();

  // Cancel transitions to the acknowledgement and returns to updated detail.
  await page.getByTestId("manage-cancel").click();
  await page.getByTestId("manage-cancel-confirm-yes").click();
  await acceptAck(page, "cancelada");
  await expect(page.getByTestId("manage-status")).toHaveText("Cancelada");
  await expect(page.getByTestId("manage-summary")).toContainText("02/02/2036 08:00");
  await expect(page.getByTestId("manage-summary")).toContainText("Domicilio");
  await expect(page.getByTestId("manage-total")).toHaveCount(0);
  await manageDialog.getByRole("button", { name: "Cerrar" }).click();
  await expect(manageDialog).toHaveCount(0);
  await expect(page.getByTestId("booking-button")).toBeFocused();
});

test("C20 wide management modal bounded close/action and scroll in constrained narrow viewport", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.setViewportSize({ width: 390, height: 560 });
  await page.goto("/preview?qa=tools");
  await openPublicBooking(page);
  await fillPublicBookingDraft(page, "Ana Overlay", "ana.overlay@demo.test", "09:00");
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  await completePublicBookingConsent(page);
  await expectConfirmationRevealed(page);
  await closeReceipt(page);
  await page.getByTestId("theme-toggle").first().click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await openManageFromLanding(page);
  const manageDialog = page.getByRole("dialog", { name: "Gestionar mi reserva" });
  await expect(manageDialog).toBeVisible();
  await page.getByTestId("manage-reschedule-open").click();
  await page.getByTestId("manage-date").fill("2036-02-02");
  await page.getByTestId("manage-slot-2036-02-02T08:00").click();
  await page.getByTestId("manage-simulate-conflict").check();
  await page.getByTestId("manage-reschedule-submit").click();
  const error = page.getByTestId("manage-reschedule-error");
  await expect(error).toContainText("La reserva original se mantiene");
  await error.scrollIntoViewIfNeeded();
  await expect(error).toBeInViewport();
  const close = manageDialog.getByRole("button", { name: "Cerrar" });
  await expect(close).toBeInViewport();
  const closeBox = await close.boundingBox();
  expect(closeBox).not.toBeNull();
  if (closeBox) {
    expect(closeBox.y).toBeGreaterThanOrEqual(0);
    expect(closeBox.y + closeBox.height).toBeLessThanOrEqual(560);
  }
  await expect(page.getByTestId("manage-history")).toHaveCount(0);
  await page.getByTestId("manage-reschedule-cancel").scrollIntoViewIfNeeded();
  await expect(page.getByTestId("manage-reschedule-cancel")).toBeInViewport();
  await expect(close).toBeInViewport();
  await close.focus();
  await expect(close).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(manageDialog).toHaveCount(0);
  await expect(page.getByTestId("booking-button")).toBeFocused();
});

test("C19 public catalog confirmation syncs reschedule and cancel", async ({ page }) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await openPublicBooking(page);
  await fillPublicBookingDraft(page, "Ana Catálogo Sync", "ana.catalogo.sync@demo.test", "09:00");
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  await completePublicBookingConsent(page);
  await expectConfirmationRevealed(page);
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText(
    "01/02/2036 09:00",
  );
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText(
    "Rehabilitación lumbar",
  );

  await openManageFromLanding(page);
  const manageDialog = page.getByRole("dialog", { name: "Gestionar mi reserva" });
  await expect(manageDialog).toBeVisible();
  await page.getByTestId("manage-reschedule-open").click();
  await page.getByTestId("manage-date").fill("2036-02-02");
  await page.getByTestId("manage-slot-2036-02-02T08:00").click();
  await page.getByTestId("manage-reschedule-submit").click();
  await acceptAck(page, "reprogramada");
  await expect(page.getByTestId("manage-summary")).toContainText("02/02/2036 08:00");

  await page.getByTestId("manage-cancel").click();
  await page.getByTestId("manage-cancel-confirm-yes").click();
  await acceptAck(page, "cancelada");
  await expect(page.getByTestId("manage-status")).toHaveText("Cancelada");
  await expect(page.getByTestId("manage-summary")).toContainText("02/02/2036 08:00");
  await manageDialog.getByRole("button", { name: "Cerrar" }).click();
  await expect(manageDialog).toHaveCount(0);
  await expect(page.getByTestId("booking-button")).toBeFocused();
});

test("C26 private management uses direct receipt entry, fresh landing entry and bounded long-history disclosure", async ({
  page,
}) => {
  test.setTimeout(150_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await openPublicBooking(page);
  await fillPublicBookingDraft(page, "Ana Historial", "ana.historial@demo.test", "09:00");
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  await completePublicBookingConsent(page);
  await expectConfirmationRevealed(page);
  await expect(page.getByTestId("booking-token")).toHaveCount(0);

  await openManageFromLanding(page);
  const manageDialog = page.getByRole("dialog", { name: "Gestionar mi reserva" });
  await expect(manageDialog).toBeVisible();
  await expect(page.getByTestId("manage-token-input")).toHaveCount(0);
  await expect(page.getByTestId("manage-summary")).toContainText("01/02/2036 09:00");
  await expect(page.getByTestId("manage-history-toggle")).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("manage-history-content")).toBeHidden();
  await manageDialog.getByRole("button", { name: "Cerrar" }).click();
  await expect(manageDialog).toHaveCount(0);
  await expect(page.getByTestId("booking-button")).toBeFocused();
  await expect(page.getByRole("heading", { name: "Reserva tu hora" })).toBeVisible();

  await openManageFromLanding(page);
  await expect(manageDialog).toBeVisible();
  await expect(page.getByTestId("manage-summary")).toContainText("01/02/2036 09:00");

  const moves = [
    ["2036-02-02", "08:00"],
    ["2036-02-03", "08:00"],
    ["2036-02-04", "08:00"],
    ["2036-02-05", "08:00"],
    ["2036-02-06", "08:00"],
  ] as const;
  let expectedDate = "2036-02-01";
  for (const [date, start] of moves) {
    await page.getByTestId("manage-reschedule-open").click();
    await expect(page.getByTestId("manage-date")).toHaveValue(expectedDate);
    await page.getByTestId("manage-date").fill(date);
    await page.getByTestId(`manage-slot-${date}T${start}`).click();
    await page.getByTestId("manage-reschedule-submit").click();
    await acceptAck(page, "reprogramada");
    await expect(page.getByTestId("manage-summary")).toContainText(
      `${date.split("-").reverse().join("/")} ${start}`,
    );
    expectedDate = date;
  }
  await expect(page.getByTestId("manage-history-toggle")).toHaveAttribute("aria-expanded", "false");
  await openManageHistory(page);
  await expect(page.getByTestId("manage-history-search")).toBeVisible();
  await expect(page.getByTestId("manage-history-pager")).toContainText("de 6 registros");
  await expect(page.getByTestId("manage-history-content").locator("li")).toHaveCount(5);
  await page.getByTestId("manage-history-next").click();
  await expect(page.getByTestId("manage-history-content").locator("li")).toHaveCount(1);
  await page.getByTestId("manage-history-search").fill("Reserva creada");
  await expect(page.getByTestId("manage-history-pager")).toHaveCount(0);
  await expect(page.getByTestId("manage-history-content").locator("li")).toHaveCount(1);
  await expect(page.getByTestId("manage-history-content")).toContainText("Reserva creada");
  await page.getByTestId("manage-history-search").fill("");
  await expect(page.getByTestId("manage-history-pager")).toContainText("de 6 registros");
});

test("C28 private management focuses entry, detail and exclusive subtasks without leaking tokens", async ({
  page,
}) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 390, height: 560 });
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await openPublicBooking(page);
  await fillPublicBookingDraft(page, "Ana C28 Primera", "ana.c28a@demo.test", "09:00");
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  await completePublicBookingConsent(page);
  await expectConfirmationRevealed(page);

  await closeReceipt(page);
  await expect(page.getByTestId("booking-form")).toHaveCount(0);
  await enterGuestBooking(page);
  await expect(page.getByTestId("booking-form")).toBeVisible();
  await fillPublicBookingDraft(page, "Ana C28 Segunda", "ana.c28b@demo.test", "10:00");
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  await completePublicBookingConsent(page);
  await expectConfirmationRevealed(page);
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText(
    "01/02/2036 10:00",
  );
  await closeReceipt(page);

  const manageDialog = page.getByRole("dialog", { name: "Gestionar mi reserva" });
  const links = page.locator('[data-testid^="qa-synthetic-email-link-"]');
  await expect(links).toHaveCount(2);
  await links.nth(1).click();
  await expect(manageDialog).toBeVisible();
  await expect(page.getByTestId("manage-token-input")).toHaveCount(0);
  await expect(page.getByTestId("manage-back-entry")).toHaveCount(0);
  await expect(page.getByTestId("manage-summary")).toBeFocused();
  await expect(page.getByTestId("manage-summary")).toContainText("01/02/2036 10:00");

  await page.getByTestId("manage-reschedule-open").click();
  await expect(page.getByTestId("manage-date")).toBeFocused();
  await page.getByTestId("manage-reschedule-cancel").click();
  await expect(page.getByTestId("manage-reschedule-open")).toBeFocused();
  await page.getByTestId("manage-cancel").click();
  await expect(page.getByTestId("manage-cancel-heading")).toBeFocused();
  await page.getByTestId("manage-cancel-confirm-no").click();
  await expect(page.getByTestId("manage-cancel")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(manageDialog).toHaveCount(0);
  await expect(page.getByTestId("booking-button")).toBeFocused();

  // First private link stays scoped to its own booking; invalid route is neutral and safe.
  await links.nth(0).click();
  await expect(manageDialog).toBeVisible();
  await expect(page.getByTestId("manage-summary")).toBeFocused();
  await expect(page.getByTestId("manage-summary")).toContainText("01/02/2036 09:00");
  await page.keyboard.press("Escape");
  await expect(manageDialog).toHaveCount(0);
  await page.evaluate(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("manage", "codigo-invalido-c28");
    window.history.pushState({ manage: "codigo-invalido-c28" }, "", url.toString());
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(manageDialog).toBeVisible();
  await expect(manageDialog.getByTestId("manage-not-found")).toContainText(
    "No encontramos una reserva para este enlace.",
  );
  await expect(page.getByTestId("manage-summary")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(manageDialog).toHaveCount(0);
  await expect(page.getByTestId("booking-button")).toBeFocused();
  await expect(page.getByTestId("booking-confirmation-summary")).toHaveCount(0);
});

test("D-090 management acknowledgement clears on recipient route changes", async ({ page }) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await openPublicBooking(page);
  await fillPublicBookingDraft(page, "Ana Ruta Aviso", "ana.ruta@demo.test", "09:00");
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  await completePublicBookingConsent(page);
  await expectConfirmationRevealed(page);
  await closeReceipt(page);

  const links = page.locator('[data-testid^="qa-synthetic-email-link-"]');
  await expect(links).toHaveCount(1);
  await links.last().click();
  const manageDialog = page.getByRole("dialog", { name: "Gestionar mi reserva" });
  await expect(manageDialog).toBeVisible();
  const manageUrl = page.url();
  const manageToken = new URL(manageUrl).searchParams.get("manage") ?? "";
  expect(manageToken).not.toBe("");

  await page.getByTestId("manage-reschedule-open").click();
  await page.getByTestId("manage-date").fill("2036-02-02");
  await page.getByTestId("manage-slot-2036-02-02T08:00").click();
  await page.getByTestId("manage-reschedule-submit").click();
  await expect(page.getByRole("dialog", { name: "Reserva reprogramada" })).toBeVisible();

  await page.evaluate(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete("manage");
    url.searchParams.set("marketing", "baja-central-pac-central-002-1");
    window.history.pushState({ marketing: "baja-central-pac-central-002-1" }, "", url.toString());
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page.getByTestId("operation-ack")).toHaveCount(0);
  await expect(manageDialog).toHaveCount(0);
  await expect(page.getByTestId("marketing-preferences")).toBeVisible();
  await expect(page.getByTestId("marketing-current")).toHaveText("Aceptado");
  const marketingText = (await page.locator("body").innerText()) ?? "";
  expect(marketingText).not.toContain("Reserva reprogramada");
  expect(marketingText).not.toContain("Ana Ruta Aviso");
  expect(marketingText).not.toContain(manageToken);

  await page.evaluate((previousUrl) => {
    window.history.pushState({ manage: "return" }, "", previousUrl);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, manageUrl);
  await expect(manageDialog).toBeVisible();
  await expect(page.getByTestId("manage-summary")).toContainText("02/02/2036 08:00");
  await expect(page.getByTestId("operation-ack")).toHaveCount(0);

  await page.getByTestId("manage-cancel").click();
  await page.getByTestId("manage-cancel-confirm-yes").click();
  await expect(page.getByRole("dialog", { name: "Reserva cancelada" })).toBeVisible();

  await page.evaluate(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete("manage");
    url.searchParams.set("consent", "consent-central-pac-central-003-1");
    url.searchParams.set("marketing", "baja-central-pac-central-002-1");
    window.history.pushState({ invalid: "1" }, "", url.toString());
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page.getByTestId("public-route-invalid")).toBeVisible();
  await expect(page.getByTestId("operation-ack")).toHaveCount(0);
  await expect(manageDialog).toHaveCount(0);
  await expect(page.getByTestId("patient-management")).toHaveCount(0);
  await expect(page.getByTestId("public-practice-name")).toHaveCount(0);
  const invalidText = (await page.getByTestId("public-route-invalid").innerText()) ?? "";
  expect(invalidText).not.toContain("Reserva cancelada");
  expect(invalidText).not.toContain(manageToken);

  await page.getByTestId("public-route-invalid-return").click();
  await expect(page.getByRole("heading", { name: "Reserva tu hora" })).toBeVisible();
  await expect(manageDialog).toHaveCount(0);
  await expect(page.getByTestId("operation-ack")).toHaveCount(0);
});

test("C26 all staff booking consumers keep one bounded body and visible footer actions on a short narrow viewport", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await openAgenda(page, "professional");
  await page.setViewportSize({ width: 390, height: 560 });

  async function expectBoundedModal(dialog: Locator, cancelId: string): Promise<void> {
    await expect(dialog).toBeVisible();
    for (const item of [dialog.getByTestId(cancelId), dialog.getByTestId("booking-submit")]) {
      await expect(item).toBeInViewport();
      const box = await item.boundingBox();
      expect(box).not.toBeNull();
      if (box) {
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(560);
      }
    }
    const metrics = await dialog.evaluate((el) => {
      const body = el.querySelector<HTMLElement>(":scope > div.flex-1");
      return {
        hasBody: Boolean(body),
        nested: el.querySelectorAll('[class*="max-h-[78dvh]"]').length,
        overflowY: body ? getComputedStyle(body).overflowY : "",
        clientHeight: body?.clientHeight ?? 0,
        scrollHeight: body?.scrollHeight ?? 0,
        outerScroll: el.scrollHeight <= el.clientHeight + 1,
      };
    });
    expect(metrics.hasBody).toBe(true);
    expect(metrics.nested).toBe(0);
    expect(metrics.overflowY).toBe("auto");
    expect(metrics.scrollHeight).toBeGreaterThanOrEqual(metrics.clientHeight);
    expect(metrics.outerScroll).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }

  await page.getByTestId("staff-booking-open").click();
  const newDialog = page.getByRole("dialog", { name: "Nueva reserva" });
  await expectBoundedModal(newDialog, "staff-booking-cancel");
  await chooseStaffTreatment(page);
  await page.getByTestId("staff-booking-time").fill("09:00");
  await fillPatient(page, "Paciente Responsive", "12.345.678-5", "resp@demo.test", "+56 9 4444 0000");
  await page.getByTestId("booking-submit").click();
  await expect(newDialog).toHaveCount(0);
  await acceptAck(page, "Paciente Responsive");

  await page.getByTestId("staff-appointment-open-cita-1").click();
  await page.getByTestId("staff-action-edit-cita-1").click();
  const editDialog = page.getByRole("dialog", { name: "Editar reserva" });
  await expectBoundedModal(editDialog, "staff-edit-cancel");
  await page.keyboard.press("Escape");
  await expect(editDialog).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Detalle de la cita" })).toBeVisible();
  await closeDetailDialog(page);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByTestId("nav-patients").click();
  const patientRow = page.getByTestId("patients-row").filter({ hasText: "Camila Muñoz" });
  await patientRow.getByTestId("patients-open").click();
  await page.setViewportSize({ width: 390, height: 560 });
  await page.getByTestId("patient-book-appointment").click();
  const patientDialog = page.getByRole("dialog", { name: "Agendar hora" });
  await expectBoundedModal(patientDialog, "patient-booking-cancel");
  await patientDialog.getByTestId("patient-booking-cancel").click();
  await expect(patientDialog).toHaveCount(0);
});

test("C27 own calendar and list share one canonical bounded detail with focus return", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await openAgenda(page, "professional");

  await page.getByTestId("staff-booking-open").click();
  const bookingDialog = page.getByRole("dialog", { name: "Nueva reserva" });
  await chooseStaffTreatment(page);
  await page.getByTestId("staff-booking-time").fill("09:00");
  await fillPatient(page, "Paciente Canon", "12.345.678-5", "canon@demo.test", "+56 9 4444 0000");
  await page.getByTestId("booking-submit").click();
  await expect(bookingDialog).toHaveCount(0);
  await acceptAck(page, "Paciente Canon");

  const rowButton = page.getByTestId("staff-appointment-open-cita-1");
  const eventButton = page.getByTestId("agenda-detail-cita-1");
  const detailDialog = page.getByRole("dialog", { name: "Detalle de la cita" });
  const canonicalActions = [
    "staff-action-complete-cita-1",
    "staff-action-inprogress-cita-1",
    "staff-action-noshow-cita-1",
    "staff-action-cancel-cita-1",
    "staff-action-edit-cita-1",
    "staff-action-reschedule-cita-1",
  ];

  async function expectCanonicalDetail(startEnd: string): Promise<string[]> {
    await expect(detailDialog).toBeVisible();
    const detail = page.getByTestId("staff-appointment-detail-cita-1");
    await expect(detail).toBeVisible();
    await expect(page.getByTestId("staff-detail-when")).toContainText(`01/02/2036 ${startEnd}`);
    await expect(page.getByTestId("staff-appointment-modality-cita-1")).toHaveText("Consulta");
    await expect(page.getByTestId("staff-appointment-duration-cita-1")).toHaveText("45 min");
    await expect(page.getByTestId("staff-appointment-treatments-cita-1")).toContainText(
      "Rehabilitación lumbar",
    );
    await expect(page.getByTestId("staff-appointment-total-cita-1")).toHaveText("$30.000");
    await expect(page.locator('[data-testid^="staff-appointment-token-"]')).toHaveCount(0);
    await expect(page.getByTestId("consent-status-alert")).toBeVisible();
    await expect(page.getByTestId("staff-history-disclosure-toggle")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await expect(page.getByTestId("staff-history-disclosure-content")).toBeHidden();
    for (const id of canonicalActions) {
      await expect(page.getByTestId(id)).toBeVisible();
    }
    return detail
      .locator('[data-testid^="staff-action-"]')
      .evaluateAll((elements) =>
        elements
          .map((element) => element.getAttribute("data-testid"))
          .filter((value): value is string => Boolean(value))
          .sort(),
      );
  }

  await rowButton.click();
  const listActions = await expectCanonicalDetail("09:00–09:45");
  await detailDialog.getByRole("button", { name: "Cerrar" }).click();
  await expect(detailDialog).toHaveCount(0);
  await expect(rowButton).toBeFocused();

  await eventButton.click();
  const calendarActions = await expectCanonicalDetail("09:00–09:45");
  await expect(page.getByTestId("agenda-event-modal")).toHaveCount(0);
  expect(calendarActions).toEqual(listActions);
  await page.getByTestId("staff-action-reschedule-cita-1").click();
  await expect(page.getByTestId("staff-reschedule-date")).toHaveValue("2036-02-01");
  await page.getByTestId("staff-reschedule-slot-2036-02-01T10:00").click();
  await page.getByTestId("staff-reschedule-conflict").check();
  await page.getByTestId("staff-reschedule-submit").click();
  await expect(page.getByTestId("staff-reschedule-error")).toContainText(
    "La reserva original se mantiene",
  );
  await expect(page.getByTestId("staff-detail-when")).toContainText("09:00–09:45");
  await page.getByTestId("staff-reschedule-conflict").uncheck();
  await page.getByTestId("staff-reschedule-slot-2036-02-01T11:00").click();
  await page.getByTestId("staff-reschedule-submit").click();
  await acceptAck(page, "reprogramada");
  await expect(page.getByTestId("staff-detail-when")).toContainText("11:00–11:45");
  await detailDialog.getByRole("button", { name: "Cerrar" }).click();
  await expect(detailDialog).toHaveCount(0);
  await expect(eventButton).toBeFocused();

  await eventButton.click();
  await page.getByTestId("staff-action-edit-cita-1").click();
  const editDialog = page.getByRole("dialog", { name: "Editar reserva" });
  await expect(editDialog).toBeVisible();
  await expect(detailDialog).toHaveCount(0);
  await page.getByTestId("staff-edit-cancel").click();
  await expect(editDialog).toHaveCount(0);
  await expect(detailDialog).toBeVisible();
  await expect(page.getByTestId("staff-detail-when")).toContainText("11:00–11:45");
  await detailDialog.getByRole("button", { name: "Cerrar" }).click();
  await expect(detailDialog).toHaveCount(0);
  await expect(eventButton).toBeFocused();

  await rowButton.click();
  await page.getByTestId("staff-action-edit-cita-1").click();
  await expect(editDialog).toBeVisible();
  await expect(detailDialog).toHaveCount(0);
  await page.getByTestId("staff-booking-time").fill("12:00");
  await page.getByTestId("booking-submit").click();
  await expect(editDialog).toHaveCount(0);
  await acceptAck(page, "Reserva actualizada");
  await expect(page.getByTestId("staff-detail-when")).toContainText("12:00–12:45");
  await detailDialog.getByRole("button", { name: "Cerrar" }).click();
  await expect(detailDialog).toHaveCount(0);
  await expect(rowButton).toBeFocused();

  await eventButton.click();
  await page.getByTestId("staff-action-complete-cita-1").click();
  await expect(page.getByTestId("operation-toast-message")).toContainText("Completada");
  await expect(page.getByTestId("staff-action-edit-cita-1")).toHaveCount(0);
  await expect(page.getByTestId("staff-action-reschedule-cita-1")).toHaveCount(0);
  await expect(page.getByTestId("staff-action-cancel-cita-1")).toHaveCount(0);
  await detailDialog.getByRole("button", { name: "Cerrar" }).click();
  await expect(detailDialog).toHaveCount(0);
  await expect(eventButton).toBeFocused();

  await rowButton.click();
  await expect(page.getByTestId("staff-detail-when")).toContainText("12:00–12:45");
  await expect(page.getByTestId("staff-appointment-modality-cita-1")).toHaveText("Consulta");
  await expect(page.getByTestId("staff-action-edit-cita-1")).toHaveCount(0);
  await openStaffHistory(page);
  await expect(page.getByTestId("staff-history")).toContainText("Reserva creada");
  await expect(page.getByTestId("staff-history")).toContainText("Reprogramada");
  await expect(page.getByTestId("staff-history")).toContainText("Reserva editada");
  await expect(page.getByTestId("staff-history")).toContainText("Estado actualizado");
  await detailDialog.getByRole("button", { name: "Cerrar" }).click();
  await expect(detailDialog).toHaveCount(0);
  await expect(rowButton).toBeFocused();
});

test("C28 staff detail focuses exclusive subtasks, correction state and conditional search", async ({
  page,
}) => {
  test.setTimeout(150_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await openAgenda(page, "professional");
  await expect(page.getByTestId("staff-appointments-search")).toHaveCount(0);

  await page.getByTestId("staff-booking-open").click();
  await chooseStaffTreatment(page);
  await page.getByTestId("staff-booking-time").fill("09:30");
  await fillPatient(page, "Paciente C28", "12.345.678-5", "c28@demo.test", "+56 9 4444 0000");
  await page.getByTestId("booking-submit").click();
  await acceptAck(page, "Paciente C28");
  await expect(page.getByTestId("staff-appointments-search")).toHaveCount(0);

  const rowButton = page.getByTestId("staff-appointment-open-cita-1");
  await rowButton.click();
  const detailDialog = page.getByRole("dialog", { name: "Detalle de la cita" });
  await expect(detailDialog).toBeVisible();

  await page.getByTestId("staff-action-cancel-cita-1").click();
  await expect(page.getByTestId("staff-cancel-heading")).toBeFocused();
  await expect(page.getByTestId("staff-history")).toBeHidden();
  await expect(page.getByTestId("staff-correction-disclosure-toggle")).toBeHidden();
  await page.getByTestId("staff-cancel-confirm-no").click();
  await expect(page.getByTestId("staff-action-cancel-cita-1")).toBeFocused();
  await expect(page.getByTestId("staff-history")).toBeVisible();

  await page.getByTestId("staff-action-reschedule-cita-1").click();
  await expect(page.getByTestId("staff-reschedule-date")).toBeFocused();
  await expect(page.getByTestId("staff-history")).toBeHidden();
  await page.getByTestId("staff-reschedule-cancel").click();
  await expect(page.getByTestId("staff-action-reschedule-cita-1")).toBeFocused();

  await page.getByTestId("staff-action-edit-cita-1").click();
  const editDialog = page.getByRole("dialog", { name: "Editar reserva" });
  await expect(editDialog).toBeVisible();
  await page.getByTestId("staff-edit-cancel").click();
  await expect(editDialog).toHaveCount(0);
  await expect(detailDialog).toBeVisible();
  await expect(page.getByTestId("staff-action-edit-cita-1")).toBeFocused();

  await page.getByTestId("staff-action-edit-cita-1").click();
  await expect(editDialog).toBeVisible();
  await page.getByTestId("staff-booking-time").fill("10:00");
  await page.getByTestId("booking-submit").click();
  await expect(editDialog).toHaveCount(0);
  await acceptAck(page, "Reserva actualizada");
  await expect(page.getByTestId("staff-detail-summary")).toBeFocused();
  await expect(page.getByTestId("staff-detail-when")).toContainText("10:00–10:45");

  await openStaffCorrection(page);
  const correctionToggle = page.getByTestId("staff-correction-disclosure-toggle");
  await expect(correctionToggle).toBeVisible();
  await page.getByTestId("staff-action-correct-cita-1").click();
  await expect(page.getByTestId("staff-correction-heading")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator("#staff-correction-status")).toBeFocused();
  await expect(page.getByTestId("staff-correction-panel")).toBeVisible();
  await expect(correctionToggle).toBeHidden();
  await expect(page.getByTestId("staff-history")).toBeHidden();
  await expect(page.getByTestId("staff-action-complete-cita-1")).toHaveCount(0);
  await page.getByTestId("staff-correction-reason").fill("Borrador que se descarta");
  await page.getByTestId("staff-correction-cancel").click();
  await expect(page.getByTestId("staff-action-correct-cita-1")).toBeFocused();
  await expect(page.getByTestId("staff-correction-panel")).toHaveCount(0);
  await expect(correctionToggle).toBeVisible();
  await expect(page.getByTestId("staff-history")).toBeVisible();

  await page.getByTestId("staff-action-correct-cita-1").click();
  await expect(page.getByTestId("staff-correction-reason")).toHaveValue("");
  await page.locator("#staff-correction-status").selectOption("IN_PROGRESS");
  await page.getByTestId("staff-correction-submit").click();
  await expect(page.getByTestId("staff-correction-error")).toContainText("motivo de la corrección");
  await expect(page.getByTestId("staff-correction-error")).toBeFocused();
  await expect(page.getByTestId("staff-correction-panel")).toBeVisible();
  await page.getByTestId("staff-correction-reason").fill("C28 transición explícita");
  await page.getByTestId("staff-correction-submit").click();
  await acceptAck(page, "Corrección explícita");
  await expect(page.getByTestId("staff-correction-panel")).toHaveCount(0);
  await expect(page.getByTestId("staff-detail-summary")).toBeFocused();
  await expect(page.getByTestId("staff-history")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(detailDialog).toHaveCount(0);
  await expect(rowButton).toBeFocused();
});

test("staff books own appointments, manages statuses with explicit corrections and immutable history", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await openAgenda(page, "professional");
  await expect(page.getByTestId("staff-clinical-card")).toBeVisible();
  await expect(page.getByTestId("staff-appointments")).not.toContainText("Total:");
  await expect(page.getByTestId("staff-appointments-empty")).toContainText("Aún no hay citas.");

  await page.getByTestId("staff-booking-open").click();
  const panel = page.getByRole("dialog", { name: "Nueva reserva" });
  await expect(panel).toBeVisible();
  await expect(page.getByTestId("booking-professional-chip-pro-tomas")).toBeVisible();
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toHaveCount(0);
  await chooseStaffTreatment(page);
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toContainText("45 min");
  await expect(page.locator("#booking-variant")).toHaveValue("clinic");
  await expect(page.getByTestId("booking-date")).toHaveValue("2036-02-01");
  await page.getByTestId("staff-booking-time").fill("09:30");
  await fillPatient(page, "Paciente Uno", "12.345.678-5", "uno@demo.test", "+56 9 4444 0000");
  await page.getByTestId("booking-submit").click();
  await acceptAck(page, "Paciente Uno");
  await expect(panel).toHaveCount(0);
  await expect(page.getByTestId("agenda-event-cita-1").first()).toContainText("Paciente Uno");

  const first = page.getByTestId("staff-appointment-cita-1");
  await first.getByTestId("staff-appointment-open-cita-1").click();
  const firstDetail = page.getByTestId("staff-appointment-detail-cita-1");
  await expect(page.getByRole("heading", { name: "Mis citas" })).toBeVisible();
  await expect(firstDetail).toContainText("12345678-5");
  await expect(firstDetail).toContainText("uno@demo.test");
  await expect(page.getByTestId("staff-appointment-total-cita-1")).toHaveText("$30.000");
  await expect(page.locator('[data-testid^="staff-appointment-token-"]')).toHaveCount(0);
  await expect(page.getByTestId("staff-action-inprogress-cita-1")).toHaveText("Marcar en curso");
  await expect(page.getByTestId("staff-action-noshow-cita-1")).toHaveText("Marcar inasistencia");
  await expect(page.getByTestId("staff-history-disclosure-toggle")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(page.getByTestId("staff-correction-disclosure-toggle")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await openStaffHistory(page);
  await expect(page.getByTestId("staff-history")).toContainText("Reserva creada");

  // Optional IN_PROGRESS: a confirmed appointment can be completed directly.
  await page.getByTestId("staff-action-complete-cita-1").click();
  await expect(page.getByTestId("operation-toast-message")).toContainText("Completada");
  await expect(first).toContainText("Completada");
  await openStaffHistory(page);
  await expect(page.getByTestId("staff-history")).toContainText("Estado actualizado");

  // Closed appointments require an explicit correction with a reason.
  await openStaffCorrection(page);
  await page.getByTestId("staff-action-correct-cita-1").click();
  const correction = page.getByTestId("staff-correction-panel");
  await expect(correction).toBeVisible();
  await page.locator("#staff-correction-status").selectOption("CONFIRMED");
  await page.getByTestId("staff-correction-submit").click();
  await expect(page.getByTestId("staff-correction-error")).toContainText("motivo de la corrección");
  await page.getByTestId("staff-correction-reason").fill("Reapertura administrativa de prueba");
  await page.getByTestId("staff-correction-submit").click();
  await acceptAck(page, "Corrección explícita");
  await expect(first).toContainText("Confirmada");
  await expect(page.getByTestId("staff-history")).toContainText("Corrección explícita");
  await expect(page.getByTestId("staff-history")).toContainText("Reapertura administrativa de prueba");

  // Required transition path also works: CONFIRMED -> IN_PROGRESS -> COMPLETED.
  await page.getByTestId("staff-action-inprogress-cita-1").click();
  await expect(first).toContainText("En curso");
  await page.getByTestId("staff-action-complete-cita-1").click();
  await expect(first).toContainText("Completada");
  await expect(page.getByTestId("staff-history")).toContainText("En curso → Completada");

  // Correct back to confirmed and record a no-show transition.
  await openStaffCorrection(page);
  await page.getByTestId("staff-action-correct-cita-1").click();
  await page.locator("#staff-correction-status").selectOption("CONFIRMED");
  await page.getByTestId("staff-correction-reason").fill("Reabrir para registrar inasistencia");
  await page.getByTestId("staff-correction-submit").click();
  await acceptAck(page, "Corrección explícita");
  await page.getByTestId("staff-action-noshow-cita-1").click();
  await expect(first).toContainText("No asiste");
  await expect(page.getByTestId("staff-history")).toContainText("No asiste");

  // A second appointment can be rescheduled and cancelled without deletion.
  await closeDetailDialog(page);
  await page.getByTestId("staff-booking-open").click();
  await expect(page.getByRole("dialog", { name: "Nueva reserva" })).toBeVisible();
  await chooseStaffTreatment(page);
  await page.locator("#booking-date").fill("2036-02-02");
  await page.getByTestId("staff-booking-time").fill("09:00");
  await fillPatient(page, "Paciente Dos", "12.345.678-5", "dos@demo.test", "+56 9 4444 1111");
  await page.getByTestId("booking-submit").click();
  await acceptAck(page, "Paciente Dos");

  const second = page.getByTestId("staff-appointment-cita-2");
  await second.getByTestId("staff-appointment-open-cita-2").click();
  await page.getByTestId("staff-action-reschedule-cita-2").click();
  await expect(page.getByTestId("staff-reschedule-panel")).toBeVisible();
  await page.getByTestId("staff-reschedule-date").fill("2036-02-03");
  await page.getByTestId("staff-reschedule-slot-2036-02-03T09:00").click();
  await page.getByTestId("staff-reschedule-submit").click();
  await acceptAck(page, "reprogramada");
  await expect(second).toContainText("03/02/2036 09:00");
  await openStaffHistory(page);
  await expect(page.getByTestId("staff-history")).toContainText("Reprogramada");

  await page.getByTestId("staff-action-cancel-cita-2").click();
  await expect(page.getByTestId("staff-cancel-confirm")).toBeVisible();
  await page.getByTestId("staff-cancel-confirm-yes").click();
  await acceptAck(page, "cancelada");
  await expect(second).toContainText("Cancelada");
  await expect(page.getByTestId("staff-action-cancel-cita-2")).toHaveCount(0);
  await expect(page.getByTestId("staff-history")).toContainText("Cancelada");
  await expect(page.getByTestId("staff-appointments")).not.toContainText("Total:");
  await expect(page.locator('[data-testid^="staff-appointment-cita-"]')).toHaveCount(2);
});

test("reactivation correction conflict shows feedback and preserves prior status and history", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await openAgenda(page, "professional");

  await page.getByTestId("staff-booking-open").click();
  await chooseStaffTreatment(page);
  await page.getByTestId("staff-booking-time").fill("09:30");
  await fillPatient(
    page,
    "Paciente Reapertura",
    "12.345.678-5",
    "reapertura@demo.test",
    "+56 9 4444 2222",
  );
  await page.getByTestId("booking-submit").click();
  await acceptAck(page, "Paciente Reapertura");

  const appointment = page.getByTestId("staff-appointment-cita-1");
  await appointment.getByTestId("staff-appointment-open-cita-1").click();
  await page.getByTestId("staff-action-complete-cita-1").click();
  await expect(appointment).toContainText("Completada");
  await openStaffHistory(page);
  const historyEntries = page.getByTestId("staff-history").locator("li");
  const historyCount = await historyEntries.count();

  await openStaffCorrection(page);
  await page.getByTestId("staff-action-correct-cita-1").click();
  await expect(page.getByTestId("staff-correction-panel")).toBeVisible();
  await page.locator("#staff-correction-status").selectOption("CONFIRMED");
  await page.getByTestId("staff-correction-reason").fill("Reactivar tras revisión administrativa");
  await page.getByTestId("staff-correction-conflict").check();
  await page.getByTestId("staff-correction-submit").click();

  await expect(page.getByTestId("staff-correction-error")).toContainText(
    "el horario ya está ocupado por otra reserva",
  );
  await expect(page.getByTestId("staff-correction-error")).toContainText(
    "El estado y el historial se mantienen",
  );
  await expect(appointment).toContainText("Completada");
  await expect(page.getByTestId("staff-history")).not.toContainText(
    "Reactivar tras revisión administrativa",
  );
  await expect(historyEntries).toHaveCount(historyCount);
  await expect(page.getByTestId("operation-ack")).toHaveCount(0);
});

test("ordinary previews hide synthetic conflict switches outside explicit QA mode", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));

  for (const url of ["/preview", "/preview?qa=1"]) {
    await page.goto(url);
    await page.locator("#signin-username").fill("pro");
    await page.locator("#signin-password").fill("demo-pro");
    await page.getByTestId("signin-submit").click();
    await page.getByTestId("nav-agenda").click();
    await expect(page.getByTestId("agenda-panel")).toBeVisible();

    await page.getByTestId("staff-booking-open").click();
    await expect(page.getByTestId("booking-form")).toBeVisible();
    await expect(page.getByTestId("booking-simulate-conflict")).toHaveCount(0);
    const internalCopy = await page.getByTestId("booking-form").innerText();
    for (const phrase of ABSENT_BOOKING_COPY) {
      expect(internalCopy).not.toContain(phrase);
    }
    await chooseStaffTreatment(page);
    await page.getByTestId("staff-booking-time").fill("09:30");
    await fillPatient(
      page,
      "Paciente Sin QA",
      "12.345.678-5",
      "sinqa@demo.test",
      "+56 9 4444 5555",
    );
    await page.getByTestId("booking-submit").click();
    await acceptAck(page, "Paciente Sin QA");

    const appointment = page.getByTestId("staff-appointment-cita-1");
    await appointment.getByTestId("staff-appointment-open-cita-1").click();
    await page.getByTestId("staff-action-reschedule-cita-1").click();
    await expect(page.getByTestId("staff-reschedule-panel")).toBeVisible();
    await expect(page.getByTestId("staff-reschedule-conflict")).toHaveCount(0);
    await page.getByTestId("staff-reschedule-cancel").click();
    await openStaffCorrection(page);
    await page.getByTestId("staff-action-correct-cita-1").click();
    await expect(page.getByTestId("staff-correction-panel")).toBeVisible();
    await expect(page.getByTestId("staff-correction-conflict")).toHaveCount(0);
    await page.getByTestId("staff-correction-cancel").click();
    await closeDetailDialog(page);

    await page.getByTestId("user-menu-trigger").click();
    await page.getByTestId("view-public").click();
    await expect(page.getByTestId("public-practice-name")).toBeVisible();
    await enterGuestBooking(page);
    await expect(page.getByTestId("booking-form")).toBeVisible();
    await expect(page.getByTestId("booking-simulate-conflict")).toHaveCount(0);
    const publicCopy = await page.getByTestId("booking-form").innerText();
    for (const phrase of ABSENT_BOOKING_COPY) {
      expect(publicCopy).not.toContain(phrase);
    }
    await selectPublicTreatment(page, "lumbar", "tr-lumbar");
    await selectPublicVariant(page, "clinic");
    await selectPublicProfessional(page, "Camila", "pro-camila");
    await page.getByTestId("booking-date").fill("2036-02-01");
    await page.getByTestId("booking-slot-2036-02-01T09:00").click();
    await fillPatient(
      page,
      "Paciente Público",
      "12.345.678-5",
      "publico@demo.test",
      "+56 9 4444 6666",
    );
    await page.getByTestId("booking-submit").click();
    await completePublicBookingConsent(page);
    await expect(page.getByRole("dialog", { name: "Reserva confirmada" })).toBeVisible();
    await expect(page.getByTestId("booking-confirmation")).toBeVisible();
    await expect(page.getByTestId("booking-confirmation-email")).toHaveAttribute(
      "data-status",
      "sent",
    );
    await expect(page.getByTestId("qa-synthetic-inbox")).toHaveCount(0);
    await expect(page.locator('[data-testid^="qa-synthetic-email-link-"]')).toHaveCount(0);
    await expect(page.getByTestId("manage-booking-button")).toHaveCount(0);
    await expect(page.getByTestId("manage-token-input")).toHaveCount(0);
    await page.getByTestId("booking-confirmation-accept").click();
    await expect(page.getByTestId("booking-button")).toBeFocused();
    await page.getByTestId("public-back-intranet").click();
    await expect(page.getByTestId("identity-shell")).toBeVisible();
  }
});

test("D-082 staff booking stays independent of consent and explicit booking-only link updates status", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await openAgenda(page, "professional");
  await page.getByTestId("staff-booking-open").click();
  await expect(page.getByRole("dialog", { name: "Nueva reserva" })).toBeVisible();
  await chooseStaffTreatment(page);
  await page.getByTestId("staff-booking-time").fill("09:30");
  await fillPatient(page, "Paciente Agenda", "12.345.678-5", "agenda@demo.test", "+56 9 4444 0000");
  await page.getByTestId("booking-submit").click();
  await acceptAck(page, "Paciente Agenda");

  const row = page.getByTestId("staff-appointment-cita-1");
  await expect(row).toContainText("Confirmada");
  await expect(row).toContainText("Consentimientos pendientes");
  await row.getByTestId("staff-appointment-open-cita-1").click();
  await expect(page.getByTestId("consent-status-alert")).toContainText("Consentimientos pendientes");
  await page.getByTestId("consent-status-copy").click();
  await expect(page.getByTestId("operation-toast-message")).toHaveText("Enlace copiado.");
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const token = new URL(link).searchParams.get("consent") ?? "";
  expect(token).toMatch(/^consent-central-res-cita-1-/);

  await page.evaluate((value) => {
    const url = new URL(window.location.href);
    url.searchParams.set("consent", value);
    window.history.pushState({ consent: value }, "", url.toString());
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, token);
  await expect(page.getByTestId("invitation-request-only")).toBeVisible();
  await expect(page.getByTestId("invitation-verified")).toHaveCount(0);
  await expect(page.locator("#invitation-consent-care-accept")).toHaveCount(0);
  await page.getByTestId("invitation-request-email").click();
  await acceptAck(page, "Si corresponde, recibirás un enlace en tu correo.");
  await expect(page.locator('[data-testid^="qa-consent-email-link-"]')).toHaveCount(1);
  await page.locator('[data-testid^="qa-consent-email-link-"]').click();
  await expect(page.getByTestId("invitation-verified")).toBeVisible();
  await expect(page.locator("#invitation-verify-code")).toHaveCount(0);
  await page.locator("#invitation-consent-care-accept").check();
  await page.locator("#invitation-consent-data-decline").check();
  await page.locator("#invitation-consent-marketing-decline").check();
  await page.getByTestId("invitation-consent-submit").click();
  await acceptAck(page, "Tus decisiones de consentimiento fueron guardadas.");
  await expect(page.getByTestId("invitation-saved-data")).toContainText("Rechazado");
  await page.getByTestId("public-back-intranet").click();
  await expect(page.getByTestId("agenda-summary")).toBeVisible();
  const refusedRow = page.getByTestId("staff-appointment-cita-1");
  await expect(refusedRow).toContainText("Consentimientos por revisar");
  await expect(refusedRow).toContainText("Confirmada");
});

test("admin booking settings govern interval and cutoff with direct completion; clinical administrator keeps own scope", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await openAdminAgenda(page, "admin");
  await expect(page.getByTestId("general-booking-summary")).toContainText(
    "Inicio cada 15 min · Cambios hasta 3 h antes",
  );
  await page.getByTestId("general-booking-edit").click();
  await expect(page.getByTestId("general-require-inprogress")).toHaveCount(0);
  await page.getByTestId("general-cutoff-input").fill("0");
  await page.getByTestId("general-interval-input").fill("17");
  await page.getByTestId("general-booking-save").click();
  await expect(page.getByTestId("general-booking-editor")).toContainText("entre 1 y 168 horas");
  await page.getByTestId("general-cutoff-input").fill("6");
  await page.getByTestId("general-interval-input").fill("30");
  await page.getByTestId("general-booking-save").click();
  await acceptAck(page, "actualizada");
  await expect(page.getByTestId("general-booking-summary")).toContainText(
    "Inicio cada 30 min · Cambios hasta 6 h antes",
  );

  // Clinical administrators have their linked professional profile and can book.
  await page.getByTestId("nav-agenda").click();
  await expect(page.getByTestId("agenda-summary")).toBeVisible();
  await expect(page.getByTestId("staff-clinical-card")).toBeVisible();
  await expect(page.getByTestId("staff-booking-open")).toBeVisible();

  // Public booking picks up the configured interval and honors the 6-hour cutoff.
  await page.getByTestId("mode-public").click();
  await enterGuestBooking(page);
  await expect(page.getByTestId("booking-interval")).toHaveCount(0);
  await selectPublicTreatment(page, "lumbar", "tr-lumbar");
  await selectPublicVariant(page, "clinic");
  await selectPublicProfessional(page, "Tomás", "pro-tomas");
  await page.getByTestId("booking-date").fill("2036-02-01");
  await expect(page.getByTestId("booking-slot-2036-02-01T08:30")).toBeVisible();
  await expect(page.getByTestId("booking-slot-2036-02-01T08:15")).toHaveCount(0);
  await expect(page.locator('button[data-testid^="booking-slot-"]')).toHaveCount(19);
  await page.getByTestId("booking-date").fill("2036-01-31");
  await page.getByTestId("booking-slot-2036-01-31T09:00").click();
  await fillPatient(page, "Paciente Corte", "12.345.678-5", "corte@demo.test", "+56 9 3333 0000");
  await page.getByTestId("booking-submit").click();
  await completePublicBookingConsent(page);
  await expect(page.getByTestId("booking-confirmation-summary")).toContainText(
    "31/01/2036 09:00",
  );
  await openManageFromLanding(page);
  await expect(page.getByTestId("manage-cutoff")).toContainText("Faltan menos de 6 horas");
  await expect(page.getByTestId("manage-reschedule-open")).toHaveCount(0);
  await expect(page.getByTestId("manage-cancel")).toHaveCount(0);
  await page
    .getByRole("dialog", { name: "Gestionar mi reserva" })
    .getByRole("button", { name: "Cerrar" })
    .click();
  await expect(page.getByRole("dialog", { name: "Gestionar mi reserva" })).toHaveCount(0);

  // Authorized staff complete directly from Confirmada; En curso remains optional.
  await page.getByTestId("mode-intranet").click();
  await switchProfile(page, "professional");
  await expect(page.getByTestId("staff-clinical-card")).toBeVisible();
  await page.getByTestId("staff-appointment-open-cita-1").click();
  await expect(page.getByText("Esta consulta exige marcar En curso antes de Completar.")).toHaveCount(0);
  await page.getByTestId("staff-action-complete-cita-1").click();
  await expect(page.getByTestId("staff-appointment-cita-1")).toContainText("Completada");
});

test("appointment lists remain bounded, searchable and isolated by practice and role", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await openAgenda(page, "professional");
  const dates = [
    "2036-02-01",
    "2036-02-02",
    "2036-02-03",
    "2036-02-04",
    "2036-02-05",
    "2036-02-06",
  ];
  for (let index = 0; index < dates.length; index += 1) {
    await page.getByTestId("staff-booking-open").click();
    await expect(page.getByRole("dialog", { name: "Nueva reserva" })).toBeVisible();
    await chooseStaffTreatment(page);
    await page.locator("#booking-date").fill(dates[index]);
    await page.getByTestId("staff-booking-time").fill("09:00");
    await fillPatient(
      page,
      `Paciente ${index + 1}`,
      "12.345.678-5",
      `p${index + 1}@demo.test`,
      "+56 9 2222 0000",
    );
    await page.getByTestId("booking-submit").click();
    await acceptAck(page, `Paciente ${index + 1}`);
    await expect(page.getByRole("dialog", { name: "Nueva reserva" })).toHaveCount(0);
    if (index === 4) {
      await expect(page.getByTestId("staff-appointments-search")).toHaveCount(0);
    }
  }
  await expect(page.getByTestId("staff-appointments-search")).toBeVisible();

  // D-054: default bounded page of five, with paging and search.
  expect(await page.locator('[data-testid^="staff-appointment-cita-"]').count()).toBe(5);
  await expect(page.getByTestId("staff-appointments-status")).toContainText(
    "Mostrando 1–5 de 6 citas · Página 1 de 2",
  );
  await page.getByTestId("staff-appointments-next").click();
  await expect(page.getByTestId("staff-appointment-cita-6")).toBeVisible();
  await expect(page.getByTestId("staff-appointment-cita-1")).toHaveCount(0);
  await page.getByTestId("staff-appointments-search").fill("Paciente 6");
  await expect(page.locator('[data-testid^="staff-appointment-cita-"]')).toHaveCount(1);
  await expect(page.getByTestId("staff-appointments-status")).toHaveCount(0);
  await page.getByTestId("staff-appointments-search").fill("");
  await expect(page.getByTestId("staff-appointments-status")).toContainText(
    "Mostrando 1–5 de 6 citas · Página 1 de 2",
  );

  // Another professional in the same practice and another practice see none of these records.
  await switchProfile(page, "dual");
  await expect(page.getByTestId("staff-appointments")).not.toContainText("Total:");
  await expect(page.getByTestId("staff-appointments-empty")).toContainText("Aún no hay citas.");
  await expect(page.getByTestId("staff-appointment-cita-1")).toHaveCount(0);
  await expect(page.getByTestId("agenda-panel")).not.toContainText("Paciente 1");

  await switchProfile(page, "second_practice");
  await expect(page.getByTestId("staff-appointments")).not.toContainText("Total:");
  await expect(page.getByTestId("staff-appointments-empty")).toContainText("Aún no hay citas.");
  await expect(page.getByTestId("staff-appointment-cita-1")).toHaveCount(0);
  await expect(page.getByTestId("agenda-panel")).not.toContainText("Paciente 1");

  // Administrators keep own clinical scope and receive redacted labels for other professionals.
  await switchProfile(page, "admin");
  await expect(page.getByTestId("staff-clinical-card")).toBeVisible();
  await selectProfessional(page, "Tomás", "tomas");
  const redacted = page.getByTestId("agenda-event-cita-1");
  await expect(redacted).toContainText("Cita");
  await page.getByTestId("agenda-detail-cita-1").click();
  await expect(page.getByTestId("agenda-event-modal")).toBeVisible();
  await expect(page.getByTestId("event-modal-service")).toContainText("Atención");
  await expect(page.getByTestId("event-modal-patient")).toContainText("Cita");
  await expect(page.getByTestId("staff-appointment-detail-cita-1")).toHaveCount(0);
  await expect(page.getByTestId("staff-open-clinical-cita-1")).toHaveCount(0);
  await expect(page.getByTestId("event-modal-token")).toHaveCount(0);
  await expect(page.getByTestId("agenda-event-modal")).not.toContainText("@demo.test");
  await expect(page.getByTestId("agenda-panel")).not.toContainText("Paciente 1");
});

test("administrator cancels and reschedules colleague bookings while collaborators and other practices stay isolated", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption("admin");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-agenda").click();

  await page.getByTestId("staff-booking-open").click();
  const dialog = page.getByRole("dialog", { name: "Nueva reserva" });
  await expect(dialog).toBeVisible();
  await choosePredictive(page, "booking-professional", "Tomás", "pro-tomas");
  await chooseStaffTreatment(page);
  await fillPatient(page, "Paciente Colaborador", "12.345.678-5", "colab@demo.test", "+56 9 4444 1234");
  await page.getByTestId("staff-booking-time").fill("09:00");
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toHaveCount(0);
  await acceptAck(page, "Paciente Colaborador");

  await page.getByTestId("staff-booking-open").click();
  await expect(dialog).toBeVisible();
  await chooseStaffTreatment(page);
  await fillPatient(page, "Paciente Propia", "12.345.678-5", "propia@demo.test", "+56 9 4444 4321");
  await page.getByTestId("staff-booking-time").fill("10:00");
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toHaveCount(0);
  await acceptAck(page, "Paciente Propia");

  await switchProfile(page, "professional");
  await expect(page.getByTestId("staff-appointment-cita-1")).toContainText("Paciente Colaborador");
  await expect(page.getByTestId("staff-appointment-cita-2")).toHaveCount(0);
  await expect(page.getByTestId("staff-appointments")).not.toContainText("Paciente Propia");
  await expect(page.getByTestId("agenda-panel")).not.toContainText("Paciente Propia");
  await switchProfile(page, "second_practice");
  await expect(page.getByTestId("staff-appointments")).not.toContainText("Total:");
  await expect(page.getByTestId("staff-appointments-empty")).toContainText("Aún no hay citas.");
  await expect(page.getByTestId("agenda-panel")).not.toContainText("Paciente Colaborador");

  await switchProfile(page, "admin");
  await selectProfessional(page, "Tomás", "tomas");
  await page.getByTestId("agenda-detail-cita-1").click();
  const modal = page.getByRole("dialog", { name: "Detalle de la cita" });
  await expect(modal).toBeVisible();
  await expect(page.getByTestId("event-modal-patient")).toContainText("Cita");
  await expect(page.getByTestId("event-cancel-appointment")).toBeVisible();
  await page.getByTestId("event-reschedule-appointment").click();
  await expect(page.getByTestId("event-reschedule-panel")).toBeVisible();
  await expect(page.getByTestId("event-reschedule-date")).toHaveValue("2036-02-01");
  await expect(page.getByTestId("event-reschedule-search")).toHaveCount(0);
  await expect(page.getByTestId("event-reschedule-slots-pager")).toHaveCount(0);
  await expect(page.getByTestId("event-reschedule-slot-2036-02-01T09:00")).toHaveCount(0);
  await page.getByTestId("event-reschedule-date").fill("2036-02-02");
  await page.getByTestId("event-reschedule-slot-2036-02-02T09:00").click();
  await page.getByTestId("event-reschedule-submit").click();
  await acceptAck(page, "reprogramada");
  await expect(modal).toHaveCount(0);

  await page.getByTestId("agenda-date").fill("2036-02-02");
  await page.getByTestId("agenda-view-day").click();
  await page.getByTestId("agenda-detail-cita-1").click();
  await expect(modal).toBeVisible();
  await page.getByTestId("event-cancel-appointment").click();
  await expect(page.getByTestId("event-cancel-confirm")).toBeVisible();
  await page.getByTestId("event-cancel-confirm-yes").click();
  await acceptAck(page, "cancelada");
  await expect(modal).toHaveCount(0);

  await switchProfile(page, "professional");
  await expect(page.getByTestId("staff-appointment-cita-1")).toContainText("Cancelada");
  await page.getByTestId("staff-appointment-open-cita-1").click();
  await expect(page.getByTestId("staff-appointment-total-cita-1")).toHaveText("$30.000");
  await expect(page.locator('[data-testid^="staff-appointment-token-"]')).toHaveCount(0);
  await openStaffHistory(page);
  await expect(page.getByTestId("staff-history")).toContainText("Reprogramada");
  await expect(page.getByTestId("staff-history")).toContainText("Cancelada");
  await expect(page.getByTestId("staff-history")).toContainText("Camila Rojas");
  await expect(page.getByTestId("staff-history")).toContainText("Administrador/a");
});

test("editing only time preserves recorded home surcharge and item snapshot after catalog changes; reversal requires reason", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption("admin");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("nav-agenda").click();
  await page.getByTestId("staff-booking-open").click();
  const dialog = page.getByRole("dialog", { name: "Nueva reserva" });
  await expect(dialog).toBeVisible();
  await chooseStaffTreatment(page);
  await choosePredictive(page, "booking-professional", "Valentina", "pro-valentina");
  await expect(page.getByTestId("booking-incompatibility")).toBeVisible();
  await page.locator("#booking-variant").selectOption("home");
  await expect(page.getByTestId("booking-incompatibility")).toHaveCount(0);
  await fillPatient(page, "Paciente Domicilio", "12.345.678-5", "domicilio@demo.test", "+56 9 4444 0000");
  await page.locator("#booking-address").fill("Av. C10 123");
  await page.locator("#booking-sector").selectOption("sec-norte");
  await page.getByTestId("booking-coverage-confirm").check();
  await expect(page.getByTestId("booking-total")).toHaveText("$50.000");
  await page.getByTestId("staff-booking-time").fill("09:00");
  await page.getByTestId("booking-submit").click();
  await expect(dialog).toHaveCount(0);
  await acceptAck(page, "Paciente Domicilio");

  await switchProfile(page, "dual");
  await page.getByTestId("staff-appointment-open-cita-1").click();
  await expect(page.locator('[data-testid^="staff-appointment-token-"]')).toHaveCount(0);
  await expect(page.getByTestId("staff-appointment-total-cita-1")).toHaveText("$50.000");
  await closeDetailDialog(page);

  await switchProfile(page, "admin");
  await page.getByTestId("nav-services").click();
  const lumbarService = page.getByTestId("service-row").filter({ hasText: "Rehabilitación lumbar" });
  await lumbarService.getByTestId("svc-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar tratamiento" })).toBeVisible();
  await page.locator("#svc-home-price").fill("$52.000");
  await page.locator("#svc-home-price").blur();
  await page.getByTestId("svc-save").click();
  await acceptAck(page, "actualizado");
  await expect(lumbarService.getByTestId("service-home-state")).toContainText("$52.000");
  await page.getByTestId("coverage-edit").click();
  await expect(page.getByRole("dialog", { name: "Editar cobertura a domicilio" })).toBeVisible();
  await page.locator("#svc-sector-surcharge-1").fill("$8.000");
  await page.locator("#svc-sector-surcharge-1").blur();
  await page.getByTestId("coverage-save").click();
  await acceptAck(page, "Cobertura a domicilio guardada");

  await page.getByTestId("nav-agenda").click();
  await selectProfessional(page, "Valentina", "valentina");
  await page.getByTestId("agenda-detail-cita-1").click();
  await page.getByTestId("event-edit-appointment").click();
  const editDialog = page.getByRole("dialog", { name: "Editar reserva" });
  await expect(editDialog).toBeVisible();
  await expect(page.getByTestId("booking-total")).toHaveText("$50.000");
  await expect(page.getByTestId("booking-total-change")).toHaveCount(0);
  await page.getByTestId("booking-breakdown-toggle").click();
  await expect(page.getByTestId("booking-breakdown-item-tr-lumbar")).toContainText("$45.000");
  await expect(page.getByTestId("booking-breakdown-item-tr-lumbar")).not.toContainText("60 min");
  await expect(page.getByTestId("booking-duration")).toHaveCount(0);
  await expect(page.getByTestId("booking-treatment-chip-tr-lumbar")).toContainText("60 min");
  await expect(page.getByTestId("booking-base")).toHaveCount(0);
  await expect(page.getByTestId("booking-surcharge")).toHaveText("$5.000");
  await page.getByTestId("staff-booking-time").fill("10:00");
  await expect(page.getByTestId("booking-total")).toHaveText("$50.000");
  await page.getByTestId("booking-submit").click();
  await expect(editDialog).toHaveCount(0);
  await acceptAck(page, "Reserva actualizada");

  await page.getByTestId("agenda-detail-cita-1").click();
  await page.getByTestId("event-edit-appointment").click();
  await expect(editDialog).toBeVisible();
  await page.getByTestId("booking-breakdown-toggle").click();
  await page.getByTestId("booking-price-tr-lumbar").fill("$40.000");
  await page.getByTestId("booking-price-tr-lumbar").blur();
  await expect(page.getByTestId("booking-total")).toHaveText("$45.000");
  await expect(page.getByTestId("booking-total-change")).toContainText("$50.000");
  await expect(page.getByTestId("booking-total-change")).toContainText("$45.000");
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-error")).toContainText("motivo del precio acordado");
  await expect(page.locator("#booking-price-reason")).toBeFocused();
  await page.locator("#booking-price-reason").fill("Convenio C10 unico");
  await page.getByTestId("staff-booking-time").fill("11:00");
  await page.getByTestId("booking-submit").click();
  await expect(editDialog).toHaveCount(0);
  await acceptAck(page, "Reserva actualizada");

  await page.getByTestId("agenda-detail-cita-1").click();
  await expect(page.getByTestId("event-cita-1-breakdown-total")).toHaveText("$45.000");
  await page.getByTestId("event-cita-1-breakdown-toggle").click();
  await expect(page.getByTestId("event-cita-1-breakdown-item-tr-lumbar")).toContainText("Convenio C10 unico");
  await page.keyboard.press("Escape");

  await page.getByTestId("agenda-detail-cita-1").click();
  await page.getByTestId("event-edit-appointment").click();
  await expect(editDialog).toBeVisible();
  await page.getByTestId("booking-breakdown-toggle").click();
  await page.getByTestId("booking-price-tr-lumbar").fill("$45.000");
  await page.getByTestId("booking-price-tr-lumbar").blur();
  await expect(page.getByTestId("booking-total")).toHaveText("$50.000");
  await page.getByTestId("booking-submit").click();
  await expect(page.getByTestId("booking-error")).toContainText("motivo del precio acordado");
  await expect(page.locator("#booking-price-reason")).toBeFocused();
  await page.locator("#booking-price-reason").fill("Reversion C10 unica");
  await page.getByTestId("booking-submit").click();
  await expect(editDialog).toHaveCount(0);
  await acceptAck(page, "Reserva actualizada");

  await page.getByTestId("agenda-detail-cita-1").click();
  await page.getByTestId("event-cita-1-breakdown-toggle").click();
  await expect(page.getByTestId("event-cita-1-breakdown-item-note-tr-lumbar")).toContainText("Reversion C10 unica");
  await expect(page.getByTestId("event-cita-1-breakdown-item-note-tr-lumbar")).toContainText("Camila Rojas");
  await page.keyboard.press("Escape");

  await switchProfile(page, "dual");
  await page.getByTestId("staff-appointment-open-cita-1").click();
  await expect(page.locator('[data-testid^="staff-appointment-token-"]')).toHaveCount(0);
  await expect(page.getByTestId("staff-appointment-total-cita-1")).toHaveText("$50.000");
  const detailToggle = page.getByTestId("staff-cita-1-breakdown-toggle");
  await detailToggle.click();
  await expect(page.getByTestId("staff-cita-1-breakdown-item-tr-lumbar")).toContainText("$45.000");
  await expect(page.getByTestId("staff-cita-1-breakdown-content")).toContainText("$5.000");
  await openStaffHistory(page);
  await expect(page.getByTestId("staff-history")).toContainText("Reserva editada");
  await expect(page.getByTestId("staff-history")).toContainText("Total $50.000 → $45.000");
  await expect(page.getByTestId("staff-history")).toContainText("Total $45.000 → $50.000");
});

test("patient management view exposes safe history and no internal adjustment or correction notes", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2036-01-31T08:00:00"));
  await page.goto("/preview?qa=tools");
  await page.locator("#preview-scenario").selectOption("admin");
  await page.getByTestId("signin-submit").click();
  await page.getByTestId("mode-public").click();
  await openPublicBooking(page);
  await selectPublicTreatment(page, "lumbar", "tr-lumbar");
  await selectPublicVariant(page, "clinic");
  await selectPublicProfessional(page, "Tomás", "pro-tomas");
  await page.getByTestId("booking-date").fill("2036-02-01");
  await page.getByTestId("booking-slot-2036-02-01T09:00").click();
  await fillPatient(page, "Paciente Publico", "12.345.678-5", "publico@demo.test", "+56 9 4444 5555");
  await scrollToBookingSubmit(page);
  await page.getByTestId("booking-submit").click();
  await completePublicBookingConsent(page);
  await expectConfirmationRevealed(page);
  await closeReceipt(page);
  await page.getByTestId("mode-intranet").click();
  await page.getByTestId("nav-agenda").click();
  await expect(page.getByTestId("agenda-summary")).toBeVisible();

  await selectProfessional(page, "Tomás", "tomas");
  await page.getByTestId("agenda-detail-cita-1").click();
  await page.getByTestId("event-edit-appointment").click();
  const editDialog = page.getByRole("dialog", { name: "Editar reserva" });
  await expect(editDialog).toBeVisible();
  await page.getByTestId("booking-breakdown-toggle").click();
  await page.getByTestId("booking-price-tr-lumbar").fill("$26.000");
  await page.getByTestId("booking-price-tr-lumbar").blur();
  await page.locator("#booking-price-reason").fill("Motivo editado C10 XYZ");
  await page.getByTestId("staff-booking-time").fill("10:00");
  await page.getByTestId("booking-submit").click();
  await expect(editDialog).toHaveCount(0);
  await acceptAck(page, "Reserva actualizada");

  await switchProfile(page, "professional");
  await page.getByTestId("staff-appointment-open-cita-1").click();
  await expect(page.locator('[data-testid^="staff-appointment-token-"]')).toHaveCount(0);
  await openStaffCorrection(page);
  await page.getByTestId("staff-action-correct-cita-1").click();
  await expect(page.locator("#staff-correction-status")).toBeVisible();
  await page.locator("#staff-correction-status").selectOption("IN_PROGRESS");
  await page.getByTestId("staff-correction-reason").fill("Nota correccion C10 QWE");
  await page.getByTestId("staff-correction-submit").click();
  await acceptAck(page, "Corrección explícita");
  await closeDetailDialog(page);

  await page.getByTestId("mode-public").click();
  await openManageFromLanding(page);
  await expect(page.getByTestId("manage-total")).toHaveText("$26.000");
  await page.getByTestId("manage-breakdown-toggle").click();
  await expect(page.getByTestId("manage-breakdown-item-tr-lumbar")).toContainText("$26.000");
  const publicSecrets = [
    "Motivo inicial C10",
    "Motivo editado C10 XYZ",
    "Nota correccion C10 QWE",
    "Camila Rojas",
    "Total $30.000",
  ];
  for (const secret of publicSecrets) {
    await expect(page.getByTestId("manage-summary")).not.toContainText(secret);
    await expect(page.getByTestId("manage-history")).not.toContainText(secret);
    await expect(page.getByTestId("manage-breakdown-content")).not.toContainText(secret);
  }
  await expect(page.locator('[data-testid^="manage-price"]')).toHaveCount(0);
  await expect(page.getByTestId("manage-history-toggle")).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("manage-history-content")).toBeHidden();
  await expect(page.getByTestId("manage-history-search")).toHaveCount(0);
  await expect(page.getByTestId("manage-history-next")).toHaveCount(0);
  await openManageHistory(page);
  await expect(page.getByTestId("manage-history-content")).toBeVisible();
  await expect(page.getByTestId("manage-history")).toContainText("Reserva editada");
  await expect(page.getByTestId("manage-history")).toContainText("Corrección explícita");
  await expect(page.getByTestId("manage-history")).not.toContainText("Estado actualizado");
  await expect(page.getByTestId("manage-history-search")).toHaveCount(0);
  await expect(page.getByTestId("manage-history-next")).toHaveCount(0);
});

test("public appointment projection allowlists returned fields and denies out-of-scope staff operations", async () => {
  const storage = new Map<string, string>();
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
  };
  const { createMockAgendaAdapter } = await import(
    "../../resources/js/Features/Agenda/appointments"
  );
  const adapter = createMockAgendaAdapter();
  const admin = {
    fixture: "admin",
    token: "mock-token-admin",
    userId: "u-admin",
    username: "admin",
    displayName: "Camila Rojas",
    role: "administrator",
    practiceId: "central",
    practiceIds: ["central"],
    expiresAt: "2037-01-01T00:00:00.000Z",
  } as unknown as MockSession;
  const professional = {
    ...admin,
    fixture: "professional",
    token: "mock-token-pro",
    userId: "u-pro",
    username: "pro",
    displayName: "Tomás Pérez",
    role: "professional",
  } as unknown as MockSession;
  const now = new Date("2036-01-31T08:00:00");
  const input = {
    treatmentId: "tr-lumbar",
    items: [{ treatmentId: "tr-lumbar", agreedPriceClp: 25000 }],
    variant: "clinic" as const,
    professionalId: "pro-camila",
    date: "2036-02-01",
    start: "09:00",
    sectorId: "",
    address: "",
    coverageConfirmed: true,
    patient: {
      givenName: "Proyeccion",
      rut: "12.345.678-5",
      email: "proj@demo.test",
      phone: "+56 9 4444 0001",
    },
    priceReason: "Motivo secreto inicial C10",
  };
  const created = adapter.bookAsStaff(admin, "central", input, now);
  expect(created.status).toBe("valid");
  if (created.status !== "valid") {
    return;
  }
  const token = created.data.privateToken;
  const edited = adapter.updateAsStaff(
    admin,
    "central",
    created.data.id,
    {
      ...input,
      start: "09:10",
      items: [{ treatmentId: "tr-lumbar", agreedPriceClp: 26000 }],
      priceReason: "Motivo secreto editado C10",
    },
    now,
  );
  expect(edited.status).toBe("valid");
  const corrected = adapter.changeStatus(
    admin,
    "central",
    created.data.id,
    { status: "IN_PROGRESS", correction: true, reason: "Nota secreta correccion C10" },
    now,
  );
  expect(corrected.status).toBe("valid");

  const view = adapter.patientView(token, now);
  expect(view.status).toBe("valid");
  if (view.status !== "valid") {
    return;
  }
  const data = view.data;
  const serialized = JSON.stringify(data);
  const forbidden = [
    "Motivo secreto inicial C10",
    "Motivo secreto editado C10",
    "Nota secreta correccion C10",
    "adjustmentReason",
    "adjustedBy",
    "adjustedByName",
    "adjustedRole",
    "adjustedAt",
    "previousPrice",
    "actorId",
    "actorName",
    "actorRole",
    '"note"',
    "programId",
    "patientId",
    "privateToken",
    '"version"',
    "quotedAt",
    "catalogSubtotalClp",
    "sectorId",
    "coverageConfirmed",
  ];
  for (const key of forbidden) {
    expect(serialized).not.toContain(key);
  }
  expect(Object.keys(data.price.items[0]!).sort()).toEqual([
    "adjustmentClp",
    "agreedPriceClp",
    "catalogPriceClp",
    "durationMinutes",
    "treatmentId",
    "treatmentName",
    "variant",
  ]);
  expect(Object.keys(data.price).sort()).toEqual([
    "address",
    "baseClp",
    "durationMinutes",
    "items",
    "sectorDescription",
    "subtotalClp",
    "surchargeClp",
    "totalClp",
    "treatmentId",
    "treatmentName",
    "variant",
  ]);
  for (const entry of data.history) {
    expect(Object.keys(entry)).not.toContain("note");
    expect(Object.keys(entry)).not.toContain("previousPrice");
    expect(Object.keys(entry)).not.toContain("actorName");
  }
  expect(data.history.some((entry) => entry.action === "edited")).toBe(true);
  expect(data.history.some((entry) => entry.action === "corrected")).toBe(true);
  expect(data.price.totalClp).toBe(26000);
  expect(data.price.items[0]!.agreedPriceClp).toBe(26000);
  expect(typeof data.canModify).toBe("boolean");

  const publicResult = adapter.book(
    "central",
    {
      ...input,
      date: "2036-02-02",
      items: [{ treatmentId: "tr-lumbar" }],
      priceReason: undefined,
      consent: {
        care: true,
        data: true,
        marketing: false,
        declarant: "patient",
      },
    },
    now,
  );
  expect(publicResult.status).toBe("valid");
  if (publicResult.status === "valid") {
    const publicSerialized = JSON.stringify(publicResult.data);
    expect(publicSerialized).toContain("privateToken");
    for (const key of ["adjustmentReason", "adjustedBy", "previousPrice", "actorId", "actorName", "actorRole", '"note"']) {
      expect(publicSerialized).not.toContain(key);
    }
    expect(Object.keys(publicResult.data)).not.toContain("programId");
    expect(Object.keys(publicResult.data)).not.toContain("patientId");
    expect(Object.keys(publicResult.data)).not.toContain("cutoffHours");
  }

  // Collaborator cannot operate another professional's booking; admin can operate colleague booking.
  expect(adapter.getForStaff(professional, "central", created.data.id).status).toBe("forbidden");
  expect(adapter.cancelAsStaff(professional, "central", created.data.id, now).status).toBe("forbidden");
  expect(
    adapter.rescheduleAsStaff(
      professional,
      "central",
      created.data.id,
      { date: "2036-02-03", start: "09:00" },
      now,
    ).status,
  ).toBe("forbidden");
  const colleague = adapter.bookAsStaff(
    admin,
    "central",
    {
      ...input,
      items: [{ treatmentId: "tr-lumbar" }],
      professionalId: "pro-tomas",
      date: "2036-02-03",
      start: "10:00",
      priceReason: undefined,
    },
    now,
  );
  expect(colleague.status).toBe("valid");
  if (colleague.status === "valid") {
    expect(
      adapter.rescheduleAsStaff(
        admin,
        "central",
        colleague.data.id,
        { date: "2036-02-04", start: "10:00" },
        now,
      ).status,
    ).toBe("valid");
    expect(adapter.cancelAsStaff(admin, "central", colleague.data.id, now).status).toBe("valid");
    const otherPractice = {
      ...professional,
      practiceId: "norte",
      practiceIds: ["norte"],
      userId: "u-norte",
      displayName: "Ignacio Fuentes",
    } as unknown as MockSession;
    expect(
      adapter.cancelAsStaff(otherPractice, "central", colleague.data.id, now).status,
    ).toBe("forbidden");
  }
});

test("D-084 synthetic initial model enforces public price projection, snapshots, staffing and catalog compatibility", async () => {
  const storage = new Map<string, string>();
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
  };
  const catalog = {
    version: 1,
    practiceId: "norte",
    professionals: [
      {
        id: "pro-ignacio",
        name: "Ignacio Fuentes",
        email: "ignacio@norte.test",
        active: true,
        deleted: false,
      },
      {
        id: "pro-ana",
        name: "Ana Morales",
        email: "ana@norte.test",
        active: false,
        deleted: false,
      },
    ],
    treatments: [
      {
        id: "tr-deportiva",
        name: "Kinesiología deportiva",
        description: "",
        active: true,
        clinic: { enabled: true, durationMinutes: 40, priceClp: 35000 },
        home: { enabled: false, durationMinutes: 0, priceClp: 0 },
      },
    ],
    assignments: [
      { treatmentId: "tr-deportiva", professionalId: "pro-ignacio", variant: "clinic" },
    ],
    homeCoverage: { text: "", sectors: [] },
  };
  const writeCatalog = (
    professionals: typeof catalog.professionals,
    extras: Record<string, unknown> = {},
  ) => {
    storage.set(
      "logsalud.catalog.preview.v1",
      JSON.stringify({
        version: 1,
        practices: { norte: { ...catalog, ...extras, professionals } },
      }),
    );
  };
  writeCatalog(catalog.professionals);
  const { createMockAgendaAdapter } = await import(
    "../../resources/js/Features/Agenda/appointments"
  );
  const { agendaAccess } = await import("../../resources/js/Features/Agenda/blocks");
  const { publicBookingConfiguration } = await import(
    "../../resources/js/Features/Agenda/availability"
  );
  const adapter = createMockAgendaAdapter();
  const session = {
    fixture: "norte",
    token: "mock-token-norte",
    userId: "u-norte",
    username: "norte",
    displayName: "Ignacio Fuentes",
    role: "administrator",
    practiceId: "norte",
    practiceIds: ["norte"],
    expiresAt: "2037-01-01T00:00:00.000Z",
  } as unknown as MockSession;
  const access = agendaAccess(session, "norte");
  const baseSettings = {
    cutoffHours: 3,
    startIntervalMinutes: 15,
    requireInProgress: false,
    bookingMode: "initial" as const,
    showPublicPrices: false,
    initialDurationMinutes: 60,
    initialClinicEnabled: true,
    initialHomeEnabled: true,
    initialHomeSurchargeClp: 2000,
    initialBasePriceClp: 30000,
  };
  expect(access.saveSettings(baseSettings).ok).toBe(true);
  let config = publicBookingConfiguration("norte");
  expect(config.mode).toBe("initial");
  expect(config.available).toBe(true);
  expect(Object.prototype.hasOwnProperty.call(config, "basePriceClp")).toBe(false);
  expect(Object.prototype.hasOwnProperty.call(config, "totalClp")).toBe(false);
  expect(config.homeSurchargeClp).toBe(2000);
  expect(
    access.saveSettings({
      ...baseSettings,
      initialBasePriceClp: 0,
      initialHomeSurchargeClp: 0,
      showPublicPrices: true,
    }).ok,
  ).toBe(true);
  config = publicBookingConfiguration("norte");
  expect(config.basePriceClp).toBe(0);
  expect(config.homeSurchargeClp).toBe(0);
  expect(
    access.saveSettings({
      ...baseSettings,
      initialBasePriceClp: null,
      initialHomeSurchargeClp: 0,
      showPublicPrices: true,
    }).ok,
  ).toBe(true);
  config = publicBookingConfiguration("norte");
  expect(Object.prototype.hasOwnProperty.call(config, "basePriceClp")).toBe(false);
  expect(config.homeSurchargeClp).toBe(0);
  expect(
    access.saveSettings({
      ...baseSettings,
      initialBasePriceClp: 0,
      initialHomeSurchargeClp: 0,
      showPublicPrices: false,
    }).ok,
  ).toBe(true);
  config = publicBookingConfiguration("norte");
  expect(Object.prototype.hasOwnProperty.call(config, "basePriceClp")).toBe(false);
  expect(config.homeSurchargeClp).toBe(0);
  expect(access.saveSettings(baseSettings).ok).toBe(true);
  const now = new Date("2036-01-31T08:00:00");
  const patient = {
    givenName: "Ana Modelo",
    rut: "12.345.678-5",
    email: "ana.modelo@demo.test",
    phone: "+56 9 5555 1234",
  };
  const quoteClinic = adapter.quote("norte", {
    kind: "initial",
    variant: "clinic",
    professionalId: "pro-ignacio",
    sectorId: "",
    address: "",
    coverageConfirmed: true,
  });
  expect(quoteClinic.status).toBe("valid");
  if (quoteClinic.status !== "valid") return;
  expect(quoteClinic.data.kind).toBe("initial");
  expect(quoteClinic.data.items).toEqual([]);
  for (const key of ["baseClp", "subtotalClp", "totalClp", "adjustmentClp", "surchargeClp"]) {
    expect(Object.prototype.hasOwnProperty.call(quoteClinic.data, key)).toBe(false);
  }

  const initialClinic = adapter.book(
    "norte",
    {
      kind: "initial",
      variant: "clinic",
      professionalId: "pro-ignacio",
      date: "2036-02-02",
      start: "09:00",
      sectorId: "",
      address: "",
      coverageConfirmed: true,
      patient,
    },
    now,
  );
  expect(initialClinic.status).toBe("valid");
  if (initialClinic.status !== "valid") return;
  expect(initialClinic.data.kind).toBe("initial");
  expect(initialClinic.data.treatmentId).toBeUndefined();
  expect(initialClinic.data.treatmentName).toBeUndefined();
  expect(initialClinic.data.price.durationMinutes).toBe(60);
  const clinicSerialized = JSON.stringify(initialClinic.data);
  for (const key of [
    "baseClp",
    "subtotalClp",
    "totalClp",
    "surchargeClp",
    "catalogPriceClp",
    "agreedPriceClp",
    "adjustmentClp",
  ]) {
    expect(clinicSerialized).not.toContain(`"${key}"`);
  }

  const initialHome = adapter.book(
    "norte",
    {
      kind: "initial",
      variant: "home",
      professionalId: "pro-ignacio",
      date: "2036-02-02",
      start: "11:00",
      sectorId: "",
      address: "Av. Siempre Viva 123",
      coverageConfirmed: true,
      patient,
    },
    now,
  );
  expect(initialHome.status).toBe("valid");
  if (initialHome.status !== "valid") return;
  expect(initialHome.data.price.surchargeClp).toBe(2000);
  const homeSerialized = JSON.stringify(initialHome.data);
  for (const key of ["baseClp", "subtotalClp", "totalClp", "catalogPriceClp", "agreedPriceClp", "adjustmentClp"]) {
    expect(homeSerialized).not.toContain(`"${key}"`);
  }

  // Settings changed later never mutate stored snapshots or reschedule duration.
  expect(
    access.saveSettings({
      ...baseSettings,
      initialDurationMinutes: 30,
      initialHomeSurchargeClp: 7000,
      initialBasePriceClp: 40000,
      showPublicPrices: true,
    }).ok,
  ).toBe(true);
  const newQuote = adapter.quote("norte", {
    kind: "initial",
    variant: "home",
    professionalId: "pro-ignacio",
    sectorId: "",
    address: "Av. Siempre Viva 123",
    coverageConfirmed: true,
  });
  expect(newQuote.status).toBe("valid");
  if (newQuote.status === "valid") {
    expect(newQuote.data.surchargeClp).toBe(7000);
    expect(newQuote.data.baseClp).toBe(40000);
    expect(newQuote.data.totalClp).toBe(47000);
  }
  const homeToken = initialHome.data.privateToken;
  const oldView = adapter.patientView(homeToken, now);
  expect(oldView.status).toBe("valid");
  if (oldView.status !== "valid") return;
  expect(oldView.data.price.durationMinutes).toBe(60);
  expect(oldView.data.price.baseClp).toBe(30000);
  expect(oldView.data.price.surchargeClp).toBe(2000);
  expect(oldView.data.price.totalClp).toBe(32000);
  const rescheduled = adapter.rescheduleAsPatient(
    homeToken,
    { date: "2036-02-03", start: "10:00" },
    now,
  );
  expect(rescheduled.status).toBe("valid");
  if (rescheduled.status === "valid") {
    expect(rescheduled.data.date).toBe("2036-02-03");
    expect(rescheduled.data.price.durationMinutes).toBe(60);
    expect(rescheduled.data.price.totalClp).toBe(32000);
  }

  // Existing staff edit keeps kind, identity, base and duration; modality change uses current fee.
  const editedClinic = adapter.updateAsStaff(
    session,
    "norte",
    initialHome.data.id,
    {
      kind: "initial",
      variant: "clinic",
      professionalId: "pro-ignacio",
      date: "2036-02-04",
      start: "09:00",
      sectorId: "",
      address: "",
      coverageConfirmed: true,
      patient,
    },
    now,
  );
  expect(editedClinic.status).toBe("valid");
  if (editedClinic.status === "valid") {
    expect(editedClinic.data.kind).toBe("initial");
    expect(editedClinic.data.treatmentId).toBeUndefined();
    expect(editedClinic.data.price.durationMinutes).toBe(60);
    expect(editedClinic.data.price.baseClp).toBe(30000);
    expect(editedClinic.data.price.surchargeClp).toBe(0);
    expect(editedClinic.data.price.totalClp).toBe(30000);
    expect(editedClinic.data.history.some((entry) => entry.previousPrice?.totalClp === 32000)).toBe(
      true,
    );
  }
  const editedHome = adapter.updateAsStaff(
    session,
    "norte",
    initialHome.data.id,
    {
      kind: "initial",
      variant: "home",
      professionalId: "pro-ignacio",
      date: "2036-02-04",
      start: "10:00",
      sectorId: "",
      address: "Av. Siempre Viva 123",
      coverageConfirmed: true,
      patient,
    },
    now,
  );
  expect(editedHome.status).toBe("valid");
  if (editedHome.status === "valid") {
    expect(editedHome.data.price.baseClp).toBe(30000);
    expect(editedHome.data.price.surchargeClp).toBe(7000);
    expect(editedHome.data.price.totalClp).toBe(37000);
  }

  // Catalog mode public DTO hides all monetary fields until visibility is enabled.
  expect(
    access.saveSettings({
      ...baseSettings,
      bookingMode: "catalog",
      showPublicPrices: false,
      initialHomeEnabled: false,
      initialHomeSurchargeClp: null,
      initialBasePriceClp: null,
    }).ok,
  ).toBe(true);
  const catalogQuote = adapter.quote("norte", {
    kind: "catalog",
    treatmentId: "tr-deportiva",
    items: [{ treatmentId: "tr-deportiva" }],
    variant: "clinic",
    professionalId: "pro-ignacio",
    sectorId: "",
    address: "",
    coverageConfirmed: true,
  });
  expect(catalogQuote.status).toBe("valid");
  if (catalogQuote.status === "valid") {
    const serialized = JSON.stringify(catalogQuote.data);
    for (const key of ["baseClp", "subtotalClp", "totalClp", "catalogPriceClp", "agreedPriceClp", "adjustmentClp"]) {
      expect(serialized).not.toContain(`"${key}"`);
    }
  }
  const catalogBookingInput = {
    kind: "catalog" as const,
    treatmentId: "tr-deportiva",
    items: [{ treatmentId: "tr-deportiva" }],
    variant: "clinic" as const,
    professionalId: "pro-ignacio",
    date: "2036-02-06",
    start: "09:00",
    sectorId: "",
    address: "",
    coverageConfirmed: true,
    patient: { ...patient, email: "catalogo@demo.test" },
  };
  const beforeRejected = adapter.listForStaff(session, "norte");
  expect(beforeRejected.status).toBe("valid");
  const countBefore = beforeRejected.status === "valid" ? beforeRejected.data.length : 0;
  // Catalog mode rejects an initial kind public quote/booking/availability without mutation.
  expect(
    adapter.quote("norte", {
      kind: "initial",
      variant: "clinic",
      professionalId: "pro-ignacio",
      sectorId: "",
      address: "",
      coverageConfirmed: true,
    }).status,
  ).not.toBe("valid");
  expect(adapter.availableSlots("norte", { kind: "initial", date: "2036-02-06", variant: "clinic", professionalId: "pro-ignacio" }, now).status).not.toBe("valid");
  expect(
    adapter.book(
      "norte",
      {
        kind: "initial",
        variant: "clinic",
        professionalId: "pro-ignacio",
        date: "2036-02-06",
        start: "11:00",
        sectorId: "",
        address: "",
        coverageConfirmed: true,
        patient,
      },
      now,
    ).status,
  ).not.toBe("valid");
  const catalogBooking = adapter.book("norte", catalogBookingInput, now);
  expect(catalogBooking.status).toBe("valid");
  if (catalogBooking.status !== "valid") return;
  const afterRejected = adapter.listForStaff(session, "norte");
  expect(afterRejected.status === "valid" ? afterRejected.data.length : -1).toBe(countBefore + 1);
  const catalogSerialized = JSON.stringify(catalogBooking.data);
  for (const key of ["baseClp", "subtotalClp", "totalClp", "surchargeClp", "catalogPriceClp", "agreedPriceClp", "adjustmentClp"]) {
    expect(catalogSerialized).not.toContain(`"${key}"`);
  }
  expect(access.saveSettings({ ...baseSettings, bookingMode: "catalog", showPublicPrices: true, initialHomeEnabled: false, initialHomeSurchargeClp: null, initialBasePriceClp: null }).ok).toBe(true);
  const visibleCatalog = adapter.patientView(catalogBooking.data.privateToken, now);
  expect(visibleCatalog.status).toBe("valid");
  if (visibleCatalog.status === "valid") {
    expect(visibleCatalog.data.price.baseClp).toBe(35000);
    expect(visibleCatalog.data.price.totalClp).toBe(35000);
  }

  // Existing private initial management/reschedule survives a public mode change.
  const rescheduleInitialInCatalogMode = adapter.rescheduleAsPatient(
    homeToken,
    { date: "2036-02-05", start: "11:00" },
    now,
  );
  expect(rescheduleInitialInCatalogMode.status).toBe("valid");
  if (rescheduleInitialInCatalogMode.status === "valid") {
    expect(rescheduleInitialInCatalogMode.data.price.durationMinutes).toBe(60);
    expect(rescheduleInitialInCatalogMode.data.price.totalClp).toBe(37000);
  }

  // Initial mode rejects public catalog requests, while staff catalog booking stays available.
  expect(access.saveSettings(baseSettings).ok).toBe(true);
  const beforeInitialModeRejected = adapter.listForStaff(session, "norte");
  const initialModeCount =
    beforeInitialModeRejected.status === "valid" ? beforeInitialModeRejected.data.length : 0;
  expect(adapter.quote("norte", catalogBookingInput).status).not.toBe("valid");
  expect(adapter.availableSlots("norte", { kind: "catalog", date: "2036-02-07", treatmentId: "tr-deportiva", items: [{ treatmentId: "tr-deportiva" }], variant: "clinic", professionalId: "pro-ignacio" }, now).status).not.toBe("valid");
  expect(adapter.book("norte", { ...catalogBookingInput, date: "2036-02-07", start: "10:00" }, now).status).not.toBe("valid");
  expect(adapter.quote("norte", catalogBookingInput, "staff").status).toBe("valid");
  const staffCatalog = adapter.bookAsStaff(
    session,
    "norte",
    {
      ...catalogBookingInput,
      date: "2036-02-07",
      start: "09:00",
      patient: { ...patient, email: "staff.catalogo@demo.test" },
    },
    now,
  );
  expect(staffCatalog.status).toBe("valid");
  if (staffCatalog.status === "valid") {
    expect(staffCatalog.data.kind).toBe("catalog");
  }
  const afterInitialModeRejected = adapter.listForStaff(session, "norte");
  expect(
    afterInitialModeRejected.status === "valid" ? afterInitialModeRejected.data.length : -1,
  ).toBe(initialModeCount + 1);
  const rescheduleCatalogInInitialMode = adapter.rescheduleAsPatient(
    catalogBooking.data.privateToken,
    { date: "2036-02-08", start: "11:00" },
    now,
  );
  expect(rescheduleCatalogInInitialMode.status).toBe("valid");
  if (rescheduleCatalogInInitialMode.status === "valid") {
    expect(rescheduleCatalogInInitialMode.data.price.durationMinutes).toBe(40);
    expect(
      Object.prototype.hasOwnProperty.call(rescheduleCatalogInInitialMode.data.price, "totalClp"),
    ).toBe(false);
  }

  // Multiple or zero active professionals block initial mode and refuse saving it.
  writeCatalog(catalog.professionals.map((p) => ({ ...p, active: true })));
  expect(publicBookingConfiguration("norte").available).toBe(false);
  expect(adapter.quote("norte", { kind: "initial", variant: "clinic", professionalId: "pro-ignacio", sectorId: "", address: "", coverageConfirmed: true }).status).not.toBe("valid");
  const beforeInvalidStaffingRejected = adapter.listForStaff(session, "norte");
  const invalidStaffingCount =
    beforeInvalidStaffingRejected.status === "valid" ? beforeInvalidStaffingRejected.data.length : 0;
  expect(adapter.quote("norte", catalogBookingInput).status).not.toBe("valid");
  expect(adapter.availableSlots("norte", { kind: "catalog", date: "2036-02-09", treatmentId: "tr-deportiva", items: [{ treatmentId: "tr-deportiva" }], variant: "clinic", professionalId: "pro-ignacio" }, now).status).not.toBe("valid");
  expect(adapter.book("norte", { ...catalogBookingInput, date: "2036-02-09", start: "10:00" }, now).status).not.toBe("valid");
  const afterInvalidStaffingRejected = adapter.listForStaff(session, "norte");
  expect(
    afterInvalidStaffingRejected.status === "valid" ? afterInvalidStaffingRejected.data.length : -1,
  ).toBe(invalidStaffingCount);
  expect(access.saveSettings(baseSettings)).toMatchObject({ ok: false, field: "bookingMode" });
  writeCatalog(catalog.professionals.map((p) => ({ ...p, active: false })));
  expect(publicBookingConfiguration("norte").available).toBe(false);
  expect(adapter.availableSlots("norte", { kind: "initial", date: "2036-02-02", variant: "clinic", professionalId: "pro-ignacio" }, now).status).not.toBe("valid");

  // D-086 multi initial with active specialty associations is valid; legacy true is ignored.
  const multiSpecialties = [
    { id: "esp-deportiva", name: "Kinesiología deportiva", active: true },
    { id: "esp-respiratoria", name: "Kinesiología respiratoria", active: true },
  ];
  const multiProfessionals = [
    {
      ...catalog.professionals[0]!,
      specialtyIds: ["esp-deportiva", "esp-respiratoria"],
    },
    {
      ...catalog.professionals[1]!,
      specialtyIds: ["esp-deportiva"],
    },
  ].map((person) => ({ ...person, active: true }));
  writeCatalog(multiProfessionals, { specialties: multiSpecialties });
  const legacySaved = access.saveSettings({ ...baseSettings, requireInProgress: true });
  expect(legacySaved).toMatchObject({ ok: true, data: { requireInProgress: false } });
  config = publicBookingConfiguration("norte");
  expect(config.mode).toBe("initial");
  expect(config.available).toBe(true);
  expect(config.requiresSelection).toBe(true);
  expect(config.specialties.map((item) => item.name)).toEqual([
    "Kinesiología deportiva",
    "Kinesiología respiratoria",
  ]);
  expect(config.professionals.map((item) => item.name)).toEqual([
    "Ana Morales",
    "Ignacio Fuentes",
  ]);
  expect(config.professionals.find((item) => item.id === "pro-ana")?.specialtyIds).toEqual([
    "esp-deportiva",
  ]);
  expect(config.professionals.find((item) => item.id === "pro-ignacio")?.specialtyIds).toEqual([
    "esp-deportiva",
    "esp-respiratoria",
  ]);
  expect(Object.prototype.hasOwnProperty.call(config, "professionalId")).toBe(false);

  const beforeMulti = adapter.listForStaff(session, "norte");
  const beforeMultiCount = beforeMulti.status === "valid" ? beforeMulti.data.length : 0;
  expect(
    adapter.quote("norte", {
      kind: "initial",
      variant: "clinic",
      specialtyId: "esp-respiratoria",
      professionalId: "pro-ana",
      sectorId: "",
      address: "",
      coverageConfirmed: true,
    }).status,
  ).not.toBe("valid");
  expect(
    adapter.availableSlots(
      "norte",
      { kind: "initial", date: "2036-02-10", variant: "clinic", professionalId: "pro-ignacio" },
      now,
    ).status,
  ).not.toBe("valid");
  expect(
    adapter.book(
      "norte",
      {
        kind: "initial",
        variant: "clinic",
        specialtyId: "esp-respiratoria",
        professionalId: "pro-ana",
        date: "2036-02-10",
        start: "09:00",
        sectorId: "",
        address: "",
        coverageConfirmed: true,
        patient: { ...patient, email: "unassociated@demo.test" },
      },
      now,
    ).status,
  ).not.toBe("valid");
  const afterRejectedMulti = adapter.listForStaff(session, "norte");
  expect(
    afterRejectedMulti.status === "valid" ? afterRejectedMulti.data.length : -1,
  ).toBe(beforeMultiCount);

  const multiQuote = adapter.quote("norte", {
    kind: "initial",
    variant: "clinic",
    specialtyId: "esp-deportiva",
    professionalId: "pro-ignacio",
    sectorId: "",
    address: "",
    coverageConfirmed: true,
  });
  expect(multiQuote.status).toBe("valid");
  if (multiQuote.status === "valid") {
    expect(multiQuote.data.specialtyId).toBe("esp-deportiva");
    expect(multiQuote.data.specialtyName).toBe("Kinesiología deportiva");
  }
  const multiBook = adapter.book(
    "norte",
    {
      kind: "initial",
      variant: "clinic",
      specialtyId: "esp-deportiva",
      professionalId: "pro-ignacio",
      date: "2036-02-10",
      start: "09:00",
      sectorId: "",
      address: "",
      coverageConfirmed: true,
      patient: { ...patient, email: "multi@demo.test" },
    },
    now,
  );
  expect(multiBook.status).toBe("valid");
  if (multiBook.status !== "valid") return;
  expect(multiBook.data.specialtyId).toBe("esp-deportiva");
  expect(multiBook.data.specialtyName).toBe("Kinesiología deportiva");
  expect(multiBook.data.professionalId).toBe("pro-ignacio");
  expect(multiBook.data.price.durationMinutes).toBe(60);
  expect(
    adapter.changeStatus(
      session,
      "norte",
      multiBook.data.id,
      { status: "COMPLETED" },
      now,
    ).status,
  ).toBe("valid");
});
