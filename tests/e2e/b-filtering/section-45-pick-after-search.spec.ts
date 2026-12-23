// Section 45: values picked one after the other from what one search found. Read-only: filters are
// client state.

import { type Page, expect, test } from "../fixtures";
import { addFilterPill, gotoTable } from "../helpers";

const CASES = [
  // Values the server searches.
  { table: "customers", label: "City", text: "bo", found: ["Bonn", "Boston"], next: "Berlin" },
  // An enum, searched in the page.
  {
    table: "orders",
    label: "Status",
    text: "ing",
    found: ["pending", "processing"],
    next: "shipped",
  },
];
/** Longer than a search waits for more typing. */
const SEARCH_WAIT = 800;

for (const { table, label, text, found, next } of CASES) {
  const open = async (page: Page) => {
    await gotoTable(page, table);
    const field = await addFilterPill(page, label);
    const input = field.locator(".as-filter-field-search");
    const options = page.locator(".as-filter-field-dropdown [role=option]");
    await input.click();
    await expect(options.filter({ hasText: next })).toHaveCount(1);
    await input.pressSequentially(text);
    await expect(options).toHaveText(found);
    return { input, options, chips: field.locator(".as-filter-field-chip") };
  };

  test(`45.1 ${label}: a click picks the value it is on, also after another pick`, async ({
    page,
  }) => {
    const { input, options, chips } = await open(page);
    await options.nth(1).click();
    await expect(chips).toHaveText([found[1]!]);
    await expect(input).toHaveValue("");
    await expect(input).toBeFocused();
    await page.waitForTimeout(SEARCH_WAIT);
    await expect(options).toHaveText(found);
    await options.nth(0).click();
    await expect(chips).toHaveText([found[1]!, found[0]!]);
    // The next word is searched for alone.
    await input.pressSequentially(next.slice(0, 3));
    await expect(options).toHaveText([next]);
  });

  test(`45.2 ${label}: Enter picks the marked value and takes it out again`, async ({ page }) => {
    const { input, options, chips } = await open(page);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(chips).toHaveText([found[1]!]);
    await expect(input).toHaveValue("");
    await page.waitForTimeout(SEARCH_WAIT);
    await expect(options).toHaveText(found);
    await page.keyboard.press("Enter");
    await expect(chips).toHaveCount(0);
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await expect(chips).toHaveText([found[0]!]);
  });

  test(`45.3 ${label}: opened again after a pick, the list has every value`, async ({ page }) => {
    const { input, options } = await open(page);
    await options.nth(1).click();
    await page.keyboard.press("Escape");
    await expect(options).toHaveCount(0);
    await input.click();
    await expect(options.filter({ hasText: next })).toHaveCount(1);
  });
}
