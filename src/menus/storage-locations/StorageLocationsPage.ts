import { expect } from "@playwright/test";
import { BasePage, type DetailFieldMap } from "@core/BasePage";
import { deleteConfirmMessage } from "@core/constants";
import type { StorageLocation } from "./storage-location.data";

/** Columns shown by default — FSD MOM-113 Section 7.5.1, List View. */
export const SL_LIST_COLUMNS = [
  "Area",
  "Name",
  "SAP Reference",
  "SAP Status",
  "Bin Managed",
  "Description",
  "Remark",
  "Active",
] as const;

export type SlListColumn = (typeof SL_LIST_COLUMNS)[number];

/** Yes/No list columns: an icon (Bin Managed) or the Active badge. */
type SlBooleanColumn = "Bin Managed" | "Active";

/** Expected list cells: text columns take a string, Yes/No columns take a boolean. */
export type SlListValues = Partial<
  Record<Exclude<SlListColumn, SlBooleanColumn>, string> & Record<SlBooleanColumn, boolean>
>;

/** Maximum length of each text field (FSD MOM-113 Section 7.5.2). */
export const SL_MAX_LENGTH = {
  name: 100,
  sapReference: 100,
  sapStatus: 25,
  description: 255,
  remark: 255,
} as const;

/** MOM-113 messages that are not MOM-0029 standard texts (FSD Section 7.3 / 8.3). */
export const SL_MESSAGES = {
  saveFailed: "The change could not be saved. Please try again or contact IT support.",
  /** FR-90 / Section 8.3 check 6. Place on the page (inline, toast, modal) not in the FSD. */
  binManagedLocked: (name: string) =>
    `Bin Managed of storage location ${name} cannot be changed because it has active bins.`,
} as const;
// List / storage location page load failed (FR-10, FR-20): standard text, BasePage.expectLoadFailed().

type TextField = Exclude<keyof StorageLocation, "binManaged">;

/**
 * Field shown as the detail view H6 title — it has no label/value row.
 * FSD MOM-113 does not name the title field: Name is assumed. Confirm with FE (rules 9.1).
 */
const DETAIL_TITLE_FIELD = "name" as const;

/** Detail view label/value rows — FSD MOM-113 Section 7.5.2, minus the title field and Bin Managed (Yes/No). */
const DETAIL_LABELS: Record<Exclude<TextField, typeof DETAIL_TITLE_FIELD>, string> = {
  area: "Area",
  sapReference: "SAP Reference",
  sapStatus: "SAP Status",
  description: "Description",
  remark: "Remark",
};

const DETAIL_FIELDS: DetailFieldMap<Pick<StorageLocation, TextField>> = {
  titleField: DETAIL_TITLE_FIELD,
  labels: DETAIL_LABELS,
};

export class StorageLocationsPage extends BasePage {
  /** Route from the FSD menu path (rules 2). Check it in the browser before the first run. */
  readonly path = "/master-data/plant-structures/storage-locations";

  // Test ids: {prefix}-{field, kebab-case}-input. A field that selects a record of another menu
  // drops the "-id" of its data model column (AUTOMATION_RULES 4): area_master_id -> "sl-area-master".
  // Prefix "sl" is assumed, not confirmed with FE. The field wrapper has the id without "-input";
  // inline errors show inside it. Active is read only: no input locator.
  private static readonly FIELD_IDS: Record<TextField, string> = {
    area: "sl-area-master",
    name: "sl-name",
    sapReference: "sl-sap-reference",
    sapStatus: "sl-sap-status",
    description: "am-description",
    remark: "am-remark",
  };
  private input = (field: TextField) =>
    this.page.getByTestId(`${StorageLocationsPage.FIELD_IDS[field]}-input`);
  private inputArea = () => this.input("area");
  private inputName = () => this.input("name");
  private inputSapReference = () => this.input("sapReference");
  private inputSapStatus = () => this.input("sapStatus");
  private inputDescription = () => this.input("description");
  private inputRemark = () => this.input("remark");
  /** Toggle field id (see BasePage.setToggle). Assumed from the data model field is_bin_managed. */
  private readonly toggleBinManaged = "sl-is-bin-managed";

