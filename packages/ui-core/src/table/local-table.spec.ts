import { getUiTexts } from "@atscript/ui";
import { describe, expect, it } from "vitest";
import { ref, shallowRef } from "vue";
import { createLocalTable, type LocalTableOptions } from "./local-table";
import { flushPromises, mockColumn } from "../__tests__/table-helpers";

type Rows = Record<string, unknown>[];

function setup(opts: Partial<LocalTableOptions> = {}) {
  const rows = shallowRef<Rows>([{ id: 1 }, { id: 2 }]);
  const table = createLocalTable(
    { rows, columns: [mockColumn("id")], ...opts },
    { texts: getUiTexts() },
  );
  return { rows, table, state: table.state };
}

const ids = (rows: Rows) => rows.map((row) => row.id);

describe("createLocalTable", () => {
  it("lists nothing before its start", async () => {
    const { state } = setup();
    await flushPromises();
    expect(state.tableDef.value).toBeNull();
    expect(state.results.value).toEqual([]);
  });

  it("follows the rows, until it is stopped", async () => {
    const { rows, table, state } = setup();
    const stop = table.start();
    await flushPromises();
    expect(ids(state.results.value)).toEqual([1, 2]);
    rows.value = [{ id: 3 }];
    await flushPromises();
    expect(ids(state.results.value)).toEqual([3]);
    stop();
    rows.value = [{ id: 4 }];
    await flushPromises();
    expect(ids(state.results.value)).toEqual([3]);
    table.start();
    await flushPromises();
    expect(ids(state.results.value)).toEqual([4]);
  });

  it("asks once after a start, a stop and a start, also for a getter of new rows", async () => {
    let read = 0;
    const { table, state } = setup({
      rows: () => {
        read++;
        return [{ id: 1 }];
      },
    });
    table.start()();
    table.start();
    await flushPromises();
    const after = read;
    await flushPromises();
    expect(read).toBe(after);
    expect(ids(state.results.value)).toEqual([1]);
  });

  it("keeps of the selection what the new rows still have", async () => {
    const selectedRows = ref<unknown[]>([]);
    const { rows, table } = setup({ selection: { rowValueFn: (r) => r.id, selectedRows } });
    table.start();
    await flushPromises();
    selectedRows.value = [1, 2];
    rows.value = [{ id: 2 }, { id: 3 }];
    await flushPromises();
    expect(selectedRows.value).toEqual([2]);
  });
});
