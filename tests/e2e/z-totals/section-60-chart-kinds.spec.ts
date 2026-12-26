// Section 60: a line, its trend, a donut and a pie on the page "Sales", read-only. The same file for
// Vue and React.

import { type Locator, expect, test } from "../fixtures";
import { authFileFor, MOBILE_VIEWPORT, pillByLabel } from "../helpers";
import {
  amount,
  bars,
  chartOf,
  gotoSales,
  groupsAt,
  kind,
  point,
  points,
  settled,
  shownIn,
} from "./sales-page";

test.use({ timezoneId: "UTC", locale: "en-US" });

const chosen = (chart: Locator) => points(chart, { selected: true });
const slices = (chart: Locator) => chart.locator("path.as-chart-slice");
const hole = (chart: Locator) => chart.locator(".as-chart-hole");
/** `FR: €240,777.32, 30%` */
const parts = async (chart: Locator) =>
  (await bars(chart)).map((name) => {
    const [, text, value, part] = /^(.*): (.*), ([\d<>]+)%$/u.exec(name)!;
    return { text, value: amount(value!), part: amount(part!) };
  });
/** A place in the ring, `part` of the way round from the top. */
async function onRing(chart: Locator, part: number): Promise<{ x: number; y: number }> {
  const svg = chart.locator("svg.as-chart-slices");
  await svg.scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await svg.boundingBox())!;
  // The ring fills the shorter side.
  const radius = Math.min(width, height) * 0.41;
  const angle = part * 2 * Math.PI;
  return {
    x: x + width / 2 + Math.sin(angle) * radius,
    y: y + height / 2 - Math.cos(angle) * radius,
  };
}

test("60.1 a line with its trend: a month is chosen in it, and the trend stays", async ({
  page,
}) => {
  await gotoSales(page);
  const month = chartOf(page, "month");
  const before = await bars(month);
  await kind(page, "month", "Line").click();
  await expect(month.locator("path.as-chart-line")).toHaveCount(1);
  expect(await bars(month)).toEqual(before);
  await expect(month.locator(".as-chart-dot")).toHaveCount(24);
  await expect(month.locator(".as-chart-trend-line")).toHaveCount(0);

  await page.getByRole("button", { name: "Trend" }).click();
  const trend = month.getByText(/^Trend: [-+]€[\d,.]+ per month$/u);
  await expect(trend).toBeVisible();
  await expect(month.locator("path.as-chart-trend-line")).toHaveCount(1);
  const text = await trend.innerText();
  await expect(month.getByRole("listbox")).toHaveAccessibleDescription(text);

  await point(month, "March 2026").click();
  await expect(chosen(month)).toHaveAccessibleName(/^March 2026:/u);
  await expect(pillByLabel(page, "Sold at").locator(".as-filter-field-chip")).toHaveText(/Mar/u);
  await settled(page);
  expect(await bars(month)).toEqual(before);
  await expect(trend).toHaveText(text);
  await page.keyboard.press("ArrowRight");
  await expect(point(month, "April 2026")).toBeFocused();

  // The same trend over columns.
  await kind(page, "month", "Columns").click();
  await expect(month.locator(".as-chart-column-fill")).toHaveCount(24);
  await expect(month.locator("path.as-chart-trend-line")).toHaveCount(1);
  await expect(trend).toHaveText(text);
});

test("60.2 a donut: its parts add up, a click on a slice and on a row choose the same", async ({
  page,
}) => {
  await gotoSales(page);
  const country = chartOf(page, "country");
  await kind(page, "country", "Donut").click();
  await expect(slices(country)).toHaveCount(4);
  const all = await parts(country);
  expect(all.map(({ text }) => text)).toEqual(["DE", "FR", "NL", "empty"]);
  const whole = amount(
    await page
      .getByTestId("sales-numbers")
      .locator(".as-numbers-line", { hasText: "€" })
      .first()
      .innerText(),
  );
  expect(all.reduce((sum, { value }) => sum + value, 0)).toBeCloseTo(whole, 2);
  // Each is rounded.
  expect(Math.abs(all.reduce((sum, { part }) => sum + part, 0) - 100)).toBeLessThanOrEqual(2);
  await expect(hole(country)).toContainText("Total");
  expect(amount(await hole(country).innerText())).toBe(whole);

  // The first slice begins at the top.
  const germany = await onRing(country, all[0]!.part / 200);
  await page.mouse.move(germany.x, germany.y);
  await expect(hole(country)).toContainText("DE");
  await page.mouse.click(germany.x, germany.y);
  await expect(chosen(country)).toHaveAccessibleName(/^DE:/u);
  await expect.poll(() => groupsAt(page, 0)).toEqual(["DE"]);
  await settled(page);
  expect(await parts(country)).toEqual(all);
  await point(country, "DE").click();
  await expect(chosen(country)).toHaveCount(0);
  await expect.poll(async () => (await groupsAt(page, 0)).length).toBeGreaterThan(3);

  await point(country, "NL").click();
  await expect.poll(() => groupsAt(page, 0)).toEqual(["NL"]);
  await expect(hole(country)).toContainText("NL");
});

