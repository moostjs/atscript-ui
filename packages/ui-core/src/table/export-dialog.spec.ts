import { str, type ColumnDef, type TableDef } from "@atscript/ui";
import type { TableGroupingInput } from "@atscript/ui-table";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readSheets } from "../../../ui-table/src/__tests__/xlsx-reader";
import { openSales, saleRows, startSales, type Row, type Sales } from "../__tests__/sales-helpers";
import { flushPromises, mockColumn, startTableState } from "../__tests__/table-helpers";
import { shallowRef } from "../reactivity";
import type { ExportButtonOptions, ExportButtonRun } from "./export-button";
import { createExportDialog, type ExportDialogOptions } from "./export-dialog";
import { createTableGroups } from "./grouping/groups";
import { createTableExport, type ExportSettings } from "./table-export";
import type { ReactiveTableState } from "./types";

beforeEach(() => sessionStorage.clear());

const NAMES = { 8: "Harbour Lane", 21: "Oakmoor" } as Record<number, string>;
const COLUMNS = [
  mockColumn("id", { label: "Order", type: "number" }),
  mockColumn("customerId", { label: "Customer Id", valueHelpInfo: { url: "/c" } as never }),
  mockColumn("repId", { label: "Sales rep", valueHelpInfo: { url: "/r" } as never }),
  mockColumn("status", {
    label: "Status",
    options: [
      { key: "paid", label: "Paid" },
      { key: "open", label: "Open" },
    ],
  }),
  mockColumn("isSent", {
    label: "Sent",
    options: [
      { key: "true", label: "Yes", value: true },
      { key: "false", label: "No", value: false },
    ],
  }),
  mockColumn("fee", {
    label: "Fee",
    type: "number",
    valueKind: "integer",
    minor: true,
    currencyRefField: "currency",
  }),
];
const ROWS: Row[] = [
  { id: 1, customerId: 8, repId: 21, status: "paid", isSent: true, fee: 1999, currency: "EUR" },
  { id: 2, customerId: 21, repId: 8, status: "open", isSent: false, fee: 5, currency: "USD" },
];

/** A table of orders with `total` rows (`null`: nobody knows), of which `rows` are loaded. */
async function orders(
  rows = ROWS,
  total: number | null = rows.length,
  columns = COLUMNS,
  timeZone?: string,
) {
  const fetch = vi.fn(async () => ({
    data: rows,
    count: total ?? rows.length + 1,
    page: 1,
    itemsPerPage: 50,
    pages: 1,
    ...(total === null && { more: true }),
  }));
  const { state } = startTableState({ columns, queryFn: fetch as never, timeZone });
  await state.queryImmediate();
  await flushPromises();
  state.valueText = (column: Pick<ColumnDef, "valueHelpInfo">, key: unknown) =>
    column.valueHelpInfo && NAMES[key as number]
      ? { text: NAMES[key as number]!, arrangement: "textKey" }
      : undefined;
  fetch.mockClear();
  return { state, fetch };
}

function open(
  state: ReactiveTableState,
  given: ExportButtonOptions = {},
  more: ExportDialogOptions = {},
) {
  const run = vi.fn<(options?: ExportButtonRun) => Promise<void>>(async () => {});
  const options = shallowRef<ExportButtonRun>(given);
  const dialog = createExportDialog(state, { run, options: options as never }, more);
  return { ...dialog, exported: () => run.mock.calls[0]![0]!, options };
}
const texts = (lines: { text: string }[][]) => lines.map((line) => line.map(({ text }) => text));

