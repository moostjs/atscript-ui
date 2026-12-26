// Section 59: the charts of the page "Sales", read-only. The same file for Vue and React.
// A chart in a saved view is in section 58, as that writes.

import { type Browser, type Locator, type Page, expect, test } from "../fixtures";
import { authFileFor, commitPillInput, MOBILE_VIEWPORT, newFinger, pillByLabel } from "../helpers";
import {
  amount,
  bars,
  chartOf,
  gotoSales,
  groupsAt,
  point,
  points,
  settled,
  shownIn,
  sumOf,
} from "./sales-page";

test.use({ timezoneId: "UTC", locale: "en-US" });

const QUERIES = /\/api\/db\/tables\/sales\/query/u;
const revenue = (page: Page, currency: string): Locator =>
  page
    .getByTestId("sales-numbers")
    .locator("dd")
    .first()
    .locator(".as-numbers-line")
    .filter({ hasText: currency });
const chosen = (chart: Locator) => points(chart, { selected: true });
const pillText = (page: Page, label: string) =>
  pillByLabel(page, label).locator(".as-filter-field-chip");
const currency = (chart: Locator, name: string) => chart.getByRole("button", { name, exact: true });

const middle = async (target: Locator) => {
  const { x, y, width, height } = (await target.boundingBox())!;
  return { x: x + width / 2, y: y + height / 2 };
};

test("59.1 a click filters the numbers, the groups and the other chart; a second one takes it back", async ({
  page,
}) => {
  await gotoSales(page);
  const [month, country] = [chartOf(page, "month"), chartOf(page, "country")];
  await expect(month.getByRole("listbox", { name: "Revenue by month" })).toBeVisible();
  await expect(country.getByRole("listbox", { name: "Revenue by country" })).toBeVisible();
  const all = { month: await bars(month), country: await bars(country) };
  expect(all.month).toHaveLength(24);
  expect(all.country.map((name) => name.split(":")[0])).toEqual(["DE", "FR", "NL", "empty"]);
  // No numbers but those of the page: both charts add up to them.
  const total = amount(await revenue(page, "€").innerText());
  expect(await sumOf(month)).toBeCloseTo(total, 2);
  expect(await sumOf(country)).toBeCloseTo(total, 2);

  await point(country, "FR").click();
  await expect(pillText(page, "Country")).toHaveText(/FR/u);
  await expect.poll(() => groupsAt(page, 0)).toEqual(["FR"]);
  await settled(page);
  expect(await bars(country)).toEqual(all.country);
  await expect(chosen(country)).toHaveAccessibleName(/^FR:/u);
  const ofFrance = amount((await chosen(country).getAttribute("aria-label"))!);
  await expect.poll(async () => amount(await revenue(page, "€").innerText())).toBe(ofFrance);
  await expect.poll(() => sumOf(month)).toBeCloseTo(ofFrance, 2);

  // Another one in place of the first.
  await point(country, "NL").click();
  await expect.poll(() => groupsAt(page, 0)).toEqual(["NL"]);
  await point(country, "NL").click();
  await expect(chosen(country)).toHaveCount(0);
  await expect.poll(async () => (await groupsAt(page, 0)).length).toBeGreaterThan(3);
  await settled(page);
  await expect(pillText(page, "Country")).toHaveCount(0);
  await expect.poll(() => bars(month)).toEqual(all.month);
});

test("59.2 a click on the group without a value finds exactly its rows", async ({ page }) => {
  await gotoSales(page);
  const country = chartOf(page, "country");
  await point(country, "empty").click();
  await expect.poll(() => groupsAt(page, 0)).toEqual(["empty"]);
  await settled(page);
  const euros = amount((await chosen(country).getAttribute("aria-label"))!);
  await expect.poll(async () => amount(await revenue(page, "€").innerText())).toBe(euros);
});

