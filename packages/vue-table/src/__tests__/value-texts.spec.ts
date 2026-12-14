// A code bound to a dictionary shows the dictionary's label (since 0.1.207): one flow — the
// table state's `valueText` / `cellText` — for the stock cells, a custom table built from
// the root's slot props or its context, the filter chips and the export.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick } from "vue";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import {
  arrangeText,
  invalidateValueHelpCache,
  resetDefaultClientFactory,
  resetMetaCache,
  setDefaultClientFactory,
  type ClientFactory,
  type ColumnDef,
  type MetaResponse,
} from "@atscript/ui";
import { defineAnnotatedType, serializeAnnotatedType } from "@atscript/typescript/utils";
import { formatCellText, type CellTextOptions } from "@atscript/ui-table";
import type { Uniquery } from "@uniqu/core";
import AsTableRoot from "../components/as-table-root.vue";
import AsTable from "../components/as-table.vue";
import AsFilterDialog from "../components/defaults/as-filter-dialog.vue";
import AsFilterField from "../components/defaults/as-filter-field.vue";
import { provideCellLocale } from "../composables/use-cell-locale";
import { useTableContext } from "../composables/use-table-state";
import { useTableExport } from "../composables/use-table-export";
import { useConditionFormat } from "../index";
import type { ReactiveTableState, TVueTableActionInfo } from "../types";
import { mockColumn, mountTableState, mountWithTableContext, stubClient } from "./helpers";

type Row = Record<string, unknown>;

const CATEGORIES: Row[] = [
  { id: 1, name: "Books" },
  { id: 2, name: "Games" },
];

function categoriesMeta(): MetaResponse {
  const type = defineAnnotatedType("object")
    .prop(
      "id",
      defineAnnotatedType()
        .designType("number")
        .annotate("meta.id" as never, true as never).$type,
    )
    .prop(
      "name",
      defineAnnotatedType()
        .designType("string")
        .annotate("ui.dict.label" as never, true as never).$type,
    ).$type;
  return {
    type: serializeAnnotatedType(type),
    fields: {
      id: { sortable: true, filterable: true },
      name: { sortable: true, filterable: true },
    },
    primaryKeys: ["id"],
    preferredId: ["id"],
    crud: { query: [], pages: [], one: [] },
    actions: [],
    searchable: false,
    vectorSearchable: false,
    searchIndexes: [],
    relations: [],
  };
}

let lookups: Uniquery[];
/** Pages a picker table read. */
let pages: number;
/** The dictionary's `/meta` reads. */
let metas: number;
/** The dictionary's `/meta` answers once this settles. */
let metaGate: Promise<unknown>;

beforeEach(() => {
  lookups = [];
  pages = 0;
  metas = 0;
  metaGate = Promise.resolve();
  setDefaultClientFactory(
    () =>
      ({
        meta: () => {
          metas++;
          return metaGate.then(categoriesMeta);
        },
        invalidateMeta: () => {},
        query: (q: Uniquery) => {
          lookups.push(q);
          const wanted = (q.filter as { id?: { $in?: unknown[] } } | undefined)?.id?.$in;
          return Promise.resolve(CATEGORIES.filter((r) => !wanted || wanted.includes(r.id)));
        },
        pages: () => {
          pages++;
          const data = CATEGORIES;
          return Promise.resolve({ data, count: 2, page: 1, itemsPerPage: 10, pages: 1 });
        },
      }) as never,
  );
});

afterEach(() => {
  resetMetaCache();
  resetDefaultClientFactory();
});
// Unmounted before the caches reset (after hooks run last-registered first): a mounted
// view re-reads its texts when they are dropped.
enableAutoUnmount(afterEach);

const category: ColumnDef = mockColumn("categoryId", {
  label: "Category",
  type: "ref",
  valueHelpInfo: { url: "/categories", targetField: "id" },
});
const columns = [mockColumn("id"), category];
const rows: Row[] = [
  { id: 10, categoryId: 1 },
  { id: 11, categoryId: 2 },
  { id: 12, categoryId: 1 },
];

/** Lets the dictionary resolve, the tick's lookup go out and its texts land. */
async function settle() {
  for (let i = 0; i < 4; i++) {
    await flushPromises();
    await new Promise((r) => setTimeout(r, 0));
  }
  await nextTick();
}

/** The codes each lookup by key asked for. */
const lookedUp = () => lookups.map((q) => (q.filter as { id: { $in: unknown[] } }).id.$in);

