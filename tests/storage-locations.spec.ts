/**
 * MOM-113 Storage Locations — automation of FSD Section 9.2, run by TCMS (ZSN_ETCMS001).
 * Built from the MOM-113 FSD revision of 04 Dec 2026 (Section 9: DS-MOM113-01..30,
 * TC-MOM113-001..047). TC IDs follow the FSD: the same ID = the same test objective (TCMS key).
 *
 * TEST DATA: only from the TCMS run setup file (RUN_SETUP_FILE), through `data.get("DS-MOM113-..")`.
 * The script makes no value: no uid(), no Date.now(). The provider creates the Setup data sets
 * before the test body and deletes what it created by record number after the test. A test that
 * creates an Input data set calls `data.created(ds)` on its storage location page.
 *
 * Tags: @positive / @negative (FSD Type) and @TC-MOM113-xxx (TCMS selects by ID).
 * Annotation tc-version = the MOM-113 test case version the script was built from. All "1".
 * Variations (lower case, spaces around, values from another data set, text added) are made in
 * the script from the TCMS values; each test that uses one says so in a "variation" annotation.
 *
 * Automated:
 *  - @positive: 001, 002, 005, 008, 009, 011, 013, 015, 016, 020, 021, 022, 024, 028, 030,
 *               031, 032, 033, 034
 *  - @negative: 006, 007, 010, 014, 018, 019, 023, 025, 026, 027, 029, 035, 036, 037, 038,
 *               039, 047
 *  Partial (see the "partial" annotation in each test): 005, 008, 015, 024, 031, 033.
 *  Blocked until a TCMS adapter (Page Object) exists for the menu (setup ends Blocked):
 *   - Bin Masters: 024 (DS-MOM113-23), 028 (DS-MOM113-19), 029, 035, 037 (DS-MOM113-21)
 *   - Equipment Transactions: 036 (DS-MOM113-27)
 *
 * Not automated (Manual in TCMS: no @TC tag):
 *  - 003 (Quick Search: its DOM / test ids are not known yet)
 *  - 004 (default sort: needs ProductionLineMastersPage.expectCodeOrder moved to BasePage as a
 *         general column-order check first, rules 5.1)
 *  - 012, 017 (API requests: no API client yet)
 *  - 040 (export download: no BasePage function yet)
 *  - 041–046 (authorization: needs a second login without the action, or an API client)
 *
 * Differences from the FSD Section 9 text (confirmed Lumina UI, AUTOMATION_RULES 7, 10.2, 10.3):
 *  - Delete confirmation "Delete 1 Record?" / "Delete {n} Records?" (FSD: "Delete storage location
 *    {Name}?", "Delete {N} storage locations?").
 *  - Duplicate name: toast (FSD: modal "Duplicate Record"). {Name} in the text: the typed name
 *    or the existing one, both accepted until confirmed.
 *  - List / storage location page fails to load: the standard text (expectLoadFailed), not the
 *    FR-10 / FR-20 text.
 *  - Bin Managed is read from the toggle on the Edit form: its display on the detail view is
 *    not confirmed. The FR-90 message is checked anywhere on the page (place not in the FSD).
 * "Another user": a second page in the same browser context (same login).
 * Server errors: simulated with failApi(). Retries must be 0 in TCMS runs.
 */
import type { Page } from "@playwright/test";
import { test } from "@tcms/fixtures";
import type { DataProvider } from "@tcms/dataProvider";
import { requireData } from "@tcms/errors";
import { toStorageLocation } from "@menus/storage-locations/storage-location.tcms";
import type { StorageLocation } from "@menus/storage-locations/storage-location.data";
import {
  SL_LIST_COLUMNS,
  SL_MAX_LENGTH,
  SL_MESSAGES,
  StorageLocationsPage,
} from "@menus/storage-locations/StorageLocationsPage";
import {
  RackMastersPage,
  storageLocationOption,
} from "@menus/rack-masters/RackMastersPage";
import { ProductionLineMastersPage } from "@menus/production-line/ProductionLineMastersPage";
import {
  STD_DIALOGS,
  STD_MESSAGES,
  duplicateRecordMessage,
  maxLengthMessage,
} from "@core/constants";
import { attachScreenshot } from "@utils/screenshot";
import { failApi } from "@utils/network";

/** API calls of this menu. The page URL also matches, but failApi() skips page loads. */
const SL_API = /storage-?location/i;

const shot = (step: string) => `Storage Locations - ${step}`;

