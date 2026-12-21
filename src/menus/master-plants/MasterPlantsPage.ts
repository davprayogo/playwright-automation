import { expect, type Locator } from "@playwright/test";
import { BasePage, type DetailFieldMap } from "@core/BasePage";
import type { MenuRef } from "@core/AccessPage";
import { deleteConfirmMessage, duplicateRecordMessage } from "@core/constants";
import type { ImportRow } from "@utils/import-file";
import type { MasterPlant, PlantImportRow } from "./master-plant.data";

type PlantField = keyof MasterPlant;

/**
 * Route from the FSD menu path Utility > Master Data > Master Plants (rules 2).
 * NOT checked in the browser yet: check the real URL before the first run, and if it differs,
 * use the real one here and report it to the FSD owner.
 */
const MP_PATH = "/utility/master-data/master-plants";

/** This menu in the burger menu (FSD Section 7.4: Utility > Master Data > Master Plants). */
export const MP_MENU: MenuRef = { group: "Master Data", path: MP_PATH };

/**
 * List column headers, FSD Section 7.5.1 (all Show). The list says "Plant Code" / "Plant Name",
 * the form and the detail view say "Code" / "Name" (confirmed 16 Dec 2026).
 * "Remark" in the list is ASSUMED to match the form label: confirm in the UI.
 */
export const MP_LIST_COLUMNS = ["Plant Code", "Plant Name", "Active", "Remark"] as const;

/** List column that holds the plant Code: used to open, select and match rows. */
const MP_CODE_COLUMN = "Plant Code";

/** Import template columns, FSD FR-90, in template order. */
export const MP_IMPORT_COLUMNS = ["Plant Code", "Plant Name", "Remark"] as const;

/**
 * Field shown as the detail view H6 title. The FSD does not name it: Code (the match key and
 * the first unique field) is ASSUMED. Confirm in the UI; if the H6 shows Name, change only here
 * and in master-plant.tcms.ts (titleLabel).
 */
const DETAIL_TITLE_FIELD = "code" as const;

/** Detail label/value rows, FSD 7.5.2, minus the title field. Active has no text row: checked in the list. */
const DETAIL_LABELS: Record<Exclude<PlantField, typeof DETAIL_TITLE_FIELD>, string> = {
  name: "Name",
  remark: "Remark",
};

const DETAIL_FIELDS: DetailFieldMap<MasterPlant> = {
  titleField: DETAIL_TITLE_FIELD,
  labels: DETAIL_LABELS,
};

/** List values of one row, by list header: text columns as text, Active as a boolean (badge). */
export type MpListValues = Partial<Record<"Plant Code" | "Plant Name" | "Remark", string> & Record<"Active", boolean>>;

/**
 * Master Plants (FSD [LUMINA MES] MOM-0001 - Master Plants).
 * Generic checks use the core standards (AUTOMATION_RULES Section 10): required (inline,
 * STD_MESSAGES.required), duplicate Code / Name (toast, duplicateRecordMessage: FSD FR-30 / FR-40
 * write their own texts and Section 9 the "Duplicate Record" modal: finding), Data Outdated
 * (modal, STD_DIALOGS), Record Deleted (toast, STD_TOASTS), delete confirmation (deleteConfirmMessage).
 * Active is not on the form: a new plant is active; deactivate with BasePage.deactivateFromDetail.
 * Import: the MOM-0029 import of BasePage (Section "Import"); this Page only knows the columns.
 * Menu and button visibility: @core/AccessPage.
 */
export class MasterPlantsPage extends BasePage {
  readonly path = MP_PATH;

  // Rule: {prefix-menu}-{field-name}-input (Master Plants -> "mp"). Wrapper = id without "-input".
  // NOT confirmed with FE yet (rules 4). Active is not on the form: no locator.
  private static readonly FIELD_IDS: Record<PlantField, string> = {
    code: "mp-code",
    name: "mp-name",
    remark: "mp-remark",
  };
  private input = (field: PlantField) =>
    this.page.getByTestId(`${MasterPlantsPage.FIELD_IDS[field]}-input`);
  private inputCode = () => this.input("code");
  private inputName = () => this.input("name");
  private inputRemark = () => this.input("remark");

  /** <td data-col-key> of the list columns checked by cell (rules 8.4). ASSUMED from the field name. */
  protected override readonly listColumnKeys = { Active: "isActive" };

  // ---------- Navigation ----------

  async open() {
    await this.goto(this.path);
    await this.expectTableLoaded();
  }

  /** Open a plant from the list by its Code; checks the H6 title. */
  async openDetail(code: string) {
    await this.open();
    await this.openDetailByColumn(MP_CODE_COLUMN, code);
    await this.expectDetailOpened(code);
  }

  // ---------- Actions ----------

  async create(data: MasterPlant) {
    await this.startCreate(data);
    await this.save(data.code);
  }

  /** Open New and fill the form, without saving. */
  async startCreate(data: Partial<MasterPlant>) {
    await this.openCreatePage();
    await this.fillForm(data);
  }

