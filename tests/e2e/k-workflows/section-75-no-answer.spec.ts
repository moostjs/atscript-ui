// Section 75: a workflow form whose request gets no answer says so in words for its user, and goes on
// from there. The same file for Vue and React.

import type { Browser, Route } from "@playwright/test";
import { type Page, expect, test } from "../fixtures";

const NO_ANSWER = "The server did not answer. Check your connection, then try again.";
const isWorkflow = (url: URL) => url.pathname === "/api/wf";

const FAULTS: Record<string, (route: Route) => Promise<void>> = {
  "no answer": (route) => route.abort("connectionrefused"),
  "a proxy with nobody behind it": (route) =>
    route.fulfill({ status: 502, contentType: "text/html", body: "<h1>Bad Gateway</h1>" }),
};

/** A page of somebody who is not signed in, and what it has asked the workflows for. */
async function openPage(browser: Browser) {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  const asked: string[] = [];
  page.on("request", (request) => {
    if (isWorkflow(new URL(request.url()))) asked.push(request.postData() ?? "");
  });
  return { context, page, asked };
}

/** To the button from the top of the page, with the Tab key alone. */
async function tabTo(page: Page, name: string) {
  const button = page.getByRole("button", { name });
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press("Tab");
    if (await button.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error(`"${name}" cannot be reached by keyboard`);
}

for (const [name, fault] of Object.entries(FAULTS)) {
  test(`75.1 the first request got ${name}: Retry by keyboard starts the workflow, once`, async ({
    browser,
  }) => {
    const { context, page, asked } = await openPage(browser);
    await page.route(isWorkflow, fault);
    await page.goto("/wf-demo/finish-data");
    await expect(page.getByRole("alert")).toHaveText(NO_ANSWER);
    expect(asked).toHaveLength(1);

    // Still away: it says so again, and the button stays.
    await tabTo(page, "Retry");
    await page.keyboard.press("Enter");
    await expect.poll(() => asked.length).toBe(2);
    await expect(page.getByRole("alert")).toHaveText(NO_ANSWER);

    await page.unroute(isWorkflow);
    await page.getByRole("button", { name: "Retry" }).dblclick();
    const note = page.locator('input[name="note"]');
    await expect(note).toBeVisible();
    expect(asked).toHaveLength(3);
    expect(new Set(asked).size).toBe(1);
    await note.fill("World");
    await page.getByRole("button", { name: /Run/iu }).click();
    await expect(page.getByTestId("finish-data-payload")).toContainText("World");
    await context.close();
  });

  test(`75.2 a submit got ${name}: what was typed stays, and is sent again`, async ({
    browser,
  }) => {
    const { context, page } = await openPage(browser);
    await page.goto("/wf-demo/finish-data");
    const note = page.locator('input[name="note"]');
    await note.fill("World");
    await page.route(isWorkflow, fault);
    await page.getByRole("button", { name: /Run/iu }).click();
    await expect(page.getByText(NO_ANSWER)).toBeVisible();
    await expect(note).toHaveValue("World");
    await page.unroute(isWorkflow);
    await page.getByRole("button", { name: /Run/iu }).click();
    await expect(page.getByTestId("finish-data-payload")).toContainText("World");
    await context.close();
  });
}

test("75.3 a server that says something is quoted, also with a 503", async ({ browser }) => {
  const { context, page } = await openPage(browser);
  await page.route(isWorkflow, (route) =>
    route.fulfill({ status: 503, json: { message: "Closed until 8" } }),
  );
  await page.goto("/wf-demo/finish-data");
  await expect(page.getByRole("alert")).toHaveText("Closed until 8");
  await context.close();
});

test("75.4 the sign-in form says the same, and is there after Retry", async ({ browser }) => {
  const { context, page } = await openPage(browser);
  await page.route(isWorkflow, FAULTS["no answer"]!);
  await page.goto("/login");
  await expect(page.getByText(NO_ANSWER)).toBeVisible();
  await page.unroute(isWorkflow);
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.locator('input[name="username"]')).toBeVisible();
  await context.close();
});
