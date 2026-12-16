/**
 * Import files for the MOM-0029 standard import (first used by Master Plants, FSD FR-90..FR-140).
 *
 * Approach: the test always starts from the template it DOWNLOADS from Lumina and writes its rows
 * into that file. So the sheet, the header row and the file format are exactly the ones Lumina
 * gives, and a change of the template (a column renamed or added) shows up as a failing test
 * instead of a file Lumina was never meant to read.
 *
 * Values come from the TCMS data sets (data.get), never made here (AUTOMATION_RULES_TCMS 13.3).
 * The file is written under the test's output folder (test-results, archived by Jenkins) and is
 * attached to the report by the caller, as evidence of what was uploaded.
 *
 * Library: SheetJS (dev dependency `xlsx`). It reads .xlsx made by any producer, and .xls and .csv.
 * exceljs was dropped (16 Dec 2026): it failed on the Lumina template with
 * "Cannot read properties of undefined (reading 'sheets')", and it cannot write .xls.
 * Install: npm i -D xlsx  (npm registry has 0.18.5; newer builds are on https://cdn.sheetjs.com/).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { extname } from "node:path";
import * as XLSX from "xlsx";

/** One data row of an import file: template column -> value. "" = empty cell. */
export type ImportRow = Readonly<Record<string, string>>;

/** File extension -> SheetJS output format. The uploader accepts .xls and .xlsx. */
const BOOK_TYPE: Readonly<Record<string, XLSX.BookType>> = { ".xlsx": "xlsx", ".xls": "biff8", ".csv": "csv" };

const MIME: Readonly<Record<string, string>> = {
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".xls": "application/vnd.ms-excel",
  ".csv": "text/csv",
};

/** MIME type for testInfo.attach of an import file. */
export const importFileType = (file: string) => MIME[extname(file).toLowerCase()] ?? "application/octet-stream";

function load(file: string): { book: XLSX.WorkBook; sheet: XLSX.WorkSheet; ext: string } {
  const ext = extname(file).toLowerCase();
  if (!BOOK_TYPE[ext]) throw new Error(`Import file ${file}: format "${ext}" is not supported (.xlsx, .xls, .csv).`);
  // Read from a buffer: works the same in CommonJS and ESM (no XLSX.set_fs needed).
  const book = XLSX.read(readFileSync(file));
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet) throw new Error(`Import file ${file} has no sheet.`);
  return { book, sheet, ext };
}

/** Every non-empty row of the sheet as an array of cell values (row 0 = header). */
const rowsOf = (sheet: XLSX.WorkSheet) =>
  XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false, defval: "" });

/** Text of the header row (row 1) of the first sheet, trimmed, empty cells at the end dropped. */
export async function readImportHeaders(file: string): Promise<string[]> {
  const headers = (rowsOf(load(file).sheet)[0] ?? []).map((v) => String(v ?? "").trim());
  while (headers.length && headers[headers.length - 1] === "") headers.pop();
  return headers;
}

/** Number of data rows (rows with a value under the header) in the first sheet. */
export async function countImportRows(file: string): Promise<number> {
  return Math.max(0, rowsOf(load(file).sheet).length - 1);
}

/**
 * Write `rows` under the header of the downloaded `template` and save the result as `out`
 * (same format as the template: keep the extension). Every key of a row must be a template
 * column, so a renamed column fails here with a clear message. A column a row does not give,
 * or gives as "", stays an empty cell. Returns `out`.
 */
export async function fillImportTemplate(template: string, out: string, rows: readonly ImportRow[]): Promise<string> {
  if (extname(template).toLowerCase() !== extname(out).toLowerCase()) {
    throw new Error(`Import file ${out} must keep the format of the template ${template}.`);
  }
  const headers = await readImportHeaders(template);
  const { book, sheet, ext } = load(template);
  rows.forEach((row, i) => {
    const unknown = Object.keys(row).filter((key) => !headers.includes(key));
    if (unknown.length) {
      throw new Error(`Import row ${i + 1}: column(s) ${unknown.join(", ")} not in the template (${headers.join(", ")}).`);
    }
  });
  // null = no cell at all, so a column left "" stays truly empty (not an empty-text cell).
  const data = rows.map((row) => headers.map((h) => (row[h] === undefined || row[h] === "" ? null : row[h])));
  XLSX.utils.sheet_add_aoa(sheet, data, { origin: 1 }); // row index 1 = first row under the header
  writeFileSync(out, XLSX.write(book, { type: "buffer", bookType: BOOK_TYPE[ext] }));
  return out;
}