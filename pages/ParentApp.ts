import { type Page, type Locator, expect } from "@playwright/test";

/** The KidSafe parent app (dashboard/index.html). */
export class ParentApp {
  readonly loginView: Locator;
  readonly mainView: Locator;
  readonly loginError: Locator;
  readonly toast: Locator;
  readonly homeEmpty: Locator;
  readonly homeContent: Locator;
  readonly kidsRow: Locator;
  readonly sosOverlay: Locator;

  constructor(readonly page: Page) {
    this.loginView = page.locator("#loginView");
    this.mainView = page.locator("#mainView");
    this.loginError = page.locator("#loginError");
    // Only a toast that is showing counts (the hidden toast already contains the word "Saved")
    this.toast = page.locator("#toast.show #toastText");
    this.homeEmpty = page.locator("#homeEmpty");
    this.homeContent = page.locator("#homeContent");
    this.kidsRow = page.locator("#kidsRow");
    this.sosOverlay = page.locator("#sosOverlay");
  }

  async goto() {
    await this.page.goto("/index.html");
  }

  // ---------- Log in / create account ----------
  async fillLogin(email: string, password: string) {
    await this.page.locator("#email").fill(email);
    await this.page.locator("#password").fill(password);
    await this.page.locator("#submitBtn").click();
  }
  async login(email: string, password: string) {
    await this.goto();
    await expect(this.loginView).toBeVisible();
    await this.fillLogin(email, password);
  }
  /** Log in and wait until the children list has loaded. */
  async loginAndWait(email: string, password: string) {
    await this.login(email, password);
    await expect(this.mainView).toBeVisible();
    await expect(this.page.locator("#homeEmpty:not(.hidden), #homeContent:not(.hidden)")).toBeVisible();
  }
  async createAccount(email: string, password: string) {
    await this.goto();
    await this.page.locator("#switchLink").click();
    await expect(this.page.locator("#submitBtn")).toHaveText("Create account");
    await this.fillLogin(email, password);
  }

  // ---------- Navigation ----------
  async openTab(name: "home" | "location" | "controls" | "profile") {
    await this.page.locator(`#tabbar button[data-tab="${name}"]`).click();
    await expect(this.page.locator(`#tab-${name}`)).toBeVisible();
  }
  async openControls(seg: "apps" | "web" | "schedule") {
    await this.openTab("controls");
    await this.page.locator(`.seg button[data-seg="${seg}"]`).click();
    await expect(this.page.locator(`#seg-${seg}`)).toBeVisible();
  }
  sheet(id: string) { return this.page.locator(`#${id}`); }
  async expectSheetOpen(id: string) { await expect(this.sheet(id)).toHaveClass(/show/); }

  kid(name: string) { return this.kidsRow.locator(".kid").filter({ hasText: name }); }

  // ---------- Link a phone ----------
  async linkPhone(code: string, name: string) {
    await this.page.locator("#emptyAddBtn:visible, #kidAdd").first().click();
    await this.expectSheetOpen("addSheet");
    await this.page.locator("#linkCode").fill(code);
    await this.page.locator("#linkName").fill(name);
    await this.page.locator("#linkBtn").click();
  }

  // ---------- Controls: apps ----------
  appPill(name: string) { return this.page.locator("#appList .appPill").filter({ hasText: name }); }
  async openAppSheet(name: string) {
    await this.appPill(name).click();
    await this.expectSheetOpen("appSheet");
  }

  // ---------- Profile / family ----------
  async openChildProfile(name: string) {
    await this.openTab("profile");
    await this.page.locator("#childMenu .menuItem").filter({ hasText: name }).click();
    await this.expectSheetOpen("profileSheet");
  }
  async joinWithCode(code: string) {
    await this.page.locator("#emptyJoinBtn:visible, #profileJoinBtn:visible").first().click();
    await this.expectSheetOpen("joinSheet");
    await this.page.locator("#joinCode").fill(code);
    await this.page.locator("#joinBtn").click();
  }
}
