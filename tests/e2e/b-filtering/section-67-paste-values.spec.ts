// Section 67 — Many values pasted into a filter: cells of a spreadsheet, or a list.

import { type Locator, type Page, expect, test } from "../fixtures";

import { addFilterPill, expectNoPages, expectSinglePages, gotoTable, pasteText } from "../helpers";

const sku = (i: number) => `SKU-${String(i).padStart(5, "0")}`;
const skus = (count: number) => Array.from({ length: count }, (_, i) => sku(i + 1));

/** The filter field with its message. */
async function field(page: Page, label: string) {
  const pill = await addFilterPill(page, label);
  const box = page.locator(".as-filter-field-box").filter({ has: pill });
  return {
    pill,
    box,
    input: pill.locator(".as-filter-field-search"),
    chips: pill.locator(".as-filter-field-chip"),
    said: box.getByRole("status").first(),
    note: (text: string) => box.getByRole("button", { name: text, exact: true }),
  };
}
const pagesOf = (page: Page, action: () => Promise<void>) =>
  expectSinglePages(page, action, { table: "products" });
const rows = (page: Page): Locator => page.locator("table[data-as-main-table] tbody tr:has(td)");
/** The query as it was sent, without the quotes around its values. */
const queryOf = (url: string) => decodeURIComponent(url).replaceAll("'", "");
const press = (page: Page, keys: string) => page.keyboard.press(keys);

test.describe("Section 67.1 — Cells and lists", () => {
  for (const [name, text] of [
    ["a row", `${sku(1)}\t${sku(2)}\t${sku(3)}\n`],
    ["a column", `${sku(1)}\r\n${sku(2)}\r\n${sku(3)}\r\n`],
    ["a block", `${sku(1)}\t${sku(2)}\r\n${sku(3)}\t\r\n`],
    ["semicolons", `${sku(1)}; ${sku(2)}; ${sku(3)}`],
  ]) {
    test(`Text column: ${name} is three values, asked for once`, async ({ page }) => {
      await gotoTable(page, "products");
      const { input, chips, said } = await field(page, "SKU");
      const { url } = await pagesOf(page, () => pasteText(input, text!));
      expect(queryOf(url)).toContain(`sku{${skus(3).join(",")}}`);
      await expect(chips).toContainText(skus(3));
      await expect(said).toHaveText("3 values added");
      await expect(input).toBeFocused();
      await expect(rows(page)).toHaveCount(3);
    });
  }

  for (const [name, text] of [
    ["a row", "1\t2\t3\n"],
    ["a column", "1\r\n2\r\n3\r\n"],
    ["commas", "1, 2, 3"],
    ["spaces", "1 2 3"],
  ]) {
    test(`Number column: ${name} is three values, asked for once`, async ({ page }) => {
      await gotoTable(page, "products");
      const { input, chips, said } = await field(page, "Price");
      const { url } = await pagesOf(page, () => pasteText(input, text!));
      expect(queryOf(url)).toContain("price{1,2,3}");
      await expect(chips).toHaveCount(3);
      await expect(said).toHaveText("3 values added");
    });
  }

  test("One value is pasted as text, with its comma and its space", async ({ page }) => {
    await gotoTable(page, "products");
    const { input, chips, said } = await field(page, "SKU");
    await expectNoPages(page, () => pasteText(input, "New York, NY\n"), { table: "products" });
    await expect(input).toHaveValue("New York, NY");
    await expect(chips).toHaveCount(0);
    await expect(said).toHaveText("");
  });
});

test.describe("Section 67.2 — What does not fit, and the undo", () => {
  test("The rest stays in the input, and Enter reads it again", async ({ page }) => {
    await gotoTable(page, "products");
    const { input, chips, said, note } = await field(page, "Price");
    await pasteText(input, "1\n2x\n3\n");
    await expect(chips).toHaveCount(2);
    await expect(input).toHaveValue("2x");
    await expect(said).toHaveText("2 values added. 1 does not fit: 2x");
    await press(page, "Backspace");
    await press(page, "Enter");
    await expect(chips).toHaveCount(3);
    await expect(input).toHaveValue("");
    await expect(said).toHaveText("3 values added");
    await note("Undo").click();
    await expect(chips).toHaveCount(0);
    await expect(input).toBeFocused();
    await expect(said).toHaveText("");
  });

  test("Ctrl+Z right after the paste, and one value instead", async ({ page }) => {
    await gotoTable(page, "products");
    const { input, chips, note } = await field(page, "SKU");
    await pasteText(input, "a; b");
    await expect(chips).toHaveCount(2);
    await press(page, "ControlOrMeta+Z");
    await expect(chips).toHaveCount(0);
    await pasteText(input, "a; b");
    await note("Use as one value").click();
    await expect(chips).toHaveCount(1);
    await expect(chips).toContainText("a; b");
  });

  test("Codes are looked up in the dictionary of a reference", async ({ page }) => {
    await gotoTable(page, "products");
    const { input, chips, said } = await field(page, "Category");
    await pasteText(input, "1\n2\n999\n");
    await expect(said).toHaveText("2 values added. 1 is not in the list: 999");
    await expect(chips).toHaveCount(2);
    await expect(input).toHaveValue("999");
    await expect(page.locator(".as-filter-field-dropdown")).toHaveCount(0);
    // Nor does the list cover the message when nothing fits.
    await input.fill("");
    await expect(page.locator(".as-filter-field-dropdown")).toBeVisible();
    await pasteText(input, "x\ny\n");
    await expect(said).toHaveText("2 do not fit: x, y");
    await expect(page.locator(".as-filter-field-dropdown")).toHaveCount(0);
  });

  // WHY: in React the list opened with the focus that comes back, and covered the message.
  test("Undo leaves the list closed, a click on the input opens it", async ({ page }) => {
    await gotoTable(page, "products");
    const { input, chips, said, note } = await field(page, "Category");
    const list = page.locator(".as-filter-field-dropdown");
    await pasteText(input, "1\n2\n");
    await expect(said).toHaveText("2 values added");
    await note("Undo").click();
    await expect(chips).toHaveCount(0);
    await expect(input).toBeFocused();
    // It opened with a frame's delay.
    await page.waitForTimeout(300);
    await expect(list).toHaveCount(0);
    await input.click();
    await expect(list).toBeVisible();
  });
});

