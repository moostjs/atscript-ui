// Section 57: the table with totals of the page "Sales", read-only. The same file for Vue and React.
// Saved views are in section 58, as they write.

import { type Locator, type Page, expect, test } from "../fixtures";
import {
  applyConfig,
  authFileFor,
  commitPillInput,
  configDialog,
  configTabTrigger,
  MOBILE_VIEWPORT,
  openConfigDialog,
  pillByLabel,
} from "../helpers";
import {
  addButton,
  amount,
  cellLines,
  chip,
  chips,
  chooseInHeader,
  chosen,
  chosenTexts,
  gotoSales,
  group,
  groupsAt,
  kpi,
  kpis,
  openMenu,
  openPanel,
  settled,
  table,
  toggle,
  totalHeader,
  totalsButton,
  rowsIn,
} from "./sales-page";

// A sale of the last evening of a year is one of the next year further east.
test.use({ timezoneId: "UTC", locale: "en-US" });

const COUNTRIES = ["empty", "CH", "DE", "FR", "GB", "NL", "US"];
const CHANNELS = ["Partner", "Store", "Web shop"];
const ROWS = 3;
const QUERIES = /\/api\/db\/tables\/sales\/query/u;

/** Lets the requests for totals that `fits` fail until it is undone. */
async function failWhere(page: Page, fits: (url: string) => boolean): Promise<() => Promise<void>> {
  await page.route(QUERIES, (route) =>
    fits(decodeURIComponent(route.request().url()))
      ? route.fulfill({ status: 400, json: { statusCode: 400, message: "no totals today" } })
      : route.fallback(),
  );
  return () => page.unroute(QUERIES);
}

test("57.1 groups open level by level, and close; the page asks for no single rows", async ({
  page,
}) => {
  const rows: string[] = [];
  page.on("request", (r) => r.url().includes("/tables/sales/pages") && rows.push(r.url()));
  await gotoSales(page);
  expect(await groupsAt(page, 0)).toEqual(COUNTRIES);
  await expect(group(page, "DE")).toHaveAttribute("aria-expanded", "false");
  await toggle(page, "DE");
  await expect(group(page, "DE")).toHaveAttribute("aria-expanded", "true");
  expect(await groupsAt(page, 1)).toEqual(CHANNELS);
  await expect(page.getByRole("status").filter({ hasText: "DE: 3 groups" })).toHaveCount(1);
  await toggle(page, "DE / Store");
  expect((await groupsAt(page, 2)).slice(0, 2)).toEqual(["January 2025", "February 2025"]);
  // The groups in a group add up to it.
  const parts = await Promise.all(
    CHANNELS.map((channel) => cellLines(page, `DE / ${channel}`, ROWS).innerText()),
  );
  const sum = parts.reduce((all, text) => all + amount(text), 0);
  expect(sum).toBe(amount(await cellLines(page, "DE", ROWS).innerText()));
  await toggle(page, "DE");
  expect(await groupsAt(page, 1)).toEqual([]);
  expect(rows).toEqual([]);
});

test("57.2 open all and close all", async ({ page }) => {
  await gotoSales(page, "?$group=country,channel");
  await page.getByRole("button", { name: "Open all" }).click();
  await settled(page);
  expect(await groupsAt(page, 1)).toHaveLength(COUNTRIES.length * CHANNELS.length);
  // But no single rows.
  const closed = table(page).locator("tbody [aria-expanded=false]");
  await expect(closed).toHaveCount(COUNTRIES.length * CHANNELS.length);
  await page.getByRole("button", { name: "Close all" }).click();
  expect(await groupsAt(page, 1)).toEqual([]);
});

