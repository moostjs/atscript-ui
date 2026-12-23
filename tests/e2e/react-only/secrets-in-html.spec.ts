// React writes the `value` of an input into its attribute. A password and a one-time code stay out
// of it: a tool that records the page keeps the HTML.

import { expect, test, type Page } from "../fixtures";
import { DEMO_PASSWORD } from "../helpers/auth";

test.use({ storageState: { cookies: [], origins: [] } });

/** The page's HTML without its placeholders: the demo shows its password there. */
const html = (page: Page) =>
  page.evaluate(() => document.documentElement.outerHTML.replaceAll(/ placeholder="[^"]*"/g, ""));

test("a login has neither the password nor the code in the HTML", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Username").fill("alice");
  const password = page.getByLabel("Password", { exact: true });
  await password.click();
  await page.keyboard.type("demo-word");
  // The caret stays where the user types.
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
  await page.keyboard.type("pass");
  await expect(password).toHaveValue(DEMO_PASSWORD);
  expect(await html(page)).not.toContain(DEMO_PASSWORD);

  await password.evaluate((input: HTMLInputElement) => input.form!.reset());
  await expect(password).toHaveValue(DEMO_PASSWORD);
  expect(await html(page)).not.toContain(DEMO_PASSWORD);

  await page.keyboard.press("Enter");
  const code = page.getByLabel("Verification Code");
  await code.click();
  await page.keyboard.type("314159");
  await expect(code).toHaveValue("314159");
  await expect(code).toHaveAttribute("autocomplete", "one-time-code");
  expect(await html(page)).not.toContain("314159");
});
