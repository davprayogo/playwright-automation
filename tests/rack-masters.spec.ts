/**
 * MOM-95 Rack Masters — automation of FSD Section 9.2, run by TCMS (ZSN_ETCMS001).
 * Built from the MOM-95 FSD revision of 09 Dec 2026 (Section 9: DS-MOM95-01..22, TC-MOM95-001..043).
 * TC IDs follow the FSD: the same ID = the same test objective (TCMS key).
 *
 * TEST DATA: only from the TCMS run setup file (RUN_SETUP_FILE), through `data.get("DS-MOM95-..")`.
 * The script makes no value: no uid(), no Date.now(). The provider creates the Setup data sets
 * before the test body and deletes what it created by record number after the test. A test that
 * creates an Input data set calls `data.created(ds)` on its rack page.
 * Bins (DS-MOM95-16..19) are created by the Bin Masters adapter; their rack must be in a bin managed
 * storage location (MOM-96), so DS-MOM95-03 has Bin Managed Yes.
 *
 * USERS (src/core/users.ts, docs/TEST_USERS.md, AUTOMATION_RULES_TCMS 13.10):
 *  - `page` = default user (admin): setup, cleanup, every test without another user, and the
 *    control step of the authorization tests.
 *  - asUser("admin2"): "another user" of 017, 018, 024, 027, 028, 029 (step 3), 035
 *    (own account: Data Outdated names it).
 *  - asUser("noread"): 038 (opens NOREAD_HOME_PATH first). asUser("readonly"): 039.
 *  A user whose credentials are not set ends the test Blocked (no session), not Fail.
 *
 * Tags: @positive / @negative (FSD Type) and @TC-MOM95-xxx (TCMS selects by ID).
 * Annotation tc-version = the MOM-95 test case version the script was built from. All "1".
 * Variations (lower case, spaces around, values from another data set, text added) are made in
 * the script from the TCMS values; each test that uses one says so in a "variation" annotation.
 *
 * Automated:
 *  - @positive: 001, 002, 005, 006, 009, 010, 014, 016, 020, 023, 025, 029, 030, 031, 032
 *  - @negative: 007, 008, 011, 012, 015, 017, 018, 019, 021, 022, 024, 026, 027, 028,
 *               033, 034, 035, 036, 038, 039
 *  Partial (see the "partial" annotation in each test): 005, 009, 021, 028 (when ADMIN2_FULL_NAME
 *  is not set), 031, 039.
 *  May end Blocked by data: 012 when DS-MOM95-21 is sent as prose (not over the limits, TCMS-F04).
 *
 * Not automated (Manual in TCMS: no @TC tag):
 *  - 003, 004 (Quick Search: its DOM / test ids are not known yet; 004 needs it to limit the rows)
 *  - 013, 040–043 (API requests: no API client yet)
 *  - 037 (export download: no BasePage function yet)
 *
 * Differences from the FSD Section 9 text (confirmed Lumina UI, AUTOMATION_RULES 7, 10.2, 10.3):
 *  - Delete confirmation "Delete 1 Record?" / "Delete {n} Records?" (FSD: "Delete rack {Name}?",
 *    "Delete {N} racks?").
 *  - Duplicate name: toast (FSD: modal "Duplicate Record"). {Storage Location} in the text is
 *    "{name} - {area}" or the name only: both accepted until confirmed.
 *  - List / rack page fails to load: the standard text (expectLoadFailed), not FR-10 / FR-20.
 *  - Record Deleted (027, 035): toast with a title (expectToastWithTitle, confirmed 21 Dec 2026;
 *    FSD: modal). The page stays where it was (no "Back to List").
 * Server errors: simulated with failApi(). Retries must be 0 in TCMS runs.
 */
import { test } from "@tcms/fixtures";
import type { DataProvider } from "@tcms/dataProvider";
import { requireData } from "@tcms/errors";
import { toRackMaster } from "@menus/rack-masters/rack-master.tcms";
import type { RackMaster } from "@menus/rack-masters/rack-master.data";
import {
  RM_LIST_COLUMNS,
  RM_MAX_LENGTH,
  RM_MESSAGES,
  RackMastersPage,
  storageLocationOption,
} from "@menus/rack-masters/RackMastersPage";
import { BinMastersPage, rackOption } from "@menus/bin-masters/BinMastersPage";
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
const RM_API = /rack/i;

/** Burger menu group of this menu (FSD Section 7.4: Master Data > Plant Structures > Rack Masters). */
const RM_GROUP = "Plant Structures";

/** "Another user": a second account, not a second page of the same login. */
const OTHER_USER: UserName = "admin2";

const shot = (step: string) => `Rack Masters - ${step}`;

