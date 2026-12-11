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
 * Setup project: logs in every user of src/core/users.ts once and saves its session to
 * .auth/{user}.json. Specs get the default user as `page` (playwright.config storageState)
 * and another user with the `asUser` fixture (src/tcms/fixtures.ts).
 *
 * - Default user (admin): its login must work. A failure fails this setup, and Playwright
 *   then runs no spec (they all need it).
 * - Other users: a missing credential or a failed login does NOT stop the run. The reason is
 *   written to .auth/{user}.error, and only the tests that call asUser(user) end Blocked
 *   with that reason. This setup test still shows the failure as an annotation and a warning.
 * - Old sessions are always removed first, so a test never runs with yesterday's session.
 *
 * Credentials come only from env, never from code.
 */

// No trace, video or screenshot of the login: the trace records the typed key / password
// (fill action and network), and Jenkins archives test-results/** and playwright-report/**.
setup.use({ trace: "off", video: "off", screenshot: "off" });

for (const user of Object.keys(USERS) as UserName[]) {
  setup(`login ${user}`, async ({ page }, testInfo) => {
    rmSync(authFile(user), { force: true });
    rmSync(authErrorFile(user), { force: true });
    mkdirSync(dirname(authFile(user)), { recursive: true });

    const blocked = (reason: string) => {
      writeFileSync(authErrorFile(user), reason);
      testInfo.annotations.push({ type: "login-skipped", description: `${user}: ${reason}` });
      console.warn(`auth.setup: ${user}: ${reason}`);
    };

    const login = loginOf(user);
    if (!login) {
      const reason = `credentials not set: ${requiredEnv(user).join(", ")}`;
      if (user === DEFAULT_USER) throw new Error(`Default user ${reason}`);
      blocked(reason);
      setup.skip(true, reason);
      return;
    }

    try {
      await new LoginPage(page).login(login);
      await page.context().storageState({ path: authFile(user) });
    } catch (e) {
      if (user === DEFAULT_USER) throw e;
      blocked(`login failed (${login.method}): ${(e as Error).message.split("\n")[0]}`);
    }
  });
}