test("60.3 a donut with the keyboard alone", async ({ page, browserName }) => {
  // Safari goes to a button with Option and Tab, unless its settings say otherwise.
  const tab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  await gotoSales(page);
  const country = chartOf(page, "country");
  await kind(page, "country", "Donut").click();
  await expect(slices(country)).toHaveCount(4);
  await kind(page, "country", "Pie").focus();
  await page.keyboard.press(tab);
  await expect(point(country, "DE")).toBeFocused();
  await expect(hole(country)).toContainText("DE");
  await page.keyboard.press("ArrowDown");
  await expect(point(country, "FR")).toBeFocused();
  await expect(hole(country)).toContainText("FR");
  await page.keyboard.press("ArrowRight");
  await expect(point(country, "FR")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(chosen(country)).toHaveAccessibleName(/^FR:/u);
  await expect.poll(() => groupsAt(page, 0)).toEqual(["FR"]);
  await settled(page);
  await expect(point(country, "FR")).toBeFocused();
  await page.keyboard.press("End");
  await expect(point(country, "empty")).toBeFocused();
});

test("60.3b after a click and a focus by script the arrow keys name the point and show the focus", async ({
  page,
}) => {
  await gotoSales(page);
  const country = chartOf(page, "country");
  await kind(page, "country", "Donut").click();
  await expect(slices(country)).toHaveCount(4);
  await point(country, "DE").focus();
  await page.keyboard.press("ArrowDown");
  await expect(point(country, "FR")).toBeFocused();
  await expect(hole(country)).toContainText("FR");
  expect(await point(country, "FR").evaluate((el) => el.matches(":focus-visible"))).toBe(true);
});

test("60.4 a pie names the point in its head; “Others” is grey, last and not to be chosen", async ({
  page,
}) => {
  await gotoSales(page);
  const country = chartOf(page, "country");
  await kind(page, "country", "Pie").click();
  await country.getByRole("button", { name: "USD" }).click();
  await expect(slices(country)).toHaveCount(6);
  await settled(page);
  await expect(hole(country)).toHaveCount(0);
  await expect(slices(country).last()).toHaveAttribute("data-rest", "");
  const last = await onRing(country, 0.999);
  await page.mouse.click(last.x, last.y);
  await expect(shownIn(country)).toHaveText(/^Others:/u);
  await expect(chosen(country)).toHaveCount(0);
});

test("60.5 an average has no parts: its donut is drawn as bars", async ({ page }) => {
  await gotoSales(page);
  const country = chartOf(page, "country");
  await kind(page, "country", "Donut").click();
  await expect(slices(country)).toHaveCount(4);
  const total = page.getByLabel("Total by country");
  await total.selectOption({ label: "Average price" });
  await expect(country.locator(".as-chart-bar-fill")).toHaveCount(4);
  await expect(slices(country)).toHaveCount(0);
  await expect(country.getByRole("listbox", { name: "Average price by country" })).toBeVisible();
  await point(country, "FR").hover();
  await expect(shownIn(country)).toHaveText(/^FR:/u);
  await total.selectOption({ label: "Rows" });
  await expect(slices(country)).toHaveCount(6);
});

for (const [width, height] of [
  [1280, 900],
  [390, 844],
] as const) {
  test(`60.6 line and donut at ${width} px: nothing sticks out, and a choice moves nothing`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      storageState: authFileFor("admin"),
      viewport: width === 390 ? MOBILE_VIEWPORT : { width, height },
      hasTouch: width === 390,
      timezoneId: "UTC",
    });
    const page = await context.newPage();
    await gotoSales(page);
    const [month, country] = [chartOf(page, "month"), chartOf(page, "country")];
    await kind(page, "month", "Line").click();
    await kind(page, "country", "Donut").click();
    await expect(slices(country)).toHaveCount(4);
    const area = page.getByTestId("sales-page");
    const height0 = (await month.boundingBox())!.height;
    await page.getByRole("button", { name: "Trend" }).click();
    await expect(month.locator(".as-chart-trend")).toBeVisible();
    // The line about the trend takes its height from the drawing.
    expect((await month.boundingBox())!.height).toBeCloseTo(height0, 0);

    const sideways = () => area.evaluate((el) => el.scrollWidth - el.clientWidth);
    const places = () =>
      area.evaluate((el) => {
        const top = el.scrollTop;
        const parts =
          "[data-testid^=sales-], .as-chart-legend-row, .as-chart-column, .as-chart-hole";
        return [...el.querySelectorAll(parts)].map((part) => {
          const box = part.getBoundingClientRect();
          return [Math.round(box.y + top), Math.round(box.height)];
        });
      });
    expect(await sideways()).toBe(0);
    const before = await places();
    await point(country, "DE").click();
    await expect.poll(() => groupsAt(page, 0)).toEqual(["DE"]);
    await settled(page);
    expect(await places()).toEqual(before);
    expect(await sideways()).toBe(0);
    await context.close();
  });
}

