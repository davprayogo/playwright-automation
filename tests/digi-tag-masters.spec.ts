/**
 * MOM-189 Digi Tag Masters — automation of FSD Section 9.2, run by TCMS (ZSN_ETCMS001).
 * Built from the MOM-189 FSD revision of 04 Dec 2026 (Section 9: DS-MOM189-01..20, TC-MOM189-001..039).
 * TC IDs follow the FSD: the same ID = the same test objective (TCMS key).
 *
 * TEST DATA: only from the TCMS run setup file (RUN_SETUP_FILE), through `data.get("DS-MOM189-..")`.
 * The script makes no value: no uid(), no Date.now(). The provider creates the Setup data sets
 * (areas, digi tags, storage location, rack, bins) before the test body and deletes what it created
 * by record number after the test. A test that creates an Input data set calls `data.created(ds)`
 * on its digi tag page.
 *
 * USERS (src/core/users.ts, docs/TEST_USERS.md, AUTOMATION_RULES_TCMS 13.10):
 *  - `page` = default user (admin): setup, cleanup, every test without another user, and the
 *    control step of the authorization tests.
 *  - asUser("admin2"): "another user" of 023, 024, 032 (own account: Data Outdated names it).
 *  - asUser("noread"): 034 (opens NOREAD_HOME_PATH first). asUser("readonly"): 035.
 *  A user whose credentials are not set ends the test Blocked (no session), not Fail.
 *
 * Tags: @positive / @negative (FSD Type) and @TC-MOM189-xxx (TCMS selects by ID).
 * Annotation tc-version = the MOM-189 test case version the script was built from. All "1".
 * Variations (lower case, spaces around, values from another data set, text added) are made in
 * the script from the TCMS values; each test that uses one says so in a "variation" annotation.
 *
 * Automated:
 *  - @positive: 001, 002, 003, 006, 007, 008, 012, 014, 015, 018, 019, 021, 025, 026, 027, 028,
 *               029, 039
 *  - @negative: 004, 005, 009, 010, 013, 017, 020, 023, 024, 031, 032, 033, 034, 035
 *  Partial (see the "partial" annotation in each test): 001, 003, 006, 024 (when ADMIN2_FULL_NAME
 *  is not set), 035.
 *  008 and 010 end Blocked while the generator copies the boundary templates of DS-MOM189-19 / 20
 *  as text (same as DS-MOM96-33 / 34, finding F04).
 *  039: expected result of step 3 follows MOM-96 FR-100 (FSD 9.2.7 note).
 *
 * Not automated (Manual in TCMS: no @TC tag):
 *  - 011, 016, 022, 036, 037, 038 (API requests: no API client yet)
 *  - 030 (Equipment Transactions menu has no FSD yet: the equipment transaction of DS-MOM189-09
 *    cannot be made by the script)
 *
 * Differences from the FSD text (confirmed Lumina UI, AUTOMATION_RULES 3, 7, 10.2, 10.3):
 *  - The list has no "Equipment Digi Tag Template" column (FSD 7.5 lists it): 001 and 006 do not
 *    check it in the list (checked 09 Dec 2026).
 *  - The detail view labels the template "Digi Tag Template" (FSD 7.5: "Equipment Digi Tag Template").
 *    Section 9.1 data sets keep the FSD label "Equipment Digi Tag Template" (adapter key).
 *  - Delete confirmation "Delete 1 Record?" (FSD names no text).
 *  - Duplicate Shelf ID: toast (FSD 9.2: modal "Duplicate Record"). The value in the text is the
 *    typed (lower case) or the saved one: both accepted until confirmed.
 *  - Delete of a digi tag in use: standard toast STD_MESSAGES.deleteInUse (FSD FR-110:
 *    "Digi tag {Shelf ID} is in use and cannot be deleted.").
 *  - List / detail fails to load: the standard text (expectLoadFailed), not FR-10 / FR-20.
 *  - Save / delete failed: place of the message not in the FSD (expectMessage).
 *  - H6 title of the detail view assumed to be the Shelf ID (FSD does not name it).
 *  - Record Deleted (023, 032): toast with a title (expectToastWithTitle, confirmed 21 Dec 2026;
 *    FSD: modal). The page stays where it was (no "Back to List").
 * Server errors: simulated with failApi(). Retries must be 0 in TCMS runs.
 */
import { test } from "@tcms/fixtures";
import type { DataProvider } from "@tcms/dataProvider";
import { requireData } from "@tcms/errors";
import { toDigiTagMaster } from "@menus/digi-tag-masters/digi-tag-master.tcms";
import type { DigiTagMaster } from "@menus/digi-tag-masters/digi-tag-master.data";
import {
  DTM_LIST_COLUMNS,
  DTM_MAX_LENGTH,
  DTM_MESSAGES,
  DigiTagMastersPage,
} from "@menus/digi-tag-masters/DigiTagMastersPage";
import { BM_MESSAGES, BinMastersPage, digiTagOption, rackOption } from "@menus/bin-masters/BinMastersPage";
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
const DTM_API = /digi-?tag/i;

