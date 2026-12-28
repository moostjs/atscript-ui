import { describe, expect, it, vi } from "vitest";
import type { ExportValues } from "@atscript/ui-table";
import type { Uniquery } from "@uniqu/core";
import { createTableExport, downloadExport } from "./table-export";
import { mockColumn, startTableState, stubClient } from "../__tests__/table-helpers";

interface Recorded {
  query: Uniquery;
  page: number;
  size: number;
}

/**
 * Build a table state whose fetcher serves `total` synthetic rows and records
 * every query it is handed.
 */
function setup(
  opts: {
    total?: number;
    columns?: ReturnType<typeof mockColumn>[];
    displayColumns?: import("@atscript/ui-table").DisplayColumnDef[];
  } = {},
) {
  const total = opts.total ?? 3;
  const seen: Recorded[] = [];
  const queryFn = vi.fn((query: Uniquery, page: number, size: number) => {
    seen.push({ query, page, size });
    const start = (page - 1) * size;
    const data = [];
    for (let i = start; i < Math.min(start + size, total); i++) {
      data.push({ id: i, name: `n${i}`, secret: `s${i}` });
    }
    return Promise.resolve({ data, count: total, page, itemsPerPage: size, pages: 1 });
  });
  const { state } = startTableState({
    columns: opts.columns ?? [mockColumn("id"), mockColumn("name"), mockColumn("secret")],
    displayColumns: opts.displayColumns,
    queryFn,
  });
  return { state, seen, queryFn };
}