test("59.3 “this year” limits the months; a click on one and back brings it back", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-06-15T12:00:00Z"));
  await gotoSales(page);
  const month = chartOf(page, "month");
  await commitPillInput(pillByLabel(page, "Sold at"), "year");
  await expect(pillText(page, "Sold at")).toHaveText(/this year/iu);
  await expect.poll(async () => (await bars(month)).length).toBe(12);
  await settled(page);
  await expect(chosen(month)).toHaveCount(0);
  const year = await bars(month);
  expect(year[0]).toMatch(/^January 2026:/u);
  const total = await revenue(page, "€").innerText();

  await point(month, "March 2026").click();
  await expect(pillText(page, "Sold at")).toHaveText(/Mar/u);
  const march = amount((await chosen(month).getAttribute("aria-label"))!.split(":")[1]!);
  await expect.poll(async () => amount(await revenue(page, "€").innerText())).toBe(march);
  await settled(page);
  expect(await bars(month)).toEqual(year);

  await point(month, "March 2026").click();
  await expect(pillText(page, "Sold at")).toHaveText(/this year/iu);
  await expect(revenue(page, "€")).toHaveText(total);
  await settled(page);
  expect(await bars(month)).toEqual(year);
});

test("59.4 another currency filters nothing; “Others” is the rest, and cannot be chosen", async ({
  page,
}) => {
  await gotoSales(page);
  const [month, country] = [chartOf(page, "month"), chartOf(page, "country")];
  const before = { url: page.url(), month: await bars(month) };
  const numbers = await page.getByTestId("sales-numbers").innerText();
  await expect(country.getByRole("group", { name: "Currency" })).toBeVisible();
  await expect(currency(country, "EUR")).toHaveAttribute("aria-pressed", "true");
  await currency(country, "USD").click();
  await expect(currency(country, "USD")).toHaveAttribute("aria-pressed", "true");
  await expect(point(country, "Others")).toHaveCount(1);
  await settled(page);

  expect(await bars(country)).toHaveLength(6);
  const total = amount(await revenue(page, "$").innerText());
  expect(await sumOf(country)).toBeCloseTo(total, 2);
  expect(page.url()).toBe(before.url);
  expect(await bars(month)).toEqual(before.month);
  expect(await page.getByTestId("sales-numbers").innerText()).toBe(numbers);

  await expect(point(country, "Others")).toHaveAttribute("aria-disabled", "true");
  await point(country, "Others").click({ force: true });
  await expect(shownIn(country)).toHaveText(/^Others:/u);
  await expect(chosen(country)).toHaveCount(0);
  expect(page.url()).toBe(before.url);
});

test("59.5 the link holds the choice, and Back takes it back", async ({ page }) => {
  await gotoSales(page);
  const country = chartOf(page, "country");
  const all = await bars(country);
  await point(country, "DE").click();
  await expect.poll(() => decodeURIComponent(page.url())).toContain("country=DE");
  await expect.poll(() => groupsAt(page, 0)).toEqual(["DE"]);

  const other = await page.context().newPage();
  await other.goto(page.url());
  await expect(chosen(chartOf(other, "country"))).toHaveAccessibleName(/^DE:/u);
  await settled(other);
  expect(await bars(chartOf(other, "country"))).toEqual(all);
  await other.close();

  await page.goBack();
  await expect(chosen(country)).toHaveCount(0);
  await expect.poll(async () => (await groupsAt(page, 0)).length).toBeGreaterThan(3);
  await page.goForward();
  await expect(chosen(country)).toHaveAccessibleName(/^DE:/u);
});