test("57.2b open all stops after 100 groups and says how to go on", async ({ page }) => {
  await gotoSales(page, "?$group=soldAt:day,country,channel&$totals=count(*)");
  const all = page.getByRole("button", { name: "Open all" });
  const note = page.locator(".as-grouping-bar-note");
  const open = table(page).locator("tbody [aria-expanded=true]");
  await all.click();
  await expect(note).toHaveText("Opened the first 100 groups. Press Open all again for more.");
  await expect(page.getByRole("status").filter({ hasText: "Press Open all again" })).toHaveCount(1);
  await expect(open).toHaveCount(100);
  await settled(page);
  await all.click();
  await expect.poll(() => open.count()).toBeGreaterThan(100);
  await page.getByRole("button", { name: "Close all" }).click();
  await expect(note).toHaveCount(0);
  await expect(open).toHaveCount(0);
});

test("57.3 more groups: loaded behind the last one, and the first new one has the focus", async ({
  page,
}) => {
  await gotoSales(page, "?$group=soldAt:day&$totals=count(*)");
  expect(await groupsAt(page, 0)).toHaveLength(50);
  await table(page).getByRole("button", { name: "More groups" }).click();
  await expect.poll(async () => (await groupsAt(page, 0)).length).toBe(100);
  const texts = await groupsAt(page, 0);
  expect(new Set(texts).size).toBe(100);
  await expect(group(page, texts[50]!)).toBeFocused();
});

test("57.4 two currencies: a line for each, and why the table cannot be sorted by them", async ({
  page,
}) => {
  await gotoSales(page);
  await expect(cellLines(page, "DE", 0)).toHaveText([/^€[\d,.]+$/u, /^\$[\d,.]+$/u]);
  await expect(cellLines(page, "DE", ROWS)).toHaveCount(1);
  const header = totalHeader(page, "Revenue").getByRole("button");
  await expect(header).toHaveAccessibleName("Revenue");
  const menu = await openMenu(page, header);
  await expect(header).toHaveAttribute("aria-expanded", "true");
  const [largest, smallest] = ["Largest first", "Smallest first"].map((name) =>
    menu.getByRole("menuitemradio", { name }),
  );
  await expect(largest!).toHaveAttribute("aria-disabled", "true");
  await expect(largest!).toContainText("Filter by one currency first");
  await expect(smallest!).toHaveAccessibleDescription("Filter by one currency first");
  // Playwright waits for an entry with `aria-disabled` to be enabled; a user does not.
  await smallest!.click({ force: true });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(header).toBeFocused();
  await expect(totalHeader(page, "Revenue")).not.toHaveAttribute("aria-sort", /.*/u);
});

test("57.5 with one currency left the table sorts by the amount", async ({ page }) => {
  await gotoSales(page);
  await commitPillInput(pillByLabel(page, "Currency"), "EUR");
  await expect(cellLines(page, "DE", 0)).toHaveCount(1);
  await settled(page);
  const th = totalHeader(page, "Revenue");
  const amounts = async () =>
    Promise.all(
      (await groupsAt(page, 0)).map(async (c) => amount(await cellLines(page, c, 0).innerText())),
    );
  await chooseInHeader(page, "Revenue", "Largest first");
  await expect(th).toHaveAttribute("aria-sort", "descending");
  await settled(page);
  const down = await amounts();
  expect(down.length).toBeGreaterThan(3);
  expect(down).toEqual(down.toSorted((a, b) => b - a));
  await chooseInHeader(page, "Revenue", "Smallest first");
  await expect(th).toHaveAttribute("aria-sort", "ascending");
  await settled(page);
  expect(await amounts()).toEqual(down.toReversed());
});

