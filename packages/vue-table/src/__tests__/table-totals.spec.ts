// @vitest-environment happy-dom
import type { SelectionQuery, TableGrouping } from "@atscript/ui-table";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, ref, shallowRef } from "vue";
import AsAnalyticalTable from "../components/as-analytical-table.vue";
import AsTable from "../components/as-table.vue";
import AsKpis from "../components/as-kpis.vue";
import AsTableRoot from "../components/as-table-root.vue";
import { useAsGroupRowsTable } from "../composables/use-as-group-rows-table";
import { useAsGroupingBar, useAsGroupingConfig } from "../composables/use-as-grouping";
import { useTableGroups } from "../composables/use-table-groups";
import { useTableTotals } from "../composables/use-table-totals";
import { mountSetup } from "./helpers";
import {
  cleanUp,
  mountSales,
  openSalesClient,
  saleRowsOfTest,
  settle,
  type SalesClient,
} from "./totals-helpers";

afterEach(cleanUp);
enableAutoUnmount(afterEach);
let sales: SalesClient;
beforeEach(async () => {
  sales = await openSalesClient();
});

const COUNT = { fn: "count" as const, field: "*" };
const SCORE = { fn: "sum" as const, field: "score" };
const eq = (value: string) => [{ type: "eq" as const, value: [value] }];

/** Mounts a component that uses the composable `fn` and gives its result. */
function using<T>(fn: () => T, given: Record<string, unknown> = { grouping: {} }) {
  let result!: T;
  const User = defineComponent({
    setup() {
      result = fn();
      return () => h("i");
    },
  });
  return { ...mountSales(sales, given, () => h(User)), result };
}

describe("the grouping of <AsTableRoot>", () => {
  it("takes the short form, and tells of a change alone", async () => {
    const told = vi.fn();
    const grouping = { by: ["country"], totals: [COUNT] };
    const { state, props } = mountSales(sales, { grouping, "onUpdate:grouping": told }, () => []);
    expect(state.grouping.value).toBeNull();
    await settle();
    expect(state.grouping.value).toEqual({ by: [{ field: "country" }], totals: [COUNT] });
    // The same again, as a template literal is at every render.
    props.grouping = { by: ["country"], totals: [COUNT] };
    await settle();
    expect(told).not.toHaveBeenCalled();
    const next = { by: [{ field: "channel" }], totals: [COUNT] };
    state.grouping.value = next;
    // Read back at once, without a render of the page.
    expect(state.grouping.value).toEqual(next);
    expect(told.mock.calls).toEqual([[next]]);
    props.grouping = { by: [] };
    await settle();
    expect(state.grouping.value!.by).toEqual([]);
    expect(sales.pages).not.toHaveBeenCalled();
  });

  it("`{}` is a grouping without levels; without the prop there is none, and no request", async () => {
    const empty = mountSales(sales, { grouping: {} }, () => []);
    await settle();
    expect(empty.state.grouping.value!.by).toEqual([]);
    expect(empty.state.grouping.value!.totals.length).toBeGreaterThan(1);
    expect(sales.aggregate).not.toHaveBeenCalled();

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const none = mountSales(sales, {}, () => [
      h(AsKpis, { tiles: [{ total: COUNT }], compare: false }),
      h(AsAnalyticalTable),
    ]);
    await settle();
    expect(none.state.grouping.value).toBeNull();
    expect(sales.aggregate).not.toHaveBeenCalled();
    expect(none.wrapper.findAll("tbody tr, tfoot")).toHaveLength(0);
    expect(warn.mock.calls.join()).toContain("need a table with a `grouping`");
    warn.mockRestore();
  });

  it("does nothing in a table with :rows, and says so", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mountSales(sales, { url: undefined, rows: [], columns: [], grouping: {} }, () => []);
    expect(warn.mock.calls.join()).toContain(":grouping does nothing in a table with :rows");
    warn.mockRestore();
  });
});

