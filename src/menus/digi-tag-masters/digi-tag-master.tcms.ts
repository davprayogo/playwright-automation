/** TCMS adapter of Digi Tag Masters: Section 9.1 labels -> DigiTagMaster, create through the Page Object. */
import type { Page } from "@playwright/test";
import { toModel, type FieldSpec, type MenuAdapter } from "@tcms/adapter";
import type { FieldValues } from "@tcms/runSetup";
import { DigiTagMastersPage } from "./DigiTagMastersPage";
import type { DigiTagMaster } from "./digi-tag-master.data";

const MENU = "Digi Tag Masters";

const FIELDS: Record<string, FieldSpec<DigiTagMaster>> = {
  "Shelf ID": { field: "shelfId" },
  Name: { field: "name" },
  Area: { field: "area" },
  "Digi Tag Template": { field: "template" },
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
export const toDigiTagMaster = (values: FieldValues) =>
  toModel<DigiTagMaster>(MENU, values, FIELDS);

export const adapter: MenuAdapter = {
  menu: MENU,
  path: new DigiTagMastersPage({} as Page).path,
  titleLabel: "Shelf ID", // assumed H6 title, see DETAIL_TITLE_FIELD in the Page Object
  detailLabels: [
    "Name",
    "Area Master",
    "Digi Tag Template",
    "Description",
    "Remark",
  ],
  listKeyFields: ["Shelf ID"],
  async create(page, values) {
    const p = new DigiTagMastersPage(page);
    await p.open();
    await p.create(toDigiTagMaster(values));
  },
};
