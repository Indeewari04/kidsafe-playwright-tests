import { test, expect } from "../support/fixtures";
import { createUser, createChildPhone, setUsageToday, adminDb, YOUTUBE, TIKTOK, WHATSAPP, HOME, minutesAgo, type TestUser } from "../support/db";

test.describe("Home screen", () => {
  let parent: TestUser;

  test.beforeEach(async () => {
    parent = await createUser("amma@example.com", "secret123");
  });

  test("shows the phone's battery, internet and permissions", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent });
    await app.loginAndWait(parent.email, parent.password);

    await expect(app.page.locator("#batteryText")).toHaveText("64%");
    await expect(app.page.locator("#networkText")).toHaveText("Wi-Fi");
    await expect(app.page.locator("#permChips .permChip")).toHaveCount(6);
    await expect(app.page.locator("#permChips .permChip.off")).toHaveCount(0);
    await expect(app.page.locator("#phoneUpdated")).toHaveText("1 min ago");
  });

  test("warns about low battery and settings that are turned off", async ({ app }) => {
    await createChildPhone("K7P2QM", {
      parent,
      extra: { status: { time: Date.now(), battery: 12, charging: false, network: "offline", location: false, gps: true, usage: true, overlay: true, webFilter: false, notifications: true } },
    });
    await app.loginAndWait(parent.email, parent.password);

    await expect(app.page.locator("#batteryFill")).toHaveClass("low");
    await expect(app.page.locator("#batteryIcon")).toHaveText("battery_alert");
    await expect(app.page.locator("#networkText")).toHaveText("Offline");
    await expect(app.page.locator("#permChips .permChip.off")).toHaveText(["errorLocation", "errorWeb filter"]);
  });

  test("waits for the phone if it has not sent its status yet", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent, extra: { status: null } });
    await app.loginAndWait(parent.email, parent.password);
    await expect(app.page.locator("#phoneWaiting")).toBeVisible();
    await expect(app.page.locator("#phoneInfo")).toBeHidden();
  });

  test("shows today's screen time and the most used apps", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent });
    await setUsageToday("K7P2QM", [
      { package: YOUTUBE, minutes: 92 },
      { package: TIKTOK, minutes: 45 },
      { package: WHATSAPP, minutes: 20 },
    ]);
    await app.loginAndWait(parent.email, parent.password);

    await expect(app.page.locator("#todayTotal")).toHaveText("2h 37m");
    await expect(app.kid("Nimal")).toContainText("2h 37m");
    await expect(app.page.locator("#weekBars .barCol")).toHaveCount(7);
    await expect(app.page.locator("#weekBars .barCol.today .barTip")).toHaveText("2h 37m");

    const rows = app.page.locator("#mostUsed .appRow");
    await expect(rows.locator("b")).toHaveText(["YouTube", "TikTok", "WhatsApp"]);
    await expect(rows.locator(".appTime")).toHaveText(["1h 32m", "45m", "20m"]);
  });

  test("says so when there is no screen time yet today", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent });
    await app.loginAndWait(parent.email, parent.password);
    await expect(app.page.locator("#todayTotal")).toHaveText("0m");
    await expect(app.page.locator("#mostUsed")).toHaveText("No screen time yet today.");
  });

  test("screen time updates live while the parent is watching", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent });
    await setUsageToday("K7P2QM", [{ package: YOUTUBE, minutes: 10 }]);
    await app.loginAndWait(parent.email, parent.password);
    await expect(app.page.locator("#todayTotal")).toHaveText("10m");

    await setUsageToday("K7P2QM", [{ package: YOUTUBE, minutes: 75 }]);
    await expect(app.page.locator("#todayTotal")).toHaveText("1h 15m");
  });

  test("quick cards: location, app limits and web filter", async ({ app }) => {
    await createChildPhone("K7P2QM", {
      parent,
      extra: {
        zones: [{ id: "z1", name: "Home", ...HOME, radius: 200 }],
        rules: { [YOUTUBE]: { name: "YouTube", blocked: false, limitMinutes: 60 }, [TIKTOK]: { name: "TikTok", blocked: true, limitMinutes: 0 } },
        webFilterActive: false,
      },
    });
    await app.loginAndWait(parent.email, parent.password);

    await expect(app.page.locator("#qLocation")).toHaveText("At Home");
    await expect(app.page.locator("#qApps")).toHaveText("2 apps");
    await expect(app.page.locator("#qWeb")).toHaveText("OFF");
  });

  test("shows how long ago an offline phone was seen", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent, extra: { lastLocation: { ...HOME, accuracy: 20, time: minutesAgo(90) } } });
    await app.loginAndWait(parent.email, parent.password);
    await expect(app.page.locator("#qLocation")).toHaveText("1 hr ago");
  });
});