/** Burger menu group of this menu (FSD Section 7.4: Master Data > Configurations > Digi Tag Masters). */
const DTM_GROUP = "Configurations";

/** "Another user" of 023, 024, 032: a second account, not a second page of the same login. */
const OTHER_USER: UserName = "admin2";

const shot = (step: string) => `Digi Tag Masters - ${step}`;

type TextLimit = keyof typeof DTM_MAX_LENGTH;

test.describe("MOM-189 Digi Tag Masters", () => {
  let dtPage: DigiTagMastersPage;

  /** This menu in the burger menu: the group above, the path of the Page Object. */
  const dtMenu = (): MenuRef => ({ group: DTM_GROUP, path: dtPage.path });

  const shelfOf = (data: DataProvider, ds: string) => data.get(ds).value("Shelf ID");
  /** Name of a data set (area, storage location, rack, digi tag or bin). */
  const nameOf = (data: DataProvider, ds: string) => data.get(ds).value("Name");

  /** Digi Tag option text "{Shelf ID} - {Name}" in Bin Masters. */
  const dtOpt = (data: DataProvider, dtDs: string) => digiTagOption(shelfOf(data, dtDs), nameOf(data, dtDs));

  /** Page Object data of a digi tag data set, with test-specific changes. */
  const dtInput = (data: DataProvider, ds: string, changes: Partial<DigiTagMaster> = {}): DigiTagMaster => ({
    ...toDigiTagMaster(data.get(ds).values),
    ...changes,
  });

  /** Create the digi tag of an Input data set through the menu, and hand it to cleanup. */
  const createDigiTag = async (data: DataProvider, ds: string, digiTag: DigiTagMaster) => {
    await dtPage.open();
    await dtPage.create(digiTag);
    await data.created(ds);
  };

  /** Duplicate Shelf ID toast. {Shelf ID}: as typed (trimmed) or as saved: both accepted until confirmed. */
  const duplicateShelf = (typed: string, saved: string) =>
    duplicateRecordMessage([["Shelf ID", [typed.trim(), saved]]]);

  /** Lengths of the text fields of a digi tag, for the max-length checks. */
  const lengths = (dt: DigiTagMaster): Record<TextLimit, number> => ({
    shelfId: dt.shelfId.length,
    name: dt.name.length,
    description: (dt.description ?? "").length,
    remark: (dt.remark ?? "").length,
  });

  const partial = (description: string) =>
    test.info().annotations.push({ type: "partial", description });
  const variation = (description: string) =>
    test.info().annotations.push({ type: "variation", description });

  test.beforeEach(async ({ page }) => {
    dtPage = new DigiTagMastersPage(page);
    // Leaving a refused form may raise a browser "leave page?" prompt: accept it.
    page.on("dialog", (dialog) => dialog.accept());
  });

  test.afterEach(async ({ page }) => {
    // The data cleanup runs after this hook, in the `data` fixture, by record number.
    // Pages of other users (asUser) are closed by the fixture.
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  // ---------- 9.2.1 List and Detail ----------

  test("TC-MOM189-001 The list shows active digi tags with every column", { tag: ["@positive", "@TC-MOM189-001"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    partial("Step 1: Equipment Digi Tag Template is not checked in the list: the UI has no such column (FSD 7.5 lists it, finding).");
    const dt = data.get("DS-MOM189-04");

    await test.step("Step 1", async () => {
      await dtPage.open();
      await dtPage.expectListColumns([...DTM_LIST_COLUMNS]);
      await dtPage.expectDigiTag(dt.value("Shelf ID"), {
        Name: dt.value("Name"),
        Area: dt.value("Area"),
        Description: dt.value("Description"),
        Remark: dt.value("Remark"),
        Active: true,
      });
      await dtPage.expectNotInList(shelfOf(data, "DS-MOM189-05")); // hidden by the default filter

      await attachScreenshot(page, testInfo, shot("TC-MOM189-001 List view"));
    });
  });

  test("TC-MOM189-002 Inactive digi tags show with the Custom Filter Active = No", { tag: ["@positive", "@TC-MOM189-002"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const active = shelfOf(data, "DS-MOM189-04");
    const inactive = shelfOf(data, "DS-MOM189-05");

    await test.step("Step 1", async () => {
      await dtPage.open();
    });
    await test.step("Step 2", async () => {
      await dtPage.showInactiveOnly(); // Custom Filter Active = FALSE (UI option text)
      await dtPage.expectDigiTag(inactive, { Active: false });
      await dtPage.expectNotInList(active);

      await attachScreenshot(page, testInfo, shot("TC-MOM189-002 Step 2 List view"));
    });
  });

  test("TC-MOM189-003 The detail page shows every field, and Active is read only", { tag: ["@positive", "@TC-MOM189-003"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    partial("Step 3 (Active read only) is not automated: Active has no input locator. Active Yes on the detail view is not text and is not checked.");
    const dt = dtInput(data, "DS-MOM189-04");

    await test.step("Step 1", async () => {
      await dtPage.openDetail(dt.shelfId);
      await dtPage.expectDetail(dt); // template row: UI label "Digi Tag Template"
      await attachScreenshot(page, testInfo, shot("TC-MOM189-003 Step 1 Detail view"));
    });
    await test.step("Step 2", async () => {
      await dtPage.clickEdit();
      await dtPage.expectFormStillOpen(); // the Edit form is open

      await attachScreenshot(page, testInfo, shot("TC-MOM189-003 Step 2 Detail view (Edit)"));
    });
  });

  test("TC-MOM189-004 The list fails to load", { tag: ["@negative", "@TC-MOM189-004"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data: _noDataSets }, testInfo) => {
    await failApi(page, DTM_API, ["GET"]);

    await test.step("Step 1", async () => {
      await dtPage.goto(dtPage.path);
      await dtPage.expectLoadFailed(); // standard text, not the FSD FR-10 text

      await attachScreenshot(page, testInfo, shot("TC-MOM189-004 List view"));
    });
  });

  test("TC-MOM189-005 The detail page fails to load", { tag: ["@negative", "@TC-MOM189-005"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    await test.step("Step 1", async () => {
      await dtPage.open();
      await failApi(page, DTM_API, ["GET"]);
      await dtPage.openDetailByColumn("Shelf ID", shelfOf(data, "DS-MOM189-04"));
      await dtPage.expectLoadFailed(); // standard text, not the FSD FR-20 text

      await attachScreenshot(page, testInfo, shot("TC-MOM189-005 Detail view"));
    });
  });

  // ---------- 9.2.2 Create ----------

  test("TC-MOM189-006 Create a digi tag with all fields", { tag: ["@positive", "@TC-MOM189-006"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    partial("Step 1 (Active Yes and read only on New) is not automated: Active has no input locator. Step 4: Equipment Digi Tag Template is not checked in the list: the UI has no such column (finding).");
    const dt = dtInput(data, "DS-MOM189-17");

    await test.step("Step 1", async () => {
      await dtPage.open();
      await dtPage.openCreatePage();
    });
    await test.step("Step 2", async () => {
      await dtPage.fill(dt);
    });
    await test.step("Step 3", async () => {
      await dtPage.saveForm(dt.shelfId);
      await data.created("DS-MOM189-17");
      await dtPage.expectDetail(dt);
      await attachScreenshot(page, testInfo, shot("TC-MOM189-006 Step 3 Detail view after Create"));
    });
    await test.step("Step 4", async () => {
      await dtPage.open();
      await dtPage.expectDigiTag(dt.shelfId, {
        Name: dt.name,
        Area: dt.area,
        Description: dt.description,
        Remark: dt.remark,
        Active: true,
      });

      await attachScreenshot(page, testInfo, shot("TC-MOM189-006 Step 4 List view after Create"));
    });
  });

  test("TC-MOM189-007 Create a digi tag with the mandatory fields only", { tag: ["@positive", "@TC-MOM189-007"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const dt = dtInput(data, "DS-MOM189-18");

    await test.step("Step 1-2", async () => {
      await createDigiTag(data, "DS-MOM189-18", dt); // Description and Remark not touched
      await dtPage.expectDetail({ ...dt, description: "", remark: "" });
      await attachScreenshot(page, testInfo, shot("TC-MOM189-007 Step 2 Detail view after Create"));

      await dtPage.open(); // Active Yes
      await dtPage.expectDigiTag(dt.shelfId, { Active: true });

      await attachScreenshot(page, testInfo, shot("TC-MOM189-007 Step 2 List view after Create"));
    });
  });

  test("TC-MOM189-008 Text at the exact maximum length is saved", { tag: ["@positive", "@TC-MOM189-008"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const dt = dtInput(data, "DS-MOM189-19");
    const length = lengths(dt);
    // DS-MOM189-19 must be exactly at each limit, or the test proves nothing: Blocked, not Fail.
    for (const [field, max] of Object.entries(DTM_MAX_LENGTH) as [TextLimit, number][]) {
      requireData(length[field] === max, `DS-MOM189-19 ${field} has ${length[field]} characters, needs exactly ${max}.`);
    }

    await test.step("Step 1-2", async () => {
      await createDigiTag(data, "DS-MOM189-19", dt);
    });
    await test.step("Step 3", async () => {
      await dtPage.openDetail(dt.shelfId);
      await dtPage.expectDetail({
        shelfId: dt.shelfId,
        name: dt.name,
        description: dt.description,
        remark: dt.remark,
      });

      await attachScreenshot(page, testInfo, shot("TC-MOM189-008 Step 3 Detail view after Create"));
    });
  });

  test("TC-MOM189-009 Mandatory fields empty or spaces only", { tag: ["@negative", "@TC-MOM189-009"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data: _noDataSets }, testInfo) => {
    await test.step("Step 1", async () => {
      await dtPage.open();
      await dtPage.startCreate({ shelfId: "   ", name: "   " }); // Area and template empty
    });
    await test.step("Step 2", async () => {
      await dtPage.trySave();

      await dtPage.expectFieldErrors(["shelfId", "name", "area", "template"], STD_MESSAGES.required);
      await dtPage.expectFormStillOpen(); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM189-009 Detail view after Create refused"));
    });
  });

  test("TC-MOM189-010 Text over the maximum length is refused under the field", { tag: ["@negative", "@TC-MOM189-010"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const typed = dtInput(data, "DS-MOM189-20");
    const length = lengths(typed);
    // DS-MOM189-20 must be longer than each limit, or the test proves nothing: Blocked, not Fail.
    for (const [field, max] of Object.entries(DTM_MAX_LENGTH) as [TextLimit, number][]) {
      requireData(length[field] > max, `DS-MOM189-20 ${field} has ${length[field]} characters, needs more than ${max}.`);
    }

    await test.step("Step 1", async () => {
      await dtPage.open();
      await dtPage.startCreate(typed, { typeText: true });
    });
    await test.step("Step 2", async () => {
      await dtPage.trySave();

      await dtPage.expectFieldErrorsEach({
        shelfId: maxLengthMessage(DTM_MAX_LENGTH.shelfId, length.shelfId),
        name: maxLengthMessage(DTM_MAX_LENGTH.name, length.name),
        description: maxLengthMessage(DTM_MAX_LENGTH.description, length.description),
        remark: maxLengthMessage(DTM_MAX_LENGTH.remark, length.remark),
      });
      await dtPage.expectFormStillOpen(); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM189-010 Detail view after Create refused"));
    });
  });

  test("TC-MOM189-012 Shelf ID and Name are saved trimmed", { tag: ["@positive", "@TC-MOM189-012"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Shelf ID and Name of DS-MOM189-18 typed with one space before and after.");
    const dt = dtInput(data, "DS-MOM189-18");

    await test.step("Step 1-2", async () => {
      await createDigiTag(data, "DS-MOM189-18", { ...dt, shelfId: ` ${dt.shelfId} `, name: ` ${dt.name} ` }); // H6 = trimmed Shelf ID
      await dtPage.openDetail(dt.shelfId);
      await dtPage.expectDetail({ shelfId: dt.shelfId, name: dt.name });

      await attachScreenshot(page, testInfo, shot("TC-MOM189-012 Detail view after Create"));
    });
  });

  test("TC-MOM189-013 Duplicate Shelf ID in any area is refused, ignoring case, also against an inactive digi tag", { tag: ["@negative", "@TC-MOM189-013"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Shelf IDs of DS-MOM189-04 and DS-MOM189-05 typed in lower case; step 1 also with one space before and after. Area of DS-MOM189-18 replaced by DS-MOM189-02.");
    const active = shelfOf(data, "DS-MOM189-04");
    const inactive = shelfOf(data, "DS-MOM189-05");

    await test.step("Step 1", async () => {
      await dtPage.open();
      await dtPage.startCreate(dtInput(data, "DS-MOM189-18", {
        area: nameOf(data, "DS-MOM189-02"),
        shelfId: ` ${active.toLowerCase()} `,
      }));
      await dtPage.trySave();
      await dtPage.expectToast(duplicateShelf(active.toLowerCase(), active)); // toast in the UI (FSD: modal)
      await attachScreenshot(page, testInfo, shot("TC-MOM189-013 Step 1 Detail view after Create refused"));
    });
    await test.step("Step 2", async () => {
      await dtPage.fill({ shelfId: inactive.toLowerCase() }); // same form
      await dtPage.trySave();
      await dtPage.expectToast(duplicateShelf(inactive.toLowerCase(), inactive));
      await attachScreenshot(page, testInfo, shot("TC-MOM189-013 Step 2 Detail view after Create refused"));

      await dtPage.open(); // nothing is saved (exact, case-sensitive match)
      await dtPage.expectNotInList(active.toLowerCase());
      await dtPage.expectNotInList(inactive.toLowerCase());
    });
  });

  test("TC-MOM189-014 Two digi tags can have the same name", { tag: ["@positive", "@TC-MOM189-014"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Name of DS-MOM189-18 replaced by the Name of DS-MOM189-04.");
    const name = nameOf(data, "DS-MOM189-04");
    const dt = dtInput(data, "DS-MOM189-18", { name });

    await test.step("Step 1", async () => {
      await dtPage.open();
      await dtPage.startCreate(dt);
    });
    await test.step("Step 2", async () => {
      await dtPage.saveForm(dt.shelfId);
      await data.created("DS-MOM189-18");
    });
    await test.step("Step 3", async () => {
      await dtPage.open();
      await dtPage.expectDigiTag(shelfOf(data, "DS-MOM189-04"), { Name: name });
      await dtPage.expectDigiTag(dt.shelfId, { Name: name });

      await attachScreenshot(page, testInfo, shot("TC-MOM189-014 Step 3 List view after Create"));
    });
  });

  test("TC-MOM189-015 The Area combobox offers active areas only, and the template list offers Equipment Template only", { tag: ["@positive", "@TC-MOM189-015"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    await test.step("Step 1", async () => {
      await dtPage.open();
      await dtPage.openCreatePage();
      await dtPage.expectAreaOptions(nameOf(data, "DS-MOM189-01"), nameOf(data, "DS-MOM189-03")); // 03 inactive
    });
    await test.step("Step 2", async () => {
      await dtPage.expectTemplateOptions(); // exactly "Equipment Template"

      await attachScreenshot(page, testInfo, shot("TC-MOM189-015 Detail view (New)"));
    });
  });

  test("TC-MOM189-017 Saving fails", { tag: ["@negative", "@TC-MOM189-017"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const dt = dtInput(data, "DS-MOM189-18");

    await test.step("Step 1", async () => {
      await dtPage.open();
      await dtPage.startCreate(dt);
    });
    await test.step("Step 2", async () => {
      const stop = await failApi(page, DTM_API, ["POST", "PUT"]);

      await dtPage.trySave();
      await dtPage.expectMessage(DTM_MESSAGES.saveFailed); // place of the message not in the FSD
      await attachScreenshot(page, testInfo, shot("TC-MOM189-017 Detail view after Create failed"));

      await stop();
      await dtPage.open();
      await dtPage.expectNotInList(dt.shelfId); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM189-017 List view"));
    });
  });

  // ---------- 9.2.3 Edit ----------

  test("TC-MOM189-018 Edit every editable field", { tag: ["@positive", "@TC-MOM189-018"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("\"-X\" added to the Shelf ID and \" X\" to the Name of DS-MOM189-07 (FSD step 2).");
    const old = dtInput(data, "DS-MOM189-07");
    const changes: Partial<DigiTagMaster> = {
      shelfId: `${old.shelfId}-X`,
      name: `${old.name} X`,
      area: nameOf(data, "DS-MOM189-02"),
      description: "Rack Q",
      remark: "Moved",
    };

    await test.step("Step 1-3", async () => {
      await dtPage.open();
      await dtPage.update(old.shelfId, changes);
    });
    await test.step("Step 4", async () => {
      await dtPage.openDetail(changes.shelfId!);
      await dtPage.expectDetail({ ...changes, template: old.template });

      await attachScreenshot(page, testInfo, shot("TC-MOM189-018 Detail view after Update"));
    });
  });

  test("TC-MOM189-019 Change only the case of the digi tag's own Shelf ID", { tag: ["@positive", "@TC-MOM189-019"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Shelf ID of DS-MOM189-07 typed in lower case.");
    const shelf = shelfOf(data, "DS-MOM189-07");
    const lower = shelf.toLowerCase();

    await test.step("Step 1-2", async () => {
      await dtPage.open();
      await dtPage.startEdit(shelf, { shelfId: lower });
    });
    await test.step("Step 3", async () => {
      await dtPage.saveForm(lower);
      await dtPage.expectDetail({ shelfId: lower });

      await attachScreenshot(page, testInfo, shot("TC-MOM189-019 Detail view after Update"));
    });
  });

  test("TC-MOM189-020 Change the Shelf ID to one that another digi tag has", { tag: ["@negative", "@TC-MOM189-020"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Shelf ID of DS-MOM189-04 typed in lower case.");
    const shelf = shelfOf(data, "DS-MOM189-07");
    const taken = shelfOf(data, "DS-MOM189-04");

    await test.step("Step 1-2", async () => {
      await dtPage.open();
      await dtPage.startEdit(shelf, { shelfId: taken.toLowerCase() });
    });
    await test.step("Step 3", async () => {
      await dtPage.trySave();
      await dtPage.expectToast(duplicateShelf(taken.toLowerCase(), taken));
      await attachScreenshot(page, testInfo, shot("TC-MOM189-020 Detail view after Update refused"));

      await dtPage.open(); // nothing is saved
      await dtPage.expectInList(shelf);
    });
  });

  test("TC-MOM189-021 A digi tag whose area became inactive can be saved when the area is not changed", { tag: ["@positive", "@TC-MOM189-021"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const shelf = shelfOf(data, "DS-MOM189-06");
    const area = nameOf(data, "DS-MOM189-03");

    await test.step("Step 1", async () => {
      await dtPage.openDetail(shelf);
      await dtPage.expectDetail({ area });
    });
    await test.step("Step 2", async () => {
      await dtPage.clickEdit(); // Area not changed
      await dtPage.fill({ remark: "Checked" });
    });
    await test.step("Step 3", async () => {
      await dtPage.saveForm(shelf);
    });
    await test.step("Step 4", async () => {
      await dtPage.openDetail(shelf);
      await dtPage.expectDetail({ area, remark: "Checked" });

      await attachScreenshot(page, testInfo, shot("TC-MOM189-021 Detail view after Update"));
    });
  });

  test("TC-MOM189-023 Save a digi tag that another user deleted", { tag: ["@negative", "@TC-MOM189-023"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "admin2" }] }, async ({ page, data, asUser }, testInfo) => {
    const shelf = shelfOf(data, "DS-MOM189-08");

    await test.step("Step 1", async () => {
      await dtPage.open();
      await dtPage.startEdit(shelf, {});
    });
    await test.step("Step 2", async () => {
      await data.remove("DS-MOM189-08", await asUser(OTHER_USER)); // another user (own login), by record number
    });
    await test.step("Step 3", async () => {
      await dtPage.fill({ remark: "By tester" });
      await dtPage.trySave();
      await dtPage.expectToastWithTitle(STD_TOASTS.deleted.title, STD_TOASTS.deleted.text);
      await attachScreenshot(page, testInfo, shot("TC-MOM189-023 Step 3 Detail view after Update refused")); // right after the toast
    });
    await test.step("Step 4", async () => {
      await dtPage.expectFormStillOpen(); // toast: the page stays, no "Back to List"
      await dtPage.open();
      await dtPage.expectNotInList(shelf);

      await attachScreenshot(page, testInfo, shot("TC-MOM189-023 Step 4 List view"));
    });
  });

  test("TC-MOM189-024 Save a digi tag that another user changed after it was opened", { tag: ["@negative", "@TC-MOM189-024"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "admin2" }] }, async ({ page, data, asUser }, testInfo) => {
    const otherName = fullNameOf(OTHER_USER);
    if (!otherName) {
      partial(`Step 3 ({User} is the other user) is not checked: ${OTHER_USER.toUpperCase()}_FULL_NAME is not set.`);
    }
    const shelf = shelfOf(data, "DS-MOM189-07");

    await test.step("Step 1", async () => {
      await dtPage.open();
      await dtPage.startEdit(shelf, {});
    });
    await test.step("Step 2", async () => {
      const other = new DigiTagMastersPage(await asUser(OTHER_USER)); // another user changes Description
      await other.open();
      await other.update(shelf, { description: "By B" });
    });
    await test.step("Step 3", async () => {
      await dtPage.fill({ remark: "By tester" });
      await dtPage.trySave();
      await dtPage.expectDialogWithTitle(STD_DIALOGS.outdated.title, STD_DIALOGS.outdated.text);
      if (otherName) {
        // "This record was changed by {User} on {Date Time} ..." — {User} = the other user.
        await dtPage.expectDialogWithTitle(STD_DIALOGS.outdated.title, [`This record was changed by ${otherName} on`]);
      }
      await attachScreenshot(page, testInfo, shot("TC-MOM189-024 Step 3 Detail view after Update refused"));
    });
    await test.step("Step 4", async () => {
      await dtPage.confirmDialog("Reload");
      await dtPage.expectFormStillOpen(); // stays in edit mode
      await dtPage.expectFormValues({ description: "By B", remark: data.get("DS-MOM189-07").value("Remark") }); // own change dropped

      await attachScreenshot(page, testInfo, shot("TC-MOM189-024 Step 4 Detail view"));
    });
  });

  test("TC-MOM189-025 A changed Shelf ID shows in the bin that uses the digi tag", { tag: ["@positive", "@TC-MOM189-025"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("\"-N\" added to the Shelf ID of DS-MOM189-11 (FSD step 1).");
    const shelf = shelfOf(data, "DS-MOM189-11");
    const newShelf = `${shelf}-N`;

    await test.step("Step 1", async () => {
      await dtPage.open();
      await dtPage.startEdit(shelf, { shelfId: newShelf });
    });
    await test.step("Step 2", async () => {
      await dtPage.saveForm(newShelf);
    });
    await test.step("Step 3", async () => {
      const bmPage = new BinMastersPage(page);
      await bmPage.openDetail(nameOf(data, "DS-MOM189-16"));
      await bmPage.expectDetail({ digiTag: digiTagOption(newShelf, nameOf(data, "DS-MOM189-11")) });

      await attachScreenshot(page, testInfo, shot("TC-MOM189-025 Step 3 Bin Masters detail view"));
    });
  });

  // ---------- 9.2.4 Active ----------

  test("TC-MOM189-026 An inactive digi tag cannot be selected in Bin Masters, and the bin that uses it keeps it", { tag: ["@positive", "@TC-MOM189-026"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const bmPage = new BinMastersPage(page);

    await test.step("Step 1", async () => {
      await bmPage.open();
      await bmPage.openCreatePage();
    });
    await test.step("Step 2", async () => {
      await bmPage.fill({ rack: rackOption(nameOf(data, "DS-MOM189-13"), nameOf(data, "DS-MOM189-12")) }); // "{Rack} - {Storage Location}"
    });
    await test.step("Step 3", async () => {
      await bmPage.expectDigiTagOptions(
        shelfOf(data, "DS-MOM189-04"),
        [dtOpt(data, "DS-MOM189-04")],
        shelfOf(data, "DS-MOM189-05"), // inactive
      );
      await attachScreenshot(page, testInfo, shot("TC-MOM189-026 Step 3 Bin Masters detail view (New)"));
    });
    await test.step("Step 4", async () => {
      await bmPage.openDetail(nameOf(data, "DS-MOM189-15"));
      await bmPage.expectDetail({ digiTag: dtOpt(data, "DS-MOM189-05") });

      await attachScreenshot(page, testInfo, shot("TC-MOM189-026 Step 4 Bin Masters detail view"));
    });
  });

  // ---------- 9.2.5 Delete ----------

  test("TC-MOM189-027 Delete an unused digi tag from its page", { tag: ["@positive", "@TC-MOM189-027"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const shelf = shelfOf(data, "DS-MOM189-08");

    await test.step("Step 1", async () => {
      await dtPage.openDetail(shelf);
    });
    await test.step("Step 2", async () => {
      await dtPage.askDeleteFromDetail(); // checks "Delete 1 Record?"
    });
    await test.step("Step 3", async () => {
      await dtPage.confirmDialog("Delete");
      await dtPage.open();
      await dtPage.expectNotInList(shelf);
      data.removedByTest("DS-MOM189-08");
      await attachScreenshot(page, testInfo, shot("TC-MOM189-027 Step 3 List view after Delete"));
    });
    await test.step("Step 4", async () => {
      await dtPage.showInactiveOnly(); // deleted, not set inactive
      await dtPage.expectNotInList(shelf);

      await attachScreenshot(page, testInfo, shot("TC-MOM189-027 Step 4 List view after Delete"));
    });
  });

  test("TC-MOM189-028 Delete an unused digi tag from the list", { tag: ["@positive", "@TC-MOM189-028"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const shelf = shelfOf(data, "DS-MOM189-08");

    await test.step("Step 1-2", async () => {
      await dtPage.open();
      await dtPage.delete([shelf]); // checks "Delete 1 Record?"
      data.removedByTest("DS-MOM189-08");

      await attachScreenshot(page, testInfo, shot("TC-MOM189-028 List view after Delete"));
    });
  });

  test("TC-MOM189-029 Cancel the delete confirmation", { tag: ["@positive", "@TC-MOM189-029"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const shelf = shelfOf(data, "DS-MOM189-08");

    await test.step("Step 1", async () => {
      await dtPage.openDetail(shelf);
    });
    await test.step("Step 2", async () => {
      await dtPage.askDeleteFromDetail();
    });
    await test.step("Step 3", async () => {
      await dtPage.confirmDialog("Cancel");
      await dtPage.open();
      await dtPage.expectInList(shelf);

      await attachScreenshot(page, testInfo, shot("TC-MOM189-029 List view after Cancel Delete"));
    });
  });

  test("TC-MOM189-031 A digi tag used by an inactive bin cannot be deleted", { tag: ["@negative", "@TC-MOM189-031"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const shelf = shelfOf(data, "DS-MOM189-10");

    await test.step("Step 1", async () => {
      await dtPage.openDetail(shelf);
    });
    await test.step("Step 2", async () => {
      await dtPage.askDeleteFromDetail();
      await dtPage.confirmDialog("Delete");
      await dtPage.expectToast(STD_MESSAGES.deleteInUse); // used by inactive bin DS-MOM189-14
      await attachScreenshot(page, testInfo, shot("TC-MOM189-031 Detail view after Delete refused"));

      await dtPage.open();
      await dtPage.expectInList(shelf); // nothing is deleted
    });
  });

  test("TC-MOM189-032 Delete a digi tag that another user deleted", { tag: ["@negative", "@TC-MOM189-032"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "admin2" }] }, async ({ page, data, asUser }, testInfo) => {
    const shelf = shelfOf(data, "DS-MOM189-08");

    await test.step("Step 1", async () => {
      await dtPage.openDetail(shelf);
    });
    await test.step("Step 2", async () => {
      await data.remove("DS-MOM189-08", await asUser(OTHER_USER)); // another user (own login), by record number
    });
    await test.step("Step 3", async () => {
      await dtPage.askDeleteFromDetail();
      await dtPage.confirmDialog("Delete");
      await dtPage.expectToastWithTitle(STD_TOASTS.deleted.title, STD_TOASTS.deleted.text);
      await attachScreenshot(page, testInfo, shot("TC-MOM189-032 Step 3 Detail view after Delete refused")); // right after the toast
    });
    await test.step("Step 4", async () => {
      await dtPage.expectDetailOpened(shelf); // toast: the page stays, no "Back to List"
      await dtPage.open();
      await dtPage.expectNotInList(shelf);

      await attachScreenshot(page, testInfo, shot("TC-MOM189-032 Step 4 List view"));
    });
  });

  test("TC-MOM189-033 Delete fails", { tag: ["@negative", "@TC-MOM189-033"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const shelf = shelfOf(data, "DS-MOM189-08");

    await test.step("Step 1", async () => {
      await dtPage.openDetail(shelf);
    });
    await test.step("Step 2", async () => {
      // Delete may be sent as DELETE or as POST (several ids): fail both.
      const stop = await failApi(page, DTM_API, ["DELETE", "POST"]);
      await dtPage.askDeleteFromDetail();
      await dtPage.confirmDialog("Delete");
      await dtPage.expectMessage(DTM_MESSAGES.saveFailed);
      await attachScreenshot(page, testInfo, shot("TC-MOM189-033 Detail view after Delete failed"));

      await stop();
      await dtPage.open();
      await dtPage.expectInList(shelf); // nothing is deleted

      await attachScreenshot(page, testInfo, shot("TC-MOM189-033 List view"));
    });
  });

  // ---------- 9.2.6 Authorization ----------
  // AUTOMATION_RULES_TCMS 13.10: control step as the default user first, then the user under test.

  test("TC-MOM189-034 A user without the Read action cannot see the menu", { tag: ["@negative", "@TC-MOM189-034"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "noread" }] }, async ({ page, data: _noDataSets, asUser }, testInfo) => {
    const home = homePathOf("noread");
    requireData(home, "NOREAD_HOME_PATH is not set: the one page user noread can open (docs/TEST_USERS.md).");

    await test.step("Control: a user with Read sees the menu", async () => {
      await dtPage.open();
      await new AccessPage(page).expectMenuShown(dtMenu(), true);
    });

    await test.step("Step 1", async () => {
      const noReadPage = await asUser("noread"); // no Read on Digi Tag Masters
      await noReadPage.goto(home);
      await new AccessPage(noReadPage).expectMenuShown(dtMenu(), false);

      await attachScreenshot(noReadPage, testInfo, shot("TC-MOM189-034 Step 1 Burger menu without Read"));
    });
  });

  test("TC-MOM189-035 Buttons are hidden for a Read only user", { tag: ["@negative", "@TC-MOM189-035"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "readonly" }] }, async ({ page, data, asUser }, testInfo) => {
    partial(LIST_DELETE_PARTIAL);
    partial("Step 2 (Save not shown) is not checked separately: Save shows only in edit mode, which needs Edit (checked hidden).");
    const shelf = shelfOf(data, "DS-MOM189-04");
    const admin = new AccessPage(page);

    await test.step("Control: a user with every action sees the buttons", async () => {
      await dtPage.open();
      await admin.expectNewAction(true);
      await admin.expectListDeleteAction(true, "Shelf ID", shelf);
      await dtPage.openDetail(shelf);
      await admin.expectEditAction(true);
      await admin.expectDetailDeleteAction(true);
    });

    const readOnlyPage = await asUser("readonly");
    const readOnlyDt = new DigiTagMastersPage(readOnlyPage);
    const readOnly = new AccessPage(readOnlyPage);

    await test.step("Step 1", async () => {
      await readOnlyDt.open();
      await readOnly.expectNewAction(false);
      await readOnly.expectListDeleteAction(false, "Shelf ID", shelf);

      await attachScreenshot(readOnlyPage, testInfo, shot("TC-MOM189-035 Step 1 List view (Read only)"));
    });

    await test.step("Step 2", async () => {
      await readOnlyDt.openDetail(shelf);
      await readOnly.expectEditAction(false);
      await readOnly.expectDetailDeleteAction(false);

      await attachScreenshot(readOnlyPage, testInfo, shot("TC-MOM189-035 Step 2 Detail view (Read only)"));
    });
  });

  // ---------- 9.2.7 Changes Seen by Other Menus ----------

  test("TC-MOM189-039 Change the area of a digi tag that a bin uses", { tag: ["@positive", "@TC-MOM189-039"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const shelf = shelfOf(data, "DS-MOM189-11");
    const newArea = nameOf(data, "DS-MOM189-02");
    const bmPage = new BinMastersPage(page);

    await test.step("Step 1", async () => {
      await dtPage.open();
      await dtPage.update(shelf, { area: newArea }); // not refused (confirmed 04 Dec 2026)
      await dtPage.expectDetail({ area: newArea });
      await attachScreenshot(page, testInfo, shot("TC-MOM189-039 Step 1 Detail view after Update"));
    });
    await test.step("Step 2", async () => {
      await bmPage.openDetail(nameOf(data, "DS-MOM189-16"));
      await bmPage.clickEdit(); // Rack and Digi Tag not changed
      await bmPage.fill({ remark: "Checked" });
    });
    await test.step("Step 3", async () => {
      await bmPage.trySave();
      await bmPage.expectMessage(BM_MESSAGES.digiTagArea(
        [dtOpt(data, "DS-MOM189-11"), shelf], // option text or Shelf ID (not confirmed)
        newArea,
        nameOf(data, "DS-MOM189-13"),
        nameOf(data, "DS-MOM189-01"),
      ));
      await bmPage.expectFormStillOpen(); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM189-039 Step 3 Bin Masters detail view after Update refused"));
    });
  });
});