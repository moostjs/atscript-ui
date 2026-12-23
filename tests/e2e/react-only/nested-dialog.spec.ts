// The filter dialog of a column with a dictionary shows the dictionary as a table, which has
// filter dialogs of its own. A key pressed in the upper dialog is none for the one below.

import { expect, test } from "../fixtures";
import { addFilterPill, gotoTable } from "../helpers";

test("Ctrl with a digit switches the tab of the upper dialog alone", async ({ page }) => {
  await gotoTable(page, "products");
  const pill = await addFilterPill(page, "Color");
  await pill.locator(".as-filter-field-search").focus();
  await page.keyboard.press("F4");
  const dialogs = page.locator(".as-filter-dialog-content");
  const lower = dialogs.first();
  const lowerTab = lower.locator("[role=tab][aria-selected=true]").first();
  await expect(lowerTab).toContainText("Values");
  // A filter field of the dictionary, in the dialog.
  await lower.locator(".as-filter-field-search").first().focus();
  await page.keyboard.press("F4");
  await expect(dialogs).toHaveCount(2);
  const input = dialogs.nth(1).locator("input.as-filter-input");
  await input.fill("bl");
  await page.keyboard.press("Control+2");
  await page.keyboard.press("Meta+2");
  await expect(input).toHaveValue("bl");
  await dialogs.nth(1).getByRole("button", { name: "Apply" }).click();
  await expect(dialogs).toHaveCount(1);
  await expect(lowerTab).toContainText("Values");
  await expect(lower.locator("table.as-table tbody tr:has(td)")).toHaveCount(2);
  await page.keyboard.press("Control+2");
  await expect(lowerTab).toContainText("Conditions");
});