test("57.6 a level gets another period, another place, is taken out and added", async ({
  page,
}) => {
  await gotoSales(page, "?$group=country,soldAt:month");
  let menu = await openMenu(page, chip(page, "Sold at").getByRole("button").first());
  await expect(menu.getByRole("menuitemradio", { name: "Month" })).toBeChecked();
  await menu.getByRole("menuitemradio", { name: "Year" }).click();
  await expect(chip(page, "Sold at")).toContainText("Year");
  await expect(chip(page, "Sold at").getByRole("button").first()).toBeFocused();
  await settled(page);
  await toggle(page, "DE");
  expect(await groupsAt(page, 1)).toEqual(["2025", "2026"]);

  menu = await openMenu(page, chip(page, "Sold at").getByRole("button").first());
  await menu.getByRole("menuitem", { name: "One level up" }).click();
  await expect(chips(page).first()).toContainText("Sold at");
  await expect(chip(page, "Sold at").getByRole("button").first()).toBeFocused();
  await settled(page);
  expect(await groupsAt(page, 0)).toEqual(["2025", "2026"]);

  const panel = await openPanel(page, page.getByRole("button", { name: "Add group" }));
  await addButton(panel, "Product line").click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add group" })).toBeFocused();
  await expect(chips(page)).toHaveCount(3);
  await page.getByRole("button", { name: "Remove Sold at" }).click();
  await expect(chips(page)).toHaveCount(2);
  await expect(chip(page, "Country").getByRole("button").first()).toBeFocused();
  await settled(page);
  expect(await groupsAt(page, 0)).toEqual(COUNTRIES);
  await page.getByRole("button", { name: "Remove Country" }).click();
  await page.getByRole("button", { name: "Remove Product line" }).click();
  await expect(page.getByRole("button", { name: "Add a group" })).toBeFocused();
  // No group chosen: the totals alone, and some to choose.
  await settled(page);
  await expect(table(page).locator("tbody tr")).toHaveCount(1);
  await expect(table(page).locator("tfoot td").nth(ROWS)).toHaveText("3,000");
  const note = table(page).locator("tbody tr");
  await expect(note).toContainText("Choose what to split the totals by.");
  await note.getByRole("button", { name: "Country" }).click();
  await expect(chips(page)).toHaveText(["Country"]);
  await expect(totalHeader(page, "Group").getByRole("button")).toBeFocused();
});

test("57.7 a chip dragged in front of another one", async ({ page }) => {
  await gotoSales(page);
  await chip(page, "Channel").dragTo(chip(page, "Country"), { targetPosition: { x: 4, y: 10 } });
  await expect(chips(page).first()).toContainText("Channel");
  await settled(page);
  expect(await groupsAt(page, 0)).toEqual(CHANNELS);
});

