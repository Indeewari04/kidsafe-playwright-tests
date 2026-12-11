import type { BrowserContext } from "@playwright/test";
import path from "node:path";

/**
 * The parent app loads the Firebase SDK from www.gstatic.com and talks to the real "kid-safe-8581f" project.
 * During tests we answer those requests ourselves:
 *  - firebase-app.js       → switches the project to "demo-kidsafe" (a demo project can never reach real data)
 *  - firebase-auth.js      → connects Auth to the local Auth emulator
 *  - firebase-firestore.js → connects Firestore to the local Firestore emulator
 * The real SDK files come from node_modules, so the tests also run offline.
 * The app's own code is not changed.
 */
export const PROJECT_ID = "demo-kidsafe";
export const AUTH_URL = "http://127.0.0.1:9099";
export const FIRESTORE_HOST = "127.0.0.1";
export const FIRESTORE_PORT = 8080;

const SDK_DIR = path.join(process.cwd(), "node_modules", "firebase");
const LEAFLET_DIR = path.join(process.cwd(), "node_modules", "leaflet", "dist");

function shim(file: string, realUrl: string): string | null {
  switch (file) {
    case "firebase-app.js":
      return `export * from "${realUrl}";
import { initializeApp as realInit } from "${realUrl}";
export function initializeApp(options = {}, name) {
  return realInit({ ...options, apiKey: "demo-api-key", projectId: "${PROJECT_ID}", authDomain: "localhost" }, name);
}`;
    case "firebase-auth.js":
      return `export * from "${realUrl}";
import { getAuth as realGetAuth, connectAuthEmulator } from "${realUrl}";
export function getAuth(app) {
  const auth = realGetAuth(app);
  if (!auth.emulatorConfig) connectAuthEmulator(auth, "${AUTH_URL}", { disableWarnings: true });
  return auth;
}`;
    case "firebase-firestore.js":
      return `export * from "${realUrl}";
import { getFirestore as realGetFirestore, connectFirestoreEmulator } from "${realUrl}";
const connected = new WeakSet();
export function getFirestore(...args) {
  const db = realGetFirestore(...args);
  if (!connected.has(db)) { connectFirestoreEmulator(db, "${FIRESTORE_HOST}", ${FIRESTORE_PORT}); connected.add(db); }
  return db;
}`;
    default:
      return null;
  }
}

export async function useFirebaseEmulators(context: BrowserContext) {
  // Block every other outside request (map tiles, fonts) so tests are fast and do not depend on the internet.
  await context.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());

  // The map library (Leaflet) is loaded from unpkg.com: serve the same version from node_modules.
  await context.route(/^https:\/\/unpkg\.com\/leaflet@[^/]+\/dist\/(.+)$/, (route) => {
    const file = route.request().url().match(/\/dist\/(.+)$/)![1];
    return route.fulfill({ path: path.join(LEAFLET_DIR, file), headers: { "Access-Control-Allow-Origin": "*" } });
  });

  await context.route(/^https:\/\/www\.gstatic\.com\/firebasejs\/[^/]+\/(firebase-[a-z-]+\.js)(\?real)?$/, async (route) => {
    const url = route.request().url();
    const [, file, real] = url.match(/(firebase-[a-z-]+\.js)(\?real)?$/)!;
    const headers = { "Access-Control-Allow-Origin": "*" };
    const body = real ? null : shim(file, url + "?real");
    if (body) return route.fulfill({ body, contentType: "text/javascript", headers });
    return route.fulfill({ path: path.join(SDK_DIR, file), contentType: "text/javascript", headers });
  });
}
