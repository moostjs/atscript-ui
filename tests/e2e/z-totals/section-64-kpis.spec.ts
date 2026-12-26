// Section 64: the key figures of the page "Sales", read-only. The same file for Vue and React.
// Their currency in the charts is in 59.4 and 59.12, a server without an answer in 57.14 and 59.9b.

import { type Locator, type Page, expect, test } from "../fixtures";
import { authFileFor, commitPillInput, MOBILE_VIEWPORT, newFinger, pillByLabel } from "../helpers";
import {
  amount,
  bars,
  chartOf,
  currency,
  gotoSales,
  groupsAt,
  kpi,
  kpiNumber,
  kpis,
  point,
  settled,
  startSales,
} from "./sales-page";

test.use({ timezoneId: "UTC", locale: "en-US" });

/** In the middle of a month and of a year: a running period ends here. */
const NOW = "2026-10-09T14:40:00Z";
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date(NOW)));

const QUERIES = /\/api\/db\/tables\/sales\/query/u;
const NAMES = ["Revenue", "Sales", "Average price", "Shipping cost"];

const names = (page: Page) => kpis(page).locator(".as-kpi-name");
const period = (page: Page) => kpis(page).locator(".as-kpis-period");
const change = (page: Page, name: string) => kpi(page, name).locator(".as-kpi-change");
const badge = (page: Page, name: string) => kpi(page, name).locator(".as-status-badge");
const line = (page: Page, name: string) => kpi(page, name).locator(".as-kpi-line");
const bones = (page: Page) => kpis(page).locator(".as-kpi-bone");
const heightOf = async (target: Locator) => (await target.boundingBox())!.height;
const middle = async (target: Locator) => {
  const { x, y, width, height } = (await target.boundingBox())!;
  return { x: x + width / 2, y: y + height / 2 };
};
/** All changes and lines are there. */
const compared = async (page: Page) => {
  await expect(kpis(page).locator(".as-kpi-line path.as-chart-line")).toHaveCount(4);
  await expect(kpis(page).locator(".as-kpi-change .as-status-badge")).toHaveCount(4);
};

/** Holds back the answers for totals until it is called. */
async function hold(page: Page): Promise<() => Promise<void>> {
  let open = () => {};
  const isOpen = new Promise<void>((resolve) => (open = resolve));
  await page.route(QUERIES, async (route) => {
    await isOpen;
    await route.fallback();
  });
  // The route stays: a request that is sent just while it is taken away would never be answered.
  return async () => open();
}

const PRICED = "sum(revenue):revenue,avg(price):price,sum(shippingCost):shipping";
/** What the server says of the euros from `from` until just before `to`. */
async function eurosOf(page: Page, from: string, to: string, fields = PRICED) {
  const range = `soldAt>=${Date.parse(from)}&soldAt<${Date.parse(to)}`;
  const read = async (query: string) => {
    const url = `/api/db/tables/sales/query?${encodeURI(`${range}&${query}`)}`;
    const response = await page.request.get(url);
    expect(response.ok(), await response.text()).toBe(true);
    return ((await response.json()) as Record<string, string | number>[])[0]!;
  };
  const euros = await read(`currency=EUR&$select=currency,${fields}&$groupBy=currency`);
  const { rows } = await read("$select=count(*):rows");
  return {
    Revenue: Number(euros.revenue),
    Sales: Number(rows),
    "Average price": Number(euros.price),
    "Shipping cost": Number(euros.shipping),
  } as Record<string, number>;
}

