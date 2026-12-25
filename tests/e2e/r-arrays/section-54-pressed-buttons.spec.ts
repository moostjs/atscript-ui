// Section 54 — A press keeps its click when it takes the focus from a field.
//
// The message of the field left shows above the button that is pressed. Shown while the mouse is
// down, it moves the button from under the pointer, and the browser fires no click.

import { expect, test, type Locator, type Page } from "../fixtures";

/** A click of a hand: the button is down for a while, in the middle of `button`. */
async function press(page: Page, button: Locator): Promise<void> {
  await button.scrollIntoViewIfNeeded();
  const box = (await button.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(90);
  await page.mouse.up();
}

test.describe("Section 54 — buttons pressed while a field has the focus", () => {
  test("each press on Add adds a row, and the field left shows its message", async ({ page }) => {
    await page.goto("/forms-demo/array-showcase");
    await page.waitForLoadState("networkidle");
    const form = page.getByTestId("array-showcase-form");
    await form.locator(".as-submit-btn").click();
    const phones = form.locator(
      'details:has(> summary .as-collapsible-title:text-is("Phone numbers"))',
    );
    const rows = phones.getByLabel(/^Label$/);
    const errors = phones.locator(".as-error-slot[role=alert]");
    const add = phones.locator(".as-array-add-btn");
    await expect(add).toBeVisible();

    for (let row = 1; row <= 4; row++) {
      await press(page, add);
      await expect(rows).toHaveCount(row);
      await expect(rows.nth(row - 1)).toBeFocused();
      await expect(errors).toHaveCount(row - 1);
    }
  });

  test("Save gets its click, with the text typed last", async ({ page }) => {
    await page.goto("/forms-demo/array-showcase");
    await page.waitForLoadState("networkidle");
    const form = page.getByTestId("array-showcase-form");
    await form.locator(".as-submit-btn").click();
    const phones = form.locator(
      'details:has(> summary .as-collapsible-title:text-is("Phone numbers"))',
    );
    await press(page, phones.locator(".as-array-add-btn"));
    const errors = phones.locator(".as-error-slot[role=alert]");
    await page.keyboard.type("Mobile");
    await expect(errors).toHaveCount(0);
    await press(page, form.locator(".as-submit-btn"));
    await expect(errors).toHaveText(["Number is required"]);
  });
});