describe("useTableTotals", () => {
  it("one query for the numbers, sent once mounted and again with the filters", async () => {
    const { state, result } = using(() => useTableTotals({ totals: [COUNT, SCORE] }));
    expect(result.loading.value).toBe(true);
    await settle();
    expect(sales.aggregate).toHaveBeenCalledTimes(1);
    const sum = saleRowsOfTest.reduce((all, row) => all + row.score, 0);
    const texts = () => result.numbers.value.map((n) => n.lines.map((line) => line.text));
    expect(texts()).toEqual([["120"], [String(sum)]]);
    expect(result.loading.value).toBe(false);
    state.filters.value = { channel: eq("web") };
    state.query();
    await settle();
    expect(texts()[0]).toEqual(["80"]);
    expect(sales.pages).not.toHaveBeenCalled();
  });

  it("options as an object, a ref or a getter; a chart keeps its bars with `ownFilter: false`", async () => {
    const by = shallowRef<object>({ by: "country", totals: [COUNT] });
    const pick = ref("channel");
    const { state, result } = using(() => [
      useTableTotals(by),
      useTableTotals(() => ({ by: pick.value, totals: [COUNT], ownFilter: false })),
    ]);
    const [first, second] = result as [
      ReturnType<typeof useTableTotals>,
      ReturnType<typeof useTableTotals>,
    ];
    await settle();
    expect(first.rows.value).toHaveLength(5);
    expect(second.rows.value.map((row) => row.text)).toEqual(["shop", "web"]);
    state.filters.value = { channel: eq("web") };
    state.query();
    await settle();
    expect(second.rows.value).toHaveLength(2);
    by.value = { by: "channel", totals: [COUNT] };
    pick.value = "currency";
    await settle();
    expect(first.rows.value.map((row) => row.cells[0]!.lines[0]!.entry!.value)).toEqual([80]);
    expect(second.rows.value.map((row) => row.text)).toEqual(["EUR", "JPY", "USD"]);
  });

  it("stops with its component, and starts again with the next one", async () => {
    const isShown = ref(true);
    const Part = defineComponent({
      setup() {
        const { numbers } = useTableTotals({ totals: [COUNT] });
        return () => h("b", numbers.value[0]?.lines[0]?.text);
      },
    });
    const { state, wrapper } = mountSales(sales, { grouping: {} }, () =>
      isShown.value ? h(Part) : h("i"),
    );
    await settle();
    isShown.value = false;
    await settle();
    state.query();
    await settle();
    expect(sales.aggregate).toHaveBeenCalledTimes(1);
    isShown.value = true;
    await settle();
    expect(sales.aggregate).toHaveBeenCalledTimes(2);
    expect(wrapper.get("b").text()).toBe("120");
  });

  it("says that there are no totals while a text is searched, and takes the text away", async () => {
    const read = sales.meta.getMockImplementation()!;
    sales.meta.mockImplementation(async () => ({ ...(await read()), aggregateSearch: false }));
    const Part = defineComponent({
      setup() {
        const { numbers, searchNote, clearSearch } = useTableTotals({ totals: [COUNT] });
        return () => [
          h("b", numbers.value[0]?.lines[0]?.text),
          searchNote.value === "says" && h("button", { onClick: clearSearch }, "Clear"),
        ];
      },
    });
    const { state, wrapper } = mountSales(sales, { grouping: {} }, () => h(Part));
    await settle();
    expect([wrapper.get("b").text(), wrapper.find("button").exists()]).toEqual(["120", false]);
    state.searchTerm.value = "tea";
    await settle();
    expect(wrapper.get("b").text()).toBe("–");
    await wrapper.get("button").trigger("click");
    await settle();
    expect([state.searchTerm.value, wrapper.get("b").text()]).toEqual(["", "120"]);
    expect(wrapper.find("button").exists()).toBe(false);
  });

  it("without a table around it throws the usual error", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const use of [useTableTotals, useTableGroups]) {
      expect(() => mountSetup(() => use())).toThrow("called outside of <as-table-root>");
    }
    warn.mockRestore();
  });
});

describe("useTableGroups", () => {
  it("is enough for a table of one's own", async () => {
    const Own = defineComponent({
      setup() {
        const groups = useTableGroups({ pageSize: 2 });
        return () =>
          h(
            "ul",
            groups.rows.value.map((row) =>
              h("li", { onClick: () => groups.toggle(row) }, [
                row.kind === "group" ? `${row.text} ${row.cells[0]!.lines[0]!.text}` : row.kind,
              ]),
            ),
          );
      },
    });
    const grouping = { by: ["currency", "channel"], totals: [COUNT] };
    const { wrapper } = mountSales(sales, { grouping }, () => h(Own));
    const texts = () => wrapper.findAll("li").map((li) => li.text());
    await settle();
    expect(texts()).toEqual(["EUR 60", "JPY 30", "more"]);
    await wrapper.get("li").trigger("click");
    await settle();
    expect(texts()).toEqual(["EUR 60", "shop 20", "web 40", "JPY 30", "more"]);
  });
});

