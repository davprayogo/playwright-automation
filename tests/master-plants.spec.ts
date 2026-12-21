/**
 * MOM-0001 Master Plants — automation of FSD [LUMINA MES] MOM-0001 - Master Plants, Section 9.2,
 * run by TCMS (ZSN_ETCMS001). Built from the FSD revision 00 of 15 Dec 2026
 * (Section 9: DS-MOM0001-01..12, TC-MOM0001-067..096). Same Jira story as Master Users: the
 * test case IDs continue after Master Users (001..066).
 *
 * TEST DATA: only from the TCMS run setup file (RUN_SETUP_FILE), through data.get("DS-MOM0001-..").
 * The script makes no value. The provider creates the Setup data sets (plants, a business partner,
 * a server) before the test body and deletes what it created by record number after the test.
 * A test that creates an Input data set (form or import) calls data.created(ds) with the record
 * page open. Generate the run setup from the FSD itself:
 *   node tools/generate-run-setup.mjs --source "<path>/[LUMINA MES] MOM-0001 - Master Plants.md" ...
 *
 * IMPORT (FR-90..FR-140, MOM-0029 standard import; BasePage Section "Import", @utils/import-file):
 *  - Every import test downloads the template from Lumina first and writes its rows into THAT
 *    file (fillImportTemplate). Sheet, header and file format are Lumina's own; a renamed or
 *    added column fails the test instead of sending a file Lumina never made.
 *  - The template must have no data row under the header (fillImportTemplate refuses it, 088
 *    checks it): an example row would be mixed into the test rows.
 *  - Row values come from the import-row data sets DS-MOM0001-10..12 (labels = template columns).
 *  - The uploaded file is attached to the report (evidence of what was sent).
 *  - Records added by an import are handed to cleanup like form records: open the plant page,
 *    then data.created(ds).
 *  - "Nothing is saved" (076, 090, 091, 092, 093): expectNothingSaved. A plant saved anyway (an
 *    app bug) is handed to cleanup first, then the test fails, so it does not stay in Lumina.
 *  - Flow (confirmed 16 Dec 2026): Import -> upload -> Import -> modal "Preview Import" (every row
 *    with its Import Status) -> Start Import saves. Nothing is saved before Start Import.
 *  - Rows are given by DATA row number (1 = first row under the header); the preview shows
 *    Row No = data row + 1 (IMPORT_ROW_OFFSET = 1, confirmed).
 *  - A file with a failed row: tryStartImportAndClose() (Start Import only if enabled, then
 *    Cancel), then the list proves nothing was saved (FR-120), whatever the app does.
 *
 * USERS (test-data/users.json, docs/TEST_USERS.md, AUTOMATION_RULES_TCMS 13.10):
 *  - page = default user (admin): setup, cleanup, every test without another user, control steps.
 *  - asUser("admin2"): "another user" of 075, 080, 085.
 *  - asUser("noread"): 086 (opens NOREAD_HOME_PATH first).
 *  - asUser("importOnly"): 094 (new user: not in the Superuser group, Import on Master Plants).
 *  - asUser("readonly"): 095 (no Import action).
 *
 * Tags: @positive / @negative (FSD Type) and @TC-MOM0001-xxx (TCMS selects by ID).
 * Variations (in the script, from the TCMS values): lower case, " X" added at the end, a column
 * left empty. Each test that uses one says so in a "variation" annotation.
 *
 * Automated:
 *  - @positive: 067, 069, 070, 071, 076, 077, 078, 081, 082, 083, 084, 088, 089, 090, 094
 *  - @negative: 072, 073, 074, 075, 079, 080, 085, 086, 091, 092, 093, 095
 *  Partial (see the "partial" annotation): 069, 070, 071 (Active on the plant page: the toggle has
 *  no detail text), 075 ("at the same time" is best effort), 080 (when ADMIN2_FULL_NAME is not
 *  set), 095 (step 2 API request).
 *
 * Not automated (Manual in TCMS: no @TC tag):
 *  - 068 (Quick Search: its DOM / test ids are not known yet, same as TC-MOM98-003)
 *  - 087 (API request without the Superuser group: no API client yet, rules 13.10.5)
 *  - 096 (1,000 rows by import): the 1,000 plants have no data set each, so the provider cannot
 *    own them and cleanup would leave them in Lumina. Needs a bulk cleanup (e.g. a data set that
 *    stands for "rows N..M of an import") before it can run unattended. Run it manually, then
 *    delete the plants by hand.
 *
 * Messages (AUTOMATION_RULES Section 10, MOM-0029 standards):
 *  - Required: inline, STD_MESSAGES.required. FSD FR-20 message is still open.
 *  - Duplicate Code / Name: toast, duplicateRecordMessage. FSD FR-30 / FR-40 write their own texts
 *    and Section 9 the "Duplicate Record" modal: finding.
 *  - Data Outdated: modal, STD_DIALOGS. Record Deleted: toast with a title, STD_TOASTS
 *    (expectToastWithTitle, confirmed 21 Dec 2026; FSD: modal). The page stays, no "Back to List".
 *  - Import row errors: Import Status cell of the row in "Preview Import"; Start Import is
 *    disabled while a row fails (confirmed). Duplicate INSIDE the file (confirmed):
 *    "Duplicate 'Code' in file - same as row 2" (importDuplicateInFileMessage). Plant Name of
 *    another plant in Lumina (092, confirmed): the FR-40 text "The name already exists. Please
 *    use a different name." (MasterPlantsPage.IMPORT_NAME_EXISTS).
 * Confirmations wait until the app has processed them (BasePage.confirmDialog, rules 7.1).
 * Retries must be 0 in TCMS runs: a retry would create the same dummy values again.
 *
 * NOT CONFIRMED in the UI (check before the first run, change in one place):
 *  - routes of Master Plants / Master Business Partners / Master Servers (Page Object `path`)
 *  - test ids mp-*, mbp-*, ms-*
 *  - H6 title of a plant (Code assumed), plant and BP option text in Master Servers (Name assumed)
 *  - list header of the remark column ("Remark" assumed, like the form) and the field name in the
 *    duplicate toast ("Code" / "Name" assumed, like the form)
 * Confirmed (16 Dec 2026): list headers "Plant Code" / "Plant Name", form and detail labels
 * "Code" / "Name" / "Remark", field id mp-remark. Import test ids (BasePage Section "Import"), and Active is not on the
 * plant form: a new plant is active, Active changes through the general Lumina active/inactive
 * process (More → Deactivate), also for the setup of DS-MOM0001-02 (RecordPage).
 */
