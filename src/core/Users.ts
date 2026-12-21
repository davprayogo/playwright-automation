/**
 * Test users of the Lumina automation (multi login). Rules: AUTOMATION_RULES_TCMS Section 13.10.
 *
 * The LIST of users is kept in TCMS (Test Users page, decision 21 Dec 2026), not in this repo.
 * This module reads the users file TCMS makes:
 *   - Jenkins: the pipeline writes it from the build parameter TCMS_USERS and sets USERS_FILE.
 *   - Laptop: `node tools/pull-users.mjs` downloads it from TCMS into .tcms/users.json (git-ignored).
 * Accounts to create in Lumina: docs/TEST_USERS.md.
 *
 *   { "default": "admin",
 *     "users": { "readonly": { "login": "sso", "env": "READONLY", "description": "Read only." } } }
 *
 *  - name (key of "users"): the name used in specs, e.g. asUser("readonly"). Letters, digits, _ and -.
 *  - login: "sso" or "key". The role (permissions) is set per user in Lumina, not by the login.
 *  - env: prefix of the env variables of this user. Upper case letters, digits and _. Unique.
 *  - description: what the account may do (free text).
 * Any other field of a user is refused, so a credential can never be put in the file by mistake.
 * Other top-level keys made by TCMS ($comment, environment, env, accounts) are ignored.
 *
 * Credentials come ONLY from env (.env locally, Jenkins credentials in CI), never from the file:
 *   {ENV}_USER, {ENV}_PASS     SSO login
 *   {ENV}_LOGIN_KEY            Operator Login Key (key users; backup of an SSO user when SSO is down)
 *   {ENV}_FULL_NAME            optional: checked on "Welcome, {Full_Name}!" so a wrong account fails,
 *                              and used where a message names the user (e.g. Data Outdated)
 *   {ENV}_HOME_PATH            optional: the page the user opens first, e.g. NOREAD_HOME_PATH
 * In Jenkins the pipeline binds them from the credential IDs set in TCMS (one per user and environment).
 *
 *  - SSO users: Lumina allows ONE SSO session per account ("Sign In and End Other Session"): two
 *    runs with the same SSO account (two Jenkins builds, Jenkins and a laptop) end each other's
 *    session. Tests of one run share the saved session: no conflict.
 *  - Key users: several sessions at the same time are allowed, so parallel builds work.
 *  - SSO_DOWN=true: SSO users log in with {ENV}_LOGIN_KEY. Never automatic.
 *
 * A broken or missing users file stops the run at once with the reason (every spec imports this module).
 * A user without its credentials is skipped by the login setup; its tests end Blocked.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export type LoginKind = "sso" | "key";
export type UserConfig = { login: LoginKind; env: string; description?: string };

/** Name of a test user, as in TCMS > Test Users. Checked when the run starts, not by the compiler. */
export type UserName = string;

/** The users file: USERS_FILE (set by Jenkins), or .tcms/users.json made by tools/pull-users.mjs. */
export const USERS_FILE = resolve(process.env.USERS_FILE?.trim() || ".tcms/users.json");

const NAME = /^[A-Za-z][A-Za-z0-9_-]*$/;
const ENV_PREFIX = /^[A-Z][A-Z0-9_]*$/;
const FIELDS = new Set(["login", "env", "description"]);

/** Reads and checks the users file. Exported for tests of the loader only. */
export function parseUsers(text: string, source = USERS_FILE): { defaultUser: UserName; users: Record<UserName, UserConfig> } {
  const fail = (why: string): never => {
    throw new Error(`Users file ${source}: ${why}`);
  };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    fail(`not valid JSON (${(e as Error).message})`);
  }
  const root = raw as { default?: unknown; users?: unknown };
  if (!root || typeof root !== "object" || !root.users || typeof root.users !== "object" || Array.isArray(root.users)) {
    fail(`needs an object "users"`);
  }

  const users: Record<UserName, UserConfig> = {};
  const envs = new Map<string, string>();
  for (const [name, value] of Object.entries(root.users as Record<string, unknown>)) {
    if (!NAME.test(name)) fail(`user name "${name}" may have letters, digits, _ and - only, and starts with a letter`);
    const u = value as Record<string, unknown>;
    if (!u || typeof u !== "object" || Array.isArray(u)) fail(`user "${name}" must be an object`);
    const extra = Object.keys(u).filter((k) => !FIELDS.has(k));
    if (extra.length) fail(`user "${name}" has unknown field(s) ${extra.join(", ")}. Only login, env, description. Credentials belong in env, never in this file`);
    if (u.login !== "sso" && u.login !== "key") fail(`user "${name}": login must be "sso" or "key"`);
    if (typeof u.env !== "string" || !ENV_PREFIX.test(u.env)) fail(`user "${name}": env must be upper case letters, digits and _ (e.g. "READONLY")`);
    const env = u.env as string;
    if (envs.has(env)) fail(`users "${envs.get(env)}" and "${name}" have the same env "${env}"`);
    envs.set(env, name);
    if (u.description !== undefined && typeof u.description !== "string") fail(`user "${name}": description must be text`);
    users[name] = { login: u.login as LoginKind, env, description: u.description as string | undefined };
  }
  if (Object.keys(users).length === 0) fail(`has no user`);

  const defaultUser = root.default;
  if (typeof defaultUser !== "string" || !users[defaultUser]) fail(`"default" must be one of the users (${Object.keys(users).join(", ")})`);
  return { defaultUser: defaultUser as UserName, users };
}

function loadUsers() {
  if (!existsSync(USERS_FILE)) {
    throw new Error(
      `Users file not found: ${USERS_FILE}. The test users are kept in TCMS (Test Users): ` +
        `run "node tools/pull-users.mjs" once (TCMS_URL in .env), or set USERS_FILE.`
    );
  }
  return parseUsers(readFileSync(USERS_FILE, "utf8"));
}

const loaded = loadUsers();

/** Every test user, from the users file. */
export const USERS: Readonly<Record<UserName, UserConfig>> = loaded.users;

/** User whose session every spec gets as `page` (playwright.config `use.storageState`). */
export const DEFAULT_USER: UserName = loaded.defaultUser;

/** True when the name is a user of the users file. */
export const isUser = (name: string): name is UserName => Object.hasOwn(USERS, name);

const configOf = (user: UserName): UserConfig => {
  if (!isUser(user)) throw new Error(`Unknown test user "${user}": not in ${USERS_FILE} (${Object.keys(USERS).join(", ")}). Add it in TCMS > Test Users.`);
  return USERS[user];
};

/** Saved session (storageState) of a user. The .auth/ folder must be in .gitignore. */
export const authFile = (user: UserName) => {
  configOf(user); // unknown name: clear error, and only checked names become file names
  return `.auth/${user}.json`;
};

/** Why the setup has no session for a user (credentials missing or login failed). */
export const authErrorFile = (user: UserName) => {
  configOf(user);
  return `.auth/${user}.error`;
};

export type Login =
  | { method: "sso"; username: string; password: string; fullName?: string }
  | { method: "key"; key: string; fullName?: string };

const envOf = (user: UserName, name: string) =>
  process.env[`${configOf(user).env}_${name}`]?.trim() || undefined;

const usesKey = (user: UserName) =>
  configOf(user).login === "key" || process.env.SSO_DOWN === "true";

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
  const { env } = configOf(user);
  return usesKey(user) ? [`${env}_LOGIN_KEY`] : [`${env}_USER`, `${env}_PASS`];
}