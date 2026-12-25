// @vitest-environment happy-dom
//
// A custom table built only on `<AsTableRoot>`'s slot and context — no stock
// renderer, row-actions cell, toolbar or dialog — gets every metadata-driven
// behaviour the stock components have: the action trigger sequence (disabled
// check, declared confirm, input form, navigate link + new tab), the loaded
// action form, the renderer wiring, the selection rules, the sortable rule
// and the preset favourites.
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, ref, type VNode } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import type { Client, MetaResponse, TDbActionInfo } from "@atscript/db-client";
import { defineAnnotatedType, serializeAnnotatedType } from "@atscript/typescript/utils";
import {
  AsTable,
  AsTableRoot,
  ROW_ACTIONS_PATH,
  clearTableCache,
  createTableState,
  resolveRowActions,
  useTableContext,
  useTableRenderer,
  type ActionResult,
  type ReactiveTableState,
  type TVueTableActionInfo,
  usePresets,
} from "../index";
import { mockColumn, mountWithTableContext } from "./helpers";

type Row = Record<string, unknown>;

afterEach(() => {
  clearTableCache();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const block: TDbActionInfo = {
  name: "block",
  label: "Block",
  level: "row",
  processor: "backend",
  value: "/users/actions/block",
  intent: "negative",
  promptText: "Block $1?",
};
const reschedule: TDbActionInfo = {
  name: "reschedule",
  label: "Reschedule",
  level: "row",
  processor: "backend",
  value: "/users/actions/reschedule",
  inputForm: "RescheduleInput",
};
const open: TDbActionInfo = {
  name: "open",
  label: "Open",
  level: "row",
  processor: "navigate",
  value: "/users/$1",
  promptText: "Leave the list?",
};
const archive: TDbActionInfo = {
  name: "archive",
  label: "Archive",
  level: "rows",
  processor: "backend",
  value: "/users/actions/archive",
  queryTarget: { maxRows: 500 },
};

/** The input form `reschedule` declares. */
const rescheduleForm = defineAnnotatedType("object")
  .prop("when", defineAnnotatedType().designType("string").$type)
  .annotate("meta.label" as never, "Reschedule order" as never)
  .annotate("ui.form.submit.text" as never, "Move it" as never).$type;

const users: Row[] = [
  { id: "u1", name: "Ann", $actions: ["block", "reschedule", "open"] },
  // The server disabled `reschedule` for u2, with a reason.
  {
    id: "u2",
    name: "Bob",
    $actions: ["block", "open"],
    $disabledReasons: { reschedule: "Locked" },
  },
];

/** `label`: the type's `@ui.dict.label` on `name` (`true` or an arrangement). */
function buildMeta(actions: TDbActionInfo[], label?: true | string): MetaResponse {
  const obj = defineAnnotatedType("object");
  obj.prop("id", defineAnnotatedType().designType("string").$type);
  const name = defineAnnotatedType().designType("string");
  if (label) name.annotate("ui.dict.label" as never, label as never);
  obj.prop("name", name.$type);
  return {
    type: serializeAnnotatedType(obj.$type),
    fields: {
      id: { sortable: true, filterable: true },
      name: { sortable: true, filterable: true },
    },
    primaryKeys: ["id"],
    preferredId: ["id"],
    crud: { query: [], pages: [], one: [] },
    actions,
    searchable: false,
    vectorSearchable: false,
    searchIndexes: [],
    relations: [],
  } as MetaResponse;
}

interface RootOpts {
  url: string;
  actions?: TDbActionInfo[];
  rows?: Row[];
  count?: number;
  getActionForm?: (name: string) => Promise<unknown>;
  /** The table type's `@ui.dict.label` on `name`. */
  label?: true | string;
  rootProps?: Record<string, unknown>;
  /** The custom table: rendered from the default slot's props only. */
  slot: (props: { state: ReactiveTableState; results: Row[] }) => VNode | VNode[];
}

function mountRoot(opts: RootOpts) {
  const pages = vi.fn(async (_query: unknown, _page: number) => ({
    data: opts.rows ?? users,
    count: opts.count ?? (opts.rows ?? users).length,
    page: 1,
    itemsPerPage: 25,
    pages: 1,
  }));
  const action = vi.fn(async () => ({ ok: true }));
  const countActionTarget = vi.fn(async () => ({ matched: opts.count ?? 0 }));
  const actionOnQuery = vi.fn(async () => ({ ok: true }));
  const getActionForm = vi.fn(
    opts.getActionForm ?? (() => Promise.resolve(rescheduleForm) as Promise<unknown>),
  );
  const client = {
    meta: () => Promise.resolve(buildMeta(opts.actions ?? [block, reschedule, open], opts.label)),
    pages,
    action,
    countActionTarget,
    actionOnQuery,
    getActionForm,
  } as unknown as Client;
  let slotState: ReactiveTableState | undefined;
  const wrapper = mount(
    defineComponent({
      setup: () => () =>
        h(
          AsTableRoot as never,
          { url: opts.url, clientFactory: () => client, ...opts.rootProps },
          {
            default: (props: { state: ReactiveTableState; results: Row[] }) => {
              slotState = props.state;
              return opts.slot(props);
            },
          },
        ),
    }),
    { attachTo: document.body },
  );
  /** The state the root's slot hands the custom table. */
  const state = () => slotState!;
  return { wrapper, state, pages, action, countActionTarget, actionOnQuery, getActionForm };
}

/** A design-system row-actions cell: one button per action the row offers, nothing else. */
function customRows({ state, results }: { state: ReactiveTableState; results: Row[] }) {
  return results.map((row) => {
    const r = resolveRowActions(state, row);
    const list = [...(r.default ? [r.default] : []), ...r.others, ...r.rows, ...r.extra];
    return h(
      "div",
      list.map((action: TVueTableActionInfo) =>
        h(
          "button",
          {
            "data-row": row.id,
            "data-action": action.name,
            "aria-disabled": action.disabledReason ? "true" : undefined,
            onClick: () => {
              void state.actions.trigger(action, { row });
            },
          },
          action.label,
        ),
      ),
    );
  });
}

async function settle() {
  await flushPromises();
  await vi.dynamicImportSettled();
  await flushPromises();
}

describe("headless: state.actions.trigger from a custom row-actions cell", () => {
  it("asks the declared confirm text ($1 filled) before it runs, and runs on accept", async () => {
    const { wrapper, state, action } = mountRoot({ url: "/h/confirm", slot: customRows });
    await settle();
    await wrapper.find('button[data-row="u1"][data-action="block"]').trigger("click");
    await nextTick();
    expect(state().confirmRequest.value).toMatchObject({ message: "Block u1?", scope: "error" });
    expect(action).not.toHaveBeenCalled();

    state().acceptPrompt();
    await flushPromises();
    expect(action).toHaveBeenCalledWith("block", { id: "u1" }, undefined);
  });

  it("opens the declared input form, loaded on the state, and runs with its input", async () => {
    const { wrapper, state, action, getActionForm } = mountRoot({
      url: "/h/form",
      slot: customRows,
    });
    await settle();
    await wrapper.find('button[data-row="u1"][data-action="reschedule"]').trigger("click");
    expect(state().actionFormRequest.value).toMatchObject({ identifiers: [{ id: "u1" }] });
    expect(state().actionForm.value).toMatchObject({ loading: true, def: null });

    await settle();
    expect(getActionForm).toHaveBeenCalledWith("reschedule");
    const form = state().actionForm.value!;
    expect(form).toMatchObject({
      loading: false,
      error: null,
      title: "Reschedule order",
      submitText: "Move it",
    });
    expect(form.def).not.toBeNull();
    expect(form.data).toEqual({ value: { when: "" } });

    state().acceptActionForm({ when: "tomorrow" });
    await flushPromises();
    expect(action).toHaveBeenCalledWith("reschedule", { id: "u1" }, { when: "tomorrow" });
  });

  it("does nothing for an action the row disabled", async () => {
    const { wrapper, state, action } = mountRoot({ url: "/h/disabled", slot: customRows });
    await settle();
    const btn = wrapper.find('button[data-row="u2"][data-action="reschedule"]');
    expect(btn.attributes("aria-disabled")).toBe("true");
    await btn.trigger("click");
    await settle();
    expect(state().confirmRequest.value).toBeNull();
    expect(state().actionFormRequest.value).toBeNull();
    expect(action).not.toHaveBeenCalled();
  });

  it("resolves with the run's result, `undefined` when cancelled", async () => {
    const { state } = mountRoot({ url: "/h/result", slot: () => [] });
    await settle();
    const s = state();
    const row = users[0]!;
    const cancelled = s.actions.trigger(block as TVueTableActionInfo, { row });
    await nextTick();
    s.dismissPrompt();
    expect(await cancelled).toBeUndefined();

    const accepted = s.actions.trigger(block as TVueTableActionInfo, { row });
    await nextTick();
    s.acceptPrompt();
    expect(await accepted).toMatchObject({
      ok: true,
      kind: "backend",
    } satisfies Partial<ActionResult>);
  });

  it("gives a navigate action its link, and opens it in a new tab once confirmed", async () => {
    const { state } = mountRoot({
      url: "/h/navigate",
      slot: () => [],
      rootProps: { resolveHref: (url: string) => `/app${url}` },
    });
    await settle();
    const s = state();
    const row = users[0]!;
    expect(s.actions.href(open as TVueTableActionInfo, { row })).toBe("/app/users/u1");
    expect(s.actions.href(open as TVueTableActionInfo, { ids: [{ id: "u9" }] })).toBe(
      "/app/users/u9",
    );
    expect(s.actions.href(block as TVueTableActionInfo, { row })).toBeUndefined();
    const disabled = { ...open, disabledReason: "No" } as TVueTableActionInfo;
    expect(s.actions.href(disabled, { row })).toBeUndefined();

    const openTab = vi.spyOn(window, "open").mockImplementation(() => null);
    const run = s.actions.trigger(open as TVueTableActionInfo, { row, newTab: true });
    await nextTick();
    expect(s.confirmRequest.value?.message).toBe("Leave the list?");
    s.acceptPrompt();
    await run;
    expect(openTab).toHaveBeenCalledWith("/app/users/u1", "_blank", "noopener,noreferrer");
  });
});

/** A dialog that renders only `state.actionForm`. */
const CustomFormDialog = defineComponent({
  setup() {
    const { state } = useTableContext();
    return () => {
      const f = state.actionForm.value;
      if (!f) return null;
      return h("section", { class: "custom-form" }, [
        h("h2", f.title),
        ...f.identifierTexts.map((text) => h("span", { class: "target" }, text)),
        f.loading ? h("p", "loading") : null,
        f.error ? h("p", { class: "err" }, f.error) : null,
        f.def ? h("button", f.submitText) : null,
      ]);
    };
  },
});

describe("headless: state.actionForm for a replacement controls.actionFormDialog", () => {
  it("renders the loaded form's title and submit text", async () => {
    const { state, wrapper } = mountRoot({
      url: "/h/form-dialog",
      slot: () => [],
      rootProps: { controls: { actionFormDialog: CustomFormDialog } },
    });
    await settle();
    void state().actions.trigger(reschedule as TVueTableActionInfo, { row: users[0] });
    await nextTick();
    expect(wrapper.find(".custom-form").text()).toContain("loading");
    await settle();
    const text = wrapper.find(".custom-form").text();
    expect(text).toContain("Reschedule order");
    expect(text).toContain("Move it");
    expect(text).not.toContain("loading");
  });

  it("never shows the form of a request superseded while it loads", async () => {
    const pending = new Map<string, (v: unknown) => void>();
    const { state } = mountRoot({
      url: "/h/form-stale",
      slot: () => [],
      getActionForm: (name) => new Promise((resolve) => pending.set(name, resolve)),
    });
    await settle();
    const s = state();
    const other = { ...reschedule, name: "postpone", label: "Postpone" } as TVueTableActionInfo;
    void s.actions.trigger(reschedule as TVueTableActionInfo, { row: users[0] });
    await settle();
    void s.actions.trigger(other, { row: users[0] });
    await settle();
    expect(s.actionForm.value).toMatchObject({ title: "Postpone", loading: true });

    // The superseded request's form lands last: it must not show.
    pending.get("postpone")!(defineAnnotatedType("object").$type);
    await settle();
    pending.get("reschedule")!(rescheduleForm);
    await settle();
    expect(s.actionForm.value).toMatchObject({ title: "Postpone", loading: false });
    expect(s.actionForm.value!.submitText).not.toBe("Move it");
  });
});

describe("headless: the rows an action form names", () => {
  const labelled: Row[] = [
    { id: "u1", name: "Dune" },
    { id: "u2", name: "" },
  ];

  async function namesOf(row: Row, opts: { label?: true | string; rows?: Row[] } = {}) {
    const { state } = mountRoot({
      url: `/h/names-${String(opts.label)}-${String(row.id)}`,
      rows: opts.rows ?? labelled,
      label: opts.label,
      slot: () => [],
    });
    await settle();
    void state().actions.trigger(reschedule as TVueTableActionInfo, { row });
    return state().actionForm.value!.identifierTexts;
  }

  it("a row the table's @ui.dict.label labels reads as the arranged label", async () => {
    expect(await namesOf(labelled[0]!, { label: true })).toEqual(["Dune (u1)"]);
    expect(await namesOf(labelled[0]!, { label: "keyText" })).toEqual(["u1 (Dune)"]);
  });

  it("reads as the key without a label field, or when the row's is empty", async () => {
    expect(await namesOf(labelled[0]!)).toEqual(["u1"]);
    expect(await namesOf(labelled[1]!, { label: true })).toEqual(["u2"]);
  });

  it("a custom dialog built on the context gets the same text as the stock one", async () => {
    const { state, wrapper } = mountRoot({
      url: "/h/names-custom",
      rows: labelled,
      label: true,
      slot: () => [],
      rootProps: { controls: { actionFormDialog: CustomFormDialog } },
    });
    await settle();
    void state().actions.trigger(reschedule as TVueTableActionInfo, { ids: [{ id: "u1" }] });
    await settle();
    expect(wrapper.find(".custom-form .target").text()).toBe("Dune (u1)");

    // The stock dialog renders the same.
    state().dismissActionForm();
    state().releaseActionForm();
    const stock = mountRoot({
      url: "/h/names-stock",
      rows: labelled,
      label: true,
      slot: () => [],
    });
    await settle();
    void stock.state().actions.trigger(reschedule as TVueTableActionInfo, { row: labelled[0] });
    await settle();
    expect(document.body.querySelector(".as-action-form-id")?.textContent).toBe("Dune (u1)");
  });
});

describe("headless: the root slot's state", () => {
  it("lets template-only chrome set the sorters and the page", async () => {
    const { wrapper, pages } = mountRoot({
      url: "/h/slot-state",
      count: 100,
      slot: ({ state }) =>
        h("div", [
          h("button", {
            class: "sort",
            onClick: () => (state.sorters.value = [{ field: "name", direction: "desc" }]),
          }),
          h("button", {
            class: "page",
            onClick: () => (state.pagination.value = { ...state.pagination.value, page: 2 }),
          }),
        ]),
    });
    await settle();
    await wrapper.find("button.sort").trigger("click");
    await settle();
    expect(pages.mock.lastCall![0]).toMatchObject({ controls: { $sort: { name: -1 } } });
    await wrapper.find("button.page").trigger("click");
    await settle();
    expect(pages.mock.lastCall![1]).toBe(2);
  });
});

describe("headless: useTableRenderer in a custom renderer", () => {
  const mode = ref<"multi" | "none">("multi");
  const CustomRenderer = defineComponent({
    setup() {
      const { state } = useTableContext();
      const columns = useTableRenderer({
        select: () => mode.value,
        rowActionsColumn: () => "last",
        rowDelete: () => ({ label: "Remove" }),
      });
      return () =>
        h("table", [
          h(
            "tr",
            columns.value.map((c) => h("th", { "data-path": c.path }, c.label)),
          ),
          ...state.results.value.map((row) => h("tr", { "data-id": row.id })),
        ]);
    },
  });

  it("adds the row-actions column, asks for $actions, pushes the mode and the row delete", async () => {
    mode.value = "multi";
    const { wrapper, state } = mountRoot({
      url: "/h/renderer",
      actions: [block, archive],
      count: 100,
      rootProps: { selectAllMatching: true },
      slot: () => h(CustomRenderer),
    });
    await settle();
    const s = state();
    const paths = wrapper.findAll("th").map((th) => th.attributes("data-path"));
    expect(paths.at(-1)).toBe(ROW_ACTIONS_PATH);
    expect(s.includeActions.value).toBe(true);
    expect(s.selectMode.value).toBe("multi");
    expect(s.rowDelete.value).toEqual({ label: "Remove" });
    // "Select all N matching" needs the mode a renderer pushes.
    expect(s.canSelectAllMatching.value).toBe(true);

    s.selectedRows.value = [users[0]];
    mode.value = "none";
    await nextTick();
    expect(s.selectedRows.value).toEqual([]);
    expect(s.includeActions.value).toBe(true);
  });
});

describe("headless: selection rules on the state", () => {
  const columns = [mockColumn("id"), mockColumn("name")];
  const rows: Row[] = [
    { id: 1, name: "Ann" },
    { id: 2, name: "Bob" },
    { id: 3, name: "Cid" },
  ];

  function setup(opts: { selectable?: (row: Row) => boolean } = {}) {
    return mountWithTableContext(defineComponent({ setup: () => () => h("div") }), {
      columns,
      seedRows: rows,
      totalCount: 10,
      selection: { rowValueFn: (row) => row.id },
      decorateDef: (def) => {
        def.actions = { table: [], row: [], rows: [archive], default: {} } as never;
      },
      onReady: (s) => {
        s.allowSelectAllMatching.value = true;
        s.selectMode.value = "multi";
        if (opts.selectable) s.rowSelectable.value = (row) => opts.selectable!(row);
      },
    });
  }

  it("selectAllState: the tri-state over the rows toggleAll acts on", () => {
    const { state } = setup({ selectable: (row) => row.id !== 3 });
    expect(state.selectAllState(rows)).toBe("none");
    state.toggleRow(rows[0]!, 0, "multi");
    expect(state.selectAllState(rows)).toBe("some");
    // The ineligible row neither counts nor holds "all" back.
    state.toggleRow(rows[2]!, 2, "multi");
    expect(state.selectedRows.value).toEqual([1]);
    state.toggleAll(rows);
    expect(state.selectAllState(rows)).toBe("all");
    expect(state.selectedRows.value).toEqual([1, 2]);
    // A pick outside the rows does not move it off "none".
    expect(state.selectAllState([rows[2]!])).toBe("none");
    state.toggleAll(rows);
    expect(state.selectAllState(rows)).toBe("none");
  });

  it("selectAllOffer: once every loaded eligible row is picked, until a query selection", () => {
    const { state } = setup();
    expect(state.selectAllOffer.value).toBe(false);
    state.selectAll(rows);
    expect(state.selectAllOffer.value).toBe(true);
    state.selectAllMatching();
    expect(state.querySelection.value).not.toBeNull();
    expect(state.selectAllOffer.value).toBe(false);
    // In a query selection every loaded row counts as picked.
    expect(state.selectAllState(rows)).toBe("all");
    state.toggleRow(rows[1]!, 1, "multi");
    expect(state.querySelection.value!.excluded).toEqual([2]);
    expect(state.selectAllState(rows)).toBe("some");
  });

  it("a click on a locally sorted row toggles that row, not the loaded row at its index", async () => {
    const { wrapper, state } = mountWithTableContext(AsTable, {
      columns: [mockColumn("id")],
      displayColumns: [
        { key: "rank", label: "Rank", sortable: "local", sortValue: (r: Row) => -(r.id as number) },
      ],
      seedRows: [{ id: 1 }, { id: 2 }, { id: 3 }],
      props: { select: "multi" },
    });
    state.sorters.value = [{ field: "rank", direction: "asc" }];
    await flushPromises();
    const first = wrapper.findAll("tbody tr")[0]!;
    expect(first.text()).toContain("3");
    await first.trigger("click");
    expect(state.selectedRows.value.map((r) => (r as { id: number }).id)).toEqual([3]);
  });
});

describe("headless: state.sortableColumns", () => {
  it("lists the sortable columns, without client-owned ones where a local sort does nothing", () => {
    const { state } = mountWithTableContext(defineComponent({ setup: () => () => h("div") }), {
      columns: [mockColumn("id"), mockColumn("name", { sortable: false })],
      displayColumns: [{ key: "rank", label: "Rank", sortable: "local" }],
    });
    expect(state.sortableColumns.value.map((c) => c.path)).toEqual(["id", "rank"]);
    // A custom windowed renderer: rows are cached by absolute index.
    state.navMode.value = "window";
    expect(state.sortableColumns.value.map((c) => c.path)).toEqual(["id"]);
  });
});

describe("headless: preset favourites and the pinned default", () => {
  const userConf = {
    id: "uc:alice:demo:users",
    type: "userConf",
    app: "demo",
    tableKey: "users",
    user: "alice",
    data: { defaultPresetId: "sys:standard", favPresetIds: ["sys:standard", "gone"] },
    createdAt: 0,
    updatedAt: 0,
  };

  it("are read once, from userConf, onto state.preset — for a custom picker and toggleFav", async () => {
    const toggled = { ...userConf, data: { ...userConf.data, favPresetIds: ["sys:standard"] } };
    const presetsClient = {
      query: vi.fn().mockResolvedValueOnce([userConf]).mockResolvedValue([toggled]),
      update: vi.fn(async () => ({})),
    };
    // The capabilities side request: unavailable here.
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 500 }));
    let state!: ReactiveTableState;
    const wrapper = mount(
      defineComponent({
        setup() {
          const presetsHandle = usePresets({
            url: "/db/_presets",
            tableKey: "users",
            app: "demo",
            clientFactory: () => presetsClient as unknown as Client,
          });
          state = createTableState({
            client: { pages: vi.fn() } as never,
            preset: { presetsHandle },
          }).state;
          return () => h("div");
        },
      }),
    );
    await flushPromises();
    expect([...state.preset.favoriteIds.value]).toEqual(["sys:standard", "gone"]);
    expect(state.preset.defaultId.value).toBe("sys:standard");
    expect(state.preset.resolveDefaultId()).toBe("sys:standard");

    await state.preset.toggleFav("gone");
    expect(presetsClient.update).toHaveBeenLastCalledWith({
      id: userConf.id,
      data: { favPresetIds: ["sys:standard"] },
    });
    expect([...state.preset.favoriteIds.value]).toEqual(["sys:standard"]);
    wrapper.unmount();
  });
});

