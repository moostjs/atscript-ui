// Section 42: what a dialog leaves behind: the focus, and the second click of a double click.

import { expect, test } from "../fixtures";
import {
  awaitActionFormReady,
  clickRowMenuItem,
  gotoTable,
  openRowActionsMenu,
  resetSeed,
  selectRowByIndex,
  toggleSelectMode,
} from "../helpers";

test.describe.configure({ mode: "serial" });
test.beforeAll(resetSeed);
// Two products are deleted here; other files on this worker count them.
test.afterAll(resetSeed);

const MORE = ".as-row-actions-more";

test("42.1 the button of a row's menu has the focus after its confirm dialog and its form", async ({
  page,
}) => {
  await gotoTable(page, "users");
  const row = page.locator("table[data-as-main-table] tbody tr[id]").first();
  await clickRowMenuItem(await openRowActionsMenu(page, row), "Delete");
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(row.locator(MORE)).toBeFocused();
  // By keyboard, too.
  await page.keyboard.press("Enter");
  await page.locator(".as-row-actions-menu-item").filter({ hasText: "Suspend" }).focus();
  await page.keyboard.press("Enter");
  await awaitActionFormReady(page);
  await page.keyboard.press("Escape");
  await expect(page.locator(".as-action-form-content")).toHaveCount(0);
  await expect(row.locator(MORE)).toBeFocused();
  await expect(page.locator(".as-row-actions-menu")).toHaveCount(0);
});

test("42.2 the button of the toolbar's menu has the focus after the form of an action", async ({
  page,
}) => {
  await gotoTable(page, "users");
  await toggleSelectMode(page);
  await selectRowByIndex(page.locator("table[data-as-main-table]"), 1);
  const more = page.locator(".as-table-actions-more");
  await more.click();
  await page.locator(".as-table-actions-menu-item").filter({ hasText: "Suspend" }).click();
  await awaitActionFormReady(page);
  await page.locator(".as-action-form-cancel").click();
  await expect(more).toBeFocused();
});

test("42.3 a double click on Delete does not open the row under the dialog", async ({ page }) => {
  await gotoTable(page, "products");
  const rows = page.locator("table[data-as-main-table] tbody tr[id]");
  await clickRowMenuItem(await openRowActionsMenu(page, rows.first()), "Delete");
  const deleted = page.waitForRequest((request) => request.method() === "DELETE");
  await page.locator(".as-confirm-dialog-confirm").dblclick();
  await deleted;
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/products(\?|$)/);
  // A double click on a row still opens it.
  await rows.nth(1).locator("td").nth(1).dblclick();
  await expect(page).toHaveURL(/\/products\/.+\/edit/);
});

test("42.4 the rows have the focus after the last of them is deleted", async ({ page }) => {
  await gotoTable(page, "products?sku=SKU-00031", { apiPath: "products" });
  const rows = page.locator("table[data-as-main-table] tbody tr[id]");
  await expect(rows).toHaveCount(1);
  await rows.first().locator(MORE).focus();
  await page.keyboard.press("Enter");
  await page.locator(".as-row-actions-menu-item").filter({ hasText: "Delete" }).focus();
  await page.keyboard.press("Enter");
  await page.locator(".as-confirm-dialog-confirm").focus();
  await page.keyboard.press("Enter");
  await expect(rows).toHaveCount(0);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(page.locator("table[data-as-main-table] tbody")).toBeFocused();
});

// WHY: the table read its rows again as for a new filter: a failure took them all away and showed
// an error, although the action had worked.
test("42.5 the rows stay when they cannot be read again after an action", async ({ page }) => {
  await gotoTable(page, "products");
  const rows = page.locator("table[data-as-main-table] tbody tr[id]");
  const count = await rows.count();
  const first = await rows.first().getAttribute("id");
  const second = await rows.nth(1).getAttribute("id");
  const remove = async (index: number) => {
    await clickRowMenuItem(await openRowActionsMenu(page, rows.nth(index)), "Delete");
    const deleted = page.waitForResponse((answer) => answer.request().method() === "DELETE");
    const read = page.waitForResponse("**/api/db/tables/products/pages**");
    await page.locator(".as-confirm-dialog-confirm").click();
    expect((await deleted).ok()).toBe(true);
    await read;
  };
  await page.route("**/api/db/tables/products/pages**", (route) =>
    route.fulfill({ status: 503, json: { statusCode: 503, message: "away" } }),
  );
  await remove(0);
  // The demo tells of every failed request in a dialog of its own.
  await page.getByRole("dialog").getByRole("button", { name: "Dismiss" }).click();
  await expect(rows).toHaveCount(count);
  await expect(page.locator(".as-table-error")).toHaveCount(0);

  await page.unroute("**/api/db/tables/products/pages**");
  await remove(1);
  await expect(page.locator(`[id="${first}"], [id="${second}"]`)).toHaveCount(0);
  await expect(rows.first()).toBeVisible();
});
