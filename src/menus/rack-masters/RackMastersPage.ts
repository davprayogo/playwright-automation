import { expect } from "@playwright/test";
import { BasePage, type DetailFieldMap } from "@core/BasePage";
import { deleteConfirmMessage, escapeRegExp } from "@core/constants";
import type { RackMaster } from "./rack-master.data";

/** Columns shown by default — FSD MOM-95 Section 7.5.1, List View. */
export const RM_LIST_COLUMNS = [
  "Area",
  "Storage Location",
  "Name",
  "Description",
  "Remark",
  "Active",
] as const;

export type RmListColumn = (typeof RM_LIST_COLUMNS)[number];

/** Expected list cells: text columns take a string, Active takes a boolean (badge). */
export type RmListValues = Partial<
  Record<Exclude<RmListColumn, "Active">, string> & Record<"Active", boolean>
>;

/** Maximum length of each text field (FSD MOM-95 Section 7.5.2). */
export const RM_MAX_LENGTH = {
  name: 100,
  description: 255,
  remark: 255,
} as const;

/** MOM-95 messages that are not MOM-0029 standard texts (FSD Section 7.3 / 8.3). */
export const RM_MESSAGES = {
  saveFailed:
    "The change could not be saved. Please try again or contact IT support.",
} as const;
// List / rack page load failed (FR-10, FR-20): standard text, BasePage.expectLoadFailed().

/** Text option of the Storage Location combobox (confirmed by QA): "{Storage Location} - {Area}". */
export const storageLocationOption = (storageLocation: string, area: string) =>
  `${storageLocation} - ${area}`;

/** What the detail view shows as text: the rack fields + Area of its storage location. */
export type RackDetail = RackMaster & { area?: string };

/**
 * Field shown as the detail view H6 title — it has no label/value row.
 * FSD MOM-95 does not name the title field: Name is assumed. Confirm with FE (rules 9.1).
 */
const DETAIL_TITLE_FIELD = "name" as const;

/** Detail view label/value rows — FSD MOM-95 Section 7.5.2, minus the title field. */
const DETAIL_LABELS: Record<
  Exclude<keyof RackDetail, typeof DETAIL_TITLE_FIELD>,
  string
> = {
  storageLocation: "Storage Location",
  area: "Area",
  description: "Description",
  remark: "Remark",
};

const DETAIL_FIELDS: DetailFieldMap<RackDetail> = {
  titleField: DETAIL_TITLE_FIELD,
  labels: DETAIL_LABELS,
};

type FormField = keyof RackMaster;

export class RackMastersPage extends BasePage {
  /**
   * Route from the FSD menu path (rules 2). NOT checked in the browser yet: Production Line
   * Masters uses ".../production-lines", so this menu may be ".../racks". Check before the first run.
   */
  readonly path = "/master-data/plant-structures/rack-masters";

  // Test ids follow the pattern seen on Production Lines: {prefix}-{data model field, kebab-case}-input.
  // Prefix "rm" (Rack Masters) is assumed, not confirmed with FE. The field wrapper has the id
  // without "-input"; inline errors show inside it. Area and Active are read only: no input.
  private static readonly FIELD_IDS: Record<FormField, string> = {
    storageLocation: "rk-storage-location",
    name: "rk-name",
    description: "rk-description",
    remark: "rk-remark",
  };
  private input = (field: FormField) =>
    this.page.getByTestId(`${RackMastersPage.FIELD_IDS[field]}-input`);
  private inputStorageLocation = () => this.input("storageLocation");
  private inputName = () => this.input("name");
  private inputDescription = () => this.input("description");
  private inputRemark = () => this.input("remark");

  /** <td data-col-key> of the Active column (same key as Production Lines, not confirmed here). */
  protected override readonly listColumnKeys = { Active: "isActive" };

  // ---------- Navigation ----------

  async open() {
    await this.goto(this.path);
    await this.expectTableLoaded();
  }

  /**
   * Open a rack from the list. Rack names repeat across storage locations (FR-40):
   * give `storageLocation` (the list cell text) when the name is not unique in the list.
   */
  async openDetail(name: string, storageLocation?: string) {
    await this.open();
    await this.openRow(name, storageLocation);
    await this.expectDetailOpened(name);
  }

  // ---------- Actions ----------

  async create(data: RackMaster) {
    await this.startCreate(data);
    await this.saveForm(data.name);
  }

  /** Open New and fill the form, without saving. typeText: type the text key by key. */
  async startCreate(
    data: Partial<RackMaster>,
    opts: { typeText?: boolean } = {},
  ) {
    await this.openCreatePage();
    await this.fillForm(data, opts);
  }

  /** Fill the form that is already open (New, or Edit after clickEdit), without saving. */
  async fill(data: Partial<RackMaster>) {
    await this.fillForm(data);
  }

  /** Save the open form (New or Edit), confirm, and wait for the rack page of `name`. */
  async saveForm(name: string) {
    await this.clickSave();
    await this.confirmDialog("Save");
    await this.expectDetailOpened(name.trim());
  }

  /** Click Save on a form that is expected to be refused (confirms only if asked). */
  async trySave() {
    await this.clickSaveConfirmIfAsked();
  }

  /** Open the rack, click Edit and fill the form, without saving. The list must be open. */
  async startEdit(
    name: string,
    storageLocation: string | undefined,
    data: Partial<RackMaster>,
  ) {
    await this.openRow(name, storageLocation);
    await this.expectDetailOpened(name);
    await this.clickEdit();
    await this.fillForm(data);
  }

