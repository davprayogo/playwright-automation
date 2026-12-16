import type { Locator } from "@playwright/test";
import { BasePage, type DetailFieldMap } from "@core/BasePage";
import type { MasterBusinessPartner } from "./master-business-partner.data";

type BpField = keyof MasterBusinessPartner;
type BpTextField = Exclude<BpField, "active">;

/**
 * Route from the FSD menu path Utility > Master Data > Master Business Partners (rules 2).
 * NOT checked in the browser yet.
 */
const MBP_PATH = "/utility/master-data/master-business-partners";

/** H6 title of the detail view: BP No ASSUMED (the FSD does not name it). Confirm in the UI. */
const DETAIL_TITLE_FIELD = "bpNo" as const;

const DETAIL_LABELS: Record<Exclude<BpTextField, typeof DETAIL_TITLE_FIELD>, string> = {
  bpName: "BP Name",
  remarks: "Remarks",
};

const DETAIL_FIELDS: DetailFieldMap<MasterBusinessPartner> = {
  titleField: DETAIL_TITLE_FIELD,
  labels: DETAIL_LABELS,
};

/**
 * Master Business Partners (FSD MOM-0001 - Master Users, 7.3.7 / 7.5.5). Used today only to
 * create reference data for Master Plants tests (registry adapter). Its own test cases are in the
 * Master Users FSD and are not automated yet.
 */
export class MasterBusinessPartnersPage extends BasePage {
  readonly path = MBP_PATH;

  // Rule: {prefix-menu}-{field-name}-input (Master Business Partners -> "mbp"). NOT confirmed with FE.
  private static readonly FIELD_IDS: Record<BpField, string> = {
    bpNo: "mbp-bp-no",
    bpName: "mbp-bp-name",
    active: "mbp-active",
    remarks: "mbp-remarks",
  };
  private input = (field: BpTextField) =>
    this.page.getByTestId(`${MasterBusinessPartnersPage.FIELD_IDS[field]}-input`);

  async open() {
    await this.goto(this.path);
    await this.expectTableLoaded();
  }

  async openDetail(bpNo: string) {
    await this.open();
    await this.openDetailByColumn("BP No", bpNo);
    await this.expectDetailOpened(bpNo);
  }

  async create(data: MasterBusinessPartner) {
    await this.openCreatePage();
    const text: [() => Locator, string | undefined][] = [
      [() => this.input("bpNo"), data.bpNo],
      [() => this.input("bpName"), data.bpName],
      [() => this.input("remarks"), data.remarks],
    ];
    for (const [input, value] of text) {
      if (value !== undefined) await input().fill(value);
    }
    if (data.active !== undefined) await this.setToggle(MasterBusinessPartnersPage.FIELD_IDS.active, data.active);
    await this.clickSave();
    await this.confirmDialog("Save");
    await this.expectNoDialog("Duplicate Record");
    await this.expectDetailOpened(data.bpNo);
  }

  async expectDetail(expected: Partial<MasterBusinessPartner>) {
    const { active: _toggle, ...text } = expected;
    await this.expectDetailFields(text, DETAIL_FIELDS);
  }
}