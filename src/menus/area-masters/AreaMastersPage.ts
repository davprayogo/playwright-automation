import { expect } from "@playwright/test";
import { BasePage, type DetailFieldMap } from "@core/BasePage";
import type { MenuRef } from "@core/AccessPage";
import { deleteConfirmMessage, duplicateRecordMessage } from "@core/constants";
import type { AreaMaster } from "./area-master.data";

type AreaField = keyof AreaMaster;

/** List column used to pick rows: Name, or Factory when the same name is in several factories. */
export type AreaRowKey = "Name" | "Factory";

/** Maximum length of each text field (FSD MOM-98 Section 7.5.2). */
export const AM_MAX_LENGTH: Record<AreaField, number> = {
  factory: 10,
  name: 100,
  floor: 50,
  division: 100,
  description: 255,
  remark: 255,
};

const AM_PATH = "/master-data/plant-structures/area-masters";

/** This menu in the burger menu (FSD Section 7.4: Master Data > Plant Structures > Area Masters). */
export const AM_MENU: MenuRef = { group: "Plant Structures", path: AM_PATH };

/** Field shown as the detail view H6 title — it has no label/value row. */
const DETAIL_TITLE_FIELD = "name" as const;

/**
 * Detail view label/value rows — field names from FSD MOM-98 Section 7.5.2,
 * minus the title field (shown only as H6).
 */
const DETAIL_LABELS: Record<
  Exclude<AreaField, typeof DETAIL_TITLE_FIELD>,
  string
> = {
  factory: "Factory",
  floor: "Floor",
  division: "Division",
  description: "Description",
  remark: "Remark",
};

const DETAIL_FIELDS: DetailFieldMap<AreaMaster> = {
  titleField: DETAIL_TITLE_FIELD,
  labels: DETAIL_LABELS,
};

/**
 * MOM-98 messages that are not standard Lumina texts (FSD Section 7.3 / 8.3).
 * Generic checks use the core standards instead (AUTOMATION_RULES Section 10):
 * required and max length (inline, STD_MESSAGES / maxLengthMessage), duplicate Factory + Name
 * (toast, duplicateRecordMessage), delete of an area in use (toast, STD_MESSAGES.deleteInUse on
 * the area page, STD_MESSAGES.deleteInUseList on the list), Data Outdated / Record Deleted
 * (modal, STD_DIALOGS), delete confirmation (deleteConfirmMessage — replaces the FR-80
 * "Delete {N} areas?" / "Delete area {Name}?" texts), list / area page load failed
 * (BasePage.expectLoadFailed — replaces the FR-10 / FR-20 texts).
 * Menu and button visibility (authorization): @core/AccessPage, not this Page.
 */
export const AM_MESSAGES = {
  /** FR-30, FR-60, FR-80, Section 8.3 check 8. Place on the page not in the FSD (rules 10.3). */
  saveFailed:
    "The change could not be saved. Please try again or contact IT support.",
} as const;

export class AreaMastersPage extends BasePage {
  readonly path = AM_PATH;

  // Rule: {prefix-menu}-{field-name}-input  (Area Masters -> "am").
  // The field wrapper has the id without "-input"; inline errors show inside it
  // (BasePage.fieldError). Active is read only: no input locator.
  private static readonly FIELD_IDS: Record<AreaField, string> = {
    factory: "am-factory",
    name: "am-name",
    floor: "am-floor",
    division: "am-division",
    description: "am-description",
    remark: "am-remark",
  };
  private input = (field: AreaField) =>
    this.page.getByTestId(`${AreaMastersPage.FIELD_IDS[field]}-input`);
  private inputFactory = () => this.input("factory");
  private inputName = () => this.input("name");
  private inputFloor = () => this.input("floor");
  private inputDivision = () => this.input("division");
  private inputDescription = () => this.input("description");
  private inputRemark = () => this.input("remark");

  /** <td data-col-key> of the list columns checked by cell (AUTOMATION_RULES 8.4). Assumed from the field name. */
  protected override readonly listColumnKeys = { Active: "isActive" };

  // ---------- Navigation ----------

  async open() {
    await this.goto(this.path);
    await this.expectTableLoaded();
  }

  async openDetail(name: string) {
    await this.open();
    await this.openDetailByColumn("Name", name);
    await this.expectDetailOpened(name);
  }

  // ---------- Actions ----------

  async create(data: AreaMaster) {
    await this.startCreate(data);
    await this.clickSave();
    await this.confirmDialog("Save");
    await this.expectDetailOpened(data.name);
  }

  /**
   * Open New and fill the form, without saving.
   * typeText: type key by key, as a user does (used for the max length cases).
   */
  async startCreate(data: Partial<AreaMaster>, opts: { typeText?: boolean } = {}) {
    await this.openCreatePage();
    await this.fillForm(data, opts);
  }

  /** Fill the form that is already open (New, or Edit after startEdit / clickEdit), without saving. */
  async fill(data: Partial<AreaMaster>) {
    await this.fillForm(data);
  }

  /** Save the open form (New or Edit) and confirm; the area page of `name` opens. */
  async save(name: string) {
    await this.clickSave();
    await this.confirmDialog("Save");
    await this.expectNoDialog("Duplicate Record");
    await this.expectDetailOpened(name);
  }

  /**
   * Field undefined = not touched, "" = cleared.
   * The list must already be open (call open() first).
   */
  async update(oldName: string, data: Partial<AreaMaster>) {
    await this.openDetailByColumn("Name", oldName);
    await this.clickEdit();
    await this.fillForm(data);
    await this.clickSave();
    await this.confirmDialog("Save");
    await this.expectNoDialog("Duplicate Record");
    await this.expectDetailOpened(data.name ?? oldName);
  }