/** A `queryFn` paging `data`. */
const pagedQuery = (data: Row[]) => (_q: Uniquery, page: number, size: number) =>
  Promise.resolve({
    data: data.slice((page - 1) * size, page * size),
    count: data.length,
    page,
    itemsPerPage: size,
    pages: Math.ceil(data.length / size),
  });

/** 60 rows with codes 100…159. */
const windowRows = Array.from({ length: 60 }, (_, i) => ({ id: i, categoryId: 100 + i }));

/** A window table over {@link windowRows} in blocks of 20, 10 rows in view: queried, landed. */
async function windowTable(tableColumns: ColumnDef[]) {
  const { state } = mountTableState({
    columns: tableColumns,
    queryFn: pagedQuery(windowRows),
    blockSize: 20,
  });
  state.viewportRowCount.value = 10;
  state.query();
  await settle();
  return state;
}

/** Scrolls a window table five rows at a time, reading `column`'s visible cells as a render does. */
async function scrollAndRead(state: ReactiveTableState, column: ColumnDef) {
  for (let top = 0; top + 10 <= windowRows.length; top += 5) {
    await state.loadRange(top, 10);
    for (let i = top; i < top + 10; i++) {
      const row = state.windowCache.value.get(i);
      if (row) state.cellText(row, column);
    }
    await settle();
  }
}

function localTable(slot: (props: Record<string, unknown>) => unknown) {
  return mount(
    defineComponent({
      setup: () => () =>
        h(AsTableRoot, { rows, columns, rowValueFn: (row: Row) => row.id }, { default: slot }),
    }),
    { attachTo: document.body },
  );
}