test("57.8 the panel of the totals works at once, and stays open", async ({ page }) => {
  await gotoSales(page);
  const button = totalsButton(page);
  await expect(button).toContainText("4");
  const panel = await openPanel(page, button);
  await addButton(panel, "Parcels").click();
  expect(await chosenTexts(panel)).toEqual([
    "Revenue Sum",
    "Price Average",
    "Quantity Sum",
    "Rows Count",
    "Parcels Sum",
  ]);
  await panel.getByRole("button", { name: "Remove Quantity" }).click();
  await expect(panel.getByRole("button", { name: "Remove Rows" })).toBeFocused();
  await expect(panel).toBeVisible();
  await expect(table(page).locator("thead .as-th-label")).toHaveText([
    "Group",
    "Revenue",
    "Price Average",
    "Rows",
    "Parcels",
  ]);
  await settled(page);
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(button).toBeFocused();

  const settings = page.getByTestId("sales-groups").getByRole("button", { name: "Table Settings" });
  await settings.click();
  await expect(configTabTrigger(configDialog(page), "groups")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.keyboard.press("Escape");
  await expect(configDialog(page)).toHaveCount(0);
  await expect(settings).toBeFocused();
});

test("57.9 the settings: levels, their period and the totals, written by Apply", async ({
  page,
}) => {
  await gotoSales(page);
  const dialog = await openConfigDialog(page, "groups");
  await expect(dialog.getByRole("tab")).toHaveText([/^\s*Groups and totals\s*$/u, /Filters/u]);
  const [by, totals] = ["Group by", "Totals"].map((name) =>
    dialog.getByRole("region", { name, exact: true }),
  ) as [Locator, Locator];
  await by.getByRole("button", { name: "Remove Channel" }).click();
  const menu = await openMenu(page, by.getByRole("button", { name: "Sold at, Period: Month" }));
  await menu.getByRole("menuitemradio", { name: "Quarter" }).click();
  await totals.getByRole("button", { name: "Remove Price Average" }).click();
  expect(await chosenTexts(by)).toEqual(["Country", "Sold at Quarter"]);
  expect(await chosenTexts(totals)).toEqual(["Revenue Sum", "Quantity Sum", "Rows Count"]);
  await expect(chips(page)).toHaveCount(3);
  await applyConfig(dialog);
  await expect(chips(page)).toHaveCount(2);
  await expect(chip(page, "Sold at")).toContainText("Quarter");
  await settled(page);
  await expect(totalHeader(page, "Price")).toHaveCount(0);
  await toggle(page, "DE");
  expect((await groupsAt(page, 1))[0]).toBe("Q1 2025");
});

test("57.10 the rows of a group: as many as the group has, and the focus goes back", async ({
  page,
}) => {
  await gotoSales(page, "?$group=country,channel");
  await rowsIn(page, "Dialog");
  await commitPillInput(pillByLabel(page, "Currency"), "EUR");
  await expect(cellLines(page, "DE", 0)).toHaveCount(1);
  await toggle(page, "DE");
  const count = await cellLines(page, "DE / Store", 3).innerText();
  await group(page, "DE / Store").click();
  const dialog = page.locator(".as-group-rows-dialog-content");
  await expect(dialog.getByRole("heading")).toHaveText("DE / Store");
  await expect(dialog.locator(".as-group-rows-dialog-sub")).toHaveText(`${count} rows`);
  await expect(dialog).toHaveAccessibleDescription(`${count} rows`);
  await expect(dialog.locator("tbody tr").first()).toContainText("Store");
  await expect(dialog.locator("tbody tr").first()).toContainText("DE");
  const order = await groupsAt(page, 0);
  // The menus of its columns are those of a list. Their order stays after closing; the groups have
  // an order of their own.
  await dialog.locator(".as-th-btn", { hasText: "Sold at" }).click();
  await page.locator(".as-column-menu-item", { hasText: "Descending" }).click();
  await expect(dialog.locator("thead .as-th-sort.i-as-arrow-down")).toHaveCount(1);
  await expect.poll(() => page.url()).toContain("$sort=-soldAt");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(group(page, "DE / Store")).toBeFocused();
  expect(await groupsAt(page, 0)).toEqual(order);
  await group(page, "DE / Store").click();
  await expect(dialog.locator("thead .as-th-sort.i-as-arrow-down")).toHaveCount(1);
});

test("57.11 the link brings back the groups, the totals, their order and the filters", async ({
  page,
}) => {
  await gotoSales(page);
  await commitPillInput(pillByLabel(page, "Currency"), "EUR");
  await expect(cellLines(page, "DE", 0)).toHaveCount(1);
  await page.getByRole("button", { name: "Remove Channel" }).click();
  await chooseInHeader(page, "Revenue", "Largest first");
  await settled(page);
  await expect
    .poll(() => decodeURIComponent(page.url()))
    .toContain(
      "$group=country,soldAt:month&$totals=sum(revenue),avg(price),sum(quantity),count(*)",
    );
  expect(decodeURIComponent(page.url())).toContain("$groupSort=-sum(revenue)");
  const seen = await groupsAt(page, 0);

  const other = await page.context().newPage();
  await other.goto(page.url());
  await expect(other.locator("tfoot.as-analytical-table-total")).toBeVisible();
  await settled(other);
  expect(await groupsAt(other, 0)).toEqual(seen);
  await expect(chips(other)).toHaveCount(2);
  await expect(totalHeader(other, "Revenue")).toHaveAttribute("aria-sort", "descending");
  await other.close();
});

test("57.12 a viewer has the numbers of the own countries, and no price", async ({ browser }) => {
  const context = await browser.newContext({ storageState: authFileFor("viewer") });
  const page = await context.newPage();
  await gotoSales(page);
  expect(await groupsAt(page, 0)).toEqual(["DE", "FR"]);
  await expect(totalHeader(page, "Price")).toHaveCount(0);
  await expect(totalHeader(page, "Revenue")).toHaveCount(1);
  const [de, fr, all] = await Promise.all([
    cellLines(page, "DE", 2).innerText(),
    cellLines(page, "FR", 2).innerText(),
    table(page).locator("tfoot td").nth(2).innerText(),
  ]);
  expect(amount(all)).toBe(amount(de) + amount(fr));
  await expect(kpis(page).locator(".as-kpi-name")).toHaveText([
    "Revenue",
    "Sales",
    "Shipping cost",
  ]);
  await expect(kpi(page, "Sales")).toHaveAttribute("title", all);
  const panel = await openPanel(page, totalsButton(page));
  await expect(addButton(panel, "Parcels")).toBeVisible();
  await expect(panel).not.toContainText("Price");
  await context.close();
});

test("57.13 a level that fails says so below its group, and Try again loads it", async ({
  page,
}) => {
  await gotoSales(page);
  const undo = await failWhere(page, (url) => url.includes("?country=DE&"));
  await group(page, "DE").click();
  const alert = table(page).getByRole("alert");
  await expect(alert).toContainText("These groups could not be loaded.");
  await expect(alert.getByTitle("no totals today")).toHaveCount(1);
  // The other groups are not affected.
  await toggle(page, "FR");
  expect(await groupsAt(page, 1)).toEqual(CHANNELS);
  await undo();
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(group(page, "DE")).toBeFocused();
  await expect(alert).toHaveCount(0);
  await expect.poll(async () => (await groupsAt(page, 1)).length).toBe(6);
});

test("57.14 without any answer the table and the key figures say so, and can be asked again", async ({
  page,
}) => {
  const undo = await failWhere(page, () => true);
  await page.goto("/sales?$snapshot");
  await expect(page.getByTestId("sales-groups").locator(".as-table-error")).toContainText(
    "no totals today",
  );
  const failed = kpis(page).getByRole("alert");
  await expect(failed).toContainText("The key figures could not be loaded.");
  await undo();
  await page.getByTestId("sales-groups").getByRole("button", { name: "Retry" }).click();
  await expect.poll(() => groupsAt(page, 0)).toEqual(COUNTRIES);
  await expect(group(page, "empty")).toBeFocused();
  const again = failed.getByRole("button", { name: "Try again" });
  if (await again.isVisible()) await again.click();
  await expect(kpi(page, "Sales")).toHaveAttribute("title", "3,000");
});

test("57.15 on a phone nothing sticks out, and both tabs of the settings are in view", async ({
  browser,
}) => {
  const context = await browser.newContext({
    storageState: authFileFor("admin"),
    viewport: MOBILE_VIEWPORT,
    hasTouch: true,
  });
  const page = await context.newPage();
  const sideways = () =>
    page.evaluate(() => {
      const area = document.querySelector("[data-testid=sales-page]")!;
      return Math.max(
        document.documentElement.scrollWidth - innerWidth,
        area.scrollWidth - area.clientWidth,
      );
    });
  await gotoSales(page);
  expect(await sideways()).toBe(0);
  await group(page, "DE").tap();
  await settled(page);
  expect(await groupsAt(page, 1)).toEqual(CHANNELS);
  expect(await sideways()).toBe(0);
  // The groups stay in view when the numbers are scrolled.
  const before = (await group(page, "DE").boundingBox())!.x;
  await table(page).evaluate((el) => el.parentElement!.scrollBy({ left: 200 }));
  expect((await group(page, "DE").boundingBox())!.x).toBe(before);

  await page.getByTitle("Groups", { exact: true }).tap();
  const dialog = configDialog(page);
  await expect(dialog).toBeVisible();
  const tabs = dialog.getByRole("tab");
  await expect(tabs).toHaveCount(2);
  for (const tab of await tabs.all()) await expect(tab).toBeInViewport({ ratio: 1 });
  await context.close();
});

test("57.16 with the keyboard alone", async ({ page, browserName }) => {
  // Safari goes to a button with Option and Tab, unless its settings say otherwise.
  const tab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  await gotoSales(page, "?$group=country,channel");
  await rowsIn(page, "Dialog");
  await totalHeader(page, "Rows").getByRole("button").focus();
  // From the last header to the first group.
  await page.keyboard.press(tab);
  await expect(group(page, "empty")).toBeFocused();
  await page.keyboard.press(tab);
  await expect(group(page, "CH")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(group(page, "CH")).toHaveAttribute("aria-expanded", "true");
  await settled(page);
  await page.keyboard.press(tab);
  await expect(group(page, "CH / Partner")).toBeFocused();
  await page.keyboard.press("Space");
  const dialog = page.locator(".as-group-rows-dialog-content");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".as-group-rows-dialog-sub")).toContainText("rows");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(group(page, "CH / Partner")).toBeFocused();

  // A menu of the bar: the first entry has the focus, the arrows move it.
  await chip(page, "Country").getByRole("button").first().focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "One level down" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(chips(page).first()).toContainText("Channel");
  await expect(chip(page, "Country").getByRole("button").first()).toBeFocused();
  await page.keyboard.press(tab);
  await page.keyboard.press("Enter");
  await expect(chips(page)).toHaveCount(1);
  await expect(chip(page, "Channel").getByRole("button").first()).toBeFocused();
});