describe("useAsGroupingBar and useAsGroupingConfig", () => {
  it("chips the mouse drags, a grip, a stepper and a word, over the state or over a copy", async () => {
    const copy = shallowRef<TableGrouping | null>({ by: [], totals: [SCORE] });
    const Own = defineComponent({
      setup() {
        const { levels, totals } = useAsGroupingBar();
        const own = useAsGroupingConfig(copy);
        return () => [
          levels.rows.value.map((row) =>
            h("i", levels.getDragProps(row), [row.label, row.dragging && "~", row.drop && "|"]),
          ),
          totals.rows.value.map((row) =>
            h("b", { "data-as-row": row.id }, [h("button", totals.getGripProps(row)), row.text]),
          ),
          own.totals.rows.value.map((row) =>
            h("u", own.totals.getStepperProps(row), h("button", own.totals.getWordProps(row))),
          ),
        ];
      },
    });
    const grouping = { by: ["country", "channel"], totals: [COUNT, SCORE] };
    const { wrapper, state } = mountSales(sales, { grouping }, () => h(Own));
    await settle();
    const texts = (tag: string) => wrapper.findAll(tag).map((one) => one.text());
    const place = () => {
      for (const [i, { element }] of wrapper.findAll("i").entries()) {
        element.getBoundingClientRect = () => new DOMRect(i * 100, 0, 100, 20);
      }
    };
    place();
    const send = async (on: EventTarget, type: string, clientX: number) => {
      const init = { clientX, pointerId: 1, isPrimary: true, pointerType: "mouse" };
      on.dispatchEvent(new PointerEvent(type, { ...init, bubbles: true, cancelable: true }));
      await nextTick();
    };
    await send(wrapper.get("i").element, "pointerdown", 10);
    await send(window, "pointermove", 180);
    expect(texts("i")).toEqual(["Country~", "Channel|"]);
    await send(window, "pointerup", 180);
    expect(texts("i")).toEqual(["Channel", "Country"]);

    await wrapper.get("b button").trigger("keydown", { key: "ArrowDown" });
    expect(texts("b")).toEqual(["Score", "Rows"]);
    const word = wrapper.get("u button");
    expect(word.attributes("aria-label")).toBe("Score, Sum");
    await word.trigger("keydown", { key: "ArrowRight" });
    expect(word.attributes("aria-label")).toBe("Score, Average");
    expect(copy.value!.totals).toEqual([{ fn: "avg", field: "score" }]);
    expect(state.grouping.value!.totals).toEqual([SCORE, COUNT]);
  });
});

