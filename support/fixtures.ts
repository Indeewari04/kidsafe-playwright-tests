import { test as base, expect, type Browser } from "@playwright/test";
import { useFirebaseEmulators } from "./firebase-emulator";
import { resetEmulators } from "./db";
import { ParentApp } from "../pages/ParentApp";

type Fixtures = { cleanDatabase: void; app: ParentApp; openSecondParent: () => Promise<ParentApp> };

export const test = base.extend<Fixtures>({
  // Runs first in every test (before beforeEach hooks): empty database, no users
  cleanDatabase: [async ({}, use) => { await resetEmulators(); await use(); }, { auto: true }],
  // The app is connected to the emulators instead of the real Firebase project
  context: async ({ context }, use) => {
    await useFirebaseEmulators(context);
    await use(context);
  },
  app: async ({ page }, use) => use(new ParentApp(page)),
  // A second parent on another phone (a separate browser with its own login)
  openSecondParent: async ({ browser }, use) => {
    const opened: Awaited<ReturnType<Browser["newContext"]>>[] = [];
    await use(async () => {
      const ctx = await browser.newContext({ serviceWorkers: "block" });
      opened.push(ctx);
      await useFirebaseEmulators(ctx);
      return new ParentApp(await ctx.newPage());
    });
    await Promise.all(opened.map((c) => c.close()));
  },
});

export { expect };
