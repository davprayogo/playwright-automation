/** TCMS adapter of Master Servers: Section 9.1 labels -> MasterServer. */
import type { Page } from "@playwright/test";
import { SetupError } from "@tcms/errors";
import { toModel, type FieldSpec, type MenuAdapter } from "@tcms/adapter";
import type { FieldValues } from "@tcms/runSetup";
import { MasterServersPage } from "./MasterServersPage";
import type { MasterServer } from "./master-server.data";

const MENU = "Master Servers";

/** Business Partner is read as text here and split below (one or more, comma separated). */
type ServerValues = Omit<MasterServer, "businessPartners"> & { businessPartners: string };

const FIELDS: Record<string, FieldSpec<ServerValues>> = {
  Name: { field: "name" },
  Plant: { field: "plant" },
  "Business Partner": { field: "businessPartners" },
  "End Point": { field: "endPoint" },
  Remarks: { field: "remarks" },
};

/** Values of a Master Servers data set (Section 9.1 labels) as Page Object data. */
export function toMasterServer(values: FieldValues): MasterServer {
  const raw = toModel<ServerValues>(MENU, values, FIELDS);
  const businessPartners = (raw.businessPartners ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  if (!businessPartners.length) throw new SetupError(`${MENU}: Business Partner is mandatory (FR-460).`);
  return { ...raw, businessPartners };
}

export const adapter: MenuAdapter = {
  menu: MENU,
  path: new MasterServersPage({} as Page).path,
  titleLabel: "Name", // assumed H6 title
  detailLabels: ["Plant", "End Point", "Remarks"],
  listKeyFields: ["Name"], // list columns of FSD 7.5.4.1 are still open: Name assumed
  async create(page, values) {
    const p = new MasterServersPage(page);
    await p.open();
    await p.create(toMasterServer(values));
  },
};