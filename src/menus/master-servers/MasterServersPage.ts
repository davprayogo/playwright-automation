import { expect } from "@playwright/test";
import { BasePage, type DetailFieldMap } from "@core/BasePage";
import type { MasterServer } from "./master-server.data";

/** Server fields shown as one text on the detail view (Business Partner can hold several values). */
type ServerDetail = Omit<MasterServer, "businessPartners">;

/**
 * Route from the FSD menu path Utility > Master Data > Master Servers (rules 2).
 * NOT checked in the browser yet.
 */
const MS_PATH = "/utility/master-data/master-servers";

/** Field shown as the detail view H6 title: Name ASSUMED. */
const DETAIL_TITLE_FIELD = "name" as const;

/** Detail labels, FSD 7.5.4.2. Business Partner (several values) is not read as one text. */
const DETAIL_LABELS: Record<Exclude<keyof ServerDetail, typeof DETAIL_TITLE_FIELD>, string> = {
  plant: "Plant",
  endPoint: "End Point",
  remarks: "Remarks",
};

const DETAIL_FIELDS: DetailFieldMap<ServerDetail> = {
  titleField: DETAIL_TITLE_FIELD,
  labels: DETAIL_LABELS,
};

/**
 * Master Servers (FSD MOM-0001 - Master Users, 7.3.6 / 7.5.4). Used today to create reference
 * data for Master Plants tests and to check the Plant combobox (TC-MOM0001-082). Its own test
 * cases are in the Master Users FSD and are not automated yet.
 */
export class MasterServersPage extends BasePage {
  readonly path = MS_PATH;

  // Rule: {prefix-menu}-{field-name}-input (Master Servers -> "ms"). Relation fields without "-id"
  // (rules 4): Plant -> ms-plant, Business Partner -> ms-business-partner. NOT confirmed with FE.
  private inputName = () => this.page.getByTestId("ms-name-input");
  private inputPlant = () => this.page.getByTestId("ms-plant-input");
  private inputBusinessPartner = () => this.page.getByTestId("ms-business-partner-input");
  private inputEndPoint = () => this.page.getByTestId("ms-end-point-input");
  private inputRemarks = () => this.page.getByTestId("ms-remarks-input");

  async open() {
    await this.goto(this.path);
    await this.expectTableLoaded();
  }

  /** Open a server by its Name. The list column "Name" is ASSUMED (FSD 7.5.4.1 has no columns yet). */
  async openDetail(name: string) {
    await this.open();
    await this.openDetailByColumn("Name", name);
    await this.expectDetailOpened(name);
  }

  async create(data: MasterServer) {
    await this.openCreatePage();
    await this.inputName().fill(data.name);
    await this.selectOptions(this.inputPlant, data.plant);
    for (const partner of data.businessPartners) await this.addBusinessPartner(partner);
    await this.inputEndPoint().fill(data.endPoint);
    if (data.remarks !== undefined) await this.inputRemarks().fill(data.remarks);
    await this.clickSave();
    await this.confirmDialog("Save");
    await this.expectNoDialog("Duplicate Record");
    await this.expectDetailOpened(data.name);
  }

  /**
   * Business Partner is a multiple selection: type to filter, click the option. The input value is
   * not checked afterwards, because a multi select may clear the input and show chips instead
   * (DOM not confirmed). If a second menu needs it, move it to BasePage (rules 5.1).
   */
  private async addBusinessPartner(name: string) {
    const input = this.inputBusinessPartner();
    await input.click();
    await input.fill(name);
    const option = this.page.getByRole("option", { name, exact: true });
    await expect(option).toBeVisible();
    await option.click();
  }

  /** The Plant combobox on the open form offers (or does not offer) this plant. */
  async expectPlantOffered(plant: string, offered: boolean) {
    if (offered) await this.expectOption(this.inputPlant, plant);
    else await this.expectNoOption(this.inputPlant, plant);
  }

  /** Field undefined = not checked. Name is checked on the H6 title. */
  async expectDetail(expected: Partial<ServerDetail>) {
    await this.expectDetailFields(expected, DETAIL_FIELDS);
  }
}