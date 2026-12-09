import { expect } from "@playwright/test";
import { BasePage, type DetailFieldMap } from "@core/BasePage";
import { deleteConfirmMessage, escapeRegExp } from "@core/constants";
import { DIGI_TAG_TEMPLATES, type DigiTagMaster } from "./digi-tag-master.data";

/**
 * Columns of the list as shown in the UI (checked 09 Dec 2026).
 * FSD MOM-189 Section 7.5 also lists "Equipment Digi Tag Template", but the UI does not show
 * that column: finding for the FSD owner (AUTOMATION_RULES 3). Follow the UI here.
 */
export const DTM_LIST_COLUMNS = [
  "Shelf ID",
  "Name",
  "Area",
  "Description",
  "Remark",
  "Active",
] as const;

export type DtmListColumn = (typeof DTM_LIST_COLUMNS)[number];

/** Expected list cells: text columns take a string, Active takes a boolean (badge). */
export type DtmListValues = Partial<
  Record<Exclude<DtmListColumn, "Active">, string> & Record<"Active", boolean>
>;

/** Maximum length of each text field (FSD MOM-189 Section 7.5, Detail View). */
export const DTM_MAX_LENGTH = {
  shelfId: 50,
  name: 100,
  description: 255,
  remark: 255,
} as const;

/** MOM-189 messages that are not MOM-0029 standard texts (FSD Section 7.3 / 8.3). */
export const DTM_MESSAGES = {
  saveFailed:
    "The change could not be saved. Please try again or contact IT support.",
} as const;
// List / detail load failed (FR-10, FR-20): standard text, BasePage.expectLoadFailed().
// Required, max length, inactive area, duplicate Shelf ID, Record Deleted, Data Outdated and
// delete in use: MOM-0029 standard texts in @core/constants (FSD MOM-189 wording differs: finding).

type FormField = keyof DigiTagMaster;

/**
 * Field shown as the detail view H6 title — it has no label/value row.
 * FSD MOM-189 does not name the title field: Shelf ID (the identity key) is assumed.
 * Confirm with FE (rules 9.1). If the H6 shows Name, change only here and in the adapter.
 */
const DETAIL_TITLE_FIELD = "shelfId" as const;

/**
 * Detail view label/value rows, as shown in the UI, minus the title field. Active is not text.
 * The template row is labelled "Digi Tag Template" in the UI (checked 09 Dec 2026); FSD MOM-189
 * Section 7.5 names it "Equipment Digi Tag Template": finding for the FSD owner.
 */
export const DTM_DETAIL_LABEL: Record<
  Exclude<FormField, typeof DETAIL_TITLE_FIELD>,
  string
> = {
  name: "Name",
  area: "Area",
  template: "Digi Tag Template",
  description: "Description",
  remark: "Remark",
};

const DETAIL_FIELDS: DetailFieldMap<DigiTagMaster> = {
  titleField: DETAIL_TITLE_FIELD,
  labels: DTM_DETAIL_LABEL,
};

export class DigiTagMastersPage extends BasePage {
  /**
   * Route from the FSD menu path Master Data > Configurations > Digi Tag Masters (rules 2).
   * NOT checked in the browser yet (Production Line Masters uses ".../production-lines",
   * so this menu may be ".../digi-tags"). Check before the first run.
   */
  readonly path = "/master-data/configurations/digi-tag-masters";

  // Test ids: {prefix}-{field, kebab-case}-input. A field that selects a record of another menu
  // drops the "-id" of its data model column (AUTOMATION_RULES 4): area_master_id -> "dtm-area-master",
  // equipment_digi_tag_template_id -> "dtm-equipment-digi-tag-template" (rules 4 table; the label
  // "Digi Tag Template" in the UI does not change the id). Shelf ID is a text field, not a relation:
  // it keeps "-id". Prefix "dtm" is assumed, not confirmed with FE. The field wrapper has the id
  // without "-input"; inline errors show inside it. Active is read only: no input locator.
  private static readonly FIELD_IDS: Record<FormField, string> = {
    shelfId: "dg-shelf-id",
    name: "dg-name",
    area: "dg-area-master",
    template: "dg-template",
    description: "am-description",
    remark: "am-remark",
  };
  private input = (field: FormField) =>
    this.page.getByTestId(`${DigiTagMastersPage.FIELD_IDS[field]}-input`);
  private inputShelfId = () => this.input("shelfId");
  private inputName = () => this.input("name");
  private inputArea = () => this.input("area");
  private inputTemplate = () => this.input("template");
  private inputDescription = () => this.input("description");
  private inputRemark = () => this.input("remark");