describe("headless: a custom toolbar triggers on the current selection", () => {
  /** A renderer in multi-select: the mode "Select all N matching" needs. */
  const MultiRenderer = defineComponent({
    setup() {
      useTableRenderer({ select: () => "multi" });
      return () => null;
    },
  });

  it("runs on the picked rows, building no identifiers itself", async () => {
    const { state, action } = mountRoot({
      url: "/h/sel-ids",
      actions: [archive, open],
      slot: () => h(MultiRenderer),
    });
    await settle();
    const s = state();
    s.selectedRows.value = [users[0], users[1]];
    await s.actions.trigger(archive as TVueTableActionInfo);
    expect(action).toHaveBeenCalledWith("archive", [{ id: "u1" }, { id: "u2" }], undefined);

    // One picked row: its link too.
    s.selectedRows.value = [users[1]];
    expect(s.actions.href(open as TVueTableActionInfo)).toBe("/users/u2");
  });

  it("runs on every row of a select-all-matching selection", async () => {
    const { state, action, countActionTarget, actionOnQuery } = mountRoot({
      url: "/h/sel-query",
      actions: [archive],
      count: 100,
      rootProps: { selectAllMatching: true },
      slot: () => h(MultiRenderer),
    });
    await settle();
    const s = state();
    s.selectAllMatching();
    expect(s.querySelection.value).not.toBeNull();
    const run = s.actions.trigger(archive as TVueTableActionInfo);
    await flushPromises();
    expect(countActionTarget).toHaveBeenCalledTimes(1);
    expect(s.confirmRequest.value?.message).toContain("100");
    s.acceptPrompt();
    await run;
    expect(actionOnQuery).toHaveBeenCalledTimes(1);
    expect(action).not.toHaveBeenCalled();
  });
});

