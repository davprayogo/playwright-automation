import { expect, type Locator } from "@playwright/test";
import { BasePage, type DetailFieldMap } from "@core/BasePage";
import { deleteConfirmMessage, escapeRegExp } from "@core/constants";
import type { BinMaster } from "./bin-master.data";

/** Columns shown by default — FSD MOM-96 Section 7.5.1, List View. */
export const BM_LIST_COLUMNS = [
  "Rack",
  "Name",
  "Bin Type",
  "Digi Tag",
  "Equipment Type",
  "Material Storage Class",
  "Description",
  "Remark",
  "Active",
] as const;

export type BmListColumn = (typeof BM_LIST_COLUMNS)[number];

/** Expected list cells: text columns take a string, Active takes a boolean (badge). */
export type BmListValues = Partial<
  Record<Exclude<BmListColumn, "Active">, string> & Record<"Active", boolean>
>;

/** Maximum length of each text field (FSD MOM-96 Section 7.5.2). */
export const BM_MAX_LENGTH = {
  name: 100,
  equipmentType: 100,
  materialStorageClass: 100,
  description: 255,
  remark: 255,
} as const;

/** One of the alternatives, as an anchored pattern part (value not confirmed in the UI yet). */
const anyOf = (values: readonly string[]) => `(?:${values.map(escapeRegExp).join("|")})`;

/** MOM-96 business-rule messages that are not MOM-0029 standard texts (FSD Section 7.3 / 8.3). */
export const BM_MESSAGES = {
  saveFailed: "The change could not be saved. Please try again or contact IT support.",
  /** FR-60 / Section 8.3 check 7. Place on the page (inline, toast, modal) not in the FSD. */
  notBinManaged: (storageLocation: string, rack: string) =>
    `Storage location ${storageLocation} of rack ${rack} is not bin managed. Please select a rack in a bin managed storage location.`,
  /**
   * FR-100 / Section 8.3 check 11. Place on the page not in the FSD. {Digi Tag} may show the
   * option text "{Shelf ID} - {Name}" or the Shelf ID only (not confirmed): give both.
   */
  digiTagArea: (digiTag: readonly string[], digiTagArea: string, rack: string, area: string) =>
    new RegExp(
      `^Digi tag ${anyOf(digiTag)} is in area ${escapeRegExp(digiTagArea)}, but rack ${escapeRegExp(rack)} ` +
        `is in area ${escapeRegExp(area)}\\. Please select a digi tag in area ${escapeRegExp(area)}\\.$`,
    ),
} as const;
// List / bin page load failed (FR-10, FR-20): standard text, BasePage.expectLoadFailed().

/**
 * Text option of the Rack combobox (confirmed by QA, 09 Dec 2026): "{Rack Name} - {Storage Location Name}".
 * Also the text of Rack on the bin page. (Was "{Storage Location} - {Rack}" until 09 Dec 2026.)
 */
export const rackOption = (rack: string, storageLocation: string) => `${rack} - ${storageLocation}`;

/** Text option of the Digi Tag combobox (confirmed by QA, 04 Dec 2026): "{Shelf ID} - {Name}". */
export const digiTagOption = (shelfId: string, name: string) => `${shelfId} - ${name}`;

type FlagField = "highValue" | "highVolume";
type TextField = Exclude<keyof BinMaster, FlagField>;

/** What the detail view shows as text: every field except the Yes/No flags. */
export type BinDetail = Pick<BinMaster, TextField>;

/**
 * Field shown as the detail view H6 title — it has no label/value row.
 * FSD MOM-96 does not name the title field: Name is assumed. Confirm with FE (rules 9.1).
 */
const DETAIL_TITLE_FIELD = "name" as const;

/** Detail view label/value rows — FSD MOM-96 Section 7.5.2, minus the title field and the Yes/No flags. */
const DETAIL_LABELS: Record<Exclude<TextField, typeof DETAIL_TITLE_FIELD>, string> = {
  rack: "Rack",
  binType: "Bin Type",
  digiTag: "Digi Tag",
  equipmentType: "Equipment Type",
  materialStorageClass: "Material Storage Class",
  description: "Description",
  remark: "Remark",
};

