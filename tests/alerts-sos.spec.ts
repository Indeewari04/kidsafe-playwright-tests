import { test, expect } from "../support/fixtures";
import { createUser, createChildPhone, addAlert, adminDb, device, minutesAgo, HOME, type TestUser } from "../support/db";

test.describe("Alerts and SOS", () => {
  let parent: TestUser;

  test.beforeEach(async () => {
    parent = await createUser("amma@example.com", "secret123");
  });

  test("lists alerts newest first with a badge for unread ones", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent });
    await addAlert("K7P2QM", "battery", "Battery is low (14%)", minutesAgo(60));
    await addAlert("K7P2QM", "zone_enter", "Nimal arrived at Home.", minutesAgo(30));
    await addAlert("K7P2QM", "tamper", "Location was turned off on Nimal's phone.", minutesAgo(5));
    await app.loginAndWait(parent.email, parent.password);

    await expect(app.page.locator("#bellBadge")).toHaveText("3");
    await app.page.locator("#bellBtn").click();
    await app.expectSheetOpen("alertsSheet");
    await expect(app.page.locator("#alertsTitle")).toHaveText("Nimal's alerts");
    await expect(app.page.locator("#alertList .alertItem b")).toHaveText(["Setting turned off", "Arrived at a safe zone", "Low battery"]);
    await expect(app.page.locator("#alertList .alertItem.unread")).toHaveCount(3);
  });

  test("opening the alerts marks them as read", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent });
    await addAlert("K7P2QM", "battery", "Battery is low (14%)");
    await app.loginAndWait(parent.email, parent.password);
    await app.page.locator("#bellBtn").click();
    await expect(app.page.locator("#bellBadge")).toBeHidden();
    await app.page.reload();
    await expect(app.homeContent).toBeVisible();
    await expect(app.page.locator("#bellBadge")).toBeHidden();
  });

  test("a new alert shows a message right away", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent });
    await addAlert("K7P2QM", "zone_exit", "Nimal left School.", minutesAgo(10));
    await app.loginAndWait(parent.email, parent.password);
    await expect(app.page.locator("#bellBadge")).toHaveText("1"); // the alert list has loaded

    await addAlert("K7P2QM", "battery", "Battery is low (9%)");
    await expect(app.toast).toHaveText("Nimal: Low battery");
    await expect(app.page.locator("#bellBadge")).toHaveText("2");
  });

  test("SOS opens a full-screen alarm with the child's name", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent, extra: { sos: { active: true, time: minutesAgo(2), ...HOME } } });
    await app.loginAndWait(parent.email, parent.password);

    await expect(app.sosOverlay).toBeVisible();
    await expect(app.page.locator("#sosTitle")).toHaveText("Nimal needs help!");
    await expect(app.page.locator("#sosTime")).toHaveText("Pressed SOS 2 min ago");
  });

  test("SOS pressed while the parent has the app open", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent });
    await app.loginAndWait(parent.email, parent.password);
    await expect(app.sosOverlay).toBeHidden();

    await adminDb.doc("devices/K7P2QM").update({ sos: { active: true, time: Date.now(), ...HOME } });
    await expect(app.sosOverlay).toBeVisible();
    await expect(app.page.locator("#sosTitle")).toHaveText("Nimal needs help!");
  });

  test("'Mark as safe' ends the SOS", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent, extra: { sos: { active: true, time: minutesAgo(2), ...HOME } } });
    await app.loginAndWait(parent.email, parent.password);
    await app.page.locator("#sosSafeBtn").click();

    await expect(app.toast).toHaveText("Marked as safe");
    await expect(app.sosOverlay).toBeHidden();
    await expect(app.page.locator("#sosBanner")).toBeHidden();
    expect((await device("K7P2QM")).sos).toMatchObject({ active: false, by: "parent" });
  });

  test("'Silence alarm' hides the alarm but keeps the SOS banner", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent, extra: { sos: { active: true, time: minutesAgo(2), ...HOME } } });
    await app.loginAndWait(parent.email, parent.password);
    await app.page.locator("#sosSilenceBtn").click();

    await expect(app.sosOverlay).toBeHidden();
    await expect(app.page.locator("#sosBanner")).toBeVisible();
    await expect(app.page.locator("#sosBannerTitle")).toHaveText("Nimal pressed SOS");

    await app.page.reload(); // stays silenced after a reload
    await expect(app.page.locator("#sosBanner")).toBeVisible();
    await expect(app.sosOverlay).toBeHidden();

    await app.page.locator("#sosBannerBtn").click(); // can be opened again
    await expect(app.sosOverlay).toBeVisible();
  });

  test("'See location' opens the map", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent, extra: { sos: { active: true, time: minutesAgo(2), ...HOME } } });
    await app.loginAndWait(parent.email, parent.password);
    await app.page.locator("#sosMapBtn").click();
    await expect(app.sosOverlay).toBeHidden();
    await expect(app.page.locator("#tab-location")).toBeVisible();
  });

  test("an SOS older than 24 hours is ignored", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent, extra: { sos: { active: true, time: minutesAgo(25 * 60), ...HOME } } });
    await app.loginAndWait(parent.email, parent.password);
    await expect(app.sosOverlay).toBeHidden();
    await expect(app.page.locator("#sosBanner")).toBeHidden();
  });
});
