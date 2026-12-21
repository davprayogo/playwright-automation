/**
 * MOM-96 Bin Masters — automation of FSD Section 9.2, run by TCMS (ZSN_ETCMS001).
 * Built from the MOM-96 FSD revision of 04 Dec 2026 (Section 9: DS-MOM96-01..41, TC-MOM96-001..056).
 * TC IDs follow the FSD: the same ID = the same test objective (TCMS key).
 *
 * TEST DATA: only from the TCMS run setup file (RUN_SETUP_FILE), through `data.get("DS-MOM96-..")`.
 * The script makes no value: no uid(), no Date.now(). The provider creates the Setup data sets
 * before the test body and deletes what it created by record number after the test. A test that
 * creates an Input data set calls `data.created(ds)` on its bin page.
 *
 * USERS (src/core/users.ts, docs/TEST_USERS.md, AUTOMATION_RULES_TCMS 13.10):
 *  - `page` = default user (admin): setup, cleanup, every test without another user, and the
 *    control step of the authorization tests.
 *  - asUser("admin2"): "another user" of 019, 035, 036, 044, 056 (own account: Data Outdated names it).
 *  - asUser("noread"): 047 (opens NOREAD_HOME_PATH first). asUser("readonly"): 048.
 *  A user whose credentials are not set ends the test Blocked (no session), not Fail.
 *
 * Tags: @positive / @negative (FSD Type) and @TC-MOM96-xxx (TCMS selects by ID).
 * Annotation tc-version = the MOM-96 test case version the script was built from. All "1".
 * Variations (lower case, spaces around, values from another data set, text added) are made in
 * the script from the TCMS values; each test that uses one says so in a "variation" annotation.
 *
 * Automated:
 *  - @positive: 001, 002, 005, 008, 009, 010, 011, 016, 025, 028, 031, 032, 038, 039, 040
 *  - @negative: 006, 007, 012, 013, 014, 017, 019, 020, 022, 023, 024, 027, 029, 033, 034,
 *               035, 036, 044, 045, 047, 048, 053, 054, 055, 056
 *  Partial (see the "partial" annotation in each test): 005, 008, 012, 023, 029, 036 (when
 *  ADMIN2_FULL_NAME is not set), 039, 044, 048.
 *  010 and 014 end Blocked while the generator copies the boundary templates of DS-MOM96-33 / 34
 *  as text (finding F04, same as DS-MOM189-19 / 20).
 *  Digi tag data sets (DS-MOM96-13..18, 37) are made by the Digi Tag Masters adapter: its key for
 *  the template is the Section 9.1 label "Equipment Digi Tag Template" (UI label "Digi Tag Template").
 *  034, 053–055: the rack (or its storage location) moves to another area while the digi tag stays.
 *  Whether the UI clears the digi tag when the rack changes is not confirmed (filter of 09 Dec 2026).
 *  053–056: expected results pending SA confirmation (FSD 9.2.8).
 *
 * Not automated (Manual in TCMS: no @TC tag):
 *  - 003, 004 (Quick Search: its DOM / test ids are not known yet; 004 needs it to limit the rows)
 *  - 015, 018, 021, 030, 049–052 (API requests: no API client yet)
 *  - 026 (clears Digi Tag: no BasePage function to clear a combobox yet)
 *  - 037, 041, 042, 043 (equipment in a bin: Equipment Masters data comes from Odoo and the
 *    menu that records Scan In / Scan Out is not in the FSD; no Page Object for either)
 *  - 046 (export download: no BasePage function yet)
 *
 * Differences from the FSD Section 9 text (confirmed Lumina UI, AUTOMATION_RULES 7, 10.2, 10.3):
 *  - Delete confirmation "Delete 1 Record?" / "Delete {n} Records?" (FSD: "Delete bin {Name}?",
 *    "Delete {N} bins?").
 *  - Duplicate Name / Digi Tag: toast (FSD: modal "Duplicate Record"). The value in the text is
 *    the typed or the saved one (Name), the option text or the Shelf ID (Digi Tag): both accepted
 *    until confirmed.
 *  - List / bin page fails to load: the standard text (expectLoadFailed), not FR-10 / FR-20.
 *  - FR-60 / FR-100 / save failed: place of the message not in the FSD (expectMessage).
 *  - Record Deleted (035, 044): toast with a title (expectToastWithTitle, confirmed 21 Dec 2026;
 *    FSD: modal). The page stays where it was (no "Back to List").
 *  - Rack option and Rack on the bin page: "{Rack} - {Storage Location}" (UI, 09 Dec 2026).
 *  - Digi Tag combobox: only the digi tags in the area of the selected rack (UI, 09 Dec 2026;
 *    FSD FR-80 / 7.5.2 say "active digi tags only"). FR-100 is checked through the API only (023).
 * Server errors: simulated with failApi(). Retries must be 0 in TCMS runs.
 */
import { test } from "@tcms/fixtures";
import type { DataProvider } from "@tcms/dataProvider";
import { requireData } from "@tcms/errors";
import { toBinMaster } from "@menus/bin-masters/bin-master.tcms";
import { BIN_TYPES, type BinMaster } from "@menus/bin-masters/bin-master.data";
import {
  BM_LIST_COLUMNS,
  BM_MAX_LENGTH,
  BM_MESSAGES,
  BinMastersPage,
  digiTagOption,
  rackOption,
} from "@menus/bin-masters/BinMastersPage";
import { RackMastersPage, storageLocationOption } from "@menus/rack-masters/RackMastersPage";
import { StorageLocationsPage } from "@menus/storage-locations/StorageLocationsPage";
import { AccessPage, LIST_DELETE_PARTIAL, type MenuRef } from "@core/AccessPage";
import {
  STD_DIALOGS,
  STD_MESSAGES,
  STD_TOASTS,
  duplicateRecordMessage,
  maxLengthMessage,
} from "@core/constants";
import { fullNameOf, homePathOf, type UserName } from "@core/Users";
import { attachScreenshot } from "@utils/screenshot";
import { failApi } from "@utils/network";

/** API calls of this menu. The page URL also matches, but failApi() skips page loads. */
const BM_API = /bin/i;

