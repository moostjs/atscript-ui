// Enter held down on a button that adds something: the focus moves into the new input, and the
// repeats of the key must not submit the form from there.

import { expect, test, type Page } from "../fixtures";

/** Opens a page and counts how often its form is submitted. */
async function open(page: Page, path: string) {
  await page.goto(`/forms-demo/${path}`);
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".as-submit-btn").first()).toBeVisible();
  await page.evaluate(() => {
    document.addEventListener(
      "submit",
      () => (document.body.dataset.submits = `${Number(document.body.dataset.submits ?? 0) + 1}`),
      true,
    );
  });
  return () => page.evaluate(() => Number(document.body.dataset.submits ?? 0));
}

async function holdEnter(page: Page) {
  for (let i = 0; i < 6; i++) {
    await page.keyboard.down("Enter");
    // Between two repeats the new row renders and takes the focus.
    await page.waitForTimeout(40);
  }
  await page.keyboard.up("Enter");
}

test("on the add button of an array: one row, no submit; the next Enter submits", async ({
  page,
}) => {
  const submits = await open(page, "array-showcase");
  const form = page.getByTestId("array-showcase-form");
  await form.getByRole("button", { name: "Add header" }).focus();
  await holdEnter(page);
  const input = form.getByRole("textbox", { name: "Header #1" });
  await expect(input).toBeFocused();
  await expect(form.getByRole("textbox", { name: "Header #" })).toHaveCount(1);
  expect(await submits()).toBe(0);
  await page.keyboard.press("Enter");
  expect(await submits()).toBe(1);
});

test("on the placeholder of an optional array", async ({ page }) => {
  const submits = await open(page, "array-showcase");
  const form = page.getByTestId("array-showcase-form");
  await form.getByRole("button", { name: "Add Tags" }).focus();
  await holdEnter(page);
  await expect(form.getByRole("textbox", { name: "Tag #1" })).toBeFocused();
  expect(await submits()).toBe(0);
});