test("64.1 this year until now against the same days last year, better or worse", async ({
  page,
}) => {
  await startSales(page);
  await expect(pillByLabel(page, "Sold at").locator(".as-filter-field-chip")).toHaveText(
    /this year/iu,
  );
  await expect(names(page)).toHaveText(NAMES);
  await expect(period(page)).toHaveText(
    /^Jan 1\s–\sOct 9, 2026 compared with Jan 1\s–\sOct 9, 2025\. Lines: Oct 2025\s–\sSep 2026\.$/u,
  );
  await compared(page);
  await expect(kpis(page).locator(".as-kpi-ref")).toHaveText([
    "EUR",
    "all currencies",
    "EUR",
    "EUR",
  ]);

  const now = await eurosOf(page, "2026-01-01T00:00:00Z", NOW);
  const before = await eurosOf(page, "2025-01-01T00:00:00Z", "2025-10-09T14:40:00Z");
  for (const name of NAMES) {
    expect(await kpiNumber(page, name)).toBeCloseTo(now[name]!, 1);
    const part = now[name]! / before[name]! - 1;
    const text = await badge(page, name).innerText();
    expect(amount(text) / 100).toBeCloseTo(part, 2);
    const isMore = part > 0;
    expect(text.trim().startsWith("+")).toBe(isMore);
    const from = (await change(page, name).locator(".as-kpi-note").innerText()).replace("from", "");
    expect(Math.abs(amount(from) - before[name]!)).toBeLessThan(1);
    // No cents from 1,000 on; the tooltip has them.
    await expect(kpi(page, name).locator(".as-kpi-amount")).toHaveText(
      name === "Average price" ? /^€\d+\.\d\d$/u : /^€?\d+,\d{3}$/u,
    );
  }

  // Our sales grow, and shipping gets dearer.
  await expect(badge(page, "Revenue")).toHaveAttribute("data-as-status", "good");
  await expect(badge(page, "Revenue").getByRole("img", { name: "Good" })).toBeVisible();
  await expect(badge(page, "Shipping cost")).toHaveAttribute("data-as-status", "error");
  // Neither is better: grey, without an icon.
  await expect(badge(page, "Average price")).toHaveAttribute("data-as-status", "neutral");
  await expect(badge(page, "Average price").locator(".as-status-icon")).toHaveCount(0);
});

test("64.2 a click on a tile shows its number in the charts, and asks nothing for the tiles", async ({
  page,
}) => {
  await startSales(page);
  await compared(page);
  const tiles = kpis(page).locator(".as-kpi[aria-pressed=true]");
  await expect(tiles).toHaveCount(1);
  await expect(tiles).toContainText("Revenue");
  await expect(chartOf(page, "month").getByRole("listbox")).toHaveAccessibleName(
    "Revenue by month",
  );

  await kpi(page, "Shipping cost").click();
  await expect(tiles).toHaveCount(1);
  await expect(tiles).toContainText("Shipping cost");
  for (const by of ["month", "country"] as const) {
    await expect(chartOf(page, by).getByRole("listbox")).toHaveAccessibleName(
      `Shipping cost by ${by}`,
    );
  }
  await expect
    .poll(async () => (await bars(chartOf(page, "country")))[0])
    .toMatch(/^DE: €\d,\d{3}\.\d\d$/u);

  await kpi(page, "Sales").click();
  await expect(chartOf(page, "month").getByRole("listbox")).toHaveAccessibleName("Rows by month");
  // Its last request may still be on its way: that for "Others".
  await expect(page.locator(".as-chart-busy")).toHaveCount(0);
  // The chosen one again: it stays.
  const asked: string[] = [];
  page.on("request", (r) => QUERIES.test(r.url()) && asked.push(r.url()));
  await kpi(page, "Sales").click();
  await expect(tiles).toContainText("Sales");
  expect(asked).toEqual([]);
  await expect(bones(page)).toHaveCount(0);
});

