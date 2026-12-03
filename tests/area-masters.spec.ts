/**
 * MOM-98 Area Masters — automation of FSD Section 9.2, run by TCMS (ZSN_ETCMS001).
 * Built from FSD MOM-98 Section 9 (data sets DS-MOM98-01..17, test cases TC-MOM98-001..043).
 * The old proposed catalogue (test-data/data-sets/MOM-98 Area Masters - Data Set.md) is no
 * longer used: its DS numbers differ from the FSD.
 *
 * TEST DATA: only from the TCMS run setup file (RUN_SETUP_FILE), through `data.get("DS-MOM98-..")`.
 * The script makes no value: no uid(), no Date.now(). The provider creates the Setup data sets
 * before the test body and deletes what it created by record number after the test, also when
 * the setup fails. A test that creates an Input data set calls `data.created(ds)`.
 *
 * Tags: @positive / @negative (FSD Type) and @TC-MOM98-xxx (TCMS selects by ID).
 * Annotation tc-version = the MOM-98 test case version the script was built from.
 * Variations (in the script, from the TCMS values): lower case, spaces around, a text added at
 * the end. Each test that uses one says so in a "variation" annotation.
 *
 * Automated:
 *  - @positive: 001, 002, 005, 008, 009, 011, 013, 014, 015, 018, 020, 021, 022, 024, 025, 031, 032, 033, 034
 *  - @negative: 004, 007, 010, 016, 017, 019, 023, 026, 027, 035, 036, 037, 038
 *  Partial (see the "partial" annotation in each test): 005, 027.
 *  Blocked until a TCMS adapter (Page Object) exists for Digi Tag Masters (setup ends Blocked):
 *   - 035 (DS-MOM98-12), 036 (DS-MOM98-14)
 *  Additional QA Recommendation (not in FSD Section 9), @negative: QA-MOM98-010a, 010b, 010c
 *  (mandatory fields left empty, both and one at a time; TC-010 covers spaces only).
 *  Tagged @QA-...: they run from a local run setup only; TCMS sends FSD test cases only.
 *
 * Not automated (Manual in TCMS: no @TC tag):
 *  - 003 (Quick Search: its DOM / test ids are not known yet)
 *  - 006 (Active read only on New/Edit: Active has no locator, its DOM is not confirmed)
 *  - 012, 030, 041, 042, 043 (API requests: no API client yet)
 *  - 028 (steps in Digi Tag Masters: no Page Object)
 *  - 029 (edits a storage location: StorageLocationsPage has no update yet)
 *  - 039, 040 (authorization: needs a second login without the action)
 *
 * Messages (AUTOMATION_RULES Section 10):
 *  - Generic checks follow MOM-0029, as FSD Section 9 states: required (inline), duplicate
 *    Factory + Name (toast, duplicateRecordMessage), delete of an area in use (toast,
 *    STD_MESSAGES.deleteInUse), Data Outdated / Record Deleted (modal), delete confirmation
 *    "Delete 1 Record?" / "Delete {qty} Records?" (checked inside AreaMastersPage).
 *  - List / area page fails to load (004, 007): the standard text of Section 10.3
 *    (expectLoadFailed), not the FSD FR-10 / FR-20 texts that Section 9 still quotes.
 *  - MOM-98 business rules keep the FSD text (AM_MESSAGES): save / delete failed,
 *    areas deleted by another user.
 * Same name in two factories (DS-MOM98-01 and 03): rows are picked by Factory, not by Name.
 * Confirmations wait until the app has processed them (BasePage.confirmDialog, rules 7.1).
 * "Another user": a second page in the same browser context (same login).
 * Server errors: simulated with failApi(). Login from the Playwright config (storageState).
 * Retries must be 0 in TCMS runs: a retry would create the same dummy values again.
 */
