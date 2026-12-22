import { afterEach, describe, expect, it, vi } from "vitest";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { defineComponent, nextTick, ref } from "vue";
import {
  activateUiTexts,
  createUiTexts,
  resetMetaCache,
  setDefaultClientFactory,
  resetDefaultClientFactory,
  type ColumnDef,
} from "@atscript/ui";
import AsFilterValueHelp from "../components/internal/as-filter-value-help.vue";
import AsFilterField from "../components/defaults/as-filter-field.vue";
import { mountTableState, mountWithTableContext, ownerColumn, recordingFactory } from "./helpers";
import { useDistinctPicker } from "../composables/use-value-pickers";

const META = {
  type: {
    $v: 2,
    metadata: {},
    type: { kind: "object", props: {}, propsPatterns: [], tags: [] },
  },
};

function column(over: Partial<ColumnDef> = {}): ColumnDef {
  return {
    path: "city",
    label: "City",
    type: "text",
    valueKind: "string",
    sortable: true,
    filterable: true,
    nullable: true,
    order: 0,
    distinct: { url: "/customers", field: "city" },
    ...over,
  };
}

function fakeClient(aggregate: (q: unknown) => Promise<unknown>) {
  return {
    meta: () => Promise.resolve(META),
    aggregate: vi.fn(aggregate),
    invalidateMeta: () => {},
  } as never;
}

afterEach(() => {
  resetMetaCache();
  resetDefaultClientFactory();
});
// Unmounted before the caches reset (after hooks run last-registered first): a mounted
// view re-reads its texts when they are dropped.
enableAutoUnmount(afterEach);

/** The filter dialog's value-help tab for `col`, in a table that has it (`factory`: the table's). */
async function mountDialog(col: ColumnDef, factory?: unknown) {
  const { wrapper, state: table } = mountWithTableContext(AsFilterValueHelp, {
    columns: [col],
    clientFactory: factory as never,
    props: { column: col, modelValue: [] },
  });
  const comp = wrapper.findComponent(AsFilterValueHelp as never);
  await flushPromises();
  await nextTick();
  const state = (
    (comp as unknown as { vm: { $: unknown } }).vm.$ as unknown as {
      setupState: { innerState: never };
    }
  ).setupState.innerState as unknown as {
    viewportRowCount: { value: number };
    totalCount: { value: number };
    results: { value: Record<string, unknown>[] };
  };
  state.viewportRowCount.value = 10;
  await flushPromises();
  await nextTick();
  await flushPromises();
  return { wrapper, state, table };
}

describe("AsFilterValueHelp — distinct values", () => {
  it("lists the grouped values of the column (sorted by the server), without the null group", async () => {
    const client = fakeClient(async () => [{ city: "Berlin" }, { city: "Bonn" }, { city: null }]);
    setDefaultClientFactory(() => client);
    const { wrapper, state } = await mountDialog(column());

    expect(
      (client as unknown as { aggregate: ReturnType<typeof vi.fn> }).aggregate,
    ).toHaveBeenCalledWith({
      filter: { city: { $exists: true } },
      controls: {
        $groupBy: ["city"],
        $select: ["city"],
        $sort: { city: 1 },
        $limit: 101,
        $skip: 0,
      },
    });
    expect(state.totalCount.value).toBe(2);
    expect(state.results.value.map((r) => r.__value)).toEqual(["Berlin", "Bonn"]);
    expect(wrapper.html()).toContain("Berlin");
  });

  it("omits $sort when the column is not sortable", async () => {
    const client = fakeClient(async () => []);
    setDefaultClientFactory(() => client);
    await mountDialog(column({ sortable: false }));
    const call = (client as unknown as { aggregate: ReturnType<typeof vi.fn> }).aggregate.mock
      .calls[0]![0] as { controls: Record<string, unknown> };
    expect(call.controls).not.toHaveProperty("$sort");
  });

  it("a 4xx answer shows an error state in the picker and is not remembered", async () => {
    let calls = 0;
    setDefaultClientFactory(() =>
      fakeClient(async () => {
        calls++;
        throw Object.assign(new Error("forbidden"), { status: 403 });
      }),
    );
    const col = column();
    await mountDialog(col);
    expect(calls).toBeGreaterThan(0);
    // still a distinct picker: the next mount asks again (nothing global declined it)
    const before = calls;
    const { table } = await mountDialog(col);
    expect(calls).toBeGreaterThan(before);
    expect(table.valuePickers.mode(col)).toBe("distinct");
  });
});

