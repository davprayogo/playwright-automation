/** TCMS adapter of Rack Masters: Section 9.1 labels -> RackMaster, create through the Page Object. */
import type { Page } from "@playwright/test";
import { toModel, type FieldSpec, type MenuAdapter } from "@tcms/adapter";
import type { FieldValues } from "@tcms/runSetup";
import { RackMastersPage } from "./RackMastersPage";
import type { RackMaster } from "./rack-master.data";

const MENU = "Rack Masters";

const FIELDS: Record<string, FieldSpec<RackMaster>> = {
  "Storage Location": { field: "storageLocation" },
  Name: { field: "name" },
  Description: { field: "description" },
  Remark: { field: "remark" },
};

/**
 * Values of a Rack Masters data set (Section 9.1 labels) as Page Object data.
 * Storage Location holds the storage location NAME ({DS-...} token): the Page Object picks the
 * option "{name} - {area}" that starts with it. When two storage locations with that name exist
 * at that moment (MOM-95 TC-016: DS-MOM95-03 and DS-MOM95-04), the create fails with a clear message.
 */
export const toRackMaster = (values: FieldValues) => toModel<RackMaster>(MENU, values, FIELDS);

export const adapter: MenuAdapter = {
  menu: MENU,
  path: new RackMastersPage({} as Page).path,
  titleLabel: "Name",
  detailLabels: ["Storage Location", "Area", "Description", "Remark"],
  listKeyFields: ["Storage Location", "Name"],
  async create(page, values) {
    const p = new RackMastersPage(page);
    await p.open();
    await p.create(toRackMaster(values));
  },
};