// Section 6: what a page has behind `#` in its address stays when the table writes its own part.

import { expect, test } from "../fixtures";
import { commitPillInput, gotoTable, pillByLabel } from "../helpers";

test("6 a filter changes the address, and the `#…` is still there, after a reload too", async ({
  page,
}) => {
  await gotoTable(page, "payments#notes", { apiPath: "payments" });
  await commitPillInput(pillByLabel(page, "Currency"), "=EUR");
  await expect(page).toHaveURL(/\?.*currency=EUR.*#notes$/u);
  await page.reload();
  await expect(page).toHaveURL(/currency=EUR.*#notes$/u);
  await expect(pillByLabel(page, "Currency").locator(".as-filter-field-chip")).toHaveCount(1);
});
