import { getResolver, setResolver, StaticFieldResolver, UI_TABLE_CLASSES } from "@atscript/ui";
import { defineAnnotatedType } from "@atscript/typescript/utils";
import { localActionOf, type TTableActionInfo } from "@atscript/ui-table";
import { afterEach, describe, expect, it, vi } from "vitest";
import { computed, nextTick, shallowRef } from "vue";
import {
  flushPromises,
  mockColumn,
  mockTableDef,
  startStaticCore,
  startTableState,
} from "../__tests__/table-helpers";
import { createActionsToolbar } from "./actions-toolbar";
import { createAskApp } from "../ask-app";
import { actionMenuItems } from "./resolve-row-actions";
import { createRowActions } from "./row-actions";
import { resolveRowMeta } from "./row-meta";

// WHY: a function of the app that threw for one row threw in the computed of all rows. The page kept
// the rows of before, in a window table in production too, while a double click opened the new ones.

type Row = Record<string, unknown>;
const failing = (row: Row): never => {
  throw new Error(`no colour for ${String(row.id)}`);
};
/** Throws for the row 2 alone. */
const forTwo =
  <T>(say: (row: Row) => T) =>
  (row: Row): T =>
    row.id === 2 ? failing(row) : say(row);

afterEach(() => vi.restoreAllMocks());

function table() {
  const said = vi.spyOn(console, "error").mockImplementation(() => {});
  const def = mockTableDef([mockColumn("id")]);
  const { state } = startTableState({ def, selection: { rowValueFn: (row) => row.id } });
  return { state, said };
}

