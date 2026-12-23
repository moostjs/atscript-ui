// A workflow with the hooks of `@atscript/react-wf` alone: none of our markup, none of our classes
// (`packages/react-demo/src/pages/wf-demo/own-components.tsx`). It goes through its steps, keeps
// the keyboard focus, starts over and ends like one with our components.

import { expect, test, type Page } from "../fixtures";

/** Every start of a run the page asks for. */
async function open(page: Page, search = "") {
  const starts: string[] = [];
  page.on("request", (request) => {
    if (!request.url().endsWith("/api/wf")) return;
    const { wfid } = request.postDataJSON() as { wfid?: string };
    if (wfid) starts.push(wfid);
  });
  await page.goto(`/wf-demo/own-components${search}`);
  const form = page.getByTestId("own-form");
  await expect(form).toBeVisible();
  return { form, starts, next: form.getByRole("button", { name: "Next" }) };
}

test("goes through the steps by keyboard; the page starts one run", async ({ page }) => {
  const { form, starts } = await open(page);
  await expect(page.locator("[class*='as-']")).toHaveCount(0);
  await expect(page.getByTestId("own-step")).toHaveText("Step 1");
  await form.getByRole("textbox").fill("Ada");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("own-step")).toHaveText("Step 2");
  // The first field of the new step has the focus.
  await expect(form.getByRole("radio").first()).toBeFocused();
  await form.getByRole("radio").nth(1).check();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("own-step")).toHaveText("Step 3");
  await expect(form.getByRole("checkbox")).toBeFocused();
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("All three steps complete.");
  expect(JSON.parse((await page.getByTestId("own-result").textContent())!)).toMatchObject({
    name: "Ada",
  });
  expect(starts).toEqual(["api/wf-demo/multi-step"]);
});

test("refuses an empty step, then goes on from it", async ({ page }) => {
  const { form, next } = await open(page);
  await next.click();
  await expect(form.getByRole("alert")).toBeVisible();
  await expect(page.getByTestId("own-step")).toHaveText("Step 1");
  await form.getByRole("textbox").fill("Ada");
  await next.click();
  await expect(page.getByTestId("own-step")).toHaveText("Step 2");
});

test("a button of the page starts over, with an empty first step", async ({ page }) => {
  const { form, next, starts } = await open(page);
  await form.getByRole("textbox").fill("Ada");
  await next.click();
  await expect(page.getByTestId("own-step")).toHaveText("Step 2");
  await page.getByRole("button", { name: "From the start" }).click();
  await expect(page.getByTestId("own-step")).toHaveText("Step 1");
  await expect(form.getByRole("textbox")).toHaveValue("");
  expect(starts).toHaveLength(2);
});

test("a run the server no longer knows: the button that starts over has the focus", async ({
  page,
}) => {
  const { form, next } = await open(page);
  await form.getByRole("textbox").fill("Ada");
  await page.route(
    "**/api/wf",
    async (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      await route.continue({ postData: { ...body, wfs: "encapsulated.dead" } });
    },
    { times: 1 },
  );
  await next.click();
  await expect(page.getByRole("alert")).toContainText(/expired|invalid/i);
  const again = page.getByRole("button", { name: "Begin again" });
  await expect(again).toBeFocused();
  await again.press("Enter");
  await expect(form.getByRole("textbox")).toBeFocused();
  await expect(form.getByRole("textbox")).toHaveValue("");
});

test("a finish with buttons: the first has the focus and goes there without a page load", async ({
  page,
}) => {
  const { form } = await open(page, "?run=finish-manual");
  await page.evaluate(() => ((window as { __onePageLoad?: boolean }).__onePageLoad = true));
  await form.getByRole("textbox").fill("note");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Back to demo index" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Workflow variations" })).toBeVisible();
  expect(await page.evaluate(() => (window as { __onePageLoad?: boolean }).__onePageLoad)).toBe(
    true,
  );
});
