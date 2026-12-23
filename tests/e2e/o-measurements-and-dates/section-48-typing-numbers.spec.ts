// Numbers as a user types them, with the browser's own selection and its own check of a form.

import { expect, test } from "../fixtures";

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
});
