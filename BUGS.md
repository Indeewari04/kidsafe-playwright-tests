# Bugs found by the tests

The fixes for BUG-02 and BUG-03 were checked: with them applied to `firestore.rules`, the security-rules,
two-parent and phone-linking tests all pass, and the two known-issue tests start passing.

Each bug has a test that is marked with `test.fail(...)`. The test is expected to fail while the bug exists,
so the suite still passes. When the bug is fixed, that test starts passing and Playwright reports it,
reminding you to remove the `test.fail` line.

## BUG-01 · A bedtime or study time that was not saved stays on screen

| | |
|---|---|
| **Where** | Parent app → Controls → Schedule (`renderSchedule()` in `dashboard/index.html`) |
| **Severity** | Low (misleading screen) |
| **Test** | `tests/schedules.spec.ts` → *[KNOWN ISSUE] a time that was not saved goes back to the saved time* |

**Steps**
1. Turn Bedtime on (21:00 → 06:00).
2. Change *Until* to 21:00, the same as *From*.

**Expected:** the message "Start and end time cannot be the same", and the box goes back to 06:00.
**Actual:** the message shows and nothing is saved, but the box keeps showing **21:00**, so the parent thinks
bedtime ends at 21:00. It only corrects itself at the next 30-second refresh.

**Why:** `renderSchedule()` does not update a card while one of its time boxes has focus
(`if (!card.contains(document.activeElement))`), and after the error the box still has focus.

**Fix:** after a rejected change, write the saved values back even if the box has focus, for example
`renderSchedule({ force: true })`, or call `document.activeElement.blur()` before `renderSchedule()`.

## BUG-02 · A parent joining with an invite can rename the other parents

| | |
|---|---|
| **Where** | `firestore.rules` → `devices/{code}` → update rule 4 (join with invite) |
| **Severity** | Low |
| **Test** | `tests/firestore-rules.spec.ts` → *[KNOWN ISSUE] a joining parent cannot rename the other parents* |

**Steps:** with a valid invite code, update the device with your own `parentUids` entry **and**
`parentNames.<first parent's uid> = "Not Amma"`.

**Expected:** refused – a joining parent should only add their own name.
**Actual:** accepted. The first parent's name changes for everyone.

**Fix:** in rule 4, check that only the joining parent's key changes in `parentNames`, for example
`request.resource.data.parentNames.diff(resource.data.get('parentNames', {})).affectedKeys().hasOnly([request.auth.uid])`.

## BUG-03 · The 4-parent limit is only checked in the app

| | |
|---|---|
| **Where** | `firestore.rules` → `devices/{code}` → update rule 3 (a parent changes settings) |
| **Severity** | Medium (privacy) |
| **Test** | `tests/firestore-rules.spec.ts` → *[KNOWN ISSUE] a child can have at most 4 parents* |

**Steps:** as a parent, update the device with `parentUids: [you, p2, p3, p4, p5]`.

**Expected:** refused – the app allows at most 4 parents (`MAX_PARENTS = 4`), and new parents should join
with an invite.
**Actual:** accepted. Any account can be given access to the child's location and activity without an invite,
and without a limit.

**Fix:** in rule 3, require `request.resource.data.get('parentUids', []).size() <= 4`, and only let
`parentUids` shrink or add the parent's own uid (the app does this when it creates an invite):
`request.resource.data.parentUids.removeAll([request.auth.uid]).hasOnly(resource.data.get('parentUids', []))`.
New parents then can only be added through an invite (rule 4).
