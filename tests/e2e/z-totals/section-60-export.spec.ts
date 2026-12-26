// Section 60: the export of the page "Sales" to CSV and to Excel, read-only. The same file for Vue
// and React.

import { readFile } from "node:fs/promises";
import { readSheets, type ReadRow } from "../../../packages/ui-table/src/__tests__/xlsx-reader";
import { type Locator, type Page, expect, test } from "../fixtures";
import { gotoSales, groupsAt } from "./sales-page";

test.use({ timezoneId: "Europe/Berlin", locale: "en-US" });

/** The code that writes Excel files, by its files here and by its chunks in a build. */
const WRITER = /export-xlsx|xlsx\.mjs|typed-sheet/u;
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

test("60.1 the code that writes Excel files is loaded with the first export to Excel, not before", async ({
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
  expect(csv.bytes.toString("utf8").split("\r\n")[0]).toContain("Sold at,Country");
  expect(loaded).toEqual([]);
  const excel = await save(page, "excel");
  expect(excel.name).toBe("sales.xlsx");
  expect(loaded.length).toBeGreaterThan(0);
  const count = loaded.length;
  await save(page, "excel");
  expect(loaded).toHaveLength(count);
});

test("60.2 the Excel file has the rows with their totals, the groups and the filters", async ({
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

test("60.3 Cancel ends all requests on their way, and the focus stays at the button", async ({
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

test("60.4 when the code for Excel cannot be loaded the button says so, and works when pressed again", async ({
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
