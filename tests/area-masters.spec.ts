/**
 * MOM-98 Area Masters — automation of FSD Section 9.2, run by TCMS (ZSN_ETCMS001).
 * Built from the MOM-98 FSD revision of 08 Dec 2026 (Section 9: DS-MOM98-01..19, TC-MOM98-001..044).
 * TC IDs follow the FSD: the same ID = the same test objective (TCMS key). The 08 Dec revision
 * renumbered the test cases from TC-MOM98-025 on (FR-40 change, new cases 012, 030, 036):
 * tc-version "2" marks every test whose FSD objective or expected result changed under its ID.
 *
 * TEST DATA: only from the TCMS run setup file (RUN_SETUP_FILE), through `data.get("DS-MOM98-..")`.
 * The script makes no value: no uid(), no Date.now(). The provider creates the Setup data sets
 * (areas, storage locations, digi tags) before the test body and deletes what it created by
 * record number after the test, also when the setup fails. A test that creates an Input data set
 * calls `data.created(ds)`. Generate the run setup from the FSD itself:
 *   node tools/generate-run-setup.mjs --source "<path>/[LUMINA] MOM-98 - Area Masters.md" ...
 * The old catalogue test-data/data-sets/MOM-98 Area Masters - Data Set.md is not used.
 *
 * USERS (src/core/users.ts, docs/TEST_USERS.md, AUTOMATION_RULES_TCMS 13.10):
 *  - `page` = default user (admin): setup, cleanup, every test without another user, and the
 *    control step of the authorization tests.
 *  - asUser("admin2"): "another user" of 025, 026, 038 (own account: Data Outdated names it).
 *  - asUser("readonly"): 041. asUser("noread"): 040 (opens NOREAD_HOME_PATH first).
 *  - asUser("createOnly" | "updateOnly" | "deleteOnly"): QA-MOM98-041a..c.
 *  A user whose credentials are not set ends the test Blocked (no session), not Fail.
 *  Menu and button visibility: @core/AccessPage.
 *
 * Tags: @positive / @negative (FSD Type) and @TC-MOM98-xxx (TCMS selects by ID).
 * Variations (in the script, from the TCMS values): lower case, spaces around, a text added at
 * the end. Each test that uses one says so in a "variation" annotation.
 *
 * Automated:
 *  - @positive: 001, 002, 005, 008, 009, 011, 014, 015, 018, 020, 021, 022, 024, 028, 031, 032,
 *               033, 034
 *  - @negative: 004, 007, 010, 012, 016, 017, 019, 023, 025, 026, 027, 035, 036, 037, 038, 039,
 *               040, 041
 *  Partial (see the "partial" annotation in each test): 001, 005, 026 (when ADMIN2_FULL_NAME is
 *  not set), 038, 041.
 *  011 and 012 end Blocked while the generator copies the boundary templates of DS-MOM98-16 / 17
 *  as text (same as DS-MOM96-33 / 34, finding F04): requireData checks the exact lengths.
 *  Additional QA Recommendation (not in FSD Section 9), @negative: QA-MOM98-010a, 010b, 010c
 *  (mandatory fields left empty, both and one at a time; TC-010 covers spaces only), and
 *  QA-MOM98-041a, 041b, 041c (one action each: each button follows its own action, Section 8.2;
 *  TC-041 covers Read only).
 *  Tagged @QA-...: they run from a local run setup only; TCMS sends FSD test cases only.
 *
 * Not automated (Manual in TCMS: no @TC tag):
 *  - 003 (Quick Search: its DOM / test ids are not known yet)
 *  - 006 (Active read only on New/Edit: Active has no locator, its DOM is not confirmed)
 *  - 013, 029, 030, 042, 043, 044 (API requests: no API client yet; 042-044 expect HTTP 403
 *    Access Denied, not confirmed by the developers)
 *
 * Messages (AUTOMATION_RULES Section 10, MOM-0029 standards as FSD Section 9 states):
 *  - Required and max length: inline (STD_MESSAGES.required, maxLengthMessage).
 *  - Duplicate Factory + Name: toast (duplicateRecordMessage) with the typed, trimmed values
 *    (FR-40). FSD 7.3 / 8.3 still write the "Duplicate Record" modal: finding.
 *  - Delete of an area in use: toast, STD_MESSAGES.deleteInUse on the area page (036),
 *    STD_MESSAGES.deleteInUseList on the list (035, 037; toast place not confirmed yet).
 *  - Data Outdated / Record Deleted: modal (STD_DIALOGS). Record Deleted also on a list delete (038).
 *  - Delete confirmation "Delete 1 Record?" / "Delete {qty} Records?" (checked inside
 *    AreaMastersPage), not the FR-80 "Delete {N} areas?" / "Delete area {Name}?" texts.
 *  - List / area page fails to load (004, 007): the standard text (expectLoadFailed).
 *  - Save / delete failed: AM_MESSAGES.saveFailed, place not known (expectMessage).
 * Same name in two factories (DS-MOM98-01 and 03): rows are picked by Factory, not by Name.
 * Confirmations wait until the app has processed them (BasePage.confirmDialog, rules 7.1).
 * Server errors: simulated with failApi(). Login from the Playwright config (storageState).
 * Retries must be 0 in TCMS runs: a retry would create the same dummy values again.
 */