test("59.6 with the keyboard alone: one stop, arrows inside, and the focus stays", async ({
  page,
  browserName,
}) => {
  // Safari goes to a button with Option and Tab, unless its settings say otherwise.
  const tab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  await gotoSales(page);
  const [month, country] = [chartOf(page, "month"), chartOf(page, "country")];
  // The currencies, the tools of the page, the points.
  await page.getByRole("button", { name: "Trend" }).focus();
  await page.keyboard.press(tab);
  await expect(point(month, "January 2025")).toBeFocused();
  await expect(shownIn(month)).toHaveText(/^January 2025:/u);
  await page.keyboard.press("ArrowRight");
  await expect(point(month, "February 2025")).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowRight");
  await expect(point(month, "December 2026")).toBeFocused();
  // On to what stands behind the chart, not through 24 columns.
  await page.keyboard.press(tab);
  await expect(month.locator(":focus")).toHaveCount(0);
  await expect(page.getByTestId("sales-charts").locator(":focus")).toHaveCount(1);
  await expect(shownIn(month)).toHaveText("");
  await page.getByRole("button", { name: "Pie" }).focus();
  await page.keyboard.press(tab);
  await expect(point(country, "DE")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(point(country, "FR")).toBeFocused();
  await expect(chosen(country)).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(chosen(country)).toHaveAccessibleName(/^FR:/u);
  await expect.poll(() => groupsAt(page, 0)).toEqual(["FR"]);
  await settled(page);
  await expect(point(country, "FR")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(chosen(country)).toHaveCount(0);
  await expect.poll(async () => (await groupsAt(page, 0)).length).toBeGreaterThan(3);
  await settled(page);
  await expect(point(country, "FR")).toBeFocused();
});

test("59.7 the head names the point under the pointer, and nothing moves", async ({ page }) => {
  await gotoSales(page);
  const country = chartOf(page, "country");
  const list = country.getByRole("listbox");
  const place = await list.boundingBox();
  await expect(shownIn(country)).toHaveText("");
  await point(country, "NL").hover();
  await expect(shownIn(country)).toHaveText(/^NL:\s*€/u);
  expect(await list.boundingBox()).toEqual(place);
  await page.getByRole("heading", { name: "Sales" }).hover();
  await expect(shownIn(country)).toHaveText("");
});

const phone = (browser: Browser) =>
  browser.newContext({
    storageState: authFileFor("admin"),
    viewport: MOBILE_VIEWPORT,
    hasTouch: true,
    timezoneId: "UTC",
  });
const top = async (target: Locator) => (await target.boundingBox())!.y;

test("59.8 a finger slides over the columns and chooses where it lifts; a scroll chooses nothing", async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "touch events come over CDP");
  const context = await phone(browser);
  const page = await context.newPage();
  await gotoSales(page);
  const area = page.getByTestId("sales-page");
  const [month, country] = [chartOf(page, "month"), chartOf(page, "country")];
  // Numbers, charts, table, one below the other, and nothing sticks out.
  const order = [
    await top(page.getByTestId("sales-numbers")),
    await top(month),
    await top(country),
    await top(page.getByTestId("sales-groups")),
  ];
  expect(order).toEqual(order.toSorted((a, b) => a - b));
  expect(await area.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);

  await country.scrollIntoViewIfNeeded();
  const finger = await newFinger(page);
  await finger.down(await middle(point(month, "February 2025")));
  await expect(shownIn(month)).toHaveText(/^February 2025:/u);
  await finger.moveTo(await middle(point(month, "October 2025")));
  await expect(shownIn(month)).toHaveText(/^October 2025:/u);
  await expect(chosen(month)).toHaveCount(0);
  await finger.up();
  await expect(chosen(month)).toHaveAccessibleName(/^October 2025:/u);
  await settled(page);
  const url = page.url();
  await expect(pillText(page, "Sold at")).toHaveText(/Oct/u);

  // Up and down it scrolls the page, on columns and on bars.
  for (const from of [point(month, "May 2026"), point(country, "DE")]) {
    await from.scrollIntoViewIfNeeded();
    const scroll = () => area.evaluate((el) => el.scrollTop);
    const before = await scroll();
    const at = await middle(from);
    await finger.down(at);
    await finger.moveTo({ x: at.x, y: at.y + 160 });
    await finger.up();
    await expect.poll(scroll).toBeLessThan(before);
    await expect(chosen(month)).toHaveAccessibleName(/^October 2025:/u);
    await expect(chosen(country)).toHaveCount(0);
  }
  expect(page.url()).toBe(url);

  await point(country, "FR").tap();
  await expect(chosen(country)).toHaveAccessibleName(/^FR:/u);
  await context.close();
});

test("59.9 without an answer each chart says so, and is asked again by itself", async ({
  page,
}) => {
  // Not the error dialog of the page: that is for a server that fails.
  await page.route(QUERIES, (route) =>
    route.fulfill({ status: 400, json: { statusCode: 400, message: "no totals today" } }),
  );
  await page.goto("/sales");
  const [month, country] = [chartOf(page, "month"), chartOf(page, "country")];
  for (const chart of [month, country]) {
    await expect(chart.getByRole("alert")).toContainText("The chart could not be loaded.");
    await expect(chart.getByTitle("no totals today")).toBeVisible();
    await expect(points(chart)).toHaveCount(0);
  }
  await page.unroute(QUERIES);
  await month.getByRole("button", { name: "Try again" }).click();
  await expect(points(month)).toHaveCount(24);
  await expect(month.getByRole("alert")).toHaveCount(0);
  await expect(country.getByRole("alert")).toHaveCount(1);
  await country.getByRole("button", { name: "Try again" }).click();
  await expect(points(country)).toHaveCount(4);
});