describe("the settings", () => {
  it("begin with those of the app, but for an amount in cents as it is stored", async () => {
    const { state } = await orders();
    const { format, totals, filters, columns, names } = open(state, {
      format: "xlsx",
      totals: true,
      values: { customerId: ["raw", "label"], repId: ["label", "raw"], status: "raw", fee: "raw" },
    });
    expect([format.value, totals.value, filters.value, names.value]).toEqual([
      "xlsx",
      true,
      false,
      "both",
    ]);
    expect(columns.value.map(({ label, way, ways }) => [label, way, ways.length])).toEqual([
      ["Order", "cell", 0],
      ["Customer Id", "both", 4],
      ["Sales rep", "both", 4],
      ["Status", "raw", 3],
      ["Sent", "cell", 0],
      ["Fee", "cell", 0],
    ]);
  });

  it("write all names in one way, or each by itself", async () => {
    const { state } = await orders();
    const { set, setColumn, names, run, exported } = open(state, { format: "xlsx" });
    expect(names.value).toBe("cell");
    set({ names: "raw" });
    setColumn("repId", { way: "label" });
    setColumn("status", { way: "both" });
    expect(names.value).toBeUndefined();
    run();
    expect(exported()).toMatchObject({
      format: "xlsx",
      content: "rows",
      values: { customerId: "raw", repId: "label", status: ["cell", "raw"] },
    });
  });

  it("offer no names where a dictionary has no texts, and what a table lacks not at all", async () => {
    const { state } = await orders([{ id: 1, customerId: 99, repId: 98 }]);
    const { ways, contents, hasTotals } = open(state, { format: "xlsx" });
    expect([ways.value, contents.value, hasTotals.value]).toEqual([[], [], false]);
    // Nothing is loaded that could tell.
    expect(open((await orders([])).state).ways.value).toHaveLength(4);
  });

  it("a column that is off is not in the file, and without any there is none", async () => {
    const { state } = await orders();
    const { setColumn, columns, columnsText, canExport, run, exported } = open(state);
    expect(columnsText.value).toBe("all 6 of the table");
    setColumn("fee", { isOn: false });
    expect(columnsText.value).toBe("5 of 6");
    run();
    expect(exported().columns).toEqual(["id", "customerId", "repId", "status", "isSent"]);
    for (const { path } of columns.value) setColumn(path, { isOn: false });
    expect(canExport.value).toBe(false);
  });
});

describe("what it remembers", () => {
  it("the last choice until the tab is closed, but no column that was off", async () => {
    const { state } = await orders();
    const given = { format: "xlsx", filters: true } as const;
    const first = open(state, given);
    expect(first.isFromLastTime.value).toBe(false);
    first.set({ names: "label", filters: false });
    first.setColumn("fee", { isOn: false });
    first.run();
    const second = open(state, given);
    expect([second.names.value, second.filters.value, second.isFromLastTime.value]).toEqual([
      "label",
      false,
      true,
    ]);
    expect(second.columns.value.every(({ isOn }) => isOn)).toBe(true);
    // A button with other defaults has its own.
    expect(open(state, { format: "csv" }).names.value).toBe("cell");
    second.reset();
    expect([second.names.value, second.isFromLastTime.value]).toEqual(["cell", false]);
    expect(open(state, given).names.value).toBe("cell");
  });

  it("the last choice, also when the names of the table are loaded later than before", async () => {
    const given = { values: { repId: "label" } } as const;
    const { state } = await orders([{ id: 1, customerId: 99, repId: 98 }]);
    const early = open(state, given);
    early.set({ filters: true });
    early.run();
    expect(open((await orders()).state, given).filters.value).toBe(true);
  });

  it("the app may keep it instead, and what is old in it does no harm", async () => {
    const { state } = await orders();
    const onChoice = vi.fn<(choice: ExportSettings | undefined) => void>();
    const kept = { format: "pdf", values: { gone: "raw", repId: "id" }, totals: "yes" };
    const old = open(state, { format: "xlsx" }, { choice: () => kept as never, onChoice });
    expect([old.format.value, old.names.value, old.totals.value]).toEqual(["csv", "cell", false]);
    old.set({ format: "xlsx", names: "raw" });
    old.run();
    const [choice] = onChoice.mock.calls[0]!;
    expect(choice).toEqual({
      format: "xlsx",
      content: "rows",
      totals: false,
      filters: false,
      values: { customerId: "raw", repId: "raw" },
    });
    expect(JSON.parse(JSON.stringify(choice))).toEqual(choice);
    old.reset();
    expect(onChoice).toHaveBeenLastCalledWith(undefined);
  });
});

