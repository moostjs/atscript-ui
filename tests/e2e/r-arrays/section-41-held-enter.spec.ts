// Section 41 — a held Enter.
//
// "Add" moves the focus into the new input, where the repeats of the held key landed: each of
// them submitted the form. Only a new press of Enter there submits. `keyboard.down` of a key
// that is down already is a repeat.

import { expect, test, type Page } from "../fixtures";

async function gotoDemo(page: Page, name: string) {
  await page.goto(`/forms-demo/${name}`);
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".as-submit-btn")).toBeVisible();
  await countSubmits(page);
}

async function countSubmits(page: Page) {
  await page.evaluate(() => {
    const counted = window as unknown as { submits: number };
    counted.submits = 0;
    document.addEventListener("submit", () => counted.submits++, true);
  });
}

const submits = (page: Page) =>
  page.evaluate(() => (window as unknown as { submits: number }).submits);

async function hold(page: Page, key: string) {
  for (let i = 0; i < 4; i++) await page.keyboard.down(key);
  await page.keyboard.up(key);
}

const focusedInput = (page: Page) => page.locator("input:focus, textarea:focus");

test.describe("Section 41 — a held Enter", () => {
  test("on Add it adds one row; pressed again in the row it submits", async ({ page }) => {
    await gotoDemo(page, "array-showcase");
    const add = page.getByRole("button", { name: "Add header", exact: true });
    await add.focus();
    await hold(page, "Enter");
    const headers = page.locator("details", { has: add });
    await expect(headers.locator("input")).toHaveCount(1);
    await expect(headers.locator("input")).toBeFocused();
    expect(await submits(page)).toBe(0);
    await page.keyboard.press("Enter");
    expect(await submits(page)).toBe(1);
  });

  test("on the Add of an optional array", async ({ page }) => {
    await gotoDemo(page, "array-showcase");
    await page.getByRole("button", { name: "Add Contacts" }).focus();
    await hold(page, "Enter");
    await expect(page.getByLabel("First name")).toHaveCount(1);
    await expect(page.getByLabel("First name")).toBeFocused();
    expect(await submits(page)).toBe(0);
  });

  test("on the Add of an optional section", async ({ page }) => {
    await gotoDemo(page, "optional-fields");
    await page.getByRole("button", { name: "Add Address" }).focus();
    await hold(page, "Enter");
    await expect(page.getByLabel("Street")).toBeFocused();
    expect(await submits(page)).toBe(0);
  });

  for (const [key, name] of [
    ["Enter", "Enter"],
    [" ", "Space"],
  ] as const) {
    test(`${name} on an unset field shows its input, and neither submits nor types`, async ({
      page,
    }) => {
      await gotoDemo(page, "optional-fields");
      const bio = page.locator(".as-default-field", { hasText: "Bio" }).first();
      for (const field of [page.locator(".as-default-field").first(), bio]) {
        await field.locator(".as-no-data").or(field.locator(".as-no-data-textarea")).focus();
        await hold(page, key);
        await expect(focusedInput(page)).toHaveValue("");
        await expect(field.locator("input:focus, textarea:focus")).toHaveCount(1);
      }
      expect(await submits(page)).toBe(0);
      await page.keyboard.press(key);
      await expect(focusedInput(page)).toHaveValue(key === " " ? " " : "\n");
    });
  }

  test("on a type of an Add with several", async ({ page }) => {
    await gotoDemo(page, "unions");
    const add = page.locator(".as-array-add-btn, .as-object-empty-add");
    const count = await add.count();
    expect(count).toBeGreaterThan(0);
    await add.first().focus();
    await page.keyboard.press("Enter");
    const item = page.locator(".as-dropdown-item").first();
    await item.focus();
    await hold(page, "Enter");
    await expect(focusedInput(page)).toHaveCount(1);
    await expect(page.locator(".as-dropdown-item")).toHaveCount(0);
    expect(await submits(page)).toBe(0);
  });

  // The dialog opened from the list gives the focus back to the field's input.
  test("on a pick in a picker dialog", async ({ page }) => {
    const combobox = page.waitForRequest(/\/api\/db\/tables\/cities\/(query|pages)\?/);
    await page.goto("/forms-demo/value-help");
    await combobox;
    await countSubmits(page);
    const input = page.getByTestId("value-help-dialog-form").getByLabel("City", { exact: true });
    await input.click();
    await input.fill("Leipzig");
    await page.getByRole("button", { name: "See all" }).click();
    const dialog = page.locator(".as-value-help-dialog-content");
    await expect(dialog.locator("tbody tr", { hasText: "Leipzig" })).toHaveCount(1);
    await dialog.locator(".as-filter-value-help-search").press("ArrowDown");
    await page.keyboard.down("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("LEJ");
    await page.keyboard.down("Enter");
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    await expect(page.locator(".as-ref-content")).toHaveCount(0);
    expect(await submits(page)).toBe(0);
  });
});
