import { describe, expect, expectTypeOf, it, vi } from "vitest";
import type { SaleRow } from "../__tests__/fixtures/sales.as";
import { createTableRenderer } from "./renderer";
import { hasRowHooks, resolveRowMeta } from "./row-meta";
import { keepStatus, resolveRowStatus, statusWords, type CellStatusMap } from "./status";
import { computed } from "../reactivity";
import { mockColumn, startTableState } from "../__tests__/table-helpers";

type Row = { id: number; stock?: number; name?: string };
const stock = mockColumn("stock");
const setup = (map?: CellStatusMap<Row>) => {
  const { state } = startTableState({ columns: [stock] });
  state.cellStatusMap.value = map;
  return state;
};
const t = ((code: string) => code) as never;

describe("state.cellStatus", () => {
  it("says what the function of the column says", () => {
    const state = setup({
      stock: ({ stock = 0 }) => (stock < 10 ? { status: "warning", text: "Low" } : "good"),
      name: undefined,
    });
    expect(state.cellStatus({ id: 1, stock: 3 }, stock)).toEqual({
      status: "warning",
      text: "Low",
    });
    expect(state.cellStatus({ id: 1, stock: 30 }, stock)).toEqual({ status: "good" });
    expect(state.cellStatus({ id: 1 }, { path: "name" })).toBeUndefined();
    expect(state.cellStatus({ id: 1 }, { path: "toString" })).toBeUndefined();
    state.cellStatusMap.value = undefined;
    expect(state.cellStatus({ id: 1 }, stock)).toBeUndefined();
  });

  it.each([undefined, null, "", "urgent", "toString", { status: "urgent" }, {}])(
    "%j is no status",
    (answer) => {
      expect(setup({ stock: () => answer as never }).cellStatus({}, stock)).toBeUndefined();
    },
  );

  it("is the same object for the same status without a text", () => {
    const state = setup({ stock: () => "error" });
    expect(state.cellStatus({ id: 1 }, stock)).toBe(state.cellStatus({ id: 2 }, stock));
    const low = { status: "warning", text: "Low" } as const;
    expect(keepStatus(low, { ...low })).toBe(low);
    expect(keepStatus(low, { ...low, text: "Out" })).toEqual({ status: "warning", text: "Out" });
    expect(keepStatus(low, undefined)).toBeUndefined();
  });

  it("leaves the cell without one where the function throws, and tells it once", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const state = setup({
      stock: ({ id }) => {
        if (id === 2) throw new Error("not for 2");
        return "good";
      },
    });
    expect([1, 2, 2, 3].map((id) => state.cellStatus({ id }, stock)?.status)).toEqual([
      "good",
      undefined,
      undefined,
      "good",
    ]);
    await Promise.resolve();
    expect(logged).toHaveBeenCalledOnce();
    expect(logged.mock.calls[0]![0]).toContain("`cellStatus of stock`");
    logged.mockRestore();
  });

  it("is asked again for another map only, and may be a method of it", () => {
    const ask = vi.fn(function (this: CellStatusMap) {
      return this.name!({});
    });
    const state = setup({ stock: ask, name: () => "info" });
    const status = computed(() => state.cellStatus({ id: 1 }, stock));
    expect([status.value, status.value]).toEqual([{ status: "info" }, { status: "info" }]);
    expect(ask).toHaveBeenCalledOnce();
    state.cellStatusMap.value = { stock: () => "good" };
    expect(status.value).toEqual({ status: "good" });
  });

  it("comes from the renderer, and goes with it", () => {
    const state = setup();
    const map: CellStatusMap = { stock: () => "good" };
    const stop = createTableRenderer(state, {
      select: () => "none",
      cellStatus: () => map,
    }).start();
    expect(state.cellStatusMap.value).toBe(map);
    stop();
    expect(state.cellStatusMap.value).toBeUndefined();
  });
});

describe("CellStatusMap", () => {
  it("knows the columns and the row of a model", () => {
    const sales: CellStatusMap<SaleRow> = {
      channel: (row) => {
        expectTypeOf(row).toEqualTypeOf<SaleRow>();
        return row.channel === "web" ? "info" : null;
      },
      "address.city": (row) => (row.address.city ? "good" : { status: "warning", text: "None" }),
      score: null,
    };
    // @ts-expect-error -- a misspelt field
    const field: CellStatusMap<SaleRow> = { chanel: () => "info" };
    // @ts-expect-error -- a misspelt field below another one
    const below: CellStatusMap<SaleRow> = { "address.ctiy": () => "info" };
    // @ts-expect-error -- no such status
    const status: CellStatusMap<SaleRow> = { score: () => "urgent" };
    const value: CellStatusMap<SaleRow> = {
      // @ts-expect-error -- no such value
      channel: (row) => (row.channel === "x" ? "info" : null),
    };
    // @ts-expect-error -- a misspelt field beside those of another map
    const more: CellStatusMap<SaleRow> = { ...sales, scor: null };
    void [field, below, status, value, more];
    // A table takes a map for any rows.
    expectTypeOf(sales).toExtend<CellStatusMap>();
  });

  it("takes the keys of columns of the page after the model", () => {
    const sales: CellStatusMap<SaleRow, "margin"> = {
      margin: (row) => (row.score > 1 ? "good" : "error"),
      score: () => "info",
    };
    expectTypeOf(sales).toExtend<CellStatusMap<SaleRow>>();
    // @ts-expect-error -- neither of the model nor of the page
    const wrong: CellStatusMap<SaleRow, "margin"> = { margn: () => "info" };
    void wrong;
  });

  it("switches a column off with `null`", () => {
    const base: CellStatusMap<Row> = { stock: () => "good", name: () => "info" };
    const state = setup({ ...base, stock: null });
    expect(state.cellStatus({ id: 1, stock: 1 }, stock)).toBeUndefined();
    expect(state.cellStatus({ id: 1 }, { path: "name" })).toEqual({ status: "info" });
  });
});

describe("rowStatus", () => {
  it("is in the attributes of the row, and wins over those of the app", () => {
    const hooks = {
      rowAttrs: () => ({ title: "mine", "data-as-status": "mine", lang: "en" }),
      rowStatus: ({ id }: Row) => (id === 1 ? "error" : { status: "info", text: "New" }) as never,
    };
    const attrs = (id: number) => resolveRowMeta(undefined, hooks, { id }, 0, () => false).attrs;
    expect(hasRowHooks(undefined, { rowStatus: hooks.rowStatus })).toBe(true);
    expect(attrs(1)).toEqual({ title: "mine", "data-as-status": "error", lang: "en" });
    expect(attrs(2)).toEqual({ title: "New", "data-as-status": "info", lang: "en" });
  });

  it("leaves the row as it is without a status, and when it throws", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(resolveRowStatus(() => undefined, {})).toBeUndefined();
    const attrs = { title: "mine" };
    const throws = () => {
      throw new Error("no");
    };
    const hooks = { rowAttrs: () => attrs, rowStatus: throws };
    expect(resolveRowMeta(undefined, hooks, {}, 0, () => false).attrs).toBe(attrs);
    logged.mockRestore();
  });
});

it("a status is said by its text, else by its name", () => {
  expect(statusWords({ status: "warning", text: "Low" }, t)).toBe("Low");
  expect(statusWords({ status: "warning" }, t)).toBe("UI_STATUS_WARNING");
});