/** Burger menu group of this menu (FSD TC-MOM96-001: Master Data > Plant Structures > Bin Masters). */
const BM_GROUP = "Plant Structures";

/** "Another user": a second account, not a second page of the same login. */
const OTHER_USER: UserName = "admin2";

const shot = (step: string) => `Bin Masters - ${step}`;

type TextLimit = keyof typeof BM_MAX_LENGTH;

test.describe("MOM-96 Bin Masters", () => {
  let bmPage: BinMastersPage;

  /** This menu in the burger menu: the group above, the path of the Page Object. */
  const bmMenu = (): MenuRef => ({ group: BM_GROUP, path: bmPage.path });

  /** Name of a data set (area, storage location, rack, digi tag or bin). */
  const nameOf = (data: DataProvider, ds: string) => data.get(ds).value("Name");

  /** Rack option text "{rack} - {storage location}" of a storage location and a rack data set. */
  const rackOpt = (data: DataProvider, slDs: string, rackDs: string) =>
    rackOption(nameOf(data, rackDs), nameOf(data, slDs));

  /** Digi Tag option text "{Shelf ID} - {Name}" of a Digi Tag Masters data set. */
  const dtOpt = (data: DataProvider, dtDs: string) =>
    digiTagOption(data.get(dtDs).value("Shelf ID"), nameOf(data, dtDs));

  /** The ways {Digi Tag} may show in a message: option text or Shelf ID (not confirmed). */
  const dtShown = (data: DataProvider, dtDs: string) => [dtOpt(data, dtDs), data.get(dtDs).value("Shelf ID")];

  /** Page Object data of a bin data set, with test-specific changes. */
  const binInput = (data: DataProvider, ds: string, changes: Partial<BinMaster> = {}): BinMaster => ({
    ...toBinMaster(data.get(ds).values),
    ...changes,
  });

  /** Create the bin of an Input data set through the menu, and hand it to cleanup. */
  const createBin = async (data: DataProvider, ds: string, bin: BinMaster) => {
    await bmPage.open();
    await bmPage.create(bin);
    await data.created(ds);
  };

  /** Duplicate Name toast. {Name}: as typed (trimmed) or as saved: both accepted until confirmed. */
  const duplicateName = (typed: string, saved: string) =>
    duplicateRecordMessage([["Name", [typed.trim(), saved]]]);

  /** Duplicate Digi Tag toast. {Digi Tag}: option text or Shelf ID (not confirmed). */
  const duplicateDigiTag = (data: DataProvider, dtDs: string) =>
    duplicateRecordMessage([["Digi Tag", dtShown(data, dtDs)]]);

  /** Lengths of the text fields of a bin, for the max-length checks. */
  const lengths = (bin: BinMaster): Record<TextLimit, number> => ({
    name: bin.name.length,
    equipmentType: (bin.equipmentType ?? "").length,
    materialStorageClass: (bin.materialStorageClass ?? "").length,
    description: (bin.description ?? "").length,
    remark: (bin.remark ?? "").length,
  });

  const partial = (description: string) =>
    test.info().annotations.push({ type: "partial", description });
  const variation = (description: string) =>
    test.info().annotations.push({ type: "variation", description });

  test.beforeEach(async ({ page }) => {
    bmPage = new BinMastersPage(page);
    // Leaving a refused form may raise a browser "leave page?" prompt: accept it.
    page.on("dialog", (dialog) => dialog.accept());
  });

  test.afterEach(async ({ page }) => {
    // The data cleanup runs after this hook, in the `data` fixture, by record number.
    // Pages of other users (asUser) are closed by the fixture.
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  // ---------- 9.2.1 List and Detail ----------

  test("TC-MOM96-001 The list shows active bins with the default columns", { tag: ["@positive", "@TC-MOM96-001"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const bin = data.get("DS-MOM96-19");

    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.expectListColumns([...BM_LIST_COLUMNS]);
      await bmPage.expectBin(bin.value("Name"), {
        Rack: nameOf(data, "DS-MOM96-07"),
        "Bin Type": bin.value("Bin Type"),
        "Digi Tag": dtOpt(data, "DS-MOM96-14"),
        "Equipment Type": bin.value("Equipment Type"),
        "Material Storage Class": bin.value("Material Storage Class"),
        Description: bin.value("Description"),
        Remark: bin.value("Remark"),
        Active: true,
      });
      await bmPage.expectBin(nameOf(data, "DS-MOM96-23"), { "Digi Tag": "" }); // blank: no digi tag
      await bmPage.expectNotInList(nameOf(data, "DS-MOM96-20")); // hidden by the default filter

      await attachScreenshot(page, testInfo, shot("TC-MOM96-001 List view"));
    });
  });

  test("TC-MOM96-002 Inactive bins show with the Custom Filter Active = No", { tag: ["@positive", "@TC-MOM96-002"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const active = nameOf(data, "DS-MOM96-19");
    const inactive = nameOf(data, "DS-MOM96-20");

    await test.step("Step 1", async () => {
      await bmPage.open();
    });
    await test.step("Step 2", async () => {
      await bmPage.showInactiveOnly(); // Custom Filter Active = FALSE (UI option text)
      await bmPage.expectBin(inactive, { Active: false });
      await bmPage.expectNotInList(active);

      await attachScreenshot(page, testInfo, shot("TC-MOM96-002 Step 2 List view"));
    });
  });

  test("TC-MOM96-005 The bin page shows every field, and Active is read only", { tag: ["@positive", "@TC-MOM96-005"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    partial("Step 3 (Active read only) is not automated: Active has no input locator.");
    const bin = data.get("DS-MOM96-19");

    await test.step("Step 1", async () => {
      await bmPage.openDetail(bin.value("Name"));
      await bmPage.expectDetail({
        name: bin.value("Name"),
        rack: rackOpt(data, "DS-MOM96-03", "DS-MOM96-07"),
        binType: bin.value("Bin Type"),
        digiTag: dtOpt(data, "DS-MOM96-14"),
        equipmentType: bin.value("Equipment Type"),
        materialStorageClass: bin.value("Material Storage Class"),
        description: bin.value("Description"),
        remark: bin.value("Remark"),
      });
      await attachScreenshot(page, testInfo, shot("TC-MOM96-005 Step 1 Detail view"));
    });

    await test.step("Step 2", async () => {
      await bmPage.clickEdit();
      // Expected Result of step 1 (High Value Yes, High Volume No): the flags are read on the
      // Edit form, because they are not text on the detail view.
      await bmPage.expectFormFlags({ highValue: true, highVolume: false });

      await attachScreenshot(page, testInfo, shot("TC-MOM96-005 Step 2 Detail view (Edit)"));
    });
  });

  test("TC-MOM96-006 The list fails to load", { tag: ["@negative", "@TC-MOM96-006"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data: _noDataSets }, testInfo) => {
    await failApi(page, BM_API, ["GET"]);

    await test.step("Step 1", async () => {
      await bmPage.goto(bmPage.path);
      await bmPage.expectLoadFailed(); // standard text, not the FSD FR-10 text

      await attachScreenshot(page, testInfo, shot("TC-MOM96-006 List view"));
    });
  });

  test("TC-MOM96-007 The bin page fails to load", { tag: ["@negative", "@TC-MOM96-007"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    await test.step("Step 1", async () => {
      await bmPage.open();
      await failApi(page, BM_API, ["GET"]);
      await bmPage.openDetailByColumn("Name", nameOf(data, "DS-MOM96-19"));
      await bmPage.expectLoadFailed(); // standard text, not the FSD FR-20 text

      await attachScreenshot(page, testInfo, shot("TC-MOM96-007 Detail view"));
    });
  });

  // ---------- 9.2.2 Create ----------

  test("TC-MOM96-008 Create a bin with all fields", { tag: ["@positive", "@TC-MOM96-008"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    partial("Step 1 (Active Yes and read only on New) is not automated: Active has no input locator. High Value and High Volume are checked.");
    const bin = binInput(data, "DS-MOM96-31", {
      rack: rackOpt(data, "DS-MOM96-03", "DS-MOM96-07"),
      digiTag: dtOpt(data, "DS-MOM96-13"),
    });

    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.openCreatePage();
      await bmPage.expectFormFlags({ highValue: false, highVolume: false });
    });

    await test.step("Step 2", async () => {
      await bmPage.fill(bin);
    });

    await test.step("Step 3", async () => {
      await bmPage.saveForm(bin.name);
      await data.created("DS-MOM96-31");
      await bmPage.expectDetail(bin);
      await attachScreenshot(page, testInfo, shot("TC-MOM96-008 Step 3 Detail view after Create"));

      await bmPage.clickEdit(); // the flags are read on the Edit form
      await bmPage.expectFormFlags({ highValue: true, highVolume: true });
    });

    await test.step("Step 4", async () => {
      await bmPage.open();
      await bmPage.expectBin(bin.name, {
        Rack: nameOf(data, "DS-MOM96-07"),
        "Bin Type": bin.binType,
        "Digi Tag": bin.digiTag,
        "Equipment Type": bin.equipmentType,
        "Material Storage Class": bin.materialStorageClass,
        Description: bin.description,
        Remark: bin.remark,
        Active: true,
      });

      await attachScreenshot(page, testInfo, shot("TC-MOM96-008 Step 4 List view after Create"));
    });
  });

  test("TC-MOM96-009 Create a bin with the mandatory fields only", { tag: ["@positive", "@TC-MOM96-009"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const bin = binInput(data, "DS-MOM96-32");

    await test.step("Step 1-2", async () => {
      await createBin(data, "DS-MOM96-32", bin); // Digi Tag, High Value, High Volume not touched
      await bmPage.expectDetail({
        rack: rackOpt(data, "DS-MOM96-03", "DS-MOM96-07"),
        binType: bin.binType,
        digiTag: "",
      });
      await attachScreenshot(page, testInfo, shot("TC-MOM96-009 Step 2 Detail view after Create"));

      await bmPage.clickEdit();
      await bmPage.expectFormFlags({ highValue: false, highVolume: false });

      await bmPage.open(); // Active Yes
      await bmPage.expectBin(bin.name, { Active: true });

      await attachScreenshot(page, testInfo, shot("TC-MOM96-009 Step 2 List view after Create"));
    });
  });

  test("TC-MOM96-010 Text at the exact maximum length is saved", { tag: ["@positive", "@TC-MOM96-010"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const bin = binInput(data, "DS-MOM96-34");
    const length = lengths(bin);
    // DS-MOM96-34 must be exactly at each limit, or the test proves nothing: Blocked, not Fail.
    for (const [field, max] of Object.entries(BM_MAX_LENGTH) as [TextLimit, number][]) {
      requireData(length[field] === max, `DS-MOM96-34 ${field} has ${length[field]} characters, needs exactly ${max}.`);
    }

    await test.step("Step 1-2", async () => {
      await createBin(data, "DS-MOM96-34", bin);
    });

    await test.step("Step 3", async () => {
      await bmPage.openDetail(bin.name);
      await bmPage.expectDetail({
        name: bin.name,
        equipmentType: bin.equipmentType,
        materialStorageClass: bin.materialStorageClass,
        description: bin.description,
        remark: bin.remark,
      });

      await attachScreenshot(page, testInfo, shot("TC-MOM96-010 Step 3 Detail view after Create"));
    });
  });

  test("TC-MOM96-011 The Rack and Digi Tag comboboxes offer active records only", { tag: ["@positive", "@TC-MOM96-011"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.openCreatePage();
      await bmPage.expectRackOptions(
        nameOf(data, "DS-MOM96-07"),
        [rackOpt(data, "DS-MOM96-03", "DS-MOM96-07")],
        nameOf(data, "DS-MOM96-11"), // inactive rack
      );
    });

    await test.step("Step 2", async () => {
      await bmPage.fill({ rack: rackOpt(data, "DS-MOM96-03", "DS-MOM96-07") }); // digi tags of its area only
      const shelf = data.get("DS-MOM96-13").value("Shelf ID");
      await bmPage.expectDigiTagOptions(shelf, [dtOpt(data, "DS-MOM96-13")], data.get("DS-MOM96-16").value("Shelf ID"));

      await attachScreenshot(page, testInfo, shot("TC-MOM96-011 Detail view (New)"));
    });
  });

  test("TC-MOM96-012 Bin Type offers the fixed list, and the API refuses any other value", { tag: ["@negative", "@TC-MOM96-012"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data: _input }, testInfo) => {
    partial("Step 2 (create request through the API with Bin Type Tooling) is not automated: no API client yet.");

    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.openCreatePage();
      await bmPage.expectBinTypeOptions(BIN_TYPES);

      await attachScreenshot(page, testInfo, shot("TC-MOM96-012 Step 1 Detail view (New)"));
    });
  });

  test("TC-MOM96-013 Mandatory fields empty or spaces only", { tag: ["@negative", "@TC-MOM96-013"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data: _noDataSets }, testInfo) => {
    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.startCreate({ name: "   " }); // Rack and Bin Type empty
    });
    await test.step("Step 2", async () => {
      await bmPage.trySave();

      await bmPage.expectFieldErrors(["rack", "binType", "name"], STD_MESSAGES.required);
      await bmPage.expectFormStillOpen(); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM96-013 Detail view after Create refused"));
    });
  });

  test("TC-MOM96-014 Text over the maximum length is refused under the field", { tag: ["@negative", "@TC-MOM96-014"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const typed = binInput(data, "DS-MOM96-33");
    const length = lengths(typed);
    // DS-MOM96-33 must be longer than each limit, or the test proves nothing: Blocked, not Fail.
    for (const [field, max] of Object.entries(BM_MAX_LENGTH) as [TextLimit, number][]) {
      requireData(length[field] > max, `DS-MOM96-33 ${field} has ${length[field]} characters, needs more than ${max}.`);
    }

    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.startCreate(typed, { typeText: true });
    });
    await test.step("Step 2", async () => {
      await bmPage.trySave();

      await bmPage.expectFieldErrorsEach({
        name: maxLengthMessage(BM_MAX_LENGTH.name, length.name),
        equipmentType: maxLengthMessage(BM_MAX_LENGTH.equipmentType, length.equipmentType),
        materialStorageClass: maxLengthMessage(BM_MAX_LENGTH.materialStorageClass, length.materialStorageClass),
        description: maxLengthMessage(BM_MAX_LENGTH.description, length.description),
        remark: maxLengthMessage(BM_MAX_LENGTH.remark, length.remark),
      });
      await bmPage.expectFormStillOpen(); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM96-014 Detail view after Create refused"));
    });
  });

  test("TC-MOM96-016 The name is saved trimmed", { tag: ["@positive", "@TC-MOM96-016"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Name of DS-MOM96-32 typed with one space before and after.");
    const bin = binInput(data, "DS-MOM96-32");

    await test.step("Step 1-2", async () => {
      await createBin(data, "DS-MOM96-32", { ...bin, name: ` ${bin.name} ` }); // H6 title = trimmed name
      await bmPage.openDetail(bin.name);
      await bmPage.expectDetail({ name: bin.name });

      await attachScreenshot(page, testInfo, shot("TC-MOM96-016 Detail view after Create"));
    });
  });

  test("TC-MOM96-017 Duplicate name on any rack is refused, ignoring case, also against an inactive bin", { tag: ["@negative", "@TC-MOM96-017"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Names of DS-MOM96-19 and DS-MOM96-20 typed in lower case; step 1 also with one space before and after. Rack of DS-MOM96-32 replaced by DS-MOM96-09.");
    const active = nameOf(data, "DS-MOM96-19");
    const inactive = nameOf(data, "DS-MOM96-20");

    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.startCreate(binInput(data, "DS-MOM96-32", {
        rack: rackOpt(data, "DS-MOM96-05", "DS-MOM96-09"),
        name: ` ${active.toLowerCase()} `,
      }));
      await bmPage.trySave();
      await bmPage.expectToast(duplicateName(active.toLowerCase(), active)); // toast in the UI (FSD: modal)
      await attachScreenshot(page, testInfo, shot("TC-MOM96-017 Step 1 Detail view after Create refused"));
    });

    await test.step("Step 2", async () => {
      await bmPage.fill({ name: inactive.toLowerCase() }); // same form
      await bmPage.trySave();
      await bmPage.expectToast(duplicateName(inactive.toLowerCase(), inactive));
      await attachScreenshot(page, testInfo, shot("TC-MOM96-017 Step 2 Detail view after Create refused"));

      await bmPage.open(); // nothing is saved (exact, case-sensitive match)
      await bmPage.expectNotInList(active.toLowerCase());
      await bmPage.expectNotInList(inactive.toLowerCase());
    });
  });

  test("TC-MOM96-019 A selected rack that is deleted before Save is refused", { tag: ["@negative", "@TC-MOM96-019"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "admin2" }] }, async ({ page, data, asUser }, testInfo) => {
    const bin = binInput(data, "DS-MOM96-32", { rack: rackOpt(data, "DS-MOM96-03", "DS-MOM96-12") });

    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.startCreate(bin);
    });
    await test.step("Step 2", async () => {
      await data.remove("DS-MOM96-12", await asUser(OTHER_USER)); // another user (own login), by record number
    });
    await test.step("Step 3", async () => {
      await bmPage.trySave();

      await bmPage.expectFieldErrors(["rack"], STD_MESSAGES.recordNotExist);
      await bmPage.expectFormStillOpen(); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM96-019 Detail view after Create refused"));
    });
  });

  test("TC-MOM96-020 A rack in a storage location that is not bin managed is refused", { tag: ["@negative", "@TC-MOM96-020"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const bin = binInput(data, "DS-MOM96-32", { rack: rackOpt(data, "DS-MOM96-06", "DS-MOM96-10") });

    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.startCreate(bin);
    });
    await test.step("Step 2", async () => {
      await bmPage.trySave();
      await bmPage.expectMessage(BM_MESSAGES.notBinManaged(nameOf(data, "DS-MOM96-06"), nameOf(data, "DS-MOM96-10")));
      await attachScreenshot(page, testInfo, shot("TC-MOM96-020 Detail view after Create refused"));

      await bmPage.open(); // nothing is saved
      await bmPage.expectNotInList(bin.name);
    });
  });

  test("TC-MOM96-022 A digi tag linked to another bin, active or inactive, is refused", { tag: ["@negative", "@TC-MOM96-022"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const bin = binInput(data, "DS-MOM96-32", { digiTag: dtOpt(data, "DS-MOM96-14") });

    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.startCreate(bin);
      await bmPage.trySave();
      await bmPage.expectToast(duplicateDigiTag(data, "DS-MOM96-14")); // used by active DS-MOM96-19
      await attachScreenshot(page, testInfo, shot("TC-MOM96-022 Step 1 Detail view after Create refused"));
    });

    await test.step("Step 2", async () => {
      await bmPage.fill({ digiTag: dtOpt(data, "DS-MOM96-18") }); // used by inactive DS-MOM96-20
      await bmPage.trySave();
      await bmPage.expectToast(duplicateDigiTag(data, "DS-MOM96-18"));
      await attachScreenshot(page, testInfo, shot("TC-MOM96-022 Step 2 Detail view after Create refused"));

      await bmPage.open(); // nothing is saved
      await bmPage.expectNotInList(bin.name);
    });
  });

  test("TC-MOM96-023 A digi tag in another area is not offered, and the API refuses it", { tag: ["@negative", "@TC-MOM96-023"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    partial("Step 3 (create request through the API with Digi Tag DS-MOM96-15, FR-100 message) is not automated: no API client yet.");
    const bin = binInput(data, "DS-MOM96-32"); // Rack DS-MOM96-07, area DS-MOM96-01

    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.startCreate(bin);
    });
    await test.step("Step 2", async () => {
      const other = data.get("DS-MOM96-15").value("Shelf ID"); // area DS-MOM96-02
      await bmPage.expectDigiTagOptions(other, [], other);

      await attachScreenshot(page, testInfo, shot("TC-MOM96-023 Step 2 Detail view (New)"));
    });
  });

  test("TC-MOM96-024 Saving fails", { tag: ["@negative", "@TC-MOM96-024"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const bin = binInput(data, "DS-MOM96-32");

    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.startCreate(bin);
    });
    await test.step("Step 2", async () => {
      const stop = await failApi(page, BM_API, ["POST", "PUT"]);

      await bmPage.trySave();
      await bmPage.expectMessage(BM_MESSAGES.saveFailed); // place of the message not in the FSD
      await attachScreenshot(page, testInfo, shot("TC-MOM96-024 Detail view after Create failed"));

      await stop();
      await bmPage.open();
      await bmPage.expectNotInList(bin.name); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM96-024 List view"));
    });
  });

  // ---------- 9.2.3 Edit ----------

  test("TC-MOM96-025 Edit every editable field", { tag: ["@positive", "@TC-MOM96-025"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("\" X\" added to the Name of DS-MOM96-23 (FSD step 2).");
    const old = nameOf(data, "DS-MOM96-23");
    const changes: Partial<BinMaster> = {
      binType: "Asset",
      digiTag: dtOpt(data, "DS-MOM96-13"),
      name: `${old} X`,
      equipmentType: "Jig",
      materialStorageClass: "Cold",
      highValue: true,
      highVolume: true,
      description: "Low shelf",
      remark: "Moved",
    };

    await test.step("Step 1-3", async () => {
      await bmPage.open();
      await bmPage.update(old, changes);
    });

    await test.step("Step 4", async () => {
      await bmPage.openDetail(changes.name!);
      await bmPage.expectDetail({ ...changes, rack: rackOpt(data, "DS-MOM96-03", "DS-MOM96-07") });
      await attachScreenshot(page, testInfo, shot("TC-MOM96-025 Detail view after Update"));

      await bmPage.clickEdit(); // the flags are read on the Edit form
      await bmPage.expectFormFlags({ highValue: true, highVolume: true });
    });
  });

  test("TC-MOM96-027 Rename to a name that another bin has", { tag: ["@negative", "@TC-MOM96-027"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Name of DS-MOM96-19 typed in lower case.");
    const name = nameOf(data, "DS-MOM96-23");
    const taken = nameOf(data, "DS-MOM96-19");

    await test.step("Step 1-2", async () => {
      await bmPage.open();
      await bmPage.startEdit(name, { name: taken.toLowerCase() });
    });
    await test.step("Step 3", async () => {
      await bmPage.trySave();
      await bmPage.expectToast(duplicateName(taken.toLowerCase(), taken));
      await attachScreenshot(page, testInfo, shot("TC-MOM96-027 Detail view after Update refused"));

      await bmPage.open(); // nothing is saved
      await bmPage.expectInList(name);
    });
  });

  test("TC-MOM96-028 A bin whose rack became inactive can be saved when the rack is not changed", { tag: ["@positive", "@TC-MOM96-028"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const name = nameOf(data, "DS-MOM96-21");
    const rack = rackOpt(data, "DS-MOM96-03", "DS-MOM96-11");

    await test.step("Step 1", async () => {
      await bmPage.openDetail(name);
      await bmPage.expectDetail({ rack });
    });
    await test.step("Step 2", async () => {
      await bmPage.clickEdit(); // Rack not changed
      await bmPage.fill({ remark: "Checked" });
    });
    await test.step("Step 3", async () => {
      await bmPage.saveForm(name);
    });
    await test.step("Step 4", async () => {
      await bmPage.openDetail(name);
      await bmPage.expectDetail({ rack, remark: "Checked" });

      await attachScreenshot(page, testInfo, shot("TC-MOM96-028 Detail view after Update"));
    });
  });

  test("TC-MOM96-029 A bin whose digi tag became inactive can be saved, but not changed to another inactive digi tag", { tag: ["@negative", "@TC-MOM96-029"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    partial("Step 4 (update request through the API with digi tag DS-MOM96-16) is not automated: no API client yet.");
    const name = nameOf(data, "DS-MOM96-22");
    const digiTag = dtOpt(data, "DS-MOM96-17");

    await test.step("Step 1", async () => {
      await bmPage.openDetail(name);
      await bmPage.expectDetail({ digiTag });
    });
    await test.step("Step 2", async () => {
      await bmPage.clickEdit(); // Digi Tag not changed
      await bmPage.fill({ remark: "Checked" });
    });
    await test.step("Step 3", async () => {
      await bmPage.saveForm(name);
      await bmPage.expectDetail({ digiTag, remark: "Checked" });

      await attachScreenshot(page, testInfo, shot("TC-MOM96-029 Step 3 Detail view after Update"));
    });
  });

  test("TC-MOM96-031 Change the rack to another storage location", { tag: ["@positive", "@TC-MOM96-031"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const name = nameOf(data, "DS-MOM96-23");
    const rack = rackOpt(data, "DS-MOM96-04", "DS-MOM96-08");

    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.startEdit(name, { rack });
    });
    await test.step("Step 2", async () => {
      await bmPage.saveForm(name);
    });
    await test.step("Step 3", async () => {
      await bmPage.openDetail(name);
      await bmPage.expectDetail({ rack });

      await attachScreenshot(page, testInfo, shot("TC-MOM96-031 Detail view after Update"));
    });
  });

  test("TC-MOM96-032 Move a bin to another area together with a digi tag of that area", { tag: ["@positive", "@TC-MOM96-032"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const name = nameOf(data, "DS-MOM96-19");
    const changes = { rack: rackOpt(data, "DS-MOM96-05", "DS-MOM96-09"), digiTag: dtOpt(data, "DS-MOM96-15") };

    await test.step("Step 1-2", async () => {
      await bmPage.open();
      await bmPage.startEdit(name, changes);
    });
    await test.step("Step 3", async () => {
      await bmPage.saveForm(name);
      await bmPage.expectDetail(changes);

      await attachScreenshot(page, testInfo, shot("TC-MOM96-032 Detail view after Update"));
    });
  });

  test("TC-MOM96-033 Change the rack to a storage location that is not bin managed", { tag: ["@negative", "@TC-MOM96-033"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const name = nameOf(data, "DS-MOM96-23");

    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.startEdit(name, { rack: rackOpt(data, "DS-MOM96-06", "DS-MOM96-10") });
    });
    await test.step("Step 2", async () => {
      await bmPage.trySave();
      await bmPage.expectMessage(BM_MESSAGES.notBinManaged(nameOf(data, "DS-MOM96-06"), nameOf(data, "DS-MOM96-10")));
      await bmPage.expectFormStillOpen();
      await attachScreenshot(page, testInfo, shot("TC-MOM96-033 Detail view after Update refused"));

      await bmPage.openDetail(name); // nothing is saved
      await bmPage.expectDetail({ rack: rackOpt(data, "DS-MOM96-03", "DS-MOM96-07") });
    });
  });

  test("TC-MOM96-034 Move a bin with a digi tag to another area without changing the digi tag", { tag: ["@negative", "@TC-MOM96-034"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const name = nameOf(data, "DS-MOM96-19");

    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.startEdit(name, { rack: rackOpt(data, "DS-MOM96-05", "DS-MOM96-09") });
    });
    await test.step("Step 2", async () => {
      await bmPage.trySave();
      await bmPage.expectMessage(BM_MESSAGES.digiTagArea(
        dtShown(data, "DS-MOM96-14"),
        nameOf(data, "DS-MOM96-01"),
        nameOf(data, "DS-MOM96-09"),
        nameOf(data, "DS-MOM96-02"),
      ));
      await bmPage.expectFormStillOpen();
      await attachScreenshot(page, testInfo, shot("TC-MOM96-034 Detail view after Update refused"));

      await bmPage.openDetail(name); // nothing is saved
      await bmPage.expectDetail({ rack: rackOpt(data, "DS-MOM96-03", "DS-MOM96-07") });
    });
  });

  test("TC-MOM96-035 Save a bin that another user deleted", { tag: ["@negative", "@TC-MOM96-035"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "admin2" }] }, async ({ page, data, asUser }, testInfo) => {
    const name = nameOf(data, "DS-MOM96-25");

    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.startEdit(name, {});
    });
    await test.step("Step 2", async () => {
      await data.remove("DS-MOM96-25", await asUser(OTHER_USER)); // another user (own login)
    });
    await test.step("Step 3", async () => {
      await bmPage.fill({ remark: "By tester" });
      await bmPage.trySave();
      await bmPage.expectToastWithTitle(STD_TOASTS.deleted.title, STD_TOASTS.deleted.text);
      await attachScreenshot(page, testInfo, shot("TC-MOM96-035 Step 3 Detail view after Update refused")); // right after the toast
    });
    await test.step("Step 4", async () => {
      await bmPage.expectFormStillOpen(); // toast: the page stays, no "Back to List"
      await bmPage.open();
      await bmPage.expectNotInList(name);

      await attachScreenshot(page, testInfo, shot("TC-MOM96-035 Step 4 List view"));
    });
  });

  test("TC-MOM96-036 Save a bin that another user changed after it was opened", { tag: ["@negative", "@TC-MOM96-036"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "admin2" }] }, async ({ page, data, asUser }, testInfo) => {
    const otherName = fullNameOf(OTHER_USER);
    if (!otherName) {
      partial(`Step 3 ({User} is the other user) is not checked: ${OTHER_USER.toUpperCase()}_FULL_NAME is not set.`);
    }
    const name = nameOf(data, "DS-MOM96-23");

    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.startEdit(name, {});
    });
    await test.step("Step 2", async () => {
      const other = new BinMastersPage(await asUser(OTHER_USER)); // another user (own login)
      await other.open();
      await other.update(name, { description: "By B" });
    });
    await test.step("Step 3", async () => {
      await bmPage.fill({ remark: "By tester" });
      await bmPage.trySave();
      await bmPage.expectDialogWithTitle(STD_DIALOGS.outdated.title, STD_DIALOGS.outdated.text);
      if (otherName) {
        // "This record was changed by {User} on {Date Time} ..." — {User} = the other user.
        await bmPage.expectDialogWithTitle(STD_DIALOGS.outdated.title, [`This record was changed by ${otherName} on`]);
      }
      await attachScreenshot(page, testInfo, shot("TC-MOM96-036 Step 3 Detail view after Update refused"));
    });
    await test.step("Step 4", async () => {
      await bmPage.confirmDialog("Reload");
      await bmPage.expectFormStillOpen(); // stays in edit mode
      await bmPage.expectFormValues({ description: "By B", remark: "" }); // own change dropped

      await attachScreenshot(page, testInfo, shot("TC-MOM96-036 Step 4 Detail view"));
    });
  });

  // ---------- 9.2.5 Delete ----------

  test("TC-MOM96-038 Delete an unused bin from its page", { tag: ["@positive", "@TC-MOM96-038"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const name = nameOf(data, "DS-MOM96-25");

    await test.step("Step 1-3", async () => {
      await bmPage.deleteFromDetail(name); // checks "Delete 1 Record?"
      data.removedByTest("DS-MOM96-25");
      await attachScreenshot(page, testInfo, shot("TC-MOM96-038 Step 3 List view after Delete"));
    });
    await test.step("Step 4", async () => {
      await bmPage.showInactiveOnly(); // deleted, not set inactive
      await bmPage.expectNotInList(name);

      await attachScreenshot(page, testInfo, shot("TC-MOM96-038 Step 4 List view after Delete"));
    });
  });

  test("TC-MOM96-039 Delete several unused bins from the list", { tag: ["@positive", "@TC-MOM96-039"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    partial("Step 1 (Delete not enabled with no row ticked) is not automated: its disabled state is not confirmed with FE.");
    const sets = ["DS-MOM96-25", "DS-MOM96-26"];

    await test.step("Step 2-4", async () => {
      await bmPage.open();
      await bmPage.delete(sets.map((ds) => nameOf(data, ds))); // checks "Delete 2 Records?"
      for (const ds of sets) data.removedByTest(ds);

      await attachScreenshot(page, testInfo, shot("TC-MOM96-039 List view after Delete"));
    });
  });

  test("TC-MOM96-040 Cancel the delete confirmation", { tag: ["@positive", "@TC-MOM96-040"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    await test.step("Step 1-3", async () => {
      await bmPage.open();
      await bmPage.cancelDelete(["DS-MOM96-25", "DS-MOM96-26"].map((ds) => nameOf(data, ds)));

      await attachScreenshot(page, testInfo, shot("TC-MOM96-040 List view after Cancel Delete"));
    });
  });

  test("TC-MOM96-044 Delete from the list a bin that another user deleted", { tag: ["@negative", "@TC-MOM96-044"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "admin2" }] }, async ({ page, data, asUser }, testInfo) => {
    partial("Record Deleted is a toast and the page stays: the list is reloaded by the script, so an automatic list refresh is not checked.");
    const gone = nameOf(data, "DS-MOM96-25");
    const kept = nameOf(data, "DS-MOM96-26");

    await test.step("Step 1", async () => {
      await bmPage.open();
    });
    await test.step("Step 2", async () => {
      await data.remove("DS-MOM96-25", await asUser(OTHER_USER)); // another user (own login)
    });
    await test.step("Step 3-4", async () => {
      await bmPage.tryDelete([gone, kept]);
      await bmPage.expectToastWithTitle(STD_TOASTS.deleted.title, STD_TOASTS.deleted.text);
      await attachScreenshot(page, testInfo, shot("TC-MOM96-044 Step 4 List view after Delete refused"));

      await bmPage.open();
      await bmPage.expectNotInList(gone);
      await bmPage.expectInList(kept); // all or none: nothing is deleted

      await attachScreenshot(page, testInfo, shot("TC-MOM96-044 List view"));
    });
  });

  test("TC-MOM96-045 Delete fails", { tag: ["@negative", "@TC-MOM96-045"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const name = nameOf(data, "DS-MOM96-26");

    await test.step("Step 1", async () => {
      await bmPage.openDetail(name);
    });
    await test.step("Step 2", async () => {
      // Delete may be sent as DELETE or as POST (several ids): fail both.
      const stop = await failApi(page, BM_API, ["DELETE", "POST"]);
      await bmPage.clickDetailDelete();
      await bmPage.confirmDialog("Delete");
      await bmPage.expectMessage(BM_MESSAGES.saveFailed);
      await attachScreenshot(page, testInfo, shot("TC-MOM96-045 Detail view after Delete failed"));

      await stop();
      await bmPage.open();
      await bmPage.expectInList(name); // nothing is deleted

      await attachScreenshot(page, testInfo, shot("TC-MOM96-045 List view"));
    });
  });

  // ---------- 9.2.7 Authorization ----------
  // AUTOMATION_RULES_TCMS 13.10: control step as the default user first, then the user under test.

  test("TC-MOM96-047 A user without the Read action cannot see the menu", { tag: ["@negative", "@TC-MOM96-047"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "noread" }] }, async ({ page, data: _noDataSets, asUser }, testInfo) => {
    const home = homePathOf("noread");
    requireData(home, "NOREAD_HOME_PATH is not set: the one page user noread can open (docs/TEST_USERS.md).");

    await test.step("Control: a user with Read sees the menu", async () => {
      await bmPage.open();
      await new AccessPage(page).expectMenuShown(bmMenu(), true);
    });

    await test.step("Step 1", async () => {
      const noReadPage = await asUser("noread"); // no Read on Bin Masters
      await noReadPage.goto(home);
      await new AccessPage(noReadPage).expectMenuShown(bmMenu(), false);

      await attachScreenshot(noReadPage, testInfo, shot("TC-MOM96-047 Step 1 Burger menu without Read"));
    });
  });

  test("TC-MOM96-048 Buttons are hidden for a Read only user", { tag: ["@negative", "@TC-MOM96-048"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "readonly" }] }, async ({ page, data, asUser }, testInfo) => {
    partial(LIST_DELETE_PARTIAL);
    partial("Step 1 (Export not shown) is not automated: the Export button locator is not in BasePage / AccessPage yet.");
    partial("Step 2 (Save not shown) is not checked separately: Save shows only in edit mode, which needs Edit (checked hidden).");
    const name = nameOf(data, "DS-MOM96-19");
    const admin = new AccessPage(page);

    await test.step("Control: a user with every action sees the buttons", async () => {
      await bmPage.open();
      await admin.expectNewAction(true);
      await admin.expectListDeleteAction(true, "Name", name);
      await bmPage.openDetail(name);
      await admin.expectEditAction(true);
      await admin.expectDetailDeleteAction(true);
    });

    const readOnlyPage = await asUser("readonly");
    const readOnlyBm = new BinMastersPage(readOnlyPage);
    const readOnly = new AccessPage(readOnlyPage);

    await test.step("Step 1", async () => {
      await readOnlyBm.open();
      await readOnly.expectNewAction(false);
      await readOnly.expectListDeleteAction(false, "Name", name);

      await attachScreenshot(readOnlyPage, testInfo, shot("TC-MOM96-048 Step 1 List view (Read only)"));
    });

    await test.step("Step 2", async () => {
      await readOnlyBm.openDetail(name);
      await readOnly.expectEditAction(false);
      await readOnly.expectDetailDeleteAction(false);

      await attachScreenshot(readOnlyPage, testInfo, shot("TC-MOM96-048 Step 2 Detail view (Read only)"));
    });
  });

  // ---------- 9.2.8 Changes from Other Menus (expected results pending SA confirmation) ----------

  test("TC-MOM96-053 A bin whose rack moved to a storage location that is not bin managed cannot be saved", { tag: ["@negative", "@TC-MOM96-053"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const bin = nameOf(data, "DS-MOM96-38");
    const rack = nameOf(data, "DS-MOM96-36");
    const sl = nameOf(data, "DS-MOM96-06");

    await test.step("Step 1", async () => {
      const rmPage = new RackMastersPage(page);
      await rmPage.open();
      await rmPage.update(rack, undefined, { storageLocation: storageLocationOption(sl, nameOf(data, "DS-MOM96-01")) });
    });
    await test.step("Step 2", async () => {
      await bmPage.openDetail(bin);
      await bmPage.expectDetail({ rack: rackOption(rack, sl) });
      await bmPage.clickEdit(); // Rack not changed
      await bmPage.fill({ remark: "Checked" });
    });
    await test.step("Step 3", async () => {
      await bmPage.trySave();
      await bmPage.expectMessage(BM_MESSAGES.notBinManaged(sl, rack));
      await bmPage.expectFormStillOpen(); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM96-053 Step 3 Detail view after Update refused"));
    });
  });

  test("TC-MOM96-054 A bin whose rack moved to another area cannot be saved with its digi tag", { tag: ["@negative", "@TC-MOM96-054"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const bin = nameOf(data, "DS-MOM96-38");
    const rack = nameOf(data, "DS-MOM96-36");

    await test.step("Step 1", async () => {
      const rmPage = new RackMastersPage(page);
      await rmPage.open();
      await rmPage.update(rack, undefined, {
        storageLocation: storageLocationOption(nameOf(data, "DS-MOM96-05"), nameOf(data, "DS-MOM96-02")),
      });
    });
    await test.step("Step 2", async () => {
      await bmPage.openDetail(bin);
      await bmPage.clickEdit(); // Rack and Digi Tag not changed
      await bmPage.fill({ remark: "Checked" });
    });
    await test.step("Step 3", async () => {
      await bmPage.trySave();
      await bmPage.expectMessage(BM_MESSAGES.digiTagArea(
        dtShown(data, "DS-MOM96-37"),
        nameOf(data, "DS-MOM96-01"),
        rack,
        nameOf(data, "DS-MOM96-02"),
      ));
      await bmPage.expectFormStillOpen(); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM96-054 Step 3 Detail view after Update refused"));
    });
  });

  test("TC-MOM96-055 A bin whose storage location moved to another area cannot be saved with its digi tag", { tag: ["@negative", "@TC-MOM96-055"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const bin = nameOf(data, "DS-MOM96-38");

    await test.step("Step 1", async () => {
      const slPage = new StorageLocationsPage(page);
      await slPage.open();
      await slPage.update(nameOf(data, "DS-MOM96-35"), { area: nameOf(data, "DS-MOM96-02") });
    });
    await test.step("Step 2", async () => {
      await bmPage.openDetail(bin);
      await bmPage.clickEdit(); // Rack and Digi Tag not changed
      await bmPage.fill({ remark: "Checked" });
    });
    await test.step("Step 3", async () => {
      await bmPage.trySave();
      await bmPage.expectMessage(BM_MESSAGES.digiTagArea(
        dtShown(data, "DS-MOM96-37"),
        nameOf(data, "DS-MOM96-01"),
        nameOf(data, "DS-MOM96-36"),
        nameOf(data, "DS-MOM96-02"),
      ));
      await bmPage.expectFormStillOpen(); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM96-055 Step 3 Detail view after Update refused"));
    });
  });

  test("TC-MOM96-056 An inactive bin set active again after its storage location stopped being bin managed cannot be saved", { tag: ["@negative", "@TC-MOM96-056"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "admin2" }] }, async ({ page, data, asUser }, testInfo) => {
    const bin = nameOf(data, "DS-MOM96-41");
    const sl = nameOf(data, "DS-MOM96-39");

    await test.step("Step 1", async () => {
      const slPage = new StorageLocationsPage(page);
      await slPage.open();
      await slPage.update(sl, { binManaged: false }); // allowed: MOM-113 FR-90 counts active bins only
    });
    await test.step("Step 2", async () => {
      // Another user (own login) activates the bin of this run with the general active/inactive process.
      const other = new BinMastersPage(await asUser(OTHER_USER));
      await other.open();
      await other.showInactiveOnly();
      await other.activate("Name", [bin]);
    });
    await test.step("Step 3", async () => {
      await bmPage.openDetail(bin);
      await bmPage.clickEdit();
      await bmPage.fill({ remark: "Checked" });
    });
    await test.step("Step 4", async () => {
      await bmPage.trySave();
      await bmPage.expectMessage(BM_MESSAGES.notBinManaged(sl, nameOf(data, "DS-MOM96-40")));
      await bmPage.expectFormStillOpen(); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM96-056 Step 4 Detail view after Update refused"));
    });
  });
});