describe("how many", () => {
  it("rows, how long they take, and too many for a sheet", async () => {
    const few = open((await orders()).state, { format: "xlsx" });
    expect([few.count.value, few.hint.value, few.warning.value]).toEqual(["2 rows", "", ""]);
    const many = open((await orders(ROWS, 48_210)).state, { format: "xlsx" });
    expect([many.count.value, many.canExport.value]).toEqual(["48,210 rows", true]);
    expect(many.hint.value).toContain("can take a minute");
    const { state } = await orders(ROWS, 1_312_400);
    const tooMany = open(state, { format: "xlsx" });
    expect(tooMany.warning.value).toContain("1,048,576 rows");
    expect([tooMany.hint.value, tooMany.canExport.value]).toEqual(["", false]);
    tooMany.set({ format: "csv" });
    expect([tooMany.warning.value, tooMany.canExport.value]).toEqual(["", true]);
    const cut = open(state, { format: "xlsx", maxRows: 1000 });
    expect([cut.count.value, cut.canExport.value]).toEqual(["1,000 of 1,312,400 rows", true]);
  });

  it("nobody knows", async () => {
    const { state } = await orders(ROWS, null);
    const { count, hint, sheets } = open(state, { format: "xlsx" });
    expect([count.value, hint.value]).toEqual(["All rows", ""]);
    expect(sheets.value[0]!.more).toBe("and all other rows");
  });
});

describe("the preview", () => {
  it("has the first rows as Excel shows them, and asks for nothing", async () => {
    const { state, fetch } = await orders(ROWS, 12);
    const load = vi.spyOn(state, "loadValueTexts");
    const { sheets, set, fileName } = open(state, { format: "xlsx", filename: "orders" });
    set({ names: "both" });
    expect(fileName.value).toMatch(/^orders-\d{4}-\d\d-\d\d\.xlsx$/);
    const [sheet] = sheets.value;
    expect(sheet).toMatchObject({ label: "orders", more: "and 10 more rows", totals: [] });
    expect(texts(sheet!.lines)).toEqual([
      [
        "Order",
        "Customer Id",
        "Customer",
        "Sales rep ID",
        "Sales rep",
        "Status",
        "Sent",
        "Fee",
        "Currency",
      ],
      ["1", "8", "Harbour Lane", "21", "Oakmoor", "Paid", "Yes", "EUR 19.99", "EUR"],
      ["2", "21", "Oakmoor", "8", "Harbour Lane", "Open", "No", "USD 0.05", "USD"],
    ]);
    // The header stands where its numbers do.
    expect(sheet!.lines[0]!.map(({ isNumber }) => isNumber)).toEqual([
      true,
      true,
      false,
      true,
      false,
      false,
      false,
      true,
      false,
    ]);
    expect(sheet!.letters.at(-1)).toBe("I");
    expect([fetch.mock.calls.length, load.mock.calls.length]).toEqual([0, 0]);
  });

  it("has two rows on a phone", async () => {
    const { state } = await orders([...ROWS, { ...ROWS[0]!, id: 3 }], 12);
    const lines = () => open(state, { format: "xlsx" }).sheets.value[0]!;
    expect([lines().lines.length, lines().more]).toEqual([4, "and 9 more rows"]);
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    expect([lines().lines.length, lines().more]).toEqual([3, "and 10 more rows"]);
    vi.unstubAllGlobals();
  });

  it("is text for CSV, with the currencies in a column and the mark for Excel in the file", async () => {
    const { state } = await orders();
    const { csv, set, sheets, run, exported } = open(state, {
      columns: ["id", "customerId", "fee"],
      filename: "orders 2026-10-05",
    });
    expect(sheets.value).toEqual([]);
    expect(csv.value).toEqual({
      text: "Order,Customer Id,Fee,Currency\r\n1,Harbour Lane (8),19.99,EUR\r\n2,Oakmoor (21),0.05,USD",
      more: "",
    });
    set({ names: "label" });
    expect(csv.value!.text).toContain("1,Harbour Lane,19.99");
    run();
    expect(exported()).toMatchObject({ csv: { bom: true }, filename: "orders 2026-10-05.csv" });
    expect(exported().columns).toBeUndefined();
  });

  // WHY: a CSV file had moments in milliseconds, whatever was chosen for the names.
  it("has moments in the time zone of the table, in the file as in the preview, also with IDs", async () => {
    const paidAt = Date.UTC(2026, 9, 5, 22, 30);
    const columns = [
      ...COLUMNS.slice(0, 2),
      mockColumn("paidAt", { label: "Paid", type: "datetime", valueKind: "timestamp" }),
      mockColumn("due", { label: "Due", type: "date" }),
      mockColumn("seen", { label: "Seen" }),
    ];
    const rows = [{ id: 1, customerId: 8, paidAt, due: "2026-10-05", seen: 0 }];
    const { state } = await orders(rows, 1, columns, "Europe/Berlin");
    const given = { formatters: { seen: () => new Date(paidAt + 5_000) } };
    const { csv, set, run, exported } = open(state, given);
    set({ names: "raw" });
    expect(csv.value!.text.split("\r\n")[1]).toBe(
      "1,8,2026-10-06 00:30,2026-10-05,2026-10-06 00:30:05",
    );
    run();
    const file = await createTableExport(state).exportRows({ ...given, ...exported() });
    expect(file.format === "csv" && file.csv.slice(1).trimEnd()).toBe(csv.value!.text);
    // Code can ask for the number.
    const raw = await createTableExport(state).exportRows({ format: "rows", values: "raw" });
    expect(raw).toMatchObject({ rows: [[1, 8, paidAt, "2026-10-05", 0]] });
  });

  it("shows what has changed", async () => {
    const { state } = await orders();
    state.filters.value = { status: [{ type: "eq", value: ["open"] }] };
    const { sheet, sheets, scope, set } = open(state, { format: "xlsx" });
    expect(scope.value).toHaveLength(1);
    expect(sheet.value).toBe("rows");
    set({ filters: true });
    expect(sheet.value).toBe("filters");
    expect(texts(sheets.value[1]!.lines).map(([name]) => name)).toEqual([
      "Filter",
      "Exported on",
      "Rows",
      "Status",
    ]);
    set({ filters: false });
    expect(sheet.value).toBe("rows");
  });

  it("writes what the formatters of the app write", async () => {
    const { state } = await orders();
    const formatters = { fee: () => "mine", id: () => null };
    const { csv, set, sheets } = open(state, { columns: ["id", "fee"], formatters });
    expect(csv.value!.text.split("\r\n")[1]).toBe(",mine,EUR");
    set({ format: "xlsx" });
    expect(texts(sheets.value[0]!.lines)[1]).toEqual(["", "mine", "EUR"]);
  });
});

