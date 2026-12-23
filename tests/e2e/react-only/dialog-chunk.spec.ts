// The code of a dialog is loaded when it opens first. When that fails the page stays.

import { expect, test } from "../fixtures";
import { configDialog, gotoTable, openRowActionsMenu, clickRowMenuItem } from "../helpers";

test("the table stays when the code of its settings cannot be loaded, and works on", async ({
  page,
}) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await gotoTable(page, "products");
  let blocked = 0;
  await page.route(/as-config-dialog/, (route) => {
    blocked++;
    return route.abort();
  });
  const rows = page.locator("table[data-as-main-table] tbody tr[id]");
  const count = await rows.count();
  for (let i = 0; i < 2; i++) {
    const told = page.waitForEvent("console", (message) => message.type() === "error");
    await page.getByTitle("Columns", { exact: true }).click();
    await told;
    await expect(configDialog(page)).toHaveCount(0);
    await expect(rows).toHaveCount(count);
  }
  expect(blocked).toBeGreaterThan(0);
  // The question before an action needs no request.
  await page.route(/\.m?js/, (route) => route.abort());
  await clickRowMenuItem(await openRowActionsMenu(page, rows.first()), "Delete");
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.keyboard.press("Escape");
  expect(errors).toEqual([]);
});