  /**
   * Open the area, click Edit and fill the form, without saving.
   * byFactory: open the row by its Factory instead of its Name, when the same name
   * exists in several factories (the factory must hold only this area).
   * The list must already be open (call open() first).
   */
  async startEdit(
    name: string,
    data: Partial<AreaMaster>,
    opts: { byFactory?: string } = {},
  ) {
    if (opts.byFactory) await this.openDetailByColumn("Factory", opts.byFactory);
    else await this.openDetailByColumn("Name", name);
    await this.expectDetailOpened(name);
    await this.clickEdit();
    await this.fillForm(data);
  }

  /** Click Save on a form that is expected to be refused (confirms only if asked). */
  async trySave() {
    await this.clickSaveConfirmIfAsked();
  }

  /**
   * Delete from the list: the rows must leave the list.
   * by: the column the values belong to ("Factory" when the same name is in several factories).
   * Checks the standard confirmation "Delete 1 Record?" / "Delete {qty} Records?".
   */
  async delete(values: string[], by: AreaRowKey = "Name") {
    await this.tryDelete(values, by);
    for (const value of values) await this.expectRowNotInList(value);
  }

  /**
   * Delete from the list when the result is checked by the caller (refused, failed):
   * tick, More → Delete, check the confirmation, confirm. No check that the rows are gone.
   */
  async tryDelete(values: string[], by: AreaRowKey = "Name") {
    await this.selectRowsByColumn(by, values);
    await this.clickDelete();
    await this.expectDialogText(deleteConfirmMessage(values.length));
    await this.confirmDialog("Delete");
  }

  /**
   * Delete from the area page when the result is checked by the caller (refused):
   * open the area, More → Delete, check "Delete 1 Record?", confirm.
   */
  async tryDeleteFromDetail(name: string) {
    await this.openDetail(name);
    await this.clickDetailDelete();
    await this.expectDialogText(deleteConfirmMessage(1));
    await this.confirmDialog("Delete");
  }

  /** Delete from the area page (FR-80): More → Delete → confirm "Delete 1 Record?". */
  async deleteFromDetail(name: string) {
    await this.tryDeleteFromDetail(name);
    await this.open();
    await this.expectNotInList(name);
  }

  /** Tick rows, click Delete, check the confirmation, then cancel it: the rows stay. */
  async cancelDelete(values: string[], by: AreaRowKey = "Name") {
    await this.selectRowsByColumn(by, values);
    await this.clickDelete();
    await this.expectDialogText(deleteConfirmMessage(values.length));
    await this.confirmDialog("Cancel");
    for (const value of values) await this.expectRowInList(value);
  }

  // ---------- Assertions (menu-specific wrappers over BasePage) ----------

  /** Field undefined = not checked, "" = empty (UI "-"). Name is checked on the H6 title. */
  async expectDetail(expected: Partial<AreaMaster>) {
    await this.expectDetailFields(expected, DETAIL_FIELDS);
  }

  async expectInList(name: string, factory?: string) {
    await this.expectRowInList(...this.rowCells(name, factory));
  }

  async expectNotInList(name: string, factory?: string) {
    await this.expectRowNotInList(...this.rowCells(name, factory));
  }

  /** The same inline error shows under each field. */
  async expectFieldErrors(fields: AreaField[], message: string) {
    for (const field of fields) {
      await this.expectFieldError(AreaMastersPage.FIELD_IDS[field], message);
    }
  }

  /** One inline error per field, each with its own text (e.g. the max length messages). */
  async expectFieldErrorsEach(errors: Partial<Record<AreaField, string>>) {
    for (const [field, message] of Object.entries(errors) as [AreaField, string | undefined][]) {
      if (message !== undefined) {
        await this.expectFieldError(AreaMastersPage.FIELD_IDS[field], message);
      }
    }
  }

  /**
   * Duplicate toast for the unique key Factory + Name (FR-40), in that order.
   * FR-40: {Factory} and {Name} show the trimmed values the user entered.
   * Call it right after the save, then take the evidence screenshot (rules 10.2).
   */
  async expectDuplicateToast(factory: string, name: string) {
    await this.expectToast(
      duplicateRecordMessage([
        ["Factory", factory],
        ["Name", name],
      ]),
    );
  }

  /**
   * The row of `name` (unique in the list) shows these list values: text for text
   * columns, a boolean for Active (badge).
   */
  async expectRow(
    name: string,
    values: Partial<Record<"Factory" | "Name" | "Floor" | "Division" | "Description" | "Remark", string> & { Active: boolean }>,
  ) {
    await this.expectListValues(name, values);
  }

  /** Values on the open form (New or Edit). Field undefined = not checked. */
  async expectFormValues(expected: Partial<AreaMaster>) {
    for (const [input, value] of this.fieldMap(expected)) {
      if (value !== undefined) await expect(input()).toHaveValue(value);
    }
  }

  // ---------- Helpers ----------

  private rowCells(name: string, factory?: string) {
    return factory ? [name, factory] : [name];
  }

  private fieldMap(data: Partial<AreaMaster>) {
    return [
      [this.inputFactory, data.factory],
      [this.inputName, data.name],
      [this.inputFloor, data.floor],
      [this.inputDivision, data.division],
      [this.inputDescription, data.description],
      [this.inputRemark, data.remark],
    ] as const;
  }

  private async fillForm(data: Partial<AreaMaster>, opts: { typeText?: boolean } = {}) {
    for (const [input, value] of this.fieldMap(data)) {
      if (value === undefined) continue;
      if (opts.typeText) {
        await input().clear();
        await input().pressSequentially(value);
      } else {
        await input().fill(value);
      }
    }
  }
}