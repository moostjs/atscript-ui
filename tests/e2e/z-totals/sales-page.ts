import { expect, type Locator, type Page } from "../fixtures";

/**
 * Opens the page with totals and waits for its first numbers: those of all sales, or what `query`
 * says. The page itself starts with this year; `$snapshot` takes that out.
 */
export async function gotoSales(page: Page, query = ""): Promise<void> {
  await startSales(page, `${query ? `${query}&` : "?"}$snapshot`);
}

/** The pages of the demo with totals; `fold/2`: the folded bar with two fields in it. */
type SalesPage = "sales" | "sales-browser" | "sales-fold" | "sales-fold/2";

/** Opens the page as its link in the menu does. */
export async function startSales(page: Page, query = "", path: SalesPage = "sales"): Promise<void> {
  await page.goto(`/${path}${query}`);
  await expect(page.locator("tfoot.as-analytical-table-total")).toBeVisible();
  await settled(page);
}

/** No number is on its way. */
export async function settled(page: Page): Promise<void> {
  const area = page.getByTestId("sales-page");
  await expect(area.locator("[aria-busy=true]")).toHaveCount(0);
}

export const table = (page: Page): Locator => page.getByTestId("sales-groups").locator("table");

const groupName = (path: string) => ({ name: new RegExp(`^${path}(\\s?, show rows)?$`, "u") });

/** The button of a group, by its path as a screen reader says it: `DE / Store`. */
export const group = (page: Page, path: string): Locator =>
  table(page).getByRole("button", groupName(path));

export async function toggle(page: Page, path: string): Promise<void> {
  await group(page, path).click();
  await settled(page);
}

/** Where a group of the last level leads: `"Inside"` (first), `"Dialog"`, `"Page"`. */
export const rowsIn = (page: Page, way: string): Promise<void> =>
  page
    .getByRole("group", { name: "Rows of a group" })
    .getByRole("button", { name: way, exact: true })
    .click();

/** The groups of a level (0 = top), as they are read. */
export async function groupsAt(page: Page, level: number): Promise<string[]> {
  return table(page)
    .locator("tbody tr")
    .evaluateAll(
      (rows, wanted) =>
        rows
          .filter(
            (row) => (row as HTMLElement).style.getPropertyValue("--as-group-level") === wanted,
          )
          .flatMap((row) => row.querySelector(".as-analytical-table-group-text") ?? [])
          .map((el) =>
            [...el.childNodes]
              .filter(
                (node) =>
                  node.nodeType !== Node.COMMENT_NODE &&
                  (node as Element).className !== "as-sr-only",
              )
              .map((node) => node.textContent)
              .join("")
              .trim(),
          ),
      String(level),
    );
}

/**
 * The lines with a text in the row of a group; `column` counts the totals from 0. A cell also has
 * empty lines where another one in the row has more.
 */
export const cellLines = (page: Page, path: string, column: number): Locator =>
  table(page)
    .locator("tbody tr")
    .filter({ has: page.getByRole("button", groupName(path)) })
    .locator("td")
    .nth(column)
    .locator(".as-analytical-table-line")
    .filter({ hasText: /\S/u });

export const totalHeader = (page: Page, label: string): Locator =>
  table(page).locator("thead th").filter({ hasText: label });

export const chips = (page: Page): Locator => page.locator(".as-grouping-chip");
export const chip = (page: Page, label: string): Locator => chips(page).filter({ hasText: label });

/** Opens the menu of a button of the bar, of a header or of a row of the settings, and gives it. */
export async function openMenu(page: Page, button: Locator): Promise<Locator> {
  await button.click();
  const menu = page.locator(".as-grouping-menu");
  await expect(menu).toBeVisible();
  return menu;
}
/** Presses an entry in the menu of a total, or of "Group". */
export async function chooseInHeader(page: Page, label: string, entry: string): Promise<void> {
  const menu = await openMenu(page, totalHeader(page, label).getByRole("button"));
  await menu.getByText(entry, { exact: true }).click();
  await expect(menu).toHaveCount(0);
}

/** "Totals" of the bar, that of a phone too. */
export const totalsButton = (page: Page): Locator =>
  page.getByTestId("sales-groups").getByRole("button", { name: /^(Totals ?\d|Add totals)/u });