describe("a column bound to a labelled dictionary", () => {
  it("the stock cell shows the code, then the label — one batched read per dictionary", async () => {
    let release!: () => void;
    metaGate = new Promise<void>((resolve) => (release = resolve));
    const wrapper = localTable(() => h(AsTable, { select: "none" }));
    await settle();
    const cells = () => wrapper.findAll("tbody tr").map((tr) => tr.findAll("td")[1]!.text());
    expect(cells()).toEqual(["1", "2", "1"]);
    release();
    await settle();
    expect(cells()).toEqual(["Books (1)", "Games (2)", "Books (1)"]);
    expect(lookups).toEqual([
      { filter: { id: { $in: [1, 2] } }, controls: { $select: ["id", "name"], $limit: 4 } },
    ]);
  });

  it("a custom table built from AsTableRoot's slot props shows it (no AsTable)", async () => {
    const wrapper = localTable((props) => {
      const { results, cellText, valueText, textOptions } = props as {
        results: Row[];
        cellText: (row: Row, column: ColumnDef) => string;
        valueText: (column: ColumnDef, value: unknown) => { text: string } | undefined;
        textOptions: CellTextOptions;
      };
      return h(
        "ul",
        results.map((row) =>
          h("li", [
            h("b", cellText(row, category)),
            h("i", valueText(category, row.categoryId)?.text ?? ""),
            // a custom cell or export words values with the table's own options
            h("u", formatCellText(category, row, textOptions)),
          ]),
        ),
      );
    });
    await settle();
    expect(wrapper.findAll("li u").map((u) => u.text())).toEqual([
      "Books (1)",
      "Games (2)",
      "Books (1)",
    ]);
    expect(wrapper.findAll("li b").map((b) => b.text())).toEqual([
      "Books (1)",
      "Games (2)",
      "Books (1)",
    ]);
    expect(wrapper.findAll("li i").map((i) => i.text())).toEqual(["Books", "Games", "Books"]);
  });

  it("a custom cell reads it from the table context", async () => {
    const Custom = defineComponent({
      setup() {
        const { state } = useTableContext();
        return () =>
          h(
            "p",
            state.results.value.map((row) => {
              const found = state.valueText(category, row.categoryId);
              return h(
                "span",
                arrangeText(String(row.categoryId), found?.text, found?.arrangement),
              );
            }),
          );
      },
    });
    const wrapper = localTable(() => h(Custom));
    await settle();
    expect(wrapper.findAll("p span").map((s) => s.text())).toEqual([
      "Books (1)",
      "Games (2)",
      "Books (1)",
    ]);
  });

  it("a @ui.valueLabel sibling wins in the row: no read", async () => {
    const sibling = { ...category, valueLabel: { path: "categoryName", arrangement: "text" } };
    const row = { categoryId: 1, categoryName: "Local" };
    const { state } = mountTableState({ columns: [sibling as ColumnDef], data: [row] });
    state.query();
    await settle();
    expect(state.cellText(state.results.value[0]!, sibling as ColumnDef)).toBe("Local");
    await settle();
    // the rows that landed hold no code to read: not even the dictionary's `/meta`
    expect(lookups).toEqual([]);
    expect(metas).toBe(0);
  });

  it("filter chips show the label; the query keeps the code", async () => {
    const { wrapper, state } = mountWithTableContext(AsFilterField, {
      columns,
      props: { column: category },
    });
    state.setFieldFilter("categoryId", [
      { type: "eq", value: [2] },
      { type: "ne", value: [1] },
    ]);
    await settle();
    const chips = wrapper
      .findAll(".as-filter-field-chip")
      .map((c) => c.text().replace(/\s*×?\s*$/, ""));
    expect(chips).toEqual(["Games (2)", "!=Books (1)"]);
    expect(JSON.stringify(state.buildQuery().filter)).not.toContain("Games");
  });

  it("export reads each page's texts before it writes the rows", async () => {
    const { state } = mountTableState({ columns, queryFn: pagedQuery(rows) });
    state.columnNames.value = ["id", "categoryId"];
    const { exportRows } = useTableExport({ state, client: stubClient(), controls: {} });
    const result = await exportRows({ format: "rows", pageSize: 2 });
    expect(result.format === "rows" && result.rows).toEqual([
      [10, "Books (1)"],
      [11, "Games (2)"],
      [12, "Books (1)"],
    ]);
    // one read per page; the second page's code is already known
    expect(lookedUp()).toEqual([[1, 2]]);
  });

  // WHY: a `@ui.type 'select'` column's picker lists the dictionary as options ("Games"); its
  // inline chips worded the values with that options column, unlike the cells and the dialog.
  it("inline chips of a select-typed column word the values as the cells do", async () => {
    const select = { ...category, type: "select" };
    const { wrapper, state } = mountWithTableContext(AsFilterField, {
      columns: [mockColumn("id"), select],
      props: { column: select },
    });
    state.setFieldFilter("categoryId", [{ type: "eq", value: [2] }]);
    await settle();
    // the picker lists the dictionary's values as options
    expect(lookups.some((q) => !(q.filter as { id?: unknown } | undefined)?.id)).toBe(true);
    const chips = wrapper
      .findAll(".as-filter-field-chip")
      .map((c) => c.text().replace(/\s*×?\s*$/, ""));
    expect(chips).toEqual(["Games (2)"]);
    // the filter dialog it opens gets the column itself too, so its chips read alike
    await wrapper.find(".as-filter-field-f4").trigger("click");
    expect(state.filterDialogColumn.value).toEqual(select); // not the picker's options column
  });

  // WHY: decision 2 — every row a picker reads fills the texts; the inline dropdown and the
  // dialog read through their inner table, which fed nothing.
  it("the inline dropdown's rows fill the texts: no read by key", async () => {
    const { wrapper, state } = mountWithTableContext(AsFilterField, {
      columns,
      props: { column: category },
    });
    await settle();
    await wrapper.find(".as-filter-field-input").trigger("click");
    await settle();
    expect(pages).toBeGreaterThan(0);
    state.valueText(category, 2);
    await settle();
    expect(state.valueText(category, 2)?.text).toBe("Games");
    expect(lookups.filter((q) => (q.filter as { id?: unknown } | undefined)?.id)).toEqual([]);
  });

  // WHY: a local-mode table (`rows`) took no zone from the cell locale: its date chips and
  // inputs read the browser's zone while its cells read the cell locale's.
  it("a local table reads dates in the cell locale's zone — one zone for cells and filters", async () => {
    const at = mockColumn("at", { label: "At", type: "date" });
    const seen: { zone?: string; text?: string } = {};
    const Probe = defineComponent({
      setup() {
        const { state } = useTableContext();
        return () => {
          seen.zone = state.timeZone.value;
          const row = state.results.value[0];
          seen.text = row ? state.cellText(row, at) : undefined;
          return h("span");
        };
      },
    });
    mount(
      defineComponent({
        setup() {
          provideCellLocale({ language: "en-US", timezone: "Asia/Tokyo" });
          return () =>
            h(
              AsTableRoot,
              { rows: [{ id: 1, at: "2026-03-05T23:30:00.000Z" }], columns: [at] },
              { default: () => h(Probe) },
            );
        },
      }),
      { attachTo: document.body },
    );
    await settle();
    expect(seen.zone).toBe("Asia/Tokyo");
    expect(seen.text).toBe("Mar 06, 2026");
  });
});