  /** Field undefined = not touched. The list must be open. */
  async update(
    name: string,
    storageLocation: string | undefined,
    data: Partial<RackMaster>,
  ) {
    await this.startEdit(name, storageLocation, data);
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

  /** Delete from the list (FR-100): the rows must leave the list. */
  async delete(names: string[]) {
    await this.tryDelete(names);
    for (const name of names) await this.expectNotInList(name);
  }

  /** Open the rack, click More → Delete, check "Delete 1 Record?" and click Delete. */
  async tryDeleteFromDetail(name: string, storageLocation?: string) {
    await this.openDetail(name, storageLocation);
    await this.clickDetailDelete();
    await this.expectDialogText(deleteConfirmMessage(1));
    await this.confirmDialog("Delete");
  }

  /** Delete from the rack page (FR-100): the rack must leave the list. */
  async deleteFromDetail(name: string, storageLocation?: string) {
    await this.tryDeleteFromDetail(name, storageLocation);
    await this.open();
    await this.expectNotInList(name, storageLocation);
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

  /** Field undefined = not checked, "" = empty (UI "-"). Name is checked on the H6 title. */
  async expectDetail(expected: Partial<RackDetail>) {
    await this.expectDetailFields(expected, DETAIL_FIELDS);
  }

  /** Exactly one row with this name (and storage location, when given). */
  async expectInList(name: string, storageLocation?: string) {
    await this.expectRowInList(...this.rowCells(name, storageLocation));
  }

  async expectNotInList(name: string, storageLocation?: string) {
    await this.expectRowNotInList(...this.rowCells(name, storageLocation));
  }

  /** The row of `name` (unique in the list) shows each value in its column (FSD 7.5.1). */
  async expectRack(name: string, values: RmListValues) {
    await this.expectListValues(name, values);
  }

  /** The same inline error shows under each field. */
  async expectFieldErrors(fields: FormField[], message: string) {
    for (const field of fields) {
      await this.expectFieldError(RackMastersPage.FIELD_IDS[field], message);
    }
  }

  /** One inline error per field, each with its own text. */
  async expectFieldErrorsEach(errors: Partial<Record<FormField, string>>) {
    for (const [field, message] of Object.entries(errors) as [
      FormField,
      string | undefined,
    ][]) {
      if (message !== undefined)
        await this.expectFieldError(RackMastersPage.FIELD_IDS[field], message);
    }
  }

  /** Text values on the open form. */
  async expectFormValues(
    expected: Partial<Pick<RackMaster, "name" | "description" | "remark">>,
  ) {
    for (const [input, value] of this.textMap(expected)) {
      if (value !== undefined) await expect(input()).toHaveValue(value);
    }
  }

  /**
   * On the open form, typing `search` in Storage Location offers each of `shown` (full option
   * text) and no option that holds `hidden` (FR-50). hidden undefined = not checked.
   */
  async expectStorageLocationOptions(
    search: string,
    shown: string[],
    hidden?: string,
  ) {
    const input = this.inputStorageLocation();
    await input.click();
    await input.fill(search);
    for (const option of shown) {
      await expect(
        this.page.getByRole("option", { name: option, exact: true }),
      ).toBeVisible();
    }
    await input.press("Escape");
    if (hidden === undefined) return;
    // The option text is "{name} - {area}", so an exact-name check would always pass:
    // look for any option that holds the name.
    await input.click();
    await input.fill(hidden);
    await this.page.waitForLoadState("networkidle");
    await expect(
      this.page
        .getByRole("option")
        .filter({ hasText: new RegExp(escapeRegExp(hidden)) }),
    ).toHaveCount(0);
    await input.press("Escape");
  }

  // ---------- Helpers ----------

  private rowCells(name: string, storageLocation?: string): string[] {
    return storageLocation ? [name, storageLocation] : [name];
  }

  /** Click the rack row; with `storageLocation`, the row that also has that cell. */
  private async openRow(name: string, storageLocation?: string) {
    if (!storageLocation) {
      await this.openDetailByColumn("Name", name);
      return;
    }
    const row = this.rowByCells(name, storageLocation);
    await expect(row).toHaveCount(1);
    await row.click();
  }

  private textMap(data: Partial<RackMaster>) {
    return [
      [this.inputName, data.name],
      [this.inputDescription, data.description],
      [this.inputRemark, data.remark],
    ] as const;
  }

  /**
   * Pick a storage location. `value` = full option text "{name} - {area}", or the name only:
   * then the one option that starts with "{name} - " is taken. Two storage locations with that
   * name (in two areas) cannot be told apart by name: give the full option text.
   */
  private async selectStorageLocation(value: string) {
    const input = this.inputStorageLocation();
    const full = value.includes(" - ");
    const name = full ? value.split(" - ")[0] : value;
    await input.click();
    await input.fill(name);
    const pattern = full
      ? new RegExp(`^\\s*${escapeRegExp(value)}\\s*$`)
      : new RegExp(`^\\s*${escapeRegExp(name)}\\s+-\\s+`);
    const option = this.page.getByRole("option").filter({ hasText: pattern });
    await expect(option.first()).toBeVisible();
    const count = await option.count();
    if (count !== 1) {
      throw new Error(
        `Storage Location "${value}": ${count} options match. Give the full option text "{name} - {area}".`,
      );
    }
    await option.click();
    await expect(input).toHaveValue(new RegExp(escapeRegExp(name)));
  }

  /** Field undefined = not touched. The combobox cannot be cleared yet (no BasePage function). */
  private async fillForm(
    data: Partial<RackMaster>,
    opts: { typeText?: boolean } = {},
  ) {
    if (data.storageLocation !== undefined) {
      if (data.storageLocation.trim() === "") {
        throw new Error(
          "Clearing a combobox is not automated yet: add a BasePage function first.",
        );
      }
      await this.selectStorageLocation(data.storageLocation);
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
  }
}