for (const [width, height] of [
  [1280, 900],
  [390, 844],
] as const) {
  test(`60.8 at ${width} px a point named in the head moves nothing, with a trend and without`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await gotoSales(page);
    const [month, country] = [chartOf(page, "month"), chartOf(page, "country")];
    const places = () =>
      page.getByTestId("sales-page").evaluate((el) => {
        const parts = "[data-testid^=sales-], .as-chart-title, .as-chart-tools, .as-chart-body";
        return [...el.querySelectorAll(parts)].map((part) => {
          const { x, y, width, height } = part.getBoundingClientRect();
          return [x, y + el.scrollTop, width, height].map(Math.round);
        });
      });
    const heights = async () => [
      (await month.boundingBox())!.height,
      (await country.boundingBox())!.height,
    ];
    const [ofMonths, ofCountries] = await heights();
    // Beside each other they are equal; below each other four bars take the room of four.
    if (width === 1280) expect(ofCountries).toBeCloseTo(ofMonths!, 0);
    else expect(ofCountries).toBeLessThan(ofMonths! - 40);
    const list = (await country.getByRole("listbox").boundingBox())!;
    const last = (await point(country, "empty").boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual(list.y + list.height + 1);

    for (const hasTrend of [false, true]) {
      if (hasTrend) await page.getByRole("button", { name: "Trend" }).click();
      await expect(month.locator(".as-chart-trend")).toHaveCount(hasTrend ? 1 : 0);
      const before = await places();
      for (const [chart, name] of [
        [month, "September 2026"],
        [country, "empty"],
      ] as const) {
        await point(chart, name).hover();
        await expect(shownIn(chart)).toHaveText(new RegExp(`^${name}:\\s*€`, "u"));
        expect(await places()).toEqual(before);
        // On a phone the bars alone have it.
        if (width === 390 && chart === country) {
          await expect(shownIn(chart)).toBeHidden();
          continue;
        }
        // The amount is there in full, and does not touch the title.
        const value = (await shownIn(chart).boundingBox())!;
        const title = (await chart.locator(".as-chart-title").boundingBox())!;
        if (value.y < title.y + title.height) {
          expect(value.x).toBeGreaterThanOrEqual(title.x + title.width);
        }
        const amountBox = (await chart.locator(".as-chart-value-amount").boundingBox())!;
        expect(amountBox.x + amountBox.width).toBeLessThanOrEqual(value.x + value.width + 1);
      }
    }
  });
}

test("60.7 on a phone the numbers stay in their rows when a choice takes the widest amount away", async ({
  page,
}) => {
  await page.setViewportSize(MOBILE_VIEWPORT);
  await gotoSales(page);
  const numbers = page.getByTestId("sales-numbers");
  // As with larger amounts or another font: the francs leave no room for a second number.
  await numbers.evaluate((el) => {
    for (const value of el.querySelectorAll("dd")) value.style.letterSpacing = "0.3em";
  });
  const places = () =>
    numbers
      .locator(".as-numbers-item")
      .evaluateAll((items) =>
        items
          .map(
            (item) =>
              [item.getBoundingClientRect(), item.parentElement!.getBoundingClientRect()] as const,
          )
          .map(([item, all]) => [item.x - all.x, item.y - all.y, item.width].map(Math.round)),
      );
  const before = await places();
  expect(before[1]![1]).toBeGreaterThan(before[0]![1]!);
  const country = chartOf(page, "country");
  await point(country, "DE").click();
  await expect.poll(() => groupsAt(page, 0)).toEqual(["DE"]);
  await settled(page);
  await expect(numbers.locator("dd").first()).not.toContainText("CHF");
  expect(await places()).toEqual(before);
  await point(country, "DE").click();
  await expect(numbers.locator("dd").first()).toContainText("CHF");
  expect(await places()).toEqual(before);
});
