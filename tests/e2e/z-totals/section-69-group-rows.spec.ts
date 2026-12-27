import { expect, test, type Page } from "../fixtures";
import { cellLines, gotoSales, group, settled, table, toggle } from "./sales-page";

// Where a group of the last level leads: a dialog, or a page with a table of its rows.

const dialog = (page: Page) => page.locator(".as-group-rows-dialog-content");
const rowsIn = (page: Page, way: string) =>
  page
    .getByRole("group", { name: "Rows of a group" })
    .getByRole("button", { name: way, exact: true })
    .click();
const link = (page: Page, path: string) =>
  page.getByRole("link", { name: new RegExp(`^${path}\\s?, show rows$`, "u") });
/** How many rows the list has: "10 of 132". */
const listCount = (page: Page) => page.locator(".as-page-pill-strong").last();
const digits = (text: string) => text.replace(/\D/gu, "");

test("69.1 a row in the dialog: a double click, Enter and a tap open it as the page says", async ({
  page,
}) => {
  await gotoSales(page, "?$group=country&$totals=count(*)");
  await group(page, "DE").click();
  const row = dialog(page).locator("tbody tr.as-window-data-row").first();
  await row.locator("td").first().dblclick();
  await expect(page).toHaveURL(/\/sales\/\d+\/edit$/u);

  await gotoSales(page, "?$group=country&$totals=count(*)");
  await group(page, "DE").focus();
  await page.keyboard.press("Enter");
  await expect(row).toBeVisible();
  // The rows have the focus: the first arrow makes the first one the active one.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/sales\/\d+\/edit$/u);

  await gotoSales(page, "?$group=country&$totals=count(*)");
  await group(page, "DE").click();
  await expect(row).toBeVisible();
  await row
    .locator("td")
    .first()
    .evaluate((cell) =>
      cell.dispatchEvent(
        new PointerEvent("click", { bubbles: true, detail: 1, pointerType: "touch" }),
      ),
    );
  await expect(page).toHaveURL(/\/sales\/\d+\/edit$/u);
});

test("69.2 a page: a real link, and the list there has the rows of the group", async ({ page }) => {
  await gotoSales(page, "?$group=country,soldAt:month&$totals=count(*)&channel=web&$sort=-id");
  await rowsIn(page, "Page");
  await toggle(page, "DE");
  const month = link(page, "DE / November 2025");
  const count = digits(await cellCount(page, month));
  expect(Number(count)).toBeGreaterThan(0);
  const href = (await month.getAttribute("href"))!;
  expect(href).toMatch(/^\/sales-list\?/u);

  // With a key a new tab, by the browser.
  const [tab] = await Promise.all([
    page.context().waitForEvent("page"),
    month.click({ modifiers: ["ControlOrMeta"] }),
  ]);
  await expect(tab).toHaveURL(/\/sales-list\?/u);
  await tab.close();
  await expect(page).toHaveURL(/\/sales\?/u);

  await month.click();
  await expect(page).toHaveURL(/\/sales-list\?.*country=DE/u);
  await expect.poll(async () => digits(await listCount(page).innerText())).toBe(count);
  // Each part has its filter field, none is a "Custom filter".
  const pills = page.locator(".as-filter-field");
  await expect(pills.filter({ hasText: "Country" })).toContainText("DE");
  await expect(pills.filter({ hasText: "Sold at" })).toContainText("Nov");
  await expect(page.getByText("Custom filter")).toHaveCount(0);

  await page.goBack();
  await settled(page);
  await expect(table(page)).toBeVisible();
});

test("69.3 the rows without a country have a link, too", async ({ page }) => {
  await gotoSales(page, "?$group=country&$totals=count(*)");
  await rowsIn(page, "Page");
  const count = digits(await cellCount(page, link(page, "empty")));
  await link(page, "empty").click();
  await expect(page).toHaveURL(/\/sales-list\?/u);
  await expect.poll(async () => digits(await listCount(page).innerText())).toBe(count);
});

test("69.4 the dialog has the link, too", async ({ page }) => {
  await gotoSales(page, "?$group=country&$totals=count(*)");
  const count = digits(await cellLines(page, "FR", 0).innerText());
  await group(page, "FR").click();
  await dialog(page).getByRole("link", { name: "Open as a page" }).click();
  await expect(page).toHaveURL(/\/sales-list\?country=FR/u);
  await expect(dialog(page)).toHaveCount(0);
  await expect.poll(async () => digits(await listCount(page).innerText())).toBe(count);
});

/** What stands under "Rows" beside a link. */
const cellCount = (page: Page, name: ReturnType<typeof link>) =>
  table(page).locator("tbody tr").filter({ has: name }).locator("td").first().innerText();
