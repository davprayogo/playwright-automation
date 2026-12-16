/** TCMS adapter of Master Plants: Section 9.1 labels -> MasterPlant, create through the Page Object. */
import type { Page } from "@playwright/test";
import { toModel, type FieldSpec, type MenuAdapter } from "@tcms/adapter";
import type { FieldValues } from "@tcms/runSetup";
import { MasterPlantsPage } from "./MasterPlantsPage";
import type { MasterPlant, PlantImportRow } from "./master-plant.data";

const MENU = "Master Plants";

/** Section 9.1 labels of a plant record (Setup and form Input data sets). */
const FIELDS: Record<string, FieldSpec<MasterPlant>> = {
  Code: { field: "code" },
  Name: { field: "name" },
  Remark: { field: "remark" },
};

/** Section 9.1 labels of an import row (DS-MOM0001-10, -11, -12): the template columns of FR-90. */
const IMPORT_FIELDS: Record<string, FieldSpec<PlantImportRow>> = {
  "Plant Code": { field: "code" },
  "Plant Name": { field: "name" },
  Remark: { field: "remark" },
};

/** Values of a Master Plants data set (Section 9.1 labels) as Page Object data. */
export const toMasterPlant = (values: FieldValues) => toModel<MasterPlant>(MENU, values, FIELDS);

/** Values of an import-row data set as one import row. */
export const toPlantImportRow = (values: FieldValues) => toModel<PlantImportRow>(MENU, values, IMPORT_FIELDS);

export const adapter: MenuAdapter = {
  menu: MENU,
  path: new MasterPlantsPage({} as Page).path,
  titleLabel: "Code", // assumed H6 title, see DETAIL_TITLE_FIELD in the Page Object
  detailLabels: ["Name", "Remark"],
  listKeyFields: ["Code", "Name"], // matched by cell value, so the list header "Plant Code" does not matter
  async create(page, values) {
    const p = new MasterPlantsPage(page);
    await p.open();
    await p.create(toMasterPlant(values));
  },
};