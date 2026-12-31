// Section 71: another question for a chart, at its title: the menu, the address, a saved view. The
// same file for Vue and React. It writes a view, so it starts from the seed.

import { type Locator, type Page, expect, test } from "../fixtures";
import {
  applyPickerItem,
  MOBILE_VIEWPORT,
  openPresetPicker,
  openSaveAsPopover,
  resetSeed,
} from "../helpers";
import { bars, chartOf, gotoSales, kpi, point, points, settled } from "./sales-page";

test.use({ timezoneId: "UTC", locale: "en-US" });
test.beforeAll(resetSeed);

const main = (page: Page) => chartOf(page, "month");
const title = (chart: Locator) => chart.locator(".as-chart-title button");
const menu = (page: Page) => page.getByRole("menu", { name: "Change this chart" });
const item = (page: Page, name: string) =>
  menu(page).getByRole("menuitemradio", { name, exact: true });
async function choose(page: Page, name: string) {
  await title(main(page)).click();
  await item(page, name).click();
  await expect(menu(page)).toHaveCount(0);
  await settled(page);
  await expect(page.locator(".as-chart-busy")).toHaveCount(0);
}
const inAddress = (page: Page) => new URL(page.url()).searchParams.get("$chart.main");
const names = async (page: Page) => (await bars(main(page))).map((name) => name.split(":")[0]);

test("71.1 the title opens a menu; a choice shows the other chart and moves nothing", async ({
  page,
}) => {
  await gotoSales(page);
  await expect(title(main(page))).toHaveText("Revenue by month");
  const country = chartOf(page, "country");
  const heightOf = async () => (await main(page).boundingBox())!.height;
  const before = { height: await heightOf(), top: (await country.boundingBox())!.y };

  await title(main(page)).click();
  await expect(menu(page).getByRole("menuitemradio")).toHaveText([
    /Sold at.Month/u,
    /Sold at.Quarter/u,
    "Country",
    "Channel",
  ]);
  await expect(menu(page).getByRole("menuitemradio", { checked: true })).toHaveText(
    /Sold at.Month/u,
  );
  await item(page, "Country").click();
  await expect(title(main(page))).toHaveText("Revenue by country");
  await expect(title(main(page))).toBeFocused();
  await expect(main(page).getByRole("listbox")).toHaveAccessibleName("Revenue by country");
  await settled(page);
  expect(await bars(main(page))).toEqual(await bars(country));
  expect(await heightOf()).toBeCloseTo(before.height, 0);
  expect((await country.boundingBox())!.y).toBeCloseTo(before.top, 0);
  // A tile still says what is shown.
  await kpi(page, "Shipping cost").click();
  await expect(title(main(page))).toHaveText("Shipping cost by country");
});