test("64.3 with the keyboard: Tab goes from tile to tile, Enter and Space choose, the focus stays", async ({
  page,
  browserName,
}) => {
  // Safari goes to a button with Option and Tab, unless its settings say otherwise.
  const tab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  await startSales(page);
  await compared(page);
  await kpi(page, "Revenue").focus();
  await page.keyboard.press(tab);
  await expect(kpi(page, "Sales")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(kpi(page, "Sales")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press(tab);
  await page.keyboard.press("Space");
  await expect(kpi(page, "Average price")).toHaveAttribute("aria-pressed", "true");
  await expect(kpi(page, "Average price")).toBeFocused();
  await page.keyboard.press(tab);
  await expect(kpi(page, "Shipping cost")).toBeFocused();
  // New numbers under the focus.
  const before = await kpiNumber(page, "Shipping cost");
  await page.getByRole("button", { name: "Refresh" }).evaluate((el: HTMLElement) => el.click());
  await settled(page);
  await expect(kpi(page, "Shipping cost")).toBeFocused();
  expect(await kpiNumber(page, "Shipping cost")).toBe(before);
});

for (const [width, height] of [
  [1280, 900],
  [820, 1100],
  [390, 844],
] as const) {
  test(`64.4 as high while it loads, after an error, with a comparison and without one: ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const release = await hold(page);
    await page.goto("/sales");
    await expect(names(page)).toHaveText(NAMES);
    await expect(kpis(page)).toHaveAttribute("aria-busy", "true");
    // A number, a change and a line in each.
    await expect(bones(page)).toHaveCount(12);
    const tiles = kpis(page).locator(".as-kpis-tiles");
    const loading = await heightOf(tiles);
    await release();
    await compared(page);
    await expect(bones(page)).toHaveCount(0);
    await expect(kpis(page)).not.toHaveAttribute("aria-busy", /.*/u);
    expect(await heightOf(tiles)).toBe(loading);
    // Nothing is cut or lies over something else.
    for (const name of NAMES) {
      const [card, number] = await Promise.all([
        kpi(page, name).boundingBox(),
        kpi(page, name).locator(".as-kpi-amount-text").boundingBox(),
      ]);
      expect(number!.x + number!.width).toBeLessThanOrEqual(card!.x + card!.width);
    }

    await page.route(QUERIES, (route) =>
      route.fulfill({ status: 400, json: { statusCode: 400, message: "no totals today" } }),
    );
    await page.getByRole("button", { name: "Refresh" }).click();
    const alert = kpis(page).getByRole("alert");
    await expect(alert).toContainText("The key figures could not be loaded.");
    await expect(alert.getByTitle("no totals today")).toBeVisible();
    expect(await heightOf(tiles)).toBe(loading);
    expect(await heightOf(alert)).toBeCloseTo(loading, 0);
    await page.unroute(QUERIES);
    await alert.getByRole("button", { name: "Try again" }).click();
    await compared(page);
    await expect(alert).toHaveCount(0);

    await gotoSales(page);
    await expect(kpis(page).locator("path.as-chart-line")).toHaveCount(4);
    await expect(badge(page, "Revenue")).toHaveCount(0);
    expect(await heightOf(tiles)).toBe(loading);
  });
}

test("64.5 they follow a click in a chart; the old numbers fade until the new ones come", async ({
  page,
}) => {
  await startSales(page);
  await compared(page);
  const old = await kpi(page, "Revenue").locator(".as-kpi-amount").innerText();
  const release = await hold(page);
  await point(chartOf(page, "month"), "March 2026").click();
  await expect(kpis(page).locator(".as-kpis-tiles.as-kpis-busy")).toHaveCount(1);
  await expect(kpi(page, "Revenue").locator(".as-kpi-amount")).toHaveText(old);
  await expect(bones(page)).toHaveCount(0);
  await release();
  await expect(period(page)).toContainText("March 2026 compared with March 2025.");
  await compared(page);
  await expect(kpis(page).locator(".as-kpis-busy")).toHaveCount(0);
  const march = await eurosOf(page, "2026-03-01T00:00:00Z", "2026-04-01T00:00:00Z");
  expect(await kpiNumber(page, "Revenue")).toBeCloseTo(march.Revenue!, 1);
  expect(await kpiNumber(page, "Sales")).toBe(march.Sales);

  await point(chartOf(page, "country"), "FR").click();
  await expect.poll(() => groupsAt(page, 0)).toEqual(["FR"]);
  await expect.poll(() => kpiNumber(page, "Sales")).toBeLessThan(march.Sales! / 2);
  await expect(period(page)).toContainText("March 2026 compared with March 2025.");
});

test("64.6 without a comparison it says why, and shows no percentage", async ({ page }) => {
  await gotoSales(page);
  const isPlain = async (why: string) => {
    await expect(period(page)).toContainText(why);
    await settled(page);
    await expect(badge(page, "Revenue")).toHaveCount(0);
    await expect(change(page, "Revenue")).toHaveText("");
  };
  await isPlain("All time. Choose a period to compare it with an earlier one.");
  await commitPillInput(pillByLabel(page, "Sold at"), "year-1");
  await isPlain("2025. There is nothing in 2024 to compare with. Lines:");
  await commitPillInput(pillByLabel(page, "Sold at"), "2026-03");
  await isPlain("Several periods. Choose one to compare it.");
  await expect(kpis(page).locator("path.as-chart-line")).toHaveCount(4);
});

test("64.7 a currency without rows stays in the switch and cannot be chosen; the choice comes back", async ({
  page,
}) => {
  await startSales(page);
  await compared(page);
  await expect(currency(page, "EUR")).toHaveAttribute("aria-pressed", "true");
  await currency(page, "GBP").click();
  await expect(kpi(page, "Revenue").locator(".as-kpi-amount")).toHaveText(/^£/u);
  await expect(kpi(page, "Revenue").locator(".as-kpi-ref")).toHaveText("GBP");
  await expect(kpi(page, "Sales").locator(".as-kpi-ref")).toHaveText("all currencies");
  await expect(line(page, "Revenue").locator("path.as-chart-line")).toHaveCount(1);

  await commitPillInput(pillByLabel(page, "Country"), "FR");
  await expect.poll(() => groupsAt(page, 0)).toEqual(["FR"]);
  await expect(currency(page, "GBP")).toBeDisabled();
  await expect(currency(page, "GBP")).toHaveAttribute("title", "No rows with these filters");
  await expect(currency(page, "EUR")).toHaveAttribute("aria-pressed", "true");
  await expect(kpi(page, "Revenue").locator(".as-kpi-amount")).toHaveText(/^€/u);
  await pillByLabel(page, "Country").locator(".as-filter-field-chip").getByRole("button").click();
  await expect(currency(page, "GBP")).toBeEnabled();
  await expect(currency(page, "GBP")).toHaveAttribute("aria-pressed", "true");
  await expect(kpi(page, "Revenue").locator(".as-kpi-amount")).toHaveText(/^£/u);
});

test("64.8 the pointer on a line names its month in place of the change, and nothing moves", async ({
  page,
}) => {
  await startSales(page);
  await compared(page);
  const [tile, dot] = [kpi(page, "Revenue"), line(page, "Revenue").locator(".as-chart-dot")];
  const said = await change(page, "Revenue").innerText();
  const place = await tile.boundingBox();
  const end = await dot.boundingBox();
  const box = (await line(page, "Revenue").boundingBox())!;
  await page.mouse.move(box.x + 2, box.y + box.height / 2);
  await expect(change(page, "Revenue")).toHaveText(/^Oct 2025: €\d+,\d{3}$/u);
  expect((await dot.boundingBox())!.x).toBeLessThan(end!.x - box.width / 2);
  expect(await tile.boundingBox()).toEqual(place);
  await expect(change(page, "Sales")).not.toContainText("2025");
  await page.mouse.move(box.x + box.width - 2, box.y + box.height / 2);
  await expect(change(page, "Revenue")).toHaveText(/^Sep 2026: €\d+,\d{3}$/u);
  await page.getByRole("heading", { name: "Sales" }).hover();
  await expect.poll(() => change(page, "Revenue").innerText()).toBe(said);
  // It glides back.
  await expect.poll(() => dot.boundingBox()).toEqual(end);
});

test("64.9 on a phone two in a line, nothing sticks out, and a finger on a line only chooses", async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "touch events come over CDP");
  const context = await browser.newContext({
    storageState: authFileFor("admin"),
    viewport: MOBILE_VIEWPORT,
    hasTouch: true,
    timezoneId: "UTC",
    locale: "en-US",
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(NOW));
  await startSales(page);
  await compared(page);
  const places = await Promise.all(NAMES.map((name) => kpi(page, name).boundingBox()));
  expect(places[1]!.y).toBe(places[0]!.y);
  expect(places[2]!.y).toBeGreaterThan(places[0]!.y + places[0]!.height);
  expect(new Set(places.map((place) => place!.width)).size).toBe(1);
  const area = page.getByTestId("sales-page");
  expect(await area.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);

  const said = await change(page, "Sales").innerText();
  await line(page, "Sales").scrollIntoViewIfNeeded();
  const finger = await newFinger(page);
  await finger.down(await middle(line(page, "Sales")));
  expect(await change(page, "Sales").innerText()).toBe(said);
  await finger.up();
  await expect(kpi(page, "Sales")).toHaveAttribute("aria-pressed", "true");
  expect(await change(page, "Sales").innerText()).toBe(said);
  await context.close();
});

test("64.10 a viewer has no tile for the price, and the numbers of the own countries", async ({
  browser,
}) => {
  const context = await browser.newContext({
    storageState: authFileFor("viewer"),
    timezoneId: "UTC",
    locale: "en-US",
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(NOW));
  await startSales(page);
  await expect(names(page)).toHaveText(["Revenue", "Sales", "Shipping cost"]);
  // The server refuses a question for the price.
  const own = await eurosOf(page, "2026-01-01T00:00:00Z", NOW, "sum(revenue):revenue");
  expect(await kpiNumber(page, "Revenue")).toBeCloseTo(own.Revenue!, 1);
  expect(await kpiNumber(page, "Sales")).toBe(own.Sales);
  await context.close();
});

test("64.11 a server without periods: no line and no place for one, the comparison stays", async ({
  page,
}) => {
  await startSales(page);
  await compared(page);
  const withLine = await heightOf(kpi(page, "Revenue"));
  const revenue = await kpiNumber(page, "Revenue");
  await page.route(/\/api\/db\/tables\/sales\/meta/u, async (route) => {
    const response = await route.fetch();
    const { bucketUnits: _, ...body } = await response.json();
    await route.fulfill({ response, json: body });
  });
  await startSales(page, "?$group=country");
  await expect(badge(page, "Revenue")).toHaveCount(1);
  await expect(kpis(page).locator(".as-kpi-line")).toHaveCount(0);
  await expect(period(page)).toHaveText(/compared with Jan 1\s–\sOct 9, 2025\.$/u);
  await expect(kpis(page).getByRole("alert")).toHaveCount(0);
  expect(await kpiNumber(page, "Revenue")).toBe(revenue);
  expect(await heightOf(kpi(page, "Revenue"))).toBeLessThan(withLine - 20);
});

for (const [width, height] of [
  [1280, 900],
  [820, 1100],
  [390, 844],
] as const) {
  test(`64.12 the room around the currencies and the titles of the charts: ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await startSales(page);
    await compared(page);
    const boxOf = async (target: Locator) => (await target.boundingBox())!;
    if (width < 1280) {
      // Below the switch the same as between the tiles.
      const group = await boxOf(kpis(page).getByRole("group", { name: "Currency" }));
      const [first, , third] = await Promise.all(NAMES.map((name) => boxOf(kpi(page, name))));
      const between = third!.y - first!.y - first!.height;
      expect(first!.y - group.y - group.height).toBeCloseTo(between, 0);
    }
    for (const by of ["month", "country"] as const) {
      const chart = chartOf(page, by);
      const [card, title] = [await boxOf(chart), await boxOf(chart.locator(".as-chart-title"))];
      // No room for a switch that is not there.
      expect(title.y - card.y).toBeCloseTo(title.x - card.x, 0);
      expect(title.height).toBeLessThan(24);
    }
    // A chart without key figures before it keeps the room when a filter takes its switch away.
    const heads = await chartOf(page, "month").evaluate((figure) => {
      const place = document.createElement("div");
      place.style.width = `${figure.clientWidth}px`;
      place.innerHTML = figure.outerHTML;
      document.body.append(place);
      const head = place.querySelector(".as-chart-head")!;
      const title = head.querySelector(".as-chart-title")!;
      const alone = head.clientHeight;
      title.insertAdjacentHTML(
        "afterend",
        '<span class="as-segment"><button type="button" class="as-segment-btn">EUR</button></span>',
      );
      const both = [alone, head.clientHeight];
      place.remove();
      return both;
    });
    expect(heads[0]).toBe(heads[1]);
  });
}

for (const [width, height] of [
  [1280, 900],
  [390, 844],
] as const) {
  test(`64.13 a server without totals for a search: said once, and nothing moves: ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.route(/\/api\/db\/tables\/sales\/meta/u, async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: { ...(await response.json()), aggregateSearch: false },
      });
    });
    await startSales(page);
    await compared(page);
    const tiles = kpis(page).locator(".as-kpis-tiles");
    const heights = () =>
      Promise.all([tiles, chartOf(page, "month"), chartOf(page, "country")].map(heightOf));
    const before = await heights();
    const revenue = await kpiNumber(page, "Revenue");
    const asked: string[] = [];
    page.on("request", (r) => QUERIES.test(r.url()) && asked.push(r.url()));
    // The page has no field to search with: by its address, without loading it again.
    await page.evaluate(() => {
      const url = new URL(location.href);
      url.searchParams.set("$search", "tea");
      history.pushState(history.state, "", url);
      dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
    });
    const sentence = "There are no totals while you search.";
    await expect(kpis(page).getByRole("status").filter({ hasText: sentence })).toBeVisible();
    const clear = page.getByRole("button", { name: "Clear search" });
    await expect(clear).toHaveCount(1);
    await expect(page.locator(".as-no-totals")).toHaveCount(
      (await page.locator("figure.as-chart").count()) + 1,
    );
    await expect(page.getByRole("alert")).toHaveCount(0);
    expect(asked).toEqual([]);
    expect(await heights()).toEqual(before);

    await clear.click();
    await settled(page);
    await compared(page);
    expect(await kpiNumber(page, "Revenue")).toBe(revenue);
    await expect(page.getByText(sentence)).toHaveCount(0);
    await expect(page).not.toHaveURL(/search/u);
  });
}
