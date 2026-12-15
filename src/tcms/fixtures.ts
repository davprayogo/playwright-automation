/**
 * Playwright `test` with the TCMS data-set provider (FSD ZSN_ETCMS001 Section 8.9).
 *
 *   import { test, expect } from "@tcms/fixtures";
 *   test("TC-MOM99-007 ...", { tag: ["@positive", "@TC-MOM99-007"],
 *     annotation: { type: "tc-version", description: "1" } }, async ({ page, data }) => {
 *     const line = data.get("DS-MOM99-29");
 *   });
 *
 * Phases (FR-220):
 *   setup   : before the test body: existing data checked, Setup data sets created.
 *             A failure is a SetupError -> Blocked (Setup failed in Prepare data only).
 *   test    : the test body.
 *   cleanup : after the test body, by record number. Never changes the result.
 *             Also runs when the setup fails or times out: the records made before the
 *             failure are deleted (dataMode delete), so the same run setup can be run again.
 * Data after the run (FR-165): `delete` cleans up, `keep` keeps everything, `prepare` runs
 * only the setup, keeps it, and skips the test body ("Prepare data only" -> Prepared).
 *
 * Users: `page` is the default user ("default" in test-data/users.json). The data provider
 * (setup and cleanup) always works with `page`. Another user:
 *   const viewer = await asUser("readonly");   // a Page logged in as that user
 * The test must list that user in its `users` annotation, written literally in the spec
 * (AUTOMATION_RULES_TCMS 13.10.7):
 *   annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "readonly" }]
 * asUser() of a user that is not listed fails the test (a script error). tools/test-users.mjs
 * checks and writes the annotation from the asUser() calls.
 * Each call opens a new browser context with that user's saved session (tests/auth.setup.ts),
 * closed after the test. A user that is not in the users file, or has no session (credentials
 * not set, login failed) -> Blocked, not Fail.
 */
import { existsSync, readFileSync } from "node:fs";
import { test as base, expect, type BrowserContext, type Page, type TestInfo } from "@playwright/test";
import { USERS_FILE, authErrorFile, authFile, isUser, type UserName } from "@core/Users";
import { DataProvider } from "./dataProvider";
import { SETUP_ERROR_MARK, SetupError } from "./errors";
import { loadRunSetup } from "./runSetup";

export { expect };

/** Annotation types read by tcms/reporter.ts. */
export const TCMS_ANNOTATION = {
  version: "tc-version",
  /** Users the test logs in as with asUser(), besides the default user. Comma separated. */
  users: "users",
  setup: "tcms-setup",
  prepared: "tcms-prepared",
  notInRun: "tcms-not-in-run",
  dataMode: "tcms-data-mode",
} as const;

export const PREPARE_SKIP_REASON = "Prepare data only";

/** Users listed in the `users` annotation of a test ("admin2, readonly" -> ["admin2", "readonly"]). */
export const declaredUsers = (testInfo: TestInfo): string[] =>
  testInfo.annotations
    .filter((a) => a.type === TCMS_ANNOTATION.users)
    .flatMap((a) => (a.description ?? "").split(","))
    .map((u) => u.trim())
    .filter(Boolean);

type Options = {
  /** Path of run-setup.json. From RUN_SETUP_FILE, or set in playwright.config `use`. */
  runSetupFile: string;
};

/**
 * Separate fixture timeouts (not taken from the test timeout): a test case with many Setup
 * data sets creates them all through the UI before the test body. Raise them here if needed.
 */
export const TCMS_TIMEOUT = {
  /** Setup phase: check existing data, create Setup data sets, set inactive ones. */
  setupMs: 180_000,
  /** Cleanup phase: delete every owned record by record number. */
  cleanupMs: 120_000,
} as const;

type Fixtures = {
  /**
   * Internal. Holds the provider and ALWAYS cleans up in its teardown: also when the setup in
   * `data` throws or times out, because Playwright tears down a fixture whose own setup
   * finished even when a fixture that depends on it failed. So a failed setup leaves no dummy
   * record behind (dataMode delete), and the same run setup file can be run again at once.
   */
  tcmsProvider: DataProvider;
  /** The test data of this test case. Use `data.get("DS-...")`. */
  data: DataProvider;
  /**
   * A page logged in as another test user (test-data/users.json), in its own browser context.
   * The user must be in the test's `users` annotation. Video and screenshot-on-failure of the
   * config cover `page` only: take the evidence of this page with attachScreenshot().
   */
  asUser: (user: UserName) => Promise<Page>;
};

/**
 * Test case ID from the tags: @TC-... (FSD Section 9.2), or @QA-... for an Additional QA
 * Recommendation that is not in the FSD. TCMS sends only FSD test cases, so @QA tests run
 * only from a local run setup file; in a TCMS run they are Skipped (not in the run).
 */
