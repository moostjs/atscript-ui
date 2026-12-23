// A form the server rendered, submitted before the page's script runs: what was typed must not get
// into the address (a password would be in the history and in every log).

import { expect, test } from "../fixtures";

test.use({ javaScriptEnabled: false });

test("Section 47 — a form without its script yet is sent as a POST", async ({ page }) => {
  await page.goto("/forms-demo/unions");
  const form = page.getByTestId("unions-form");
  await expect(form).toHaveAttribute("method", "post");
  const input = form.locator("input[type=text]").first();
  await input.fill("secret");
  const sent = page.waitForRequest((request) => request.isNavigationRequest());
  await input.press("Enter");
  const request = await sent;
  expect(request.method()).toBe("POST");
  expect(request.url()).not.toContain("secret");
});

test("Section 47 — a workflow's form is not on the page before the script", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator("form")).toHaveCount(0);
});