test("71.2 with the keys alone; Escape changes nothing", async ({ page }) => {
  await gotoSales(page);
  await title(main(page)).focus();
  await page.keyboard.press("ArrowDown");
  await expect(item(page, "Sold at Month")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(menu(page)).toHaveCount(0);
  await expect(title(main(page))).toHaveText("Revenue by month");
  await expect(title(main(page))).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(item(page, "Sold at Month")).toBeFocused();
  await page.keyboard.press("End");
  await expect(item(page, "Channel")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(title(main(page))).toHaveText("Revenue by channel");
  await expect(title(main(page))).toBeFocused();
});

test("71.3 one month by country, and back again: the month is still chosen", async ({ page }) => {
  await gotoSales(page);
  const all = await names(page);
  const [month] = all.slice(-2);
  await point(main(page), month!).click();
  await expect(points(main(page), { selected: true })).toHaveCount(1);
  await settled(page);
  const other = chartOf(page, "country");
  await choose(page, "Country");
  expect(await bars(main(page))).toEqual(await bars(other));
  await choose(page, "Sold at Month");
  expect(await names(page)).toEqual(all);
  await expect(points(main(page), { selected: true })).toHaveAccessibleName(
    new RegExp(`^${month}:`, "u"),
  );
  await point(main(page), month!).click();
  await expect(points(main(page), { selected: true })).toHaveCount(0);
  await expect(page).not.toHaveURL(/[?&]soldAt/u);
});

test("71.4 the choice is in the address: a reload, Back, and a link with what is not offered", async ({
  page,
}) => {
  await gotoSales(page);
  expect(inAddress(page)).toBeNull();
  await choose(page, "Country");
  await expect.poll(() => inAddress(page)).toBe("country");
  await choose(page, "Sold at Quarter");
  await expect.poll(() => inAddress(page)).toBe("soldAt:quarter");
  await page.reload();
  await expect(title(main(page))).toHaveText("Revenue by quarter");
  await settled(page);
  await page.goBack();
  await expect(title(main(page))).toHaveText("Revenue by country");
  await page.goBack();
  await expect(title(main(page))).toHaveText("Revenue by month");
  expect(inAddress(page)).toBeNull();
  await choose(page, "Channel");
  await choose(page, "Sold at Month");
  await expect.poll(() => inAddress(page)).toBeNull();

  await gotoSales(page, "?$chart.main=customerId");
  await expect(title(main(page))).toHaveText("Revenue by month");
  await gotoSales(page, "?$chart.main=channel");
  await expect(title(main(page))).toHaveText("Revenue by channel");
});

test("71.5 a saved view brings the choice back, and says when it is another one", async ({
  page,
}) => {
  await gotoSales(page);
  await choose(page, "Channel");
  const popover = await openSaveAsPopover(page, await openPresetPicker(page));
  await expect(popover.getByText("Charts", { exact: true })).toBeVisible();
  await popover.locator("input[type=text], input:not([type])").first().fill("Channels");
  const saved = page.waitForResponse(
    (r) => r.url().includes("/api/db/_presets") && r.request().method() === "POST",
  );
  await popover.getByRole("button", { name: "Save", exact: true }).click();
  expect((await saved).ok()).toBe(true);
  await expect(popover).toHaveCount(0);

  await applyPickerItem(page, "Standard");
  await expect(title(main(page))).toHaveText("Revenue by month");
  await gotoSales(page);
  await applyPickerItem(page, "Channels");
  await expect(title(main(page))).toHaveText("Revenue by channel");
  await settled(page);
});

// WHY: a server with the package of before refuses a view that has charts.
test("71.6 a server that does not know charts gets the view without them", async ({ page }) => {
  await page.route("**/_presets/capabilities*", async (route) => {
    const response = await route.fetch();
    const { aspects: _, ...body } = (await response.json()) as Record<string, unknown>;
    await route.fulfill({ response, json: body });
  });
  await gotoSales(page);
  await choose(page, "Channel");
  const popover = await openSaveAsPopover(page, await openPresetPicker(page));
  await expect(popover.getByText("Charts", { exact: true })).toHaveCount(0);
  await popover.locator("input[type=text], input:not([type])").first().fill("Old server");
  const sent = page.waitForRequest(
    (r) => r.url().includes("/api/db/_presets") && r.method() === "POST",
  );
  await popover.getByRole("button", { name: "Save", exact: true }).click();
  const request = await sent;
  expect(request.postData()).not.toContain("charts");
  expect((await request.response())!.ok()).toBe(true);
  await expect(title(main(page))).toHaveText("Revenue by channel");
  expect(inAddress(page)).toBe("channel");
});

test("71.7 the totals to choose from; the words beside the title stay", async ({ page }) => {
  await page.goto("/chart-order");
  const chart = page.getByTestId("chart-month");
  await expect(points(chart).first()).toBeAttached();
  const box = async () => (await chart.boundingBox())!.height;
  await title(chart).click();
  await expect(menu(page).getByRole("menuitemradio")).toHaveText(["Order value", "Reviews"]);
  const before = await box();
  await item(page, "Reviews").click();
  await expect(title(chart)).toHaveText(/^Reviews by month\s+· only the last 12$/u);
  await expect(chart.locator(".as-chart-busy")).toHaveCount(0);
  expect(await box()).toBeCloseTo(before, 0);
});

test("71.10 a total with a name of the app: the title has it, the address keeps the total", async ({
  page,
}) => {
  const chart = page.getByTestId("chart-month");
  await page.goto("/chart-order");
  await expect(title(chart)).toHaveText(/^Order value by month/u);
  await title(chart).click();
  await item(page, "Reviews").click();
  await expect(title(chart)).toHaveText(/^Reviews by month/u);
  await expect(chart.getByRole("listbox")).toHaveAccessibleName(/^Reviews by month/u);
  const kept = () => new URL(page.url()).searchParams.get("$chart.month");
  await expect.poll(kept).toBe("/count(*)");

  await page.reload();
  await expect(title(chart)).toHaveText(/^Reviews by month/u);
  await title(chart).click();
  await expect(menu(page).getByRole("menuitemradio", { checked: true })).toHaveText("Reviews");
  await item(page, "Order value").click();
  await expect(title(chart)).toHaveText(/^Order value by month/u);
  await expect.poll(kept).toBeNull();
});

for (const width of [320, 390]) {
  test(`71.8 at ${width} px and with a text of 20 px nothing goes past the edge`, async ({
    page,
  }) => {
    await gotoSales(page);
    await page.setViewportSize({ ...MOBILE_VIEWPORT, width });
    for (const size of [13, 20]) {
      await page.evaluate((px) => (document.body.style.fontSize = `${px}px`), size);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(wide).toBeLessThanOrEqual(0);
      const [figure, button] = await Promise.all([
        main(page).boundingBox(),
        title(main(page)).boundingBox(),
      ]);
      expect(button!.x + button!.width).toBeLessThanOrEqual(figure!.x + figure!.width);
      // The text begins where that of a title without a button does.
      const lefts = await Promise.all(
        [
          main(page).locator(".as-chart-title-text"),
          chartOf(page, "country").locator(".as-chart-title"),
        ].map(async (one) => (await one.boundingBox())!.x),
      );
      expect(lefts[0]).toBeCloseTo(lefts[1]!, 0);
      await title(main(page)).click();
      const box = (await menu(page).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      await page.keyboard.press("Escape");
      await expect(menu(page)).toHaveCount(0);
    }
  });
}

test.describe("with a finger", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: MOBILE_VIEWPORT });
  test("71.9 the title is as high as other buttons for a finger: 3.25 times the text", async ({
    page,
  }) => {
    await gotoSales(page);
    expect((await title(main(page)).boundingBox())!.height).toBeGreaterThanOrEqual(42);
    await title(main(page)).tap();
    expect((await item(page, "Country").boundingBox())!.height).toBeGreaterThanOrEqual(33);
    await item(page, "Country").tap();
    await expect(title(main(page))).toHaveText("Revenue by country");
  });
});
