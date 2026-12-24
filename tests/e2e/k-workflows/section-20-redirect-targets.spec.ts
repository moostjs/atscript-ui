// Where an immediate redirect goes, with the demo's own router behind `navigate`: the answer of the
// server is changed on its way, the rest is the demo.

import { expect, test, type Page } from "../fixtures";

test.use({ storageState: { cookies: [], origins: [] } });

/** Ends the demo's run with a redirect to `target`; the page keeps `marked` until it is loaded anew. */
async function redirectTo(page: Page, target: string) {
  await page.route("**/api/wf", async (route) => {
    const answer = await route.fetch();
    const text = await answer.text();
    await route.fulfill({
      response: answer,
      body: text.replace('"target":"/wf-demo"', `"target":${JSON.stringify(target)}`),
    });
  });
  await page.goto("/wf-demo/finish-immediate");
  await page.evaluate(() => Object.assign(window, { marked: true }));
  await page.locator('input[name="note"]').fill("smoke");
  await page.getByRole("button", { name: /Run/i }).click();
}

const heading = (page: Page) => page.getByRole("heading", { name: /Workflow variations/i });
const isMarked = (page: Page) => page.evaluate(() => "marked" in window);

test("a path: the router goes there, without a page load", async ({ page }) => {
  // Not the path the server sends by itself.
  await redirectTo(page, "/wf-demo?tab=2");
  await expect(heading(page)).toBeVisible();
  await expect(page).toHaveURL(/\/wf-demo\?tab=2$/);
  expect(await isMarked(page)).toBe(true);
});

test("a full address of the app: the browser loads the page", async ({ page, baseURL }) => {
  const target = `${new URL(baseURL!).origin}/wf-demo`;
  await redirectTo(page, target);
  await expect(page).toHaveURL(target);
  await expect(heading(page)).toBeVisible();
  expect(await isMarked(page)).toBe(false);
});

for (const [name, address] of [
  ["another host", () => "http://sso.test/authorize?state=1"],
  ["another host, without a scheme", () => "//sso.test/authorize?state=1"],
  // Such as an identity provider behind the same proxy: the router has no page for it.
  ["a server route on the app's own host", (origin: string) => `${origin}/idp/authorize?state=1`],
] as const) {
  test(`${name}: the browser loads it`, async ({ page, baseURL }) => {
    const { origin } = new URL(baseURL!);
    const target = address(origin);
    await page.route("**/authorize?state=1", (route) =>
      route.fulfill({ contentType: "text/html", body: "<h1>Sign in elsewhere</h1>" }),
    );
    await redirectTo(page, target);
    await expect(page.getByRole("heading", { name: "Sign in elsewhere" })).toBeVisible();
    expect(page.url()).toBe(new URL(target, origin).href);
  });
}