  /** Fill the form that is already open (New or Edit), without saving. */
  async fill(data: Partial<MasterPlant>) {
    await this.fillForm(data);
  }

  /** Save the open form and confirm; the page of `code` opens. */
  async save(code: string) {
    await this.clickSave();
    await this.confirmDialog("Save");
    await this.expectNoDialog("Duplicate Record");
    await this.expectDetailOpened(code);
  }

  /** Field undefined = not touched, "" = cleared. The list must already be open. */
  async update(code: string, data: Partial<MasterPlant>) {
    await this.startEdit(code, data);
    await this.save(data.code ?? code);
  }

  /** Open the plant, click Edit and fill the form, without saving. The list must already be open. */
  async startEdit(code: string, data: Partial<MasterPlant>) {
    await this.openDetailByColumn(MP_CODE_COLUMN, code);
    await this.expectDetailOpened(code);
    await this.clickEdit();
    await this.fillForm(data);
  }

  /** Click Save on a form that is expected to be refused (confirms only if asked). */
  async trySave() {
    await this.clickSaveConfirmIfAsked();
  }

  /** Delete from the list; the rows must leave the list. Checks "Delete 1 Record?" / "Delete {qty} Records?". */
  async delete(codes: string[]) {
    await this.selectRowsByColumn(MP_CODE_COLUMN, codes);
    await this.clickDelete();
    await this.expectDialogText(deleteConfirmMessage(codes.length));
    await this.confirmDialog("Delete");
    for (const code of codes) await this.expectNotInList(code);
  }

  /** Open the plant, More → Delete, check "Delete 1 Record?", then Cancel: the plant stays. */
  async cancelDeleteFromDetail(code: string) {
    await this.openDetail(code);
    await this.clickDetailDelete();
    await this.expectDialogText(deleteConfirmMessage(1));
    await this.confirmDialog("Cancel");
    await this.open();
    await this.expectInList(code);
  }

  // ---------- Assertions ----------

  /** Field undefined = not checked, "" = empty (UI "-"). Code is checked on the H6 title. */
  async expectDetail(expected: Partial<MasterPlant>) {
    await this.expectDetailFields(expected, DETAIL_FIELDS);
  }

  async expectInList(code: string) {
    await this.expectRowInList(code);
  }

  async expectNotInList(code: string) {
    await this.expectRowNotInList(code);
  }

  /**
   * Rows with this Code (exact, case-sensitive) in the list, WITHOUT asserting. Opens the list.
   * For "nothing may be saved" checks: a plant saved by mistake (an app bug) must be handed to
   * cleanup before the test fails, or it stays in Lumina (spec helper expectNothingSaved).
   */
  async countInList(code: string): Promise<number> {
    await this.open();
    return this.rowByCells(code).count();
  }

  /** The row of `code` shows these list values (text, or a boolean for Active). */
  async expectRow(code: string, values: MpListValues) {
    await this.expectListValues(code, values);
  }

  /** The same inline error shows under each field. */
  async expectFieldErrors(fields: PlantField[], message: string) {
    for (const field of fields) await this.expectFieldError(MasterPlantsPage.FIELD_IDS[field], message);
  }

  /**
   * Duplicate toast for one unique field (FR-30 Code, FR-40 Name). `values`: the accepted spellings
   * of the value in the text (typed and existing) until the UI confirms which one it shows.
   * Call it right after the save, then take the evidence screenshot (rules 10.2).
   */
  async expectDuplicateToast(field: "Code" | "Name", values: readonly string[]) {
    await this.expectToast(duplicateRecordMessage([[field, values]]));
  }

  /** Text values on the open form (New or Edit). Field undefined = not checked. */
  async expectFormValues(expected: Partial<MasterPlant>) {
    for (const [field, value] of Object.entries(expected) as [PlantField, string | undefined][]) {
      if (value !== undefined) await expect(this.input(field)).toHaveValue(value);
    }
  }

  // ---------- Import (FR-90 to FR-140) ----------

  /** One plant as a row of the import template (column -> value). */
  static importRow(row: PlantImportRow): ImportRow {
    return { "Plant Code": row.code, "Plant Name": row.name, Remark: row.remark ?? "" };
  }

  /**
   * Import Status of a row whose Plant Name another plant in LUMINA already has (case ignored).
   * Confirmed 16 Dec 2026: the FSD FR-40 text, not the MOM-0029 FR-480 text. Exact (anchored).
   * A Plant Code that already exists is not an error: the row updates that plant (FR-110).
   * A duplicate INSIDE the file has its own text: importDuplicateInFileMessage (@core/constants).
   */
  static readonly IMPORT_NAME_EXISTS = /^\s*The name already exists\. Please use a different name\.\s*$/;

  // ---------- Helpers ----------

  private async fillForm(data: Partial<MasterPlant>) {
    const text: [() => Locator, string | undefined][] = [
      [this.inputCode, data.code],
      [this.inputName, data.name],
      [this.inputRemark, data.remark],
    ];
    for (const [input, value] of text) {
      if (value !== undefined) await input().fill(value);
    }
  }
}