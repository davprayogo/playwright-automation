#!/usr/bin/env node
/**
 * Reads, checks and writes the `users` annotation of every test (AUTOMATION_RULES_TCMS 13.10.7).
 *
 * The `users` annotation lists the users a test logs in as with asUser(), besides the default
 * user (`page`). It is the "who must log in" list of a test, like the data sets of a test.
 * The annotation is written LITERALLY in the spec, because this tool (and later TCMS) reads the
 * spec files as text, without running Playwright:
 *
 *   test("TC-MOM98-041 ...", { tag: ["@negative", "@TC-MOM98-041"],
 *     annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "readonly" }] }, ...
 *
 * Usage (from the automation folder):
 *   node tools/test-users.mjs --list  [files...]   TC -> users, as declared
 *   node tools/test-users.mjs --check [files...]   declared users = users the body passes to asUser(); exit 1 if not
 *   node tools/test-users.mjs --fix   [files...]   write the annotation from the asUser() calls of each test
 * Default files: tests/*.spec.ts.
 *
 * Users found in a test body: asUser("name"), or asUser(NAME) where NAME is a top-level
 * `const NAME = "name"` / `const NAME: UserName = "name"` of the same file. Any other argument
 * (a variable, a function result) cannot be read statically: --check and --fix report it.
 * Calls in comments are ignored.
 *
 * A test made in a loop (title not a plain string, e.g. `${c.id} ...`) cannot be read as text:
 * it is listed as "generated" and NOT checked or fixed. Its users annotation must be pushed in the
 * loop itself ({ type: "users", description: c.user }); asUser() still checks it when the test runs.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const USERS_TYPE = "users";

// ---------- scanner: skips strings, template literals, comments and regex literals ----------

/** Index of the character after the literal / comment that starts at i, or i when none starts there. */
function skipNonCode(src, i, prev) {
  const c = src[i];
  const n = src[i + 1];
  if (c === "/" && n === "/") {
    const end = src.indexOf("\n", i);
    return end < 0 ? src.length : end;
  }
  if (c === "/" && n === "*") {
    const end = src.indexOf("*/", i + 2);
    return end < 0 ? src.length : end + 2;
  }
  if (c === '"' || c === "'") {
    let j = i + 1;
    while (j < src.length && src[j] !== c) j += src[j] === "\\" ? 2 : 1;
    return j + 1;
  }
  if (c === "`") {
    let j = i + 1;
    while (j < src.length && src[j] !== "`") {
      if (src[j] === "\\") j += 2;
      else if (src[j] === "$" && src[j + 1] === "{") j = matchClose(src, j + 1) + 1;
      else j++;
    }
    return j + 1;
  }
  // Regex literal: "/" where an expression starts (after ( , = : [ ! & | ? { } ; return or start).
  if (c === "/" && (prev === undefined || "(,=:[!&|?{};".includes(prev) || /\breturn$/.test(src.slice(Math.max(0, i - 7), i).trimEnd()))) {
    let j = i + 1;
    let inClass = false;
    while (j < src.length && src[j] !== "\n") {
      if (src[j] === "\\") { j += 2; continue; }
      if (src[j] === "[") inClass = true;
      else if (src[j] === "]") inClass = false;
      else if (src[j] === "/" && !inClass) break;
      j++;
    }
    j++;
    while (/[a-z]/i.test(src[j] ?? "")) j++; // flags
    return j;
  }
  return i;
}

