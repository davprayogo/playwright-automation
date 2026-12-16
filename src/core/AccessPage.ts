import { expect, type Locator } from "@playwright/test";
import { BasePage } from "./BasePage";

/**
 * A menu in the burger menu: its group (FSD Section 7.4, the level above the menu, e.g.
 * "Plant Structures") and its path (the Page Object `path`, e.g. "/master-data/plant-structures/area-masters").
 */
export type MenuRef = { readonly group: string; readonly path: string };

/**
 * Authorization checks (FSD Section 8.2 "Action visibility", Section 10.1): is a menu or a
 * button offered to the user of this page. Same for every menu, so it lives in src/core
 * (AUTOMATION_RULES Section 5.3). Use it on the page of the user under test:
 *
 *   const readOnly = new AccessPage(await asUser("readonly"));
 *   await new AreaMastersPage(...).open();          // the menu's own Page Object navigates
 *   await readOnly.expectNewAction(false);
 *
 * Control first: every test checks the same menu / button as a user WITH the action before it
 * checks that it is hidden for a user without it. "Not shown" alone cannot tell a hidden button
 * from a broken locator or a page that has not loaded.
 *
 * Burger menu DOM (from the team's MenuPage, Katalon port; confirmed on MOM-98, 11 Dec 2026):
 *   burger <... id="module-menu">, popper <... id="module-menu-popper">,
 *   group <button id="module-menu-item-{n}"> with the group text, item <a href="{path}">.
 * The menu is not in the page until the burger is clicked, and a group may be closed.
 * Lumina shows the item of the page that is open as aria-disabled="true" (seen 15 Dec 2026, e.g.
 * Production Line Masters while its list is open): see expectMenuShown.
 */
export class AccessPage extends BasePage {
  private burger = () => this.page.getByTestId("module-menu");
  private menuPopper = () => this.page.getByTestId("module-menu-popper");
  private menuGroups = () => this.page.locator('button[id^="module-menu-item-"]');
  private menuGroup = (group: string) =>
    this.menuGroups().filter({ has: this.page.getByText(group, { exact: true }) });
  private menuItem = (path: string): Locator => this.menuPopper().locator(`a[href="${path}"]`);
  /** Items of the group of `path`: same parent route, e.g. "/master-data/plant-structures/". */
  private groupItems = (path: string): Locator =>
    this.menuPopper().locator(`a[href^="${path.slice(0, path.lastIndexOf("/") + 1)}"]`);

  /** The page that is open belongs to this menu: its list ("/x/area-masters") or a record ("/x/area-masters/12"). */
  private isOpenMenu(path: string): boolean {
    const open = new URL(this.page.url()).pathname.replace(/\/+$/, "");
    return open === path || open.startsWith(`${path}/`);
  }

  // ---------- Menu ----------

  /**
   * The burger menu offers (shown) or does not offer a menu. The page must be inside the
   * module of the menu (any page of it the user can open).
   * - shown: the item is visible. It must also be enabled, EXCEPT when the page that is open is
   *   that menu: Lumina disables the item of the current page (you are already there), so there
   *   aria-disabled="true" still means the menu is offered.
   * - not shown: no item at all (FSD 8.2: "Without it, the menu is hidden"). An item that shows
   *   disabled fails: it differs from the FSD (a finding), not a pass. When the user has no menu
   *   in the group, the group itself is missing: that also means not shown.
   * When the group is there, it is opened first and one of its items must show, so "not shown"
   * is not read from a closed group. The menu stays open (evidence screenshot): closeMenu().
   */
  async expectMenuShown(menu: MenuRef, shown: boolean) {
    await this.burger().click();
    await expect(this.menuGroups().first(), "Burger menu did not open: no menu group").toBeVisible();

    const group = this.menuGroup(menu.group);
    const item = this.menuItem(menu.path);
    if (!shown && (await group.count()) === 0) return; // the whole group is not offered

    // Open the group only when it is closed (clicking an open group closes it).
    if (!(await this.groupItems(menu.path).first().isVisible())) await group.click();
    await expect(this.groupItems(menu.path).first(), `Group "${menu.group}" shows no menu`).toBeVisible();

    if (shown) {
      await expect(item, `${menu.path} is not in the burger menu`).toBeVisible();
      if (!this.isOpenMenu(menu.path)) {
        await expect(item, `${menu.path} is in the burger menu but disabled`).not.toHaveAttribute("aria-disabled", "true");
      }
    } else {
      await expect(item, `${menu.path} is in the burger menu (shown or disabled); FSD 8.2: hidden without Read`).toHaveCount(0);
    }
  }