import { test } from "@tcms/fixtures";
import type { DataProvider } from "@tcms/dataProvider";
import { requireData } from "@tcms/errors";
import {
  AM_MAX_LENGTH,
  AM_MENU,
  AM_MESSAGES,
  AreaMastersPage,
} from "@menus/area-masters/AreaMastersPage";
import { toAreaMaster } from "@menus/area-masters/area-master.tcms";
import type { AreaMaster } from "@menus/area-masters/area-master.data";
import { StorageLocationsPage } from "@menus/storage-locations/StorageLocationsPage";
import { toStorageLocation } from "@menus/storage-locations/storage-location.tcms";
import { DigiTagMastersPage } from "@menus/digi-tag-masters/DigiTagMastersPage";
import { toDigiTagMaster } from "@menus/digi-tag-masters/digi-tag-master.tcms";
import { AccessPage, LIST_DELETE_PARTIAL } from "@core/AccessPage";
import { STD_DIALOGS, STD_MESSAGES, maxLengthMessage } from "@core/constants";
import { fullNameOf, homePathOf, type UserName } from "@core/Users";
import { attachScreenshot } from "@utils/screenshot";
import { failApi } from "@utils/network";

/** API calls of this menu (assumed path). The page URL also matches, but failApi() skips page loads. */
const AM_API = /area-?masters?/i;

const FIELDS = Object.keys(AM_MAX_LENGTH) as (keyof AreaMaster)[];

const LIST_COLUMNS = [
  "Factory",
  "Name",
  "Floor",
  "Division",
  "Description",
  "Remark",
  "Active",
]; // FSD 7.5.1

/** "Another user" of 025, 026, 038: a second account, not a second page of the same login. */
const OTHER_USER: UserName = "admin2";

const shot = (step: string) => `Area Masters - ${step}`;

