// @vitest-environment happy-dom
//
// Under a local sort (a sorter on a client-owned display column) the page
// shows `renderedResults`, not `results`: every path that resolves "the row
// at this index" — a click, Space / Enter, a double-click, the toolbar's row
// level — must find the row shown there.
import { afterEach, describe, expect, it } from "vitest";
import { flushPromises } from "@vue/test-utils";
import AsTable from "../components/as-table.vue";
import { captureMainActions, mockColumn, mountWithTableContext } from "./helpers";

type Row = Record<string, unknown>;

afterEach(() => {
  document.body.innerHTML = "";
});

/** `<AsTable>` over ids 1, 2, 3 shown as 3, 2, 1 by a local sort. */
async function mountSorted(select: "none" | "multi") {
  const mounted = mountWithTableContext(AsTable, {
    columns: [mockColumn("id")],
    displayColumns: [
      { key: "rank", label: "Rank", sortable: "local", sortValue: (r: Row) => -(r.id as number) },
    ],
    seedRows: [{ id: 1 }, { id: 2 }, { id: 3 }],
    props: { select },
  });
  mounted.state.sorters.value = [{ field: "rank", direction: "asc" }];
  await flushPromises();
  expect(mounted.wrapper.findAll("tbody tr")[0]!.text()).toContain("3");
  return mounted;
}

const ids = (rows: unknown[]) => rows.map((r) => (r as { id: number }).id);

describe("local sort — the row shown is the row acted on", () => {
  it("renderedResults is the page in the order shown; getActiveRow reads it", async () => {
    const { state } = await mountSorted("none");
    expect(ids(state.renderedResults.value)).toEqual([3, 2, 1]);
    state.setActive(0);
    expect(state.getActiveRow()).toMatchObject({ id: 3 });
  });

  it("Space on the active row toggles the row shown there", async () => {
    const { wrapper, state } = await mountSorted("multi");
    state.setActive(0);
    await wrapper.find("tbody").trigger("keydown", { key: " " });
    expect(ids(state.selectedRows.value)).toEqual([3]);
  });

  it("Enter fires the main action for the row shown", async () => {
    const { wrapper, state } = await mountSorted("none");
    const { captured } = captureMainActions(state);
    state.setActive(0);
    await wrapper.find("tbody").trigger("keydown", { key: "Enter" });
    expect(captured.map((r) => r.row.id)).toEqual([3]);
  });

  it("a double-click fires the main action for the clicked row", async () => {
    const { wrapper, state } = await mountSorted("none");
    const { captured } = captureMainActions(state);
    await wrapper.findAll("tbody tr")[0]!.trigger("dblclick");
    expect(captured.map((r) => r.row.id)).toEqual([3]);
  });
});