/** Index of the bracket that closes the one at `open` ( "(", "{" or "[" ). */
function matchClose(src, open) {
  const pairs = { "(": ")", "{": "}", "[": "]" };
  const stack = [pairs[src[open]]];
  let prev = src[open];
  let i = open + 1;
  while (i < src.length) {
    const skipped = skipNonCode(src, i, prev);
    if (skipped !== i) { i = skipped; prev = ")"; continue; }
    const c = src[i];
    if (pairs[c]) stack.push(pairs[c]);
    else if (c === stack[stack.length - 1]) {
      stack.pop();
      if (stack.length === 0) return i;
    }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  throw new Error(`no closing bracket for "${src[open]}" at offset ${open}`);
}

/**
 * Source with comments and the content of strings / templates / regexes blanked, same length and
 * same offsets: code can be searched with a regex, and the real text read from `src` at the offsets.
 */
function codeOnly(src) {
  let out = "";
  let prev;
  let i = 0;
  while (i < src.length) {
    const skipped = skipNonCode(src, i, prev);
    if (skipped !== i) {
      const part = src.slice(i, skipped);
      const quote = part[0] === '"' || part[0] === "'" || part[0] === "`" ? part[0] : "";
      out += quote
        ? quote + part.slice(1, -1).replace(/[^\n]/g, " ") + quote
        : part.replace(/[^\n]/g, " ");
      i = skipped;
      prev = ")";
      continue;
    }
    out += src[i];
    if (!/\s/.test(src[i])) prev = src[i];
    i++;
  }
  return out;
}

// ---------- reading tests ----------

const lineOf = (src, index) => src.slice(0, index).split("\n").length;

/** Top-level string constants of the file: `const NAME = "x"` / `const NAME: Type = "x"`. */
function stringConsts(src, code) {
  const consts = new Map();
  for (const m of code.matchAll(/^const\s+([A-Za-z_$][\w$]*)\s*(?::\s*[\w.<>]+\s*)?=\s*"[^"]*"\s*;/gm)) {
    const real = src.slice(m.index, m.index + m[0].length); // string content from src
    consts.set(m[1], /=\s*"([^"]*)"/.exec(real)[1]);
  }
  return consts;
}

/** Every test(...) of a spec, with its declared and used users. */
export function readTests(src) {
  const code = codeOnly(src);
  const consts = stringConsts(src, code);
  const tests = [];
  for (const m of code.matchAll(/^[ \t]*test\(/gm)) {
    const open = m.index + m[0].length - 1;
    const close = matchClose(src, open);
    const titleStart = src.slice(open + 1).search(/\S/) + open + 1;
    const titleEnd = skipNonCode(src, titleStart, "(");
    const title = src[titleStart] === '"' ? JSON.parse(src.slice(titleStart, titleEnd)) : "?";
    const id = /^((?:TC|QA)-[\w-]+?\d+[a-z]?)\b/.exec(title)?.[1] ?? title;

    // Options object: the first "{" after the title, when it comes before the test function.
    let options;
    const afterTitle = src.indexOf(",", titleEnd);
    const optStart = src.slice(afterTitle + 1).search(/\S/) + afterTitle + 1;
    if (src[optStart] === "{") options = { start: optStart, end: matchClose(src, optStart) };

    // Declared users and the annotation span.
    let annotation;
    let declared = [];
    if (options) {
      const optCode = code.slice(options.start, options.end);
      const a = /\bannotation\s*:\s*/.exec(optCode);
      if (a) {
        const valueStart = options.start + a.index + a[0].length;
        const valueEnd = matchClose(src, valueStart);
        const text = src.slice(valueStart, valueEnd + 1);
        const entries = [...text.matchAll(/\{\s*type\s*:\s*"([^"]*)"\s*,\s*description\s*:\s*("(?:[^"\\]|\\.)*")\s*\}/g)].map((e) => ({
          type: e[1],
          description: JSON.parse(e[2]),
        }));
        annotation = { start: options.start + a.index, end: valueEnd + 1, entries };
        const u = entries.find((e) => e.type === USERS_TYPE);
        if (u) declared = u.description.split(",").map((s) => s.trim()).filter(Boolean);
      }
    }

    // Users the body passes to asUser().
    const used = [];
    const unreadable = [];
    for (const call of code.slice(open, close).matchAll(/\basUser\(\s*([^)]*?)\s*\)/g)) {
      const argAt = open + call.index + call[0].indexOf(call[1], "asUser(".length);
      const arg = src.slice(argAt, argAt + call[1].length); // real text (strings are blanked in code)
      const literal = /^"([^"]*)"$/.exec(arg)?.[1];
      const name = literal ?? consts.get(arg);
      if (name === undefined) unreadable.push(`${arg} (line ${lineOf(src, open + call.index)})`);
      else if (!used.includes(name)) used.push(name);
    }
    const generated = src[titleStart] !== '"';
    tests.push({ id, title, line: lineOf(src, m.index), declared, used, unreadable, options, annotation, generated });
  }
  return tests;
}

