import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { test as setup } from "@playwright/test";
import { LoginPage } from "@core/LoginPage";
import {
  DEFAULT_USER,
  USERS,
  authFile,
  authErrorFile,
  loginOf,
  requiredEnv,
  type UserName,
} from "@core/Users";

/**
 * Setup project: logs in every user of test-data/users.json (src/core/users.ts loads it) once
 * and saves its session to .auth/{user}.json. Specs get the default user as `page`
 * (playwright.config storageState) and another user with the `asUser` fixture (src/tcms/fixtures.ts).
 *
 * - Default user ("default" in users.json): its login must work. A failure fails this setup
 *   (red), and Playwright then runs no spec (they all need it).
 * - Other users: a missing credential or a failed login does NOT stop the run. The test is
 *   reported SKIPPED with the reason (never passed: a green check would hide the failure);
 *   the reason is also written to .auth/{user}.error, and only the tests that call
 *   asUser(user) end Blocked with it. A failed setup test would stop every spec instead,
 *   because Playwright runs a project only when all its dependency tests pass.
 * - A failed login attaches a screenshot of the page where it stopped ("login-failed"), with
 *   password fields masked, so the step that did not come can be seen in the report.
 * - Old sessions are always removed first, so a test never runs with yesterday's session.
 *
 * Credentials come only from env, never from code or users.json.
 */

// No trace or video of the login: the trace records the typed key / password (fill action
// and network), and Jenkins archives test-results/** and playwright-report/**.
// The only picture is the masked screenshot of a failed login (below).
setup.use({ trace: "off", video: "off", screenshot: "off" });

for (const user of Object.keys(USERS) as UserName[]) {
  setup(`login ${user}`, async ({ page }, testInfo) => {
    rmSync(authFile(user), { force: true });
    rmSync(authErrorFile(user), { force: true });
    mkdirSync(dirname(authFile(user)), { recursive: true });

    /** Not the default user: no session, reported as skipped with the reason. */
    const unavailable = (reason: string) => {
      writeFileSync(authErrorFile(user), reason);
      testInfo.annotations.push({ type: "login-unavailable", description: `${user}: ${reason}` });
      console.warn(`auth.setup: ${user}: ${reason}`);
      setup.skip(true, reason);
    };

    const login = loginOf(user);
    if (!login) {
      const reason = `credentials not set: ${requiredEnv(user).join(", ")}`;
      if (user === DEFAULT_USER) throw new Error(`Default user ${reason}`);
      unavailable(reason);
      return;
    }

    try {
      await new LoginPage(page).login(login);
      await page.context().storageState({ path: authFile(user) });
    } catch (e) {
      // Where the login stopped: the page at the moment of the failure. Password and key
      // inputs are masked; the screenshot is attached to the report (also archived by Jenkins).
      const shot = await page
        .screenshot({ fullPage: true, mask: [page.locator('input[type="password"]'), page.getByTestId("btn-login-qr-key-input")] })
        .catch(() => undefined);
      if (shot) await testInfo.attach(`login-failed ${user}`, { body: shot, contentType: "image/png" });
      console.warn(`auth.setup: ${user}: stopped at ${page.url().replace(/\?.*$/, "")}`);

      if (user === DEFAULT_USER) throw e;
      unavailable(`LOGIN FAILED (${login.method}): ${(e as Error).message.split("\n")[0]}`);
    }
  });
}