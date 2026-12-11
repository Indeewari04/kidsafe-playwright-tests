import { test, expect } from "../support/fixtures";
import { createUser, createChildPhone, device, type TestUser } from "../support/db";

test.describe("Controls – websites", () => {
  let parent: TestUser;

  test.beforeEach(async ({ app }) => {
    parent = await createUser("amma@example.com", "secret123");
    await createChildPhone("K7P2QM", { parent });
    await app.loginAndWait(parent.email, parent.password);
    await app.openControls("web");
  });

  const blockSite = async (app: import("../pages/ParentApp").ParentApp, text: string) => {
    await app.page.locator("#siteInput").fill(text);
    await app.page.locator("#addSiteBtn").click();
  };

  test("shows that the web filter is active on the phone", async ({ app }) => {
    await expect(app.page.locator("#webStatus")).toHaveText("● Active");
    await expect(app.page.locator("#blockAdult")).toBeChecked();
    await expect(app.page.locator("#noSites")).toBeVisible();
  });

  for (const [typed, saved] of [
    ["tiktok.com", "tiktok.com"],
    ["https://www.TikTok.com/@someone/video/1", "tiktok.com"],
    ["  m.facebook.com:443 ", "m.facebook.com"],
  ]) {
    test(`"${typed.trim()}" is saved as ${saved}`, async ({ app }) => {
      await blockSite(app, typed);
      await expect(app.toast).toHaveText(`${saved} blocked`);
      await expect(app.page.locator("#siteList .siteChip")).toHaveText([`block${saved}close`]);
      await expect(app.page.locator("#siteInput")).toHaveValue("");
      expect((await device("K7P2QM")).webRules.blockedSites).toEqual([saved]);
    });
  }

  for (const bad of ["tiktok", "not a site", "http://"]) {
    test(`rejects "${bad}"`, async ({ app }) => {
      await blockSite(app, bad);
      await expect(app.toast).toHaveText("Enter a website like tiktok.com");
      expect((await device("K7P2QM")).webRules).toBeUndefined();
    });
  }

  test("does not add the same website twice", async ({ app }) => {
    await blockSite(app, "tiktok.com");
    await expect(app.toast).toHaveText("tiktok.com blocked");
    await blockSite(app, "www.tiktok.com");
    await expect(app.toast).toHaveText("tiktok.com is already blocked");
    await expect(app.page.locator("#siteList .siteChip")).toHaveCount(1);
  });

  test("unblocks a website", async ({ app }) => {
    await blockSite(app, "tiktok.com");
    await blockSite(app, "roblox.com");
    await expect(app.page.locator("#siteList .siteChip")).toHaveCount(2);

    await app.page.locator('#siteList [data-site="tiktok.com"]').click();
    await expect(app.toast).toHaveText("Unblocked");
    await expect(app.page.locator("#siteList .siteChip")).toHaveCount(1);
    await expect.poll(async () => (await device("K7P2QM")).webRules.blockedSites).toEqual(["roblox.com"]);
  });

  test("turning off the adult-content filter is saved", async ({ app }) => {
    await app.page.locator("#seg-web .switch").click();
    await expect(app.toast).toHaveText("Saved");
    await expect.poll(async () => (await device("K7P2QM")).webRules?.blockAdult).toBe(false);
  });
});