describe("AsFilterValueHelp — the table's client factory", () => {
  // Why: the dialog's pickers built their clients with the app-wide default
  // factory, so a table given its own `clientFactory` (auth, transport) had
  // its filter pickers talk to the server without it.
  it("asks the distinct values through the clientFactory of the table it belongs to", async () => {
    const fallback = vi.fn(() => {
      throw new Error("the default factory must not be used");
    });
    setDefaultClientFactory(fallback as never);
    const client = fakeClient(async () => [{ city: "Berlin" }]);
    const tableFactory = vi.fn(() => client);
    const { wrapper } = await mountDialog(column(), tableFactory);
    expect(tableFactory).toHaveBeenCalled();
    expect(
      (client as unknown as { aggregate: ReturnType<typeof vi.fn> }).aggregate,
    ).toHaveBeenCalled();
    expect(fallback).not.toHaveBeenCalled();
    wrapper.unmount();
  });
});

describe("AsFilterField — a locale switch without a remount", () => {
  // Why: the inline picker kept the dictionary table, its resolved metadata and
  // its client of the locale it mounted in; only its search client followed.
  it("rebuilds its pickers in the new locale, through the table's factory", async () => {
    const { asked, factory: tableFactory, fallback } = recordingFactory();
    const locale = ref("de");
    const undo = activateUiTexts(createUiTexts({ locale: () => locale.value }));
    try {
      const col = ownerColumn();
      const { wrapper } = mountWithTableContext(AsFilterField, {
        columns: [col],
        props: { column: col },
        clientFactory: tableFactory as never,
      });
      await flushPromises();
      expect(asked).toEqual([["/owners", "de"]]);

      locale.value = "en";
      await nextTick();
      await flushPromises();
      expect(asked).toEqual([
        ["/owners", "de"],
        ["/owners", "en"],
      ]);
      expect(fallback).not.toHaveBeenCalled();
      wrapper.unmount();
    } finally {
      undo();
    }
  });
});

describe("the inline distinct picker", () => {
  it("flags `more` when values follow the first `limit`", async () => {
    setDefaultClientFactory(() =>
      fakeClient(async () => Array.from({ length: 11 }, (_, i) => ({ city: `c${i}` }))),
    );
    const col = column();
    let picker!: ReturnType<typeof useDistinctPicker>;
    mountWithTableContext(
      defineComponent({
        setup() {
          picker = useDistinctPicker(col, { limit: 10 });
          return () => null;
        },
      }),
      { columns: [col] },
    );
    await picker.search("");
    expect(picker.results.value).toHaveLength(10);
    expect(picker.more.value).toBe(true);
  });
});

describe("dictionary picker decline (state.valuePickers)", () => {
  const info = { url: "/countries", targetField: "code" };
  const col = column({ distinct: undefined, valueHelpInfo: info });

  it("a 4xx declines the picker for that table only, until the table definition reloads", () => {
    const { state } = mountTableState({ columns: [col] });
    const { state: other } = mountTableState({ columns: [col] });
    expect(state.valuePickers.mode(col)).toBe("dictionary");

    state.valuePickers.decline(info, Object.assign(new Error("forbidden"), { status: 403 }));
    expect(state.valuePickers.mode(col)).toBeUndefined();
    expect(other.valuePickers.mode(col)).toBe("dictionary");

    state.tableDef.value = { ...state.tableDef.value! }; // reload
    expect(state.valuePickers.mode(col)).toBe("dictionary");
  });

  it("any other failure is no verdict", () => {
    const { state } = mountTableState({ columns: [col] });
    state.valuePickers.decline(info, Object.assign(new Error("boom"), { status: 500 }));
    state.valuePickers.decline(info, new Error("network"));
    expect(state.valuePickers.mode(col)).toBe("dictionary");
  });
});