describe("a function of the app that throws for a row", () => {
  it("is reported once for each message, outside of the computed that asked", async () => {
    const onError = vi.fn();
    const ask = createAskApp(onError);
    const count = shallowRef(0);
    const said = computed(() => [count.value, ask("rowClass", () => failing({ id: 1 }), "none")]);
    expect(said.value).toEqual([0, "none"]);
    expect(onError).not.toHaveBeenCalled();
    count.value++;
    expect(said.value).toEqual([1, "none"]);
    ask("rowClass", () => failing({ id: 2 }), "none");
    await nextTick();
    expect(onError.mock.calls.map(([error, name]) => [String(error), name])).toEqual([
      ["Error: no colour for 1", "rowClass"],
      ["Error: no colour for 2", "rowClass"],
    ]);
  });

  it("has no answer for that row, and the others have theirs", () => {
    const { state } = table();
    state.rowSelectable.value = forTwo(() => true);
    const hooks = { rowClass: forTwo(() => "x"), rowAttrs: () => ({ title: "t" }) };
    const of = (id: number) => resolveRowMeta(state, hooks, { id }, 0, () => false);
    expect(of(1)).toEqual({ selectable: { ok: true }, cls: "x", attrs: { title: "t" } });
    expect(of(2)).toEqual({ selectable: { ok: false }, cls: undefined, attrs: { title: "t" } });
    state.selectAll([{ id: 1 }, { id: 2 }, { id: 3 }]);
    expect(state.selectedRows.value).toEqual([1, 3]);
  });

  it("without a value a row stands for itself", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { state } = startTableState({ selection: { rowValueFn: forTwo((row) => row.id) } });
    const two = { id: 2 };
    expect([state.rowValueFn({ id: 1 }), state.rowValueFn(two)]).toEqual([1, two]);
  });

  // WHY: the rows as sorted were one computed: with one row it threw for, those of before stayed.
  it("a row without its `sortValue` is sorted as one with no value", async () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    const displayColumns = [
      {
        key: "rank",
        label: "Rank",
        sortable: "local" as const,
        sortValue: forTwo((row) => row.id),
      },
    ];
    const ids = (rows: Row[]) => rows.map((row) => row.id);
    const rows = [{ id: 3 }, { id: 2 }, { id: 1 }];

    const { state } = startTableState({ columns: [mockColumn("id")], displayColumns });
    state.sorters.value = [{ field: "rank", direction: "asc" }];
    state.results.value = rows;
    expect(ids(state.renderedResults.value)).toEqual([2, 1, 3]);
    state.sorters.value = [{ field: "rank", direction: "desc" }];
    expect(ids(state.renderedResults.value)).toEqual([3, 1, 2]);
    await nextTick();
    expect(said).toHaveBeenCalledTimes(1);
    expect(said.mock.calls[0]![0]).toContain("`sortValue` of a table threw");

    const local = startStaticCore({ rows, columns: [mockColumn("id")], displayColumns });
    local.sorters.value = [{ field: "rank", direction: "asc" }];
    await local.queryImmediate();
    await flushPromises();
    expect(ids(local.results.value)).toEqual([2, 1, 3]);
    expect(local.queryError.value).toBeNull();
  });

  it("an action is not offered whose `enabled` or whose link throws", () => {
    const { state } = table();
    const row = shallowRef<Row>({ id: 1 });
    const { view, hrefFor } = createRowActions(state, {
      row: () => row.value,
      pk: () => undefined,
      actions: () => undefined,
      onRowChange: () => {},
    });
    const names = () => view.value.menuGroups.flat().map((one) => one.name);
    const link = { name: "a", label: "A", href: forTwo((one) => `/${String(one.id)}`) };
    state.rowActions.value = { extra: [link] };
    expect(view.value.singleHref).toBe("/1");
    const [action] = view.value.menuGroups.flat();
    row.value = { id: 2 };
    expect(view.value).toMatchObject({ total: 0, single: undefined, singleHref: undefined });
    // Who asks for it gets the error.
    expect(() => hrefFor(action!)).toThrow("no colour for 2");
    row.value = { id: 3 };
    expect(view.value.singleHref).toBe("/3");
    state.rowActions.value = {
      extra: [link, { name: "b", label: "B", enabled: forTwo(() => true) }],
    };
    expect(names()).toEqual(["a", "b"]);
    row.value = { id: 2 };
    expect(names()).toEqual([]);
  });

  it("in a menu it has no link then, and no item when it is nothing else", () => {
    const { state } = table();
    const href = forTwo((row) => `/${String(row.id)}`);
    state.rowActions.value = {
      extra: [
        { name: "link", label: "Link", href },
        { name: "both", label: "Both", href, onInvoke: () => {} },
      ],
    };
    const server = { name: "go", label: "Go", level: "row", processor: "navigate", value: "/go" };
    const of = (id: number) => {
      const extra = state.rowActionsPolicy.value.extra({ id });
      const groups = [[extra[0]!], [], [extra[1]!, server as TTableActionInfo]];
      const hrefFor = (action: TTableActionInfo) =>
        localActionOf(action)?.href!({ id }) ?? href({ id });
      return actionMenuItems(state, groups, hrefFor).map((items) =>
        items.map((item) => [item.action.name, item.href]),
      );
    };
    expect(of(1)).toEqual([
      [["link", "/1"]],
      [
        ["both", "/1"],
        ["go", "/1"],
      ],
    ]);
    expect(of(2)).toEqual([
      [
        ["both", undefined],
        ["go", undefined],
      ],
    ]);
  });

  it("the toolbar has no button for the selected row then", () => {
    const { state } = table();
    state.rowActions.value = {
      extra: [{ name: "a", label: "A", href: forTwo((one) => `/${String(one.id)}`) }],
    };
    state.windowCache.value = new Map([1, 2].map((id) => [id, { id }]));
    const { resolved } = createActionsToolbar(state, { level: () => "auto", t: (code) => code });
    state.selectedRows.value = [1];
    expect(resolved.value.defaultHref).toBe("/1");
    state.selectedRows.value = [2];
    expect(resolved.value).toMatchObject({ defaultAction: undefined, defaultHref: undefined });
  });

  it("a cell has only the fixed classes then, none of `@ui.table.fn.classes`", () => {
    const { state } = table();
    const before = getResolver();
    const prop = defineAnnotatedType()
      .designType("string")
      .annotate(UI_TABLE_CLASSES as keyof AtscriptMetadata, "x" as never).$type;
    prop.metadata.set("ui.table.fn.classes" as keyof AtscriptMetadata, "() => 1" as never);
    setResolver(
      new (class extends StaticFieldResolver {
        override resolveFieldProp = (...[, , , scope]: unknown[]) =>
          forTwo((row) => `is-${String(row.id)}`)((scope as { row: Row }).row) as never;
      })(),
    );
    try {
      const def = mockTableDef([mockColumn("id")]);
      const type = defineAnnotatedType("object").prop("id", prop).$type;
      state.tableDef.value = { ...def, type, flatMap: new Map([["id", prop]]) } as never;
      const of = (id: number) => state.cellBindings({ id }, mockColumn("id"), 0);
      expect([of(1), of(2), of(3)]).toEqual([
        { class: ["x", "is-1"] },
        { class: "x" },
        { class: ["x", "is-3"] },
      ]);
    } finally {
      setResolver(before);
    }
  });
});