const DETAIL_FIELDS: DetailFieldMap<BinDetail> = {
  titleField: DETAIL_TITLE_FIELD,
  labels: DETAIL_LABELS,
};

export class BinMastersPage extends BasePage {
  /**
   * Route from the FSD menu path (rules 2). NOT checked in the browser yet: Production Line
   * Masters uses ".../production-lines", so this menu may be ".../bins". Check before the first run.
   */
  readonly path = "/master-data/plant-structures/bin-masters";

  // Test ids: {prefix}-{field, kebab-case}-input. A field that selects a record of another menu
  // drops the "-id" of its data model column (AUTOMATION_RULES 4): rack_master_id -> "bm-rack-master",
  // digi_tag_master_id -> "bm-digi-tag-master". Prefix "bm" (Bin Masters) is assumed, not confirmed
  // with FE. The field wrapper has the id without "-input"; inline errors show inside it.
  // Active is read only: no input locator.
  private static readonly FIELD_IDS: Record<TextField, string> = {
    rack: "bm-rack-master",
    binType: "bm-bin-type",
    digiTag: "bm-digi-tag-master",
    name: "bm-name",
    equipmentType: "bm-equipment-type",
    materialStorageClass: "bm-material-storage-class",
    description: "bm-description",
    remark: "bm-remark",
  };
  /** Toggle field ids (BasePage.setToggle). Assumed from the data model fields is_high_value / is_high_volume. */
  private static readonly TOGGLE_IDS: Record<FlagField, string> = {
    highValue: "bm-is-high-value",
    highVolume: "bm-is-high-volume",
  };
  private input = (field: TextField) =>
    this.page.getByTestId(`${BinMastersPage.FIELD_IDS[field]}-input`);
  private inputRack = () => this.input("rack");
  private inputBinType = () => this.input("binType");
  private inputDigiTag = () => this.input("digiTag");
  private inputName = () => this.input("name");
  private inputEquipmentType = () => this.input("equipmentType");
  private inputMaterialStorageClass = () => this.input("materialStorageClass");
  private inputDescription = () => this.input("description");
  private inputRemark = () => this.input("remark");

  /** <td data-col-key> of the Active column (same key as Production Lines, not confirmed here). */
  protected override readonly listColumnKeys = { Active: "isActive" };

  // ---------- Navigation ----------

  async open() {
    await this.goto(this.path);
    await this.expectTableLoaded();
  }

  /** Open a bin from the list. Bin names are unique across all bins (FR-40). */
  async openDetail(name: string) {
    await this.open();
    await this.openDetailByColumn("Name", name);
    await this.expectDetailOpened(name);
  }

  // ---------- Actions ----------

  async create(data: BinMaster) {
    await this.startCreate(data);
    await this.saveForm(data.name);
  }

  /** Open New and fill the form, without saving. typeText: type the text key by key. */
  async startCreate(data: Partial<BinMaster>, opts: { typeText?: boolean } = {}) {
    await this.openCreatePage();
    await this.fillForm(data, opts);
  }

  /** Fill the form that is already open (New, or Edit after clickEdit), without saving. */
  async fill(data: Partial<BinMaster>) {
    await this.fillForm(data);
  }

  /** Save the open form (New or Edit), confirm, and wait for the bin page of `name` (trimmed). */
  async saveForm(name: string) {
    await this.clickSave();
    await this.confirmDialog("Save");
    await this.expectDetailOpened(name.trim());
  }

  /** Click Save on a form that is expected to be refused (confirms only if asked). */
  async trySave() {
    await this.clickSaveConfirmIfAsked();
  }

  /** Open the bin, click Edit and fill the form, without saving. The list must be open. */
  async startEdit(name: string, data: Partial<BinMaster>) {
    await this.openDetailByColumn("Name", name);
    await this.expectDetailOpened(name);
    await this.clickEdit();
    await this.fillForm(data);
  }

