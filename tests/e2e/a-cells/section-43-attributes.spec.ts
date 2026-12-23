// Section 43: no object, and no value of a prop, ends up as an attribute in the page.

import { type Page, expect, test } from "../fixtures";
import { gotoTable } from "../helpers";

const objects = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("*")].flatMap((el) =>
      [...el.attributes]
        .filter(({ value }) => /\[object |=>|function/.test(value))
        .map(({ name, value }) => `${el.tagName} .${el.className} ${name}="${value.slice(0, 40)}"`),
    ),
  );

for (const table of ["users", "products", "orders", "tasks", "orders-filters", "audit_log"]) {
  test(`43 /${table}`, async ({ page }) => {
    await gotoTable(page, table, table === "orders-filters" ? { apiPath: "orders" } : {});
    await expect(page.locator("table[data-as-main-table] tbody tr[id]").first()).toBeVisible();
    expect(await objects(page)).toEqual([]);
    for (const title of ["Columns", "Filters", "Sorters"]) {
      const button = page.getByTitle(title, { exact: true });
      if ((await button.count()) === 0) continue;
      await button.click();
      await expect(page.locator(".as-config-dialog-content")).toBeVisible();
      expect(await objects(page)).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(page.locator(".as-config-dialog-content")).toHaveCount(0);
    }
    const f4 = page.locator(".as-filter-field-f4");
    if ((await f4.count()) === 0) return;
    await f4.first().click();
    await expect(page.locator(".as-filter-dialog-content")).toBeVisible();
    await page.waitForTimeout(300);
    expect(await objects(page)).toEqual([]);
  });
}
