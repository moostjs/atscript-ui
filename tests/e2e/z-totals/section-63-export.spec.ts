// Section 63: the export of the pages "Sales" and "Orders" to CSV and to Excel, at once and with its
// dialog, read-only. The same file for Vue and React.

import { readFile } from "node:fs/promises";
import { readSheets, type ReadRow } from "../../../packages/ui-table/src/__tests__/xlsx-reader";
import { type Locator, type Page, expect, test } from "../fixtures";
import { gotoTable } from "../helpers";
import { gotoSales, groupsAt } from "./sales-page";

test.use({ timezoneId: "Europe/Berlin", locale: "en-US" });

/** The code that writes Excel files, by its files here and by its chunks in a build. */
const WRITER = /export-xlsx|xlsx\.mjs/u;
const PAGES = /\/api\/db\/tables\/sales\/pages/u;

const exporter = (page: Page, format: "csv" | "excel") => page.getByTestId(`sales-${format}`);
const start = (area: Locator) => area.locator(".as-export-button-btn");

/** Presses the button and gives the saved file. */
async function save(page: Page, format: "csv" | "excel") {
  const download = page.waitForEvent("download");
  await start(exporter(page, format)).click();
  const file = await download;
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}
const sheetsOf = (bytes: Buffer) => readSheets(new Blob([new Uint8Array(bytes)]));
const numberOf = (cell: unknown) => Number(String(cell).split("|")[0]);

test("63.1 the code that writes Excel files is loaded with the first export to Excel, not before", async ({
  page,
}) => {
  const loaded: string[] = [];
  page.on("request", (request) => WRITER.test(request.url()) && loaded.push(request.url()));
  await gotoSales(page);
  const preloads = await page
    .locator("link[rel=modulepreload]")
    .evaluateAll((links) => links.map((link) => (link as HTMLLinkElement).href));
  expect(preloads.filter((href) => WRITER.test(href))).toEqual([]);
  const csv = await save(page, "csv");
  expect(csv.name).toBe("sales.csv");
  const [head, first] = csv.bytes.toString("utf8").split("\r\n");
  expect(head).toContain("Sold at,Country");
  expect(first).toMatch(/(?:^|,)2\d{3}-\d\d-\d\d \d\d:\d\d(?::\d\d)?,/u);
  expect(loaded).toEqual([]);
  const excel = await save(page, "excel");
  expect(excel.name).toBe("sales.xlsx");
  expect(loaded.length).toBeGreaterThan(0);
  const count = loaded.length;
  await save(page, "excel");
  expect(loaded).toHaveLength(count);
});

test("63.2 the Excel file has the rows with their totals, the groups and the filters", async ({
  page,
}) => {
  await gotoSales(page, "?channel=web");
  const top = await groupsAt(page, 0);
  const { bytes } = await save(page, "excel");
  const sheets = await sheetsOf(bytes);
  expect([...sheets.keys()]).toEqual(["sales", "Groups", "Filters"]);

  const [head, ...rows] = sheets.get("sales")!;
  const at = (label: string) => head!.cells.indexOf(label);
  const single = rows.filter(({ bold, cells }) => !bold && cells.length > 0);
  expect(single.length).toBeGreaterThan(100);
  expect(new Set(single.map(({ cells }) => cells[at("Channel")]))).toEqual(new Set(["Web shop"]));
  expect(single[0]!.cells[at("Sold at")]).toMatch(/^\d+(\.\d+)?\|#22$/u);
  // The totals of the server are the sums of the rows, in each currency.
  const sumOf = (list: ReadRow[]) =>
    list.reduce((sum, { cells }) => sum + numberOf(cells[at("Revenue")]), 0);
  const totals = rows.filter(({ bold, cells }) => bold && cells.includes("Total"));
  expect(totals.length).toBeGreaterThan(1);
  for (const total of totals) {
    const currency = total.cells[at("Currency")];
    if (!currency) continue;
    const its = single.filter(({ cells }) => cells[at("Currency")] === currency);
    expect(numberOf(total.cells[at("Revenue")])).toBeCloseTo(sumOf(its), 2);
  }

  const groups = sheets.get("Groups")!.slice(1);
  const names = groups.filter(({ level, bold }) => level === 0 && !bold).map((row) => row.cells[0]);
  expect([...new Set(names)]).toEqual(top);
  expect(groups.at(-1)!.bold).toBe(true);
  expect(sheets.get("Filters")!.map(({ cells }) => cells)).toContainEqual([
    "Channel",
    expect.stringContaining("Web shop"),
  ]);
});

test("63.3 Cancel ends all requests on their way, and the focus stays at the button", async ({
  page,
}) => {
  await gotoSales(page);
  // The first page says that there is much more.
  await page.route(PAGES, async (route) => {
    if (!/\$page=1(?:&|$)/u.test(decodeURIComponent(route.request().url()))) return;
    const response = await route.fetch();
    const json = await response.json();
    await route.fulfill({ response, json: { ...json, count: 50_000 } });
  });
  const failed: string[] = [];
  page.on("requestfailed", (request) => PAGES.test(request.url()) && failed.push(request.url()));
  const area = exporter(page, "csv");
  await start(area).click();
  await expect(start(area)).toContainText("of 50,000 rows");
  await expect(area.getByRole("status")).toHaveText("Export is running");
  await area.getByRole("button", { name: "Cancel the export" }).press("Enter");
  await expect(area.getByRole("status")).toHaveText("Export cancelled");
  await expect(start(area)).toBeFocused();
  await expect.poll(() => failed.length).toBeGreaterThan(1);
  await expect(area.getByRole("alert")).toHaveCount(0);
});

test("63.4 when the code for Excel cannot be loaded the button says so, and works when pressed again", async ({
  page,
}) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await gotoSales(page);
  await page.route(WRITER, (route) => route.abort());
  const area = exporter(page, "excel");
  await start(area).click();
  await expect(area.getByRole("alert")).toContainText("could not be loaded");
  await expect(start(area)).toBeEnabled();
  await page.unroute(WRITER);
  expect((await save(page, "excel")).name).toBe("sales.xlsx");
  await expect(area.getByRole("alert")).toHaveCount(0);
  expect(errors).toEqual([]);
});

