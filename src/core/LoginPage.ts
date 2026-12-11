import { expect } from "@playwright/test";
import { BasePage } from "./BasePage";
import { SessionPage } from "./SessionPage";
import type { Login } from "./Users";

/**
 * Lumina login: SSO (Keycloak) or Operator Login Key (QR Code number entered manually).
 * Used once per user by tests/auth.setup.ts; specs never log in themselves.
 *
 * After the credentials, Lumina shows one of:
 *  1. "Sign In and End Other Session" dialog: the account already has a session -> confirm.
 *  2. "Welcome, {Full_Name}!" with the server list: the user is assigned to several servers
 *     -> check the full name, select SERVER_NAME.
 *  3. "All Modules": inside the application (login done).
 * A login is done ONLY when "All Modules" shows. Nothing is swallowed: a failed login fails
 * here with the step that did not come, never later in a spec with a confusing error.
 *
 * Katalon keyword loginWithOperatorLoginKey -> login({ method: "key", ... }).
 */
export class LoginPage extends BasePage {
  // SSO
  private loginWithSSOButton = () => this.page.getByTestId("btn-continue-sso");
  private usernameInput = () => this.page.getByTestId("username");
  private passwordInput = () => this.page.getByTestId("password");
  private signInButton = () => this.page.getByTestId("kc-login");

  // Operator Login Key
  private loginWithKeyButton = () => this.page.getByTestId("btn-login-qr-scan");
  private enterManuallyButton = () => this.page.getByTestId("btn-login-qr-manual");
  private keyInput = () => this.page.getByTestId("btn-login-qr-key-input");
  // In Katalon the object is a <span>, so it does not always have the role "button".
  private submitButton = () =>
    this.page
      .getByRole("button", { name: /^login$/i })
      .or(this.page.getByTestId("btn-login-qr-submit"))
      .first();

  // After the credentials
  private sessionDialog = () => this.dialog().filter({ hasText: "Sign In and End Other Session" });
  private welcome = () => this.page.getByRole("heading").filter({ hasText: /^\s*Welcome,/ }).first();
  /** Shown only inside the application, after the server is selected. */
  private appReady = () => this.page.getByText("All Modules", { exact: true }).first();

  async login(login: Login) {
    await this.goto("/");
    if (login.method === "sso") {
      await this.loginWithSSOButton().click();
      await this.usernameInput().fill(login.username);
      await this.passwordInput().fill(login.password);
      await this.signInButton().click();
    } else {
      await this.loginWithKeyButton().click();
      await this.enterManuallyButton().click();
      await this.keyInput().fill(login.key);
      await this.submitButton().click();
    }
    await this.finishLogin(login.fullName);
  }

  /** Kept for existing callers. */
  async loginWithSSO(username: string, password: string, fullName?: string) {
    await this.login({ method: "sso", username, password, fullName });
  }

  /** Kept for existing callers. */
  async loginWithOperatorKey(key: string, fullName?: string) {
    await this.login({ method: "key", key, fullName });
  }

  private async finishLogin(fullName?: string) {
    // Wrong credentials, Keycloak error, SSO down: none of the three shows -> fails here.
    await expect(
      this.sessionDialog().or(this.welcome()).or(this.appReady()).first(),
      "Login: no session dialog, Welcome page or All Modules after the credentials",
    ).toBeVisible({ timeout: 30_000 });

    if (await this.sessionDialog().isVisible()) {
      await this.confirmDialog("Sign In and End Other Session");
      await expect(this.welcome().or(this.appReady()).first()).toBeVisible({ timeout: 30_000 });
    }

    if (await this.welcome().isVisible()) {
      // The right account: credentials swapped in .env would otherwise run as another role.
      if (fullName) await expect(this.welcome()).toHaveText(`Welcome, ${fullName}!`);
      const server = process.env.SERVER_NAME?.trim();
      if (!server) throw new Error("SERVER_NAME must be set in .env (the server to select after login).");
      await new SessionPage(this.page).selectServer(server);
    }

    await this.expectLoggedIn();
  }

  /** Inside the application: "All Modules" shows and the page is no longer on Keycloak. */
  async expectLoggedIn() {
    await expect(this.page).not.toHaveURL(/\/realms\//);
    await expect(this.appReady(), "Login: All Modules not shown").toBeVisible({ timeout: 30_000 });
  }
}