import { expect, test } from "@tcms/fixtures";
import type { DataProvider } from "@tcms/dataProvider";
import { requireData } from "@tcms/errors";
import {
  MP_IMPORT_COLUMNS,
  MP_LIST_COLUMNS,
  MP_MENU,
  MasterPlantsPage,
} from "@menus/master-plants/MasterPlantsPage";
import { toMasterPlant, toPlantImportRow } from "@menus/master-plants/master-plant.tcms";
import type { MasterPlant, PlantImportRow } from "@menus/master-plants/master-plant.data";
import { MasterServersPage } from "@menus/master-servers/MasterServersPage";
import { toMasterServer } from "@menus/master-servers/master-server.tcms";
import { AccessPage } from "@core/AccessPage";
import {
  IMPORT_PREVIEW,
  STD_DIALOGS,
  STD_MESSAGES,
  STD_TOASTS,
  importDuplicateInFileMessage,
  importRequiredMessage,
} from "@core/constants";
import { fullNameOf, homePathOf, type UserName } from "@core/Users";
import { attachScreenshot } from "@utils/screenshot";
import { countImportRows, fillImportTemplate, importFileType, readImportHeaders } from "@utils/import-file";

/** "Another user" of 075, 080, 085: a second account, not a second page of the same login. */
const OTHER_USER: UserName = "admin2";

/** 094: not in the Superuser group, Import action on Master Plants. */
const IMPORT_USER: UserName = "importOnly";

const shot = (step: string) => `Master Plants - ${step}`;