describe("createTableExport", () => {
  it("exports the visible columns in their display order and excludes hidden ones", async () => {
    const { state, seen } = setup();
    state.columnNames.value = ["name", "id"];
    const { exportRows } = createTableExport(state);

    const result = await exportRows({ format: "rows" });

    expect(result.columns).toEqual(["name", "id"]);
    expect(result.rows[0]).toEqual(["n0", 0]);
    expect(seen[0]!.query.controls!.$select).toEqual(["name", "id"]);
    expect(seen[0]!.query.controls!.$select).not.toContain("secret");
  });

  it("exports an explicit column list in the given order", async () => {
    const { state } = setup();
    const { exportRows } = createTableExport(state);
    const result = await exportRows({ format: "rows", columns: ["secret", "id"] });
    expect(result.columnPaths).toEqual(["secret", "id"]);
    expect(result.rows[0]).toEqual(["s0", 0]);
  });

  it("a @ui.valueLabel column exports its code with the row's text, fetched with it (since 0.1.190)", async () => {
    const { state, seen } = setup({
      columns: [
        mockColumn("id"),
        mockColumn("name", {
          valueLabel: { path: "secret", arrangement: "textKey" },
          selectWith: ["secret"],
        }),
        mockColumn("secret"),
      ],
    });
    state.columnNames.value = ["id"];
    const { exportRows } = createTableExport(state);
    // an export's own columns bring their text, also when they are not visible
    const result = await exportRows({ format: "rows", columns: ["name"] });
    expect(seen[0]!.query.controls!.$select).toEqual(["name", "secret"]);
    expect(result.rows[0]).toEqual(["s0 (n0)"]);
  });

  it("a code as its key and its text in two columns, and the text is asked for only then", async () => {
    const { state, seen } = setup({
      columns: [
        mockColumn("id", { label: "Order" }),
        mockColumn("name", {
          label: "Customer Id",
          valueLabel: { path: "secret", arrangement: "textKey" },
          selectWith: ["secret"],
        }),
        mockColumn("secret"),
      ],
    });
    const { exportRows } = createTableExport(state);
    const columns = ["id", "name"];
    const two = await exportRows({
      format: "rows",
      columns,
      values: { name: ["raw", "label"], unknown: "raw" },
    });
    expect(two).toMatchObject({
      columns: ["Order", "Customer Id", "Customer"],
      columnPaths: ["id", "name", "name"],
    });
    expect(two.format === "rows" && two.rows[0]).toEqual([0, "n0", "s0"]);
    expect(seen.at(-1)!.query.controls!.$select).toEqual(["id", "name", "secret"]);

    const raw = await exportRows({ columns, values: "raw" });
    expect(raw.format === "csv" && raw.csv.split("\r\n").slice(0, 2)).toEqual([
      "Order,Customer Id",
      "0,n0",
    ]);
    expect(seen.at(-1)!.query.controls!.$select).toEqual(["id", "name"]);
  });

  it("reads no dictionary for what is written as it is stored", async () => {
    const { state } = setup();
    const load = vi.fn(async (_columns: readonly { path: string }[]) => {});
    state.loadValueTexts = load as never;
    await createTableExport(state).exportRows({ columns: ["id", "name"], values: { id: "raw" } });
    expect(load.mock.calls.flatMap(([columns]) => columns.map(({ path }) => path))).toEqual([
      "name",
    ]);
  });

  it("a formatter gives way to the stored value of a column named for it alone", async () => {
    const { state } = setup({ total: 1, displayColumns: [{ key: "score", label: "Score" }] });
    const { exportRows } = createTableExport(state);
    const formatters = { name: () => "mine", score: () => 9 };
    const read = async (values: ExportValues) => {
      const columns = ["name", "score"];
      const out = await exportRows({ format: "rows", columns, formatters, values });
      return out.format === "rows" && out.rows[0];
    };
    expect(await read("raw")).toEqual(["mine", 9]);
    expect(await read({ name: "raw", score: "raw" })).toEqual(["n0", 9]);
    expect(await read({ name: ["raw", "cell"] })).toEqual(["n0", "mine", 9]);
  });

  it("keeps the active filters, search and sorters, and appends the pk as a tiebreaker", async () => {
    const { state, seen } = setup();
    state.sorters.value = [{ field: "name", direction: "desc" }];
    state.searchTerm.value = "abc";
    const { exportRows } = createTableExport(state);

    await exportRows({ format: "rows" });

    const controls = seen[0]!.query.controls!;
    expect(Object.keys(controls.$sort!)).toEqual(["name", "id"]);
    expect(controls.$sort).toEqual({ name: -1, id: 1 });
    expect(controls.$search).toBe("abc");
  });

  it("pages through every result and reports progress", async () => {
    const { state, seen } = setup({ total: 25 });
    const onProgress = vi.fn();
    const { exportRows, exporting } = createTableExport(state);

    const result = await exportRows({ format: "rows", pageSize: 10, onProgress });

    expect(result.rowCount).toBe(25);
    expect(seen.map((s) => s.page)).toEqual([1, 2, 3]);
    expect(seen.every((s) => s.size === 10)).toBe(true);
    expect(onProgress.mock.calls).toEqual([
      [10, 25],
      [20, 25],
      [25, 25],
    ]);
    expect(exporting.value).toBe(false);
  });

  it("asks for 1000 rows at a time: the first alone, then three side by side", async () => {
    const { state } = setup();
    let running = 0;
    const most: number[] = [];
    const queryFn = vi.fn(async (_query: Uniquery, page: number, size: number) => {
      most.push(++running);
      await new Promise((resolve) => setTimeout(resolve));
      running--;
      const start = (page - 1) * size;
      const data = Array.from({ length: Math.min(size, 5500 - start) }, (_, i) => ({
        id: start + i,
      }));
      return { data, count: 5500, page, itemsPerPage: size, pages: 6 };
    });
    state.fetchPage = queryFn;
    const { exportRows } = createTableExport(state);
    const result = await exportRows({ format: "rows", columns: ["id"] });
    expect(result.format === "rows" && result.rows.map(([id]) => id)).toEqual(
      Array.from({ length: 5500 }, (_, i) => i),
    );
    expect(queryFn.mock.calls.map(([, page, size]) => [page, size])).toEqual(
      [1, 2, 3, 4, 5, 6].map((page) => [page, 1000]),
    );
    expect([most[0], Math.max(...most)]).toEqual([1, 3]);
  });

  it("aborts between pages and clears the in-flight flag", async () => {
    const { state, seen } = setup({ total: 100 });
    const controller = new AbortController();
    const { exportRows, exporting } = createTableExport(state);
    const promise = exportRows({
      format: "rows",
      pageSize: 10,
      signal: controller.signal,
      onProgress: () => controller.abort(),
    });
    await expect(promise).rejects.toMatchObject({ name: "AbortError" });
    expect(seen).toHaveLength(1);
    expect(exporting.value).toBe(false);
  });

  it.each([
    ["pages", undefined],
    ["query", { query: [], one: [] }],
  ] as const)(
    "an abort cancels the request of the client (%s), and nothing is read for a late answer",
    async (method, crud) => {
      const signals: (AbortSignal | undefined)[] = [];
      let answer!: (value: unknown) => void;
      const { state } = startTableState({
        columns: [mockColumn("id")],
        client: stubClient({
          [method]: (...args: { signal?: AbortSignal }[]) => {
            signals.push(args.at(-1)?.signal);
            return new Promise((resolve) => (answer = resolve));
          },
        }),
      });
      if (crud) state.tableDef.value = { ...state.tableDef.value!, crud } as never;
      const { exportRows, exporting } = createTableExport(state);
      const controller = new AbortController();
      const run = exportRows({ signal: controller.signal });
      expect(signals.map((signal) => signal!.aborted)).toEqual([false]);

      controller.abort();
      await expect(run).rejects.toMatchObject({ name: "AbortError" });
      expect(signals[0]!.aborted).toBe(true);
      expect(exporting.value).toBe(false);
      answer(method === "query" ? [{ id: 1 }] : { data: [{ id: 1 }], count: 1 });
      await Promise.resolve();
      expect(signals).toHaveLength(1);
    },
  );

  it("a request that gave up by itself is no cancel of the user", async () => {
    const gaveUp = new DOMException("The operation was aborted.", "AbortError");
    const { state } = startTableState({
      columns: [mockColumn("id")],
      client: stubClient({ pages: () => Promise.reject(gaveUp) }),
    });
    const { signal } = new AbortController();
    for (const format of ["csv", "xlsx"] as const) {
      await expect(createTableExport(state).exportRows({ signal, format })).rejects.toMatchObject({
        name: "TransportError",
        cause: gaveUp,
      });
    }
  });

  it("writes RFC 4180 CSV with a normalised filename", async () => {
    const { state } = setup({ total: 2 });
    state.columnNames.value = ["id", "name"];
    const { exportRows } = createTableExport(state);

    const result = await exportRows({ filename: "orders" });

    expect(result.format).toBe("csv");
    expect(result.format === "csv" && result.filename).toBe("orders.csv");
    expect(result.format === "csv" && result.csv).toBe("id,name\r\n0,n0\r\n1,n1\r\n");
  });

  it("lets per-column formatters win over the global one", async () => {
    const { state } = setup({ total: 1 });
    state.columnNames.value = ["id", "name"];
    const { exportRows } = createTableExport(state);

    const result = await exportRows({
      format: "rows",
      formatCell: (value) => `g:${String(value)}`,
      formatters: { name: (value) => `c:${String(value)}` },
    });

    expect(result.rows[0]).toEqual(["g:0", "c:n0"]);
  });

  it("escapes formula-looking cells unless told not to", async () => {
    const { state } = setup({ total: 1 });
    state.columnNames.value = ["name"];
    const { exportRows } = createTableExport(state);

    const escaped = await exportRows({ formatters: { name: () => "=SUM(A1)" } });
    expect(escaped.format === "csv" && escaped.csv).toContain("'=SUM(A1)");

    const raw = await exportRows({
      csv: { escapeFormulas: false },
      formatters: { name: () => "=SUM(A1)" },
    });
    expect(raw.format === "csv" && raw.csv.includes("'=SUM(A1)")).toBe(false);
  });

  it("passes the csv block through to the writer", async () => {
    const { state } = setup({ total: 1 });
    state.columnNames.value = ["id", "name"];
    const { exportRows } = createTableExport(state);

    const result = await exportRows({ csv: { delimiter: ";", bom: true } });
    expect(result.format === "csv" && result.csv).toBe("\uFEFFid;name\r\n0;n0\r\n");
  });

  it("leaves client-owned columns out of the default set unless a formatter fills them", async () => {
    const displayColumns = [{ key: "score", label: "Score" }];
    const { state } = setup({ total: 1, displayColumns });
    const { exportRows } = createTableExport(state);

    const bare = await exportRows({ format: "rows" });
    expect(bare.columnPaths).not.toContain("score");

    const filled = await exportRows({
      format: "rows",
      formatters: { score: () => "computed" },
    });
    expect(filled.columnPaths).toContain("score");
    expect(filled.format === "rows" && filled.rows[0]).toContain("computed");

    // An explicit list still exports it.
    const explicit = await exportRows({ format: "rows", columns: ["score"] });
    expect(explicit.columnPaths).toEqual(["score"]);
  });

  it("names a path that is no column and has nothing in any row", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { exportRows } = createTableExport(setup({ total: 2 }).state);
    const formatters = { total: () => 1 };
    const columns = ["id", "nmae", "city.name", "total"];
    const result = await exportRows({ format: "rows", columns, formatters });
    expect(result.rows[0]).toEqual([0, null, null, 1]);
    expect(warn.mock.calls.map(([said]) => String(said).split(":")[0])).toEqual([
      '[atscript-ui] The export has nothing for "nmae", "city.name"',
    ]);
    warn.mockRestore();
  });

  it("refuses a second run while one is in flight", async () => {
    const { state } = setup({ total: 2 });
    const { exportRows, exporting, progress } = createTableExport(state);

    const first = exportRows({ format: "rows" });
    expect(exporting.value).toBe(true);
    await expect(exportRows({ format: "rows" })).rejects.toThrow(/already running/);
    await first;
    // The rejected call must not have cleared the first run's state early,
    // and the settled run leaves the handle idle.
    expect(exporting.value).toBe(false);
    expect(progress.value).toBeNull();
  });

  it("never asks the server for $actions", async () => {
    const { state, seen } = setup({ total: 1 });
    state.includeActions.value = true;
    const { exportRows } = createTableExport(state);
    await exportRows({ format: "rows" });
    expect(seen[0]!.query.controls!.$actions).toBeUndefined();
  });
});

describe("downloadExport", () => {
  it("refuses a result that is no file", () => {
    expect(() =>
      downloadExport({
        format: "rows",
        columns: [],
        columnPaths: [],
        rowCount: 0,
        missingTexts: [],
        rows: [],
      }),
    ).toThrow(/needs a file/);
  });
});
