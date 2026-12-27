import type { Uniquery } from "@uniqu/core";
import type { TableGroupingInput } from "@atscript/ui-table";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { readSheets, type ReadRow } from "../../../ui-table/src/__tests__/xlsx-reader";
import {
  bundlesOf,
  limitServer,
  openSales,
  saleRows,
  settle,
  startSales,
  stopTime,
  type Row,
  type Sales,
  type SalesTableOptions,
} from "../__tests__/sales-helpers";
import { mockColumn, startTableState } from "../__tests__/table-helpers";
import { createTableExport, type ExportResult, type ExportRowsOptions } from "./table-export";

let sales: Sales;
beforeAll(async () => {
  sales = await openSales(saleRows());
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const revenue = { fn: "sum", field: "revenue" } as const;
const fee = { fn: "sum", field: "fee" } as const;
const weight = { fn: "sum", field: "weight" } as const;
const ROWS = { fn: "count", field: "*" } as const;

/** A table over the sales, whose rows come from the database too. */
async function setup(grouping: TableGroupingInput | null = {}, options: SalesTableOptions = {}) {
  const table = await startSales(sales, { grouping, ...options });
  await table.load();
  const { state } = table;
  state.fetchPage = vi.fn(async (query: Uniquery, page: number, size: number) => {
    const rows = (await sales.find(query.filter ?? {})) as Row[];
    const data = rows.slice((page - 1) * size, page * size);
    return { data, count: rows.length, page, itemsPerPage: size, pages: 1 };
  });
  const handle = createTableExport(state);
  const run = async (opts: ExportRowsOptions = {}) => {
    const result = await handle.exportRows({ format: "xlsx", ...opts });
    return { result: result as Extract<ExportResult, { format: "xlsx" }>, ...(await read(result)) };
  };
  return { ...table, ...handle, run };
}
async function read(result: ExportResult) {
  if (result.format !== "xlsx") throw new Error(result.format);
  const sheets = await readSheets(result.file);
  return { sheets, sheet: (name: string): ReadRow[] => sheets.get(name)! };
}
const cells = (rows: ReadRow[]) => rows.map((row) => row.cells);
/** What the database has for these rows, added up without it. */
const sum = (rows: Row[], field: string) =>
  rows.reduce((all, row) => all + Number(row[field] ?? 0), 0);
const numberOf = (cell: unknown) => Number(String(cell).split("|")[0]);

describe("the rows", () => {
  it("numbers, dates and words, with the currency and the unit beside the amounts", async () => {
    const { run } = await setup();
    const columns = ["id", "isPaid", "soldAt", "revenue", "fee", "weight", "rate"];
    const { result, sheets, sheet } = await run({ columns, filename: "orders.csv" });
    expect(result).toMatchObject({
      filename: "orders.xlsx",
      rowCount: 120,
      total: 120,
      cutTexts: 0,
    });
    expect([...sheets.keys()]).toEqual(["orders"]);
    const [head, first, second, , fourth] = cells(sheet("orders"));
    const labels = [
      "Id",
      "Is Paid",
      "Sold At",
      "Revenue",
      "Currency",
      "Fee",
      "Weight",
      "Unit",
      "Rate",
    ];
    expect(head).toEqual(labels);
    expect(result.columns).toEqual(labels);
    expect(result.columnPaths[4]).toBe("currency");
    // 21:59:59 in UTC is 23:59:59 in Berlin.
    expect(first).toEqual([
      1,
      "Yes",
      "46112.999988426|#22",
      "0|[$EUR] #,##0.00",
      "EUR",
      null,
      '0|General" pcs"',
      "pcs",
      "9.5|0.00",
    ]);
    expect(second!.slice(3, 6)).toEqual(["9.25|[$USD] #,##0.00", "USD", "0.03|[$USD] #,##0.00"]);
    // Yen have no smaller unit.
    expect(fourth!.slice(3, 6)).toEqual(["27.75|[$JPY] #,##0", "JPY", "9|[$JPY] #,##0"]);
  });

  it("a currency that is exported anyway stands there once, in its place", async () => {
    const { run } = await setup();
    const { result } = await run({ columns: ["currency", "revenue", "fee"] });
    expect(result.columnPaths).toEqual(["currency", "revenue", "fee"]);
  });

  it("formatters give a date or a number with a format, and other formats their value alone", async () => {
    const { run, exportRows } = await setup();
    const opts: ExportRowsOptions = {
      columns: ["id", "country", "score"],
      maxRows: 1,
      formatters: {
        id: () => new Date("2026-10-05T12:00:00Z"),
        country: () => null,
        score: () => ({ value: 0.25, format: { unit: "%", digits: 1 } }),
      },
      formatCell: () => "never",
    };
    const { sheet } = await run(opts);
    expect(sheet("export")[1]!.cells).toEqual(["46300.583333333|#22", null, '0.25|0.0" %"']);
    // The table is in Berlin.
    const plain = await exportRows({ ...opts, format: "rows" });
    expect(plain).toMatchObject({ rows: [["2026-10-05 14:00", null, 0.25]] });
    const day = { value: new Date("2026-10-05T23:00:00Z"), format: { date: "day" } } as const;
    const days = await exportRows({ ...opts, formatters: { id: () => day }, format: "rows" });
    expect(days).toMatchObject({ rows: [["2026-10-06", "never", "never"]] });
  });

  it("pages go to the file in order, and the file says when it is cut", async () => {
    const { run, state } = await setup();
    const { result, sheet } = await run({ columns: ["id"], pageSize: 7, maxRows: 100 });
    expect(vi.mocked(state.fetchPage).mock.calls).toHaveLength(15);
    const rows = cells(sheet("export"));
    expect(rows.slice(1, 101).map(([id]) => id)).toEqual(
      Array.from({ length: 100 }, (_, i) => i + 1),
    );
    expect(rows.slice(101)).toEqual([
      [],
      ["There are more rows. Only the first 100 are in this file."],
    ]);
    expect([result.rowCount, result.total]).toEqual([100, 120]);
    const whole = await run({ columns: ["id"], maxRows: 120 });
    expect(whole.sheet("export")).toHaveLength(121);
  });

  it("more rows than Excel holds are refused with the first page", async () => {
    const { run, state, exporting } = await setup();
    const fetchPage = vi.fn(async () => ({
      data: [{ id: 1 }],
      count: 2_000_000,
      page: 1,
      itemsPerPage: 1000,
      pages: 1,
    }));
    state.fetchPage = fetchPage;
    await expect(run()).rejects.toMatchObject({
      name: "ExportError",
      code: "tooManyRows",
      message: expect.stringContaining("takes 1048476 rows, and there are 2000000"),
    });
    expect([fetchPage.mock.calls.length, exporting.value]).toEqual([1, false]);
  });
});

describe("the totals below the rows", () => {
  it("a line per currency, from the database, for the rows of the filter", async () => {
    const { run, state } = await setup(null);
    state.filters.value = { channel: [{ type: "eq", value: ["web"] }] };
    const { sheet } = await run({ columns: ["id", "revenue", "currency", "fee"], totals: true });
    const rows = sheet("export");
    const web = saleRows().filter((row) => row.channel === "web");
    expect(rows[web.length + 1]!.cells).toEqual([]);
    const totals = rows.slice(web.length + 2);
    expect(totals.every(({ bold }) => bold)).toBe(true);
    expect(totals.map(({ cells: [label, , currency] }) => [label, currency])).toEqual([
      ["Total", "EUR"],
      ["Total", "JPY"],
      ["Total", "USD"],
    ]);
    for (const { cells: line } of totals) {
      const its = web.filter((row) => row.currency === line[2]);
      expect(numberOf(line[1])).toBeCloseTo(sum(its, "revenue"), 9);
      const digits = line[2] === "JPY" ? 0 : 2;
      expect(numberOf(line[3])).toBeCloseTo(sum(its, "fee") / 10 ** digits, 9);
    }
  });

  it("a weight stands on no line of a currency, unless there is one currency alone", async () => {
    const { run, state } = await setup(null);
    const columns = ["id", "currency", "revenue", "weight"];
    const totals = async () =>
      cells((await run({ columns, totals: true })).sheet("export"))
        .filter(([label]) => label === "Total")
        .map(([, currency, revenue, weight, unit]) => [currency, !!revenue, !!weight, unit]);
    expect(await totals()).toEqual([
      ["EUR", true, false, null],
      ["JPY", true, false, null],
      ["USD", true, false, null],
      [null, false, true, "kg"],
      [null, false, true, "pcs"],
    ]);
    const [euros] = saleRows().filter((row) => row.currency === "EUR");
    state.filters.value = { id: [{ type: "eq", value: [euros!.id as number] }] };
    expect(await totals()).toEqual([["EUR", true, true, euros!.unit]]);
  });

  it("an amount in cents as it is stored has such a total, also beside the usual one", async () => {
    const { run } = await setup(null);
    const { sheet, result } = await run({
      columns: ["id", "currency", "fee"],
      totals: true,
      values: { fee: ["cell", "raw"] },
    });
    expect(result.columns.slice(2)).toEqual(["Fee", "Fee (stored value)"]);
    const rows = sheet("export");
    expect(rows[2]!.cells).toEqual([2, "USD", expect.stringMatching(/^0\.03\|/), 3]);
    const totals = rows.slice(122);
    expect(totals.map(({ cells: line }) => line[1])).toEqual(["EUR", "JPY", "USD"]);
    for (const { cells: line } of totals) {
      const its = saleRows().filter((one) => one.currency === line[1]);
      expect(line[3]).toBe(sum(its, "fee"));
    }
  });

  it("without a column to total the export goes on, and the console says why", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { run } = await setup(null);
    const { sheet } = await run({ columns: ["id"], totals: true });
    expect(sheet("export")).toHaveLength(121);
    expect(warn.mock.calls.join()).toContain("The export has no totals");
  });

  it("totals that do not load end the export, and the rows on their way", async () => {
    const { exportRows, gate, state, exporting } = await setup(null);
    let signal!: AbortSignal;
    state.fetchPage = (_q, _page, _size, options) => {
      ({ signal } = options!);
      return new Promise(() => {});
    };
    gate.fail(new Error("no totals"));
    await expect(exportRows({ format: "xlsx", totals: true })).rejects.toThrow("no totals");
    expect([signal.aborted, exporting.value]).toEqual([true, false]);
  });
});

describe("the groups", () => {
  const grouping: TableGroupingInput = {
    by: ["country", { field: "soldAt", period: "month" }],
    totals: [revenue, ROWS],
  };

  it("each level in a column of its own, folded, a line per currency and the total at the end", async () => {
    const { run } = await setup(grouping);
    const { result, sheets, sheet } = await run({ content: "groups" });
    expect([...sheets.keys()]).toEqual(["Groups"]);
    const [head, ...lines] = sheet("Groups");
    expect(head!.cells).toEqual(["Country", "Sold At (Month)", "Currency", "Revenue", "Rows"]);
    const german = lines.filter(({ cells: [country] }) => country === "DE");
    expect(german.filter(({ level }) => level === 0).map((line) => line.cells.slice(0, 3))).toEqual(
      [
        // The number of rows is that of all currencies.
        ["DE", null, null],
        ["DE", null, "EUR"],
        ["DE", null, "JPY"],
        ["DE", null, "USD"],
      ],
    );
    expect(
      german.some(({ level, cells: [, month] }) => level === 1 && month === "April 2026"),
    ).toBe(true);
    const rows = saleRows();
    // Each level adds up to the whole.
    for (const level of [0, 1]) {
      const euros = lines.filter((l) => l.level === level && !l.bold && l.cells[2] === "EUR");
      const all = euros.reduce((total, { cells: line }) => total + numberOf(line[3]), 0);
      expect(all).toBeCloseTo(
        sum(
          rows.filter((row) => row.currency === "EUR"),
          "revenue",
        ),
        6,
      );
    }
    const totals = lines.slice(-4);
    expect(totals.every(({ bold }) => bold)).toBe(true);
    expect(totals.map(({ cells: [name, , currency, , count] }) => [name, currency, count])).toEqual(
      [
        ["Total", null, "120|0"],
        ["Total", "EUR", null],
        ["Total", "JPY", null],
        ["Total", "USD", null],
      ],
    );
    expect(result).toMatchObject({ rowCount: 0, hasMoreGroups: false });
    expect(result.groupCount).toBe(
      new Set(lines.filter((l) => !l.bold).map((l) => l.cells.slice(0, 2).join())).size,
    );
  });

  it("a currency that is a level has no column beside, and units have theirs", async () => {
    const { run } = await setup({ by: ["currency"], totals: [revenue, fee, weight] });
    const { sheet } = await run({ content: "groups" });
    const [head, first, second] = cells(sheet("Groups"));
    expect(head).toEqual(["Currency", "Unit", "Revenue", "Fee", "Weight"]);
    expect([first![0], first![1], second![0]]).toEqual(["EUR", "pcs", "JPY"]);
  });

  it("the names and the totals as `values` says, and a number of rows once", async () => {
    const { run } = await setup({ by: ["isPaid", "currency"], totals: [fee, ROWS] });
    const { sheet } = await run({
      content: "groups",
      values: { isPaid: ["cell", "raw"], fee: ["raw", "cell"] },
    });
    const [head, ...lines] = sheet("Groups");
    expect(head!.cells).toEqual([
      "Is Paid",
      "Is Paid (stored value)",
      "Currency",
      "Fee (stored value)",
      "Fee",
      "Rows",
    ]);
    const euros = lines.find(({ level, cells: line }) => level === 1 && line[2] === "EUR")!.cells;
    expect([euros[0], euros[1]]).toEqual(["No", false]);
    expect(numberOf(euros[4])).toBeCloseTo(Number(euros[3]) / 100, 9);
  });

  it("stops at `maxGroups`, those at the top first, and says so", async () => {
    const { run, sent } = await setup(grouping);
    sent.length = 0;
    const { result, sheet } = await run({ content: "groups", maxGroups: 7 });
    expect(result).toMatchObject({ groupCount: 7, hasMoreGroups: true });
    const lines = sheet("Groups").filter(({ bold }) => !bold);
    expect(
      new Set(lines.filter((l) => l.cells.length > 1 && l.level === 0).map((l) => l.cells[0])).size,
    ).toBe(5);
    expect(lines.at(-1)!.cells).toEqual(["There are more groups. Only 7 are in this file."]);
  });

  it("both: the rows first, then the groups", async () => {
    const { run } = await setup(grouping);
    const done: [number, number?][] = [];
    const { sheets } = await run({
      content: "both",
      columns: ["id"],
      filters: true,
      onProgress: (...args) => done.push(args),
    });
    expect([...sheets].map(([name, { length }]) => [name, length > 1])).toEqual([
      ["export", true],
      ["Groups", true],
      ["Filters", true],
    ]);
    expect(done).toEqual([[120, 120]]);
  });

  it("are those that the user has set now", async () => {
    const { run, state } = await setup(grouping);
    const { totals } = state.grouping.value!;
    state.grouping.value = {
      by: [{ field: "channel" }],
      totals: [{ fn: "avg", field: "score" }, ROWS],
      sort: { total: ROWS, direction: "desc" },
    };
    const [head, ...lines] = cells((await run({ content: "both" })).sheet("Groups"));
    expect(head).toEqual(["Channel", "Score Average", "Rows"]);
    const counts = lines.slice(0, -1).map((line) => numberOf(line[2]));
    expect(counts).toEqual(counts.toSorted((a, b) => b - a));
    expect(lines.at(-1)).toMatchObject({ 0: "Total", 2: "120|0" });

    state.grouping.value = { by: [], totals };
    expect([...(await run({ content: "both" })).sheets.keys()]).toEqual(["export"]);
    const alone = cells((await run({ content: "groups" })).sheet("Groups"));
    expect(alone[0]).toEqual(["Currency", "Revenue", "Rows"]);
    expect(alone.slice(1).map(([currency]) => currency)).toEqual([null, "EUR", "JPY", "USD"]);
  });

  // WHY: many OData services answer a search with totals with a 400, and the whole export failed.
  it("a server without totals for a search: the rows alone, and the file says why", async () => {
    const def = { ...sales.def, totals: { ...sales.def.totals!, search: false as const } };
    const { run, state, sent, exportRows } = await setup(grouping, { def });
    state.searchTerm.value = "DE";
    sent.length = 0;
    const { sheets, sheet } = await run({ content: "both", totals: true, columns: ["revenue"] });
    expect([...sheets.keys()]).toEqual(["export"]);
    expect(cells(sheet("export")).slice(-2)).toEqual([
      [],
      ["There are no totals while you search."],
    ]);
    await expect(exportRows({ format: "xlsx", content: "groups" })).rejects.toMatchObject({
      code: "noTotals",
    });
    expect(sent).toEqual([]);
    state.searchTerm.value = "";
    expect([...(await run({ content: "groups" })).sheets.keys()]).toEqual(["Groups"]);
  });

  // WHY: one request per group, six at a time whatever `concurrency` said: 429 at 40 a second.
  it("as many requests at once as `concurrency` says, sent together; the file is the same", async () => {
    const { state, run, gate } = await setup({
      by: ["country", "channel", { field: "soldAt", period: "month" }],
      totals: [ROWS],
    });
    const files: unknown[] = [];
    for (const [concurrency, first] of [
      [undefined, [1, 1, 3, 2, 3]],
      [1, [1, 1, 1, 1, 1]],
      [8, [1, 1, 5, 8]],
    ] as const) {
      const bundles = bundlesOf(state);
      gate.close();
      const file = run({ content: "groups", concurrency });
      let isOver = false;
      void file.finally(() => (isOver = true));
      let most = 0;
      while (!isOver) {
        await settle();
        most = Math.max(most, gate.held());
        while (gate.held() > 0) gate.answer(0);
      }
      gate.open();
      expect(bundles.slice(0, first.length)).toEqual(first);
      expect([most, Math.max(...bundles)]).toEqual([concurrency ?? 3, concurrency ?? 3]);
      files.push(cells((await file).sheet("Groups")));
    }
    expect(files[1]).toEqual(files[0]);
    expect(files[2]).toEqual(files[0]);
  });

  it("a server with a limit gets all groups and pages in the end; the file is the same", async () => {
    const { state, run, progress } = await setup({
      by: ["country", "channel", { field: "soldAt", period: "month" }, "isPaid"],
      totals: [ROWS],
    });
    const opts: ExportRowsOptions = { content: "both", columns: ["id"], pageSize: 10 };
    const { sheet: free } = await run(opts);
    stopTime();
    const server = limitServer(state, 40);
    const { fetchPage } = state;
    let isBusy = true;
    state.fetchPage = async (...args) => {
      // The third page meets the wall as well, once.
      if (args[1] === 3 && isBusy) {
        isBusy = false;
        throw Object.assign(new Error("Too many requests"), { status: 429 });
      }
      return fetchPage(...args);
    };
    const done: number[] = [];
    const file = run({ ...opts, onProgress: (count) => done.push(count) });
    const { sheet } = await server.run(file);
    expect(server.seen.refused).toBeGreaterThan(0);
    expect(server.seen.sent - server.seen.refused).toBeGreaterThanOrEqual(75);
    for (const name of ["export", "Groups"]) expect(cells(sheet(name))).toEqual(cells(free(name)));
    expect(done).toEqual(done.toSorted((a, b) => a - b));
    expect([done.at(-1), isBusy, progress.value]).toEqual([120, false, null]);
  });

  it("a cancel does not wait for the server, and the last refusal is told as it is", async () => {
    const { state, exportRows, progress } = await setup(grouping);
    stopTime();
    const refusal = Object.assign(new Error("Too many requests"), { status: 429 });
    const ask = vi.fn(() => Promise.reject(refusal));
    state.grouped.aggregate = ask;
    const controller = new AbortController();
    const opts = { format: "xlsx", content: "groups" } as const;
    const cancelled = expect(
      exportRows({ ...opts, signal: controller.signal }),
    ).rejects.toMatchObject({ name: "AbortError" });
    await vi.waitFor(() => expect(ask).toHaveBeenCalled());
    await settle();
    expect(progress.value).toEqual({ done: 0 });
    controller.abort();
    await cancelled;
    expect(vi.getTimerCount()).toBe(0);

    ask.mockClear();
    const failed = expect(exportRows(opts)).rejects.toBe(refusal);
    await settle();
    await vi.advanceTimersByTimeAsync(7000);
    await failed;
    expect(ask.mock.calls.length).toBeLessThanOrEqual(8);
  });

  it("needs a grouping, and Excel", async () => {
    const { run, exportRows } = await setup(null);
    await expect(run({ content: "both" })).rejects.toThrow("needs a table with a `grouping`");
    await expect(exportRows({ content: "groups" })).rejects.toThrow('format: "xlsx"');
  });

  it("an abort ends their requests, too", async () => {
    const { exportRows, sent, gate, exporting } = await setup(grouping);
    sent.length = 0;
    gate.close();
    const controller = new AbortController();
    const run = exportRows({ format: "xlsx", content: "groups", signal: controller.signal });
    const result = expect(run).rejects.toMatchObject({ name: "AbortError" });
    await vi.waitFor(() => expect(sent.length).toBeGreaterThan(0));
    controller.abort();
    await result;
    expect([sent.every(({ signal }) => signal.aborted), exporting.value]).toEqual([true, false]);
  });
});

it("the sheet of the filters: the user's own in words, never the app's", async () => {
  const { run, state } = await setup(null, {
    query: { forceFilters: { customerId: { $gte: 0 } } },
  });
  state.searchTerm.value = "=bonn";
  state.filters.value = {
    channel: [
      { type: "eq", value: ["web"] },
      { type: "eq", value: ["shop"] },
    ],
    soldAt: [{ type: "gte", value: ["2026-03-01"] }],
  };
  state.residualFilters.value = [{ $or: [{ score: { $gt: 3 } }, { country: "DE" }] }];
  const { sheet } = await run({ columns: ["id"], filters: true, maxRows: 5 });
  const [head, date, count, ...lines] = cells(sheet("Filters"));
  expect(head).toEqual(["Filter", "Value"]);
  expect([date![0], String(date![1]).endsWith("|#22")]).toEqual(["Exported on", true]);
  expect(count![0]).toBe("Rows");
  expect(lines).toEqual([
    ["Search", "=bonn"],
    ["Channel", expect.stringContaining("web")],
    ["Channel", expect.stringContaining("shop")],
    ["Sold At", expect.stringContaining("Mar 1, 2026")],
    ["Custom filter", expect.stringContaining("Score")],
    [],
    ["There are more rows. Only the first 5 are in this file."],
  ]);
  expect(JSON.stringify(lines)).not.toContain("ustomer");
});

it("a number with more digits than Excel keeps is a text, with its currency beside it", async () => {
  const { state } = startTableState({
    columns: [
      mockColumn("total", { type: "number", valueKind: "decimal", currencyRefField: "cur" }),
    ],
    queryFn: vi.fn(async () => ({
      data: [{ total: "12345678901234567.89", cur: "EUR" }],
      count: 1,
      page: 1,
      itemsPerPage: 1,
      pages: 1,
    })),
  });
  const { sheet } = await read(await createTableExport(state).exportRows({ format: "xlsx" }));
  expect(cells(sheet("export"))).toEqual([
    ["total", "Currency"],
    ["12345678901234567.89", "EUR"],
  ]);
});
