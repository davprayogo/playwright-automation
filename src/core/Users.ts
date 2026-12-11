/**
 * Test users of the Lumina automation (multi login). Rules: AUTOMATION_RULES_TCMS Section 13.10.
 * Accounts to create in Lumina: docs/TEST_USERS.md.
 *
 * The role (permissions) is set per user in Lumina, not by the way the user logs in.
 *  - SSO users: login via SSO. Lumina allows ONE SSO session per account ("Sign In and End
 *    Other Session"): two runs with the same SSO account (two Jenkins builds, Jenkins and a
 *    laptop) end each other's session. Tests of one run share the saved session: no conflict.
 *  - Key users: login via Operator Login Key. Several sessions at the same time are allowed,
 *    so parallel builds work.
 *  - When the SSO server is down, set SSO_DOWN=true: SSO users then log in with their
 *    Operator Login Key ({ENV}_LOGIN_KEY). Never automatic: a silent fallback would hide
 *    that SSO is down and change the login path without anyone knowing.
 *
 * Decision 10 Dec 2026 (temporary, option A): the default user `admin` is the operator account
 * that was given admin access, logged in with its Operator Login Key, so Jenkins builds can run
 * in parallel. Known risks: the key is a credential without password and now has admin rights
 * (keep it only in Jenkins credentials / .env, replace it when it leaks); tests run with a role
 * no real user has. Target later: an SSO admin (+ disableConcurrentBuilds or an account pool).
 * To switch: change `admin` to { kind: "sso", env: "ADMIN" } and set ADMIN_USER / ADMIN_PASS.
 *
 * Credentials come ONLY from env (.env locally, Jenkins credentials in CI), never from code.
 *   {ENV}_USER, {ENV}_PASS     SSO login
 *   {ENV}_LOGIN_KEY            Operator Login Key (key users; backup of an SSO user when SSO is down)
 *   {ENV}_FULL_NAME            optional: checked on "Welcome, {Full_Name}!" so a wrong account fails,
 *                              and used where a message names the user (e.g. Data Outdated)
 *   NOREAD_HOME_PATH           path of the one page `noread` can open (see below)
 *
 * Permissions are per menu and action (Read, Create, Update, Delete). Every user below holds
 * its role on EVERY menu under test (Area Masters, Storage Locations, Digi Tag Masters, ...), so
 * one account serves all menus. `noread` has NO Read on any menu under test; it has Read on one
 * menu that is not under test, in the Master Data module (its "home", NOREAD_HOME_PATH), so it
 * can open a page with the burger menu of that module.
 * A user without its credentials is skipped by the login setup; its tests end Blocked.
 *
 * Add a role: one line in USERS, its env variables in .env / Jenkins. Nothing else.
 */
export const USERS = {
  /** Default user of every spec (playwright.config `storageState`). Now: operator account with admin access. */
  admin: { kind: "sso", env: "ADMIN" },
  /** "Another user": Read, Create, Update, Delete. Must be a different account from admin (own name). */
  admin2: { kind: "sso", env: "ADMIN2" },
  /** Read only (no Create, Update, Delete). */
  readonly: { kind: "sso", env: "READONLY" },
  /** No Read on any menu under test; Read on its home menu only (NOREAD_HOME_PATH). */
  noread: { kind: "sso", env: "NOREAD" },
  /** Read + Create only. */
  createOnly: { kind: "sso", env: "CREATE_ONLY" },
  /** Read + Update only. */
  updateOnly: { kind: "sso", env: "UPDATE_ONLY" },
  /** Read + Delete only. */
  deleteOnly: { kind: "sso", env: "DELETE_ONLY" },
  /** Shop-floor operator with the operator role only: Operator Login Key. */
  operator: { kind: "key", env: "OPERATOR" },
} as const satisfies Record<string, { kind: "sso" | "key"; env: string }>;

export type UserName = keyof typeof USERS;

/** User whose session every spec gets as `page` (playwright.config `use.storageState`). */
export const DEFAULT_USER: UserName = "admin";

/** Saved session (storageState) of a user. The .auth/ folder must be in .gitignore. */
export const authFile = (user: UserName) => `.auth/${user}.json`;

/** Why the setup has no session for a user (credentials missing or login failed). */
export const authErrorFile = (user: UserName) => `.auth/${user}.error`;

export type Login =
  | { method: "sso"; username: string; password: string; fullName?: string }
  | { method: "key"; key: string; fullName?: string };

const envOf = (user: UserName, name: string) =>
  process.env[`${USERS[user].env}_${name}`]?.trim() || undefined;

const usesKey = (user: UserName) =>
  USERS[user].kind === "key" || process.env.SSO_DOWN === "true";

/** Full name of a user ({ENV}_FULL_NAME), or undefined when not set. */
export const fullNameOf = (user: UserName) => envOf(user, "FULL_NAME");

/**
 * The page a user opens before it checks the burger menu ({ENV}_HOME_PATH), e.g. NOREAD_HOME_PATH.
 * Needed for `noread`, which cannot open any menu under test. undefined when not set: the test
 * ends Blocked through requireData.
 */
export const homePathOf = (user: UserName) => envOf(user, "HOME_PATH");

/** How this user logs in now, from env. undefined = credentials not set. */
export function loginOf(user: UserName): Login | undefined {
  const fullName = fullNameOf(user);
  if (usesKey(user)) {
    const key = envOf(user, "LOGIN_KEY");
    return key ? { method: "key", key, fullName } : undefined;
  }
  const username = envOf(user, "USER");
  const password = envOf(user, "PASS");
  return username && password ? { method: "sso", username, password, fullName } : undefined;
}

/** Env variable names a user needs now (for error messages). */
export function requiredEnv(user: UserName): string[] {
  const { env } = USERS[user];
  return usesKey(user) ? [`${env}_LOGIN_KEY`] : [`${env}_USER`, `${env}_PASS`];
}