test.describe("Section 67.3 — Many values", () => {
  test("Are one chip, which opens the list of them", async ({ page }) => {
    await gotoTable(page, "products");
    const { input, chips, pill } = await field(page, "SKU");
    await pagesOf(page, () => pasteText(input, skus(30).join("\n")));
    await expect(chips).toContainText(["30 values"]);
    await pill.getByRole("button", { name: "30 values", exact: true }).click();
    const dialog = page.locator(".as-filter-dialog-content");
    const conditions = dialog.locator(".as-filter-condition-row");
    await expect(conditions).toHaveCount(20);
    await dialog.getByRole("button", { name: "Show 10 more" }).click();
    await expect(conditions).toHaveCount(30);
    await conditions.first().getByRole("button").click();
    await pagesOf(page, () => dialog.locator(".as-filter-btn-apply").click());
    await expect(chips).toContainText(["29 values"]);
    await chips.locator(".as-filter-field-chip-remove").click();
    await expect(chips).toHaveCount(0);
  });

  test("Too long for the address: a note, and the table keeps the filter", async ({ page }) => {
    await gotoTable(page, "products");
    const { input, chips, box } = await field(page, "SKU");
    await pagesOf(page, () => pasteText(input, skus(700).join("\n")));
    await expect(chips).toContainText(["700 values"]);
    await expect(box).toContainText("Too long for the link.");
    expect(page.url()).not.toContain("SKU-00001");
    await expect(page.locator(".as-table-error")).toHaveCount(0);
    await expect(rows(page).first()).toBeVisible();
  });

  // WHY: 2,000 values fit into no address, and were refused although this server reads by POST.
  test("Too long for an address: they go to the server in the body of a request", async ({
    page,
  }) => {
    await gotoTable(page, "products");
    const { input, chips, said } = await field(page, "SKU");
    const { method, url } = await pagesOf(page, () => pasteText(input, skus(5000).join("\n")));
    expect([method, new URL(url).search]).toEqual(["POST", ""]);
    await expect(said).toHaveText("5,000 values added");
    await expect(chips).toContainText(["5,000 values"]);
    await expect(page.locator(".as-table-error")).toHaveCount(0);
    await expect(rows(page).first()).toBeVisible();
    // The page's own column has at most 5,000.
    await expectNoPages(page, () => pasteText(input, "x-1\nx-2"), { table: "products" });
    await expect(said).toHaveText("2 values are too many. A filter takes 5,000.");
  });

  test("A server that reads by address alone: refused, and the text stays", async ({ page }) => {
    await page.route(/\/products\/meta/u, async (route) => {
      const response = await route.fetch();
      const { readsByPost: _, ...json } = await response.json();
      await route.fulfill({ response, json });
    });
    await gotoTable(page, "products");
    const { input, chips, said } = await field(page, "SKU");
    await expectNoPages(page, () => pasteText(input, skus(2000).join("\n")), {
      table: "products",
    });
    await expect(said).toHaveText("2,000 values are too long for one request. Paste fewer.");
    await expect(chips).toHaveCount(0);
    await expect(input).toHaveValue(new RegExp(`^${sku(1)}; ${sku(2)}; `));
  });
});

test("Section 67.4 — The dialog: a row per value, and all except these", async ({ page }) => {
  await gotoTable(page, "products");
  const { input, chips } = await field(page, "Price");
  await input.press("F4");
  const dialog = page.locator(".as-filter-dialog-content");
  const conditions = dialog.locator(".as-filter-condition-row");
  await pasteText(conditions.first().locator("input"), "1\t2\t3\n");
  await expect(conditions).toHaveCount(3);
  await expect(dialog.getByRole("status")).toHaveText("3 values added");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(chips).toHaveCount(0);

  await input.press("F4");
  await conditions.first().locator("select").selectOption("ne");
  await pasteText(conditions.first().locator("input"), "7 8");
  await expect(conditions).toHaveCount(2);
  const { url } = await pagesOf(page, () => dialog.locator(".as-filter-btn-apply").click());
  expect(queryOf(url)).toContain("price!{7,8}");
  await expect(rows(page).first()).toBeVisible();
});