describe("useAsGroupRowsTable", () => {
  it("is all a table with the rows of a group needs; another filter asks for others", async () => {
    const rows = ref<SelectionQuery>({ search: "tea", index: "names", filter: { country: "DE" } });
    const Rows = defineComponent({
      setup() {
        const table = useAsGroupRowsTable(rows);
        return () => h(AsTableRoot as never, table.value as never);
      },
    });
    const given = { grouping: {}, columnNames: ["id", "score"], resolveHref: (to: string) => to };
    mountSales(sales, given, () => h(Rows));
    await settle();
    const asked = () => sales.pages.mock.lastCall![0];
    expect(asked()).toMatchObject({
      filter: { country: "DE" },
      controls: { "$search:names": "tea", $select: ["id", "score"] },
    });
    rows.value = { ...rows.value, filter: { country: "FR" } };
    await settle();
    expect(asked()).toMatchObject({ filter: { country: "FR" } });
    expect(sales.pages).toHaveBeenCalledTimes(2);
  });

  it("shares the columns, their widths and the sorters, and the groups ask for nothing", async () => {
    const isOpen = ref(true);
    let table!: ReturnType<typeof useAsGroupRowsTable>;
    const Rows = defineComponent({
      setup() {
        table = useAsGroupRowsTable({ filter: { country: "DE" } });
        return () => h(AsTableRoot as never, table.value as never);
      },
    });
    const grouping = { by: ["country"], totals: [COUNT] };
    const { wrapper, state } = mountSales(sales, { grouping, urlQuery: "" }, () => [
      h(AsAnalyticalTable),
      ...(isOpen.value ? [h(Rows)] : []),
    ]);
    await settle();
    const before = [state.columnNames.value, state.columnWidths.value, state.sorters.value];
    const grouped = sales.aggregate.mock.calls.length;
    // Opened, it has written nothing.
    expect(table.value.columnNames).toBe(before[0]);
    const [, inner] = wrapper.findAllComponents(AsTableRoot);
    const rows = (inner!.vm as unknown as { state: typeof state }).state;
    rows.columnNames.value = ["score", "id"];
    rows.setColumnWidth("id", "123px");
    rows.sorters.value = [{ field: "score", direction: "desc" }];
    await settle();
    expect([state.columnNames.value, state.sorters.value]).toEqual([
      ["score", "id"],
      [{ field: "score", direction: "desc" }],
    ]);
    expect(state.columnWidths.value.id!.w).toBe("123px");
    expect(rows.columnNames.value).toEqual(["score", "id"]);
    isOpen.value = false;
    await settle();
    expect(state.columnNames.value).toEqual(["score", "id"]);
    expect(sales.aggregate).toHaveBeenCalledTimes(grouped);
  });

  it("the main action, `rowActions` and `action` of the table with the groups count for them, too", async () => {
    const ship = { name: "ship", label: "Ship", level: "row", processor: "backend", value: "ship" };
    const read = sales.meta.getMockImplementation()!;
    sales.meta.mockImplementation(
      async () => ({ ...(await read()), actions: [{ ...ship, default: true }] }) as never,
    );
    const run = vi.fn(async () => ({ ok: true }));
    Object.assign(sales.client, { action: run });
    const Rows = defineComponent({
      setup() {
        const table = useAsGroupRowsTable({ filter: { country: "DE" } });
        return () => h(AsTableRoot as never, table.value as never, () => h(AsTable));
      },
    });
    const onMainAction = vi.fn();
    const onAction = vi.fn();
    const grouping = { by: ["country"], totals: [COUNT] };
    const listening = mountSales(sales, { grouping, onMainAction }, () => h(Rows));
    await settle();
    await listening.wrapper.get("tbody tr[aria-rowindex]").trigger("dblclick");
    expect(onMainAction).toHaveBeenCalledWith(
      expect.objectContaining({ country: "DE" }),
      0,
      expect.any(MouseEvent),
    );
    await settle();
    expect(run).not.toHaveBeenCalled();
    listening.wrapper.unmount();

    const given = { grouping, onAction, rowActions: { exclude: ["ship"] } };
    const { wrapper, props } = mountSales(sales, given, () => [h(AsAnalyticalTable), h(Rows)]);
    await settle();
    const row = wrapper.get("tbody tr[aria-rowindex]");
    await row.trigger("dblclick");
    await settle();
    expect(run).not.toHaveBeenCalled();
    props.rowActions = undefined;
    await settle();
    const grouped = sales.aggregate.mock.calls.length;
    await row.trigger("dblclick");
    await settle();
    expect(run).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledTimes(1);
    // The groups and the line of totals, again.
    expect(sales.aggregate).toHaveBeenCalledTimes(grouped + 2);
    // One tap of a finger is enough.
    const tap = new PointerEvent("click", { bubbles: true, detail: 1, pointerType: "touch" });
    row.get("td").element.dispatchEvent(tap);
    await settle();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("without an endpoint it says so", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const Rows = defineComponent({ setup: () => () => useAsGroupRowsTable({}) });
    expect(() =>
      mount(AsTableRoot as never, {
        props: { rows: [], columns: [] } as never,
        slots: { default: () => h(Rows) },
      }),
    ).toThrow("needs a table over a URL");
    warn.mockRestore();
  });
});

it("`blockQuery` holds back rows and totals: nothing loads or is missing, then each goes once", async () => {
  const held = { grouping: { by: ["country"], totals: [COUNT] }, blockQuery: true };
  const { wrapper, props } = mountSales(sales, { ...held, queryRows: undefined }, () => [
    h(AsKpis, { tiles: [{ total: COUNT }], compare: false }),
    h(AsAnalyticalTable),
  ]);
  await settle();
  const asked = () => [sales.aggregate, sales.pages].map((one) => one.mock.calls.length);
  expect(asked()).toEqual([0, 0]);
  expect(wrapper.findAll("tbody tr, tfoot, [aria-busy], .as-table-empty")).toHaveLength(0);
  props.blockQuery = false;
  await settle();
  expect(wrapper.findAll("tbody tr")).toHaveLength(5);
  // The groups, the key figure and its line. Rows are asked for unless told otherwise.
  expect(asked()).toEqual([3, 1]);
});