describe("headless: trigger with a query target", () => {
  const target = { filter: { name: "Ann" }, exclude: [] } as never;

  it("opens no new tab on a query target — a link carries no query", async () => {
    const report: TDbActionInfo = {
      name: "report",
      label: "Report",
      level: "rows",
      processor: "navigate",
      value: "/reports/selected",
      promptText: "Open the report for $N rows?",
      queryTarget: { maxRows: 500 },
    };
    const { state } = mountRoot({ url: "/h/newtab-target", actions: [report], slot: () => [] });
    await settle();
    const openTab = vi.spyOn(window, "open").mockImplementation(() => null);
    await state().actions.trigger(report as TVueTableActionInfo, { target, newTab: true });
    expect(state().confirmRequest.value).toBeNull();
    expect(openTab).not.toHaveBeenCalled();
  });

  it("a table action ignores the target and runs; a row action without one is refused", async () => {
    const exportAll: TDbActionInfo = {
      name: "export",
      label: "Export",
      level: "table",
      processor: "backend",
      value: "/users/actions/export",
    };
    const { state, action, countActionTarget } = mountRoot({
      url: "/h/table-target",
      actions: [exportAll, block],
      slot: () => [],
    });
    await settle();
    const s = state();
    expect(await s.actions.trigger(exportAll as TVueTableActionInfo, { target })).toMatchObject({
      ok: true,
    });
    expect(action).toHaveBeenCalledWith("export", undefined, undefined);
    expect(await s.actions.trigger(block as TVueTableActionInfo, { target })).toBeUndefined();
    expect(countActionTarget).not.toHaveBeenCalled();
    expect(action).toHaveBeenCalledTimes(1);
  });
});

