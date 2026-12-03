// Section 5 — a code shows its dictionary's label (0.1.207).
//
// Demo wiring: `CategoriesTable.name` carries `@ui.dict.label`; `ProductsTable.categoryId`
// is a plain `@db.rel.FK` to it (no relation property, no copied text). Seed: product i
// has category ((i - 1) % 5) + 1 — 1 Electronics, 2 Laptops, 3 Phones, 4 Books, 5 Fiction.
// The products table shows the label in its Category cells, read by key from the
// categories controller in one batched request; its Category filter keeps filtering by
// the code while its chip shows the label; the product edit form's reference field shows
// it while not focused.

import { expect, test, type Page } from "../fixtures";
import { columnCellIndex, gotoTable, pillByLabel, pickPillEnumValue } from "../helpers";

const LOOKUP = /\/api\/db\/tables\/categories\/query\?/;

/** Category-lookup requests the page sends from now on. */
function recordLookups(page: Page): string[] {
  const seen: string[] = [];
  page.on("request", (r) => {
    if (LOOKUP.test(r.url())) seen.push(decodeURIComponent(r.url()));
  });
  return seen;
}

test.describe("Section 5 — dictionary labels", () => {
  test("the Category cells show the category's label — one batched read for the page", async ({
    page,
  }) => {
    const lookups = recordLookups(page);
    await gotoTable(page, "products");
    const table = page.locator("table[data-as-main-table]");
    const idx = await columnCellIndex(table, "categoryId");
    const cell = (row: number) => table.locator("tbody tr").nth(row).locator("td").nth(idx);

    await expect(cell(0)).toHaveText("Electronics (1)");
    await expect(cell(1)).toHaveText("Laptops (2)");
    await expect(cell(4)).toHaveText("Fiction (5)");

    // one request for every code on the page: the key `$in` the codes, the key and the label,
    // bounded by `$limit` (twice the codes) whatever the service's default
    expect(lookups).toHaveLength(1);
    expect(lookups[0]).toMatch(/\/query\?id\{1,2,3,4,5\}&\$select=id,name&\$limit=10$/);
  });

  test("the Category filter chip shows the label; the query filters by the code", async ({
    page,
  }) => {
    await gotoTable(page, "products");
    const pill = pillByLabel(page, "Category");
    const filtered = page.waitForRequest(
      (r) =>
        /\/api\/db\/tables\/products\/pages/.test(r.url()) &&
        /categoryId=2(&|$)/.test(decodeURIComponent(r.url())),
    );
    await pickPillEnumValue(page, pill, "Laptops");
    await expect(pill.locator(".as-filter-field-chip")).toHaveText(/^Laptops \(2\)/);
    const url = decodeURIComponent((await filtered).url());
    expect(url).not.toContain("Laptops");
  });

  test("the edit form's reference field shows the label while not focused", async ({ page }) => {
    await page.goto("/products/SKU-00002/edit");
    await expect(page.getByText("Loading…", { exact: true })).toHaveCount(0);
    const field = page.locator(".as-default-field", {
      has: page.locator(".as-field-label", { hasText: /^Category/ }),
    });
    const input = field.locator(".as-ref-input");
    await expect(input).toHaveValue("Laptops (2)");
    // focused, the code alone, to search from
    await input.focus();
    await expect(input).toHaveValue("2");
  });
});
