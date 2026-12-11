import { test, expect } from "../support/fixtures";
import { createUser, createChildPhone, adminDb, device, type TestUser } from "../support/db";
import path from "node:path";
import fs from "node:fs";

const PHOTO = path.join(__dirname, "..", "fixtures", "photo-4000x3000.jpg");
const SMALL = path.join(__dirname, "..", "fixtures", "small.png");

test.describe("Profiles and the photo pipeline", () => {
  let parent: TestUser;

  test.beforeEach(async ({ app }) => {
    parent = await createUser("amma@example.com", "secret123");
    await createChildPhone("K7P2QM", { parent });
    await app.loginAndWait(parent.email, parent.password);
  });

  test("a large phone photo is cropped, resized and compressed in the browser", async ({ app }) => {
    await app.openChildProfile("Nimal");
    await app.page.locator("#psFile").setInputFiles(PHOTO);
    await app.expectSheetOpen("cropSheet");
    await app.page.locator("#cropZoom").fill("1.5");
    await app.page.locator("#cropDone").click();

    const pipe = app.page.locator("#pipeCard");
    await expect(pipe).toBeVisible();
    await expect(pipe.locator(".pipeStep")).toHaveText([/Validated/, /Auto-rotated/, /Cropped \d+px/, /Resized 256 \+ 64px/, /WEBP \d+%/]);
    await expect(app.page.locator("#pipeOrigInfo")).toHaveText("4000 × 3000 · JPEG");
    await expect(app.page.locator("#pipeNewInfo")).toHaveText("256 × 256 · WEBP");
    await expect(app.page.locator("#pipeNote")).toHaveText(/^\d+(\.\d)?% smaller · processed in \d+ ms on this device$/);

    await app.page.locator("#psSave").click();
    await expect(app.toast).toHaveText("Profile saved");

    const saved = (await adminDb.doc("childPhotos/K7P2QM").get()).data()!;
    expect(saved.photo).toMatch(/^data:image\/webp;base64,/);
    expect(saved.thumb).toMatch(/^data:image\/webp;base64,/);
    expect(saved.photoInfo.savedBytes).toBeLessThanOrEqual(30 * 1024); // target size
    expect(saved.photoInfo.thumbBytes).toBeLessThanOrEqual(6 * 1024);
    expect(saved.photoInfo.originalBytes).toBe(fs.statSync(PHOTO).size);
    await expect(app.kid("Nimal").locator(".kidAv")).toHaveAttribute("style", /data:image\/webp/);
  });

  test("rejects files that are not JPG, PNG or WebP", async ({ app }) => {
    await app.openChildProfile("Nimal");
    await app.page.locator("#psFile").setInputFiles({ name: "notes.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") });
    await expect(app.toast).toHaveText("Please choose a JPG, PNG or WebP picture.");
    await expect(app.sheet("cropSheet")).not.toHaveClass(/show/);
  });

  test("rejects pictures bigger than 10 MB", async ({ app }) => {
    await app.openChildProfile("Nimal");
    await app.page.locator("#psFile").setInputFiles({ name: "huge.png", mimeType: "image/png", buffer: Buffer.alloc(10 * 1024 * 1024 + 1) });
    await expect(app.toast).toHaveText("This picture is too big (max 10 MB).");
  });

  test("a broken picture file shows a message", async ({ app }) => {
    await app.openChildProfile("Nimal");
    await app.page.locator("#psFile").setInputFiles({ name: "broken.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not really a jpeg") });
    await expect(app.toast).toHaveText("Could not read this picture");
  });

  test("renames a child everywhere", async ({ app }) => {
    await app.openChildProfile("Nimal");
    await app.page.locator("#psName").fill("Nimal Junior");
    await app.page.locator("#psSave").click();
    await expect(app.toast).toHaveText("Profile saved");
    await expect(app.page.locator("#childMenu")).toContainText("Nimal Junior");
    expect((await device("K7P2QM")).childName).toBe("Nimal Junior");
  });

  test("a name is required", async ({ app }) => {
    await app.openChildProfile("Nimal");
    await app.page.locator("#psName").fill("   ");
    await app.page.locator("#psSave").click();
    await expect(app.toast).toHaveText("Please enter a name");
  });

  test("the parent can set their own name and photo", async ({ app }) => {
    await app.openTab("profile");
    await app.page.locator("#editParentBtn2").click();
    await app.expectSheetOpen("profileSheet");
    await app.page.locator("#psName").fill("Indeewari");
    await app.page.locator("#psFile").setInputFiles(SMALL);
    await app.page.locator("#cropDone").click();
    await app.page.locator("#psSave").click();

    await expect(app.toast).toHaveText("Profile saved");
    await expect(app.page.locator("#profileName")).toHaveText("Indeewari");
    const me = (await adminDb.doc(`parents/${parent.uid}`).get()).data()!;
    expect(me.name).toBe("Indeewari");
    expect(me.photo).toMatch(/^data:image\/webp;base64,/);
  });

  test("removing a photo saves an empty photo", async ({ app }) => {
    await adminDb.doc("childPhotos/K7P2QM").set({ photo: "data:image/webp;base64,AAAA", thumb: null });
    await app.page.reload();
    await app.openChildProfile("Nimal");
    await app.page.locator("#psRemove").click();
    await app.page.locator("#psSave").click();
    await expect(app.toast).toHaveText("Profile saved");
    expect((await adminDb.doc("childPhotos/K7P2QM").get()).data()!.photo).toBeNull();
  });
});
