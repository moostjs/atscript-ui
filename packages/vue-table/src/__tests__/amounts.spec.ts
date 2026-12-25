import { serializeMetaType } from "@atscript/db/meta";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { createTableDef, type ColumnDef } from "@atscript/ui";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";
import AsFilterDialog from "../components/defaults/as-filter-dialog.vue";
import AsFilterField from "../components/defaults/as-filter-field.vue";
import AsCellNumber from "../components/defaults/as-cell-number.vue";
import { mountCell, mountWithTableContext } from "./helpers";
import { AmountRow } from "./fixtures/amounts.as";

// Amounts stored in the smallest unit: a table shows and takes the main unit; its filters, and so
// the address and the presets, have the stored number.

enableAutoUnmount(afterEach);

const HINT = "Filter by one currency first";

const def = () => {
  const flags = { sortable: true, filterable: true };
  return createTableDef({
    type: serializeMetaType(AmountRow as unknown as TAtscriptAnnotatedType),
    fields: { id: flags, currency: flags, total: flags, paid: flags, fee: flags },
    primaryKeys: ["id"],
    preferredId: ["id"],
    crud: { query: [], pages: [], one: [] },
    actions: [],
    relations: [],
    searchIndexes: [],
    searchable: false,
    vectorSearchable: false,
  });
};
const columnOf = (path: string): ColumnDef => def().columns.find((c) => c.path === path)!;

function filterField(path: string) {
  const { state, wrapper } = mountWithTableContext(AsFilterField, {
    def: def(),
    props: { column: columnOf(path) },
  });
  const input = wrapper.find<HTMLInputElement>("input");
  return {
    state,
    wrapper,
    input,
    chips: () => wrapper.findAll(".as-filter-field-chip").map((c) => c.text().replace(/\s*×$/, "")),
    async typed(text: string) {
      await input.setValue(text);
      await input.trigger("keydown", { key: "Enter" });
      await flushPromises();
    },
  };
}

it("a cell shows the main unit in the row's currency, without one the stored number", () => {
  const text = (path: string, row: Record<string, unknown>) =>
    mountCell(AsCellNumber, row, columnOf(path), { locale: "en-US" } as never).text();
  expect(text("total", { currency: "EUR", total: 1999 })).toBe("€19.99");
  expect(text("total", { currency: "JPY", total: 1999 })).toBe("¥1,999");
  expect(text("total", { currency: "KWD", total: 1999 }).replaceAll(/\s/g, " ")).toBe("KWD 1.999");
  expect(text("total", { total: 1999 })).toBe("1999");
  expect(text("paid", { currency: "EUR", paid: "9007199254740993" })).toBe(
    "€90,071,992,547,409.93",
  );
});

describe("the filter of an amount", () => {
  it("takes and shows the main unit, the filter has the stored number", async () => {
    const f = filterField("fee");
    await f.typed(">=19.99");
    expect(f.state.filters.value.fee).toEqual([{ type: "gte", value: [1999] }]);
    expect(f.chips()).toEqual([">=19.99"]);
    await f.typed("10...20");
    expect(f.state.filters.value.fee!.at(-1)).toEqual({ type: "bw", value: [1000, 2000] });
    // more digits than a cent has: the text stays
    await f.typed("1.999");
    expect(f.state.filters.value.fee).toHaveLength(2);
    expect(f.input.element.value).toBe("1.999");
  });

  it("in several currencies is locked and says so, until the rows have one", async () => {
    const f = filterField("total");
    expect(f.input.element.placeholder).toBe(HINT);
    expect(f.input.element.readOnly).toBe(true);
    f.state.setFieldFilter("currency", [{ type: "eq", value: ["JPY"] }]);
    await nextTick();
    expect(f.input.element.placeholder).toBe("");
    expect(f.input.element.readOnly).toBe(false);
    await f.typed(">20");
    expect(f.state.filters.value.total).toEqual([{ type: "gt", value: [20] }]);
  });

  it("the dialog: the hint alone, then inputs in the main unit", async () => {
    const { state } = mountWithTableContext(AsFilterDialog, { def: def() });
    state.openFilterDialog(state.allColumns.value.find((c) => c.path === "total")!);
    await flushPromises();
    const all = <T extends Element>(css: string) => [...document.querySelectorAll<T>(css)];
    expect(all(".as-filter-hint").map((e) => e.textContent)).toEqual([HINT]);
    expect(all(".as-filter-condition-row")).toEqual([]);

    state.setFieldFilter("currency", [{ type: "eq", value: ["EUR"] }]);
    await flushPromises();
    expect(all(".as-filter-hint")).toEqual([]);
    const [input] = all<HTMLInputElement>(".as-filter-condition-row input");
    input!.value = "19.99";
    input!.dispatchEvent(new InputEvent("input", { bubbles: true }));
    await flushPromises();
    expect(all(".as-filter-dialog-chip")[0]!.textContent).toContain("19.99");
    const apply = all<HTMLButtonElement>("button").find((b) => b.textContent!.trim() === "Apply")!;
    apply.click();
    await flushPromises();
    expect(state.filters.value.total).toEqual([{ type: "eq", value: [1999] }]);
  });
});