import type { Page } from "@playwright/test";
import { test } from "@tcms/fixtures";
import type { DataProvider } from "@tcms/dataProvider";
import { requireData } from "@tcms/errors";
import { AM_MESSAGES, AreaMastersPage } from "@menus/area-masters/AreaMastersPage";
import { toAreaMaster } from "@menus/area-masters/area-master.tcms";
import type { AreaMaster } from "@menus/area-masters/area-master.data";
import { StorageLocationsPage } from "@menus/storage-locations/StorageLocationsPage";
import { STD_DIALOGS, STD_MESSAGES } from "@core/constants";
import { attachScreenshot } from "@utils/screenshot";
import { failApi } from "@utils/network";

/** API calls of this menu (assumed path). The page URL also matches, but failApi() skips page loads. */
const AM_API = /area-?masters?/i;

/** Maximum length of each field (FSD Section 7.5.2). */
const MAX_LENGTH: Record<keyof AreaMaster, number> = {
  factory: 10,
  name: 100,
  floor: 50,
  division: 100,
  description: 255,
  remark: 255,
};

const LIST_COLUMNS = ["Factory", "Name", "Floor", "Division", "Description", "Remark", "Active"]; // FSD 7.5.1

const shot = (step: string) => `Area Masters - ${step}`;

test.describe("MOM-98 Area Masters", () => {
  let areaPage: AreaMastersPage;
  let extraPages: Page[];

  /** Page Object data of an area data set, with test-specific changes. */
  const area = (data: DataProvider, ds: string, changes: Partial<AreaMaster> = {}): AreaMaster => ({
    ...toAreaMaster(data.get(ds).values),
    ...changes,
  });

  /** Create the area of an Input data set through the menu, and hand it to cleanup. */
  const createArea = async (data: DataProvider, ds: string, value: AreaMaster) => {
    await areaPage.open();
    await areaPage.create(value);
    await data.created(ds);
  };

  const partial = (description: string) =>
    test.info().annotations.push({ type: "partial", description });
  const variation = (description: string) =>
    test.info().annotations.push({ type: "variation", description });

  /** A second page in the same login, used as "another user". */
  const anotherUser = async (page: Page) => {
    const other = await page.context().newPage();
    extraPages.push(other);
    return other;
  };

  test.beforeEach(async ({ page }) => {
    areaPage = new AreaMastersPage(page);
    extraPages = [];
    // Leaving a refused form may raise a browser "leave page?" prompt: accept it.
    page.on("dialog", (dialog) => dialog.accept());
  });

  test.afterEach(async ({ page }) => {
    // The data cleanup runs after this hook, in the TCMS fixture, by record number.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    for (const other of extraPages) await other.close();
  });

  // ---------- 9.2.1 List and Detail ----------

  test("TC-MOM98-001 The list shows active areas only", { tag: ["@positive", "@TC-MOM98-001"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const value = area(data, "DS-MOM98-01");

    await test.step("Step 1", async () => {
      await areaPage.open(); // no filter action by the tester
      await areaPage.expectListColumns(LIST_COLUMNS);
      await areaPage.expectRow(value.name, {
        Factory: value.factory,
        Floor: value.floor,
        Division: value.division,
        Description: value.description,
        Remark: value.remark,
        Active: true,
      });
      await areaPage.expectNotInList(area(data, "DS-MOM98-02").name); // inactive: hidden by default

      await attachScreenshot(page, testInfo, shot("TC-MOM98-001 List view"));
    });
  });

  test("TC-MOM98-002 Custom Filter Active = No shows inactive areas", { tag: ["@positive", "@TC-MOM98-002"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const active = area(data, "DS-MOM98-01").name;
    const inactive = area(data, "DS-MOM98-02").name;

    await test.step("Step 1", async () => {
      await areaPage.open();
    });
    await test.step("Step 2", async () => {
      await areaPage.showInactiveOnly(); // Active = FALSE, as the UI names "No"
      await areaPage.expectRow(inactive, { Active: false });
      await areaPage.expectNotInList(active);

      await attachScreenshot(page, testInfo, shot("TC-MOM98-002 Step 2 List view"));
    });
  });

  test("TC-MOM98-004 The list fails to load", { tag: ["@negative", "@TC-MOM98-004"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data: _noDataSets }, testInfo) => {
    await failApi(page, AM_API, ["GET"]);

    await test.step("Step 1", async () => {
      await areaPage.goto(areaPage.path);
      await areaPage.expectLoadFailed(); // standard text (rules 10.3), not the FSD FR-10 text

      await attachScreenshot(page, testInfo, shot("TC-MOM98-004 List view"));
    });
  });

  test("TC-MOM98-005 Open an area", { tag: ["@positive", "@TC-MOM98-005"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    partial("Active Yes on the area page is not checked: Active has no detail label locator yet.");
    const value = area(data, "DS-MOM98-01");

    await test.step("Step 1-2", async () => {
      await areaPage.openDetail(value.name); // H6 title = Name
      await areaPage.expectDetail(value);

      await attachScreenshot(page, testInfo, shot("TC-MOM98-005 Step 2 Detail view"));
    });
  });

  test("TC-MOM98-007 The area page fails to load", { tag: ["@negative", "@TC-MOM98-007"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const { name } = area(data, "DS-MOM98-01");

    await test.step("Step 1", async () => {
      await areaPage.open();
      await failApi(page, AM_API, ["GET"]);
      await areaPage.openDetailByColumn("Name", name);
      await areaPage.expectLoadFailed(); // standard text (rules 10.3), not the FSD FR-20 text

      await attachScreenshot(page, testInfo, shot("TC-MOM98-007 Detail view"));
    });
  });

  // ---------- 9.2.2 Create ----------

  test("TC-MOM98-008 Create an area with all fields", { tag: ["@positive", "@TC-MOM98-008"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const value = area(data, "DS-MOM98-15");

    await test.step("Step 1-3", async () => {
      await createArea(data, "DS-MOM98-15", value); // asserts H6 title = Name
      await areaPage.expectDetail(value); // Floor 16#5 accepted as entered

      await attachScreenshot(page, testInfo, shot("TC-MOM98-008 Step 3 Detail view setelah Create"));
    });
  });

  test("TC-MOM98-009 Create an area with mandatory fields only", { tag: ["@positive", "@TC-MOM98-009"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const { factory, name } = area(data, "DS-MOM98-15");

    await test.step("Step 1-3", async () => {
      await createArea(data, "DS-MOM98-15", { factory, name });
      await areaPage.expectDetail({ factory, name, floor: "", division: "", description: "", remark: "" });

      await attachScreenshot(page, testInfo, shot("TC-MOM98-009 Detail view setelah Create"));
    });
  });

  test("TC-MOM98-010 Factory and Name with only spaces are refused", { tag: ["@negative", "@TC-MOM98-010"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data: _noDataSets }, testInfo) => {
    await test.step("Step 1-2", async () => {
      await areaPage.open();
      await areaPage.startCreate({ factory: "  ", name: "   " }); // spaces only: from the FSD step
    });
    await test.step("Step 3", async () => {
      await areaPage.trySave();

      await areaPage.expectFieldErrors(["factory", "name"], STD_MESSAGES.required);
      await areaPage.expectFormStillOpen(); // nothing is saved

      await attachScreenshot(page, testInfo, shot("TC-MOM98-010 Detail view setelah Create ditolak"));
    });
  });

  // Additional QA Recommendation: FSD Section 9 has no case for mandatory fields left
  // EMPTY (TC-010 covers spaces only, both fields at once). One field at a time shows
  // that each field has its own check (FR-30, MOM-0029 FR-460).
  const REQUIRED_EMPTY_CASES: {
    id: string;
    title: string;
    data: (data: DataProvider) => Partial<AreaMaster>;
    empty: (keyof AreaMaster)[];
  }[] = [
    { id: "QA-MOM98-010a", title: "Factory and Name left empty", data: () => ({}), empty: ["factory", "name"] },
    { id: "QA-MOM98-010b", title: "Factory left empty", data: (d) => ({ name: area(d, "DS-MOM98-15").name }), empty: ["factory"] },
    { id: "QA-MOM98-010c", title: "Name left empty", data: (d) => ({ factory: area(d, "DS-MOM98-15").factory }), empty: ["name"] },
  ];

  for (const c of REQUIRED_EMPTY_CASES) {
    test(`${c.id} ${c.title} is refused`, { tag: ["@negative", `@${c.id}`], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
      test.info().annotations.push({
        type: "classification",
        description: "Additional QA Recommendation (FR-30, MOM-0029 FR-460). Not a test case in FSD MOM-98 Section 9.",
      });
      const value = c.data(data);

      await areaPage.open();
      await areaPage.startCreate(value); // empty fields are not touched
      await areaPage.trySave();

      await areaPage.expectFieldErrors(c.empty, STD_MESSAGES.required);
      await areaPage.expectFormStillOpen(); // nothing is saved

      await attachScreenshot(page, testInfo, shot(`${c.id} Detail view setelah Create ditolak`));
    });
  }

  test("TC-MOM98-011 Text fields stop at their max length", { tag: ["@positive", "@TC-MOM98-011"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const typed = area(data, "DS-MOM98-16");
    // DS-MOM98-16 must be longer than each limit, or the test proves nothing: Blocked, not Fail.
    for (const field of Object.keys(MAX_LENGTH) as (keyof AreaMaster)[]) {
      const length = (typed[field] ?? "").length;
      requireData(length > MAX_LENGTH[field], `DS-MOM98-16 ${field} has ${length} characters, needs more than ${MAX_LENGTH[field]}.`);
    }
    const kept = Object.fromEntries(
      (Object.keys(MAX_LENGTH) as (keyof AreaMaster)[]).map((f) => [f, (typed[f] ?? "").slice(0, MAX_LENGTH[f])]),
    ) as unknown as AreaMaster;

    await test.step("Step 1-2", async () => {
      await areaPage.open();
      await areaPage.startCreate(typed, { typeText: true }); // step 2: typed key by key
      await areaPage.expectFormValues(kept);
      await attachScreenshot(page, testInfo, shot("TC-MOM98-011 Step 2 Detail view"));
    });

    await test.step("Step 3", async () => {
      await areaPage.save(kept.name); // step 3
      await data.created("DS-MOM98-16");
      await areaPage.expectDetail(kept);

      await attachScreenshot(page, testInfo, shot("TC-MOM98-011 Step 3 Detail view setelah Create"));
    });
  });

  test("TC-MOM98-013 Factory and Name are saved trimmed", { tag: ["@positive", "@TC-MOM98-013"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Factory and Name of DS-MOM98-15 typed with one space before and after.");
    const value = area(data, "DS-MOM98-15");

    await test.step("Step 1-2", async () => {
      await createArea(data, "DS-MOM98-15", { factory: ` ${value.factory} `, name: ` ${value.name} ` }); // H6 = trimmed Name
      await areaPage.expectDetail({ factory: value.factory, name: value.name });

      await attachScreenshot(page, testInfo, shot("TC-MOM98-013 Detail view setelah Create"));
    });
  });

  test("TC-MOM98-014 Factory is saved with the existing spelling on create", { tag: ["@positive", "@TC-MOM98-014"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Factory of DS-MOM98-01 typed in lower case, with the Name of DS-MOM98-15.");
    const existing = area(data, "DS-MOM98-01");
    const { name } = area(data, "DS-MOM98-15");

    await test.step("Step 1-2", async () => {
      await createArea(data, "DS-MOM98-15", { factory: existing.factory.toLowerCase(), name });
      await areaPage.expectDetail({ factory: existing.factory }); // existing spelling

      await attachScreenshot(page, testInfo, shot("TC-MOM98-014 Detail view setelah Create"));
    });
  });

  test("TC-MOM98-015 A new factory is saved as entered", { tag: ["@positive", "@TC-MOM98-015"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Factory of DS-MOM98-15 typed in lower case.");
    const value = area(data, "DS-MOM98-15");
    const lower = value.factory.toLowerCase();

    await test.step("Step 1-2", async () => {
      await createArea(data, "DS-MOM98-15", { ...value, factory: lower });
      await areaPage.expectDetail({ factory: lower }); // no other area uses it: saved as entered

      await attachScreenshot(page, testInfo, shot("TC-MOM98-015 Detail view setelah Create"));
    });
  });

  test("TC-MOM98-016 Duplicate name in the same factory, different case and spaces", { tag: ["@negative", "@TC-MOM98-016"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Factory and Name of DS-MOM98-01 in lower case, with one space before and after.");
    const existing = area(data, "DS-MOM98-01");
    const lowerFactory = existing.factory.toLowerCase();
    const lowerName = existing.name.toLowerCase();

    await test.step("Step 1", async () => {
      await areaPage.open();
      await areaPage.startCreate({ factory: ` ${lowerFactory} `, name: ` ${lowerName} ` });
    });
    await test.step("Step 2", async () => {
      await areaPage.trySave();
      // Toast. FSD shows the existing spelling; the typed spelling is also accepted until confirmed.
      await areaPage.expectDuplicateToast([lowerFactory, existing.factory], [lowerName, existing.name]);
      await attachScreenshot(page, testInfo, shot("TC-MOM98-016 Detail view setelah Create ditolak")); // right after the toast

      await areaPage.open();
      await areaPage.expectInList(existing.name, existing.factory);
      await areaPage.expectNotInList(lowerName); // nothing is saved
    });
  });

  test("TC-MOM98-017 Duplicate of an inactive area is refused", { tag: ["@negative", "@TC-MOM98-017"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const inactive = area(data, "DS-MOM98-02");

    await test.step("Step 1", async () => {
      await areaPage.open();
      await areaPage.startCreate({ factory: inactive.factory, name: inactive.name });
    });
    await test.step("Step 2", async () => {
      await areaPage.trySave();
      await areaPage.expectDuplicateToast(inactive.factory, inactive.name);
      await attachScreenshot(page, testInfo, shot("TC-MOM98-017 Detail view setelah Create ditolak")); // right after the toast

      await areaPage.expectFormStillOpen(); // nothing is saved
    });
  });

  test("TC-MOM98-018 Same name in another factory is allowed", { tag: ["@positive", "@TC-MOM98-018"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Name of DS-MOM98-01 with the Factory of DS-MOM98-15.");
    const first = area(data, "DS-MOM98-01");
    const { factory } = area(data, "DS-MOM98-15");

    await test.step("Step 1-2", async () => {
      await createArea(data, "DS-MOM98-15", { factory, name: first.name }); // step 2
    });

    await test.step("Step 3", async () => {
      await areaPage.open(); // step 3
      await areaPage.expectInList(first.name, first.factory);
      await areaPage.expectInList(first.name, factory);

      await attachScreenshot(page, testInfo, shot("TC-MOM98-018 Step 3 List view setelah Create"));
    });
  });

  test("TC-MOM98-019 Saving fails", { tag: ["@negative", "@TC-MOM98-019"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const value = area(data, "DS-MOM98-15");
    await test.step("Step 1", async () => {
      await areaPage.open();
      await areaPage.startCreate(value);
    });
    await test.step("Step 2", async () => {
      const stop = await failApi(page, AM_API, ["POST", "PUT"]);

      await areaPage.trySave();
      await areaPage.expectMessage(AM_MESSAGES.saveFailed);
      await attachScreenshot(page, testInfo, shot("TC-MOM98-019 Detail view setelah Create gagal"));

      await stop();
      await areaPage.open();
      await areaPage.expectNotInList(value.name); // nothing is saved
    });
  });

  // ---------- 9.2.3 Edit ----------

  test("TC-MOM98-020 Edit the name and the division", { tag: ["@positive", "@TC-MOM98-020"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("\" X\" added to the Name of DS-MOM98-01 (FSD step 2).");
    const value = area(data, "DS-MOM98-01");
    const changes = { name: `${value.name} X`, division: "QA" };

    await test.step("Step 1-3", async () => {
      await areaPage.open();
      await areaPage.update(value.name, changes); // asserts H6 title = new Name
      await areaPage.expectDetail(changes);

      await attachScreenshot(page, testInfo, shot("TC-MOM98-020 Detail view setelah Update"));
    });
  });

  test("TC-MOM98-021 Edit without changing the name is not a duplicate", { tag: ["@positive", "@TC-MOM98-021"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const value = area(data, "DS-MOM98-01");

    await test.step("Step 1-3", async () => {
      await areaPage.open();
      await areaPage.update(value.name, { remark: "Updated" }); // asserts no Duplicate Record modal
      await areaPage.expectDetail({ ...value, remark: "Updated" });

      await attachScreenshot(page, testInfo, shot("TC-MOM98-021 Detail view setelah Update"));
    });
  });

  test("TC-MOM98-022 Change only the case of the area's own name", { tag: ["@positive", "@TC-MOM98-022"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Name of DS-MOM98-01 changed to lower case.");
    const oldName = area(data, "DS-MOM98-01").name;
    const newName = oldName.toLowerCase();

    await test.step("Step 1-3", async () => {
      await areaPage.open();
      await areaPage.update(oldName, { name: newName }); // H6 title, exact case

      await attachScreenshot(page, testInfo, shot("TC-MOM98-022 Detail view setelah Update"));
    });
  });

  test("TC-MOM98-023 Move an area to a factory where the name exists", { tag: ["@negative", "@TC-MOM98-023"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Factory of DS-MOM98-03 typed in lower case.");
    const moved = area(data, "DS-MOM98-01");
    const other = area(data, "DS-MOM98-03"); // same Name, another factory
    const typed = other.factory.toLowerCase();

    await test.step("Step 1-2", async () => {
      await areaPage.open();
      // The same name is in both factories: open the row by its factory.
      await areaPage.startEdit(moved.name, { factory: typed }, { byFactory: moved.factory });
    });
    await test.step("Step 3", async () => {
      await areaPage.trySave();
      // Toast. FSD shows the existing spelling; the typed spelling is also accepted until confirmed.
      await areaPage.expectDuplicateToast([typed, other.factory], other.name);
      await attachScreenshot(page, testInfo, shot("TC-MOM98-023 Detail view setelah Update ditolak")); // right after the toast

      await areaPage.open();
      await areaPage.expectInList(moved.name, moved.factory); // the area stays in its factory
      await areaPage.expectInList(other.name, other.factory);
    });
  });

  test("TC-MOM98-024 Factory is saved with the existing spelling on edit", { tag: ["@positive", "@TC-MOM98-024"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Factory of DS-MOM98-04 typed in lower case.");
    const value = area(data, "DS-MOM98-01");
    const target = area(data, "DS-MOM98-04");

    await test.step("Step 1-3", async () => {
      await areaPage.open();
      await areaPage.update(value.name, { factory: target.factory.toLowerCase() });
      await areaPage.expectDetail({ factory: target.factory }); // existing spelling

      await attachScreenshot(page, testInfo, shot("TC-MOM98-024 Detail view setelah Update"));
    });
  });

  test("TC-MOM98-025 On edit, the area itself is not used for the factory spelling", { tag: ["@positive", "@TC-MOM98-025"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    variation("Factory of DS-MOM98-03 typed in lower case.");
    const value = area(data, "DS-MOM98-03"); // same Name as DS-MOM98-01, its own factory
    const lower = value.factory.toLowerCase();

    await test.step("Step 1-2", async () => {
      await areaPage.open();
      await areaPage.startEdit(value.name, { factory: lower }, { byFactory: value.factory });
    });
    await test.step("Step 3", async () => {
      await areaPage.save(value.name);
      await areaPage.expectDetail({ factory: lower }); // saved as entered

      await attachScreenshot(page, testInfo, shot("TC-MOM98-025 Detail view setelah Update"));
    });
  });

  test("TC-MOM98-026 Edit an area that another user deleted", { tag: ["@negative", "@TC-MOM98-026"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const { name } = area(data, "DS-MOM98-01");

    await test.step("Precondition", async () => {
      await areaPage.open();
      await areaPage.startEdit(name, {});
      await data.remove("DS-MOM98-01", await anotherUser(page)); // another user, by record number
    });

    await test.step("Step 1", async () => {
      await areaPage.fill({ remark: "X" }); // step 1
      await areaPage.trySave();
      await areaPage.expectDialogWithTitle(STD_DIALOGS.deleted.title, STD_DIALOGS.deleted.text);
      await attachScreenshot(page, testInfo, shot("TC-MOM98-026 Step 1 Detail view setelah Update ditolak"));
    });

    await test.step("Step 2", async () => {
      await areaPage.confirmDialog("Back to List"); // step 2
      await areaPage.expectTableLoaded();
      await areaPage.expectNotInList(name);

      await attachScreenshot(page, testInfo, shot("TC-MOM98-026 Step 2 List view"));
    });
  });

  test("TC-MOM98-027 Edit an area that another user changed", { tag: ["@negative", "@TC-MOM98-027"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    partial("\"No overwrite option is offered\" is not checked: no BasePage function to check a dialog has no such button.");
    const value = area(data, "DS-MOM98-01");

    await test.step("Precondition", async () => {
      await areaPage.open();
      await areaPage.startEdit(value.name, {});

      const other = new AreaMastersPage(await anotherUser(page)); // another user changes Division
      await other.open();
      await other.update(value.name, { division: "QA" });
    });

    await test.step("Step 1", async () => {
      await areaPage.fill({ remark: "Tester" }); // step 1
      await areaPage.trySave();
      await areaPage.expectDialogWithTitle(STD_DIALOGS.outdated.title, STD_DIALOGS.outdated.text);
      await attachScreenshot(page, testInfo, shot("TC-MOM98-027 Step 1 Detail view setelah Update ditolak"));
    });

    await test.step("Step 2", async () => {
      await areaPage.confirmDialog("Reload"); // step 2
      await areaPage.expectFormStillOpen(); // stays in edit mode
      await areaPage.expectFormValues({ division: "QA", remark: value.remark ?? "" }); // Remark "Tester" not kept

      await attachScreenshot(page, testInfo, shot("TC-MOM98-027 Step 2 Detail view"));
    });
  });

  // ---------- 9.2.4 Active and Child Records ----------

  test("TC-MOM98-031 A reactivated area can be selected again", { tag: ["@positive", "@TC-MOM98-031"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const { name } = area(data, "DS-MOM98-02");

    await test.step("Step 1", async () => {
      await areaPage.open(); // step 1: general Lumina activate, from the inactive-only list
      await areaPage.showInactiveOnly();
      await areaPage.activate("Name", [name]);
    });

    await test.step("Step 2", async () => {
      await areaPage.open(); // step 2
      await areaPage.expectInList(name);
      await attachScreenshot(page, testInfo, shot("TC-MOM98-031 Step 2 List view setelah Activate"));
    });

    await test.step("Step 3", async () => {
      const slPage = new StorageLocationsPage(page); // step 3
      await slPage.open();
      await slPage.openCreatePage();
      await slPage.expectAreaOffered(name, true);

      await attachScreenshot(page, testInfo, shot("TC-MOM98-031 Step 3 Storage Locations New"));
    });
  });

  // ---------- 9.2.5 Delete ----------

  test("TC-MOM98-032 Delete unused areas from the list", { tag: ["@positive", "@TC-MOM98-032"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const sets = ["DS-MOM98-01", "DS-MOM98-03"]; // same Name: picked by Factory
    const factories = sets.map((ds) => area(data, ds).factory);
    const { name } = area(data, "DS-MOM98-01");

    await test.step("Step 1-3", async () => {
      await areaPage.open();
      await areaPage.delete(factories, "Factory"); // checks "Delete 2 Records?"
      for (const ds of sets) data.removedByTest(ds);
      await attachScreenshot(page, testInfo, shot("TC-MOM98-032 Step 3 List view setelah Delete"));
    });

    await test.step("Step 4", async () => {
      await areaPage.showInactiveOnly(); // step 4: deleted, not set to inactive
      await areaPage.expectNotInList(name);

      await attachScreenshot(page, testInfo, shot("TC-MOM98-032 Step 4 List view"));
    });
  });

  test("TC-MOM98-033 Delete an unused area from the detail page", { tag: ["@positive", "@TC-MOM98-033"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    await test.step("Step 1-3", async () => {
      await areaPage.deleteFromDetail(area(data, "DS-MOM98-01").name); // checks "Delete 1 Record?"
      data.removedByTest("DS-MOM98-01");

      await attachScreenshot(page, testInfo, shot("TC-MOM98-033 Step 3 List view setelah Delete"));
    });
  });

  test("TC-MOM98-034 Cancel the delete confirmation", { tag: ["@positive", "@TC-MOM98-034"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    await test.step("Step 1-2", async () => {
      await areaPage.open();
      await areaPage.cancelDelete([area(data, "DS-MOM98-01").name]); // checks "Delete 1 Record?"

      await attachScreenshot(page, testInfo, shot("TC-MOM98-034 List view setelah Cancel Delete"));
    });
  });

  test("TC-MOM98-035 Delete is all-or-none when some areas are in use", { tag: ["@negative", "@TC-MOM98-035"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    // Setup needs DS-MOM98-12 (Digi Tag Masters): Blocked until that adapter exists.
    const names = ["DS-MOM98-01", "DS-MOM98-05", "DS-MOM98-06"].map((ds) => area(data, ds).name);

    await test.step("Step 1-2", async () => {
      await areaPage.open();
      await areaPage.tryDelete(names);
      await areaPage.expectToast(STD_MESSAGES.deleteInUse);
      await attachScreenshot(page, testInfo, shot("TC-MOM98-035 List view setelah Delete ditolak")); // right after the toast

      await areaPage.open(); // the toast names no area: the list proves all stayed
      for (const name of names) await areaPage.expectInList(name);
    });
  });

  test("TC-MOM98-036 Inactive child records also block the delete", { tag: ["@negative", "@TC-MOM98-036"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    // Setup needs DS-MOM98-14 (Digi Tag Masters): Blocked until that adapter exists.
    const names = ["DS-MOM98-07", "DS-MOM98-08"].map((ds) => area(data, ds).name);

    await test.step("Step 1-2", async () => {
      await areaPage.open();
      await areaPage.tryDelete(names);
      await areaPage.expectToast(STD_MESSAGES.deleteInUse);
      await attachScreenshot(page, testInfo, shot("TC-MOM98-036 List view setelah Delete ditolak")); // right after the toast

      await areaPage.open();
      for (const name of names) await areaPage.expectInList(name);
    });
  });

  test("TC-MOM98-037 Delete an area that another user deleted", { tag: ["@negative", "@TC-MOM98-037"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const gone = area(data, "DS-MOM98-01");
    const kept = area(data, "DS-MOM98-03"); // same Name: picked by Factory

    await test.step("Precondition", async () => {
      await areaPage.open(); // the tester loads the list first
      await data.remove("DS-MOM98-01", await anotherUser(page)); // another user, by record number
    });

    await test.step("Step 1-2", async () => {
      await areaPage.tryDelete([gone.factory, kept.factory], "Factory");
      await areaPage.expectMessage(AM_MESSAGES.areasNoLongerExist([gone.name]));
      await attachScreenshot(page, testInfo, shot("TC-MOM98-037 List view setelah Delete ditolak"));

      await areaPage.open();
      await areaPage.expectInList(kept.name, kept.factory); // not deleted
    });
  });

  test("TC-MOM98-038 Delete fails", { tag: ["@negative", "@TC-MOM98-038"], annotation: { type: "tc-version", description: "1" } }, async ({ page, data }, testInfo) => {
    const values = ["DS-MOM98-01", "DS-MOM98-03"].map((ds) => area(data, ds)); // same Name: by Factory

    await test.step("Step 1-2", async () => {
      await areaPage.open();
      // Delete may be sent as DELETE or as POST (several ids): fail both.
      const stop = await failApi(page, AM_API, ["DELETE", "POST"]);
      await areaPage.tryDelete(values.map((v) => v.factory), "Factory");
      await areaPage.expectMessage(AM_MESSAGES.saveFailed);
      await attachScreenshot(page, testInfo, shot("TC-MOM98-038 List view setelah Delete gagal"));

      await stop();
      await areaPage.open();
      for (const v of values) await areaPage.expectInList(v.name, v.factory); // nothing is deleted
    });
  });
});
