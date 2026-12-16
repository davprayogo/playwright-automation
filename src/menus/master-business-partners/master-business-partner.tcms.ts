/** TCMS adapter of Master Business Partners: Section 9.1 labels -> MasterBusinessPartner. */
import type { Page } from "@playwright/test";
import { toModel, type FieldSpec, type MenuAdapter } from "@tcms/adapter";
import type { FieldValues } from "@tcms/runSetup";
import { MasterBusinessPartnersPage } from "./MasterBusinessPartnersPage";
import type { MasterBusinessPartner } from "./master-business-partner.data";

const MENU = "Master Business Partners";

const FIELDS: Record<string, FieldSpec<MasterBusinessPartner>> = {
  "BP No": { field: "bpNo" },
  "BP Name": { field: "bpName" },
  Active: { field: "active", kind: "yesno" },
  Remarks: { field: "remarks" },
};

export const toMasterBusinessPartner = (values: FieldValues) =>
  toModel<MasterBusinessPartner>(MENU, values, FIELDS);

export const adapter: MenuAdapter = {
  menu: MENU,
  path: new MasterBusinessPartnersPage({} as Page).path,
  titleLabel: "BP No", // assumed H6 title
  detailLabels: ["BP Name", "Remarks"],
  listKeyFields: ["BP No", "BP Name"],
  async create(page, values) {
    const p = new MasterBusinessPartnersPage(page);
    await p.open();
    await p.create(toMasterBusinessPartner(values));
  },
};