describe("a table with groups", () => {
  let sales: Sales;
  beforeAll(async () => {
    sales = await openSales(saleRows());
  });
  const grouping: TableGroupingInput = {
    by: ["country"],
    totals: [
      { fn: "sum", field: "revenue" },
      { fn: "count", field: "*" },
    ],
  };
  async function setup(def?: TableDef) {
    const table = await startSales(sales, { grouping, def });
    await table.load();
    const { state } = table;
    state.fetchPage = async (query, page, size) => {
      const rows = await sales.find(query.filter ?? {});
      const data = rows.slice((page - 1) * size, page * size);
      return { data, count: rows.length, page, itemsPerPage: size, pages: 1 };
    };
    state.results.value = saleRows().slice(0, 5);
    return { ...table, state };
  }
  const given: ExportButtonOptions = {
    format: "xlsx",
    filename: "sales",
    totals: true,
    columns: ["id", "revenue"],
  };

  it("offers them, with totals whose numbers are not known yet", async () => {
    const { state } = await setup();
    const { contents, set, sheets, count, hasTotals, columns } = open(state, given);
    expect(contents.value.map(({ text }) => text)).toEqual(["Rows", "Groups", "Both"]);
    expect([count.value, hasTotals.value]).toEqual(["All rows", true]);
    expect(texts(sheets.value[0]!.totals)).toEqual([
      ["Total", "Sum EUR", "EUR"],
      ["Total", "Sum JPY", "JPY"],
      ["Total", "Sum USD", "USD"],
    ]);
    set({ content: "groups" });
    // The groups have their totals in any case, and no columns to choose.
    expect([hasTotals.value, columns.value, count.value]).toEqual([false, [], "All groups"]);
    set({ content: "both" });
    expect(sheets.value.map(({ label }) => label)).toEqual(["sales", "Groups"]);
  });

  it("takes the groups and the totals of the page, and shows what will be in the file", async () => {
    const { state } = await setup();
    const groups = createTableGroups(state);
    const stop = groups.start();
    await vi.waitFor(() => expect(groups.total.value).not.toBeNull());
    await vi.waitFor(() => expect(groups.rows.value.length).toBeGreaterThan(0));
    const { set, sheets, count, run, exported } = open(state, given);
    set({ content: "both" });
    expect(count.value).toBe("120 rows");
    const [rows, all] = sheets.value;
    run();
    const file = await createTableExport(state).exportRows({ ...given, ...exported() });
    if (file.format !== "xlsx") throw new Error(file.format);
    const written = await readSheets(file.file);
    const plain = (cells: unknown[]) => cells.map((cell) => str(cell).split("|")[0]);
    const number = (text: string) => Number(text.replace(/^[A-Z]{3} |,/g, ""));
    const euros = texts(rows!.totals)[0]!;
    expect(euros[1]).toMatch(/^EUR [\d,]+\.\d\d$/);
    const inFile = written.get("sales")!.map(({ cells }) => plain(cells));
    const total = inFile.find(([name, , currency]) => name === "Total" && currency === "EUR")!;
    expect(number(euros[1]!)).toBe(Number(total[1]));
    expect(texts(all!.totals)[0]![0]).toBe("Total");
    expect([...written.keys()]).toEqual(["sales", "Groups"]);
    expect(plain(written.get("Groups")![0]!.cells)).toEqual(texts(all!.lines)[0]);
    expect(plain(written.get("sales")![0]!.cells)).toEqual(texts(rows!.lines)[0]);
    stop();
    expect(count.value).toBe("All rows");
  });

  it("the groups begin as the file does: with those in the first one, which nobody has loaded", async () => {
    const { state } = await setup();
    state.grouping.value = {
      ...state.grouping.value!,
      by: [{ field: "country" }, { field: "channel" }],
    };
    const groups = createTableGroups(state);
    const stop = groups.start();
    await vi.waitFor(() => expect(groups.rows.value.length).toBeGreaterThan(0));
    const { set, sheets, run, exported } = open(state, given);
    set({ content: "groups" });
    const [, ...lines] = texts(sheets.value[0]!.lines);
    expect(new Set(lines.map(([country]) => country)).size).toBe(1);
    run();
    const file = await createTableExport(state).exportRows({ ...given, ...exported() });
    if (file.format !== "xlsx") throw new Error(file.format);
    const inFile = (await readSheets(file.file)).get("Groups")!.slice(1);
    // Those of the file that belong to the first group itself.
    const own = inFile
      .slice(0, lines.length)
      .map(({ cells }) => cells.slice(0, 2).map((c) => str(c ?? "")));
    expect(own).toEqual(lines.map((line) => line.slice(0, 2)));
    expect(str(inFile[lines.length]!.cells[1] ?? "")).not.toBe("");
    stop();
  });

  it("offers neither groups nor totals while the server has none for the search", async () => {
    const { state } = await setup({
      ...sales.def,
      totals: { ...sales.def.totals!, search: false },
    });
    const { set, content, contents, totals, totalsNote, sheets, run, exported } = open(state, {
      ...given,
      content: "both",
    });
    expect(totalsNote.value).toBe("");
    state.searchTerm.value = "DE";
    expect(totalsNote.value).toBe("There are no totals while you search.");
    expect([contents.value.length, content.value, totals.value]).toEqual([3, "rows", true]);
    expect(sheets.value.map(({ key, totals: lines }) => [key, lines.length])).toEqual([
      ["rows", 0],
    ]);
    run();
    expect(exported()).toMatchObject({ content: "rows", totals: false });
    // The choice comes back with the totals.
    state.searchTerm.value = "";
    expect([totalsNote.value, content.value]).toEqual(["", "both"]);
    set({ format: "csv" });
    expect(totalsNote.value).toBe("only in Excel");
  });

  it("the names of the groups alone are written as the app says", async () => {
    const { state } = await setup();
    const { set, run, exported, ways } = open(state, given);
    set({ content: "groups" });
    expect(ways.value).toEqual([]);
    run();
    expect(exported()).toMatchObject({ content: "groups", values: {} });
  });
});