test.describe("MOM-113 Storage Locations", () => {
  let slPage: StorageLocationsPage;
  let extraPages: Page[];

  /** Name of a data set (storage location, area or rack). */
  const nameOf = (data: DataProvider, ds: string) => data.get(ds).value("Name");

  /** Page Object data of a storage location data set, with test-specific changes. */
  const slInput = (
    data: DataProvider,
    ds: string,
    changes: Partial<StorageLocation> = {},
  ): StorageLocation => ({
    ...toStorageLocation(data.get(ds).values),
    ...changes,
  });

  /** Create the storage location of an Input data set through the menu, and hand it to cleanup. */
  const createSl = async (
    data: DataProvider,
    ds: string,
    sl: StorageLocation,
  ) => {
    await slPage.open();
    await slPage.create(sl);
    await data.created(ds);
  };

  /** Duplicate toast. {Name}: as typed (trimmed) or the existing spelling (not confirmed). */
  const duplicate = (
    area: string,
    typedName: string,
    existingName = typedName,
  ) =>
    duplicateRecordMessage([
      ["Area", area],
      ["Name", [typedName.trim(), existingName.trim()]],
    ]);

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
    slPage = new StorageLocationsPage(page);
    extraPages = [];
    // Leaving a refused form may raise a browser "leave page?" prompt: accept it.
    page.on("dialog", (dialog) => dialog.accept());
  });

  test.afterEach(async ({ page }) => {
    // The data cleanup runs after this hook, in the `data` fixture, by record number.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    for (const other of extraPages) await other.close();
  });

  // ---------- 9.2.1 List and Detail ----------

  test(
    "TC-MOM113-001 The list shows active storage locations with the default columns",
    {
      tag: ["@positive", "@TC-MOM113-001"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const sl = data.get("DS-MOM113-06");

      await test.step("Step 1", async () => {
        await slPage.open();
        await slPage.expectListColumns([...SL_LIST_COLUMNS]);
        await slPage.expectStorageLocation(sl.value("Name"), {
          Area: nameOf(data, "DS-MOM113-01"),
          "SAP Reference": sl.value("SAP Reference"),
          "SAP Status": sl.value("SAP Status"),
          "Bin Managed": false,
          Description: sl.value("Description"),
          Remark: sl.value("Remark"),
          Active: true,
        });
        await slPage.expectNotInList(nameOf(data, "DS-MOM113-07")); // hidden by the default filter

        await attachScreenshot(page, testInfo, shot("TC-MOM113-001 List view"));
      });
    },
  );

  test(
    "TC-MOM113-002 Inactive storage locations show with the Custom Filter Active = No",
    {
      tag: ["@positive", "@TC-MOM113-002"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const active = nameOf(data, "DS-MOM113-06");
      const inactive = nameOf(data, "DS-MOM113-07");

      await test.step("Step 1", async () => {
        await slPage.open();
      });
      await test.step("Step 2", async () => {
        await slPage.showInactiveOnly(); // Custom Filter Active = FALSE (UI option text)
        await slPage.expectStorageLocation(inactive, { Active: false });
        await slPage.expectNotInList(active);

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-002 Step 2 List view"),
        );
      });
    },
  );

  test(
    "TC-MOM113-005 The storage location page shows every field, and Active is read only",
    {
      tag: ["@positive", "@TC-MOM113-005"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      partial(
        "Step 3 (Active read only on Edit) is not automated: Active has no input locator.",
      );
      const sl = data.get("DS-MOM113-06");

      await test.step("Step 1", async () => {
        await slPage.openDetail(sl.value("Name"));
        await slPage.expectDetail({
          name: sl.value("Name"),
          area: nameOf(data, "DS-MOM113-01"),
          sapReference: sl.value("SAP Reference"),
          sapStatus: sl.value("SAP Status"),
          description: sl.value("Description"),
          remark: sl.value("Remark"),
        });
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-005 Step 1 Detail view"),
        );
      });

      await test.step("Step 2", async () => {
        await slPage.clickEdit();
        await slPage.expectFormBinManaged(false); // Bin Managed No, read from the toggle

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-005 Step 2 Detail view (Edit)"),
        );
      });
    },
  );

  test(
    "TC-MOM113-006 The list fails to load",
    {
      tag: ["@negative", "@TC-MOM113-006"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data: _noDataSets }, testInfo) => {
      await failApi(page, SL_API, ["GET"]);

      await test.step("Step 1", async () => {
        await slPage.goto(slPage.path);
        await slPage.expectLoadFailed(); // standard text, not the FSD FR-10 text

        await attachScreenshot(page, testInfo, shot("TC-MOM113-006 List view"));
      });
    },
  );

  test(
    "TC-MOM113-007 The storage location page fails to load",
    {
      tag: ["@negative", "@TC-MOM113-007"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      await test.step("Step 1", async () => {
        await slPage.open();
        await failApi(page, SL_API, ["GET"]);
        await slPage.openDetailByColumn("Name", nameOf(data, "DS-MOM113-06"));
        await slPage.expectLoadFailed(); // standard text, not the FSD FR-20 text

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-007 Detail view"),
        );
      });
    },
  );

  // ---------- 9.2.2 Create ----------

  test(
    "TC-MOM113-008 Create a storage location with all fields and Bin Managed Yes",
    {
      tag: ["@positive", "@TC-MOM113-008"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      partial(
        "Step 1 (Active Yes and read only on New) is not automated: Active has no input locator. Bin Managed off is checked.",
      );
      const sl = slInput(data, "DS-MOM113-28", { binManaged: undefined });

      await test.step("Step 1", async () => {
        await slPage.open();
        await slPage.startCreate({});
        await slPage.expectFormBinManaged(false);
      });
      await test.step("Step 2", async () => {
        await slPage.fill(sl);
      });
      await test.step("Step 3", async () => {
        await slPage.fill({ binManaged: true });
      });
      await test.step("Step 4", async () => {
        await slPage.saveForm(sl.name);
        await data.created("DS-MOM113-28");
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-008 Step 4 Detail view after Create"),
        );
      });

      await test.step("Step 5", async () => {
        await slPage.open();
        await slPage.expectStorageLocation(sl.name, {
          Area: sl.area,
          "SAP Reference": sl.sapReference,
          "SAP Status": sl.sapStatus,
          "Bin Managed": true,
          Description: sl.description,
          Remark: sl.remark,
          Active: true,
        });

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-008 Step 5 List view after Create"),
        );
      });
    },
  );

  test(
    "TC-MOM113-009 Create with the mandatory fields only saves Bin Managed No",
    {
      tag: ["@positive", "@TC-MOM113-009"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const full = slInput(data, "DS-MOM113-28");
      const sl: StorageLocation = { area: full.area, name: full.name }; // Bin Managed not touched

      await test.step("Step 1-2", async () => {
        await createSl(data, "DS-MOM113-28", sl);
      });

      await test.step("Step 3", async () => {
        await slPage.openDetail(sl.name);
        await slPage.expectDetail({
          ...sl,
          sapReference: "",
          sapStatus: "",
          description: "",
          remark: "",
        });
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-009 Step 3 Detail view after Create"),
        );

        await slPage.open();
        await slPage.expectStorageLocation(sl.name, {
          "Bin Managed": false,
          Active: true,
        });
        await slPage.expectSavedBinManaged(sl.name, false); // leaves the Edit form open

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-009 Step 3 Detail view (Edit)"),
        );
      });
    },
  );

  test(
    "TC-MOM113-010 Mandatory fields empty or spaces only",
    {
      tag: ["@negative", "@TC-MOM113-010"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data: _noDataSets }, testInfo) => {
      await test.step("Step 1", async () => {
        await slPage.open();
        await slPage.startCreate({ name: "   " }); // Area empty
      });
      await test.step("Step 2", async () => {
        await slPage.trySave();

        await slPage.expectFieldErrors(["area", "name"], STD_MESSAGES.required);
        await slPage.expectFormStillOpen(); // nothing is saved

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-010 Detail view after Create refused"),
        );
      });
    },
  );

  test(
    "TC-MOM113-011 Text at the maximum length is saved",
    {
      tag: ["@positive", "@TC-MOM113-011"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const sl = slInput(data, "DS-MOM113-29");
      const length = {
        name: sl.name.length,
        sapReference: (sl.sapReference ?? "").length,
        sapStatus: (sl.sapStatus ?? "").length,
        description: (sl.description ?? "").length,
        remark: (sl.remark ?? "").length,
      };
      // DS-MOM113-29 must be exactly at each limit, or the test proves nothing: Blocked, not Fail.
      for (const [field, max] of Object.entries(SL_MAX_LENGTH) as [
        keyof typeof SL_MAX_LENGTH,
        number,
      ][]) {
        requireData(
          length[field] === max,
          `DS-MOM113-29 ${field} has ${length[field]} characters, needs exactly ${max}.`,
        );
      }

      await test.step("Step 1", async () => {
        await slPage.open();
        await slPage.startCreate(sl, { typeText: true });
      });
      await test.step("Step 2", async () => {
        await slPage.saveForm(sl.name);
        await data.created("DS-MOM113-29");
        await slPage.expectDetail(sl);

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-011 Detail view after Create"),
        );
      });
    },
  );

  test(
    "TC-MOM113-013 The name is saved trimmed",
    {
      tag: ["@positive", "@TC-MOM113-013"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      variation("Name of DS-MOM113-28 typed with one space before and after.");
      const sl = slInput(data, "DS-MOM113-28");

      await test.step("Step 1-2", async () => {
        await createSl(data, "DS-MOM113-28", { ...sl, name: ` ${sl.name} ` }); // H6 title = trimmed name
        await slPage.openDetail(sl.name);
        await slPage.expectDetail({ name: sl.name });

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-013 Detail view after Create"),
        );
      });
    },
  );

  test(
    "TC-MOM113-014 Duplicate name in the same area is refused, ignoring case, also against an inactive storage location",
    {
      tag: ["@negative", "@TC-MOM113-014"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      variation(
        "Names of DS-MOM113-06 and DS-MOM113-07 typed in lower case; step 1 also with one space before and after.",
      );
      const area = nameOf(data, "DS-MOM113-01");
      const activeName = nameOf(data, "DS-MOM113-06");
      const inactiveName = nameOf(data, "DS-MOM113-07");
      const active = activeName.toLowerCase();
      const inactive = inactiveName.toLowerCase();

      await test.step("Step 1", async () => {
        await slPage.open();
        await slPage.startCreate(
          slInput(data, "DS-MOM113-28", { area, name: ` ${active} ` }),
        );
        await slPage.trySave();
        await slPage.expectToast(duplicate(area, active, activeName)); // toast in the UI (FSD: modal)
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-014 Step 1 Detail view after Create refused"),
        );
      });

      await test.step("Step 2", async () => {
        await slPage.fill({ name: inactive }); // same form
        await slPage.trySave();
        await slPage.expectToast(duplicate(area, inactive, inactiveName));
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-014 Step 2 Detail view after Create refused"),
        );

        await slPage.open(); // nothing is saved (exact, case-sensitive match)
        await slPage.expectNotInList(active, area);
        await slPage.expectNotInList(inactive, area);
      });
    },
  );

  test(
    "TC-MOM113-015 The same name is allowed in another area",
    {
      tag: ["@positive", "@TC-MOM113-015"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      partial(
        "Step 2 (Quick Search by Name) is not automated: its DOM is not known yet. The two rows are checked in the full list.",
      );
      variation(
        "DS-MOM113-28 created in area DS-MOM113-02 with the Name of DS-MOM113-06.",
      );
      const name = nameOf(data, "DS-MOM113-06");
      const otherArea = nameOf(data, "DS-MOM113-02");

      await test.step("Step 1", async () => {
        await createSl(
          data,
          "DS-MOM113-28",
          slInput(data, "DS-MOM113-28", { area: otherArea, name }),
        );
      });

      await test.step("Step 2", async () => {
        await slPage.open();
        await slPage.expectInList(name, nameOf(data, "DS-MOM113-01"));
        await slPage.expectInList(name, otherArea);

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-015 Step 2 List view after Create"),
        );
      });
    },
  );

  test(
    "TC-MOM113-016 The Area combobox shows active areas only",
    {
      tag: ["@positive", "@TC-MOM113-016"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      await test.step("Step 1", async () => {
        await slPage.open();
        await slPage.startCreate({});
        await slPage.expectAreaOffered(nameOf(data, "DS-MOM113-01"), true);
      });
      await test.step("Step 2", async () => {
        await slPage.expectAreaOffered(nameOf(data, "DS-MOM113-03"), false); // inactive

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-016 Detail view (New)"),
        );
      });
    },
  );

  test(
    "TC-MOM113-018 A selected area that is deleted before Save is refused",
    {
      tag: ["@negative", "@TC-MOM113-018"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const sl = slInput(data, "DS-MOM113-28", {
        area: nameOf(data, "DS-MOM113-04"),
      });

      await test.step("Step 1", async () => {
        await slPage.open();
        await slPage.startCreate(sl);
      });
      await test.step("Step 2", async () => {
        await data.remove("DS-MOM113-04", await anotherUser(page)); // another user, by record number
      });
      await test.step("Step 3", async () => {
        await slPage.trySave();

        await slPage.expectFieldErrors(["area"], STD_MESSAGES.recordNotExist);
        await slPage.expectFormStillOpen(); // nothing is saved

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-018 Detail view after Create refused"),
        );
      });
    },
  );

  test(
    "TC-MOM113-019 Saving fails",
    {
      tag: ["@negative", "@TC-MOM113-019"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const sl = slInput(data, "DS-MOM113-28");

      await test.step("Step 1", async () => {
        await slPage.open();
        await slPage.startCreate(sl);
      });
      await test.step("Step 2", async () => {
        const stop = await failApi(page, SL_API, ["POST", "PUT"]);

        await slPage.trySave();
        await slPage.expectMessage(SL_MESSAGES.saveFailed); // place of the message not in the FSD
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-019 Detail view after Create failed"),
        );

        await stop();
        await slPage.open();
        await slPage.expectNotInList(sl.name); // nothing is saved

        await attachScreenshot(page, testInfo, shot("TC-MOM113-019 List view"));
      });
    },
  );

  test(
    "TC-MOM113-047 Text over the maximum length is refused under the field on Save",
    {
      tag: ["@negative", "@TC-MOM113-047"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const typed = slInput(data, "DS-MOM113-30");
      const length = {
        name: typed.name.length,
        sapReference: (typed.sapReference ?? "").length,
        sapStatus: (typed.sapStatus ?? "").length,
        description: (typed.description ?? "").length,
        remark: (typed.remark ?? "").length,
      };
      // DS-MOM113-30 must be longer than each limit, or the test proves nothing: Blocked, not Fail.
      for (const [field, max] of Object.entries(SL_MAX_LENGTH) as [
        keyof typeof SL_MAX_LENGTH,
        number,
      ][]) {
        requireData(
          length[field] > max,
          `DS-MOM113-30 ${field} has ${length[field]} characters, needs more than ${max}.`,
        );
      }

      await test.step("Step 1", async () => {
        await slPage.open();
        await slPage.startCreate(typed, { typeText: true });
        // No input limit (confirmed by QA, 03 Dec 2026): every typed character is kept.
        await slPage.expectFormValues({
          name: typed.name,
          sapReference: typed.sapReference,
          sapStatus: typed.sapStatus,
          description: typed.description,
          remark: typed.remark,
        });
      });
      await test.step("Step 2", async () => {
        await slPage.trySave();

        await slPage.expectFieldErrorsEach({
          name: maxLengthMessage(SL_MAX_LENGTH.name, length.name),
          sapReference: maxLengthMessage(
            SL_MAX_LENGTH.sapReference,
            length.sapReference,
          ),
          sapStatus: maxLengthMessage(
            SL_MAX_LENGTH.sapStatus,
            length.sapStatus,
          ),
          description: maxLengthMessage(
            SL_MAX_LENGTH.description,
            length.description,
          ),
          remark: maxLengthMessage(SL_MAX_LENGTH.remark, length.remark),
        });
        await slPage.expectFormStillOpen(); // nothing is saved

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-047 Detail view after Create refused"),
        );
      });
    },
  );

  // ---------- 9.2.3 Edit ----------

  test(
    "TC-MOM113-020 Edit name, SAP fields, description and remark",
    {
      tag: ["@positive", "@TC-MOM113-020"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      variation('" X" added to the Name of DS-MOM113-09 (FSD step 2).');
      const old = nameOf(data, "DS-MOM113-09");
      const changes = {
        name: `${old} X`,
        sapReference: "SAP-EDIT",
        sapStatus: "BLOCKED",
        description: "Moved zone",
        remark: "Moved",
      };

      await test.step("Step 1-3", async () => {
        await slPage.open();
        await slPage.update(old, changes);
      });

      await test.step("Step 4", async () => {
        await slPage.openDetail(changes.name);
        await slPage.expectDetail(changes);
        await slPage.open();
        await slPage.expectStorageLocation(changes.name, { Active: true });

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-020 List view after Update"),
        );
      });
    },
  );

  test(
    "TC-MOM113-021 Change only the case of the own name is not a duplicate",
    {
      tag: ["@positive", "@TC-MOM113-021"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      variation("Name of DS-MOM113-09 typed in lower case.");
      const name = nameOf(data, "DS-MOM113-09");
      const lower = name.toLowerCase();

      await test.step("Step 1-3", async () => {
        await slPage.open();
        await slPage.update(name, { name: lower }); // saved: the page opens with the lower-case H6 title
        await slPage.expectDetail({ name: lower });

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-021 Detail view after Update"),
        );
      });
    },
  );

  test(
    "TC-MOM113-022 A storage location whose area became inactive can be saved when the area is not changed",
    {
      tag: ["@positive", "@TC-MOM113-022"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const name = nameOf(data, "DS-MOM113-08");
      const area = nameOf(data, "DS-MOM113-03"); // inactive

      await test.step("Step 1", async () => {
        await slPage.openDetail(name);
        await slPage.expectDetail({ area });
      });
      await test.step("Step 2", async () => {
        await slPage.clickEdit(); // Area not changed
        await slPage.fill({ remark: "Checked" });
      });
      await test.step("Step 3", async () => {
        await slPage.saveForm(name);
      });

      await test.step("Step 4", async () => {
        await slPage.openDetail(name);
        await slPage.expectDetail({ area, remark: "Checked" });

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-022 Detail view after Update"),
        );
      });
    },
  );

  test(
    "TC-MOM113-023 A changed area that becomes inactive before Save is refused",
    {
      tag: ["@negative", "@TC-MOM113-023"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const name = nameOf(data, "DS-MOM113-09");

      await test.step("Step 1", async () => {
        await slPage.open();
        await slPage.startEdit(name, undefined, {
          area: nameOf(data, "DS-MOM113-04"),
        });
      });
      await test.step("Step 2", async () => {
        await data.deactivate("DS-MOM113-04", await anotherUser(page)); // another user
      });
      await test.step("Step 3", async () => {
        await slPage.trySave();

        await slPage.expectFieldErrors(["area"], STD_MESSAGES.inactiveRecord);
        await slPage.expectFormStillOpen();
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-023 Detail view after Update refused"),
        );

        await slPage.open(); // nothing is saved
        await slPage.expectInList(name, nameOf(data, "DS-MOM113-01"));
      });
    },
  );

  test(
    "TC-MOM113-024 Change the area of a storage location in use",
    {
      tag: ["@positive", "@TC-MOM113-024"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      // Setup needs DS-MOM113-23 (Bin Masters): Blocked until that adapter exists.
      partial(
        "Step 4 (the bin still shows the rack) is not automated: no Bin Masters Page Object.",
      );
      const name = nameOf(data, "DS-MOM113-14");
      const newArea = nameOf(data, "DS-MOM113-02");

      await test.step("Step 1-2", async () => {
        await slPage.open();
        await slPage.update(name, { area: newArea });
        await slPage.expectDetail({ area: newArea });
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-024 Step 2 Detail view after Update"),
        );
      });

      await test.step("Step 3", async () => {
        const rmPage = new RackMastersPage(page);
        await rmPage.openDetail(nameOf(data, "DS-MOM113-22"));
        await rmPage.expectDetail({
          storageLocation: storageLocationOption(name, newArea),
          area: newArea,
        });
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-024 Step 3 Rack detail view"),
        );
      });

      await test.step("Step 5", async () => {
        const plPage = new ProductionLineMastersPage(page);
        await plPage.openDetail(data.get("DS-MOM113-25").value("Code"));
        await plPage.expectDetail({ storageLocation: name, area: newArea });

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-024 Step 5 Production line detail view"),
        );
      });
    },
  );

  test(
    "TC-MOM113-025 Change the area to one where the name exists",
    {
      tag: ["@negative", "@TC-MOM113-025"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const name = nameOf(data, "DS-MOM113-06"); // DS-MOM113-11 has the same name in DS-MOM113-02
      const oldArea = nameOf(data, "DS-MOM113-01");
      const newArea = nameOf(data, "DS-MOM113-02");

      await test.step("Step 1-2", async () => {
        await slPage.open();
        await slPage.startEdit(name, oldArea, { area: newArea });
      });
      await test.step("Step 3", async () => {
        await slPage.trySave();
        await slPage.expectToast(duplicate(newArea, name));
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-025 Detail view after Update refused"),
        );

        await slPage.open(); // nothing is saved
        await slPage.expectInList(name, oldArea);
      });
    },
  );

  test(
    "TC-MOM113-026 Save a storage location that another user deleted",
    {
      tag: ["@negative", "@TC-MOM113-026"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const name = nameOf(data, "DS-MOM113-10");

      await test.step("Step 1", async () => {
        await slPage.open();
        await slPage.startEdit(name, undefined, {});
      });
      await test.step("Step 2", async () => {
        await data.remove("DS-MOM113-10", await anotherUser(page)); // another user
      });

      await test.step("Step 3", async () => {
        await slPage.fill({ remark: "By tester" });
        await slPage.trySave();
        await slPage.expectDialogWithTitle(
          STD_DIALOGS.deleted.title,
          STD_DIALOGS.deleted.text,
        );
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-026 Step 3 Detail view after Update refused"),
        );
      });

      await test.step("Step 4", async () => {
        await slPage.confirmDialog("Back to List");
        await slPage.expectTableLoaded();
        await slPage.expectNotInList(name);

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-026 Step 4 List view"),
        );
      });
    },
  );

  test(
    "TC-MOM113-027 Save a storage location that another user changed after it was opened",
    {
      tag: ["@negative", "@TC-MOM113-027"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const name = nameOf(data, "DS-MOM113-10");

      await test.step("Step 1", async () => {
        await slPage.open();
        await slPage.startEdit(name, undefined, {});
      });

      await test.step("Step 2", async () => {
        const other = new StorageLocationsPage(await anotherUser(page));
        await other.open();
        await other.update(name, { description: "By B" });
      });

      await test.step("Step 3", async () => {
        await slPage.fill({ remark: "By tester" });
        await slPage.trySave();
        await slPage.expectDialogWithTitle(
          STD_DIALOGS.outdated.title,
          STD_DIALOGS.outdated.text,
        );
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-027 Step 3 Detail view after Update refused"),
        );
      });

      await test.step("Step 4", async () => {
        await slPage.confirmDialog("Reload");
        await slPage.expectFormStillOpen(); // stays in edit mode
        await slPage.expectFormValues({ description: "By B", remark: "" }); // own change dropped

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-027 Step 4 Detail view"),
        );
      });
    },
  );

  // ---------- 9.2.4 Bin Managed ----------

  test(
    "TC-MOM113-028 Bin Managed can be changed when the racks have only inactive bins",
    {
      tag: ["@positive", "@TC-MOM113-028"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      // Setup needs DS-MOM113-19 (Bin Masters): Blocked until that adapter exists.
      const name = nameOf(data, "DS-MOM113-12");

      await test.step("Step 1-3", async () => {
        await slPage.open();
        await slPage.update(name, { binManaged: false });
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-028 Step 3 Detail view after Update"),
        );
      });

      await test.step("Step 4", async () => {
        await slPage.expectSavedBinManaged(name, false);

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-028 Step 4 Detail view (Edit)"),
        );
      });
    },
  );

  test(
    "TC-MOM113-029 Bin Managed cannot be changed while an active bin sits on an inactive rack, but other fields can",
    {
      tag: ["@negative", "@TC-MOM113-029"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      // Setup needs DS-MOM113-21 (Bin Masters): Blocked until that adapter exists.
      const name = nameOf(data, "DS-MOM113-13");

      await test.step("Step 1", async () => {
        await slPage.open();
        await slPage.startEdit(name, undefined, {});
      });
      await test.step("Step 2", async () => {
        await slPage.fill({ binManaged: false });
        await slPage.trySave();
        await slPage.expectMessage(SL_MESSAGES.binManagedLocked(name)); // place not in the FSD
        await slPage.expectFormStillOpen(); // nothing is saved
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-029 Step 2 Detail view after Update refused"),
        );
      });

      await test.step("Step 3", async () => {
        await slPage.fill({ binManaged: true, remark: "Checked" });
        await slPage.saveForm(name);
        await slPage.expectDetail({ remark: "Checked" });
        await slPage.expectSavedBinManaged(name, true); // Bin Managed stayed Yes

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-029 Step 3 Detail view (Edit)"),
        );
      });
    },
  );

  test(
    "TC-MOM113-030 Bin Managed can be set on and off when the storage location has no bin",
    {
      tag: ["@positive", "@TC-MOM113-030"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const name = nameOf(data, "DS-MOM113-09");

      await test.step("Step 1", async () => {
        await slPage.open();
        await slPage.update(name, { binManaged: true });
        await slPage.expectSavedBinManaged(name, true); // leaves the Edit form open
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-030 Step 1 Detail view (Edit)"),
        );
      });

      await test.step("Step 2", async () => {
        await slPage.fill({ binManaged: false }); // Edit form already open
        await slPage.saveForm(name);
        await slPage.expectSavedBinManaged(name, false);

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-030 Step 2 Detail view (Edit)"),
        );
      });
    },
  );

  // ---------- 9.2.5 Active and Child Records ----------

  test(
    "TC-MOM113-031 An inactive storage location cannot be selected in other menus, and existing records keep it",
    {
      tag: ["@positive", "@TC-MOM113-031"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      partial(
        "Steps 3 and 4 (another user sets it active, then it is offered) are not automated: the data provider has no activate function yet.",
      );
      const name = nameOf(data, "DS-MOM113-07"); // inactive
      const rmPage = new RackMastersPage(page);

      await test.step("Step 1", async () => {
        await rmPage.open();
        await rmPage.openCreatePage();
        await rmPage.expectStorageLocationOptions(name, [], name); // not offered
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-031 Step 1 Rack detail view (New)"),
        );
      });

      await test.step("Step 2", async () => {
        await rmPage.openDetail(nameOf(data, "DS-MOM113-24"));
        await rmPage.expectDetail({
          storageLocation: storageLocationOption(
            name,
            nameOf(data, "DS-MOM113-01"),
          ),
        });

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-031 Step 2 Rack detail view"),
        );
      });
    },
  );

  // ---------- 9.2.6 Delete ----------

  test(
    "TC-MOM113-032 Delete an unused storage location from its page",
    {
      tag: ["@positive", "@TC-MOM113-032"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const name = nameOf(data, "DS-MOM113-09");

      await test.step("Step 1-3", async () => {
        await slPage.deleteFromDetail(name); // checks "Delete 1 Record?"
        data.removedByTest("DS-MOM113-09");
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-032 Step 3 List view after Delete"),
        );
      });

      await test.step("Step 4", async () => {
        await slPage.showInactiveOnly(); // deleted, not set inactive
        await slPage.expectNotInList(name);

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-032 Step 4 List view after Delete"),
        );
      });
    },
  );

  test(
    "TC-MOM113-033 Delete several unused storage locations from the list",
    {
      tag: ["@positive", "@TC-MOM113-033"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      partial(
        "Step 1 (Delete not enabled with no row ticked) is not automated: its disabled state is not confirmed with FE.",
      );
      const sets = ["DS-MOM113-09", "DS-MOM113-10"];

      await test.step("Step 2-4", async () => {
        await slPage.open();
        await slPage.delete(sets.map((ds) => nameOf(data, ds))); // checks "Delete 2 Records?"
        for (const ds of sets) data.removedByTest(ds);

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-033 List view after Delete"),
        );
      });
    },
  );

  test(
    "TC-MOM113-034 Cancel the delete confirmation",
    {
      tag: ["@positive", "@TC-MOM113-034"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      await test.step("Step 1-3", async () => {
        await slPage.open();
        await slPage.cancelDelete(
          ["DS-MOM113-09", "DS-MOM113-10"].map((ds) => nameOf(data, ds)),
        );

        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-034 List view after Cancel Delete"),
        );
      });
    },
  );

  test(
    "TC-MOM113-035 A storage location with an inactive rack cannot be deleted from its page",
    {
      tag: ["@negative", "@TC-MOM113-035"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      // Setup needs DS-MOM113-21 (Bin Masters): Blocked until that adapter exists.
      const name = nameOf(data, "DS-MOM113-13");

      await test.step("Step 1-2", async () => {
        await slPage.tryDeleteFromDetail(name);
        await slPage.expectToast(STD_MESSAGES.deleteInUse);
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-035 Detail view after Delete refused"),
        );

        await slPage.open(); // nothing is deleted
        await slPage.expectInList(name);
      });
    },
  );

  test(
    "TC-MOM113-036 A storage location used only by a production line or an equipment transaction cannot be deleted",
    {
      tag: ["@negative", "@TC-MOM113-036"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      // Setup needs DS-MOM113-27 (Equipment Transactions): Blocked until that adapter exists.
      for (const [i, ds] of [
        "DS-MOM113-15",
        "DS-MOM113-16",
        "DS-MOM113-17",
      ].entries()) {
        await test.step(`Step ${i + 1}`, async () => {
          const name = nameOf(data, ds);
          await slPage.tryDeleteFromDetail(name);
          await slPage.expectToast(STD_MESSAGES.deleteInUse);
          await attachScreenshot(
            page,
            testInfo,
            shot(
              `TC-MOM113-036 Step ${i + 1} Detail view after Delete refused`,
            ),
          );
          await slPage.open();
          await slPage.expectInList(name);
        });
      }
    },
  );

  test(
    "TC-MOM113-037 Delete from the list is all or none",
    {
      tag: ["@negative", "@TC-MOM113-037"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      // Setup needs DS-MOM113-21 (Bin Masters): Blocked until that adapter exists.
      const names = ["DS-MOM113-09", "DS-MOM113-13"].map((ds) =>
        nameOf(data, ds),
      );

      await test.step("Step 1-2", async () => {
        await slPage.open();
        await slPage.tryDelete(names);
        await slPage.expectToast(STD_MESSAGES.deleteInUseList);
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-037 List view after Delete refused"),
        );

        await slPage.open(); // nothing is deleted
        for (const name of names) await slPage.expectInList(name);
      });
    },
  );

  test(
    "TC-MOM113-038 Delete from the list a storage location that another user deleted",
    {
      tag: ["@negative", "@TC-MOM113-038"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      partial(
        "The modal button that closes Record Deleted is not known: the list is reloaded by the script, so the automatic list refresh is not checked.",
      );
      const gone = nameOf(data, "DS-MOM113-09");
      const kept = nameOf(data, "DS-MOM113-10");

      await test.step("Step 1", async () => {
        await slPage.open();
      });
      await test.step("Step 2", async () => {
        await data.remove("DS-MOM113-09", await anotherUser(page)); // another user
      });

      await test.step("Step 3-4", async () => {
        await slPage.tryDelete([gone, kept]);
        await slPage.expectDialogWithTitle(
          STD_DIALOGS.deleted.title,
          STD_DIALOGS.deleted.text,
        );
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-038 Step 4 List view after Delete refused"),
        );

        await slPage.open();
        await slPage.expectNotInList(gone);
        await slPage.expectInList(kept); // all or none: nothing is deleted

        await attachScreenshot(page, testInfo, shot("TC-MOM113-038 List view"));
      });
    },
  );

  test(
    "TC-MOM113-039 Delete fails",
    {
      tag: ["@negative", "@TC-MOM113-039"],
      annotation: { type: "tc-version", description: "1" },
    },
    async ({ page, data }, testInfo) => {
      const name = nameOf(data, "DS-MOM113-09");

      await test.step("Step 1", async () => {
        await slPage.openDetail(name);
      });
      await test.step("Step 2", async () => {
        // Delete may be sent as DELETE or as POST (several ids): fail both.
        const stop = await failApi(page, SL_API, ["DELETE", "POST"]);
        await slPage.clickDetailDelete();
        await slPage.confirmDialog("Delete");
        await slPage.expectMessage(SL_MESSAGES.saveFailed);
        await attachScreenshot(
          page,
          testInfo,
          shot("TC-MOM113-039 Detail view after Delete failed"),
        );

        await stop();
        await slPage.open();
        await slPage.expectInList(name); // nothing is deleted

        await attachScreenshot(page, testInfo, shot("TC-MOM113-039 List view"));
      });
    },
  );
});