  /** Update (FR-130). Field undefined = not touched. The list must be open. */
  async update(name: string, data: Partial<BinMaster>) {
    await this.startEdit(name, data);
    await this.saveForm(data.name ?? name);
  }

  /**
   * Tick the rows on the open list, click More → Delete, check the standard confirmation
   * "Delete 1 Record?" / "Delete {qty} Records?" and click Delete. The caller asserts the result.
   */
  async tryDelete(names: string[]) {
    await this.selectRowsByColumn("Name", names);
    await this.clickDelete();
    await this.expectDialogText(deleteConfirmMessage(names.length));
    await this.confirmDialog("Delete");
  }

  /** Delete from the list (FR-160): the rows must leave the list. */
  async delete(names: string[]) {
    await this.tryDelete(names);
    for (const name of names) await this.expectNotInList(name);
  }

  /** Open the bin, click More → Delete, check "Delete 1 Record?" and click Delete. */
  async tryDeleteFromDetail(name: string) {
    await this.openDetail(name);
    await this.clickDetailDelete();
    await this.expectDialogText(deleteConfirmMessage(1));
    await this.confirmDialog("Delete");
  }

  /** Delete from the bin page (FR-160): the bin must leave the list. */
  async deleteFromDetail(name: string) {
    await this.tryDeleteFromDetail(name);
    await this.open();
    await this.expectNotInList(name);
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
   * Field undefined = not checked, "" = empty (UI "-"). Name is checked on the H6 title.
   * High Value / High Volume are not text on the detail view: use expectFormFlags.
   */
  async expectDetail(expected: Partial<BinMaster>) {
    const { highValue: _hv, highVolume: _hvol, ...text } = expected;
    await this.expectDetailFields(text, DETAIL_FIELDS);
  }

  /** High Value / High Volume on the open form (New or Edit). undefined = not checked. */
  async expectFormFlags(flags: Partial<Pick<BinMaster, FlagField>>) {
    for (const [field, on] of Object.entries(flags) as [FlagField, boolean | undefined][]) {
      if (on !== undefined) await this.expectToggle(BinMastersPage.TOGGLE_IDS[field], on);
    }
  }

  /** Exactly one row with this name. */
  async expectInList(name: string) {
    await this.expectRowInList(name);
  }

  async expectNotInList(name: string) {
    await this.expectRowNotInList(name);
  }

  /** The row of `name` (unique) shows each value in its column (FSD 7.5.1). */
  async expectBin(name: string, values: BmListValues) {
    await this.expectListValues(name, values);
  }

  /** The same inline error shows under each field. */
  async expectFieldErrors(fields: TextField[], message: string) {
    for (const field of fields) {
      await this.expectFieldError(BinMastersPage.FIELD_IDS[field], message);
    }
  }

  /** One inline error per field, each with its own text. */
  async expectFieldErrorsEach(errors: Partial<Record<TextField, string>>) {
    for (const [field, message] of Object.entries(errors) as [TextField, string | undefined][]) {
      if (message !== undefined) await this.expectFieldError(BinMastersPage.FIELD_IDS[field], message);
    }
  }

  /** Text values on the open form. */
  async expectFormValues(expected: Partial<Pick<BinMaster, Exclude<TextField, "rack" | "binType" | "digiTag">>>) {
    for (const [input, value] of this.textMap(expected)) {
      if (value !== undefined) await expect(input()).toHaveValue(value);
    }
  }

  /**
   * On the open form, typing `search` in Rack offers each of `shown` (full option text
   * "{Rack} - {Storage Location}") and no option that holds `hidden` (FR-50).
   */
  async expectRackOptions(search: string, shown: string[], hidden?: string) {
    await this.expectOptionsShown(this.inputRack, search, shown);
    if (hidden !== undefined) await this.expectNoOptionContaining(this.inputRack, hidden);
  }

  /**
   * On the open form, typing `search` in Digi Tag offers each of `shown` (full option text
   * "{Shelf ID} - {Name}") and no option that holds `hidden` (FR-80). Select the Rack first:
   * the combobox offers only the active digi tags in the area of the selected rack
   * (confirmed by QA, 09 Dec 2026). `shown` may be empty to check `hidden` only.
   */
  async expectDigiTagOptions(search: string, shown: string[], hidden?: string) {
    await this.expectOptionsShown(this.inputDigiTag, search, shown);
    if (hidden !== undefined) await this.expectNoOptionContaining(this.inputDigiTag, hidden);
  }

  /** Bin Type offers exactly the fixed list (FR-70), in any order. Closes the list. */
  async expectBinTypeOptions(expected: readonly string[]) {
    const input = this.inputBinType();
    await input.click();
    await expect
      .poll(async () => (await this.page.getByRole("option").allInnerTexts()).map((t) => t.trim()).sort())
      .toEqual([...expected].sort());
    await input.press("Escape");
  }

  // ---------- Helpers ----------

  private async expectOptionsShown(locator: () => Locator, search: string, shown: string[]) {
    const input = locator();
    await input.click();
    await input.fill(search);
    for (const option of shown) {
      await expect(this.page.getByRole("option", { name: option, exact: true })).toBeVisible();
    }
    await input.press("Escape");
  }

  private textMap(data: Partial<BinMaster>) {
    return [
      [this.inputName, data.name],
      [this.inputEquipmentType, data.equipmentType],
      [this.inputMaterialStorageClass, data.materialStorageClass],
      [this.inputDescription, data.description],
      [this.inputRemark, data.remark],
    ] as const;
  }

  /**
   * Pick a rack. `value` = full option text "{Rack} - {Storage Location}", or the rack name only:
   * then the one option that starts with "{rack} - " is taken. Rack names repeat across storage
   * locations (MOM-95 FR-40): when two match, give the full option text.
   */
  private async selectRack(value: string) {
    const full = value.includes(" - ");
    const rack = full ? value.split(" - ")[0] : value;
    const pattern = full
      ? new RegExp(`^\\s*${escapeRegExp(value)}\\s*$`)
      : new RegExp(`^\\s*${escapeRegExp(rack)}\\s+-\\s+`);
    await this.selectOptionMatching(this.inputRack, rack, pattern);
  }

  /**
   * Pick a digi tag. `value` = full option text "{Shelf ID} - {Name}", or the Shelf ID only
   * (the identity value of a Digi Tag Masters data set): the option that starts with "{Shelf ID} - ".
   */
  private async selectDigiTag(value: string) {
    const full = value.includes(" - ");
    const shelfId = full ? value.split(" - ")[0] : value;
    const pattern = full
      ? new RegExp(`^\\s*${escapeRegExp(value)}\\s*$`)
      : new RegExp(`^\\s*${escapeRegExp(shelfId)}\\s+-\\s+`);
    await this.selectOptionMatching(this.inputDigiTag, shelfId, pattern);
  }

  /**
   * Field undefined = not touched. Rack first: the Digi Tag combobox offers only the digi tags
   * in the area of the selected rack. The comboboxes cannot be cleared yet (no BasePage function).
   */
  private async fillForm(data: Partial<BinMaster>, opts: { typeText?: boolean } = {}) {
    for (const [field, value] of [["rack", data.rack], ["binType", data.binType], ["digiTag", data.digiTag]] as const) {
      if (value !== undefined && value.trim() === "") {
        throw new Error(`Clearing ${field} is not automated yet: add a BasePage function first.`);
      }
    }
    if (data.rack !== undefined) await this.selectRack(data.rack);
    if (data.binType !== undefined) await this.chooseInCombobox(this.inputBinType(), data.binType);
    if (data.digiTag !== undefined) await this.selectDigiTag(data.digiTag);
    for (const [input, value] of this.textMap(data)) {
      if (value === undefined) continue;
      if (opts.typeText) {
        await input().clear();
        await input().pressSequentially(value);
      } else {
        await input().fill(value);
      }
    }
    if (data.highValue !== undefined) await this.setToggle(BinMastersPage.TOGGLE_IDS.highValue, data.highValue);
    if (data.highVolume !== undefined) await this.setToggle(BinMastersPage.TOGGLE_IDS.highVolume, data.highVolume);
  }
}