test.describe("MOM-0001 Master Plants", () => {
  let mpPage: MasterPlantsPage;

  /** Page Object data of a plant data set, with test-specific changes. */
  const plant = (data: DataProvider, ds: string, changes: Partial<MasterPlant> = {}): MasterPlant => ({
    ...toMasterPlant(data.get(ds).values),
    ...changes,
  });

  /** One import row of an import-row data set, with test-specific changes. */
  const importRow = (data: DataProvider, ds: string, changes: Partial<PlantImportRow> = {}): PlantImportRow => ({
    ...toPlantImportRow(data.get(ds).values),
    ...changes,
  });

  /** Create the plant of an Input data set through the form, and hand it to cleanup. */
  const createPlant = async (data: DataProvider, ds: string, value: MasterPlant) => {
    await mpPage.open();
    await mpPage.create(value);
    await data.created(ds);
  };

  /** A plant saved by the test (import, or another user): open its page, then hand it to cleanup. */
  const ownByCode = async (data: DataProvider, ds: string, code: string) => {
    await mpPage.openDetail(code);
    await data.created(ds);
  };

  /**
   * "Nothing is saved": no plant with these Codes is in the list. A plant that WAS saved (an app
   * bug, the very thing the test looks for) is handed to cleanup first, then the test fails:
   * otherwise it would stay in Lumina. `plants`: [data set, Code] of each plant that must not exist.
   * Leaves the list open.
   */
  const expectNothingSaved = async (data: DataProvider, plants: readonly (readonly [ds: string, code: string])[]) => {
    const saved: string[] = [];
    for (const [ds, code] of plants) {
      if ((await mpPage.countInList(code)) > 0) {
        await ownByCode(data, ds, code);
        saved.push(code);
      }
    }
    await mpPage.open();
    expect(saved, "Plants saved although nothing may be saved (handed to cleanup)").toEqual([]);
  };

  /**
   * FSD "Fill the template": open Import on `page`, download the template, write the rows into it,
   * attach the file. Leaves the import dialog open. Returns the file to upload.
   */
  const prepareImportFile = async (on: MasterPlantsPage, name: string, rows: PlantImportRow[]) => {
    const testInfo = test.info();
    await on.open();
    await on.openImport();
    const template = await on.downloadImportTemplate(testInfo.outputPath());
    // The template as Lumina gave it, before it is filled: evidence when the template changes.
    await testInfo.attach(`${name} template`, { path: template, contentType: importFileType(template) });
    const ext = template.slice(template.lastIndexOf("."));
    const file = await fillImportTemplate(
      template,
      testInfo.outputPath(`${name}${ext}`),
      rows.map((row) => MasterPlantsPage.importRow(row)),
    );
    await testInfo.attach(`${name}${ext}`, { path: file, contentType: importFileType(file) });
    return file;
  };

  /** Upload a file in the open import dialog and click Import: the "Preview Import" modal opens. */
  const sendImport = async (on: MasterPlantsPage, file: string) => {
    await on.uploadImportFile(file);
    await on.submitImport();
  };

  /** FSD "Complete the import": Start Import in the preview, then no dialog stays open. */
  const finishImport = async (on: MasterPlantsPage) => {
    await on.startImport();
    await on.expectImportDone();
  };

  const partial = (description: string) =>
    test.info().annotations.push({ type: "partial", description });
  const variation = (description: string) =>
    test.info().annotations.push({ type: "variation", description });

  const ACTIVE_ON_DETAIL =
    "Active on the plant page is not checked there: it has no detail text (rules 9.2). It is checked in the list instead.";

  test.beforeEach(async ({ page }) => {
    mpPage = new MasterPlantsPage(page);
    // Leaving a refused or unsaved form may raise a browser "leave page?" prompt: accept it.
    page.on("dialog", (dialog) => dialog.accept());
  });

  test.afterEach(async ({ page }) => {
    // The data cleanup runs after this hook, in the TCMS fixture, by record number.
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  // ---------- 9.2.1 List and Detail ----------

  test("TC-MOM0001-067 The list shows plants with every column", { tag: ["@positive", "@TC-MOM0001-067"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const value = plant(data, "DS-MOM0001-01");

    await test.step("Step 1", async () => {
      await mpPage.open();
      await mpPage.expectListColumns([...MP_LIST_COLUMNS]);
      await mpPage.expectRow(value.code, { "Plant Name": value.name, Active: true, Remark: value.remark });

      await attachScreenshot(page, testInfo, shot("TC-MOM0001-067 List view"));
    });
  });

  test("TC-MOM0001-069 The detail page shows every field", { tag: ["@positive", "@TC-MOM0001-069"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    partial(`Step 1 (Active Yes): ${ACTIVE_ON_DETAIL}`);
    const value = plant(data, "DS-MOM0001-01");

    await test.step("Step 1", async () => {
      await mpPage.open();
      await mpPage.expectRow(value.code, { Active: true });
      await mpPage.openDetail(value.code); // H6 title = Code (assumed)
      await mpPage.expectDetail(value);

      await attachScreenshot(page, testInfo, shot("TC-MOM0001-069 Detail view"));
    });
  });

  // ---------- 9.2.2 Create ----------

  test("TC-MOM0001-070 Create a plant with all fields", { tag: ["@positive", "@TC-MOM0001-070"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    partial(`Step 2 (Active Yes on the plant page): ${ACTIVE_ON_DETAIL}`);
    const value = plant(data, "DS-MOM0001-07");

    await test.step("Step 1-2", async () => {
      await createPlant(data, "DS-MOM0001-07", value); // asserts H6 title = Code
      await mpPage.expectDetail(value);
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-070 Step 2 Detail view after Create"));
    });

    await test.step("Step 3", async () => {
      await mpPage.open();
      await mpPage.expectRow(value.code, { "Plant Name": value.name, Active: true, Remark: value.remark });

      await attachScreenshot(page, testInfo, shot("TC-MOM0001-070 Step 3 List view"));
    });
  });

  test("TC-MOM0001-071 Create a plant with the mandatory fields only", { tag: ["@positive", "@TC-MOM0001-071"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    partial(`Step 2 (Active Yes on the plant page): ${ACTIVE_ON_DETAIL}`);
    const value = plant(data, "DS-MOM0001-08"); // no Remark in the data set

    await test.step("Step 1-2", async () => {
      await createPlant(data, "DS-MOM0001-08", value);
      await mpPage.expectDetail({ ...value, remark: "" });
      await mpPage.open();
      await mpPage.expectRow(value.code, { Active: true });

      await attachScreenshot(page, testInfo, shot("TC-MOM0001-071 Step 2 List view after Create"));
    });
  });

  test("TC-MOM0001-072 Code and Name empty or spaces only", { tag: ["@negative", "@TC-MOM0001-072"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data: _noDataSets }, testInfo) => {
    await test.step("Step 1", async () => {
      await mpPage.open();
      await mpPage.startCreate({ name: "   " }); // Code left empty, Name spaces only: from the FSD step
    });
    await test.step("Step 2", async () => {
      await mpPage.trySave();
      await mpPage.expectFieldErrors(["code", "name"], STD_MESSAGES.required);
      await mpPage.expectFormStillOpen(); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM0001-072 Step 2 Detail view after Create refused"));
    });
  });

  test("TC-MOM0001-073 Duplicate Code is refused, ignoring case, also against an inactive plant", { tag: ["@negative", "@TC-MOM0001-073"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Code of DS-MOM0001-01 and of DS-MOM0001-02 typed in lower case.");
    const input = plant(data, "DS-MOM0001-07");
    const active = plant(data, "DS-MOM0001-01");
    const inactive = plant(data, "DS-MOM0001-02");
    const lowerActive = active.code.toLowerCase();
    const lowerInactive = inactive.code.toLowerCase();

    await test.step("Step 1", async () => {
      await mpPage.open();
      await mpPage.startCreate({ ...input, code: lowerActive });
      await mpPage.trySave();
      await mpPage.expectDuplicateToast("Code", [lowerActive, active.code]);
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-073 Step 1 Detail view after Create refused")); // right after the toast
      await mpPage.expectFormStillOpen(); // nothing is saved
    });

    await test.step("Step 2", async () => {
      await mpPage.fill({ code: lowerInactive });
      await mpPage.trySave();
      await mpPage.expectDuplicateToast("Code", [lowerInactive, inactive.code]);
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-073 Step 2 Detail view after Create refused")); // right after the toast
      await mpPage.expectFormStillOpen(); // nothing is saved
    });
  });

  test("TC-MOM0001-074 Duplicate Name is refused, ignoring case, also against an inactive plant", { tag: ["@negative", "@TC-MOM0001-074"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Name of DS-MOM0001-01 and of DS-MOM0001-02 typed in lower case.");
    const input = plant(data, "DS-MOM0001-07");
    const active = plant(data, "DS-MOM0001-01");
    const inactive = plant(data, "DS-MOM0001-02");
    const lowerActive = active.name.toLowerCase();
    const lowerInactive = inactive.name.toLowerCase();

    await test.step("Step 1", async () => {
      await mpPage.open();
      await mpPage.startCreate({ ...input, name: lowerActive });
      await mpPage.trySave();
      await mpPage.expectDuplicateToast("Name", [lowerActive, active.name]);
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-074 Step 1 Detail view after Create refused"));
      await mpPage.expectFormStillOpen();
    });

    await test.step("Step 2", async () => {
      await mpPage.fill({ name: lowerInactive });
      await mpPage.trySave();
      await mpPage.expectDuplicateToast("Name", [lowerInactive, inactive.name]);
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-074 Step 2 Detail view after Create refused"));
      await mpPage.expectFormStillOpen();
    });
  });

  test("TC-MOM0001-075 Two users save the same Code at the same time", { tag: ["@negative", "@TC-MOM0001-075"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "admin2" }] }, async ({ page, data, asUser }, testInfo) => {
    partial("Step 2 (\"at the same time\"): both saves are started together (Promise.all), but the browser cannot promise they reach the server at the same moment. If both arrive one after the other, the test still checks the same result (one saved, one refused).");
    const value = plant(data, "DS-MOM0001-07");
    const otherPage = await asUser(OTHER_USER);
    const other = new MasterPlantsPage(otherPage);

    await test.step("Step 1", async () => {
      await mpPage.open();
      await mpPage.startCreate(value);
      await other.open();
      await other.startCreate(value);
    });

    await test.step("Step 2", async () => {
      await Promise.all([mpPage.trySave(), other.trySave()]);
      // Exactly one of the two users gets the duplicate toast; it is not known which one.
      await Promise.any([
        mpPage.expectDuplicateToast("Code", [value.code]),
        other.expectDuplicateToast("Code", [value.code]),
      ]);
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-075 Step 2 Detail view (tester)"));
      await attachScreenshot(otherPage, testInfo, shot("TC-MOM0001-075 Step 2 Detail view (other user)"));

      await mpPage.open();
      await mpPage.expectInList(value.code); // exactly one row with this Code
      await ownByCode(data, "DS-MOM0001-07", value.code); // whoever saved it: cleanup by record number
    });
  });

  test("TC-MOM0001-076 Cancel the save confirmation", { tag: ["@positive", "@TC-MOM0001-076"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const value = plant(data, "DS-MOM0001-07");

    await test.step("Step 1", async () => {
      await mpPage.open();
      await mpPage.startCreate(value);
    });
    await test.step("Step 2", async () => {
      await mpPage.clickSave();
      await mpPage.confirmDialog("Cancel");
      await mpPage.expectFormStillOpen(); // the form stays open with the entered values
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-076 Step 2 Detail view after Cancel"));

      await expectNothingSaved(data, [["DS-MOM0001-07", value.code]]);
    });
  });

  // ---------- 9.2.3 Edit ----------

  test("TC-MOM0001-077 Edit Name and Remark", { tag: ["@positive", "@TC-MOM0001-077"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("\" X\" added to the Name of DS-MOM0001-03 (FSD step 2).");
    const value = plant(data, "DS-MOM0001-03");
    const changes = { name: `${value.name} X`, remark: "After edit" }; // Remark: literal in the FSD step

    await test.step("Step 1-3", async () => {
      await mpPage.open();
      await mpPage.update(value.code, changes);
    });
    await test.step("Step 4", async () => {
      await mpPage.openDetail(value.code); // Code is unchanged: H6 title
      await mpPage.expectDetail(changes);

      await attachScreenshot(page, testInfo, shot("TC-MOM0001-077 Step 4 Detail view after Update"));
    });
  });

  test("TC-MOM0001-078 Change only the case of the plant's own Name", { tag: ["@positive", "@TC-MOM0001-078"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Name of DS-MOM0001-03 changed to lower case.");
    const value = plant(data, "DS-MOM0001-03");
    const lower = value.name.toLowerCase();

    await test.step("Step 1-3", async () => {
      await mpPage.open();
      await mpPage.update(value.code, { name: lower }); // saved: no Duplicate Record, H6 opens
      await mpPage.expectDetail({ name: lower });

      await attachScreenshot(page, testInfo, shot("TC-MOM0001-078 Step 3 Detail view after Update"));
    });
  });

  test("TC-MOM0001-079 Change the Name to one that another plant has", { tag: ["@negative", "@TC-MOM0001-079"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const value = plant(data, "DS-MOM0001-03");
    const existing = plant(data, "DS-MOM0001-01");

    await test.step("Step 1-2", async () => {
      await mpPage.open();
      await mpPage.startEdit(value.code, { name: existing.name });
    });
    await test.step("Step 3", async () => {
      await mpPage.trySave();
      await mpPage.expectDuplicateToast("Name", [existing.name]);
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-079 Step 3 Detail view after Update refused")); // right after the toast

      await mpPage.open();
      await mpPage.expectRow(value.code, { "Plant Name": value.name }); // nothing is saved
    });
  });

  test("TC-MOM0001-080 Save a plant that another user changed after it was opened", { tag: ["@negative", "@TC-MOM0001-080"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "admin2" }] }, async ({ page, data, asUser }, testInfo) => {
    const otherName = fullNameOf(OTHER_USER);
    if (!otherName) {
      partial(`Step 3 ({User} is the other user) is not checked: ${OTHER_USER.toUpperCase()}_FULL_NAME is not set.`);
    }
    const value = plant(data, "DS-MOM0001-03");

    await test.step("Step 1", async () => {
      await mpPage.open();
      await mpPage.startEdit(value.code, {});
    });

    await test.step("Step 2", async () => {
      const other = new MasterPlantsPage(await asUser(OTHER_USER));
      await other.open();
      await other.update(value.code, { remark: "By other user" }); // literal in the FSD step
    });

    await test.step("Step 3", async () => {
      await mpPage.fill({ remark: "By tester" });
      await mpPage.trySave();
      await mpPage.expectDialogWithTitle(STD_DIALOGS.outdated.title, STD_DIALOGS.outdated.text);
      if (otherName) {
        await mpPage.expectDialogWithTitle(STD_DIALOGS.outdated.title, [`This record was changed by ${otherName} on`]);
      }
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-080 Step 3 Detail view after Update refused"));
    });

    await test.step("Step 4", async () => {
      await mpPage.confirmDialog("Reload");
      await mpPage.expectFormStillOpen(); // stays in edit mode
      await mpPage.expectFormValues({ remark: "By other user" }); // the tester's Remark is not kept

      await attachScreenshot(page, testInfo, shot("TC-MOM0001-080 Step 4 Detail view"));
    });
  });

  // ---------- 9.2.4 Active and References ----------

  test("TC-MOM0001-081 Set a plant to inactive", { tag: ["@positive", "@TC-MOM0001-081"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const { code } = plant(data, "DS-MOM0001-03");

    await test.step("Step 1", async () => {
      await mpPage.openDetail(code);
    });

    await test.step("Step 2", async () => {
      await mpPage.deactivateFromDetail(); // general Lumina process: More → Deactivate → confirm
      // Whether the default list hides inactive plants is still open (FSD open item 6):
      // read the plant from the inactive-only list, which works either way.
      await mpPage.open();
      await mpPage.showInactiveOnly();
      await mpPage.expectRow(code, { Active: false });

      await attachScreenshot(page, testInfo, shot("TC-MOM0001-081 Step 2 List view after Deactivate"));
    });
  });

  test("TC-MOM0001-082 An inactive plant cannot be selected on a new server, and the server that uses it keeps it", { tag: ["@positive", "@TC-MOM0001-082"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const active = plant(data, "DS-MOM0001-01").name;
    const inactive = plant(data, "DS-MOM0001-02").name;
    const server = toMasterServer(data.get("DS-MOM0001-06").values);
    const msPage = new MasterServersPage(page);

    await test.step("Step 1-2", async () => {
      await msPage.open();
      await msPage.openCreatePage();
      // The active plant proves the combobox lists plants at all, so "not offered" cannot pass
      // on an empty or broken list.
      await msPage.expectPlantOffered(active, true);
      await msPage.expectPlantOffered(inactive, false);

      await attachScreenshot(page, testInfo, shot("TC-MOM0001-082 Step 2 Master Servers New"));
    });

    await test.step("Step 3", async () => {
      await msPage.openDetail(server.name);
      await msPage.expectDetail({ plant: inactive });

      await attachScreenshot(page, testInfo, shot("TC-MOM0001-082 Step 3 Master Server Detail view"));
    });
  });

  // ---------- 9.2.5 Delete ----------

  test("TC-MOM0001-083 Delete an unused plant from the list", { tag: ["@positive", "@TC-MOM0001-083"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const { code } = plant(data, "DS-MOM0001-04");

    await test.step("Step 1-2", async () => {
      await mpPage.open();
      await mpPage.delete([code]); // checks "Delete 1 Record?"
      data.removedByTest("DS-MOM0001-04");

      await attachScreenshot(page, testInfo, shot("TC-MOM0001-083 Step 2 List view after Delete"));
    });
  });

  test("TC-MOM0001-084 Cancel the delete confirmation", { tag: ["@positive", "@TC-MOM0001-084"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const { code } = plant(data, "DS-MOM0001-04");

    await test.step("Step 1-3", async () => {
      await mpPage.cancelDeleteFromDetail(code); // checks "Delete 1 Record?", then the plant stays

      await attachScreenshot(page, testInfo, shot("TC-MOM0001-084 Step 3 List view after Cancel Delete"));
    });
  });

  test("TC-MOM0001-085 Save a plant that another user deleted", { tag: ["@negative", "@TC-MOM0001-085"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "admin2" }] }, async ({ page, data, asUser }, testInfo) => {
    const { code } = plant(data, "DS-MOM0001-04");

    await test.step("Step 1", async () => {
      await mpPage.open();
      await mpPage.startEdit(code, {});
    });
    await test.step("Step 2", async () => {
      await data.remove("DS-MOM0001-04", await asUser(OTHER_USER)); // another user (own login), by record number
    });
    await test.step("Step 3", async () => {
      await mpPage.fill({ remark: "Changed" });
      await mpPage.trySave();
      await mpPage.expectToastWithTitle(STD_TOASTS.deleted.title, STD_TOASTS.deleted.text);
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-085 Step 3 Detail view after Update refused")); // right after the toast
    });
    await test.step("Step 4", async () => {
      await mpPage.expectFormStillOpen(); // toast: the page stays, no "Back to List"
      await mpPage.open();
      await mpPage.expectNotInList(code);

      await attachScreenshot(page, testInfo, shot("TC-MOM0001-085 Step 4 List view"));
    });
  });

  // ---------- 9.2.6 Authorization ----------
  // AUTOMATION_RULES_TCMS 13.10: control step as the default user first, then the user under test.

  test("TC-MOM0001-086 A user outside the Superuser group cannot see the menu", { tag: ["@negative", "@TC-MOM0001-086"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "noread" }] }, async ({ page, data: _noDataSets, asUser }, testInfo) => {
    const home = homePathOf("noread");
    requireData(home, "NOREAD_HOME_PATH is not set: the one page user noread can open (docs/TEST_USERS.md).");

    await test.step("Control: a Superuser sees the menu", async () => {
      await mpPage.open();
      await new AccessPage(page).expectMenuShown(MP_MENU, true);
    });

    await test.step("Step 1", async () => {
      const noReadPage = await asUser("noread"); // not in the Superuser group
      await noReadPage.goto(home);
      await new AccessPage(noReadPage).expectMenuShown(MP_MENU, false);

      await attachScreenshot(noReadPage, testInfo, shot("TC-MOM0001-086 Step 1 Burger menu without the Superuser group"));
    });
  });

  // ---------- 9.2.7 Import ----------

  test("TC-MOM0001-088 Download the import template", { tag: ["@positive", "@TC-MOM0001-088"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data: _noDataSets }, testInfo) => {
    let template = "";

    await test.step("Step 1", async () => {
      await mpPage.open();
      await new AccessPage(page).expectImportAction(true);
      await mpPage.openImport();
    });

    await test.step("Step 2", async () => {
      template = await mpPage.downloadImportTemplate(testInfo.outputPath());
      await testInfo.attach("template", { path: template, contentType: importFileType(template) });
      // Exactly the three columns, in this order, and no Active column (FR-90).
      expect(await readImportHeaders(template)).toEqual([...MP_IMPORT_COLUMNS]);
      // An empty template: an example row would be mixed into every import test (@utils/import-file).
      expect(await countImportRows(template), "Data rows under the header of the template").toBe(0);

      await attachScreenshot(page, testInfo, shot("TC-MOM0001-088 Step 2 Import dialog"));
    });
  });

  test("TC-MOM0001-089 Import adds a new plant", { tag: ["@positive", "@TC-MOM0001-089"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const row = importRow(data, "DS-MOM0001-10");
    let file = "";

    await test.step("Step 1", async () => {
      file = await prepareImportFile(mpPage, "TC-MOM0001-089 import", [row]);
    });
    await test.step("Step 2", async () => {
      await sendImport(mpPage, file);
      await mpPage.expectImportPreview({ total: 1, created: 1 });
      await mpPage.expectImportRowStatus(1, IMPORT_PREVIEW.status.insert); // no error on the row
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-089 Step 2 Preview Import"));
      await finishImport(mpPage);
      // Hand the plant to cleanup at once: a later failure must not leave it in Lumina.
      await ownByCode(data, "DS-MOM0001-10", row.code);
    });
    await test.step("Step 3", async () => {
      await mpPage.expectDetail({ code: row.code, name: row.name, remark: row.remark }); // detail is open
      await mpPage.open();
      await mpPage.expectRow(row.code, { Active: true }); // a plant added by import is active (FSD open item 13)

      await attachScreenshot(page, testInfo, shot("TC-MOM0001-089 Step 3 List view"));
    });
  });

  test("TC-MOM0001-090 Import updates Name and Remark of a plant matched by Plant Code, ignoring case", { tag: ["@positive", "@TC-MOM0001-090"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Plant Code of DS-MOM0001-11 (= Code of DS-MOM0001-09) written in lower case in the file.");
    const target = plant(data, "DS-MOM0001-09");
    const row = importRow(data, "DS-MOM0001-11", { code: target.code.toLowerCase() });
    let file = "";

    await test.step("Step 1", async () => {
      file = await prepareImportFile(mpPage, "TC-MOM0001-090 import", [row]);
    });
    await test.step("Step 2", async () => {
      await sendImport(mpPage, file);
      // Update texts confirmed (IMPORT_PREVIEW). "No new plant" is proven in the list below.
      await mpPage.expectImportPreview({ total: 1, updated: 1 });
      await mpPage.expectImportRowStatus(1, IMPORT_PREVIEW.status.update);
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-090 Step 2 Preview Import"));
      await finishImport(mpPage);
      await expectNothingSaved(data, [["DS-MOM0001-11", row.code]]); // no new plant with the lower-case code
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-090 Step 2 List view after Import"));
    });
    await test.step("Step 3", async () => {
      await mpPage.expectRow(target.code, { "Plant Name": row.name, Remark: row.remark, Active: true }); // Code and Active unchanged
      await mpPage.openDetail(target.code);
      await mpPage.expectDetail({ code: target.code, name: row.name, remark: row.remark });

      await attachScreenshot(page, testInfo, shot("TC-MOM0001-090 Step 3 Detail view"));
    });
  });

  test("TC-MOM0001-091 One failed row stops the whole import, and the fixed file imports", { tag: ["@negative", "@TC-MOM0001-091"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Row 2 = DS-MOM0001-12 with Plant Name left empty (FSD step 1).");
    const first = importRow(data, "DS-MOM0001-10");
    const second = importRow(data, "DS-MOM0001-12");
    let file = "";

    await test.step("Step 1", async () => {
      file = await prepareImportFile(mpPage, "TC-MOM0001-091 import with error", [first, { ...second, name: "" }]);
    });

    await test.step("Step 2", async () => {
      await sendImport(mpPage, file);
      await mpPage.expectImportPreview({ total: 2, created: 1, errors: 1 });
      // Confirmed: import uses "'Name' is required", not the inline form text STD_MESSAGES.required.
      await mpPage.expectImportRowErrors([{ row: 2, message: importRequiredMessage("Name") }]);
      await mpPage.expectImportRowStatus(1, IMPORT_PREVIEW.status.insert); // row 1 has no error
      await mpPage.expectStartImportDisabled(); // all or nothing (FR-120)
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-091 Step 2 Preview Import with error"));
      await mpPage.tryStartImportAndClose();

      // All or nothing: the valid row 1 is not saved either.
      await expectNothingSaved(data, [["DS-MOM0001-10", first.code], ["DS-MOM0001-12", second.code]]);
    });

    await test.step("Step 3", async () => {
      const fixed = await prepareImportFile(mpPage, "TC-MOM0001-091 import fixed", [first, second]);
      await sendImport(mpPage, fixed);
      await mpPage.expectImportPreview({ total: 2, created: 2 });
      await finishImport(mpPage);
      // Hand both plants to cleanup at once (openDetail also proves each one exists).
      await ownByCode(data, "DS-MOM0001-10", first.code);
      await ownByCode(data, "DS-MOM0001-12", second.code);
      await mpPage.open();
      await mpPage.expectInList(first.code);
      await mpPage.expectInList(second.code);
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-091 Step 3 List view after Import"));
    });
  });

  test("TC-MOM0001-092 A row with the Plant Name of another plant fails", { tag: ["@negative", "@TC-MOM0001-092"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Plant Name of the row = Name of DS-MOM0001-01 in lower case.");
    const existing = plant(data, "DS-MOM0001-01");
    const typed = existing.name.toLowerCase();
    const row = importRow(data, "DS-MOM0001-10", { name: typed });
    let file = "";

    await test.step("Step 1", async () => {
      file = await prepareImportFile(mpPage, "TC-MOM0001-092 import", [row]);
    });
    await test.step("Step 2", async () => {
      await sendImport(mpPage, file);
      await mpPage.expectImportPreview({ total: 1, errors: 1 });
      // Confirmed: the FR-40 text (case ignored: the lower-case name is refused too).
      await mpPage.expectImportRowErrors([{ row: 1, message: MasterPlantsPage.IMPORT_NAME_EXISTS }]);
      await mpPage.expectStartImportDisabled();
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-092 Step 2 Preview Import with error"));
      await mpPage.tryStartImportAndClose();

      await expectNothingSaved(data, [["DS-MOM0001-10", row.code]]);
      await mpPage.expectRow(existing.code, { "Plant Name": existing.name }); // the other plant keeps its Name
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-092 Step 2 List view after Import refused"));
    });
  });

  test("TC-MOM0001-093 The same Plant Code or Plant Name twice in one file fails", { tag: ["@negative", "@TC-MOM0001-093"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Row 2 = DS-MOM0001-12 with the Plant Code (step 1, lower case) or the Plant Name (step 2) of DS-MOM0001-10.");
    const first = importRow(data, "DS-MOM0001-10");
    const second = importRow(data, "DS-MOM0001-12");
    const sameCode = first.code.toLowerCase();

    await test.step("Step 1", async () => {
      const file = await prepareImportFile(mpPage, "TC-MOM0001-093 same code", [first, { ...second, code: sameCode }]);
      await sendImport(mpPage, file);
      // Confirmed: the LATER row gets "Duplicate 'Code' in file - same as row {Row No of row 1}".
      await mpPage.expectImportPreview({ total: 2, created: 1, errors: 1 });
      await mpPage.expectImportRowStatus(1, IMPORT_PREVIEW.status.insert);
      await mpPage.expectImportRowErrors([{ row: 2, message: importDuplicateInFileMessage("Code", 1) }]);
      await mpPage.expectStartImportDisabled();
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-093 Step 1 Preview Import with error"));
      await mpPage.tryStartImportAndClose();
    });

    await test.step("Step 2", async () => {
      const file = await prepareImportFile(mpPage, "TC-MOM0001-093 same name", [first, { ...second, name: first.name }]);
      await sendImport(mpPage, file);
      await mpPage.expectImportPreview({ total: 2, created: 1, errors: 1 });
      await mpPage.expectImportRowErrors([{ row: 2, message: importDuplicateInFileMessage("Name", 1) }]);
      await mpPage.expectStartImportDisabled();
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-093 Step 2 Preview Import with error"));
      await mpPage.tryStartImportAndClose();

      // Nothing is saved after both steps.
      await expectNothingSaved(data, [["DS-MOM0001-10", first.code], ["DS-MOM0001-12", second.code]]);
      await attachScreenshot(page, testInfo, shot("TC-MOM0001-093 Step 2 List view after Import refused"));
    });
  });

  test("TC-MOM0001-094 A user outside the Superuser group with the Import action can import", { tag: ["@positive", "@TC-MOM0001-094"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "importOnly" }] }, async ({ page, data, asUser }, testInfo) => {
    const row = importRow(data, "DS-MOM0001-10");
    const importPage = await asUser(IMPORT_USER);
    const importer = new MasterPlantsPage(importPage);

    await test.step("Step 1", async () => {
      await importer.open();
      await new AccessPage(importPage).expectImportAction(true);
      await attachScreenshot(importPage, testInfo, shot("TC-MOM0001-094 Step 1 List view (importOnly)"));
    });

    await test.step("Step 2", async () => {
      const file = await prepareImportFile(importer, "TC-MOM0001-094 import", [row]);
      await sendImport(importer, file);
      await importer.expectImportRowStatus(1, IMPORT_PREVIEW.status.insert);
      await finishImport(importer);
      await ownByCode(data, "DS-MOM0001-10", row.code); // the default user hands it to cleanup at once
      await importer.open();
      await importer.expectInList(row.code);
      await attachScreenshot(importPage, testInfo, shot("TC-MOM0001-094 Step 2 List view after Import (importOnly)"));
    });
  });

  test("TC-MOM0001-095 A user without the Import action cannot import", { tag: ["@negative", "@TC-MOM0001-095"], annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "readonly" }] }, async ({ page, data: _dataSetOfStep2, asUser }, testInfo) => {
    partial("Step 2 (import request through the API is refused) is not automated: no API client yet (AUTOMATION_RULES_TCMS 13.10.5). Check it manually.");

    await test.step("Control: a user with the Import action sees Import", async () => {
      await mpPage.open();
      await new AccessPage(page).expectImportAction(true);
    });

    await test.step("Step 1", async () => {
      const readOnlyPage = await asUser("readonly"); // Read only: no Import action
      await new MasterPlantsPage(readOnlyPage).open();
      await new AccessPage(readOnlyPage).expectImportAction(false);

      await attachScreenshot(readOnlyPage, testInfo, shot("TC-MOM0001-095 Step 1 List view (Read only)"));
    });
  });
});