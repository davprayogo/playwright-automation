/** TCMS adapter of Digi Tag Masters: Section 9.1 labels -> DigiTagMaster, create through the Page Object. */
import type { Page } from "@playwright/test";
import { toModel, type FieldSpec, type MenuAdapter } from "@tcms/adapter";
import type { FieldValues } from "@tcms/runSetup";
import { DTM_DETAIL_LABEL, DigiTagMastersPage } from "./DigiTagMastersPage";
import type { DigiTagMaster } from "./digi-tag-master.data";

const MENU = "Digi Tag Masters";

/**
 * Keys = labels of Section 9.1 Default Values (FSD MOM-189 and MOM-96), NOT the UI labels.
 * The FSD label is "Equipment Digi Tag Template"; the detail view shows "Digi Tag Template"
 * (UI, 09 Dec 2026): that one is in `detailLabels` below. Do not rename this key unless
 * Section 9.1 of both FSDs is renamed too, or every digi tag setup ends Blocked ("has no mapping").
 */
const FIELDS: Record<string, FieldSpec<DigiTagMaster>> = {
  "Shelf ID": { field: "shelfId" },
  Name: { field: "name" },
  Area: { field: "area" },
  "Equipment Digi Tag Template": { field: "template" },
  Description: { field: "description" },
  Remark: { field: "remark" },
};

/**
 * Values of a Digi Tag Masters data set (Section 9.1 labels) as Page Object data.
 * Area holds the area NAME ({DS-...} token = last identity key field of Area Masters): the Area
 * combobox shows the name only (confirmed by QA, 04 Dec 2026). Equipment Digi Tag Template holds
 * the option text ("Equipment Template"): it is a fixed list, not a menu.
 * A {DS-...} token that points to a digi tag stands for its Shelf ID (identity key, MOM-189 / MOM-96).
 */
export const toDigiTagMaster = (values: FieldValues) => toModel<DigiTagMaster>(MENU, values, FIELDS);

export const adapter: MenuAdapter = {
  menu: MENU,
  path: new DigiTagMastersPage({} as Page).path,
  titleLabel: "Shelf ID", // assumed H6 title, see DETAIL_TITLE_FIELD in the Page Object
  /** Labels as shown on the detail view (UI), read for existing data. */
  detailLabels: [
    DTM_DETAIL_LABEL.name,
    DTM_DETAIL_LABEL.area,
    DTM_DETAIL_LABEL.template,
    DTM_DETAIL_LABEL.description,
    DTM_DETAIL_LABEL.remark,
  ],
  listKeyFields: ["Shelf ID"],
  async create(page, values) {
    const p = new DigiTagMastersPage(page);
    await p.open();
    await p.create(toDigiTagMaster(values));
  },
};