  /** <td data-col-key> of the Yes/No list columns (same pattern as Production Lines, not confirmed here). */
  protected override readonly listColumnKeys = {
    "Bin Managed": "isBinManaged",
    Active: "isActive",
  };

  // ---------- Navigation ----------

  async open() {
    await this.goto(this.path);
    await this.expectTableLoaded();
  }

  /**
   * Open a storage location from the list. Names repeat across areas (FR-40):
   * give `area` (the list cell text) when the name is not unique in the list.
   */
  async openDetail(name: string, area?: string) {
    await this.open();
    await this.openRow(name, area);
    await this.expectDetailOpened(name);
  }

  // ---------- Actions ----------

  async create(data: StorageLocation) {
    await this.startCreate(data);
    await this.saveForm(data.name);
  }

  /** Open New and fill the form, without saving. typeText: type the text key by key. */
  async startCreate(data: Partial<StorageLocation>, opts: { typeText?: boolean } = {}) {
    await this.openCreatePage();
    await this.fillForm(data, opts);
  }

  /** Fill the form that is already open (New, or Edit after clickEdit), without saving. */
  async fill(data: Partial<StorageLocation>) {
    await this.fillForm(data);
  }

  /** Save the open form (New or Edit), confirm, and wait for the page of `name` (trimmed). */
  async saveForm(name: string) {
    await this.clickSave();
    await this.confirmDialog("Save");
    await this.expectDetailOpened(name.trim());
  }

  /** Click Save on a form that is expected to be refused (confirms only if asked). */
  async trySave() {
    await this.clickSaveConfirmIfAsked();
  }

  /** Open the storage location, click Edit and fill the form, without saving. The list must be open. */
  async startEdit(name: string, area: string | undefined, data: Partial<StorageLocation>) {
    await this.openRow(name, area);
    await this.expectDetailOpened(name);
    await this.clickEdit();
    await this.fillForm(data);
  }

  /**
   * Update (FR-80). Field undefined = not touched. The list must be open (call open()).
   * `area`: list cell, when the name is not unique in the list. Used by MOM-95 TC-006 too.
   */
  async update(name: string, data: Partial<StorageLocation>, area?: string) {
    await this.startEdit(name, area, data);
    await this.saveForm(data.name ?? name);
  }

  /**
   * Tick the rows on the open list, click More → Delete, check the standard confirmation
   * "Delete 1 Record?" / "Delete {qty} Records?" and click Delete. The caller asserts the result.
   * Names must be unique in the list.
   */
  async tryDelete(names: string[]) {
    await this.selectRowsByColumn("Name", names);
    await this.clickDelete();
    await this.expectDialogText(deleteConfirmMessage(names.length));
    await this.confirmDialog("Delete");
  }

  /** Delete from the list (FR-110): the rows must leave the list. */
  async delete(names: string[]) {
    await this.tryDelete(names);
    for (const name of names) await this.expectNotInList(name);
  }

  /** Open the storage location, click More → Delete, check "Delete 1 Record?" and click Delete. */
  async tryDeleteFromDetail(name: string, area?: string) {
    await this.openDetail(name, area);
    await this.clickDetailDelete();
    await this.expectDialogText(deleteConfirmMessage(1));
    await this.confirmDialog("Delete");
  }

  /** Delete from the storage location page (FR-110): it must leave the list. */
  async deleteFromDetail(name: string, area?: string) {
    await this.tryDeleteFromDetail(name, area);
    await this.open();
    await this.expectNotInList(name, area);
  }

  /** Select rows, click Delete, then cancel the confirmation. */
  async cancelDelete(names: string[]) {
    await this.selectRowsByColumn("Name", names);
    await this.clickDelete();
    await this.expectDialogText(deleteConfirmMessage(names.length));
    await this.confirmDialog("Cancel");
    for (const name of names) await this.expectInList(name);
  }

  // ---------- Assertions ----------

