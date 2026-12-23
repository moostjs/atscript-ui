// Numbers as a user types them, with the browser's own selection and its own check of a form.

import { expect, test } from "../fixtures";
import { countSubmits } from "../helpers";

test.describe("Section 48 — typing numbers", () => {
  test("a negative amount typed over the selected one replaces it", async ({ page }) => {
    await page.goto("/forms-demo/measurements");
    await page.waitForLoadState("networkidle");
    const preview = page.getByTestId("measurements-preview");
    const integer = page
      .locator(".as-default-field", { hasText: "Simple fee" })
      .locator(".as-decimal-integer");
    const type = async (text: string) => {
      await integer.focus();
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type(text);
    };
    await type("1234.56");
    await expect(preview).toContainText('"simpleFee": "1234.56"');
    await type("-5.5");
    await expect(preview).toContainText('"simpleFee": "-5.50"');
    await type("-7.5");
    await expect(preview).toContainText('"simpleFee": "-7.50"');
  });

  test("the browser submits a number with decimals", async ({ page }) => {
    await page.goto("/forms-demo/adornments");
    await page.waitForLoadState("networkidle");
    const submits = await countSubmits(page);
    const numbers = page.locator("details", { has: page.locator('summary:has-text("Numbers")') });
    const summary = numbers.locator("> summary").last();
    if (!(await numbers.last().evaluate((el) => (el as HTMLDetailsElement).open))) {
      await summary.click();
    }
    const plain = numbers.last().locator('input[type="number"]').first();
    await plain.fill("12.5");
    await expect(page.getByTestId("adornments-preview")).toContainText('"plain": 12.5');
    await plain.press("Enter");
    expect(await submits()).toBe(1);
    // The arrow keys still count in ones.
    await plain.press("ArrowUp");
    await expect(plain).toHaveValue("13.5");
  });
});
