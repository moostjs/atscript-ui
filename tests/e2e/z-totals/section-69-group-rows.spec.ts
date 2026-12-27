import { expect, test, type Page } from "../fixtures";
import { misfits, MOBILE_VIEWPORT, setTextSize } from "../helpers";
import {
  cellLines,
  gotoSales,
  group,
  rowsIn,
  settled,
  startSales,
  table,
  toggle,
} from "./sales-page";

// Where a group of the last level leads: below it, into a dialog, or to a page with a table of its rows.

test.use({ timezoneId: "UTC", locale: "en-US" });

const dialog = (page: Page) => page.locator(".as-group-rows-dialog-content");
const link = (page: Page, path: string) =>
  page.getByRole("link", { name: new RegExp(`^${path}\\s?, show rows$`, "u") });
/** How many rows the list has: "10 of 132". */
const listCount = (page: Page) => page.locator(".as-page-pill-strong").last();
const digits = (text: string) => text.replace(/\D/gu, "");

test("69.1 a row in the dialog: a double click, Enter and a tap open it as the page says", async ({
  page,
}) => {
  await gotoSales(page, "?$group=country&$totals=count(*)");
  await rowsIn(page, "Dialog");
  await group(page, "DE").click();
  const row = dialog(page).locator("tbody tr.as-window-data-row").first();
  await row.locator("td").first().dblclick();
  await expect(page).toHaveURL(/\/sales\/\d+\/edit$/u);

  await gotoSales(page, "?$group=country&$totals=count(*)");
  await rowsIn(page, "Dialog");
  await group(page, "DE").focus();
  await page.keyboard.press("Enter");
  await expect(row).toBeVisible();
  // The rows have the focus: the first arrow makes the first one the active one.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/sales\/\d+\/edit$/u);

  await gotoSales(page, "?$group=country&$totals=count(*)");
  await rowsIn(page, "Dialog");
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
  await rowsIn(page, "Dialog");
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

// ── Below the group ──────────────────────────────────────────

/** The single rows on the page. */
const singles = (page: Page) =>
  table(page)
    .locator("tr.as-group-row-line")
    .filter({ has: page.locator(".as-group-row") });
const facts = (page: Page, row: number) =>
  singles(page).nth(row).locator(".as-group-row-fact").allInnerTexts();
const allRows = (page: Page) => table(page).getByRole("link", { name: /^All [\d,]+ rows/u });
const TWO_LEVELS =
  "?$group=country,channel&$totals=sum(revenue),sum(quantity),count(*)&currency=EUR";

test("69.5 below the group: five rows, each number under its total, and the way to all", async ({
  page,
}) => {
  await gotoSales(page, `${TWO_LEVELS}&$sort=-soldAt`);
  await toggle(page, "DE");
  await group(page, "DE / Store").click();
  await expect(singles(page)).toHaveCount(5);
  await expect(group(page, "DE / Store")).toHaveAttribute("aria-expanded", "true");
  const count = digits(await cellLines(page, "DE / Store", 2).innerText());
  await expect(allRows(page)).toHaveText(new RegExp(`^All ${count} rows`, "u"));
  await expect(
    page.getByRole("status").filter({ hasText: `DE / Store: 5 of ${count} rows` }),
  ).toHaveCount(1);
  // Nothing of the groups, the totals or the filters twice.
  await expect(table(page).locator(".as-group-row-labels")).toHaveText(
    /Id.*Sold at.*Product line/u,
  );
  const revenue = singles(page).first().locator("td").first();
  await expect(revenue).toHaveText(/^€[\d,.]+$/u);
  await expect(singles(page).first().locator("td").last()).toHaveText("");
  // On one line with the text beside it, and on one edge with the total.
  const edges = async (cell: typeof revenue) => {
    const box = (await cell.boundingBox())!;
    return Math.round(box.x + box.width);
  };
  const total = table(page)
    .locator("tbody tr")
    .filter({ has: page.getByRole("button", { name: /^DE \/ Store/u }) })
    .locator("td")
    .first();
  expect(await edges(revenue)).toBe(await edges(total));

  // The same rows, in the same order, as on the page.
  const ids = await Promise.all(
    [0, 1, 2, 3, 4].map(async (i) => digits((await facts(page, i))[0]!)),
  );
  await allRows(page).click();
  await expect(page).toHaveURL(/\/sales-list\?.*country=DE/u);
  await expect.poll(async () => digits(await listCount(page).innerText())).toBe(count);
  await expect(page.locator("table[data-as-main-table] tbody tr").first()).toContainText(ids[0]!);
});

test("69.6 with the keyboard: into the rows, to one of them, and back out", async ({
  page,
  browserName,
}) => {
  const tab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  await gotoSales(page, "?$group=country&$totals=count(*)");
  await group(page, "DE").focus();
  await page.keyboard.press("Enter");
  await expect(singles(page)).toHaveCount(5);
  await expect(group(page, "DE")).toBeFocused();
  for (let row = 0; row < 5; row++) {
    await page.keyboard.press(tab);
    await expect(singles(page).nth(row).getByRole("button")).toBeFocused();
  }
  await page.keyboard.press(tab);
  await expect(allRows(page)).toBeFocused();
  await page.keyboard.press(tab);
  await expect(group(page, "ES").or(group(page, "FR"))).toBeFocused();
  const [name] = await facts(page, 1);
  await singles(page).nth(1).getByRole("button").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/sales/${digits(name!)}/edit$`, "u"));

  // A double click beside the name does the same.
  await gotoSales(page, "?$group=country&$totals=count(*)");
  await group(page, "DE").click();
  await singles(page).nth(2).locator("td").first().dblclick();
  await expect(page).toHaveURL(/\/sales\/\d+\/edit$/u);
});

test("69.7 open rows stay open through another order, a filter and a refresh; closed ones ask nothing", async ({
  page,
}) => {
  await gotoSales(page, TWO_LEVELS);
  const asked: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/tables/sales/pages")) asked.push(decodeURIComponent(r.url()));
  });
  await page.getByRole("button", { name: "Open all" }).click();
  await settled(page);
  expect(asked).toEqual([]);
  await group(page, "DE / Store").click();
  await expect(singles(page)).toHaveCount(5);
  expect(asked).toHaveLength(1);
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect.poll(() => asked.length).toBe(2);
  await settled(page);
  await expect(singles(page)).toHaveCount(5);
  // The box scrolls, with the header and the line of totals in view, and nothing in it does.
  const box = page.locator(".as-analytical-table-scroll");
  await box.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  const edges = await box.evaluate((el) => {
    const { top, bottom } = el.getBoundingClientRect();
    const head = el.querySelector("thead th")!.getBoundingClientRect().top;
    const foot = el.querySelector("tfoot")!.getBoundingClientRect().bottom;
    return [Math.round(head - top), Math.round(bottom - foot), el.scrollTop > 0];
  });
  expect(edges).toEqual([0, 0, true]);
  await page.getByRole("button", { name: "Close all" }).click();
  await expect(singles(page)).toHaveCount(0);
  await toggle(page, "DE");
  expect(asked).toHaveLength(2);
});

test("69.8 rows that could not be loaded: one line says so, and asks again", async ({ page }) => {
  await gotoSales(page, "?$group=country&$totals=count(*)");
  let isDown = true;
  await page.route("**/tables/sales/pages*", (route) =>
    isDown ? route.abort() : route.continue(),
  );
  await group(page, "DE").click();
  const alert = table(page).getByRole("alert");
  await expect(alert).toContainText("These rows could not be loaded.");
  await expect(cellLines(page, "FR", 0)).toBeVisible();
  isDown = false;
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(singles(page)).toHaveCount(5);
  await expect(group(page, "DE")).toBeFocused();
});

for (const [name, viewport] of [
  ["on a screen", { width: 1280, height: 900 }],
  ["on a phone", MOBILE_VIEWPORT],
] as const) {
  test.describe(name, () => {
    test.use({ viewport });
    test("69.9 all texts fit, from 13 to 20 px", async ({ page }) => {
      await startSales(page, `${TWO_LEVELS}&$snapshot`);
      await toggle(page, "DE");
      await group(page, "DE / Web shop").click();
      await expect(singles(page)).toHaveCount(5);
      const seen = singles(page).first().locator(".as-group-row-fact:visible");
      await expect(seen).toHaveCount(name === "on a phone" ? 3 : 4);
      const tops = await seen.evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top));
      expect(new Set(tops.map(Math.round)).size).toBe(name === "on a phone" ? 3 : 1);
      for (const size of [13, 16, 20]) {
        await setTextSize(page, size);
        expect(await misfits(page), `${size} px`).toEqual([]);
      }
    });
  });
}