test("57.17 Back and Forward: a level, an order, a period, step by step", async ({ page }) => {
  await gotoSales(page, "?$group=country,soldAt:month&$totals=count(*)");
  const soldAt = chip(page, "Sold at");
  const rows = totalHeader(page, "Rows");
  const panel = await openPanel(page, page.getByRole("button", { name: "Add group" }));
  await addButton(panel, "Channel").click();
  await expect(chips(page)).toHaveCount(3);
  await chooseInHeader(page, "Rows", "Largest first");
  await expect(rows).toHaveAttribute("aria-sort", "descending");
  await settled(page);
  const sorted = await groupsAt(page, 0);
  expect(sorted[0]).toBe("DE");
  const menu = await openMenu(page, soldAt.getByRole("button").first());
  await menu.getByRole("menuitemradio", { name: "Year" }).click();
  await expect(soldAt).toContainText("Year");
  await settled(page);

  await page.goBack();
  await expect(soldAt).toContainText("Month");
  await expect(rows).toHaveAttribute("aria-sort", "descending");
  await page.goBack();
  await expect(rows).not.toHaveAttribute("aria-sort", /.*/u);
  await expect(chips(page)).toHaveCount(3);
  await settled(page);
  expect(await groupsAt(page, 0)).toEqual(COUNTRIES);
  await page.goForward();
  await expect(rows).toHaveAttribute("aria-sort", "descending");
  await settled(page);
  expect(await groupsAt(page, 0)).toEqual(sorted);
  await expect(soldAt).toContainText("Month");
  await toggle(page, "DE");
  expect((await groupsAt(page, 1)).length).toBeGreaterThan(12);
});