/** The texts of the cells a custom table body (`Cells`) renders. */
const cellsOf = (wrapper: { findAll: (s: string) => { text: () => string }[] }) =>
  wrapper.findAll("p span").map((span) => span.text());
/** The filter dialog, rendered in a portal. */
const filterDialog = () => document.body.querySelector(".as-filter-dialog-content")!;

describe("reads that ask nothing or ask once", () => {
  /** A custom table body: the rows' category cells, through the context. */
  const Cells = defineComponent({
    setup() {
      const { state } = useTableContext();
      return () =>
        h(
          "p",
          state.results.value.map((row) => h("span", state.cellText(row, category))),
        );
    },
  });

  // WHY: the dialog's draft chips re-worded on every keystroke, and each re-wording read the
  // typed code's text by key — one lookup per keystroke.
  it("the filter dialog's draft chips read known texts only: typing asks nothing", async () => {
    const { state } = mountWithTableContext(AsFilterDialog, { columns });
    state.openFilterDialog(category);
    await settle();
    // the value-help tab's picker table read the dictionary: its rows are known texts
    expect(pages).toBeGreaterThan(0);
    const tab = filterDialog().querySelectorAll<HTMLElement>(".as-config-tab-trigger")[1]!;
    tab.dispatchEvent(new MouseEvent("mousedown", { button: 0, bubbles: true }));
    await settle();
    const type = filterDialog().querySelector<HTMLSelectElement>(".as-filter-condition-select")!;
    type.value = "eq";
    type.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    const input = filterDialog().querySelector<HTMLInputElement>(".as-filter-input")!;
    for (const text of ["2", "23", "234", "2"]) {
      input.value = text;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await settle();
    }
    const chips = [...filterDialog().querySelectorAll(".as-filter-dialog-chip")].map((c) =>
      c.textContent!.trim(),
    );
    // a value the picker listed shows its text; nothing was read by key
    expect(chips).toEqual(["Games (2)"]);
    expect(lookups.filter((q) => (q.filter as { id?: unknown } | undefined)?.id)).toEqual([]);
  });

  // A custom filter dialog words its chips as the stock one does: `draft` chips use only the
  // texts already known, the applied ones read a missing text.
  it("useConditionFormat: draft chips read known texts only, applied chips read the text", async () => {
    const { state } = mountTableState({ columns });
    const draft = useConditionFormat(state, { draft: true });
    const applied = useConditionFormat(state);
    const games = { type: "eq" as const, value: [2] };
    expect(draft.formatCondition(category, games)).toBe("2");
    await settle();
    expect(lookups).toEqual([]);

    expect(applied.formatCondition(category, games)).toBe("2");
    await settle();
    expect(lookups).toHaveLength(1);
    expect(applied.formatCondition(category, games)).toBe("Games (2)");
    // known now: the draft chip shows it too
    expect(draft.formatCondition(category, games)).toBe("Games (2)");
  });

  // WHY: texts were read lazily at render: a window table sent a lookup per scroll step (each
  // step showed a few new codes), not one per range of rows that landed.
  it("a window table reads each landed range's texts once: scrolling asks nothing more", async () => {
    const state = await windowTable(columns);
    await scrollAndRead(state, category);
    expect(state.windowCache.value.size).toBe(60);
    expect(lookedUp().map((codes) => codes.length)).toEqual([20, 20, 20]);
  });

  // WHY: every table action or delete dropped every text and label — the labelled cells
  // flashed to bare codes for a round trip.
  it("after an action the cells keep their texts and read them again once", async () => {
    const { state, wrapper, client } = mountWithTableContext(Cells, {
      columns,
      data: rows,
      seedRows: rows,
    });
    const action = vi.fn(async () => ({}));
    (client as unknown as { action: typeof action }).action = action;
    await settle();
    expect(cellsOf(wrapper)).toEqual(["Books (1)", "Games (2)", "Books (1)"]);
    const asked = lookups.length;
    const read = metas;
    CATEGORIES[0]!.name = "Novels";
    try {
      const block = { name: "block", label: "Block", level: "row", processor: "backend" };
      await state.actions.invoke(block as TVueTableActionInfo, { id: 10 });
      expect(action).toHaveBeenCalled();
      await nextTick();
      // stale, not gone
      expect(cellsOf(wrapper)).toEqual(["Books (1)", "Games (2)", "Books (1)"]);
      await settle();
      expect(lookups).toHaveLength(asked + 1);
      expect(cellsOf(wrapper)).toEqual(["Novels (1)", "Games (2)", "Novels (1)"]);
      // the binding's label is metadata: the dictionary's `/meta` is not read again
      expect(metas).toBe(read);
    } finally {
      CATEGORIES[0]!.name = "Books";
    }
  });

  it("invalidateValueHelpCache keeps a custom table's texts too", async () => {
    const { wrapper } = mountWithTableContext(Cells, { columns, seedRows: rows });
    await settle();
    invalidateValueHelpCache();
    await nextTick();
    expect(cellsOf(wrapper)).toEqual(["Books (1)", "Games (2)", "Books (1)"]);
  });

  // WHY: the factory lived in two fields — the state's (texts) and the context's (pickers) —
  // which a custom root could set apart; the context now reads the state's.
  it("the table's client factory is the state's", () => {
    const factory = (() => ({})) as unknown as ClientFactory;
    let seen: ReturnType<typeof useTableContext> | undefined;
    const Probe = defineComponent({
      setup() {
        seen = useTableContext();
        return () => h("i");
      },
    });
    const { state } = mountWithTableContext(Probe, { columns, clientFactory: factory });
    expect(state.clientFactory).toBe(factory);
    expect(seen!.state.clientFactory).toBe(factory);
  });
});

