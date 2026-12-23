// Section 41: the keys of a filter field with a dropdown. Read-only: filters are client state.

import { type Page, expect, test } from "../fixtures";
import { addFilterPill, commitPillInput, gotoTable, pillByLabel } from "../helpers";

const DROPDOWN = ".as-filter-field-dropdown";
const chips = (page: Page, label: string) =>
  pillByLabel(page, label).locator(".as-filter-field-chip");
const inPopover = (page: Page) =>
  page.evaluate(() => !!document.activeElement?.closest(".as-filters-overflow"));

test("41.1 a typed condition leaves nothing in the input of a field with a dropdown", async ({
  page,
}) => {
  await gotoTable(page, "users");
  const field = await addFilterPill(page, "Status");
  const input = field.locator(".as-filter-field-search");
  const options = page.locator(`${DROPDOWN} [role=option]`);
  await input.click();
  await expect(options.first()).toBeVisible();
  const count = await options.count();
  await commitPillInput(field, "!=active");
  await expect(chips(page, "Status")).toHaveCount(1);
  await expect(input).toHaveValue("");
  // The dropdown lists all values again.
  await expect(options).toHaveCount(count);
  await commitPillInput(field, "!=invited");
  await expect(chips(page, "Status")).toHaveText([/active/i, /invited/i]);
});

test("41.2 the input names an option only while it is in the page", async ({ page }) => {
  await gotoTable(page, "users");
  const input = (await addFilterPill(page, "Status")).locator(".as-filter-field-search");
  const named = () =>
    input.evaluate((el) => {
      const id = el.getAttribute("aria-activedescendant");
      return id === null ? "none" : document.getElementById(id) ? "there" : "missing";
    });
  await input.click();
  await expect.poll(named).toBe("there");
  await input.fill("no such value");
  await expect(page.locator(DROPDOWN).locator("[role=option]")).toHaveCount(0);
  await expect.poll(named).toBe("none");
  await input.fill("");
  await expect.poll(named).toBe("there");
  await page.keyboard.press("Escape");
  await expect(page.locator(DROPDOWN)).toHaveCount(0);
  await expect.poll(named).toBe("none");
});

test("41.3 Shift+Tab and Tab with an open dropdown stay in the popover around the field", async ({
  page,
}) => {
  await gotoTable(page, "orders-filters", { apiPath: "orders" });
  await page.locator(".demo-more-filters").click();
  const popover = page.locator(".as-filters-overflow");
  // Its first control, with the dropdown open.
  await expect(popover.locator("input").first()).toBeFocused();
  await expect(page.locator(DROPDOWN)).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator(DROPDOWN)).toHaveCount(0);
  await expect(popover.locator("input").last()).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(popover.locator("input").first()).toBeFocused();
  expect(await inPopover(page)).toBe(true);
});