const rowsDialog = (page: Page) => page.locator(".as-group-rows-dialog-content");

test("57.18 the rows of a group have the focus; is the group gone meanwhile, the nearest one gets it", async ({
  page,
}) => {
  await gotoSales(page, "?$group=country,channel&$totals=count(*)");
  await rowsIn(page, "Dialog");
  /** Opens the rows of "DE / Store", goes to the next address, closes. */
  const closeAfterForward = async (now: string[]) => {
    await page.goBack();
    await expect.poll(async () => (await groupsAt(page, 0)).length).toBe(COUNTRIES.length);
    await expect(chips(page)).toHaveCount(2);
    if ((await group(page, "DE").getAttribute("aria-expanded")) === "false") {
      await toggle(page, "DE");
    }
    await group(page, "DE / Store").click();
    await expect(rowsDialog(page).locator("tbody[tabindex='0']")).toBeFocused();
    await page.goForward();
    await expect.poll(() => groupsAt(page, 0)).toEqual(now);
    await expect(group(page, "DE / Store")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(rowsDialog(page)).toHaveCount(0);
  };
  // The level it is in is gone: to the group around it.
  await page.getByRole("button", { name: "Remove Channel" }).click();
  await expect(chips(page)).toHaveCount(1);
  await closeAfterForward(COUNTRIES);
  await expect(group(page, "DE")).toBeFocused();
  // That one too: to the first group.
  await page.goBack();
  await expect(chips(page)).toHaveCount(2);
  await commitPillInput(pillByLabel(page, "Country"), "FR");
  await expect.poll(() => groupsAt(page, 0)).toEqual(["FR"]);
  await closeAfterForward(["FR"]);
  await expect(group(page, "FR")).toBeFocused();
});

test("57.19 a search text: the numbers, the rows of a group and their count agree", async ({
  page,
}) => {
  await gotoSales(page, "?$group=country,productLine&$totals=count(*)&$search=Tea");
  await rowsIn(page, "Dialog");
  await toggle(page, "DE");
  expect(await groupsAt(page, 1)).toEqual(["Tea"]);
  const count = await cellLines(page, "DE / Tea", 0).innerText();
  expect(await cellLines(page, "DE", 0).innerText()).toBe(count);
  expect(amount(count)).toBeLessThan(900);
  const asked: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/tables/sales/pages")) asked.push(decodeURIComponent(r.url()));
  });
  await group(page, "DE / Tea").click();
  await expect(rowsDialog(page).locator(".as-group-rows-dialog-sub")).toHaveText(`${count} rows`);
  await expect(rowsDialog(page).locator("tbody tr").first()).toContainText("Tea");
  expect(asked.length).toBeGreaterThan(0);
  for (const url of asked) expect(url).toContain("$search=Tea");
});