// ── The dialog ───────────────────────────────────────────────

const ORDERS = /\/api\/db\/tables\/orders\/pages/u;
const dialogOf = (page: Page) => page.getByRole("dialog", { name: "Export" });
const choice = (page: Page, group: string, name: string) =>
  dialogOf(page).getByRole("radiogroup", { name: group }).getByRole("radio", { name, exact: true });
/** A line of the preview, as it is read. */
const line = (page: Page, index: number) =>
  dialogOf(page).locator("tbody tr").nth(index).locator("td").allInnerTexts();

async function openDialog(page: Page, id = "table-export") {
  await start(page.getByTestId(id)).click();
  await expect(dialogOf(page)).toBeVisible();
}
/** Exports from the dialog. */
async function saveFrom(page: Page) {
  const download = page.waitForEvent("download");
  await dialogOf(page).getByRole("button", { name: "Export", exact: true }).click();
  const file = await download;
  await expect(dialogOf(page)).toHaveCount(0);
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}
/** The server says that there are 50,000 orders, and never gives those after its first page. */
async function holdOrders(page: Page) {
  await page.route(ORDERS, async (route) => {
    const url = decodeURIComponent(route.request().url());
    if (!/\$page=1(?:&|$)/u.test(url)) return;
    if (!/\$size=1000(?:&|$)/u.test(url)) {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    const json = await response.json();
    await route.fulfill({
      response,
      json: { ...json, count: 50_000, itemsPerPage: json.data.length },
    });
  });
}

test("63.5 the dialog is ready to go; a name can be written as name and ID, and the file has what the preview shows", async ({
  page,
}) => {
  const loaded: string[] = [];
  page.on("request", (request) => WRITER.test(request.url()) && loaded.push(request.url()));
  await gotoTable(page, "orders");
  const asked: string[] = [];
  page.on("request", (request) => ORDERS.test(request.url()) && asked.push(request.url()));
  await openDialog(page);
  await expect(dialogOf(page).getByRole("button", { name: "Export", exact: true })).toBeFocused();
  await expect(choice(page, "File", "Excel")).toBeChecked();
  await expect(choice(page, "Names", "As in the table")).toBeChecked();
  const before = await line(page, 0);
  expect(before).toContain("Customer");
  // The arrow keys move the choice.
  await choice(page, "Names", "As in the table").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(choice(page, "Names", "Name and ID")).toBeChecked();
  const head = await line(page, 0);
  expect(head).toEqual(expect.arrayContaining(["Customer ID", "Customer", "Assignee ID"]));
  const first = await line(page, 1);
  // The preview asked for nothing, and the writer is not needed for it.
  expect([asked, loaded]).toEqual([[], []]);

  const { name, bytes } = await saveFrom(page);
  expect(name).toMatch(/^orders-\d{4}-\d\d-\d\d\.xlsx$/u);
  expect(loaded.length).toBeGreaterThan(0);
  const [top, row] = (await sheetsOf(bytes)).get("orders")!;
  expect(top!.cells).toEqual(head);
  const at = head.indexOf("Customer ID");
  expect(numberOf(row!.cells[at])).toBe(Number(first[at]));
  expect(row!.cells[at + 1]).toBe(first[at + 1]);
});

test("63.6 columns are left out for once, and the other settings are there again until the tab is closed", async ({
  page,
}) => {
  await gotoTable(page, "orders");
  await openDialog(page);
  await choice(page, "File", "CSV").check({ force: true });
  await expect(dialogOf(page)).toContainText("only in Excel");
  const more = dialogOf(page).locator(".as-export-dialog-more");
  await more.click();
  await dialogOf(page).getByRole("checkbox", { name: "Lines" }).uncheck();
  await dialogOf(page).getByRole("combobox", { name: "Customer in the file" }).selectOption("ID");
  await expect(dialogOf(page)).toContainText("differs, see Columns");
  const csv = await saveFrom(page);
  expect(csv.name).toMatch(/\.csv$/u);
  // The mark that lets Excel read "Müller".
  expect([...csv.bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  const head = csv.bytes.toString("utf8").slice(1).split("\r\n")[0]!;
  expect(head).toContain("Customer ID");
  expect(head).not.toContain("Lines");

  await page.reload();
  await openDialog(page);
  await expect(dialogOf(page)).toContainText("These are your settings from last time.");
  await expect(choice(page, "File", "CSV")).toBeChecked();
  await expect(more).toHaveText(/^all \d+ of the table\s*$/u);
  await dialogOf(page).getByRole("button", { name: "Back to the usual ones" }).click();
  await expect(choice(page, "File", "Excel")).toBeChecked();
  await expect(dialogOf(page)).not.toContainText("last time");
});

test("63.7 hidden, the export goes on: the button tells how far it is, and leads to its end", async ({
  page,
}) => {
  await holdOrders(page);
  await gotoTable(page, "orders");
  await openDialog(page);
  await choice(page, "File", "CSV").check({ force: true });
  await dialogOf(page).getByRole("button", { name: "Export", exact: true }).click();
  await expect(dialogOf(page).getByRole("progressbar")).toHaveAttribute(
    "aria-valuetext",
    /of 50,000 rows$/u,
  );
  const button = start(page.getByTestId("table-export"));
  // Escape hides it as well.
  await page.keyboard.press("Escape");
  await expect(dialogOf(page)).toHaveCount(0);
  await expect(button).toContainText("of 50,000 rows");
  await expect(button).toBeFocused();
  await page.keyboard.press("Enter");
  await dialogOf(page).getByRole("button", { name: "Cancel the export" }).click();
  await expect(choice(page, "File", "CSV")).toBeChecked();
  await expect(dialogOf(page).getByRole("button", { name: "Export", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button).toHaveText("Export");
});

test("63.8 the file comes also when the user has gone to another page of the app meanwhile", async ({
  page,
}) => {
  let answer!: () => void;
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route(ORDERS, async (route) => {
    if (/\$size=1000(?:&|$)/u.test(decodeURIComponent(route.request().url()))) await held;
    await route.continue();
  });
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await gotoTable(page, "orders");
  await openDialog(page);
  await dialogOf(page).getByRole("button", { name: "Export", exact: true }).click();
  await dialogOf(page).getByRole("button", { name: "Hide" }).last().click();
  await page.getByRole("link", { name: "Categories", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Categories" })).toBeVisible();
  const download = page.waitForEvent("download");
  answer();
  const file = await download;
  const sheets = await sheetsOf(await readFile(await file.path()));
  expect([...sheets.keys()]).toEqual(["orders", "Filters"]);
  // The texts of the customers were asked for after the table had gone.
  const [head, first] = sheets.get("orders")!;
  expect(first!.cells[head!.cells.indexOf("Customer")]).toMatch(/\w \(\d+\)$/u);
  expect(errors).toEqual([]);
});

test("63.9 a table with groups offers them, and the preview has the totals of the page", async ({
  page,
}) => {
  await gotoSales(page);
  await openDialog(page, "sales-export");
  await expect(choice(page, "Contents", "Both")).toBeChecked();
  const tabs = dialogOf(page).getByRole("tab");
  await expect(tabs).toHaveText(["sales", "Groups", "Filters"]);
  // A status is written as its text or as its code.
  await dialogOf(page).locator(".as-export-dialog-more").click();
  const channel = dialogOf(page).getByRole("combobox", { name: "Channel in the file" });
  await expect(channel.locator("option")).toHaveText(["Text", "Code", "Text and code"]);
  await channel.selectOption("Text and code");
  expect(await line(page, 0)).toEqual(expect.arrayContaining(["Channel", "Channel code"]));
  await tabs.nth(1).click();
  expect((await line(page, 1))[0]).toBe((await groupsAt(page, 0))[0]);
  await choice(page, "Contents", "Groups").check({ force: true });
  await expect(dialogOf(page).getByRole("radiogroup", { name: "Names" })).toHaveCount(0);
  const { bytes } = await saveFrom(page);
  expect([...(await sheetsOf(bytes)).keys()]).toEqual(["Groups", "Filters"]);
});

test("63.10 on a phone it fills the screen, and nothing but the preview scrolls sideways", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoTable(page, "orders");
  await openDialog(page);
  expect(await dialogOf(page).boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 844 });
  const body = dialogOf(page).locator(".as-export-dialog-body");
  expect(await body.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  const scroll = dialogOf(page).locator(".as-export-dialog-scroll:visible");
  expect(await scroll.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeGreaterThan(0);
  // The header, two rows, "and … more rows".
  expect((await line(page, 3))[1]).toMatch(/^and [\d,]+ more rows$/u);
  await expect(
    dialogOf(page).getByRole("button", { name: "Export", exact: true }),
  ).toBeInViewport();
});

test("63.11 the code of the dialog is loaded with the first press; when that fails the button says so, and the next press loads it", async ({
  page,
}) => {
  const DIALOG = /\/as-export-dialog/u;
  const loaded: string[] = [];
  page.on("request", (request) => DIALOG.test(request.url()) && loaded.push(request.url()));
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await gotoTable(page, "orders");
  expect(loaded).toEqual([]);
  await page.route(DIALOG, (route) => route.abort());
  const area = page.getByTestId("table-export");
  await start(area).click();
  await expect(area.getByRole("alert")).toContainText("did not work");
  expect(loaded.length).toBeGreaterThan(0);
  await page.unroute(DIALOG);
  await openDialog(page);
  await expect(area.getByRole("alert")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("63.12 while the user searches a server without totals for that, the dialog says so and exports the rows", async ({
  page,
}) => {
  await page.route(/\/api\/db\/tables\/sales\/meta/u, async (route) => {
    const response = await route.fetch();
    const json = { ...(await response.json()), aggregateSearch: false };
    await route.fulfill({ response, json });
  });
  const sentence = "There are no totals while you search.";
  await page.goto("/sales?$search=tea&$snapshot");
  await expect(page.getByText(sentence).first()).toBeVisible();
  await openDialog(page, "sales-export");
  await expect(dialogOf(page).getByText(sentence)).toBeVisible();
  await expect(choice(page, "Contents", "Rows")).toBeChecked();
  await expect(choice(page, "Contents", "Both")).toBeDisabled();
  await expect(dialogOf(page).getByRole("tab")).toHaveText(["sales", "Filters"]);
  const { bytes } = await saveFrom(page);
  const sheets = await sheetsOf(bytes);
  expect([...sheets.keys()]).toEqual(["sales", "Filters"]);
  expect(sheets.get("sales")!.some(({ cells }) => cells.includes("Total"))).toBe(false);
});

test("63.13 the names wait when the server is asked too often; without them the file is saved, and the dialog says so", async ({
  page,
}) => {
  let status = 429;
  const asked: number[] = [];
  await page.route(
    (url) => /\/tables\/customers\/query/u.test(url.pathname),
    async (route) => {
      asked.push(status);
      if (status === 200) return route.fallback();
      return route.fulfill({ status, json: { statusCode: status, message: "No" } });
    },
  );
  await gotoTable(page, "orders");
  await expect.poll(() => asked.length).toBeGreaterThan(0);
  await openDialog(page);
  await choice(page, "File", "CSV").check({ force: true });
  await choice(page, "Names", "Name").check({ force: true });
  const names = async (save: () => Promise<{ bytes: Buffer }>) => {
    const [head, row] = (await save()).bytes.toString("utf8").slice(1).split("\r\n");
    return row!.split(",")[head!.split(",").indexOf("Customer")]!;
  };

  // It asks at once, and again after a second.
  const before = asked.length;
  const again = expect.poll(() => asked.length).toBe(before + 1);
  const named = names(async () => {
    const saved = saveFrom(page);
    await again;
    status = 200;
    return saved;
  });
  expect(await named).toMatch(/^Customer \d+ \(\d+\)$/u);

  status = 403;
  await page.reload();
  await openDialog(page);
  const code = await names(async () => {
    const download = page.waitForEvent("download");
    await dialogOf(page).getByRole("button", { name: "Export", exact: true }).click();
    return { bytes: await readFile(await (await download).path()) };
  });
  expect(code).toMatch(/^\d+$/u);
  await expect(dialogOf(page).getByRole("alert")).toHaveText(
    "The file is saved, but the names in Customer could not be read. It has their codes only.",
  );
});