/** Opens a panel of the bar and gives it. */
export async function openPanel(page: Page, button: Locator): Promise<Locator> {
  await button.click();
  const panel = page.locator(".as-grouping-panel");
  await expect(panel).toBeFocused();
  return panel;
}

/** What is chosen in a list of the settings or of a panel. */
export const chosen = (list: Locator): Locator => list.locator(".as-chosen-list-item");
/** `Revenue Average`, `Sold at Month`: what the rows show. */
export const chosenTexts = (list: Locator): Promise<string[]> =>
  chosen(list).evaluateAll((rows) =>
    rows.map((row) => {
      const text = (selector: string) => row.querySelector(selector)?.textContent?.trim() ?? "";
      const control = text(".as-stepper-face:nth-child(2)") || text(".as-grouping-btn-label");
      return `${text(".as-chosen-list-name")} ${control}`.trim();
    }),
  );
export const addButton = (list: Locator, name: string): Locator =>
  list.locator(".as-add-list").getByRole("button", { name, exact: true });

export const amount = (text: string): number => Number(text.replace(/[^\d.-]/gu, ""));

// ── The key figures ──────────────────────────────────────────

export const kpis = (page: Page): Locator => page.getByTestId("sales-kpis");
/** A tile by its name: `Average price`. */
export const kpi = (page: Page, name: string): Locator =>
  kpis(page)
    .locator(".as-kpi")
    .filter({ has: page.locator(".as-kpi-name").getByText(name, { exact: true }) });
/** The number of a tile as the server has it, with its cents. */
export const kpiNumber = async (page: Page, name: string): Promise<number> =>
  amount((await kpi(page, name).getAttribute("title")) ?? "");
/** A currency of the switch that the tiles and the charts have together. */
export const currency = (page: Page, name: string): Locator =>
  kpis(page).getByRole("group", { name: "Currency" }).getByRole("button", { name, exact: true });

// ── The charts ───────────────────────────────────────────────

export const chartOf = (page: Page, by: "month" | "country"): Locator =>
  page.getByTestId(`sales-chart-${by}`);
/** The button of the demo that draws it in another way. */
export const kind = (page: Page, by: "month" | "country", name: string): Locator =>
  page.getByRole("group", { name: `Chart by ${by}` }).getByRole("button", { name });
/** The points of a chart. A select among its tools has options too. */
export const points = (chart: Locator, options?: { selected: boolean }): Locator =>
  chart.getByRole("listbox").getByRole("option", options);
export const point = (chart: Locator, name: string): Locator =>
  chart.getByRole("option", { name: new RegExp(`^${name}:`, "u") });
/** The points as they are read: `FR: €240,777.32`. */
export const bars = (chart: Locator): Promise<string[]> =>
  points(chart).evaluateAll((options) =>
    options.map((option) => option.getAttribute("aria-label")!),
  );
export const sumOf = async (chart: Locator): Promise<number> =>
  (await bars(chart)).reduce((all, name) => all + amount(name.split(":")[1]!), 0);
/** The point that the head names. */
export const shownIn = (chart: Locator): Locator => chart.locator(".as-chart-value");

/** The request of the chart by country, and that of the key figures. */
export const asksFor = {
  chart: (url: string): boolean => /&\$groupBy=country,currency&.*\$limit=\d/u.test(url),
  tiles: (url: string): boolean => /shippingCost.*&\$groupBy=currency&/u.test(url),
};
/** Routes what `isIt` of the API takes; the address as it can be read. */
export const routeOf = (isIt: (url: string) => boolean) => (url: URL) =>
  url.pathname.startsWith("/api/") && isIt(decodeURIComponent(url.href));

/** The demo itself says of an answer 5xx in a dialog; it goes away by itself in this test. */
export const dismissServerErrors = (page: Page): Promise<void> => {
  const dialog = page.getByRole("dialog").filter({ hasText: "Server error" });
  return page.addLocatorHandler(dialog, () => dialog.getByText("Dismiss").click());
};

/** The requests of the page to its API from now on, as they can be read. */
export function requestsOf(page: Page): string[] {
  const urls: string[] = [];
  page.on("request", (request) => {
    const text = decodeURIComponent(request.url());
    if (/^https?:\/\/[^/]+\/api\//u.test(text)) urls.push(text);
  });
  return urls;
}
