import { test, expect } from "../support/fixtures";
import { createUser, createChildPhone, device, adminDb, type TestUser } from "../support/db";

test.describe("Two parents (invite codes)", () => {
  let amma: TestUser, thaththa: TestUser;

  test.beforeEach(async () => {
    amma = await createUser("amma@example.com", "secret123");
    thaththa = await createUser("thaththa@example.com", "secret123");
    await createChildPhone("K7P2QM", { parent: amma });
  });

  async function createInvite(app: import("../pages/ParentApp").ParentApp) {
    await app.loginAndWait(amma.email, amma.password);
    await app.openChildProfile("Nimal");
    await app.page.locator("#inviteBtn").click();
    await app.expectSheetOpen("inviteSheet");
    await expect(app.page.locator("#inviteCode")).toHaveText(/^[A-HJ-NP-Z2-9]{8}$/);
    return (await app.page.locator("#inviteCode").textContent())!;
  }

  test("a parent creates an 8-letter invite that lasts 24 hours", async ({ app }) => {
    const code = await createInvite(app);
    await expect(app.page.locator("#inviteNote")).toHaveText("Valid for 24 hours · can be used once");

    const invite = (await adminDb.doc(`invites/${code}`).get()).data()!;
    expect(invite).toMatchObject({ device: "K7P2QM", childName: "Nimal", createdBy: amma.uid });
    expect(invite.expires - Date.now()).toBeGreaterThan(23.9 * 3600_000);
    expect((await device("K7P2QM")).invite.code).toBe(code);
  });

  test("asking again shows the same code while it is still valid", async ({ app }) => {
    const first = await createInvite(app);
    await app.page.locator("#inviteDone").click();
    await app.page.locator("#inviteBtn").click();
    await expect(app.page.locator("#inviteCode")).toHaveText(first);
  });

  test("the second parent joins with the code and sees the child", async ({ app, openSecondParent }) => {
    const code = await createInvite(app);

    const dad = await openSecondParent();
    await dad.loginAndWait(thaththa.email, thaththa.password);
    await expect(dad.homeEmpty).toBeVisible();
    await dad.joinWithCode(code.toLowerCase());

    await expect(dad.toast).toHaveText("You can now see Nimal!");
    await expect(dad.kid("Nimal")).toBeVisible();
    await expect(dad.page.locator("#batteryText")).toHaveText("64%");

    const d = await device("K7P2QM");
    expect(d.parentUids).toEqual([amma.uid, thaththa.uid]);
    expect(d.invite).toBeUndefined(); // the code is used up

    // Amma sees both parents in Nimal's profile
    await app.page.locator("#inviteDone").click();
    await expect(app.page.locator("#parentList .parentRow")).toHaveCount(2);
    await expect(app.page.locator("#parentList")).toContainText("Joined with an invite");
  });

  test("an invite code works only once", async ({ app, openSecondParent }) => {
    const code = await createInvite(app);
    const dad = await openSecondParent();
    await dad.loginAndWait(thaththa.email, thaththa.password);
    await dad.joinWithCode(code);
    await expect(dad.toast).toHaveText("You can now see Nimal!");

    const stranger = await createUser("stranger@example.com");
    const other = await openSecondParent();
    await other.loginAndWait(stranger.email, stranger.password);
    await other.joinWithCode(code);
    await expect(other.page.locator("#joinStatus")).toHaveText("Could not join. The invite may be used already. Ask for a new one.");
    expect((await device("K7P2QM")).parentUids).not.toContain(stranger.uid);
  });

  test("join errors: short code, unknown code and expired code", async ({ app }) => {
    await adminDb.doc("invites/OLDCODE2").set({ device: "K7P2QM", childName: "Nimal", createdBy: amma.uid, expires: Date.now() - 60_000 });
    await app.loginAndWait(thaththa.email, thaththa.password);

    await app.joinWithCode("ABC");
    await expect(app.page.locator("#joinStatus")).toHaveText("The invite code must have 8 characters.");
    await app.page.locator("#joinCode").fill("ZZZZZZZZ");
    await app.page.locator("#joinBtn").click();
    await expect(app.page.locator("#joinStatus")).toHaveText("Invite code not found. Check the letters.");
    await app.page.locator("#joinCode").fill("OLDCODE2");
    await app.page.locator("#joinBtn").click();
    await expect(app.page.locator("#joinStatus")).toHaveText("This invite has expired. Ask for a new one.");
  });

  test("a parent who already sees the child is told so", async ({ app }) => {
    const code = await createInvite(app);
    await app.page.locator("#inviteDone").click();
    await app.page.locator("#overlay").click({ position: { x: 10, y: 10 } });
    await app.joinWithCode(code);
    await expect(app.page.locator("#joinStatus")).toHaveText("You can already see this child.");
  });

  test("removing the other parent needs two taps", async ({ app }) => {
    await adminDb.doc("devices/K7P2QM").update({ parentUids: [amma.uid, thaththa.uid], [`parentNames.${thaththa.uid}`]: "Thaththa" });
    await app.loginAndWait(amma.email, amma.password);
    await app.openChildProfile("Nimal");

    const remove = app.page.locator(`#parentList [data-remove="${thaththa.uid}"]`);
    await remove.click();
    await expect(remove).toHaveText("Tap again");
    await remove.click();
    await expect(app.toast).toHaveText("Parent removed");
    await expect.poll(async () => (await device("K7P2QM")).parentUids).toEqual([amma.uid]);
  });

  test("the parent who added the phone cannot be removed", async ({ app }) => {
    await adminDb.doc("devices/K7P2QM").update({ parentUids: [amma.uid, thaththa.uid] });
    await app.loginAndWait(thaththa.email, thaththa.password);
    await app.openChildProfile("Nimal");
    await expect(app.page.locator(`#parentList [data-remove="${amma.uid}"]`)).toHaveCount(0);
    await expect(app.page.locator(`#parentList [data-remove="${thaththa.uid}"]`)).toHaveText("Leave");
  });
});
