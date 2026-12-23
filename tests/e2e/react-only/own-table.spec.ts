// A table with the hooks of `@atscript/react-table` alone: none of our components with markup,
// none of our classes (`packages/react-demo/src/pages/own-table.tsx`). It searches, filters,
// sorts, selects, runs actions and is operated by keyboard like one with our components.

import { expect, test, type Page } from "../fixtures";
import { resetSeed } from "../helpers";

test.beforeAll(resetSeed);
test.afterAll(resetSeed);

async function open(page: Page) {
  await page.goto("/own-table");
  const own = page.getByTestId("own-table");
  const rows = own.locator("tbody tr");
  await expect(rows).toHaveCount(10);
  const selected = own.locator("output");
  return { own, rows, selected };
}

test("sorts by a header, filters, searches and turns pages, without a class of ours", async ({
  page,
}) => {
  const { own, rows } = await open(page);
  await expect(own.locator("[class*='as-']")).toHaveCount(0);
  const ids = () => rows.locator("td:nth-child(2)").allTextContents();
  const first = await ids();
  await own.getByRole("button", { name: "On" }).click();
  await expect(own.getByText("Page 2 of")).toBeVisible();
  await expect.poll(ids).not.toEqual(first);
  await own.getByLabel("Status").selectOption("done");
  await expect(own.getByText("Page 1 of")).toBeVisible();
  await expect(rows.locator("td:nth-child(4)").filter({ hasNotText: "Done" })).toHaveCount(0);
  const header = own.getByRole("columnheader", { name: /Title/ });
  await header.getByRole("button").click();
  await expect(header).toHaveAttribute("aria-sort", "ascending");
  await own.getByLabel("Search").fill("zzzz");
  await expect(own.getByText("Nothing here.")).toBeVisible();
  await own.getByRole("button", { name: "Show all" }).click();
  await expect(rows).toHaveCount(10);
});

test("selects by mouse and by keyboard, and one row renders its selection", async ({ page }) => {
  const { own, rows, selected } = await open(page);
  await rows.nth(1).click();
  await expect(rows.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(selected).toHaveText("1 selected");
  await own.getByLabel("Search").focus();
  await page.keyboard.press("ArrowDown");
  await own.locator("tbody").focus();
  await page.keyboard.press("Space");
  await expect(selected).toHaveText("2 selected");
  const all = own.getByRole("columnheader").first().getByRole("checkbox");
  await all.click();
  await expect(selected).toHaveText("10 selected");
  await all.click();
  await expect(selected).toHaveText("0 selected");
});

test("asks in its own dialog before a row is deleted", async ({ page }) => {
  const { own, rows } = await open(page);
  const id = await rows.first().locator("td").nth(1).textContent();
  const remove = rows.first().getByRole("button", { name: "Delete" });
  const requests: string[] = [];
  page.on("request", (request) => request.method() === "DELETE" && requests.push(request.url()));
  await remove.click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await remove.click();
  await page.getByRole("dialog").getByRole("button", { name: "No" }).click();
  expect(requests).toEqual([]);
  await remove.click();
  await page.getByRole("dialog").getByRole("button", { name: "Yes" }).click();
  await expect(rows.first().locator("td").nth(1)).not.toHaveText(id!);
  expect(requests).toHaveLength(1);
  await expect(own.getByRole("alert")).toHaveCount(0);
});

test("an action is disabled in the rows that do not allow it, with the reason", async ({
  page,
}) => {
  const { own, rows } = await open(page);
  const start = (row: number) => rows.nth(row).getByRole("button", { name: "Start" });
  const requests: string[] = [];
  page.on("request", (request) => request.method() === "POST" && requests.push(request.url()));
  await own.getByLabel("Status").selectOption("done");
  await expect(rows.locator("td:nth-child(4)").filter({ hasNotText: "Done" })).toHaveCount(0);
  await expect(start(0)).toHaveAttribute("aria-disabled", "true");
  await expect(start(0)).toHaveAttribute("title", "Only open tasks can be started");
  await start(0).click({ force: true });
  await own.getByLabel("Status").selectOption("open");
  await expect(rows.locator("td:nth-child(4)").filter({ hasNotText: "Open" })).toHaveCount(0);
  await expect(start(0)).toHaveAttribute("aria-disabled", "false");
  expect(requests.filter((url) => url.includes("/actions/"))).toEqual([]);
});