  /** <td data-col-key> of the Active column (same key as Production Lines, not confirmed here). */
  protected override readonly listColumnKeys = { Active: "isActive" };

  // ---------- Navigation ----------

  async open() {
    await this.goto(this.path);
    await this.expectTableLoaded();
  }

  /** Open a digi tag from the list. Shelf IDs are unique (FR-40). */
  async openDetail(shelfId: string) {
    await this.open();
    await this.openDetailByColumn("Shelf ID", shelfId);
    await this.expectDetailOpened(shelfId);
  }

  // ---------- Actions ----------

  async create(data: DigiTagMaster) {
    await this.startCreate(data);
    await this.saveForm(data.shelfId);
  }

  /** Open New and fill the form, without saving. typeText: type the text key by key. */
  async startCreate(
    data: Partial<DigiTagMaster>,
    opts: { typeText?: boolean } = {},
  ) {
    await this.openCreatePage();
    await this.fillForm(data, opts);
  }

  /** Fill the form that is already open (New, or Edit after clickEdit), without saving. */
  async fill(data: Partial<DigiTagMaster>) {
    await this.fillForm(data);
  }

  /** Save the open form (New or Edit), confirm, and wait for the page of `shelfId` (trimmed). */
  async saveForm(shelfId: string) {
    await this.clickSave();
    await this.confirmDialog("Save");
    await this.expectDetailOpened(shelfId.trim());
  }

  /** Click Save on a form that is expected to be refused (confirms only if asked). */
  async trySave() {
    await this.clickSaveConfirmIfAsked();
  }

  /** Open the digi tag, click Edit and fill the form, without saving. The list must be open. */
  async startEdit(shelfId: string, data: Partial<DigiTagMaster>) {
    await this.openDetailByColumn("Shelf ID", shelfId);
    await this.expectDetailOpened(shelfId);
    await this.clickEdit();
    await this.fillForm(data);
  }

  /** Update (FR-90). Field undefined = not touched. The list must be open. */
  async update(shelfId: string, data: Partial<DigiTagMaster>) {
    await this.startEdit(shelfId, data);
    await this.saveForm(data.shelfId ?? shelfId);
  }

  /**
   * Tick the rows on the open list, click More → Delete, check the standard confirmation
   * "Delete 1 Record?" / "Delete {qty} Records?" and click Delete. The caller asserts the result.
   */
  async tryDelete(shelfIds: string[]) {
    await this.selectRowsByColumn("Shelf ID", shelfIds);
    await this.clickDelete();
    await this.expectDialogText(deleteConfirmMessage(shelfIds.length));
    await this.confirmDialog("Delete");
  }

  /** Delete from the list (FR-110): the rows must leave the list. */
  async delete(shelfIds: string[]) {
    await this.tryDelete(shelfIds);
    for (const shelfId of shelfIds) await this.expectNotInList(shelfId);
  }

  /** On the open digi tag page: More → Delete, and check "Delete 1 Record?" (dialog left open). */
  async askDeleteFromDetail() {
    await this.clickDetailDelete();
    await this.expectDialogText(deleteConfirmMessage(1));
  }

  /** Open the digi tag, click More → Delete, check "Delete 1 Record?" and click Delete. */
  async tryDeleteFromDetail(shelfId: string) {
    await this.openDetail(shelfId);
    await this.askDeleteFromDetail();
    await this.confirmDialog("Delete");
  }