test.describe("MOM-98 Area Masters", () => {
  let areaPage: AreaMastersPage;

  /** Page Object data of an area data set, with test-specific changes. */
  const area = (
    data: DataProvider,
    ds: string,
    changes: Partial<AreaMaster> = {},
  ): AreaMaster => ({
    ...toAreaMaster(data.get(ds).values),
    ...changes,
  });

  /** Create the area of an Input data set through the menu, and hand it to cleanup. */
  const createArea = async (
    data: DataProvider,
    ds: string,
    value: AreaMaster,
  ) => {
    await areaPage.open();
    await areaPage.create(value);
    await data.created(ds);
  };

  const partial = (description: string) =>
    test.info().annotations.push({ type: "partial", description });
  const variation = (description: string) =>
    test.info().annotations.push({ type: "variation", description });

  test.beforeEach(async ({ page }) => {
    areaPage = new AreaMastersPage(page);
    // Leaving a refused or unsaved form may raise a browser "leave page?" prompt: accept it.
    page.on("dialog", (dialog) => dialog.accept());
  });

  test.afterEach(async ({ page }) => {
    // The data cleanup runs after this hook, in the TCMS fixture, by record number.
    // Pages of other users (asUser) are closed by the fixture.
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  // ---------- 9.2.1 List and Detail ----------

  test(
    "TC-MOM98-001 The list shows active areas only, sorted by Name",
    {
      tag: ["@positive", "@TC-MOM98-001"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      partial(
        "Step 1 (rows sorted by Name, ascending) is not automated: no BasePage function reads a whole list column. Check it manually.",
      );
      const first = area(data, "DS-MOM98-01");
      const other = area(data, "DS-MOM98-04");

      await test.step("Step 1", async () => {
        await areaPage.open(); // no filter action by the tester
        await areaPage.expectListColumns(LIST_COLUMNS);
        await areaPage.expectRow(first.name, {
          Factory: first.factory,
          Floor: first.floor,
          Division: first.division,
          Description: first.description,
          Remark: first.remark,
          Active: true,
        });
        await areaPage.expectRow(other.name, {
          Factory: other.factory,
          Active: true,
        });
        await areaPage.expectNotInList(area(data, "DS-MOM98-02").name); // inactive: hidden by default

        await attachScreenshot(page, testInfo, shot("TC-MOM98-001 List view"));
      });
    },
  );

  test(
    "TC-MOM98-002 Custom Filter Active = No shows inactive areas",
    {
      tag: ["@positive", "@TC-MOM98-002"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const active = area(data, "DS-MOM98-01").name;
      const inactive = area(data, "DS-MOM98-02").name;

      await test.step("Step 1", async () => {
        await areaPage.open();
      });
      await test.step("Step 2", async () => {
        await areaPage.showInactiveOnly(); // Active = FALSE, as the UI names "No"
        await areaPage.expectRow(inactive, { Active: false });
        await areaPage.expectNotInList(active);

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-002 Step 2 List view"),
        );
      });
    },
  );

  test(
    "TC-MOM98-004 The list fails to load",
    {
      tag: ["@negative", "@TC-MOM98-004"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data: _noDataSets }, testInfo) => {
      await failApi(page, AM_API, ["GET"]);

      await test.step("Step 1", async () => {
        await areaPage.goto(areaPage.path);
        await areaPage.expectLoadFailed(); // standard text (rules 10.3)

        await attachScreenshot(page, testInfo, shot("TC-MOM98-004 List view"));
      });
    },
  );

  test(
    "TC-MOM98-005 Open an area",
    {
      tag: ["@positive", "@TC-MOM98-005"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      partial(
        "Step 2 (Active Yes on the area page) is not automated: Active has no detail label locator yet.",
      );
      const value = area(data, "DS-MOM98-01");

      await test.step("Step 1-2", async () => {
        await areaPage.openDetail(value.name); // H6 title = Name
        await areaPage.expectDetail(value);

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-005 Step 2 Detail view"),
        );
      });
    },
  );

  test(
    "TC-MOM98-007 The area page fails to load",
    {
      tag: ["@negative", "@TC-MOM98-007"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      const { name } = area(data, "DS-MOM98-01");

      await test.step("Step 1", async () => {
        await areaPage.open();
        await failApi(page, AM_API, ["GET"]);
        await areaPage.openDetailByColumn("Name", name);
        await areaPage.expectLoadFailed(); // standard text (rules 10.3)

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-007 Detail view"),
        );
      });
    },
  );

  // ---------- 9.2.2 Create ----------

  test(
    "TC-MOM98-008 Create an area with all fields",
    {
      tag: ["@positive", "@TC-MOM98-008"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const value = area(data, "DS-MOM98-15");

      await test.step("Step 1-3", async () => {
        await createArea(data, "DS-MOM98-15", value); // asserts H6 title = Name
        await areaPage.expectDetail(value); // Floor 16#5 accepted as entered

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-008 Step 3 Detail view after Create"),
        );
      });
    },
  );

  test(
    "TC-MOM98-009 Create an area with the mandatory fields only",
    {
      tag: ["@positive", "@TC-MOM98-009"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const { factory, name } = area(data, "DS-MOM98-15");

      await test.step("Step 1-3", async () => {
        await createArea(data, "DS-MOM98-15", { factory, name });
        await areaPage.expectDetail({
          factory,
          name,
          floor: "",
          division: "",
          description: "",
          remark: "",
        });

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-009 Step 3 Detail view after Create"),
        );
      });
    },
  );

  test(
    "TC-MOM98-010 Factory and Name with only spaces are refused",
    {
      tag: ["@negative", "@TC-MOM98-010"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data: _noDataSets }, testInfo) => {
      await test.step("Step 1-2", async () => {
        await areaPage.open();
        await areaPage.startCreate({ factory: "  ", name: "   " }); // spaces only: from the FSD step
      });
      await test.step("Step 3", async () => {
        await areaPage.trySave();

        await areaPage.expectFieldErrors(
          ["factory", "name"],
          STD_MESSAGES.required,
        );
        await areaPage.expectFormStillOpen(); // nothing is saved

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-010 Step 3 Detail view after Create refused"),
        );
      });
    },
  );

  // Additional QA Recommendation: FSD Section 9 has no case for mandatory fields left
  // EMPTY (TC-010 covers spaces only, both fields at once). One field at a time shows
  // that each field has its own check (FR-30, MOM-0029 FR-460).
  const REQUIRED_EMPTY_CASES: {
    id: string;
    title: string;
    data: (data: DataProvider) => Partial<AreaMaster>;
    empty: (keyof AreaMaster)[];
  }[] = [
    {
      id: "QA-MOM98-010a",
      title: "Factory and Name left empty",
      data: () => ({}),
      empty: ["factory", "name"],
    },
    {
      id: "QA-MOM98-010b",
      title: "Factory left empty",
      data: (d) => ({ name: area(d, "DS-MOM98-15").name }),
      empty: ["factory"],
    },
    {
      id: "QA-MOM98-010c",
      title: "Name left empty",
      data: (d) => ({ factory: area(d, "DS-MOM98-15").factory }),
      empty: ["name"],
    },
  ];

  for (const c of REQUIRED_EMPTY_CASES) {
    test(
      `${c.id} ${c.title} is refused`,
      {
        tag: ["@negative", `@${c.id}`],
        annotation: { type: "tc-version", description: "1" },
      },
      async ({ page, data }, testInfo) => {
        test.info().annotations.push({
          type: "classification",
          description:
            "Additional QA Recommendation (FR-30, MOM-0029 FR-460). Not a test case in FSD MOM-98 Section 9.",
        });
        const value = c.data(data);

        await areaPage.open();
        await areaPage.startCreate(value); // empty fields are not touched
        await areaPage.trySave();

        await areaPage.expectFieldErrors(c.empty, STD_MESSAGES.required);
        await areaPage.expectFormStillOpen(); // nothing is saved

        await attachScreenshot(
          page,
          testInfo,
          shot(`${c.id} Detail view after Create refused`),
        );
      },
    );
  }

  test(
    "TC-MOM98-011 Values of exactly the max length are saved",
    {
      tag: ["@positive", "@TC-MOM98-011"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      const value = area(data, "DS-MOM98-16");
      // DS-MOM98-16 must hit each limit exactly, or the test proves nothing: Blocked, not Fail.
      for (const field of FIELDS) {
        const length = (value[field] ?? "").length;
        requireData(
          length === AM_MAX_LENGTH[field],
          `DS-MOM98-16 ${field} has ${length} characters, needs exactly ${AM_MAX_LENGTH[field]}.`,
        );
      }

      await test.step("Step 1-3", async () => {
        await createArea(data, "DS-MOM98-16", value); // asserts H6 title = the 100-character Name
        await areaPage.expectDetail(value);

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-011 Step 3 Detail view after Create"),
        );
      });
    },
  );

  test(
    "TC-MOM98-012 Values over the max length are refused on the form",
    {
      tag: ["@negative", "@TC-MOM98-012"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      const typed = area(data, "DS-MOM98-17");
      // DS-MOM98-17 must be exactly one character over each limit: Blocked, not Fail.
      for (const field of FIELDS) {
        const length = (typed[field] ?? "").length;
        requireData(
          length === AM_MAX_LENGTH[field] + 1,
          `DS-MOM98-17 ${field} has ${length} characters, needs exactly ${AM_MAX_LENGTH[field] + 1}.`,
        );
      }
      const errors = Object.fromEntries(
        FIELDS.map((f) => [
          f,
          maxLengthMessage(AM_MAX_LENGTH[f], AM_MAX_LENGTH[f] + 1),
        ]),
      ) as Record<keyof AreaMaster, string>;

      await test.step("Step 1-2", async () => {
        await areaPage.open();
        // Typed key by key: the input must take the extra character (current Lumina behaviour).
        await areaPage.startCreate(typed, { typeText: true });
        await areaPage.expectFormValues(typed);
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-012 Step 2 Detail view"),
        );
      });

      await test.step("Step 3", async () => {
        await areaPage.trySave();
        await areaPage.expectFieldErrorsEach(errors);
        await areaPage.expectFormStillOpen(); // nothing is saved

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-012 Step 3 Detail view after Create refused"),
        );
      });
    },
  );

  test(
    "TC-MOM98-014 Factory and Name are saved trimmed",
    {
      tag: ["@positive", "@TC-MOM98-014"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      variation(
        "Factory and Name of DS-MOM98-15 typed with one space before and after.",
      );
      const value = area(data, "DS-MOM98-15");

      await test.step("Step 1-2", async () => {
        await createArea(data, "DS-MOM98-15", {
          factory: ` ${value.factory} `,
          name: ` ${value.name} `,
        }); // H6 = trimmed Name
        await areaPage.expectDetail({
          factory: value.factory,
          name: value.name,
        });

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-014 Step 2 Detail view after Create"),
        );
      });
    },
  );

  test(
    "TC-MOM98-015 Factory is saved as typed, not aligned to other areas",
    {
      tag: ["@positive", "@TC-MOM98-015"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      variation(
        "Factory of DS-MOM98-01 typed in lower case, with the Name of DS-MOM98-15.",
      );
      const existing = area(data, "DS-MOM98-01");
      const { name } = area(data, "DS-MOM98-15");
      const lower = existing.factory.toLowerCase();

      await test.step("Step 1-2", async () => {
        await createArea(data, "DS-MOM98-15", { factory: lower, name });
        await areaPage.expectDetail({ factory: lower }); // saved as typed (FR-40)
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-015 Step 2 Detail view after Create"),
        );
      });

      await test.step("Step 3", async () => {
        await areaPage.open();
        await areaPage.expectInList(name, lower);
        await areaPage.expectInList(existing.name, existing.factory); // original spelling kept

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-015 Step 3 List view"),
        );
      });
    },
  );

  test(
    "TC-MOM98-016 Duplicate name in the same factory, different case and spaces",
    {
      tag: ["@negative", "@TC-MOM98-016"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      variation(
        "Factory and Name of DS-MOM98-01 in lower case, with one space before and after.",
      );
      const existing = area(data, "DS-MOM98-01");
      const lowerFactory = existing.factory.toLowerCase();
      const lowerName = existing.name.toLowerCase();

      await test.step("Step 1", async () => {
        await areaPage.open();
        await areaPage.startCreate({
          factory: ` ${lowerFactory} `,
          name: ` ${lowerName} `,
        });
      });
      await test.step("Step 2", async () => {
        await areaPage.trySave();
        await areaPage.expectDuplicateToast(lowerFactory, lowerName); // trimmed values entered (FR-40)
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-016 Step 2 Detail view after Create refused"),
        ); // right after the toast

        await areaPage.open();
        await areaPage.expectInList(existing.name, existing.factory);
        await areaPage.expectNotInList(lowerName); // nothing is saved
      });
    },
  );

  test(
    "TC-MOM98-017 Duplicate of an inactive area is refused",
    {
      tag: ["@negative", "@TC-MOM98-017"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      const inactive = area(data, "DS-MOM98-02");

      await test.step("Step 1", async () => {
        await areaPage.open();
        await areaPage.startCreate({
          factory: inactive.factory,
          name: inactive.name,
        });
      });
      await test.step("Step 2", async () => {
        await areaPage.trySave();
        await areaPage.expectDuplicateToast(inactive.factory, inactive.name);
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-017 Step 2 Detail view after Create refused"),
        ); // right after the toast

        await areaPage.expectFormStillOpen(); // nothing is saved
      });
    },
  );

  test(
    "TC-MOM98-018 Same name in another factory is allowed",
    {
      tag: ["@positive", "@TC-MOM98-018"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      variation("Name of DS-MOM98-01 with the Factory of DS-MOM98-15.");
      const first = area(data, "DS-MOM98-01");
      const { factory } = area(data, "DS-MOM98-15");

      await test.step("Step 1-2", async () => {
        await createArea(data, "DS-MOM98-15", { factory, name: first.name });
      });

      await test.step("Step 3", async () => {
        await areaPage.open();
        await areaPage.expectInList(first.name, first.factory);
        await areaPage.expectInList(first.name, factory);

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-018 Step 3 List view after Create"),
        );
      });
    },
  );

  test(
    "TC-MOM98-019 Saving fails",
    {
      tag: ["@negative", "@TC-MOM98-019"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const value = area(data, "DS-MOM98-15");
      await test.step("Step 1", async () => {
        await areaPage.open();
        await areaPage.startCreate(value);
      });
      await test.step("Step 2", async () => {
        const stop = await failApi(page, AM_API, ["POST", "PUT"]);

        await areaPage.trySave();
        await areaPage.expectMessage(AM_MESSAGES.saveFailed);
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-019 Step 2 Detail view after Create failed"),
        );

        await stop();
        await areaPage.open();
        await areaPage.expectNotInList(value.name); // nothing is saved
      });
    },
  );

  // ---------- 9.2.3 Edit ----------

  test(
    "TC-MOM98-020 Edit the name and the division",
    {
      tag: ["@positive", "@TC-MOM98-020"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      variation('" X" added to the Name of DS-MOM98-01 (FSD step 2).');
      const value = area(data, "DS-MOM98-01");
      const changes = { name: `${value.name} X`, division: "QA" };

      await test.step("Step 1-3", async () => {
        await areaPage.open();
        await areaPage.update(value.name, changes); // asserts H6 title = new Name
      });

      await test.step("Step 4", async () => {
        await areaPage.openDetail(changes.name); // open the area again from the list
        await areaPage.expectDetail(changes);

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-020 Step 4 Detail view after Update"),
        );
      });
    },
  );

  test(
    "TC-MOM98-021 Edit without changing the name is not a duplicate",
    {
      tag: ["@positive", "@TC-MOM98-021"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      const value = area(data, "DS-MOM98-01");

      await test.step("Step 1-3", async () => {
        await areaPage.open();
        await areaPage.update(value.name, { remark: "Updated" }); // saved: the area page opens, no duplicate refusal
        await areaPage.expectDetail({ ...value, remark: "Updated" });

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-021 Step 3 Detail view after Update"),
        );
      });
    },
  );

  test(
    "TC-MOM98-022 Change only the case of the area's own name and factory",
    {
      tag: ["@positive", "@TC-MOM98-022"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      variation("Factory and Name of DS-MOM98-03 changed to lower case.");
      const value = area(data, "DS-MOM98-03"); // same Name as DS-MOM98-01, its own factory
      const lower = {
        factory: value.factory.toLowerCase(),
        name: value.name.toLowerCase(),
      };

      await test.step("Step 1-2", async () => {
        await areaPage.open();
        await areaPage.startEdit(value.name, lower, {
          byFactory: value.factory,
        });
      });
      await test.step("Step 3", async () => {
        await areaPage.save(lower.name); // saved: no duplicate refusal, H6 in lower case
        await areaPage.expectDetail({ factory: lower.factory });

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-022 Step 3 Detail view after Update"),
        );
      });
    },
  );

  test(
    "TC-MOM98-023 Move an area to a factory where the name exists",
    {
      tag: ["@negative", "@TC-MOM98-023"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      variation("Factory of DS-MOM98-03 typed in lower case.");
      const moved = area(data, "DS-MOM98-01");
      const other = area(data, "DS-MOM98-03"); // same Name, another factory
      const typed = other.factory.toLowerCase();

      await test.step("Step 1-2", async () => {
        await areaPage.open();
        // The same name is in both factories: open the row by its factory.
        await areaPage.startEdit(
          moved.name,
          { factory: typed },
          { byFactory: moved.factory },
        );
      });
      await test.step("Step 3", async () => {
        await areaPage.trySave();
        await areaPage.expectDuplicateToast(typed, moved.name); // Factory as entered (FR-40)
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-023 Step 3 Detail view after Update refused"),
        ); // right after the toast

        await areaPage.open();
        await areaPage.expectInList(moved.name, moved.factory); // the area stays in its factory
        await areaPage.expectInList(other.name, other.factory);
      });
    },
  );

  test(
    "TC-MOM98-024 Factory is saved as typed on edit",
    {
      tag: ["@positive", "@TC-MOM98-024"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      variation("Factory of DS-MOM98-04 typed in lower case.");
      const value = area(data, "DS-MOM98-01");
      const target = area(data, "DS-MOM98-04");
      const lower = target.factory.toLowerCase();

      await test.step("Step 1-3", async () => {
        await areaPage.open();
        await areaPage.update(value.name, { factory: lower });
        await areaPage.expectDetail({ factory: lower }); // saved as typed (FR-40)
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-024 Step 3 Detail view after Update"),
        );
      });

      await test.step("Step 4", async () => {
        await areaPage.open();
        await areaPage.expectInList(target.name, target.factory); // original spelling kept

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-024 Step 4 List view"),
        );
      });
    },
  );

  test(
    "TC-MOM98-025 Edit an area that another user deleted",
    {
      tag: ["@negative", "@TC-MOM98-025"],
      annotation: [{ type: "tc-version", description: "2" }, { type: "users", description: "admin2" }],
    },
    async ({ page, data, asUser }, testInfo) => {
      const { name } = area(data, "DS-MOM98-01");

      await test.step("Precondition", async () => {
        await areaPage.open();
        await areaPage.startEdit(name, {});
        await data.remove("DS-MOM98-01", await asUser(OTHER_USER)); // another user (own login), by record number
      });

      await test.step("Step 1", async () => {
        await areaPage.fill({ remark: "X" });
        await areaPage.trySave();
        await areaPage.expectDialogWithTitle(
          STD_DIALOGS.deleted.title,
          STD_DIALOGS.deleted.text,
        );
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-025 Step 1 Detail view after Update refused"),
        );
      });

      await test.step("Step 2", async () => {
        await areaPage.confirmDialog("Back to List");
        await areaPage.expectTableLoaded();
        await areaPage.expectNotInList(name);

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-025 Step 2 List view"),
        );
      });
    },
  );

  test(
    "TC-MOM98-026 Edit an area that another user changed",
    {
      tag: ["@negative", "@TC-MOM98-026"],
      annotation: [{ type: "tc-version", description: "2" }, { type: "users", description: "admin2" }],
    },
    async ({ page, data, asUser }, testInfo) => {
      partial(
        'Step 1 ("No overwrite option is offered") is not automated: no BasePage function checks that a dialog has no such button.',
      );
      const otherName = fullNameOf(OTHER_USER);
      if (!otherName) {
        partial(
          `Step 1 ({User} is the other user) is not checked: ${OTHER_USER.toUpperCase()}_FULL_NAME is not set.`,
        );
      }
      const value = area(data, "DS-MOM98-01");

      await test.step("Precondition", async () => {
        await areaPage.open();
        await areaPage.startEdit(value.name, {});

        const other = new AreaMastersPage(await asUser(OTHER_USER)); // another user changes Division
        await other.open();
        await other.update(value.name, { division: "QA" });
      });

      await test.step("Step 1", async () => {
        await areaPage.fill({ remark: "Tester" });
        await areaPage.trySave();
        await areaPage.expectDialogWithTitle(
          STD_DIALOGS.outdated.title,
          STD_DIALOGS.outdated.text,
        );
        if (otherName) {
          // FR-60: "This record was changed by {User} on {Date Time} ..." — {User} = the other user.
          await areaPage.expectDialogWithTitle(STD_DIALOGS.outdated.title, [
            `This record was changed by ${otherName} on`,
          ]);
        }
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-026 Step 1 Detail view after Update refused"),
        );
      });

      await test.step("Step 2", async () => {
        await areaPage.confirmDialog("Reload");
        await areaPage.expectFormStillOpen(); // stays in edit mode
        await areaPage.expectFormValues({
          division: "QA",
          remark: value.remark ?? "",
        }); // Remark "Tester" not kept

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-026 Step 2 Detail view"),
        );
      });
    },
  );

  // ---------- 9.2.4 Active and Child Records ----------

  test(
    "TC-MOM98-027 An inactive area cannot be selected in other menus",
    {
      tag: ["@negative", "@TC-MOM98-027"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      const inactive = area(data, "DS-MOM98-02").name;
      // DS-MOM98-01 (active, Depends On of DS-MOM98-02) proves the combobox lists areas at all,
      // so "not offered" cannot pass on an empty or broken list.
      const active = area(data, "DS-MOM98-01").name;
      const location = toStorageLocation(data.get("DS-MOM98-09").values);
      const tag = toDigiTagMaster(data.get("DS-MOM98-10").values);
      const slPage = new StorageLocationsPage(page);
      const dtPage = new DigiTagMastersPage(page);

      await test.step("Step 1", async () => {
        await slPage.open();
        await slPage.openCreatePage();
        await slPage.expectAreaOffered(active, true);
        await slPage.expectAreaOffered(inactive, false);
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-027 Step 1 Storage Locations New"),
        );
      });

      await test.step("Step 2", async () => {
        await dtPage.open();
        await dtPage.openCreatePage();
        await dtPage.expectAreaOptions(active, inactive);
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-027 Step 2 Digi Tag Masters New"),
        );
      });

      await test.step("Step 3", async () => {
        await slPage.openDetail(location.name);
        await slPage.expectDetail({ area: inactive });
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-027 Step 3 Storage Location Detail view"),
        );

        await dtPage.openDetail(tag.shelfId);
        await dtPage.expectDetail({ area: inactive });
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-027 Step 3 Digi Tag Detail view"),
        );
      });
    },
  );

  test(
    "TC-MOM98-028 A child record that keeps an inactive area can still be saved",
    {
      tag: ["@positive", "@TC-MOM98-028"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      const inactive = area(data, "DS-MOM98-02").name;
      const location = toStorageLocation(data.get("DS-MOM98-09").values);
      const slPage = new StorageLocationsPage(page);

      await test.step("Step 1-3", async () => {
        await slPage.open();
        await slPage.update(location.name, { remark: "Updated" }); // Area not touched
        await slPage.expectDetail({ area: inactive, remark: "Updated" });

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-028 Step 3 Storage Location Detail view after Update"),
        );
      });
    },
  );

  test(
    "TC-MOM98-031 A reactivated area can be selected again",
    {
      tag: ["@positive", "@TC-MOM98-031"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const { name } = area(data, "DS-MOM98-02");

      await test.step("Step 1", async () => {
        await areaPage.open(); // general Lumina activate, from the inactive-only list
        await areaPage.showInactiveOnly();
        await areaPage.activate("Name", [name]);
      });

      await test.step("Step 2", async () => {
        await areaPage.open();
        await areaPage.expectInList(name);
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-031 Step 2 List view after Activate"),
        );
      });

      await test.step("Step 3", async () => {
        const slPage = new StorageLocationsPage(page);
        await slPage.open();
        await slPage.openCreatePage();
        await slPage.expectAreaOffered(name, true);

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-031 Step 3 Storage Locations New"),
        );
      });
    },
  );

  // ---------- 9.2.5 Delete ----------

  test(
    "TC-MOM98-032 Delete unused areas from the list",
    {
      tag: ["@positive", "@TC-MOM98-032"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const sets = ["DS-MOM98-01", "DS-MOM98-03"]; // same Name: picked by Factory
      const factories = sets.map((ds) => area(data, ds).factory);
      const { name } = area(data, "DS-MOM98-01");

      await test.step("Step 1-3", async () => {
        await areaPage.open();
        await areaPage.delete(factories, "Factory"); // checks "Delete 2 Records?"
        for (const ds of sets) data.removedByTest(ds);
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-032 Step 3 List view after Delete"),
        );
      });

      await test.step("Step 4", async () => {
        await areaPage.showInactiveOnly(); // deleted, not set to inactive
        await areaPage.expectNotInList(name);

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-032 Step 4 List view"),
        );
      });
    },
  );

  test(
    "TC-MOM98-033 Delete an unused area from the area page",
    {
      tag: ["@positive", "@TC-MOM98-033"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      await test.step("Step 1-3", async () => {
        await areaPage.deleteFromDetail(area(data, "DS-MOM98-01").name); // checks "Delete 1 Record?"
        data.removedByTest("DS-MOM98-01");

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-033 Step 3 List view after Delete"),
        );
      });
    },
  );

  test(
    "TC-MOM98-034 Cancel the delete confirmation",
    {
      tag: ["@positive", "@TC-MOM98-034"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      await test.step("Step 1-2", async () => {
        await areaPage.open();
        await areaPage.cancelDelete([area(data, "DS-MOM98-01").name]); // checks "Delete 1 Record?"

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-034 Step 2 List view after Cancel Delete"),
        );
      });
    },
  );

  test(
    "TC-MOM98-035 List delete is all-or-none when some areas are in use",
    {
      tag: ["@negative", "@TC-MOM98-035"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      const names = ["DS-MOM98-01", "DS-MOM98-05", "DS-MOM98-06"].map(
        (ds) => area(data, ds).name,
      );

      await test.step("Step 1-2", async () => {
        await areaPage.open();
        await areaPage.tryDelete(names); // checks "Delete 3 Records?"
        await areaPage.expectToast(STD_MESSAGES.deleteInUseList);
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-035 Step 2 List view after Delete refused"),
        ); // right after the toast

        await areaPage.open(); // the toast names no area: the list proves all stayed
        for (const name of names) await areaPage.expectInList(name);
      });
    },
  );

  test(
    "TC-MOM98-036 Delete an area in use from the area page",
    {
      tag: ["@negative", "@TC-MOM98-036"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      const { name } = area(data, "DS-MOM98-06"); // used by digi tag DS-MOM98-12

      await test.step("Step 1-2", async () => {
        await areaPage.tryDeleteFromDetail(name); // checks "Delete 1 Record?"
        await areaPage.expectToast(STD_MESSAGES.deleteInUse);
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-036 Step 2 Detail view after Delete refused"),
        ); // right after the toast

        await areaPage.open();
        await areaPage.expectInList(name);
      });
    },
  );

  test(
    "TC-MOM98-037 Inactive child records also block the delete",
    {
      tag: ["@negative", "@TC-MOM98-037"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      const names = ["DS-MOM98-07", "DS-MOM98-08"].map(
        (ds) => area(data, ds).name,
      );

      await test.step("Step 1-2", async () => {
        await areaPage.open();
        await areaPage.tryDelete(names);
        await areaPage.expectToast(STD_MESSAGES.deleteInUseList);
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-037 Step 2 List view after Delete refused"),
        ); // right after the toast

        await areaPage.open();
        for (const name of names) await areaPage.expectInList(name);
      });
    },
  );

  test(
    "TC-MOM98-038 Delete an area that another user deleted",
    {
      tag: ["@negative", "@TC-MOM98-038"],
      annotation: [{ type: "tc-version", description: "2" }, { type: "users", description: "admin2" }],
    },
    async ({ page, data, asUser }, testInfo) => {
      partial(
        "Steps 1-2 (the list refreshes by itself after the modal) are not automated: the modal button is not confirmed, so the script opens the list again.",
      );
      const gone = area(data, "DS-MOM98-01");
      const kept = area(data, "DS-MOM98-03"); // same Name: picked by Factory

      await test.step("Precondition", async () => {
        await areaPage.open(); // the tester loads the list first
        await data.remove("DS-MOM98-01", await asUser(OTHER_USER)); // another user (own login), by record number
      });

      await test.step("Step 1-2", async () => {
        await areaPage.tryDelete([gone.factory, kept.factory], "Factory");
        await areaPage.expectDialogWithTitle(
          STD_DIALOGS.deleted.title,
          STD_DIALOGS.deleted.text,
        );
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-038 Step 2 List view after Delete refused"),
        );

        await areaPage.open();
        await areaPage.expectNotInList(gone.name, gone.factory);
        await areaPage.expectInList(kept.name, kept.factory); // not deleted
      });
    },
  );

  test(
    "TC-MOM98-039 Delete fails",
    {
      tag: ["@negative", "@TC-MOM98-039"],
      annotation: { type: "tc-version", description: "2" },
    },
    async ({ page, data }, testInfo) => {
      const values = ["DS-MOM98-01", "DS-MOM98-03"].map((ds) => area(data, ds)); // same Name: by Factory

      await test.step("Step 1-2", async () => {
        await areaPage.open();
        // Delete may be sent as DELETE or as POST (several ids): fail both.
        const stop = await failApi(page, AM_API, ["DELETE", "POST"]);
        await areaPage.tryDelete(
          values.map((v) => v.factory),
          "Factory",
        );
        await areaPage.expectMessage(AM_MESSAGES.saveFailed);
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM98-039 Step 2 List view after Delete failed"),
        );

        await stop();
        await areaPage.open();
        for (const v of values) await areaPage.expectInList(v.name, v.factory); // nothing is deleted
      });
    },
  );

  // ---------- 9.2.6 Authorization ----------
  // AUTOMATION_RULES_TCMS 13.10: control step as the default user first, then the user under test.

  test(
    "TC-MOM98-040 The menu is hidden without the Read action",
    {
      tag: ["@negative", "@TC-MOM98-040"],
      annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "noread" }],
    },
    async ({ page, data: _noDataSets, asUser }, testInfo) => {
      const home = homePathOf("noread");
      requireData(
        home,
        "NOREAD_HOME_PATH is not set: the one page user noread can open (docs/TEST_USERS.md).",
      );

      await test.step("Control: a user with Read sees the menu", async () => {
        await areaPage.open();
        await new AccessPage(page).expectMenuShown(AM_MENU, true);
      });

      await test.step("Step 1", async () => {
        const noReadPage = await asUser("noread"); // no Read on Area Masters
        await noReadPage.goto(home);
        await new AccessPage(noReadPage).expectMenuShown(AM_MENU, false);

        await attachScreenshot(
          noReadPage,
          testInfo,
          shot("TC-MOM98-040 Step 1 Burger menu without Read"),
        );
      });
    },
  );

  test(
    "TC-MOM98-041 Buttons are hidden with the Read action only",
    {
      tag: ["@negative", "@TC-MOM98-041"],
      annotation: [{ type: "tc-version", description: "1" }, { type: "users", description: "readonly" }],
    },
    async ({ page, data, asUser }, testInfo) => {
      partial(LIST_DELETE_PARTIAL);
      const { name } = area(data, "DS-MOM98-01");
      const admin = new AccessPage(page);

      await test.step("Control: a user with every action sees the buttons", async () => {
        await areaPage.open();
        await admin.expectNewAction(true);
        await admin.expectListDeleteAction(true, "Name", name);
        await areaPage.openDetail(name);
        await admin.expectEditAction(true);
        await admin.expectDetailDeleteAction(true);
      });

      const readOnlyPage = await asUser("readonly");
      const readOnlyArea = new AreaMastersPage(readOnlyPage);
      const readOnly = new AccessPage(readOnlyPage);

      await test.step("Step 1", async () => {
        await readOnlyArea.open();
        await readOnly.expectNewAction(false);
        await readOnly.expectListDeleteAction(false, "Name", name);

        await attachScreenshot(
          readOnlyPage,
          testInfo,
          shot("TC-MOM98-041 Step 1 List view (Read only)"),
        );
      });

      await test.step("Step 2", async () => {
        await readOnlyArea.openDetail(name);
        await readOnly.expectEditAction(false);
        await readOnly.expectDetailDeleteAction(false);

        await attachScreenshot(
          readOnlyPage,
          testInfo,
          shot("TC-MOM98-041 Step 2 Detail view (Read only)"),
        );
      });
    },
  );

  // Additional QA Recommendation: TC-041 checks Read only. One action at a time shows that each
  // button follows its OWN action (FSD Section 8.2: New = Create, Edit = Update, Delete = Delete),
  // e.g. that Edit is not shown because of the Create action.
  const ONE_ACTION_CASES: {
    id: string;
    user: UserName;
    title: string;
    create: boolean;
    update: boolean;
    del: boolean;
  }[] = [
    {
      id: "QA-MOM98-041a",
      user: "createOnly",
      title: "Read and Create only: New is the only action",
      create: true,
      update: false,
      del: false,
    },
    {
      id: "QA-MOM98-041b",
      user: "updateOnly",
      title: "Read and Update only: Edit is the only action",
      create: false,
      update: true,
      del: false,
    },
    {
      id: "QA-MOM98-041c",
      user: "deleteOnly",
      title: "Read and Delete only: Delete is the only action",
      create: false,
      update: false,
      del: true,
    },
  ];

  for (const c of ONE_ACTION_CASES) {
    test(
      `${c.id} ${c.title}`,
      {
        tag: ["@negative", `@${c.id}`],
        annotation: { type: "tc-version", description: "1" },
      },
      async ({ data, asUser }, testInfo) => {
        test.info().annotations.push({
          type: "classification",
          description:
            "Additional QA Recommendation (Section 8.2, Section 10.1). Not a test case in FSD MOM-98 Section 9.",
        });
        if (!c.del) partial(LIST_DELETE_PARTIAL);
        const { name } = area(data, "DS-MOM98-01");
        const userPage = await asUser(c.user);
        const userArea = new AreaMastersPage(userPage);
        const user = new AccessPage(userPage);

        await test.step("List", async () => {
          await userArea.open();
          await user.expectNewAction(c.create);
          await user.expectListDeleteAction(c.del, "Name", name);

          await attachScreenshot(
            userPage,
            testInfo,
            shot(`${c.id} List view (${c.user})`),
          );
        });

        await test.step("Area page", async () => {
          await userArea.openDetail(name);
          await user.expectEditAction(c.update);
          await user.expectDetailDeleteAction(c.del);

          await attachScreenshot(
            userPage,
            testInfo,
            shot(`${c.id} Detail view (${c.user})`),
          );
        });
      },
    );
  }
});
