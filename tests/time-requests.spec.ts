import { test, expect } from "../support/fixtures";
import { createUser, createChildPhone, addTimeRequest, setUsageToday, device, dateKey, minutesAgo, YOUTUBE, TIKTOK, type TestUser } from "../support/db";

test.describe("Ask for more time", () => {
  let parent: TestUser;

  test.beforeEach(async () => {
    parent = await createUser("amma@example.com", "secret123");
    await createChildPhone("K7P2QM", { parent, extra: { rules: { [YOUTUBE]: { name: "YouTube", blocked: false, limitMinutes: 60 } } } });
    await setUsageToday("K7P2QM", [{ package: YOUTUBE, minutes: 60 }]);
  });

  test("shows a new request on the home screen", async ({ app }) => {
    await addTimeRequest("K7P2QM", { package: YOUTUBE, appName: "YouTube", minutes: 30, time: minutesAgo(3) });
    await app.loginAndWait(parent.email, parent.password);

    await expect(app.page.locator("#reqCard")).toBeVisible();
    await expect(app.page.locator("#reqCount")).toHaveText("1 new");
    await expect(app.page.locator("#reqList .reqItem")).toContainText("YouTube · +30m");
    await expect(app.page.locator("#reqList .reqItem")).toContainText("Asked 3 min ago · used 1h 0m today");
  });

  test("a request sent while the parent is watching appears at once", async ({ app }) => {
    await app.loginAndWait(parent.email, parent.password);
    await expect(app.page.locator("#reqCard")).toBeHidden();
    await addTimeRequest("K7P2QM", { package: YOUTUBE, appName: "YouTube", minutes: 15 });
    await expect(app.page.locator("#reqList .reqItem")).toContainText("YouTube · +15m");
  });

  test("approving gives extra minutes for today only", async ({ app }) => {
    const id = await addTimeRequest("K7P2QM", { package: YOUTUBE, appName: "YouTube", minutes: 30 });
    await app.loginAndWait(parent.email, parent.password);
    await app.page.locator(`[data-approve="${id}"]`).click();

    await expect(app.toast).toHaveText("Approved: +30m on YouTube");
    await expect(app.page.locator("#reqCard")).toBeHidden();
    const d = await device("K7P2QM");
    expect(d.answers[id]).toMatchObject({ status: "approved" });
    expect(d.extraTime[YOUTUBE]).toEqual({ date: dateKey(), minutes: 30 });

    await app.openControls("apps");
    await expect(app.appPill("YouTube")).toContainText("+30m today");
    await expect(app.appPill("YouTube")).not.toContainText("Limit reached"); // 60 used of 60 + 30
  });

  test("a second approval adds to the extra time", async ({ app }) => {
    const first = await addTimeRequest("K7P2QM", { package: YOUTUBE, appName: "YouTube", minutes: 15, time: minutesAgo(30) });
    const second = await addTimeRequest("K7P2QM", { package: YOUTUBE, appName: "YouTube", minutes: 30, time: minutesAgo(1) });
    await app.loginAndWait(parent.email, parent.password);
    await expect(app.page.locator("#reqCount")).toHaveText("2 new");

    await app.page.locator(`[data-approve="${first}"]`).click();
    await expect(app.toast).toHaveText("Approved: +15m on YouTube");
    await app.page.locator(`[data-approve="${second}"]`).click();
    await expect(app.toast).toHaveText("Approved: +30m on YouTube");
    expect((await device("K7P2QM")).extraTime[YOUTUBE].minutes).toBe(45);
  });

  test("denying saves the answer and gives no extra time", async ({ app }) => {
    const id = await addTimeRequest("K7P2QM", { package: TIKTOK, appName: "TikTok", minutes: 60 });
    await app.loginAndWait(parent.email, parent.password);
    await app.page.locator(`[data-deny="${id}"]`).click();

    await expect(app.toast).toHaveText("Request denied");
    const d = await device("K7P2QM");
    expect(d.answers[id].status).toBe("denied");
    expect(d.extraTime).toBeUndefined();
  });

  test("requests older than 12 hours are not shown", async ({ app }) => {
    await addTimeRequest("K7P2QM", { package: YOUTUBE, appName: "YouTube", minutes: 30, time: minutesAgo(13 * 60) });
    await app.loginAndWait(parent.email, parent.password);
    await expect(app.page.locator("#reqCard")).toBeHidden();
  });
});
