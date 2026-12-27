// Section 68: the order of what stands in a chart, read-only. Months that are a text, days that are
// a date, and values in their own order. The same file for Vue and React.

import { type Page, expect, test } from "../fixtures";
import { MOBILE_VIEWPORT, pillByLabel } from "../helpers";
import { amount, bars, point, points } from "./sales-page";

test.use({ timezoneId: "UTC", locale: "en-US" });

const chart = (page: Page, name: "month" | "stars" | "day") => page.getByTestId(`chart-${name}`);
const settled = async (page: Page) => {
  await expect(page.getByTestId("chart-order-page").locator("[aria-busy=true]")).toHaveCount(0);
  await expect(page.locator(".as-chart-busy")).toHaveCount(0);
};
async function open(page: Page) {
  await page.goto("/chart-order");
  await expect(points(chart(page, "month")).first()).toBeAttached();
  await expect(points(chart(page, "stars")).first()).toBeAttached();
  await settled(page);
}
const pill = (page: Page, label: string) =>
  pillByLabel(page, label).locator(".as-filter-field-chip");
const monthsOf = async (page: Page) =>
  (await bars(chart(page, "month"))).map((name) => name.split(":")[0]);

const LAST_12 = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
].map((month) => `${month} 2026`);

test("68.1 months that are a text stand in the order of time; the title says that older ones are missing", async ({
  page,
}) => {
  await open(page);
  const month = chart(page, "month");
  expect(await monthsOf(page)).toEqual([...LAST_12, "empty"]);
  await expect(month.locator(".as-chart-title")).toHaveText(
    /^Order value by month\s+· only the last 12$/u,
  );
  // The dot is for the eye.
  await expect(month.getByRole("listbox")).toHaveAccessibleName(
    /^Order value by month\s+only the last 12$/u,
  );
  // Nobody ordered in August.
  await expect(point(month, "August 2026")).toHaveAccessibleName("August 2026: €0.00");
  await expect(point(month, "August 2026").locator(".as-chart-fill")).toHaveCount(0);
  const [july, august, september] = await Promise.all(
    ["July 2026", "August 2026", "September 2026"].map(
      async (name) => (await point(month, name).boundingBox())!,
    ),
  );
  expect(august!.x).toBeGreaterThan(july!.x);
  expect(september!.x).toBeGreaterThan(august!.x);
  expect(august!.width).toBeCloseTo(july!.width, 0);
});

test("68.2 a click filters the page by the text of the month; a second one takes it back", async ({
  page,
}) => {
  await open(page);
  const month = chart(page, "month");
  const all = await bars(chart(page, "stars"));
  await point(month, "November 2026").click();
  await expect(pill(page, "Order month")).toHaveText(/2026-11/u);
  await expect(points(month, { selected: true })).toHaveAccessibleName(/^November 2026:/u);
  await expect
    .poll(async () => {
      const names = await bars(chart(page, "stars"));
      return names.reduce((sum, name) => sum + amount(name.split(":")[1]!), 0);
    })
    .toBe(6);
  // This chart keeps its months.
  expect(await monthsOf(page)).toEqual([...LAST_12, "empty"]);
  await point(month, "November 2026").click();
  await expect(pill(page, "Order month")).toHaveCount(0);
  await expect.poll(() => bars(chart(page, "stars"))).toEqual(all);
});

test("68.3 the other currency has months of its own", async ({ page }) => {
  await open(page);
  const month = chart(page, "month");
  await month.getByRole("button", { name: "USD", exact: true }).click();
  await expect(point(month, "November 2026")).toHaveAccessibleName(/: \$/u);
  await settled(page);
  expect(await monthsOf(page)).toEqual(LAST_12);
});

test("68.4 stars in their own order, days in the order of time", async ({ page }) => {
  await open(page);
  const stars = await bars(chart(page, "stars"));
  expect(stars.map((name) => name.split(":")[0])).toEqual(["1", "2", "3", "4", "5"]);
  await expect(chart(page, "stars").locator(".as-chart-title-note")).toHaveCount(0);
  const days = await bars(chart(page, "day"));
  expect(days).toHaveLength(31);
  expect(days.at(-1)).toBe("Dec 28, 2026: 1");
  await expect(chart(page, "day").locator(".as-chart-title-note")).toHaveText(/only the last 31$/u);
});

/** Whether the dot before the words can be seen: past the edge it is cut off. */
const hasDot = (page: Page) =>
  chart(page, "month")
    .locator(".as-chart-title-note > [aria-hidden]")
    .evaluate((dot) => {
      const line = dot.closest(".as-chart-title-noted")!;
      const isInside = dot.getBoundingClientRect().right > line.getBoundingClientRect().left + 1;
      return isInside || getComputedStyle(line).overflowX !== "clip";
    });

test("68.5 on a phone nothing goes past the edge, and the title wraps", async ({ page }) => {
  await open(page);
  expect(await hasDot(page)).toBe(true);
  await page.setViewportSize(MOBILE_VIEWPORT);
  const width = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(width).toBeLessThanOrEqual(0);
  const month = chart(page, "month");
  const [figure, title] = await Promise.all([
    month.boundingBox(),
    month.locator(".as-chart-title-noted").boundingBox(),
  ]);
  expect(title!.x + title!.width).toBeLessThanOrEqual(figure!.x + figure!.width);
  // Below the title, together and without the dot.
  expect(await hasDot(page)).toBe(false);
  const lines = await month
    .locator(".as-chart-title-note")
    .evaluate(
      (note) => note.getBoundingClientRect().height / parseFloat(getComputedStyle(note).lineHeight),
    );
  expect(Math.round(lines)).toBe(1);
});
