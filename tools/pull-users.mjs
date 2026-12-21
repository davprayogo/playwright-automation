#!/usr/bin/env node
/**
 * Downloads the test users from TCMS (Test Users page) into .tcms/users.json, for runs on a laptop.
 * Jenkins does not need this: TCMS sends the list with every build (parameter TCMS_USERS).
 *
 *   node tools/pull-users.mjs            # environment from TCMS_ENV (default qa)
 *   node tools/pull-users.mjs uat
 *
 * Reads TCMS_URL (and TCMS_ENV) from the environment or .env. The file holds no credential: put yours
 * in .env ({ENV}_USER / {ENV}_PASS or {ENV}_LOGIN_KEY); the list of missing variables is printed.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

function dotEnv() {
  const out = {};
  if (!existsSync(".env")) return out;
  for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return out;
}

const local = dotEnv();
const get = (k) => process.env[k] || local[k] || "";
const base = get("TCMS_URL").replace(/\/+$/, "");
const environment = (process.argv[2] || get("TCMS_ENV") || "qa").toLowerCase();
const out = resolve(get("USERS_FILE") || ".tcms/users.json");

if (!base) {
  console.error("Set TCMS_URL (for example http://tcms.local:3000) in .env or the environment.");
  process.exit(1);
}
if (!["qa", "uat"].includes(environment)) {
  console.error(`Environment must be qa or uat, not "${environment}".`);
  process.exit(1);
}

const url = `${base}/api/test-users/export?environment=${environment}`;
let file;
try {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  file = await res.json();
} catch (e) {
  console.error(`Could not read the test users from ${url}: ${e.message}`);
  process.exit(1);
}
if (!file?.users || !file.default) {
  console.error(`TCMS answered without users or default user (${url}).`);
  process.exit(1);
}

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(file, null, 2) + "\n");
const names = Object.keys(file.users);
console.log(`Wrote ${out}: ${names.length} users for ${environment.toUpperCase()}, default "${file.default}".`);

// Which credentials this laptop still needs (only names, values are never printed).
const missing = [];
for (const name of names) {
  const vars = file.env?.[name]?.secret ?? [];
  const absent = vars.filter((v) => !get(v));
  if (absent.length) missing.push(`  ${name.padEnd(14)} ${absent.join(", ")}`);
}
if (missing.length) {
  console.log(`\nNot set in .env (tests with these users end Blocked):\n${missing.join("\n")}`);
}