import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { openSales, saleRows, startSales } from "../__tests__/sales-helpers";
import { flushPromises, mockColumn, startTableState } from "../__tests__/table-helpers";
import { shallowRef, watch } from "../reactivity";
import { createExportButton, type ExportButtonOptions } from "./export-button";
import { createExportDialog } from "./export-dialog";
import type { ReactiveTableState } from "./types";

beforeEach(() => {
  sessionStorage.clear();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});
afterEach(() => void vi.restoreAllMocks());

/** What the button says while it exports. */
async function saidBy(state: ReactiveTableState, options: ExportButtonOptions): Promise<string[]> {
  const said: string[] = [];
  const failed = vi.fn();
  const button = shallowRef<HTMLElement | null>(null);
  const exporter = createExportButton(state, { button, options: () => options, onError: failed });
  watch(exporter.text, (text) => text && said.push(text), { flush: "sync" });
  await exporter.run();
  expect(failed).not.toHaveBeenCalled();
  return said;
}

/** A table of `count` rows; `more`: the server does not tell how many. */
function rows(count: number, more = false) {
  const data = Array.from({ length: count }, (_, id) => ({ id }));
  const answer = { data, count, page: 1, itemsPerPage: 50, pages: 1, ...(more && { more }) };
  const { state } = startTableState({
    columns: [mockColumn("id")],
    queryFn: (async () => answer) as never,
  });
  return state;
}

it.each([
  [1, false, "1 of 1 row"],
  [2, false, "2 of 2 rows"],
  [1, true, "1 row"],
  [2, true, "2 rows"],
])("the button counts %i rows (open: %s): %s", async (count, more, text) => {
  expect((await saidBy(rows(count, more), { format: "csv" })).at(-1)).toBe(text);
});

it("the button and the dialog count groups", async () => {
  const sales = await openSales(saleRows());
  const grouping = { by: ["channel"], totals: [{ fn: "sum" as const, field: "score" }] };
  const { state, load } = await startSales(sales, { grouping });
  await load();
  const options: ExportButtonOptions = { format: "xlsx", content: "groups" };
  expect(await saidBy(state, options)).toContain("2 groups");
  state.setFieldFilter("channel", [{ type: "eq", value: ["web"] }]);
  await flushPromises();
  expect(await saidBy(state, options)).toContain("1 group");

  const dialogOf = (count: number) => {
    state.totalCount.value = count;
    return createExportDialog(state, {
      run: async () => {},
      options: shallowRef(options) as never,
    });
  };
  expect(dialogOf(1082).count.value).toBe("The groups of 1,082 rows");
  expect(dialogOf(1).count.value).toBe("The groups of 1 row");
});

it("an app with a language for its cells alone has the numbers of texts in it, too", async () => {
  const { state, load } = await startSales(await openSales(saleRows()), {
    cells: { language: "de" },
  });
  await load();
  state.totalCount.value = 1082;
  const { count } = createExportDialog(state, {
    run: async () => {},
    options: shallowRef({ format: "xlsx" }) as never,
  });
  expect(count.value).toBe("1.082 rows");
});

it("the dialog has a text for one row", async () => {
  const state = rows(1);
  await state.queryImmediate();
  await flushPromises();
  const { count } = createExportDialog(state, {
    run: async () => {},
    options: shallowRef({ format: "xlsx" }) as never,
  });
  expect(count.value).toBe("1 row");
});
