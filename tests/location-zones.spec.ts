import { test, expect } from "../support/fixtures";
import { createUser, createChildPhone, device, minutesAgo, HOME, type TestUser } from "../support/db";

test.describe("Location and safe zones", () => {
  let parent: TestUser;

  test.beforeEach(async () => {
    parent = await createUser("amma@example.com", "secret123");
  });

  test("shows the child's location details", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent, extra: { lastLocation: { ...HOME, accuracy: 12.4, time: minutesAgo(1) } } });
    await app.loginAndWait(parent.email, parent.password);
    await app.openTab("location");

    await expect(app.page.locator("#locName")).toHaveText("Nimal");
    await expect(app.page.locator("#locSeen")).toHaveText("Online now");
    await expect(app.page.locator("#locAcc")).toHaveText("12 m");
    await expect(app.page.locator("#locPill")).toHaveText("● Online");
    await expect(app.page.locator("#directionsBtn")).toHaveAttribute("href", `https://www.google.com/maps?q=${HOME.lat},${HOME.lng}`);
    await expect(app.page.locator("#map .leaflet-marker-icon")).toHaveCount(1); // the child's pin on the map
  });

  test("says when there is no location yet", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent, extra: { lastLocation: null } });
    await app.loginAndWait(parent.email, parent.password);
    await app.openTab("location");
    await expect(app.page.locator("#locEmpty")).toBeVisible();
    await expect(app.page.locator("#locEmpty")).toContainText("No location yet");
  });

  test("an old location shows as offline", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent, extra: { lastLocation: { ...HOME, accuracy: 20, time: minutesAgo(45) } } });
    await app.loginAndWait(parent.email, parent.password);
    await app.openTab("location");
    await expect(app.page.locator("#locPill")).toHaveText("Offline");
    await expect(app.page.locator("#locSeen")).toHaveText("Last seen 45 min ago");
  });

  test("adds a safe zone around the child's location", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent });
    await app.loginAndWait(parent.email, parent.password);
    await app.openTab("location");
    await app.page.locator("#zonesBtn").click();
    await expect(app.page.locator("#zoneList")).toContainText("No safe zones yet.");
    await app.page.locator("#addZoneBtn").click();

    await expect(app.page.locator("#placeCard")).toBeVisible();
    await app.page.locator('#presets button[data-name="Home"]').click();
    await expect(app.page.locator("#zoneName")).toHaveValue("Home");
    await app.page.locator("#zoneRadius").fill("300");
    await expect(app.page.locator("#zoneRadiusText")).toHaveText("300 m");
    await app.page.locator("#zoneSave").click();

    await expect(app.toast).toHaveText("Home added");
    await expect(app.page.locator("#placeCard")).toBeHidden();
    await expect(app.page.locator("#locSeen .zoneTag")).toHaveText("home_pinAt Home");
    const [zone] = (await device("K7P2QM")).zones;
    expect(zone).toMatchObject({ name: "Home", radius: 300 });
    // The pin starts on the child, so the zone is within a few metres of the child's location
    expect(Math.abs(zone.lat - HOME.lat)).toBeLessThan(0.0005);
    expect(Math.abs(zone.lng - HOME.lng)).toBeLessThan(0.0005);
  });

  test("a zone needs a name that is not used yet", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent, extra: { zones: [{ id: "z1", name: "School", lat: 8.02, lng: 80.49, radius: 200 }] } });
    await app.loginAndWait(parent.email, parent.password);
    await app.openTab("location");
    await app.page.locator("#zonesBtn").click();
    await app.page.locator("#addZoneBtn").click();

    await app.page.locator("#zoneSave").click();
    await expect(app.toast).toHaveText("Please enter a place name");
    await app.page.locator("#zoneName").fill("school");
    await app.page.locator("#zoneSave").click();
    await expect(app.toast).toHaveText("school already exists");
    expect((await device("K7P2QM")).zones).toHaveLength(1);
  });

  test("deleting a zone needs two taps", async ({ app }) => {
    await createChildPhone("K7P2QM", { parent, extra: { zones: [{ id: "z1", name: "School", lat: 8.02, lng: 80.49, radius: 200 }] } });
    await app.loginAndWait(parent.email, parent.password);
    await app.openTab("location");
    await app.page.locator("#zonesBtn").click();

    const del = app.page.locator('#zoneList [data-del="z1"]');
    await del.click();
    await expect(app.toast).toHaveText("Tap again to delete");
    expect((await device("K7P2QM")).zones).toHaveLength(1);
    await del.click();
    await expect(app.toast).toHaveText("School deleted");
    expect((await device("K7P2QM")).zones).toEqual([]);
  });

  test("the Add button is hidden at 10 zones", async ({ app }) => {
    const zones = Array.from({ length: 10 }, (_, i) => ({ id: `z${i}`, name: `Place ${i}`, lat: 8 + i / 100, lng: 80.4, radius: 200 }));
    await createChildPhone("K7P2QM", { parent, extra: { zones } });
    await app.loginAndWait(parent.email, parent.password);
    await app.openTab("location");
    await app.page.locator("#zonesBtn").click();
    await expect(app.page.locator("#zoneList .zoneItem")).toHaveCount(10);
    await expect(app.page.locator("#addZoneBtn")).toBeHidden();
  });
});
