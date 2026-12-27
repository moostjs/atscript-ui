import { readSheets } from "../../../ui-table/src/__tests__/xlsx-reader";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startTableState, mockColumn } from "../__tests__/table-helpers";
import { shallowRef } from "../reactivity";
import { createExportButton } from "./export-button";
import { createTableExport } from "./table-export";

const COLUMNS = [
  mockColumn("id", { label: "Order", type: "number" }),
  mockColumn("customerId", { label: "Customer", valueHelpInfo: { url: "/c" } as never }),
  mockColumn("repId", { label: "Sales rep", valueHelpInfo: { url: "/r" } as never }),
];
const ROWS = [
  { id: 1, customerId: 8, repId: 21 },
  { id: 2, customerId: 21, repId: 8 },
];
const refused = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });

/** A table whose dictionaries fail with `answers`, one after the other; then they answer. */
function setup(answers: Record<string, number[]>) {
  const { state } = startTableState({
    columns: COLUMNS,
    queryFn: async () => ({ data: ROWS, count: 2, page: 1, itemsPerPage: 1000, pages: 1 }),
  });
  const known = new Set<string>();
  const asked: string[] = [];
  state.loadValueTexts = async ([column], _rows, options) => {
    const url = column!.valueHelpInfo?.url;
    if (!url) return;
    asked.push(url);
    const status = answers[url]?.shift();
    if (status === undefined) known.add(url);
    else if (options?.isStrict) throw refused(status);
  };
  state.valueText = (column) =>
    known.has(column.valueHelpInfo?.url ?? "")
      ? { text: `${column.valueHelpInfo!.url} name`, arrangement: "textKey" }
      : undefined;
  Object.defineProperty(state, "textOptions", {
    value: shallowRef({ ...state.textOptions.value, valueText: state.valueText }),
  });
  return { state, asked };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the names of the codes in an export", () => {
  it("wait like the rows when the server answers 429, and nothing is missing then", async () => {
    vi.useFakeTimers();
    const { state, asked } = setup({ "/c": [429, 429] });
    const run = createTableExport(state).exportRows({ format: "csv" });
    await vi.advanceTimersByTimeAsync(999);
    expect(asked).toEqual(["/c", "/r"]);
    await vi.advanceTimersByTimeAsync(2001);
    const { csv, missingTexts } = await run;
    expect(asked).toEqual(["/c", "/r", "/c", "/c"]);
    expect(missingTexts).toEqual([]);
    expect(csv.split("\r\n")[1]).toBe("1,/c name (8),/r name (21)");
  });

  it.each([
    ["403 at once", [403], 0],
    ["429 each time", [429, 429, 429, 429], 7000],
  ])("%s: there is a file with the codes, and the result says which", async (_, answers, ms) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const { state } = setup({ "/c": [...answers] });
    const run = createTableExport(state).exportRows({ format: "xlsx" });
    let isOver = false;
    void run.then(() => (isOver = true));
    let waited = 0;
    while (!isOver) {
      await new Promise((resolve) => setImmediate(resolve));
      if (waited < ms) await vi.advanceTimersByTimeAsync(100);
      waited += 100;
    }
    const { file, missingTexts } = await run;
    expect(missingTexts).toEqual(["customerId"]);
    const [, first] = (await readSheets(file)).get("export")!;
    expect(first!.cells.slice(1)).toEqual([8, "/r name (21)"]);
  });

  it("a cancel ends the wait for them at once", async () => {
    vi.useFakeTimers();
    const { state, asked } = setup({ "/c": [429] });
    const controller = new AbortController();
    const run = createTableExport(state).exportRows({ signal: controller.signal });
    const result = expect(run).rejects.toMatchObject({ name: "AbortError" });
    await vi.advanceTimersByTimeAsync(100);
    controller.abort();
    await result;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(asked).toEqual(["/c", "/r"]);
  });

  it("the user gets the file, and is told what it lacks: the dialog stays for that", async () => {
    vi.stubGlobal("URL", { createObjectURL: () => "blob:1", revokeObjectURL: () => {} });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const { state } = setup({ "/c": [403], "/r": [403] });
    const onExported = vi.fn();
    const onError = vi.fn();
    const button = createExportButton(state, {
      button: shallowRef(null),
      options: () => ({ format: "csv" }),
      onExported,
      onError,
    });
    button.show();
    await button.run();
    expect(button.error.value).toBe(
      "The file is saved, but the names in Customer, Sales rep could not be read. It has their codes only.",
    );
    expect([button.open.value, button.message.value]).toEqual([true, ""]);
    expect([click, onExported, onError].map(({ mock }) => mock.calls.length)).toEqual([1, 1, 0]);

    await button.run();
    expect([button.open.value, button.error.value]).toEqual([false, ""]);
    expect(button.message.value).toBe("Export finished");
  });
});
