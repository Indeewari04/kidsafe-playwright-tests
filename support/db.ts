import { initializeApp, getApps, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { PROJECT_ID, AUTH_URL, FIRESTORE_HOST, FIRESTORE_PORT } from "./firebase-emulator";

// The Admin SDK talks to the emulators (never to a real project) and bypasses the security rules.
// In these tests it plays the part of the child's Android phone: it writes the location, screen time,
// alerts and requests that the real KidSafe Child app would send.
process.env.FIRESTORE_EMULATOR_HOST ||= `${FIRESTORE_HOST}:${FIRESTORE_PORT}`;
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= AUTH_URL.replace("http://", "");

const app: App = getApps()[0] || initializeApp({ projectId: PROJECT_ID });
export const adminAuth = getAuth(app);
export const adminDb = getFirestore(app);

/** Deletes every user and every document, so each test starts from an empty database. */
export async function resetEmulators() {
  const fsUrl = `http://${FIRESTORE_HOST}:${FIRESTORE_PORT}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
  const authUrl = `${AUTH_URL}/emulator/v1/projects/${PROJECT_ID}/accounts`;
  const [a, b] = await Promise.all([fetch(fsUrl, { method: "DELETE" }), fetch(authUrl, { method: "DELETE" })]);
  if (!a.ok || !b.ok) throw new Error("Could not reset the emulators. Are they running? Use `npm test`.");
}

export type TestUser = { uid: string; email: string; password: string };

export async function createUser(email: string, password = "Passw0rd!"): Promise<TestUser> {
  const u = await adminAuth.createUser({ email, password });
  return { uid: u.uid, email, password };
}

/** Same date key the app uses (local time, YYYY-MM-DD). */
export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const minutesAgo = (m: number) => Date.now() - m * 60_000;

export const APPS = [
  { name: "YouTube", package: "com.google.android.youtube" },
  { name: "TikTok", package: "com.zhiliaoapp.musically" },
  { name: "WhatsApp", package: "com.whatsapp" },
  { name: "Calculator", package: "com.android.calculator2" },
];
export const YOUTUBE = APPS[0].package;
export const TIKTOK = APPS[1].package;
export const WHATSAPP = APPS[2].package;

export const HOME = { lat: 8.0127, lng: 80.4875 }; // Galnewa

/** A child's phone that has been set up (what the KidSafe Child app writes) and linked to `parent`. */
export async function createChildPhone(code: string, opts: {
  parent?: TestUser | null; childName?: string; extra?: Record<string, unknown>;
} = {}) {
  const child = await createUser(`child-${code.toLowerCase()}@phone.test`);
  const data: Record<string, unknown> = {
    childUid: child.uid,
    installedApps: APPS,
    lastLocation: { ...HOME, accuracy: 12, time: minutesAgo(1) },
    status: { time: minutesAgo(1), battery: 64, charging: false, network: "wifi", location: true, gps: true, usage: true, overlay: true, webFilter: true, notifications: true },
    webFilterActive: true,
  };
  if (opts.parent) {
    Object.assign(data, {
      parentUid: opts.parent.uid,
      parentUids: [opts.parent.uid],
      parentNames: { [opts.parent.uid]: "Indeewari" },
      childName: opts.childName ?? "Nimal",
    });
  }
  Object.assign(data, opts.extra);
  await adminDb.doc(`devices/${code}`).set(data);
  return { code, child };
}

export async function setUsageToday(code: string, apps: { package: string; minutes: number }[]) {
  const totalMinutes = apps.reduce((s, a) => s + a.minutes, 0);
  const named = apps.map((a) => ({ name: APPS.find((x) => x.package === a.package)?.name ?? a.package, ...a }));
  await adminDb.doc(`devices/${code}/usage/${dateKey()}`).set({ totalMinutes, apps: named });
}

export async function addAlert(code: string, type: string, message: string, time = Date.now()) {
  await adminDb.collection(`devices/${code}/alerts`).add({ type, message, time });
}

export async function addTimeRequest(code: string, r: { package: string; appName: string; minutes: number; time?: number }) {
  const ref = await adminDb.collection(`devices/${code}/requests`).add({ time: Date.now(), ...r });
  return ref.id;
}

export async function device(code: string) {
  return (await adminDb.doc(`devices/${code}`).get()).data() as Record<string, any>;
}