describe("a column with a named cell component (@ui.table.component)", () => {
  const badge: ColumnDef = { ...category, component: "badge" };

  it("a stock column's texts load as its page lands, before any cell reads", async () => {
    const { state } = mountTableState({ columns, data: rows });
    state.query();
    await settle();
    expect(lookedUp()).toEqual([[1, 2]]);
  });

  it("a cell that never reads a text costs no request", async () => {
    const { state } = mountTableState({ columns: [mockColumn("id"), badge], data: rows });
    state.query();
    await settle();
    state.query();
    await settle();
    expect(lookups).toEqual([]);
    expect(metas).toBe(0);
  });

  // WHY: the chips and the export read through the cells' text options, so one chip on the
  // column or one export turned its page preload back on.
  it("an applied filter chip does not count as a cell reading", async () => {
    const { state } = mountTableState({ columns: [mockColumn("id"), badge], data: rows });
    const chips = useConditionFormat(state);
    // the chip reads as a render does: again once the dictionary's label resolved
    chips.formatValue("categoryId", 1);
    await settle();
    chips.formatValue("categoryId", 1);
    await settle();
    expect(chips.formatValue("categoryId", 1)).toBe("Books (1)");
    expect(lookedUp()).toEqual([[1]]);
    state.query();
    await settle();
    // code 2 lands with the page: nothing asks for it
    expect(lookedUp()).toEqual([[1]]);
  });

  it("a peek read (a draft chip) does not count as a cell reading", async () => {
    const { state } = mountTableState({ columns: [mockColumn("id"), badge], data: rows });
    expect(state.valueText(badge, 2, { peek: true })).toBeUndefined();
    state.query();
    await settle();
    expect(lookups).toEqual([]);
  });

  it("once its cell reads a text, each landed range is read once, as a stock cell's", async () => {
    const state = await windowTable([mockColumn("id"), badge]);
    // the first range landed before the cell read anything: nothing asked yet
    expect(lookups).toEqual([]);
    // the custom cell reads the stock text
    await scrollAndRead(state, badge);
    expect(state.windowCache.value.size).toBe(60);
    // the first range's codes are read as the cell shows them, every later range in one read
    const later = lookedUp().filter((codes) => (codes[0] as number) >= 120);
    expect(later.map((codes) => codes.length)).toEqual([20, 20]);
    expect(lookups.length).toBeGreaterThan(later.length);
  });

  it("the export still writes its texts; its reads do not count as a cell's", async () => {
    const { state } = mountTableState({
      columns: [mockColumn("id"), badge],
      queryFn: pagedQuery(rows),
    });
    state.columnNames.value = ["id", "categoryId"];
    const { exportRows } = useTableExport({ state, client: stubClient(), controls: {} });
    const result = await exportRows({ format: "rows", pageSize: 2 });
    expect(result.format === "rows" && result.rows).toEqual([
      [10, "Books (1)"],
      [11, "Games (2)"],
      [12, "Books (1)"],
    ]);
    // the export's reads do not count as the cell's: after a data drop, a page asks nothing
    invalidateValueHelpCache();
    const asked = lookups.length;
    state.query();
    await settle();
    expect(lookups).toHaveLength(asked);
  });
});
