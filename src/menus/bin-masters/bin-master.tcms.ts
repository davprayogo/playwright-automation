/** TCMS adapter of Bin Masters: Section 9.1 labels -> BinMaster, create through the Page Object. */
import type { Page } from "@playwright/test";
import { toModel, type FieldSpec, type MenuAdapter } from "@tcms/adapter";
import type { FieldValues } from "@tcms/runSetup";
import { BinMastersPage } from "./BinMastersPage";
import type { BinMaster } from "./bin-master.data";

const MENU = "Bin Masters";

const FIELDS: Record<string, FieldSpec<BinMaster>> = {
  Rack: { field: "rack" },
  "Bin Type": { field: "binType" },
  "Digi Tag": { field: "digiTag" },
  Name: { field: "name" },
  "Equipment Type": { field: "equipmentType" },
  "Material Storage Class": { field: "materialStorageClass" },
  "High Value": { field: "highValue", kind: "yesno" },
  "High Volume": { field: "highVolume", kind: "yesno" },
  Description: { field: "description" },
  Remark: { field: "remark" },
};

/**
 * Values of a Bin Masters data set (Section 9.1 labels) as Page Object data.
 * Rack holds the rack NAME ({DS-...} token = last identity key field of Rack Masters): the Page
 * Object picks the option "{Storage Location} - {Rack}" that ends with it.
 * Digi Tag holds the Shelf ID (identity key of Digi Tag Masters): the option "{Shelf ID} - {Name}".
 */
export const toBinMaster = (values: FieldValues) => toModel<BinMaster>(MENU, values, FIELDS);

export const adapter: MenuAdapter = {
  menu: MENU,
  path: new BinMastersPage({} as Page).path,
  titleLabel: "Name",
  detailLabels: ["Rack", "Bin Type", "Digi Tag", "Equipment Type", "Material Storage Class", "Description", "Remark"],
  listKeyFields: ["Name"],
  async create(page, values) {
    const p = new BinMastersPage(page);
    await p.open();
    await p.create(toBinMaster(values));
  },
};