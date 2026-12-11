import { test, expect } from "../support/fixtures";
import { createUser, createChildPhone, device, YOUTUBE, WHATSAPP, type TestUser } from "../support/db";

test.describe("Controls – bedtime, study time and always-allowed apps", () => {
  let parent: TestUser;

  test.beforeEach(async ({ app }) => {
    parent = await createUser("amma@example.com", "secret123");
    await createChildPhone("K7P2QM", { parent });
    await app.loginAndWait(parent.email, parent.password);
    await app.openControls("schedule");
  });

  const card = (app: { page: import("@playwright/test").Page }, type: "bedtime" | "study") => app.page.locator(`#sched-${type}`);

  test("shows the default times and days", async ({ app }) => {
    await expect(card(app, "bedtime").locator("[data-start]")).toHaveValue("21:00");
    await expect(card(app, "bedtime").locator("[data-end]")).toHaveValue("06:00");
    await expect(card(app, "bedtime").locator("[data-days] button.on")).toHaveCount(7);
    await expect(card(app, "study").locator("[data-days] button.on")).toHaveCount(5); // Monday to Friday
    await expect(card(app, "bedtime")).toHaveClass(/off/);
  });

  test("turning bedtime on saves the schedule", async ({ app }) => {
    await card(app, "bedtime").locator(".switch").click();
    await expect(app.toast).toHaveText("Bedtime is on");
    await expect(card(app, "bedtime")).not.toHaveClass(/off/);
    expect((await device("K7P2QM")).schedules.bedtime).toEqual({ enabled: true, start: "21:00", end: "06:00", days: [0, 1, 2, 3, 4, 5, 6] });
  });

  test("times and days cannot be changed while a schedule is off", async ({ app }) => {
    await expect(card(app, "study").locator(".days")).toHaveCSS("pointer-events", "none");
    await expect(card(app, "study").locator(".timeRow")).toHaveCSS("pointer-events", "none");
  });

  test("changing the study time and days is saved", async ({ app }) => {
    await card(app, "study").locator(".switch").click();
    await expect(app.toast).toHaveText("Study time is on");
    await card(app, "study").locator("[data-start]").fill("15:30");
    await expect(app.toast).toHaveText("Saved");
    await card(app, "study").locator('[data-day="1"]').click(); // remove Monday
    await expect(card(app, "study").locator('[data-day="1"]')).not.toHaveClass(/on/);

    await expect.poll(async () => (await device("K7P2QM")).schedules?.study).toMatchObject({ start: "15:30", days: [2, 3, 4, 5] });
  });

  test("at least one day must stay selected", async ({ app }) => {
    await card(app, "study").locator(".switch").click();
    await expect(app.toast).toHaveText("Study time is on");
    for (const day of [1, 2, 3, 4]) {
      await card(app, "study").locator(`[data-day="${day}"]`).click();
      await expect(app.toast).toHaveText("Saved");
      await expect.poll(async () => (await device("K7P2QM")).schedules.study.days).not.toContain(day);
    }
    await card(app, "study").locator('[data-day="5"]').click(); // the last one
    await expect(app.toast).toHaveText("Choose at least one day");
    await expect(card(app, "study").locator('[data-day="5"]')).toHaveClass(/on/);
    expect((await device("K7P2QM")).schedules.study.days).toEqual([5]);
  });

  test("the start and end time cannot be the same", async ({ app }) => {
    await card(app, "bedtime").locator(".switch").click();
    await expect(app.toast).toHaveText("Bedtime is on");
    await card(app, "bedtime").locator("[data-end]").fill("21:00");
    await expect(app.toast).toHaveText("Start and end time cannot be the same");
    expect((await device("K7P2QM")).schedules.bedtime.end).toBe("06:00"); // not saved
  });

  test("[KNOWN ISSUE] a time that was not saved goes back to the saved time", async ({ app }) => {
    // BUG-01 (see BUGS.md): renderSchedule() skips the card while the time box has focus, so the rejected
    // time stays on screen and looks saved (until the 30-second refresh). This test passes once fixed.
    test.fail(true, "BUG-01: rejected time stays on screen");
    await card(app, "bedtime").locator(".switch").click();
    await expect(app.toast).toHaveText("Bedtime is on");
    await card(app, "bedtime").locator("[data-end]").fill("21:00");
    await expect(app.toast).toHaveText("Start and end time cannot be the same");
    await app.page.locator("#tab-controls .topbar").click(); // leave the time box
    await expect(card(app, "bedtime").locator("[data-end]")).toHaveValue("06:00", { timeout: 3000 });
  });

  test("shows 'Active now' only while a schedule is on and running", async ({ app }) => {
    await card(app, "bedtime").locator(".switch").click();
    await expect(app.toast).toHaveText("Bedtime is on");
    await card(app, "bedtime").locator("[data-start]").fill("00:00");
    await expect(app.toast).toHaveText("Saved");
    await card(app, "bedtime").locator("[data-end]").fill("23:59");
    await expect(card(app, "bedtime").locator("[data-now]")).toBeVisible();

    await card(app, "bedtime").locator(".switch").click();
    await expect(app.toast).toHaveText("Bedtime is off");
    await expect(card(app, "bedtime").locator("[data-now]")).toBeHidden();
  });

  test("chooses apps that still work during bedtime", async ({ app }) => {
    await expect(app.page.locator("#allowList")).toHaveText("No apps chosen yet.");
    await app.page.locator("#allowBtn").click();
    await app.expectSheetOpen("allowSheet");

    await app.page.locator("#pickSearch").fill("whats");
    await expect(app.page.locator("#pickList .pickRow")).toHaveCount(1);
    await app.page.locator("#pickList .pickRow").filter({ hasText: "WhatsApp" }).locator(".switch").click();
    await app.page.locator("#pickSearch").fill("");
    await app.page.locator("#pickList .pickRow").filter({ hasText: "YouTube" }).locator(".switch").click();
    await app.page.locator("#pickSave").click();

    await expect(app.toast).toHaveText("Saved");
    await expect(app.page.locator("#allowList .siteChip")).toHaveText(["check_circleWhatsAppclose", "check_circleYouTubeclose"]);
    expect((await device("K7P2QM")).allowedApps).toEqual([WHATSAPP, YOUTUBE]);
  });
});