test("59.9b the focus of “Try again” goes to the bars and to the numbers, not to the page", async ({
  page,
}) => {
  await page.route(QUERIES, (route) =>
    route.fulfill({ status: 400, json: { statusCode: 400, message: "no totals today" } }),
  );
  await page.goto("/sales");
  const country = chartOf(page, "country");
  const numbers = page.getByTestId("sales-numbers");
  await expect(country.getByRole("alert")).toBeVisible();
  const press = async (area: Locator) => {
    await area.getByRole("button", { name: "Try again" }).focus();
    await page.keyboard.press("Enter");
  };
  // Again without an answer: the button stays, and keeps it.
  const failed = page.waitForResponse(QUERIES);
  await press(country);
  await failed;
  await expect(country.getByRole("button", { name: "Try again" })).toBeFocused();
  await page.unroute(QUERIES);
  await press(country);
  await expect(point(country, "DE")).toBeFocused();
  await press(numbers);
  await expect(numbers).toBeFocused();
  // Only for as long as they have it.
  await currency(country, "EUR").focus();
  await expect(numbers).not.toHaveAttribute("tabindex", /.*/u);
});

test("59.10 a filter without rows says so, and the bars come back with the rows", async ({
  page,
}) => {
  await page.goto("/sales?country=XX");
  const month = chartOf(page, "month");
  await expect(month).toContainText("No matching values");
  await expect(points(month)).toHaveCount(0);
  await pillText(page, "Country").getByRole("button").click();
  await expect(points(month)).toHaveCount(24);
});

test("59.11 a viewer has the bars of the own countries", async ({ browser }) => {
  const context = await browser.newContext({ storageState: authFileFor("viewer") });
  const page = await context.newPage();
  await gotoSales(page);
  const country = chartOf(page, "country");
  const names = (await bars(country)).map((name) => name.split(":")[0]);
  expect(names).toEqual(["DE", "FR"]);
  const total = amount(await revenue(page, "€").innerText());
  expect(await sumOf(country)).toBeCloseTo(total, 2);
  expect(await sumOf(chartOf(page, "month"))).toBeCloseTo(total, 2);
  await context.close();
});

test("59.12 a choice moves nothing: a second click at the same spot takes it back", async ({
  page,
}) => {
  await gotoSales(page);
  const country = chartOf(page, "country");
  await currency(country, "USD").click();
  await expect(point(country, "US")).toHaveCount(1);
  await settled(page);
  const places = () =>
    Promise.all(
      [country, page.getByTestId("sales-groups"), page.getByTestId("sales-numbers")].map((area) =>
        area.boundingBox(),
      ),
    );
  const before = await places();
  const { x, y } = await middle(point(country, "US"));
  await page.mouse.click(x, y);
  // One currency is left of four.
  await expect.poll(() => groupsAt(page, 0)).toEqual(["US"]);
  await settled(page);
  await expect(
    page.getByTestId("sales-numbers").locator("dd").first().locator(".as-numbers-line"),
  ).toHaveCount(1);
  expect(await places()).toEqual(before);
  await page.mouse.click(x, y);
  await expect(chosen(country)).toHaveCount(0);
  await expect.poll(async () => (await groupsAt(page, 0)).length).toBeGreaterThan(3);
  await settled(page);
  expect(await places()).toEqual(before);
});

test("59.13 a user who may not see a field gets no chart by it", async ({ page }) => {
  // The definition as a server without this field has it.
  await page.route(/\/api\/db\/tables\/sales\/meta/u, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    delete body.type.type.props.country;
    delete body.fields.country;
    await route.fulfill({ response, json: body });
  });
  await gotoSales(page, "?$group=channel");
  await expect(points(chartOf(page, "month"))).toHaveCount(24);
  await expect(page.getByTestId("sales-charts").getByRole("figure")).toHaveCount(1);
  await expect(chartOf(page, "country")).toHaveCount(0);
});