test("57.20 a user who may see nothing to group by or to total reads so, without a bar and a header", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // The definition as a server without the marks has it.
  await page.route(/\/api\/db\/tables\/sales\/meta/u, async (route) => {
    const response = await route.fetch();
    const text = await response.text();
    const body = text.replaceAll(/"db\.column\.(dimension|measure)":true,?/gu, "");
    await route.fulfill({ response, body: body.replaceAll(",}", "}") });
  });
  await page.goto("/sales");
  await expect(page.getByTestId("sales-groups")).toHaveText(
    "There are no totals to show for you here.",
  );
  await settled(page);
  await expect(
    page.locator(".as-grouping-bar, .as-kpis, .as-chart, .as-analytical-table"),
  ).toHaveCount(0);
  const dialog = await openConfigDialog(page, "groups");
  await expect(dialog.getByRole("tab")).toHaveCount(2);
  await expect(dialog.locator(".as-chosen-list-empty")).toHaveCount(2);
  await expect(dialog.locator(".as-add-list-title")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("57.21 the settings of the groups come late: the dialog keeps the focus until the user goes on", async ({
  page,
}) => {
  await gotoSales(page);
  let release = () => {};
  const isHeld = new Promise<void>((resolve) => (release = resolve));
  await page.route(/grouping-config/u, async (route) => {
    await isHeld;
    await route.continue();
  });
  const dialog = await openConfigDialog(page, "groups");
  await expect(dialog).toBeFocused();
  // By its number to another tab and back.
  const mod = process.platform === "darwin" ? "Meta" : "Control";
  await page.keyboard.press(`${mod}+2`);
  await expect(dialog.locator(".as-orderable-list-search")).toBeFocused();
  await page.keyboard.press(`${mod}+1`);
  await expect(dialog.getByRole("tab", { name: /^Groups/u })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  release();
  await expect(chosen(dialog)).toHaveCount(7);
  await expect(dialog).toBeFocused();
});

test("57.22 the settings of the groups come late: a user who has moved on keeps the focus", async ({
  page,
}) => {
  await gotoSales(page);
  let release = () => {};
  const isHeld = new Promise<void>((resolve) => (release = resolve));
  await page.route(/grouping-config/u, async (route) => {
    await isHeld;
    await route.continue();
  });
  const dialog = await openConfigDialog(page, "groups");
  await dialog.getByRole("button", { name: "Cancel" }).focus();
  release();
  await expect(chosen(dialog)).toHaveCount(7);
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
});

for (const [width, height] of [
  [1280, 800],
  [390, 844],
] as const) {
  test(`57.23 it fits into a box with a height, and is as high as its groups without one: ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await gotoSales(page, "?$group=soldAt:day&$totals=count(*)");
    /** Whether the groups scroll in it, and whether it is exactly as high as its box. */
    const inBox = (style: string) =>
      page.getByTestId("sales-groups").evaluate((box, css) => {
        box.style.cssText = css;
        const scroll = box.querySelector(".as-analytical-table-scroll")!;
        const wrap = box.querySelector(".as-analytical-table-wrap")!;
        return {
          scrolls: scroll.scrollHeight > scroll.clientHeight + 1,
          fits: Math.abs(wrap.getBoundingClientRect().height - box.clientHeight) < 1,
        };
      }, style);
    const plain = "display: block; flex: none;";
    expect(await inBox(`${plain} height: 300px`)).toEqual({ scrolls: true, fits: true });
    expect(await inBox("")).toEqual({ scrolls: true, fits: true });
    expect(await inBox(`${plain} height: auto`)).toEqual({ scrolls: false, fits: true });
  });
}

test("57.24 Back right after a change, before the page has the new address", async ({ page }) => {
  await gotoSales(page, "?$group=country,channel&$totals=count(*)");
  await page.evaluate(() => {
    const push = history.pushState.bind(history);
    history.pushState = (...entry) => {
      push(...entry);
      setTimeout(() => history.back());
    };
  });
  const back = page.evaluate(
    () =>
      new Promise<void>((done) =>
        window.addEventListener("popstate", () => done(), { once: true }),
      ),
  );
  await page.getByRole("button", { name: "Remove Channel" }).click();
  await back;
  await expect(chips(page)).toHaveCount(2);
  await expect(page).toHaveURL(/channel/u);
});

test("57.25 the numbers stay where they are when groups open on three levels", async ({ page }) => {
  await gotoSales(page);
  const places = () =>
    table(page)
      .locator("thead th")
      .evaluateAll((all) => all.map((th) => Math.round(th.getBoundingClientRect().left)));
  const before = await places();
  await toggle(page, "DE");
  expect(await places()).toEqual(before);
  await toggle(page, "DE / Web shop");
  expect((await groupsAt(page, 2)).length).toBeGreaterThan(3);
  expect(await places()).toEqual(before);
});

test("57.26 a code has its name in the groups and in their rows, a currency comes from a list", async ({
  page,
}) => {
  await gotoSales(page, "?$group=sellerId,customerId&$totals=count(*)");
  await rowsIn(page, "Dialog");
  await expect.poll(() => groupsAt(page, 0)).toContain("alice (4)");
  await toggle(page, "alice \\(4\\)");
  await expect.poll(() => groupsAt(page, 1)).toContain("Customer 1 (1)");
  await group(page, "alice \\(4\\) / Customer 1 \\(1\\)").click();
  await expect(rowsDialog(page).locator("tbody tr").first()).toContainText("alice (4)");
  await page.keyboard.press("Escape");
  await pillByLabel(page, "Currency").locator("input").click();
  await expect(page.locator(".as-filter-field-dropdown tbody tr")).toHaveText([
    /CHF/u,
    /EUR/u,
    /GBP/u,
    /USD/u,
  ]);
});

test("57.27 on a phone the totals in four currencies scroll with the groups", async ({ page }) => {
  await gotoSales(page);
  const total = page.locator("tfoot.as-analytical-table-total");
  await expect(total).toHaveCSS("position", "sticky");
  await page.setViewportSize(MOBILE_VIEWPORT);
  await expect(total).toHaveCSS("position", "static");
  await commitPillInput(pillByLabel(page, "Currency"), "EUR");
  await expect(total).toHaveCSS("position", "sticky");
});
