#!/usr/bin/env node
/**
 * ONE-TIME: removes the unused `tc-version` annotation from the specs (no test case versions
 * since 1 Dec 2026, AUTOMATION_RULES_TCMS 13.2). Delete this file after use.
 *
 * Usage (from the automation folder):
 *   node tools/remove-tc-version.mjs                    show what would change, write nothing
 *   node tools/remove-tc-version.mjs --write            change the files
 *   node tools/remove-tc-version.mjs [--write] a.spec.ts b.spec.ts
 * Default files: tests/*.spec.ts. Other annotations (users, ...) are kept.
 * Exit 1 when a `tc-version` is left (e.g. in a comment): it is listed, change it by hand.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// One annotation object; braces and commas inside its strings are allowed.
const STR = String.raw`"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'`;
const ENTRY = String.raw`\{(?:${STR}|[^{}"'])*\}`;
const VERSION = /^\{\s*type\s*:\s*["']tc-version["']/;
const ANNOTATION = new RegExp(
  String.raw`(,\s*)?\bannotation\s*:\s*(?:(${ENTRY})|\[\s*(${ENTRY}(?:\s*,\s*${ENTRY})*)\s*,?\s*\])(\s*,)?`,
  "g",
);

function clean(src) {
  let count = 0;
  const out = src.replace(ANNOTATION, (whole, before = "", single, list, after = "") => {
    const entries = single ? [single] : list.match(new RegExp(ENTRY, "g"));
    const kept = entries.filter((e) => !VERSION.test(e));
    if (kept.length === entries.length) return whole;
    count += entries.length - kept.length;
    if (kept.length === 0) return before && after ? "," : ""; // keep one comma between neighbours
    return `${before}annotation: ${kept.length === 1 ? kept[0] : `[${kept.join(", ")}]`}${after}`;
  });
  return { out, count };
}

const args = process.argv.slice(2);
const write = args.includes("--write");
const unknown = args.filter((a) => a.startsWith("--") && a !== "--write");
if (unknown.length) {
  console.error(`Unknown option ${unknown.join(", ")}. Usage: node tools/remove-tc-version.mjs [--write] [files...]`);
  process.exit(2);
}
const named = args.filter((a) => !a.startsWith("--"));
const files = named.length ? named : readdirSync("tests").filter((f) => f.endsWith(".spec.ts")).map((f) => join("tests", f));

let total = 0;
const left = [];
for (const file of files) {
  const src = readFileSync(file, "utf8");
  const { out, count } = clean(src);
  total += count;
  if (count) console.log(`${file}: ${count} ${write ? "removed" : "to remove"}`);
  if (write && out !== src) writeFileSync(file, out);
  out.split("\n").forEach((line, i) => {
    if (line.includes("tc-version")) left.push(`${file}:${i + 1} ${line.trim().slice(0, 140)}`);
  });
}
console.log(`${write ? "Removed" : "Would remove"} ${total} annotation(s) in ${files.length} file(s).${write ? "" : " Run again with --write to change the files."}`);
if (left.length) console.log(`\nLeft, change by hand:\n  ${left.join("\n  ")}`);
process.exit(left.length ? 1 : 0);