export const tcIdOf = (tags: readonly string[]) => tags.find((t) => /^@(TC|QA)-/.test(t))?.slice(1);

export const test = base.extend<Options & Fixtures>({
  runSetupFile: [process.env.RUN_SETUP_FILE ?? "", { option: true }],

  asUser: async ({ browser, baseURL }, use, testInfo) => {
    const contexts: BrowserContext[] = [];
    const declared = declaredUsers(testInfo);
    await use(async (user) => {
      // The "who must log in" list of the test must be complete: a user used but not listed
      // is a script error (Fail), so the list TCMS reads from the spec can be trusted.
      if (!declared.includes(user)) {
        throw new Error(
          `asUser("${user}") is not declared in the "${TCMS_ANNOTATION.users}" annotation of this test ` +
            `(declared: ${declared.join(", ") || "none"}). Run: node tools/test-users.mjs --fix (AUTOMATION_RULES_TCMS 13.10.7).`,
        );
      }
      // The name is checked when the test runs (users.json is configuration, not code).
      if (!isUser(user)) {
        throw new SetupError(`Test user "${user}" is not in ${USERS_FILE}: add it there, or fix the name in the spec.`);
      }
      const file = authFile(user);
      if (!existsSync(file)) {
        const reason = existsSync(authErrorFile(user))
          ? readFileSync(authErrorFile(user), "utf8")
          : "the login setup (tests/auth.setup.ts) did not run";
        throw new SetupError(`No login session for user "${user}": ${reason}`);
      }
      // baseURL is not taken over by browser.newContext(): pass it.
      const context = await browser.newContext({ storageState: file, baseURL });
      contexts.push(context);
      return context.newPage();
    });
    for (const context of contexts) await context.close();
  },

  tcmsProvider: [
    async ({ page, runSetupFile }, use, testInfo) => {
      const tcId = tcIdOf(testInfo.tags);
      if (!tcId) throw new Error(`Test "${testInfo.title}" has no @TC-... (or @QA-...) tag (FSD ZSN_ETCMS001 Section 8.9).`);
      if (!runSetupFile) {
        throw new SetupError("RUN_SETUP_FILE is not set: the test data comes only from the TCMS run setup file.");
      }
      const setup = loadRunSetup(runSetupFile);
      const tc = setup.testCases[tcId];
      if (!tc) {
        // Selected by --grep but not ticked in TCMS: Skipped (FR-220).
        testInfo.annotations.push({ type: TCMS_ANNOTATION.notInRun, description: tcId });
        testInfo.skip(true, `${tcId} is not in run ${setup.runId}`);
        return;
      }
      const built = testInfo.annotations.find((a) => a.type === TCMS_ANNOTATION.version)?.description;
      if (built !== String(tc.version)) {
        console.warn(`${tcId}: script built from version ${built ?? "?"}, run setup sends version ${tc.version}.`);
      }

      const data = new DataProvider(page, setup, tcId);
      testInfo.annotations.push({ type: TCMS_ANNOTATION.dataMode, description: setup.dataMode });

      await use(data);

      // Teardown: runs after the test, and also after a failed or timed-out setup.
      // delete: deletes every owned record; keep / prepare: marks them as kept.
      await data.cleanup();
      await testInfo.attach("tcms-snapshot", {
        body: JSON.stringify({ cleanup: data.cleanupStatus(), rows: data.snapshot() }, null, 2),
        contentType: "application/json",
      });
      await testInfo.attach("tcms-log", { body: data.log.join("\n"), contentType: "text/plain" });
    },
    { timeout: TCMS_TIMEOUT.cleanupMs },
  ],

  data: [
    async ({ tcmsProvider: data }, use, testInfo) => {
      try {
        await data.runSetup();
        testInfo.annotations.push({ type: TCMS_ANNOTATION.setup, description: "ok" });
      } catch (e) {
        const message = (e as Error).message.replace(SETUP_ERROR_MARK, "").trim();
        testInfo.annotations.push({ type: TCMS_ANNOTATION.setup, description: `failed: ${message}` });
        throw e instanceof SetupError ? e : new SetupError(message); // cleanup: tcmsProvider teardown
      }

      if (data.dataMode === "prepare") {
        testInfo.annotations.push({ type: TCMS_ANNOTATION.prepared, description: "ok" });
        testInfo.skip(true, PREPARE_SKIP_REASON); // records are kept by the tcmsProvider teardown
        return;
      }

      await use(data);
    },
    { timeout: TCMS_TIMEOUT.setupMs },
  ],
});