  /**
   * On the open New / Edit form, typing `area` in Area offers it (offered) or not
   * (inactive areas are not offered, MOM-98 FR-70 / MOM-113 FR-50).
   */
  async expectAreaOffered(area: string, offered: boolean) {
    if (offered) await this.expectOption(this.inputArea, area);
    else await this.expectNoOption(this.inputArea, area);
  }

  /**
   * Field undefined = not checked, "" = empty (UI "-"). Name is checked on the H6 title.
   * Bin Managed in `expected` is ignored here (not text on the detail view): use expectSavedBinManaged.
   */
  async expectDetail(expected: Partial<StorageLocation>) {
    const { binManaged: _binManaged, ...text } = expected;
    await this.expectDetailFields(text, DETAIL_FIELDS);
  }

  /** Exactly one row with this name (and area, when given). */
  async expectInList(name: string, area?: string) {
    await this.expectRowInList(...this.rowCells(name, area));
  }

  async expectNotInList(name: string, area?: string) {
    await this.expectRowNotInList(...this.rowCells(name, area));
  }

  /** The row of `name` (unique in the list) shows each value in its column (FSD 7.5.1). */
  async expectStorageLocation(name: string, values: SlListValues) {
    await this.expectListValues(name, values);
  }

  /** Bin Managed on the open form (New or Edit). Not shown as text on the detail view. */
  async expectFormBinManaged(on: boolean) {
    await this.expectToggle(this.toggleBinManaged, on);
  }

  /** Saved Bin Managed: open the storage location, click Edit and read the toggle. Leaves Edit open. */
  async expectSavedBinManaged(name: string, on: boolean, area?: string) {
    await this.openDetail(name, area);
    await this.clickEdit();
    await this.expectFormBinManaged(on);
  }

  /** The same inline error shows under each field. */
  async expectFieldErrors(fields: TextField[], message: string) {
    for (const field of fields) {
      await this.expectFieldError(StorageLocationsPage.FIELD_IDS[field], message);
    }
  }

  /** One inline error per field, each with its own text. */
  async expectFieldErrorsEach(errors: Partial<Record<TextField, string>>) {
    for (const [field, message] of Object.entries(errors) as [TextField, string | undefined][]) {
      if (message !== undefined) {
        await this.expectFieldError(StorageLocationsPage.FIELD_IDS[field], message);
      }
    }
  }

  /** Text values on the open form. */
  async expectFormValues(expected: Partial<Pick<StorageLocation, Exclude<TextField, "area">>>) {
    for (const [input, value] of this.textMap(expected)) {
      if (value !== undefined) await expect(input()).toHaveValue(value);
    }
  }

  // ---------- Helpers ----------

  private rowCells(name: string, area?: string): string[] {
    return area ? [name, area] : [name];
  }

  /** Click the row; with `area`, the row that also has that cell. */
  private async openRow(name: string, area?: string) {
    if (!area) {
      await this.openDetailByColumn("Name", name);
      return;
    }
    const row = this.rowByCells(name, area);
    await expect(row).toHaveCount(1);
    await row.click();
  }

  private textMap(data: Partial<StorageLocation>) {
    return [
      [this.inputName, data.name],
      [this.inputSapReference, data.sapReference],
      [this.inputSapStatus, data.sapStatus],
      [this.inputDescription, data.description],
      [this.inputRemark, data.remark],
    ] as const;
  }

  /** Field undefined = not touched. The Area combobox cannot be cleared yet (no BasePage function). */
  private async fillForm(data: Partial<StorageLocation>, opts: { typeText?: boolean } = {}) {
    if (data.area !== undefined) {
      if (data.area.trim() === "") {
        throw new Error("Clearing a combobox is not automated yet: add a BasePage function first.");
      }
      await this.selectOptions(this.inputArea, data.area);
    }
    for (const [input, value] of this.textMap(data)) {
      if (value === undefined) continue;
      if (opts.typeText) {
        await input().clear();
        await input().pressSequentially(value);
      } else {
        await input().fill(value);
      }
    }
    if (data.binManaged !== undefined) {
      await this.setToggle(this.toggleBinManaged, data.binManaged);
    }
  }
}