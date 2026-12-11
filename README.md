# 🛡️ KidSafe – Playwright Test Suite

End-to-end, integration and security-rules tests for the
**[KidSafe parental control system](https://github.com/Indeewari04/kidsafe-parental-control)**:
a Kotlin Android app on the child's phone and an installable parent web app (PWA), connected through Firebase.

**114 automated tests · 12 spec files · 3 bugs found ([BUGS.md](BUGS.md))**

The tests open the **parent app** on a phone-sized screen (Pixel 7) and run against the
**Firebase Emulator Suite**. The child's Android phone is simulated by writing the same data the
KidSafe Child app sends (location, screen time, alerts, SOS, time requests), so every feature
can be tested without a real phone or real data.

## What is tested

| Area | Spec file | Tests | What it checks |
|---|---|---:|---|
| Log in | `login.spec.ts` | 11 | Create account, log in/out, Enter key, wrong password, unknown/invalid email, empty password, duplicate account, short password |
| Link a phone | `link-phone.spec.ts` | 6 | Link with the 6-letter code, code and name checks, unknown code, a phone that already has a parent, two children |
| Home | `home.spec.ts` | 8 | Battery, internet and permissions, low-battery warning, screen time and most-used apps, live updates, quick cards |
| App limits | `app-limits.spec.ts` | 7 | App list order, search, daily limit dial (+/−, 0–8 h), "Limit reached", blocking, removing a limit |
| Websites | `web-filter.spec.ts` | 10 | Website cleanup (`https://www.TikTok.com/...` → `tiktok.com`), invalid input, duplicates, unblock, adult filter |
| Schedules | `schedules.spec.ts` | 9 | Bedtime and study time, days, same start/end time, at least one day, "Active now", always-allowed apps |
| Time requests | `time-requests.spec.ts` | 6 | New requests (also live), approve adds extra minutes, two approvals add up, deny, old requests hidden |
| Alerts & SOS | `alerts-sos.spec.ts` | 9 | Alert list and unread badge, live alerts, full-screen SOS alarm, mark as safe, silence, see location, old SOS ignored |
| Location & zones | `location-zones.spec.ts` | 7 | Location card and map pin, offline state, add a safe zone, name checks, two-tap delete, 10-zone limit |
| Two parents | `family.spec.ts` | 8 | Invite codes (8 letters, 24 h), second parent joins in another browser, one-time use, expired/unknown codes, removing a parent |
| Photos & profiles | `profile-photos.spec.ts` | 8 | 4000 × 3000 photo → 256 px WebP under 30 KB, wrong type, over 10 MB, broken file, rename, parent profile, remove photo |
| Security rules | `firestore-rules.spec.ts` | 25 | Who can read a child's data, what the child's phone may change, linking, invites, profiles and photos |

Test techniques used: **Page Object Model**, data-driven tests, negative and edge cases, boundary values
(0 and 8 hours, 10 zones, 10 MB), **mobile viewport**, **two users in two browsers** (parent and second parent),
real-time update checks, file-upload and image-processing checks, and **security-rules testing**.

## How it works

```
 Playwright (Pixel 7) ──► Parent app (./app/dashboard) ──► Firebase SDK ──► Auth + Firestore EMULATORS
        │                                                                     ▲
        └── firebase-admin: plays the child's phone and checks saved data ─────┘
```

- `support/firebase-emulator.ts` – the app loads Firebase from `www.gstatic.com` and Leaflet from `unpkg.com`.
  During tests these requests are answered locally: Firebase is switched to the `demo-kidsafe` project and
  connected to the emulators. **The app's code is not changed.**
- `support/db.ts` – resets the emulators before every test and writes what the child's phone would send.
- `pages/ParentApp.ts` – page object for the parent app.
- `tests/firestore-rules.spec.ts` – runs the real `firestore.rules` with `@firebase/rules-unit-testing`.

## Run the tests

**You need:** [Node.js 20+](https://nodejs.org), [Java 21+](https://adoptium.net) (for the Firestore emulator) and Git.

```bash
git clone https://github.com/Indeewari04/kidsafe-playwright-tests.git
cd kidsafe-playwright-tests
npm install
npx playwright install chromium
npm test
```

The first `npm test` downloads KidSafe into `./app` and the Firestore emulator (about 60 MB, one time only).

| Command | What it does |
|---|---|
| `npm test` | Run all tests |
| `npm run test:headed` | Run with the browser visible |
| `npm run test:ui` | Open Playwright's UI mode to watch and debug tests |
| `npm run report` | Open the HTML report of the last run |

To test a local copy of KidSafe, delete `./app` and run `APP_REPO=../kidsafe-parental-control npm test`.

## Project structure

```
├── fixtures/              Test pictures (a 4000 × 3000 phone photo and a small PNG)
├── pages/ParentApp.ts     Page object for the parent app
├── support/
│   ├── firebase-emulator.ts   Connects the app to the emulators
│   ├── db.ts                  Test data, the simulated child's phone, emulator reset
│   ├── fixtures.ts            Playwright fixtures (incl. a second parent in another browser)
│   ├── get-app.mjs            Downloads KidSafe into ./app
│   └── static-server.mjs      Serves ./app/dashboard on http://127.0.0.1:5174
├── tests/                 12 spec files
├── BUGS.md                Bugs found, with steps and fixes
├── firebase.json          Emulator settings
└── playwright.config.ts
```

## Tech
Playwright · TypeScript · Firebase Emulator Suite (Auth, Firestore) · firebase-admin · @firebase/rules-unit-testing · Node.js