  /** Delete from the digi tag page (FR-110): the digi tag must leave the list. */
  async deleteFromDetail(shelfId: string) {
    await this.tryDeleteFromDetail(shelfId);
    await this.open();
    await this.expectNotInList(shelfId);
  }

  // ---------- Assertions ----------

  /** Field undefined = not checked, "" = empty (UI "-"). Shelf ID is checked on the H6 title. */
  async expectDetail(expected: Partial<DigiTagMaster>) {
    await this.expectDetailFields(expected, DETAIL_FIELDS);
  }

  /** Exactly one row with this Shelf ID (exact, case-sensitive). */
  async expectInList(shelfId: string) {
    await this.expectRowInList(shelfId);
  }

  async expectNotInList(shelfId: string) {
    await this.expectRowNotInList(shelfId);
  }

  /** The row of `shelfId` (unique) shows each value in its column (UI list columns). */
  async expectDigiTag(shelfId: string, values: DtmListValues) {
    await this.expectListValues(shelfId, values);
  }

  /** The same inline error shows under each field. */
  async expectFieldErrors(fields: FormField[], message: string) {
    for (const field of fields) {
      await this.expectFieldError(DigiTagMastersPage.FIELD_IDS[field], message);
    }
  }

  /** One inline error per field, each with its own text. */
  async expectFieldErrorsEach(errors: Partial<Record<FormField, string>>) {
    for (const [field, message] of Object.entries(errors) as [
      FormField,
      string | undefined,
    ][]) {
      if (message !== undefined)
        await this.expectFieldError(
          DigiTagMastersPage.FIELD_IDS[field],
          message,
        );
    }
  }

  /** Text values on the open form. */
  async expectFormValues(
    expected: Partial<
      Pick<DigiTagMaster, "shelfId" | "name" | "description" | "remark">
    >,
  ) {
    for (const [input, value] of this.textMap(expected)) {
      if (value !== undefined) await expect(input()).toHaveValue(value);
    }
  }

  /** On the open form, the Area combobox offers `shown` and not `hidden` (FR-60). Options = area names. */
  async expectAreaOptions(shown: string, hidden?: string) {
    await this.expectOption(this.inputArea, shown);
    if (hidden !== undefined) await this.expectNoOption(this.inputArea, hidden);
  }

  /** On the open form, the Digi Tag Template list offers exactly DIGI_TAG_TEMPLATES. Closes the list. */
  async expectTemplateOptions() {
    const input = this.inputTemplate();
    await input.click();
    await expect(this.page.getByRole("option")).toHaveText([
      ...DIGI_TAG_TEMPLATES,
    ]);
    await input.press("Escape");
  }

  // ---------- Helpers ----------

  private textMap(data: Partial<DigiTagMaster>) {
    return [
      [this.inputShelfId, data.shelfId],
      [this.inputName, data.name],
      [this.inputDescription, data.description],
      [this.inputRemark, data.remark],
    ] as const;
  }

  /** Pick an area: the one option whose whole text is the area name (options show the name only). */
  private async selectArea(area: string) {
    await this.selectOptionMatching(
      this.inputArea,
      area,
      new RegExp(`^\\s*${escapeRegExp(area)}\\s*$`),
    );
  }

  /**
   * Field undefined = not touched. The comboboxes cannot be cleared yet (no BasePage function).
   * Digi Tag Template is a fixed list: chooseInCombobox types only when it can.
   */
  private async fillForm(
    data: Partial<DigiTagMaster>,
    opts: { typeText?: boolean } = {},
  ) {
    for (const [field, value] of [
      ["area", data.area],
      ["template", data.template],
    ] as const) {
      if (value !== undefined && value.trim() === "") {
        throw new Error(
          `Clearing ${field} is not automated yet: add a BasePage function first.`,
        );
      }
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
    if (data.area !== undefined) await this.selectArea(data.area);
    if (data.template !== undefined)
      await this.chooseInCombobox(this.inputTemplate(), data.template);
  }
}
