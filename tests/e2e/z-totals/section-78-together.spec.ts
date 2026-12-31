// Section 78: what is chosen at the title of a chart, together with the folded filter bar, saved views
// in the browser (`/sales-browser`), the address, no network, a busy server and large text.
// Read-only. The same file for Vue and React.

import { type Locator, type Page, expect, test } from "../fixtures";
import {
  applyPickerItem,
  misfits,
  MOBILE_VIEWPORT,
  openPresetPicker,
  openSaveAsPopover,
  setTextSize,
} from "../helpers";
import { bars, chartOf, kind, point, points, settled, startSales } from "./sales-page";

test.use({ timezoneId: "UTC", locale: "en-US" });

const PHONE = { ...MOBILE_VIEWPORT, width: 320 };
const main = (page: Page) => chartOf(page, "month");
const title = (page: Page) => main(page).locator(".as-chart-title button");
const line = (page: Page) => page.locator(".as-filters-fold");
const view = (page: Page) => page.locator(".as-preset-picker-trigger-label");
const AS_READ = { useInnerText: true };
const start = (page: Page, query = "?$snapshot") => startSales(page, query, "sales-browser");
/** On a wide page the bar is open at the start. */
async function fold(page: Page) {
  await line(page).click();
  await expect(line(page)).toHaveAttribute("aria-expanded", "false");
}

async function choose(page: Page, name: string) {
  await title(page).click();
  const menu = page.getByRole("menu", { name: "Change this chart" });
  await menu.getByRole("menuitemradio", { name, exact: true }).click();
  await expect(menu).toHaveCount(0);
}
async function chosen(page: Page, name: string) {
  await choose(page, name);
  await settled(page);
  await expect(page.locator(".as-chart-busy")).toHaveCount(0);
}
async function saveAs(page: Page, name: string) {
  const popover = await openSaveAsPopover(page, await openPresetPicker(page));
  await expect(popover.getByText("Charts", { exact: true })).toBeVisible();
  await popover.locator("input[type=text]").fill(name);
  await popover.getByRole("button", { name: "Save", exact: true }).click();
  await expect(popover).toHaveCount(0);
  await expect(view(page)).toHaveText(name);
}

// WHY: views in the browser left the choice in a chart out, and did not say so.
test("78.1 a view in the browser has the choice and the filter of a click; the bar stays folded", async ({
  page,
}) => {
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/db/_presets") && !r.url().includes("type=appConf")) {
      sent.push(r.url());
    }
  });
  await start(page);
  await fold(page);
  await expect(line(page)).toHaveText(/^\s*No filters\s*$/u, AS_READ);
  await chosen(page, "Channel");
  const [first] = (await bars(main(page))).map((name) => name.split(":")[0]!);
  await point(main(page), first!).click();
  await expect(line(page)).toHaveText(new RegExp(`1 filter · Channel ${first}`, "u"), AS_READ);
  await saveAs(page, "By channel");

  await applyPickerItem(page, "Standard");
  await expect(title(page)).toHaveText("Revenue by month");
  await expect(line(page)).toHaveText(/1 filter · Sold at this year/u, AS_READ);
  await expect(line(page)).toHaveAttribute("aria-expanded", "false");

  // Without the address it comes from the storage of the browser.
  await start(page);
  await fold(page);
  await applyPickerItem(page, "By channel");
  await expect(title(page)).toHaveText("Revenue by channel");
  await expect(points(main(page), { selected: true })).toHaveAccessibleName(
    new RegExp(`^${first}:`, "u"),
  );
  await expect(line(page)).toHaveText(new RegExp(`Channel ${first}`, "u"), AS_READ);
  await expect(line(page)).toHaveAttribute("aria-expanded", "false");
  await expect(view(page)).toHaveText("By channel");
  expect(sent).toEqual([]);
});

