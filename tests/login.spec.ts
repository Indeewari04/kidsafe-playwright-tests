import { test, expect } from "../support/fixtures";
import { createUser } from "../support/db";

test.describe("Log in and create an account", () => {
  test("shows the log-in screen to visitors", async ({ app }) => {
    await app.goto();
    await expect(app.loginView).toBeVisible();
    await expect(app.mainView).toBeHidden();
    await expect(app.page.locator("#submitBtn")).toHaveText("Log in");
  });

  test("a new parent can create an account and sees the empty home", async ({ app }) => {
    await app.createAccount("amma@example.com", "secret123");

    await expect(app.mainView).toBeVisible();
    await expect(app.homeEmpty).toBeVisible();
    await expect(app.homeEmpty).toContainText("No phone linked yet");
    await expect(app.page.locator("#parentName")).toHaveText("Amma"); // made from the email
  });

  test("a parent can log in and log out", async ({ app }) => {
    const parent = await createUser("amma@example.com", "secret123");
    await app.loginAndWait(parent.email, parent.password);

    await app.openTab("profile");
    await expect(app.page.locator("#profileEmail")).toHaveText(parent.email);
    await app.page.locator("#logoutBtn").click();
    await expect(app.loginView).toBeVisible();
  });

  test("Enter in the password box logs in", async ({ app }) => {
    const parent = await createUser("amma@example.com", "secret123");
    await app.goto();
    await app.page.locator("#email").fill(parent.email);
    await app.page.locator("#password").fill(parent.password);
    await app.page.locator("#password").press("Enter");
    await expect(app.mainView).toBeVisible();
  });

  const errors: [string, string, string, () => Promise<unknown>][] = [
    ["wrong password", "amma@example.com", "wrong-pass", () => createUser("amma@example.com", "secret123")],
    ["unknown email", "nobody@example.com", "secret123", async () => {}],
    ["invalid email", "not-an-email", "secret123", async () => {}],
    ["empty password", "amma@example.com", "", async () => {}],
  ];
  const expected: Record<string, string> = {
    "wrong password": "Wrong email or password.",
    "unknown email": "Wrong email or password.",
    "invalid email": "Please enter a valid email address.",
    "empty password": "Please enter a password.",
  };
  for (const [name, email, password, setup] of errors) {
    test(`log in with ${name} shows a clear message`, async ({ app }) => {
      await setup();
      await app.login(email, password);
      await expect(app.loginError).toHaveText(expected[name]);
      await expect(app.mainView).toBeHidden();
    });
  }

  test("cannot create a second account with the same email", async ({ app }) => {
    await createUser("amma@example.com");
    await app.createAccount("amma@example.com", "secret123");
    await expect(app.loginError).toHaveText("This email already has an account. Please log in.");
  });

  test("a password must have at least 6 characters", async ({ app }) => {
    await app.createAccount("amma@example.com", "123");
    await expect(app.loginError).toHaveText("Password must have at least 6 characters.");
  });

  test("switching between log in and create account clears the error", async ({ app }) => {
    await app.login("nobody@example.com", "secret123");
    await expect(app.loginError).not.toBeEmpty();
    await app.page.locator("#switchLink").click();
    await expect(app.page.locator("#formTitle")).toHaveText("Create your parent account");
    await expect(app.loginError).toBeEmpty();
  });
});