describe("headless: a row's label names it in prompts and is always fetched", () => {
  it("$1 in a confirm reads as the dialog chips do — the arranged label", async () => {
    const { state } = mountRoot({ url: "/h/prompt-label", label: true, slot: () => [] });
    await settle();
    void state().actions.trigger(block as TVueTableActionInfo, { row: users[0] });
    await nextTick();
    expect(state().confirmRequest.value?.message).toBe("Block Ann (u1)?");
    expect(state().identifierText({ id: "u1" })).toBe("Ann (u1)");
    expect(state().identifierText({ id: "nope" })).toBe("nope");
  });

  it("the label field stays in $select when its column is hidden", async () => {
    const { state } = mountRoot({ url: "/h/label-select", label: true, slot: () => [] });
    await settle();
    state().columnNames.value = ["id"];
    expect(state().buildQuery().controls?.$select).toEqual(expect.arrayContaining(["name"]));
  });
});

describe("headless: a windowed custom renderer", () => {
  const rows: Row[] = [{ id: 1 }, { id: 2 }, { id: 3 }];

  it("window: true switches the state to window mode; header defaults act on the loaded rows", async () => {
    const Windowed = defineComponent({
      setup() {
        useTableRenderer({
          select: () => "multi",
          window: true,
          // Index-dependent: the predicate must see absolute indexes.
          rowSelectable: () => (_row, ctx) => ctx.index !== 2,
        });
        return () => null;
      },
    });
    const { state } = mountWithTableContext(Windowed, {
      columns: [mockColumn("id")],
      selection: { rowValueFn: (row) => row.id },
    });
    // Rows loaded out of order, by absolute index.
    state.windowCache.value = new Map([
      [2, rows[2]!],
      [0, rows[0]!],
      [1, rows[1]!],
    ]);
    state.totalCount.value = 3;
    expect(state.navMode.value).toBe("window");
    expect(state.selectAllState()).toBe("none");
    state.toggleAll();
    expect(state.selectedRows.value).toEqual([1, 2]);
    expect(state.selectAllState()).toBe("all");
    state.toggleAll();
    expect(state.selectedRows.value).toEqual([]);
  });

  it("gives back what it set when it unmounts", async () => {
    const shown = ref(true);
    const Renderer = defineComponent({
      setup() {
        useTableRenderer({
          select: () => "multi",
          window: true,
          rowActionsColumn: () => "last",
          rowDelete: () => true,
          rowSelectable: () => () => true,
        });
        return () => null;
      },
    });
    const Host = defineComponent({ setup: () => () => (shown.value ? h(Renderer) : null) });
    const { state } = mountWithTableContext(Host, {
      columns: [mockColumn("id")],
      decorateDef: (def) => {
        def.actions = { table: [], row: [block], rows: [], default: {} } as never;
      },
    });
    expect(state.navMode.value).toBe("window");
    expect(state.selectMode.value).toBe("multi");
    expect(state.includeActions.value).toBe(true);
    expect(state.rowDelete.value).toBe(true);
    expect(state.rowSelectable.value).toBeTypeOf("function");

    shown.value = false;
    await nextTick();
    expect(state.navMode.value).toBe("pagination");
    expect(state.selectMode.value).toBe("none");
    expect(state.includeActions.value).toBe(false);
    expect(state.rowDelete.value).toBe(false);
    expect(state.rowSelectable.value).toBeUndefined();
  });
});

describe("headless: the preset surface type", () => {
  it("carries isOwned and ready, which a custom picker reads", () => {
    const { state } = mountWithTableContext(defineComponent({ setup: () => () => h("div") }), {
      columns: [mockColumn("id")],
    });
    const owned: boolean = state.preset.isOwned("p1");
    const ready: boolean = state.preset.ready.value;
    expect(owned).toBe(false);
    expect(ready).toBe(true);
  });
});

it.each([
  [block, 'The question "Block u1?"'],
  [reschedule, 'The form of the action "reschedule"'],
])("without a dialog an action that asks does not run, and says so: %#", async (asking, what) => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const { state, action } = mountRoot({
    url: `/users-no-dialog-${asking.name}`,
    rootProps: { controls: { confirmDialog: null, actionFormDialog: null } },
    slot: customRows,
  });
  await settle();
  const result = await state().actions.trigger(asking as TVueTableActionInfo, { row: users[0]! });
  expect(result).toBeUndefined();
  expect(action).not.toHaveBeenCalled();
  expect(warn.mock.calls.map(([said]) => String(said).split(",")[0])).toEqual([
    `[atscript-ui] ${what} is not shown`,
  ]);
});