test("78.2 Back undoes a choice, then a filter; the view keeps its name, and a folded bar stays folded", async ({
  page,
}) => {
  await start(page);
  await chosen(page, "Country");
  await saveAs(page, "Countries");
  await fold(page);
  await point(main(page), "DE").click();
  await expect(line(page)).toHaveText(/1 filter · Country DE/u, AS_READ);
  await settled(page);
  await chosen(page, "Channel");

  await page.goBack();
  await expect(title(page)).toHaveText("Revenue by country");
  await expect(points(main(page), { selected: true })).toHaveAccessibleName(/^DE:/u);
  await page.goBack();
  await expect(points(main(page), { selected: true })).toHaveCount(0);
  await expect(title(page)).toHaveText("Revenue by country");
  await expect(view(page)).toHaveText("Countries");
  await expect(line(page)).toHaveText(/^\s*No filters\s*$/u, AS_READ);
  await expect(line(page)).toHaveAttribute("aria-expanded", "false");
  await page.goForward();
  await page.goForward();
  await expect(title(page)).toHaveText("Revenue by channel");
  await expect(line(page)).toHaveText(/1 filter · Country DE/u, AS_READ);
});

test("78.3 offline a choice that was never loaded has no old numbers below its title, and the way back does", async ({
  page,
  context,
}) => {
  await start(page);
  const before = await bars(main(page));
  await context.setOffline(true);
  await choose(page, "Channel");
  await expect(title(page)).toHaveText("Revenue by channel");
  await expect(main(page).getByText("Not available offline", { exact: true })).toBeVisible();
  await expect(points(main(page))).toHaveCount(0);
  await expect(main(page).locator(".as-chart-value")).not.toContainText(/\d/u);
  await choose(page, "Sold at Month");
  await expect(points(main(page))).toHaveCount(before.length);
  expect(await bars(main(page))).toEqual(before);

  await choose(page, "Channel");
  await expect(points(main(page))).toHaveCount(0);
  await context.setOffline(false);
  await expect(points(main(page)).first()).toBeAttached();
  await expect(title(page)).toHaveText("Revenue by channel");
  await expect(main(page).getByText("Not available offline")).toHaveCount(0);
});

test("78.4 the folded line says a month and a quarter in the words of the filter field", async ({
  page,
}) => {
  await start(page);
  await fold(page);
  const [, monthName, year] = (await bars(main(page)))
    .at(-2)!
    .match(/^([A-Z][a-z]{2})\w* (\d+):/u)!;
  await point(main(page), `${monthName}\\w* ${year}`).click();
  await expect(line(page)).toHaveText(
    new RegExp(`1 filter · Sold at ${monthName} ${year}\\s*$`, "u"),
    AS_READ,
  );
  await settled(page);
  await point(main(page), `${monthName}\\w* ${year}`).click();
  await expect(line(page)).toHaveText(/^\s*No filters\s*$/u, AS_READ);

  await chosen(page, "Sold at Quarter");
  await point(main(page), "Q3 2026").click();
  await expect(line(page)).toHaveText(/1 filter · Sold at Jul 1 – Sep 30, 2026/u, AS_READ);
});

/** How wide the text of each name is on the page, in letters, and whether it is cut. */
const roomOf = (chart: Locator) =>
  chart.locator("[data-as-name]").evaluateAll((all) =>
    all.map((el) => ({
      letters: el.clientWidth / Number.parseFloat(getComputedStyle(el).fontSize) / 0.5,
      isCut: el.scrollWidth > el.clientWidth + 1,
    })),
  );

