// Section 50: the first field of an action's form has the focus.

import { expect, test } from "../fixtures";
import {
  awaitActionFormReady,
  clickRowMenuItem,
  gotoTable,
  openRowActionsMenu,
  userRowByName,
} from "../helpers";
import type { Page } from "@playwright/test";

const openMenu = async (page: Page, user: string) =>
  openRowActionsMenu(page, await userRowByName(page.locator("table[data-as-main-table]"), user));

const openForm = async (page: Page, action: string, user: string) => {
  await clickRowMenuItem(await openMenu(page, user), action);
  await expect(page.locator(".as-action-form-content")).toBeVisible();
};

test("50.1 the first field, also when the form was there at once", async ({ page }) => {
  await gotoTable(page, "users");
  for (let time = 0; time < 2; time++) {
    await openForm(page, "Suspend", "alice");
    await expect(page.locator(".as-action-form-content input[name=reason]")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator(".as-action-form-content")).toHaveCount(0);
  }
});

test("50.2 a picker as the first field stays closed, and a held Enter does nothing", async ({
  page,
}) => {
  await gotoTable(page, "users");
  const menu = await openMenu(page, "eve");
  await menu.locator(".as-row-actions-menu-item").filter({ hasText: "Resend" }).focus();
  await page.keyboard.down("Enter");
  const form = await awaitActionFormReady(page);
  await page.keyboard.down("Enter");
  const field = form.locator(".as-ref-input");
  await expect(field).toBeFocused();
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(form).toBeVisible();
  await expect(page.locator(".as-ref-content")).toHaveCount(0);
  await expect(field).toBeFocused();
  await page.keyboard.type("munich");
  await expect(page.locator(".as-ref-content .as-ref-item").first()).toContainText("Munich");
});

test("50.3 a form that comes later: its first field, or where the user has gone", async ({
  page,
}) => {
  // The dialog may have the focus before its request is here: the promise is there before both.
  let arrive!: () => void;
  let arrival!: Promise<void>;
  const holdForm = () => {
    arrival = new Promise((resolve) => (arrive = resolve));
  };
  await page.route("**/meta/form/**", async (route) => {
    await arrival;
    await route.continue();
  });
  const dialog = page.locator(".as-action-form-content");
  const close = page.locator(".as-action-form-close");
  holdForm();
  await gotoTable(page, "users");
  await openForm(page, "Suspend", "alice");
  await expect(dialog.locator(".as-action-form-status")).toBeVisible();
  await expect(dialog).toBeFocused();
  arrive();
  await expect(dialog.locator("input[name=reason]")).toBeFocused();

  holdForm();
  await gotoTable(page, "users");
  await openForm(page, "Suspend", "alice");
  await expect(dialog).toBeFocused();
  // Not by Tab: Safari does not stop at buttons.
  await close.focus();
  arrive();
  await awaitActionFormReady(page);
  await expect(close).toBeFocused();
});

// WHY: a hidden picker asks nothing, so it was waited for without an end.
test("50.4 a hidden picker before the first field is not waited for", async ({ page }) => {
  await gotoTable(page, "users");
  await openForm(page, "Suspend", "alice");
  const form = page.locator(".as-action-form-content .as-form");
  const picker = form.locator(".as-ref-loading");
  await expect(picker).toHaveCount(1);
  await expect(picker).toBeHidden();
  await expect(form.locator("input[name=reason]")).toBeFocused();
});