/** Annotation text with the users entry set to `users` (removed when empty). Other entries are kept. */
function annotationText(entries, users) {
  const kept = entries.filter((e) => e.type !== USERS_TYPE);
  if (users.length) kept.push({ type: USERS_TYPE, description: users.join(", ") });
  if (kept.length === 0) return undefined;
  const one = (e) => `{ type: ${JSON.stringify(e.type)}, description: ${JSON.stringify(e.description)} }`;
  return kept.length === 1 ? `annotation: ${one(kept[0])}` : `annotation: [${kept.map(one).join(", ")}]`;
}

/** The spec text with every test's users annotation set from its asUser() calls. */
export function fixSource(src) {
  const tests = readTests(src).filter((t) => !t.generated && t.unreadable.length === 0 && !sameList(t.declared, t.used));
  // From the end, so earlier offsets stay valid.
  for (const t of [...tests].reverse()) {
    if (t.annotation) {
      const text = annotationText(t.annotation.entries, t.used);
      if (text) {
        src = src.slice(0, t.annotation.start) + text + src.slice(t.annotation.end);
      } else {
        // Remove "annotation: ..." and the comma before it.
        const before = src.slice(0, t.annotation.start).replace(/,\s*$/, "");
        src = before + src.slice(t.annotation.end);
      }
    } else if (t.options) {
      const inner = src.slice(t.options.start + 1, t.options.end).replace(/\s+$/, "");
      const text = annotationText([], t.used);
      src = src.slice(0, t.options.start + 1) + `${inner}, ${text} ` + src.slice(t.options.end);
    } else {
      throw new Error(`${t.id} (line ${t.line}): no options object to put the annotation in. Add { tag: [...] } first.`);
    }
  }
  return src;
}

const sameList = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

// ---------- CLI ----------

function main() {
  const [mode, ...rest] = process.argv.slice(2);
  if (!["--list", "--check", "--fix"].includes(mode)) {
    console.error("Usage: node tools/test-users.mjs --list|--check|--fix [spec files...]");
    process.exit(2);
  }
  const files = rest.length
    ? rest
    : readdirSync("tests").filter((f) => f.endsWith(".spec.ts")).map((f) => join("tests", f));

  let problems = 0;
  for (const file of files) {
    let src = readFileSync(file, "utf8");
    const all = readTests(src);
    for (const t of all.filter((x) => x.generated)) {
      console.log(`${file}:${t.line} note: test made in a loop (title is not a plain string): users not checked here; asUser() checks them when the test runs.`);
    }
    const tests = all.filter((t) => !t.generated);

    for (const t of tests) {
      if (t.unreadable.length) {
        problems++;
        console.log(`${file}:${t.line} ${t.id}: asUser() argument cannot be read statically: ${t.unreadable.join(", ")}. Use a literal or a top-level const.`);
      }
    }

    if (mode === "--list") {
      for (const t of tests) if (t.declared.length) console.log(`${t.id}\t${t.declared.join(", ")}`);
      continue;
    }

    const wrong = tests.filter((t) => t.unreadable.length === 0 && !sameList(t.declared, t.used));
    if (mode === "--check") {
      for (const t of wrong) {
        problems++;
        console.log(`${file}:${t.line} ${t.id}: users annotation [${t.declared.join(", ")}] but asUser() uses [${t.used.join(", ")}]`);
      }
      continue;
    }

    if (wrong.length) {
      src = fixSource(src);
      writeFileSync(file, src);
      for (const t of wrong) console.log(`${file}:${t.line} ${t.id}: users -> [${t.used.join(", ")}]`);
    }
  }
  if (mode === "--check" && problems === 0) console.log(`OK: the users annotation matches asUser() in ${files.length} file(s).`);
  process.exit(problems ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("test-users.mjs")) main();