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

for (const [name, target] of [
  ["a path", () => "/wf-demo"],
  ["a full address of the app", (origin: string) => `${origin}/wf-demo`],
] as const) {
  test(`${name}: the router goes there, without a page load`, async ({ page, baseURL }) => {
    await redirectTo(page, target(new URL(baseURL!).origin));
    await expect(page.getByRole("heading", { name: /Workflow variations/i })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/wf-demo");
    expect(await page.evaluate(() => "marked" in window)).toBe(true);
  });
}

for (const target of ["http://sso.test/authorize?state=1", "//sso.test/authorize?state=1"]) {
  test(`another host: the browser loads ${target}`, async ({ page }) => {
    await page.route("http://sso.test/**", (route) =>
      route.fulfill({ contentType: "text/html", body: "<h1>Sign in elsewhere</h1>" }),
    );
    await redirectTo(page, target);
    await expect(page.getByRole("heading", { name: "Sign in elsewhere" })).toBeVisible();
    expect(page.url()).toBe("http://sso.test/authorize?state=1");
  });
}
