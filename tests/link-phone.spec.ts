import { test, expect } from "../support/fixtures";
import { createUser, createChildPhone, device, type TestUser } from "../support/db";

test.describe("Link a child's phone", () => {
  let parent: TestUser;

  test.beforeEach(async ({ app }) => {
    parent = await createUser("amma@example.com", "secret123");
    await app.loginAndWait(parent.email, parent.password);
  });

  test("links a phone with the code shown on the child's phone", async ({ app }) => {
    await createChildPhone("K7P2QM"); // set up on the child's phone, no parent yet
    await app.linkPhone("k7p2qm", "Nimal"); // lower case is accepted

    await expect(app.toast).toHaveText("Nimal's phone is linked!");
    await expect(app.homeContent).toBeVisible();
    await expect(app.kid("Nimal")).toHaveClass(/active/);

    const d = await device("K7P2QM");
    expect(d).toMatchObject({ parentUid: parent.uid, parentUids: [parent.uid], childName: "Nimal" });
  });

  test("the code must have 6 characters", async ({ app }) => {
    await app.linkPhone("K7P2", "Nimal");
    await expect(app.page.locator("#linkStatus")).toHaveText("The code must have 6 characters.");
  });

  test("the child's name is required", async ({ app }) => {
    await app.linkPhone("K7P2QM", "  ");
    await expect(app.page.locator("#linkStatus")).toHaveText("Please enter your child's name.");
  });

  test("a code that does not exist shows an error", async ({ app }) => {
    await app.linkPhone("ZZZZZZ", "Nimal");
    await expect(app.page.locator("#linkStatus")).toHaveText(/Could not link\. Check the code\./);
    await expect(app.homeEmpty).toBeVisible();
  });

  test("a phone that already has a parent cannot be taken over", async ({ app }) => {
    const other = await createUser("someone@example.com");
    await createChildPhone("K7P2QM", { parent: other, childName: "Kasun" });

    await app.linkPhone("K7P2QM", "Nimal");
    await expect(app.page.locator("#linkStatus")).toHaveText(/may already be linked to another parent/);
    expect((await device("K7P2QM")).parentUid).toBe(other.uid);
  });

  test("a parent with two children can switch between them", async ({ app }) => {
    await createChildPhone("AAAAAA", { parent, childName: "Nimal", extra: { status: { time: Date.now(), battery: 80, network: "wifi" } } });
    await createChildPhone("BBBBBB", { parent, childName: "Sanuli", extra: { status: { time: Date.now(), battery: 20, network: "mobile" } } });
    await app.page.reload();

    await expect(app.kidsRow.locator(".kid[data-code]")).toHaveCount(2);
    await app.kid("Sanuli").click();
    await expect(app.kid("Sanuli")).toHaveClass(/active/);
    await expect(app.page.locator("#batteryText")).toHaveText("20%");
    await expect(app.page.locator("#networkText")).toHaveText("Mobile data");

    await app.kid("Nimal").click();
    await expect(app.page.locator("#batteryText")).toHaveText("80%");
  });
});
