import { describe, it, expect, afterEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { defineComponent, h, ref, shallowRef, type Ref } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { computeDefaultColumnWidth, reconcileColumnWidthDefaults } from "@atscript/ui-table";
import AsTableRoot from "../components/as-table-root.vue";
import AsTable from "../components/as-table.vue";
import AsTableHeaderCell from "../components/defaults/as-table-header-cell.vue";
import { useTableContext } from "../composables/use-table-state";
import { clearTableCache } from "../composables/use-table";
import type { ReactiveTableState } from "../types";
import {
  createMockMeta,
  createMockClient,
  handleOf,
  pointerEvent,
  stubRect,
  thByPath,
} from "./helpers";

afterEach(() => {
  clearTableCache();
});

function buildHost(opts: {
  url: string;
  resizable?: boolean;
  columnMinWidth?: number;
  /** An `<AsTable :columns>` override built from the state's columns. */
  columns?: (state: ReactiveTableState) => ColumnDef[] | undefined;
  /** Whether `<AsTable>` is mounted (default: always). */
  shown?: () => boolean;
}) {
  const meta = createMockMeta(["a", "b", "c"]);
  const data = [{ a: "1", b: "2", c: "3" }];
  const { client, pagesFn } = createMockClient({ meta, data, count: 1 });

  const stateRef = shallowRef<ReactiveTableState | null>(null);

  const Capture = defineComponent({
    setup() {
      const { state } = useTableContext();
      stateRef.value = state;
      return () =>
        opts.shown?.() === false
          ? h("i")
          : h(AsTable, {
              resizable: opts.resizable ?? true,
              columnMinWidth: opts.columnMinWidth ?? 48,
              columns: opts.columns?.(state),
            });
    },
  });

  const Host = defineComponent({
    setup() {
      return () =>
        h(
          AsTableRoot as unknown as Parameters<typeof h>[0],
          { url: opts.url, clientFactory: () => client },
          { default: () => h(Capture) },
        );
    },
  });

  return { Host, stateRef, pagesFn };
}

describe("<AsTable> resize via state", () => {
  it("seeds state.columnWidths with `{ w: d, d }` for every column on TableDef load", async () => {
    const { Host, stateRef } = buildHost({ url: "/resize-seed" });
    const wrapper = mount(Host);
    await flushPromises();
    const state = stateRef.value!;
    expect(Object.keys(state.columnWidths.value).toSorted()).toEqual(["a", "b", "c"]);
    for (const path of ["a", "b", "c"]) {
      const entry = state.columnWidths.value[path];
      expect(entry).toBeDefined();
      expect(entry!.w).toBe(entry!.d);
      expect(/^\d+px$/.test(entry!.w)).toBe(true);
    }
    void wrapper;
  });

  it("rewrites only the dragged column's `w` on header drag-resize; preserves `d` and other columns", async () => {
    const { Host, stateRef, pagesFn } = buildHost({ url: "/resize-1" });
    const wrapper = mount(Host);
    await flushPromises();
    const state = stateRef.value!;
    const initialA = state.columnWidths.value.a!;
    const initialC = state.columnWidths.value.c!;
    const initialB = state.columnWidths.value.b!;

    const initialQueryCalls = pagesFn.mock.calls.length;

    const thB = thByPath(wrapper.element, "b");
    stubRect(thB, 100, 200);
    const handle = handleOf(thB);

    handle.dispatchEvent(pointerEvent("pointerdown", { clientX: 300 }));
    handle.dispatchEvent(pointerEvent("pointermove", { clientX: 350 }));
    handle.dispatchEvent(pointerEvent("pointerup"));
    await wrapper.vm.$nextTick();

    expect(state.columnWidths.value.a).toEqual(initialA);
    expect(state.columnWidths.value.c).toEqual(initialC);
    expect(state.columnWidths.value.b).toEqual({ w: "250px", d: initialB.d });
    expect(state.querying.value).toBe(false);
    expect(pagesFn.mock.calls.length).toBe(initialQueryCalls);
  });

  it("preserves user-set widths across subsequent resizes", async () => {
    const { Host, stateRef } = buildHost({ url: "/resize-2" });
    const wrapper = mount(Host);
    await flushPromises();
    const state = stateRef.value!;
    const initialB = state.columnWidths.value.b!;

    stubRect(thByPath(wrapper.element, "a"), 0, 200);
    stubRect(thByPath(wrapper.element, "c"), 300, 100);

    const handleA = handleOf(thByPath(wrapper.element, "a"));
    handleA.dispatchEvent(pointerEvent("pointerdown", { clientX: 200 }));
    handleA.dispatchEvent(pointerEvent("pointermove", { clientX: 250 }));
    handleA.dispatchEvent(pointerEvent("pointerup"));
    await wrapper.vm.$nextTick();
    expect(state.columnWidths.value.a.w).toBe("250px");

    const handleC = handleOf(thByPath(wrapper.element, "c"));
    handleC.dispatchEvent(pointerEvent("pointerdown", { clientX: 400 }));
    handleC.dispatchEvent(pointerEvent("pointermove", { clientX: 500 }));
    handleC.dispatchEvent(pointerEvent("pointerup"));
    await wrapper.vm.$nextTick();
    expect(state.columnWidths.value.a.w).toBe("250px");
    expect(state.columnWidths.value.c.w).toBe("200px");
    // Unrelated `b` is untouched (default still in place).
    expect(state.columnWidths.value.b).toEqual(initialB);
  });

  it("with :resizable=false, no handles render and no state mutation occurs", async () => {
    const { Host, stateRef } = buildHost({ url: "/resize-3", resizable: false });
    const wrapper = mount(Host);
    await flushPromises();
    const state = stateRef.value!;
    const before = state.columnWidths.value;

    for (const path of ["a", "b", "c"]) {
      const th = thByPath(wrapper.element, path);
      expect(th.querySelector(".as-th-resize-handle")).toBeNull();
    }
    expect(state.columnWidths.value).toBe(before);
  });

  it(":column-min-width is forwarded to AsTableBase", async () => {
    const { Host, stateRef } = buildHost({ url: "/resize-4", columnMinWidth: 120 });
    const wrapper = mount(Host);
    await flushPromises();
    const state = stateRef.value!;

    const thB = thByPath(wrapper.element, "b");
    stubRect(thB, 80, 100);
    const handle = handleOf(thB);

    handle.dispatchEvent(pointerEvent("pointerdown", { clientX: 200 }));
    handle.dispatchEvent(pointerEvent("pointermove", { clientX: -300 }));
    handle.dispatchEvent(pointerEvent("pointerup"));
    await wrapper.vm.$nextTick();

    expect(state.columnWidths.value.b.w).toBe("120px");
  });

  it("double-click on a resize handle auto-fits the column to its max content width", async () => {
    const { Host, stateRef } = buildHost({ url: "/resize-dblclick-1" });
    const wrapper = mount(Host);
    await flushPromises();
    const state = stateRef.value!;

    const thB = thByPath(wrapper.element, "b");
    Object.defineProperty(thB, "scrollWidth", { configurable: true, value: 90 });
    const tbody = wrapper.element.querySelector("tbody")!;
    const bRow = tbody.children[0]!.children[1] as HTMLElement;
    Object.defineProperty(bRow, "scrollWidth", { configurable: true, value: 175 });

    const initialB = state.columnWidths.value.b!;
    const handle = handleOf(thB);
    handle.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
    await wrapper.vm.$nextTick();

    expect(state.columnWidths.value.b).toEqual({ w: "175px", d: initialB.d });
  });

  it("the header cell is given the same as a function, only where columns can be resized", async () => {
    const { Host, stateRef } = buildHost({ url: "/resize-fit-1" });
    const wrapper = mount(Host);
    await flushPromises();
    Object.defineProperty(thByPath(wrapper.element, "b"), "scrollWidth", { value: 130 });
    const cellProps = (host: typeof wrapper, at: number) =>
      host.findAllComponents(AsTableHeaderCell)[at]!.props() as {
        column: ColumnDef;
        onFitWidth?: (column: ColumnDef) => void;
      };
    const { column, onFitWidth } = cellProps(wrapper, 1);
    onFitWidth!(column);
    expect(stateRef.value!.columnWidths.value.b!.w).toBe("130px");

    const fixed = mount(buildHost({ url: "/resize-fit-2", resizable: false }).Host);
    await flushPromises();
    expect(cellProps(fixed, 1).onFitWidth).toBeUndefined();
  });

  it("th width binding reads from the entry's `w` field", async () => {
    const { Host, stateRef } = buildHost({ url: "/resize-5" });
    const wrapper = mount(Host);
    await flushPromises();
    const state = stateRef.value!;

    state.columnWidths.value = {
      ...state.columnWidths.value,
      a: { w: "300px", d: state.columnWidths.value.a!.d },
    };
    await wrapper.vm.$nextTick();

    const thA = thByPath(wrapper.element, "a");
    expect(thA.style.width).toBe("300px");
  });
});

describe("<AsTable :columns> override widths", () => {
  const LONG = "A much longer label shown by the page";

  /** Relabels / resizes `b` through the override; `a` and `c` pass through. */
  function overrideHost(url: string, b: Ref<Partial<ColumnDef>>) {
    return buildHost({
      url,
      columns: (state) =>
        state.columns.value.map((c) => (c.path === "b" ? { ...c, ...b.value } : c)),
    });
  }

  it("an override label longer than the model label widens the default", async () => {
    const b = ref<Partial<ColumnDef>>({ label: LONG });
    const { Host, stateRef } = overrideHost("/override-label", b);
    const wrapper = mount(Host);
    await flushPromises();
    const state = stateRef.value!;
    const model = state.allColumns.value.find((c) => c.path === "b")!;
    const expected = computeDefaultColumnWidth({ ...model, label: LONG });
    expect(expected).not.toBe(computeDefaultColumnWidth(model));
    expect(state.columnWidths.value.b).toEqual({ w: expected, d: expected });
    expect(thByPath(wrapper.element, "b").style.width).toBe(expected);
    // Columns the override passes through keep their model default.
    const a = state.allColumns.value.find((c) => c.path === "a")!;
    expect(state.columnWidths.value.a.d).toBe(computeDefaultColumnWidth(a));
  });

  it("an override `width` sets the default of an unresized column", async () => {
    const b = ref<Partial<ColumnDef>>({ width: "150px" });
    const { Host, stateRef } = overrideHost("/override-width", b);
    const wrapper = mount(Host);
    await flushPromises();
    const state = stateRef.value!;
    expect(state.columnWidths.value.b).toEqual({ w: "150px", d: "150px" });
    expect(thByPath(wrapper.element, "b").style.width).toBe("150px");

    b.value = { width: "180px" };
    await flushPromises();
    expect(state.columnWidths.value.b).toEqual({ w: "180px", d: "180px" });
  });

  it("a resized column keeps the user's width; reset returns to the override default", async () => {
    const b = ref<Partial<ColumnDef>>({ label: LONG });
    const { Host, stateRef } = overrideHost("/override-resize", b);
    const wrapper = mount(Host);
    await flushPromises();
    const state = stateRef.value!;
    const model = state.allColumns.value.find((c) => c.path === "b")!;

    state.setColumnWidth("b", "90px");
    await flushPromises();
    b.value = { label: `${LONG}, relabelled` };
    await flushPromises();
    const relabelled = computeDefaultColumnWidth({ ...model, label: `${LONG}, relabelled` });
    expect(state.columnWidths.value.b).toEqual({ w: "90px", d: relabelled });
    expect(thByPath(wrapper.element, "b").style.width).toBe("90px");

    state.resetColumnWidth("b");
    await flushPromises();
    expect(state.columnWidths.value.b).toEqual({ w: relabelled, d: relabelled });
  });

  it("the override default survives a TableDef re-init", async () => {
    const b = ref<Partial<ColumnDef>>({ label: LONG });
    const { Host, stateRef } = overrideHost("/override-reinit", b);
    mount(Host);
    await flushPromises();
    const state = stateRef.value!;
    const expected = state.columnWidths.value.b;
    // What a re-init (UI-locale reload) does: fresh model columns, whose
    // reconcile puts the model default back first.
    const merged = state.allColumns.value.map((c) => ({ ...c }));
    state.allColumns.value = merged;
    state.columnWidths.value = reconcileColumnWidthDefaults(merged, state.columnWidths.value);
    expect(state.columnWidths.value.b.d).not.toBe(expected.d);
    await flushPromises();
    expect(state.columnWidths.value.b).toEqual(expected);
  });

  it("an override that goes, or a renderer that unmounts, gives its defaults back", async () => {
    const view = ref<"override" | "plain" | "none">("override");
    const relabel = (c: ColumnDef): ColumnDef => (c.path === "b" ? { ...c, label: LONG } : c);
    const { Host, stateRef } = buildHost({
      url: "/override-gone",
      columns: (state) =>
        view.value === "override" ? state.columns.value.map(relabel) : undefined,
      shown: () => view.value !== "none",
    });
    mount(Host);
    await flushPromises();
    const state = stateRef.value!;
    const model = computeDefaultColumnWidth(state.allColumns.value.find((c) => c.path === "b")!);
    const relabelled = state.columnWidths.value.b.d;
    expect(relabelled).not.toBe(model);
    state.setColumnWidth("c", "90px");

    view.value = "plain";
    await flushPromises();
    expect(state.columnWidths.value.b).toEqual({ w: model, d: model });

    view.value = "override";
    await flushPromises();
    expect(state.columnWidths.value.b).toEqual({ w: relabelled, d: relabelled });

    view.value = "none";
    await flushPromises();
    expect(state.columnWidths.value.b).toEqual({ w: model, d: model });
    // a resized width stays
    expect(state.columnWidths.value.c.w).toBe("90px");
  });

  it("without an override, the renderer never writes the widths", async () => {
    const { Host, stateRef } = buildHost({ url: "/override-none" });
    mount(Host);
    await flushPromises();
    const state = stateRef.value!;
    const before = state.columnWidths.value;
    state.allColumns.value = state.allColumns.value.map((c) => ({ ...c }));
    await flushPromises();
    expect(state.columnWidths.value).toBe(before);
  });
});
