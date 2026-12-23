// Enter in a picker: only a result of the typed text is picked, and an open list never lets the
// form be submitted. The dictionary answers slowly, so the keys come before the results.

import { expect, test } from "../fixtures";
import { addFilterPill, countSubmits, gotoTable } from "../helpers";

const DICT = /\/api\/db\/tables\/attribute-values\/query\?/;

test.describe("Section 46 — Enter in pickers", () => {
  test("a reference picks what was typed, however slow the search, and submits when closed", async ({
    page,
  }) => {
    let failing = false;
    await page.route(DICT, async (route) => {
      if (!/med/i.test(decodeURIComponent(route.request().url()))) return route.continue();
      if (failing) return route.abort();
      await new Promise((resolve) => setTimeout(resolve, 600));
      return route.continue();
    });
    await page.goto("/forms-demo/value-help");
    await page.waitForLoadState("networkidle");
    const submits = await countSubmits(page);
    const preview = page.getByTestId("value-help-preview");
    const field = page.getByTestId("value-help-form").locator(".as-default-field", {
      has: page.locator(".as-field-label", { hasText: /^Value$/ }),
    });
    const input = field.locator(".as-ref-input");
    const items = page.locator(".as-ref-item");
    await input.click();
    await expect(items).toHaveCount(3);

    // Before the search is sent, while it fails, while it runs.
    failing = true;
    await page.keyboard.type("med");
    await page.keyboard.press("Enter");
    // The failed search has ended: the list says there is nothing.
    await expect(page.locator(".as-ref-status")).toHaveText(/\S/);
    failing = false;
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(preview).not.toContainText('"value": "');
    await expect(input).toHaveValue("med");
    await expect(items).toHaveCount(1);
    await expect(items).toHaveAttribute("data-highlighted", "");
    await page.keyboard.press("Enter");
    await expect(preview).toContainText('"value": "M"');
    await expect(items).toHaveCount(0);
    expect(await submits()).toBe(0);

    await page.keyboard.press("Enter");
    expect(await submits()).toBe(1);
  });

  test("Tab into a filled reference marks its row, or none, and Enter changes nothing", async ({
    page,
  }) => {
    await page.goto("/forms-demo/value-help");
    await page.waitForLoadState("networkidle");
    const submits = await countSubmits(page);
    const preview = page.getByTestId("value-help-preview");
    const field = (label: string) =>
      page.getByTestId("value-help-form").locator(".as-default-field", {
        has: page.locator(".as-field-label", { hasText: new RegExp(`^${label}$`) }),
      });
    const attribute = field("Attribute").locator("select");
    const items = page.locator(".as-ref-item");
    const marked = page.locator(".as-ref-item[data-highlighted]");
    await field("Value").locator(".as-ref-input").click();
    await items.filter({ hasText: "Small" }).click();
    await expect(preview).toContainText('"value": "S"');
    // Not the pick's any more: another pick would write it again.
    await field("Value label").locator("input").fill("my own");

    await attribute.focus();
    await page.keyboard.press("Tab");
    await expect(marked).toContainText("Small");
    // The first one is another row.
    await expect(items.first()).not.toContainText("Small");
    await page.keyboard.press("Enter");
    await expect(items).toHaveCount(0);
    await expect(preview).toContainText('"value": "S"');
    await expect(preview).toContainText('"valueLabel": "my own"');
    expect(await submits()).toBe(0);
    await page.keyboard.press("Enter");
    expect(await submits()).toBe(1);

    // The colours have no such value.
    await attribute.selectOption("color");
    await attribute.focus();
    await page.keyboard.press("Tab");
    await expect(items).toHaveCount(4);
    await expect(marked).toHaveCount(0);
    await page.keyboard.press("Enter");
    await expect(items).toHaveCount(4);
    await expect(preview).toContainText('"value": "S"');
    expect(await submits()).toBe(1);
    await page.keyboard.press("ArrowDown");
    await expect(items.first()).toHaveAttribute("data-highlighted", "");
    await page.keyboard.press("Enter");
    await expect(preview).not.toContainText('"value": "S"');
  });

  test("a reference cleared in the open list marks no row, and Enter does not write one back", async ({
    page,
  }) => {
    await page.goto("/forms-demo/value-help");
    await page.waitForLoadState("networkidle");
    const submits = await countSubmits(page);
    const preview = page.getByTestId("value-help-preview");
    const field = page.getByTestId("value-help-form").locator(".as-default-field", {
      has: page.locator(".as-field-label", { hasText: /^Value$/ }),
    });
    const input = field.locator(".as-ref-input");
    const items = page.locator(".as-ref-item");
    const marked = page.locator(".as-ref-item[data-highlighted]");
    await input.click();
    // The first row: the one a list marks by itself.
    await items.first().click();
    await expect(items).toHaveCount(0);
    await expect(preview).toContainText('"value": "');
    // Once as it opened, once with the mark on the row the user went to.
    for (const key of ["", "Home"]) {
      await input.click();
      await expect(marked).toHaveCount(1);
      if (key) await page.keyboard.press(key);
      await field.getByRole("button", { name: "Clear Value" }).click();
      await expect(preview).not.toContainText('"value": "');
      await expect(items).toHaveCount(3);
      await expect(marked).toHaveCount(0);
      await expect(input).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(items).toHaveCount(3);
      await expect(preview).not.toContainText('"value": "');
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await expect(preview).toContainText('"value": "');
      await expect(items).toHaveCount(0);
    }
    expect(await submits()).toBe(0);
  });

  test("a multiselect without a match does not submit", async ({ page }) => {
    await page.goto("/forms-demo/array-showcase");
    await page.waitForLoadState("networkidle");
    const submits = await countSubmits(page);
    const input = page
      .getByTestId("array-showcase-form")
      .locator(".as-multi-select-field", { hasText: "Topics" })
      .locator(".as-multi-select-input");
    await input.click();
    await page.keyboard.type("zzz");
    await expect(page.locator(".as-multi-select-item")).toHaveCount(0);
    await page.keyboard.press("Enter");
    expect(await submits()).toBe(0);
    await page.keyboard.press("Escape");
    await expect(page.locator(".as-multi-select-content")).toHaveCount(0);
    await page.keyboard.press("Enter");
    expect(await submits()).toBe(1);
  });

  test("a filter field takes the typed text until the values for it are there", async ({
    page,
  }) => {
    await gotoTable(page, "customers");
    const field = await addFilterPill(page, "City");
    const options = page.locator(".as-filter-field-dropdown [role=option]");
    const chips = field.locator(".as-filter-field-chip");
    await field.locator(".as-filter-field-search").click();
    await expect(options.filter({ hasText: "Berlin" })).toHaveCount(1);
    await page.keyboard.type("bon");
    await page.keyboard.press("Enter");
    await expect(chips).toHaveText([/bon/]);
    await page.keyboard.type("bon");
    await expect(options).toHaveText(["Bonn"]);
    await page.keyboard.press("Enter");
    await expect(chips).toHaveText(["Bonn", /bon/]);
  });
});
