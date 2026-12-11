import { test } from "@playwright/test";
import fs from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where, addDoc, arrayUnion, deleteField } from "firebase/firestore";
import { PROJECT_ID, FIRESTORE_HOST, FIRESTORE_PORT } from "../support/firebase-emulator";

/**
 * KidSafe stores a child's location and activity, so the security rules matter most.
 * These tests run the real app/firestore.rules in the emulator and try what a stranger,
 * the child's phone, a parent and a second parent can and cannot do.
 */
let env: RulesTestEnvironment;
const HOUR = 3600_000;

test.describe("Firestore security rules", () => {
  test.beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: { rules: fs.readFileSync("app/firestore.rules", "utf8"), host: FIRESTORE_HOST, port: FIRESTORE_PORT },
    });
  });
  test.afterAll(async () => { await env?.cleanup(); });

  test.beforeEach(async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      // LINKED: child phone "kid" linked to parent "amma"
      await setDoc(doc(db, "devices/LINKED"), { childUid: "kid", parentUid: "amma", parentUids: ["amma"], parentNames: { amma: "Amma" }, childName: "Nimal", rules: {} });
      await setDoc(doc(db, "devices/LINKED/locations/l1"), { lat: 8, lng: 80, time: 1 });
      // FREE: a new phone that no parent has linked yet
      await setDoc(doc(db, "devices/FREE"), { childUid: "kid2" });
      // INVITE: linked to amma, with an invite for a second parent
      await setDoc(doc(db, "devices/INVITE"), { childUid: "kid3", parentUid: "amma", parentUids: ["amma"], invite: { code: "GOODCODE", expires: Date.now() + HOUR } });
      await setDoc(doc(db, "devices/EXPIRED"), { childUid: "kid4", parentUid: "amma", parentUids: ["amma"], invite: { code: "OLDCODE1", expires: Date.now() - HOUR } });
      await setDoc(doc(db, "parents/amma"), { name: "Amma" });
    });
  });

  const as = (uid?: string) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();

  test.describe("reading a child's data", () => {
    test("a stranger cannot read a child's phone, location or activity", async () => {
      await assertFails(getDoc(doc(as("stranger"), "devices/LINKED")));
      await assertFails(getDocs(collection(as("stranger"), "devices/LINKED/locations")));
      await assertFails(getDoc(doc(as(), "devices/LINKED")));
    });
    test("the parent and the child's phone can read it", async () => {
      await assertSucceeds(getDoc(doc(as("amma"), "devices/LINKED")));
      await assertSucceeds(getDocs(collection(as("amma"), "devices/LINKED/locations")));
      await assertSucceeds(getDoc(doc(as("kid"), "devices/LINKED")));
    });
    test("a parent can list only their own children", async () => {
      await assertSucceeds(getDocs(query(collection(as("amma"), "devices"), where("parentUid", "==", "amma"))));
      await assertFails(getDocs(collection(as("amma"), "devices")));
      await assertFails(getDocs(query(collection(as("stranger"), "devices"), where("parentUid", "==", "amma"))));
    });
  });

  test.describe("the child's phone", () => {
    test("creates its own device without a parent or rules", async () => {
      await assertSucceeds(setDoc(doc(as("newkid"), "devices/NEWONE"), { childUid: "newkid" }));
      await assertFails(setDoc(doc(as("newkid"), "devices/NEWTWO"), { childUid: "newkid", parentUid: "newkid" }));
      await assertFails(setDoc(doc(as("newkid"), "devices/NEWTHREE"), { childUid: "newkid", rules: { x: { blocked: false } } }));
      await assertFails(setDoc(doc(as("newkid"), "devices/NEWFOUR"), { childUid: "someone-else" }));
    });
    test("can send its location and status", async () => {
      await assertSucceeds(updateDoc(doc(as("kid"), "devices/LINKED"), { lastLocation: { lat: 8, lng: 80, time: 2 }, status: { battery: 50 } }));
      await assertSucceeds(addDoc(collection(as("kid"), "devices/LINKED/alerts"), { type: "battery", message: "low", time: 2 }));
    });
    test("cannot change the parent's rules, schedules or zones", async () => {
      await assertFails(updateDoc(doc(as("kid"), "devices/LINKED"), { rules: {} , webRules: { blockAdult: false } }));
      await assertFails(updateDoc(doc(as("kid"), "devices/LINKED"), { schedules: { bedtime: { enabled: false } } }));
      await assertFails(updateDoc(doc(as("kid"), "devices/LINKED"), { zones: [] }));
      await assertFails(updateDoc(doc(as("kid"), "devices/LINKED"), { extraTime: { app: { minutes: 999 } } }));
    });
    test("cannot remove its parent", async () => {
      await assertFails(updateDoc(doc(as("kid"), "devices/LINKED"), { parentUid: null, parentUids: [] }));
    });
  });

  test.describe("parents", () => {
    test("a parent can link a phone that has no parent yet", async () => {
      await assertSucceeds(updateDoc(doc(as("amma"), "devices/FREE"), { parentUid: "amma", parentUids: ["amma"], childName: "Sanuli" }));
    });
    test("a stranger cannot take over a phone that already has a parent", async () => {
      await assertFails(updateDoc(doc(as("stranger"), "devices/LINKED"), { parentUid: "stranger", parentUids: ["stranger"] }));
    });
    test("a parent can change rules, schedules and zones", async () => {
      await assertSucceeds(updateDoc(doc(as("amma"), "devices/LINKED"), { rules: { yt: { blocked: true } }, zones: [], schedules: {} }));
    });
    test("a parent cannot write the child's location history", async () => {
      await assertFails(addDoc(collection(as("amma"), "devices/LINKED/locations"), { lat: 0, lng: 0, time: 3 }));
    });
    test("a parent cannot swap the child's phone or the first parent", async () => {
      await assertFails(updateDoc(doc(as("amma"), "devices/LINKED"), { childUid: "other-phone" }));
      await assertFails(updateDoc(doc(as("amma"), "devices/LINKED"), { parentUid: "someone" }));
    });
    test("each parent's profile is private", async () => {
      await assertSucceeds(getDoc(doc(as("amma"), "parents/amma")));
      await assertFails(getDoc(doc(as("stranger"), "parents/amma")));
      await assertFails(setDoc(doc(as("stranger"), "parents/amma"), { name: "Hacked" }));
    });
    test("a profile photo must be smaller than 100 KB", async () => {
      await assertSucceeds(setDoc(doc(as("amma"), "parents/amma"), { photo: "x".repeat(50_000) }));
      await assertFails(setDoc(doc(as("amma"), "parents/amma"), { photo: "x".repeat(150_000) }));
    });
    test("only the child's parents can see or change the child's photo", async () => {
      await assertSucceeds(setDoc(doc(as("amma"), "childPhotos/LINKED"), { photo: "data:image/webp;base64,AAAA" }));
      await assertFails(getDoc(doc(as("stranger"), "childPhotos/LINKED")));
      await assertFails(setDoc(doc(as("stranger"), "childPhotos/LINKED"), { photo: null }));
    });
  });

  test.describe("invites for a second parent", () => {
    const join = (uid: string, device: string, code: string) =>
      updateDoc(doc(as(uid), `devices/${device}`), { parentUids: arrayUnion(uid), [`parentNames.${uid}`]: "Dad", invite: deleteField(), joinCode: code });

    test("a second parent can join with the right code", async () => {
      await assertSucceeds(join("thaththa", "INVITE", "GOODCODE"));
    });
    test("a wrong code is refused", async () => {
      await assertFails(join("thaththa", "INVITE", "BADCODE1"));
    });
    test("an expired code is refused", async () => {
      await assertFails(join("thaththa", "EXPIRED", "OLDCODE1"));
    });
    test("a code can be used only once", async () => {
      await assertSucceeds(join("thaththa", "INVITE", "GOODCODE"));
      await assertFails(join("stranger", "INVITE", "GOODCODE"));
    });
    test("joining cannot also change the child's rules", async () => {
      await assertFails(updateDoc(doc(as("thaththa"), "devices/INVITE"), {
        parentUids: arrayUnion("thaththa"), invite: deleteField(), joinCode: "GOODCODE", rules: { yt: { blocked: false } },
      }));
    });
    test("only a parent of the child can create an invite", async () => {
      await assertSucceeds(setDoc(doc(as("amma"), "invites/NEWCODE1"), { device: "LINKED", createdBy: "amma", expires: Date.now() + HOUR }));
      await assertFails(setDoc(doc(as("stranger"), "invites/NEWCODE2"), { device: "LINKED", createdBy: "stranger", expires: Date.now() + HOUR }));
    });
    test("invite codes cannot be listed", async () => {
      await assertFails(getDocs(collection(as("stranger"), "invites")));
    });
    test("only the parent who made an invite can delete it", async () => {
      await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "invites/DELCODE1"), { device: "LINKED", createdBy: "amma", expires: 0 }));
      await assertFails(deleteDoc(doc(as("stranger"), "invites/DELCODE1")));
      await assertSucceeds(deleteDoc(doc(as("amma"), "invites/DELCODE1")));
    });
  });

  test.describe("known issues", () => {
    test("[KNOWN ISSUE] a joining parent cannot rename the other parents", async () => {
      // BUG-02 (see BUGS.md): the join rule lets parentNames change freely, so the joining parent
      // can change how the first parent's name is shown. This test passes once the bug is fixed.
      test.fail(true, "BUG-02: joining parent can change other parents' names");
      await assertFails(updateDoc(doc(as("thaththa"), "devices/INVITE"), {
        parentUids: arrayUnion("thaththa"), "parentNames.thaththa": "Dad", "parentNames.amma": "Not Amma",
        invite: deleteField(), joinCode: "GOODCODE",
      }));
    });

    test("[KNOWN ISSUE] a child can have at most 4 parents", async () => {
      // BUG-03 (see BUGS.md): the app allows 4 parents (MAX_PARENTS), but the rules do not, so a parent
      // can add any number of accounts directly. This test passes once the bug is fixed.
      test.fail(true, "BUG-03: the 4-parent limit is only checked in the app");
      await assertFails(updateDoc(doc(as("amma"), "devices/LINKED"), { parentUids: ["amma", "p2", "p3", "p4", "p5"] }));
    });
  });
});