test.describe("MOM-95 Rack Masters", () => {
  let rmPage: RackMastersPage;

  /** This menu in the burger menu: the group above, the path of the Page Object. */
  const rmMenu = (): MenuRef => ({ group: RM_GROUP, path: rmPage.path });

  /** Name of a data set (storage location, area, rack or bin). */
  const nameOf = (data: DataProvider, ds: string) => data.get(ds).value("Name");

  /** Storage Location option text "{storage location} - {area}" of two data sets. */
  const option = (data: DataProvider, slDs: string, areaDs: string) =>
    storageLocationOption(nameOf(data, slDs), nameOf(data, areaDs));

  /** Page Object data of a rack data set, with test-specific changes. */
  const rackInput = (data: DataProvider, ds: string, changes: Partial<RackMaster> = {}): RackMaster => ({
    ...toRackMaster(data.get(ds).values),
    ...changes,
  });

  /** Create the rack of an Input data set through the menu, and hand it to cleanup. */
  const createRack = async (data: DataProvider, ds: string, rack: RackMaster) => {
    await rmPage.open();
    await rmPage.create(rack);
    await data.created(ds);
  };

  /** Duplicate toast. {Storage Location}: option text or name only (not confirmed), {Name}: as typed, trimmed. */
  const duplicate = (slOption: string, slName: string, typedName: string) =>
    duplicateRecordMessage([
      ["Storage Location", [slOption, slName]],
      ["Name", typedName.trim()],
    ]);

  const partial = (description: string) =>
    test.info().annotations.push({ type: "partial", description });
  const variation = (description: string) =>
    test.info().annotations.push({ type: "variation", description });

  test.beforeEach(async ({ page }) => {
    rmPage = new RackMastersPage(page);
    // Leaving a refused form may raise a browser "leave page?" prompt: accept it.
    page.on("dialog", (dialog) => dialog.accept());
  });

  test.afterEach(async ({ page }) => {
    // The data cleanup runs after this hook, in the `data` fixture, by record number.
    // Pages of other users (asUser) are closed by the fixture.
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  // ---------- 9.2.1 List and Detail ----------

  test("TC-MOM95-001 The list shows active racks with the default columns", { tag: ["@positive", "@TC-MOM95-001"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const rack = data.get("DS-MOM95-08");

    await test.step("Step 1", async () => {
      await rmPage.open();
      await rmPage.expectListColumns([...RM_LIST_COLUMNS]);
      await rmPage.expectRack(rack.value("Name"), {
        Area: nameOf(data, "DS-MOM95-01"),
        "Storage Location": nameOf(data, "DS-MOM95-03"),
        Description: rack.value("Description"),
        Remark: rack.value("Remark"),
        Active: true,
      });
      await rmPage.expectNotInList(nameOf(data, "DS-MOM95-09")); // hidden by the default filter

      await attachScreenshot(page, testInfo, shot("TC-MOM95-001 List view"));
    });
  });

  test("TC-MOM95-002 Inactive racks show with the Custom Filter Active = No", { tag: ["@positive", "@TC-MOM95-002"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const active = nameOf(data, "DS-MOM95-08");
    const inactive = nameOf(data, "DS-MOM95-09");

    await test.step("Step 1", async () => {
      await rmPage.open();
    });
    await test.step("Step 2", async () => {
      await rmPage.showInactiveOnly(); // Custom Filter Active = FALSE (UI option text)
      await rmPage.expectRack(inactive, { Active: false });
      await rmPage.expectNotInList(active);

      await attachScreenshot(page, testInfo, shot("TC-MOM95-002 Step 2 List view"));
    });
  });

  test("TC-MOM95-005 The rack page shows every field, and Area and Active are read only", { tag: ["@positive", "@TC-MOM95-005"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    partial("Step 3 (Area and Active read only on Edit) is not automated: they have no input locator.");
    const rack = data.get("DS-MOM95-08");

    await test.step("Step 1", async () => {
      await rmPage.openDetail(rack.value("Name"));
      await rmPage.expectDetail({
        name: rack.value("Name"),
        storageLocation: option(data, "DS-MOM95-03", "DS-MOM95-01"),
        area: nameOf(data, "DS-MOM95-01"),
        description: rack.value("Description"),
        remark: rack.value("Remark"),
      });

      await attachScreenshot(page, testInfo, shot("TC-MOM95-005 Step 1 Detail view"));
    });
  });

  test("TC-MOM95-006 Area follows the area of the storage location", { tag: ["@positive", "@TC-MOM95-006"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const rack = nameOf(data, "DS-MOM95-13");
    const sloc = nameOf(data, "DS-MOM95-05");
    const newArea = nameOf(data, "DS-MOM95-02");

    await test.step("Step 1", async () => {
      const slPage = new StorageLocationsPage(page); // step 1
      await slPage.open();
      await slPage.update(sloc, { area: newArea });
    });

    await test.step("Step 2", async () => {
      await rmPage.open(); // step 2
      // DS-MOM95-08 (a dependency of DS-MOM95-13) has the same name: match the row by its cells.
      await rmPage.expectRowInList(rack, sloc, newArea);
      await attachScreenshot(page, testInfo, shot("TC-MOM95-006 Step 2 List view"));
    });

    await test.step("Step 3", async () => {
      await rmPage.openDetail(rack, sloc); // step 3
      await rmPage.expectDetail({ storageLocation: storageLocationOption(sloc, newArea), area: newArea });

      await attachScreenshot(page, testInfo, shot("TC-MOM95-006 Step 3 Detail view"));
    });
  });

  test("TC-MOM95-007 The list fails to load", { tag: ["@negative", "@TC-MOM95-007"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data: _noDataSets }, testInfo) => {
    await failApi(page, RM_API, ["GET"]);

    await test.step("Step 1", async () => {
      await rmPage.goto(rmPage.path);
      await rmPage.expectLoadFailed(); // standard text, not the FSD FR-10 text

      await attachScreenshot(page, testInfo, shot("TC-MOM95-007 List view"));
    });
  });

  test("TC-MOM95-008 The rack page fails to load", { tag: ["@negative", "@TC-MOM95-008"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    await test.step("Step 1", async () => {
      await rmPage.open();
      await failApi(page, RM_API, ["GET"]);
      await rmPage.openDetailByColumn("Name", nameOf(data, "DS-MOM95-08"));
      await rmPage.expectLoadFailed(); // standard text, not the FSD FR-20 text

      await attachScreenshot(page, testInfo, shot("TC-MOM95-008 Detail view"));
    });
  });

  // ---------- 9.2.2 Create ----------

  test("TC-MOM95-009 Create a rack with all fields", { tag: ["@positive", "@TC-MOM95-009"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    partial("Steps 1 and 2 (Active Yes read only, Area filled on the form) are not automated: read-only form fields have no locator.");
    const rack = rackInput(data, "DS-MOM95-20", { storageLocation: option(data, "DS-MOM95-03", "DS-MOM95-01") });

    await test.step("Step 3-4", async () => {
      await createRack(data, "DS-MOM95-20", rack); // step 4: asserts H6 title = Name
      await rmPage.expectDetail({ ...rack, area: nameOf(data, "DS-MOM95-01") });
      await attachScreenshot(page, testInfo, shot("TC-MOM95-009 Step 4 Detail view after Create"));
    });

    await test.step("Step 5", async () => {
      await rmPage.open(); // step 5
      await rmPage.expectRack(rack.name, {
        Area: nameOf(data, "DS-MOM95-01"),
        "Storage Location": nameOf(data, "DS-MOM95-03"),
        Description: rack.description,
        Remark: rack.remark,
        Active: true,
      });

      await attachScreenshot(page, testInfo, shot("TC-MOM95-009 Step 5 List view after Create"));
    });
  });

  test("TC-MOM95-010 The Storage Location combobox shows active storage locations as name and area", { tag: ["@positive", "@TC-MOM95-010"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    await test.step("Step 1-2", async () => {
      await rmPage.open();
      await rmPage.openCreatePage();
      await rmPage.expectStorageLocationOptions(
        nameOf(data, "DS-MOM95-03"), // DS-MOM95-04 has the same name in another area
        [option(data, "DS-MOM95-03", "DS-MOM95-01"), option(data, "DS-MOM95-04", "DS-MOM95-02")],
        nameOf(data, "DS-MOM95-06"), // inactive
      );

      await attachScreenshot(page, testInfo, shot("TC-MOM95-010 Detail view (New)"));
    });
  });

  test("TC-MOM95-011 Mandatory fields empty or spaces only", { tag: ["@negative", "@TC-MOM95-011"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data: _noDataSets }, testInfo) => {
    await test.step("Step 1", async () => {
      await rmPage.open();
      await rmPage.startCreate({ name: "   " }); // Storage Location empty
    });
    await test.step("Step 2", async () => {
      await rmPage.trySave();

      await rmPage.expectFieldErrors(["storageLocation", "name"], STD_MESSAGES.required);
      await rmPage.expectFormStillOpen(); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM95-011 Detail view after Create refused"));
    });
  });

  test("TC-MOM95-012 Text over the maximum length is refused under the field", { tag: ["@negative", "@TC-MOM95-012"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const typed = rackInput(data, "DS-MOM95-21");
    const length = {
      name: typed.name.length,
      description: (typed.description ?? "").length,
      remark: (typed.remark ?? "").length,
    };
    // DS-MOM95-21 must be longer than each limit, or the test proves nothing: Blocked, not Fail.
    for (const [field, max] of Object.entries(RM_MAX_LENGTH) as [keyof typeof RM_MAX_LENGTH, number][]) {
      requireData(length[field] > max, `DS-MOM95-21 ${field} has ${length[field]} characters, needs more than ${max}.`);
    }

    await test.step("Step 1", async () => {
      await rmPage.open();
      await rmPage.startCreate(typed, { typeText: true });
    });
    await test.step("Step 2", async () => {
      await rmPage.trySave();

      await rmPage.expectFieldErrorsEach({
        name: maxLengthMessage(RM_MAX_LENGTH.name, length.name),
        description: maxLengthMessage(RM_MAX_LENGTH.description, length.description),
        remark: maxLengthMessage(RM_MAX_LENGTH.remark, length.remark),
      });
      await rmPage.expectFormStillOpen(); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM95-012 Detail view after Create refused"));
    });
  });

  test("TC-MOM95-014 The name is saved trimmed", { tag: ["@positive", "@TC-MOM95-014"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Name of DS-MOM95-20 typed with one space before and after.");
    const rack = rackInput(data, "DS-MOM95-20");

    await test.step("Step 1-2", async () => {
      await createRack(data, "DS-MOM95-20", { ...rack, name: ` ${rack.name} ` }); // H6 title = trimmed name
      await rmPage.openDetail(rack.name);
      await rmPage.expectDetail({ name: rack.name });

      await attachScreenshot(page, testInfo, shot("TC-MOM95-014 Detail view after Create"));
    });
  });

  test("TC-MOM95-015 Duplicate name in the same storage location is refused, ignoring case, also against an inactive rack", { tag: ["@negative", "@TC-MOM95-015"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Names of DS-MOM95-08 and DS-MOM95-09 typed in lower case; step 1 also with one space before and after.");
    const sl = option(data, "DS-MOM95-03", "DS-MOM95-01");
    const slName = nameOf(data, "DS-MOM95-03");
    const active = nameOf(data, "DS-MOM95-08").toLowerCase();
    const inactive = nameOf(data, "DS-MOM95-09").toLowerCase();

    await test.step("Step 1", async () => {
      await rmPage.open(); // step 1
      await rmPage.startCreate(rackInput(data, "DS-MOM95-20", { storageLocation: sl, name: ` ${active} ` }));
      await rmPage.trySave();
      await rmPage.expectToast(duplicate(sl, slName, active)); // toast in the UI (FSD: modal)
      await attachScreenshot(page, testInfo, shot("TC-MOM95-015 Step 1 Detail view after Create refused"));
    });

    await test.step("Step 2", async () => {
      await rmPage.fill({ name: inactive }); // step 2: same form
      await rmPage.trySave();
      await rmPage.expectToast(duplicate(sl, slName, inactive));
      await attachScreenshot(page, testInfo, shot("TC-MOM95-015 Step 2 Detail view after Create refused"));

      await rmPage.open(); // nothing is saved (exact, case-sensitive match)
      await rmPage.expectNotInList(active, slName);
      await rmPage.expectNotInList(inactive, slName);
    });
  });

  test("TC-MOM95-016 The same name is allowed in another storage location, also one with the same name in another area", { tag: ["@positive", "@TC-MOM95-016"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Name of DS-MOM95-20 and DS-MOM95-22 taken from DS-MOM95-08 (lower case for DS-MOM95-22); DS-MOM95-20 moved to DS-MOM95-05.");
    const name = nameOf(data, "DS-MOM95-08");
    const first = rackInput(data, "DS-MOM95-20", { storageLocation: option(data, "DS-MOM95-05", "DS-MOM95-01"), name });
    const second = rackInput(data, "DS-MOM95-22", { storageLocation: option(data, "DS-MOM95-04", "DS-MOM95-02"), name: name.toLowerCase() });

    await test.step("Step 1", async () => {
      await createRack(data, "DS-MOM95-20", first); // step 1
    });
    await test.step("Step 2", async () => {
      await createRack(data, "DS-MOM95-22", second); // step 2
    });

    await test.step("Step 3", async () => {
      await rmPage.open(); // step 3
      await rmPage.expectInList(name, nameOf(data, "DS-MOM95-03")); // DS-MOM95-08
      await rmPage.expectInList(name, nameOf(data, "DS-MOM95-05"));
      await rmPage.expectInList(name.toLowerCase(), nameOf(data, "DS-MOM95-04"));

      await attachScreenshot(page, testInfo, shot("TC-MOM95-016 Step 3 List view after Create"));
    });
  });

  test("TC-MOM95-017 A selected storage location that becomes inactive before Save is refused", { tag: ["@negative", "@TC-MOM95-017"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "admin2" }] }, async ({ page, data, asUser }, testInfo) => {
    const rack = rackInput(data, "DS-MOM95-20", { storageLocation: option(data, "DS-MOM95-07", "DS-MOM95-01") });

    await test.step("Step 1", async () => {
      await rmPage.open(); // step 1
      await rmPage.startCreate(rack);
    });
    await test.step("Step 2", async () => {
      await data.deactivate("DS-MOM95-07", await asUser(OTHER_USER)); // step 2: another user (own login)
    });
    await test.step("Step 3", async () => {
      await rmPage.trySave(); // step 3

      await rmPage.expectFieldErrors(["storageLocation"], STD_MESSAGES.inactiveRecord);
      await rmPage.expectFormStillOpen(); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM95-017 Detail view after Create refused"));
    });
  });

  test("TC-MOM95-018 A selected storage location that is deleted before Save is refused", { tag: ["@negative", "@TC-MOM95-018"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "admin2" }] }, async ({ page, data, asUser }, testInfo) => {
    const rack = rackInput(data, "DS-MOM95-20", { storageLocation: option(data, "DS-MOM95-07", "DS-MOM95-01") });

    await test.step("Step 1", async () => {
      await rmPage.open(); // step 1
      await rmPage.startCreate(rack);
    });
    await test.step("Step 2", async () => {
      await data.remove("DS-MOM95-07", await asUser(OTHER_USER)); // step 2: another user (own login), by record number
    });
    await test.step("Step 3", async () => {
      await rmPage.trySave(); // step 3

      await rmPage.expectFieldErrors(["storageLocation"], STD_MESSAGES.recordNotExist);
      await rmPage.expectFormStillOpen(); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM95-018 Detail view after Create refused"));
    });
  });

  test("TC-MOM95-019 Saving fails", { tag: ["@negative", "@TC-MOM95-019"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const rack = rackInput(data, "DS-MOM95-20");
    await test.step("Step 1", async () => {
      await rmPage.open();
      await rmPage.startCreate(rack);
    });
    await test.step("Step 2", async () => {
      const stop = await failApi(page, RM_API, ["POST", "PUT"]);

      await rmPage.trySave();
      await rmPage.expectMessage(RM_MESSAGES.saveFailed); // place of the message not in the FSD
      await attachScreenshot(page, testInfo, shot("TC-MOM95-019 Detail view after Create failed"));

      await stop();
      await rmPage.open();
      await rmPage.expectNotInList(rack.name); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM95-019 List view"));
    });
  });

  // ---------- 9.2.3 Edit ----------

  test("TC-MOM95-020 Edit name, description and remark", { tag: ["@positive", "@TC-MOM95-020"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("\" X\" added to the Name of DS-MOM95-11 (FSD step 2).");
    const old = nameOf(data, "DS-MOM95-11");
    const changes = { name: `${old} X`, description: "Light rack", remark: "Moved" };

    await test.step("Step 1-3", async () => {
      await rmPage.open();
      await rmPage.update(old, undefined, changes);
    });

    await test.step("Step 4", async () => {
      await rmPage.openDetail(changes.name); // step 4
      await rmPage.expectDetail(changes);

      await attachScreenshot(page, testInfo, shot("TC-MOM95-020 Detail view after Update"));
    });
  });

  test("TC-MOM95-021 Mandatory fields cleared on Edit", { tag: ["@negative", "@TC-MOM95-021"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    partial("Clearing Storage Location is not automated (no BasePage function to clear a combobox): only Name is checked.");
    const name = nameOf(data, "DS-MOM95-11");

    await test.step("Step 1-2", async () => {
      await rmPage.open();
      await rmPage.startEdit(name, undefined, { name: "   " });
    });
    await test.step("Step 3", async () => {
      await rmPage.trySave();

      await rmPage.expectFieldErrors(["name"], STD_MESSAGES.required);
      await rmPage.expectFormStillOpen(); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM95-021 Detail view after Update refused"));
    });
  });

  test("TC-MOM95-022 Rename to a name that exists in the same storage location", { tag: ["@negative", "@TC-MOM95-022"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Name of DS-MOM95-08 typed in lower case.");
    const name = nameOf(data, "DS-MOM95-11");
    const taken = nameOf(data, "DS-MOM95-08").toLowerCase();
    const slName = nameOf(data, "DS-MOM95-03");

    await test.step("Step 1-2", async () => {
      await rmPage.open();
      await rmPage.startEdit(name, undefined, { name: taken });
    });
    await test.step("Step 3", async () => {
      await rmPage.trySave();
      await rmPage.expectToast(duplicate(option(data, "DS-MOM95-03", "DS-MOM95-01"), slName, taken));
      await attachScreenshot(page, testInfo, shot("TC-MOM95-022 Detail view after Update refused"));

      await rmPage.open(); // nothing is saved
      await rmPage.expectInList(name, slName);
    });
  });

  test("TC-MOM95-023 A rack whose storage location became inactive can be saved when the storage location is not changed", { tag: ["@positive", "@TC-MOM95-023"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const name = nameOf(data, "DS-MOM95-10");
    const sl = option(data, "DS-MOM95-06", "DS-MOM95-01");

    await test.step("Step 1", async () => {
      await rmPage.openDetail(name); // step 1
      await rmPage.expectDetail({ storageLocation: sl });
    });

    await test.step("Step 2", async () => {
      await rmPage.clickEdit(); // step 2: Storage Location not changed
      await rmPage.fill({ remark: "Checked" });
    });
    await test.step("Step 3", async () => {
      await rmPage.saveForm(name); // step 3
    });

    await test.step("Step 4", async () => {
      await rmPage.openDetail(name); // step 4
      await rmPage.expectDetail({ storageLocation: sl, remark: "Checked" });

      await attachScreenshot(page, testInfo, shot("TC-MOM95-023 Detail view after Update"));
    });
  });

  test("TC-MOM95-024 A changed storage location that becomes inactive before Save is refused", { tag: ["@negative", "@TC-MOM95-024"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "admin2" }] }, async ({ page, data, asUser }, testInfo) => {
    const name = nameOf(data, "DS-MOM95-11");

    await test.step("Step 1", async () => {
      await rmPage.open(); // step 1
      await rmPage.startEdit(name, undefined, { storageLocation: option(data, "DS-MOM95-07", "DS-MOM95-01") });
    });
    await test.step("Step 2", async () => {
      await data.deactivate("DS-MOM95-07", await asUser(OTHER_USER)); // step 2: another user (own login)
    });
    await test.step("Step 3", async () => {
      await rmPage.trySave(); // step 3

      await rmPage.expectFieldErrors(["storageLocation"], STD_MESSAGES.inactiveRecord);
      await rmPage.expectFormStillOpen();
      await attachScreenshot(page, testInfo, shot("TC-MOM95-024 Detail view after Update refused"));

      await rmPage.open(); // nothing is saved
      await rmPage.expectInList(name, nameOf(data, "DS-MOM95-03"));
    });
  });

  test("TC-MOM95-025 Change the storage location of a rack in use", { tag: ["@positive", "@TC-MOM95-025"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const name = nameOf(data, "DS-MOM95-08");
    const newSlName = nameOf(data, "DS-MOM95-05");
    const newSl = option(data, "DS-MOM95-05", "DS-MOM95-01");

    await test.step("Step 1-2", async () => {
      await rmPage.open(); // steps 1 and 2
      await rmPage.update(name, undefined, { storageLocation: newSl });
      await rmPage.expectDetail({ storageLocation: newSl });

      await attachScreenshot(page, testInfo, shot("TC-MOM95-025 Step 2 Detail view after Update"));
    });

    await test.step("Step 3", async () => {
      // The bin keeps the rack; its Rack option text now shows the new storage location (MOM-96).
      const bmPage = new BinMastersPage(page);
      await bmPage.openDetail(nameOf(data, "DS-MOM95-18"));
      await bmPage.expectDetail({ rack: rackOption(newSlName, name) });

      await attachScreenshot(page, testInfo, shot("TC-MOM95-025 Step 3 Detail view"));
    });
  });

  test("TC-MOM95-026 Change the storage location to one where the name exists", { tag: ["@negative", "@TC-MOM95-026"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const name = nameOf(data, "DS-MOM95-08"); // DS-MOM95-13 has the same name in DS-MOM95-05
    const oldSl = nameOf(data, "DS-MOM95-03");
    const newSl = option(data, "DS-MOM95-05", "DS-MOM95-01");

    await test.step("Step 1-2", async () => {
      await rmPage.open();
      await rmPage.startEdit(name, oldSl, { storageLocation: newSl });
    });
    await test.step("Step 3", async () => {
      await rmPage.trySave();
      await rmPage.expectToast(duplicate(newSl, nameOf(data, "DS-MOM95-05"), name));
      await attachScreenshot(page, testInfo, shot("TC-MOM95-026 Detail view after Update refused"));

      await rmPage.open(); // nothing is saved
      await rmPage.expectInList(name, oldSl);
    });
  });

  test("TC-MOM95-027 Save a rack that another user deleted", { tag: ["@negative", "@TC-MOM95-027"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "admin2" }] }, async ({ page, data, asUser }, testInfo) => {
    const name = nameOf(data, "DS-MOM95-11");

    await test.step("Step 1", async () => {
      await rmPage.open();
      await rmPage.startEdit(name, undefined, {}); // step 1
    });
    await test.step("Step 2", async () => {
      await data.remove("DS-MOM95-11", await asUser(OTHER_USER)); // step 2: another user (own login)
    });

    await test.step("Step 3", async () => {
      await rmPage.fill({ remark: "By tester" }); // step 3
      await rmPage.trySave();
      await rmPage.expectToastWithTitle(STD_TOASTS.deleted.title, STD_TOASTS.deleted.text);
      await attachScreenshot(page, testInfo, shot("TC-MOM95-027 Step 3 Detail view after Update refused")); // right after the toast
    });

    await test.step("Step 4", async () => {
      await rmPage.expectFormStillOpen(); // toast: the page stays, no "Back to List"
      await rmPage.open(); // step 4
      await rmPage.expectNotInList(name);

      await attachScreenshot(page, testInfo, shot("TC-MOM95-027 Step 4 List view"));
    });
  });

  test("TC-MOM95-028 Save a rack that another user changed after it was opened", { tag: ["@negative", "@TC-MOM95-028"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "admin2" }] }, async ({ page, data, asUser }, testInfo) => {
    const otherName = fullNameOf(OTHER_USER);
    if (!otherName) {
      partial(`Step 3 ({User} is the other user) is not checked: ${OTHER_USER.toUpperCase()}_FULL_NAME is not set.`);
    }
    const name = nameOf(data, "DS-MOM95-11");

    await test.step("Step 1", async () => {
      await rmPage.open();
      await rmPage.startEdit(name, undefined, {}); // step 1
    });

    await test.step("Step 2", async () => {
      const other = new RackMastersPage(await asUser(OTHER_USER)); // step 2: another user changes Description
      await other.open();
      await other.update(name, undefined, { description: "By B" });
    });

    await test.step("Step 3", async () => {
      await rmPage.fill({ remark: "By tester" }); // step 3
      await rmPage.trySave();
      await rmPage.expectDialogWithTitle(STD_DIALOGS.outdated.title, STD_DIALOGS.outdated.text);
      if (otherName) {
        // "This record was changed by {User} on {Date Time} ..." — {User} = the other user.
        await rmPage.expectDialogWithTitle(STD_DIALOGS.outdated.title, [`This record was changed by ${otherName} on`]);
      }
      await attachScreenshot(page, testInfo, shot("TC-MOM95-028 Step 3 Detail view after Update refused"));
    });

    await test.step("Step 4", async () => {
      await rmPage.confirmDialog("Reload"); // step 4
      await rmPage.expectFormStillOpen(); // stays in edit mode
      await rmPage.expectFormValues({ description: "By B", remark: "" }); // own change dropped

      await attachScreenshot(page, testInfo, shot("TC-MOM95-028 Step 4 Detail view"));
    });
  });

  // ---------- 9.2.4 Active and Child Records ----------

  test("TC-MOM95-029 An inactive rack cannot be selected in other menus, and existing records keep it", { tag: ["@positive", "@TC-MOM95-029"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "admin2" }] }, async ({ page, data, asUser }, testInfo) => {
    const rack = nameOf(data, "DS-MOM95-09");
    const rackText = rackOption(nameOf(data, "DS-MOM95-03"), rack); // Bin Masters option "{Storage Location} - {Rack}"
    const bmPage = new BinMastersPage(page);

    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.openCreatePage();
      await bmPage.expectRackOptions(rack, [], rack); // no option holds the inactive rack
    });

    await test.step("Step 2", async () => {
      await bmPage.openDetail(nameOf(data, "DS-MOM95-19"));
      await bmPage.expectDetail({ rack: rackText });
      await attachScreenshot(page, testInfo, shot("TC-MOM95-029 Step 2 Detail view"));
    });

    await test.step("Step 3", async () => {
      // Another user runs the general Lumina active/inactive process. The data provider has no
      // activate function, so the Rack Masters list is used on the other user's page (DS-MOM95-09 is mutates).
      const other = new RackMastersPage(await asUser(OTHER_USER));
      await other.open();
      await other.showInactiveOnly();
      await other.activate("Name", [rack]);
    });

    await test.step("Step 4", async () => {
      await bmPage.open();
      await bmPage.openCreatePage();
      await bmPage.expectRackOptions(rack, [rackText]);

      await attachScreenshot(page, testInfo, shot("TC-MOM95-029 Step 4 Detail view (New)"));
    });
  });

  // ---------- 9.2.5 Delete ----------

  test("TC-MOM95-030 Delete an unused rack from its page", { tag: ["@positive", "@TC-MOM95-030"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const name = nameOf(data, "DS-MOM95-12");

    await test.step("Step 1-3", async () => {
      await rmPage.deleteFromDetail(name); // steps 1-3: checks "Delete 1 Record?"
      data.removedByTest("DS-MOM95-12");
      await attachScreenshot(page, testInfo, shot("TC-MOM95-030 Step 3 List view after Delete"));
    });

    await test.step("Step 4", async () => {
      await rmPage.showInactiveOnly(); // step 4: deleted, not set inactive
      await rmPage.expectNotInList(name);

      await attachScreenshot(page, testInfo, shot("TC-MOM95-030 Step 4 List view after Delete"));
    });
  });

  test("TC-MOM95-031 Delete several unused racks from the list", { tag: ["@positive", "@TC-MOM95-031"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    partial("Step 1 (Delete not enabled with no row ticked) is not automated: its disabled state is not confirmed with FE.");
    const sets = ["DS-MOM95-11", "DS-MOM95-12"];

    await test.step("Step 2-4", async () => {
      await rmPage.open();
      await rmPage.delete(sets.map((ds) => nameOf(data, ds))); // checks "Delete 2 Records?"
      for (const ds of sets) data.removedByTest(ds);

      await attachScreenshot(page, testInfo, shot("TC-MOM95-031 List view after Delete"));
    });
  });

  test("TC-MOM95-032 Cancel the delete confirmation", { tag: ["@positive", "@TC-MOM95-032"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    await test.step("Step 1-3", async () => {
      await rmPage.open();
      await rmPage.cancelDelete(["DS-MOM95-11", "DS-MOM95-12"].map((ds) => nameOf(data, ds)));

      await attachScreenshot(page, testInfo, shot("TC-MOM95-032 List view after Cancel Delete"));
    });
  });

  test("TC-MOM95-033 A rack used by an active or an inactive bin cannot be deleted from its page", { tag: ["@negative", "@TC-MOM95-033"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    // DS-MOM95-16 (active bin) and DS-MOM95-17 (inactive bin) are created by the Bin Masters adapter.
    for (const [i, ds] of ["DS-MOM95-14", "DS-MOM95-15"].entries()) {
      await test.step(`Step ${i + 1}`, async () => {
        const name = nameOf(data, ds);
        await rmPage.tryDeleteFromDetail(name);
        await rmPage.expectToast(STD_MESSAGES.deleteInUse);
        await attachScreenshot(page, testInfo, shot(`TC-MOM95-033 ${ds} Detail view after Delete refused`));
        await rmPage.open();
        await rmPage.expectInList(name);
      });
    }
  });

  test("TC-MOM95-034 Delete from the list is all or none", { tag: ["@negative", "@TC-MOM95-034"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const names = ["DS-MOM95-11", "DS-MOM95-14"].map((ds) => nameOf(data, ds));

    await test.step("Step 1-2", async () => {
      await rmPage.open();
      await rmPage.tryDelete(names);
      await rmPage.expectToast(STD_MESSAGES.deleteInUseList);
      await attachScreenshot(page, testInfo, shot("TC-MOM95-034 List view after Delete refused"));

      await rmPage.open(); // nothing is deleted
      for (const name of names) await rmPage.expectInList(name);
    });
  });

  test("TC-MOM95-035 Delete from the list a rack that another user deleted", { tag: ["@negative", "@TC-MOM95-035"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "admin2" }] }, async ({ page, data, asUser }, testInfo) => {
    partial("Record Deleted is a toast and the page stays: the list is reloaded by the script, so an automatic list refresh is not checked.");
    const gone = nameOf(data, "DS-MOM95-11");
    const kept = nameOf(data, "DS-MOM95-12");

    await test.step("Step 1", async () => {
      await rmPage.open(); // step 1
    });
    await test.step("Step 2", async () => {
      await data.remove("DS-MOM95-11", await asUser(OTHER_USER)); // step 2: another user (own login)
    });

    await test.step("Step 3-4", async () => {
      await rmPage.tryDelete([gone, kept]); // steps 3 and 4
      await rmPage.expectToastWithTitle(STD_TOASTS.deleted.title, STD_TOASTS.deleted.text);
      await attachScreenshot(page, testInfo, shot("TC-MOM95-035 Step 4 List view after Delete refused"));

      await rmPage.open();
      await rmPage.expectNotInList(gone);
      await rmPage.expectInList(kept); // all or none: nothing is deleted

      await attachScreenshot(page, testInfo, shot("TC-MOM95-035 List view"));
    });
  });

  test("TC-MOM95-036 Delete fails", { tag: ["@negative", "@TC-MOM95-036"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const name = nameOf(data, "DS-MOM95-12");

    await test.step("Step 1", async () => {
      await rmPage.openDetail(name);
    });
    await test.step("Step 2", async () => {
      // Delete may be sent as DELETE or as POST (several ids): fail both.
      const stop = await failApi(page, RM_API, ["DELETE", "POST"]);
      await rmPage.clickDetailDelete();
      await rmPage.confirmDialog("Delete");
      await rmPage.expectMessage(RM_MESSAGES.saveFailed);
      await attachScreenshot(page, testInfo, shot("TC-MOM95-036 Detail view after Delete failed"));

      await stop();
      await rmPage.open();
      await rmPage.expectInList(name); // nothing is deleted

      await attachScreenshot(page, testInfo, shot("TC-MOM95-036 List view"));
    });
  });

  // ---------- 9.2.7 Authorization ----------
  // AUTOMATION_RULES_TCMS 13.10: control step as the default user first, then the user under test.

  test("TC-MOM95-038 A user without the Read action cannot see the menu", { tag: ["@negative", "@TC-MOM95-038"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "noread" }] }, async ({ page, data: _noDataSets, asUser }, testInfo) => {
    const home = homePathOf("noread");
    requireData(home, "NOREAD_HOME_PATH is not set: the one page user noread can open (docs/TEST_USERS.md).");

    await test.step("Control: a user with Read sees the menu", async () => {
      await rmPage.open();
      await new AccessPage(page).expectMenuShown(rmMenu(), true);
    });

    await test.step("Step 1", async () => {
      const noReadPage = await asUser("noread"); // no Read on Rack Masters
      await noReadPage.goto(home);
      await new AccessPage(noReadPage).expectMenuShown(rmMenu(), false);

      await attachScreenshot(noReadPage, testInfo, shot("TC-MOM95-038 Step 1 Burger menu without Read"));
    });
  });

  test("TC-MOM95-039 Buttons are hidden for a Read only user", { tag: ["@negative", "@TC-MOM95-039"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "readonly" }] }, async ({ page, data, asUser }, testInfo) => {
    partial(LIST_DELETE_PARTIAL);
    partial("Step 1 (Export not shown) is not automated: the Export button locator is not known yet (no BasePage function).");
    partial("Step 2 (Save not shown) is not checked separately: Save shows only in edit mode, which needs Edit (checked hidden).");
    const name = nameOf(data, "DS-MOM95-08");
    const admin = new AccessPage(page);

    await test.step("Control: a user with every action sees the buttons", async () => {
      await rmPage.open();
      await admin.expectNewAction(true);
      await admin.expectListDeleteAction(true, "Name", name);
      await rmPage.openDetail(name);
      await admin.expectEditAction(true);
      await admin.expectDetailDeleteAction(true);
    });

    const readOnlyPage = await asUser("readonly");
    const readOnlyRm = new RackMastersPage(readOnlyPage);
    const readOnly = new AccessPage(readOnlyPage);

    await test.step("Step 1", async () => {
      await readOnlyRm.open();
      await readOnly.expectNewAction(false);
      await readOnly.expectListDeleteAction(false, "Name", name);

      await attachScreenshot(readOnlyPage, testInfo, shot("TC-MOM95-039 Step 1 List view (Read only)"));
    });

    await test.step("Step 2", async () => {
      await readOnlyRm.openDetail(name);
      await readOnly.expectEditAction(false);
      await readOnly.expectDetailDeleteAction(false);

      await attachScreenshot(readOnlyPage, testInfo, shot("TC-MOM95-039 Step 2 Detail view (Read only)"));
    });
  });
});