  /** Close the burger menu when it is open. */
  async closeMenu() {
    if (await this.menuPopper().isVisible()) await this.burger().click();
  }

  // ---------- Buttons (Section 8.2) ----------
  // Same locators as the BasePage actions: button-create, btn-detail-edit, record-action-btn-*.

  /** New on the list (Create action). The list must be open. */
  async expectNewAction(shown: boolean) {
    const button = this.page.getByTestId("button-create");
    if (shown) await expect(button).toBeVisible();
    else await expect(button).toBeHidden();
  }

  /**
   * Delete on the list (Delete action): More → Delete. The list must be open.
   * shown: ticks the row whose `column` is `value` first (Delete acts on ticked rows).
   * hidden: no tick (a user without Delete may have no row checkbox). If Lumina offers Delete
   * only once a row is ticked, a hidden check without a tick proves less: the test says so in
   * a "partial" annotation (LIST_DELETE_PARTIAL).
   */
  async expectListDeleteAction(shown: boolean, column: string, value: string) {
    if (shown) await this.selectRowsByColumn(column, [value]);
    await this.expectMoreOffersDelete(this.page.getByTestId("record-action-btn-more"), shown);
  }

  /** Import on the list (Import action, MOM-0029): im-btn-open-import, same locator as BasePage.openImport. The list must be open. */
  async expectImportAction(shown: boolean) {
    const button = this.importButton();
    if (shown) await expect(button).toBeVisible();
    else await expect(button).toBeHidden();
  }

  /** Edit on the record page (Update action). The record page must be open. */
  async expectEditAction(shown: boolean) {
    const button = this.page.getByTestId("btn-detail-edit");
    if (shown) await expect(button).toBeVisible();
    else await expect(button).toBeHidden();
  }

  /** Delete on the record page (Delete action): More → Delete. The record page must be open. */
  async expectDetailDeleteAction(shown: boolean) {
    await this.expectMoreOffersDelete(this.page.getByTestId("btn-detail-more"), shown);
  }

  /** A More menu offers Delete (shown) or does not. No More button at all = no Delete. Closes the menu. */
  private async expectMoreOffersDelete(more: Locator, shown: boolean) {
    const deleteItem = this.page.getByTestId("record-action-btn-delete");
    if (shown) {
      await more.click();
      await expect(deleteItem).toBeVisible();
    } else {
      if (!(await more.isVisible())) return; // no More button: Delete cannot be reached
      await more.click();
      // Let the menu render its items first, so "hidden" is not read before the menu opens.
      // Bounded wait; a menu without any item is a valid result, so a timeout is not an error.
      await this.page
        .getByRole("menuitem")
        .first()
        .waitFor({ state: "visible", timeout: 3000 })
        .catch(() => undefined);
      await expect(deleteItem).toBeHidden();
    }
    await this.page.keyboard.press("Escape");
  }
}

/** Annotation text for a test that checks the list Delete as hidden (see expectListDeleteAction). */
export const LIST_DELETE_PARTIAL =
  "List Delete hidden: checked without a ticked row (a user without Delete may have no row checkbox). " +
  "If Lumina offers Delete only once a row is ticked, check this step manually.";