test.describe("on a small phone with large text", () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  // WHY: beside the bar and the amount there was room for "…" alone.
  test("78.5 the names of bars and of a legend can be read, and the menu fits", async ({
    page,
  }) => {
    await start(page);
    await setTextSize(page, 20);
    await title(page).tap();
    const menu = page.getByRole("menu", { name: "Change this chart" });
    const box = (await menu.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(PHONE.width);
    await menu.getByRole("menuitemradio", { name: "Channel", exact: true }).tap();
    await settled(page);
    await expect(title(page)).toHaveText("Revenue by channel");
    const country = chartOf(page, "country");
    for (const name of ["Bars", "Donut"]) {
      await kind(page, "country", name).tap();
      for (const chart of name === "Bars" ? [main(page), country] : [country]) {
        await expect(chart.locator("[data-as-name]").first()).toBeVisible();
        for (const { letters, isCut } of await roomOf(chart)) {
          expect(letters).toBeGreaterThan(15);
          expect(isCut).toBe(false);
        }
      }
      const list = country.getByRole("listbox");
      expect(await list.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
      const wrong = (await misfits(page)).filter((one) => /as-chart|sideways/u.test(one));
      expect(wrong).toEqual([]);
    }
  });
});

const BUSY = "The server is busy, waiting…";
/**
 * Refuses the next request, and all others that come less than `ms` after it. It says to come back
 * after four seconds.
 */
async function refuse(page: Page, path: RegExp, ms = 0) {
  let until: number | undefined;
  await page.route(
    (url) => path.test(url.pathname),
    (route) => {
      const isFirst = until === undefined;
      until ??= Date.now() + ms;
      if (!isFirst && Date.now() >= until) return route.fallback();
      const errors = [{ path: "", message: "Busy", params: { retryAfter: 4 } }];
      return route.fulfill({ status: 429, json: { statusCode: 429, message: "Busy", errors } });
    },
  );
}

// WHY: a group had its spinner and the button "…" for up to 20 seconds, and nothing said why.
test("78.6 a server that is asked too often: the export and Open all say so after two seconds, and go on", async ({
  page,
}) => {
  await start(page);
  await refuse(page, /\/tables\/sales\/(query|aggregate)/u);
  await page.getByRole("button", { name: "Open all" }).click();
  const note = page.locator(".as-grouping-bar-note");
  await page.waitForTimeout(1000);
  await expect(note).toHaveCount(0);
  await expect(note).toHaveText(BUSY);
  const said = page.getByTestId("sales-groups").getByRole("status").filter({ hasText: BUSY });
  await expect(said).toHaveCount(1);
  await expect(note).toHaveCount(0);
  await expect(said).toHaveCount(0);
  await settled(page);

  await page.unrouteAll();
  await refuse(page, /\/tables\/sales\/pages/u);
  const csv = page.getByTestId("sales-csv");
  const saved = page.waitForEvent("download");
  await csv.locator(".as-export-button-btn").click();
  await expect(csv.locator(".as-export-button-btn")).toHaveText(BUSY);
  await expect(csv.getByRole("status")).toHaveText(BUSY);
  await saved;
  await expect(csv.getByRole("status")).toHaveText("Export finished");
});

// WHY: tiles and charts only turned pale while they waited, and nothing said why.
test("78.7 a busy server: the first chart that waits says so once; with groups they alone do", async ({
  page,
}) => {
  const said = page.getByRole("status").filter({ hasText: BUSY });
  const strip = page.locator(".as-busy-note");
  const charts = page.getByTestId("chart-order-page").locator(".as-chart");
  await page.goto("/chart-order");
  await expect(points(charts.nth(2)).first()).toBeAttached();
  await expect(page.locator(".as-chart-busy")).toHaveCount(0);
  // Both charts ask in one tick: with only one refused, the other has its numbers right away.
  await refuse(page, /\/tables\/reviews\/(query|aggregate)/u, 1000);
  // This chart keeps its months, so it has nothing to wait for.
  await point(charts.nth(0), "November 2026").click();
  await expect(page.locator(".as-chart-busy")).toHaveCount(2);
  await page.waitForTimeout(1000);
  await expect(strip).toHaveCount(0);
  await expect(charts.nth(1).locator(".as-busy-note")).toBeVisible();
  await expect(strip).toHaveCount(1);
  await expect(said).toHaveCount(1);
  await expect(strip).toHaveCount(0);
  await expect(page.locator(".as-chart-busy")).toHaveCount(0);

  await page.unrouteAll();
  await start(page);
  await refuse(page, /\/tables\/sales\/(query|aggregate)/u);
  await point(main(page), "June 2026").click();
  await expect(page.locator(".as-grouping-bar-note")).toHaveText(BUSY);
  await expect(strip).toHaveCount(0);
  await expect(said).toHaveCount(1);
  await expect(said).toHaveCount(0);
  await settled(page);
});
