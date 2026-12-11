import { test, expect } from "../support/fixtures";
import { createUser, createChildPhone, setUsageToday, device, YOUTUBE, TIKTOK, WHATSAPP, type TestUser } from "../support/db";

test.describe("Controls – app limits and blocking", () => {
  let parent: TestUser;

  test.beforeEach(async ({ app }) => {
    parent = await createUser("amma@example.com", "secret123");
    await createChildPhone("K7P2QM", { parent });
    await setUsageToday("K7P2QM", [{ package: TIKTOK, minutes: 45 }, { package: YOUTUBE, minutes: 92 }]);
    await app.loginAndWait(parent.email, parent.password);
    await app.openControls("apps");
  });

  test("lists the child's apps, most used first", async ({ app }) => {
    await expect(app.page.locator("#appList .appPill b")).toHaveText(["YouTube", "TikTok", "Calculator", "WhatsApp"]);
    await expect(app.appPill("YouTube").locator(".pillTime")).toHaveText("1h 32m");
    await expect(app.appPill("Calculator").locator(".pillTime")).toHaveText("-");
  });

  test("search finds apps by name", async ({ app }) => {
    await app.page.locator("#appSearch").fill("whats");
    await expect(app.page.locator("#appList .appPill b")).toHaveText(["WhatsApp"]);
  });

  test("sets a daily limit with the + button", async ({ app }) => {
    await app.openAppSheet("WhatsApp");
    await expect(app.page.locator("#sheetUsed")).toHaveText("Used today: 0m");
    await expect(app.page.locator("#dialTime")).toHaveText("No limit");

    for (let i = 0; i < 6; i++) await app.page.locator("#limitPlus").click(); // 6 × 15 min
    await expect(app.page.locator("#dialTime")).toHaveText("01 : 30");
    await app.page.locator("#sheetSave").click();

    await expect(app.toast).toHaveText("Saved");
    await expect(app.appPill("WhatsApp")).toContainText("1h 30m a day");
    expect((await device("K7P2QM")).rules[WHATSAPP]).toEqual({ name: "WhatsApp", blocked: false, limitMinutes: 90 });
  });

  test("the limit cannot go below zero or above 8 hours", async ({ app }) => {
    await app.openAppSheet("WhatsApp");
    await app.page.locator("#limitMinus").click();
    await expect(app.page.locator("#dialTime")).toHaveText("No limit");

    for (let i = 0; i < 40; i++) await app.page.locator("#limitPlus").click(); // 10 hours worth of clicks
    await expect(app.page.locator("#dialTime")).toHaveText("08 : 00");
  });

  test("shows 'Limit reached' when today's use is over the limit", async ({ app }) => {
    await app.openAppSheet("YouTube");
    for (let i = 0; i < 4; i++) await app.page.locator("#limitPlus").click(); // 1 hour, but 1h 32m used
    await app.page.locator("#sheetSave").click();
    await expect(app.appPill("YouTube").locator(".tag")).toHaveText(/Limit reached/);
  });

  test("blocks an app completely", async ({ app }) => {
    await app.openAppSheet("TikTok");
    await app.page.locator("#appSheet .switch").click();
    await expect(app.page.locator("#limitBox")).toHaveCSS("pointer-events", "none"); // the dial is turned off
    await app.page.locator("#sheetSave").click();

    await expect(app.toast).toHaveText("TikTok is blocked");
    await expect(app.appPill("TikTok").locator(".tag")).toHaveText(/Blocked/);
    expect((await device("K7P2QM")).rules[TIKTOK]).toMatchObject({ blocked: true });
  });

  test("'No limit' removes a limit", async ({ app }) => {
    await app.openAppSheet("WhatsApp");
    await app.page.locator("#limitPlus").click();
    await app.page.locator("#sheetSave").click();
    await expect(app.appPill("WhatsApp")).toContainText("15m a day");

    await app.openAppSheet("WhatsApp");
    await expect(app.page.locator("#dialTime")).toHaveText("00 : 15");
    await app.page.locator("#limitNone").click();
    await app.page.locator("#sheetSave").click();
    await expect(app.toast).toHaveText("Saved");
    await expect(app.appPill("WhatsApp").locator(".tag")).toHaveCount(0);
    expect((await device("K7P2QM")).rules[WHATSAPP].limitMinutes).toBe(0);
  });
});
