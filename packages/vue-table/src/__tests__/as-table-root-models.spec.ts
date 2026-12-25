// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, reactive } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import type { Client } from "@atscript/db-client";
import type { FieldFilters } from "@atscript/ui-table";
import AsTableRoot from "../components/as-table-root.vue";
import { clearTableCache } from "../composables/use-table";
import type { ReactiveTableState } from "../types";
import { createMockClient, createMockMeta, mockColumn } from "./helpers";

beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(() => {
  vi.useRealTimers();
  clearTableCache();
});

const settle = async () => {
  await flushPromises();
  vi.advanceTimersByTime(1000);
  await flushPromises();
};

/** A page that holds `models` with `v-model`, and hands `props` over. */
async function page(models: Record<string, unknown>, props: Record<string, unknown> = {}) {
  const held = reactive({ ...models });
  const own = reactive({ ...props });
  const { client, pagesFn } = createMockClient({
    meta: createMockMeta(["id", "status"]),
    data: [{ id: "1", status: "open" }],
    count: 100,
  });
  const bound = () =>
    Object.fromEntries(
      Object.keys(models).flatMap((name) => [
        [name, held[name]],
        [`onUpdate:${name}`, (value: unknown) => void (held[name] = value)],
      ]),
    );
  const wrapper = mount(
    defineComponent({
      setup: () => () =>
        h(
          AsTableRoot as unknown as Parameters<typeof h>[0],
          { url: "/orders", limit: 10, clientFactory: () => client as Client, ...own, ...bound() },
          { default: () => [] },
        ),
    }),
  );
  const { state } = wrapper.findComponent(AsTableRoot).vm as unknown as {
    state: ReactiveTableState;
  };
  await settle();
  const asked = () =>
    pagesFn.mock.calls.map(([query, no, size]) => ({
      filter: (query as { filter?: unknown }).filter,
      search: (query as { controls?: { $search?: string } }).controls?.$search,
      page: `${String(no)}/${String(size)}`,
    }));
  return { held, own, state, asked, pagesFn };
}

const status = (value: string): FieldFilters => ({ status: [{ type: "eq", value: [value] }] });

describe("the models `filters`, `searchTerm` and `pagination` of <AsTableRoot>", () => {
  it("are there for the first request", async () => {
    const { asked } = await page({
      filters: status("open"),
      searchTerm: "x",
      pagination: { page: 3, itemsPerPage: 20 },
    });
    expect(asked()).toEqual([{ filter: { status: "open" }, search: "x", page: "3/20" }]);
  });

  it("start the table without `v-model` too, and an equal literal changes nothing later", async () => {
    const { own, state, asked } = await page({}, { filters: status("open"), searchTerm: "x" });
    expect(asked()).toEqual([{ filter: { status: "open" }, search: "x", page: "1/10" }]);
    state.filters.value = {};
    await settle();
    own.filters = status("open");
    await settle();
    expect(state.filters.value).toEqual({});
    expect(asked().slice(1)).toEqual([{ filter: undefined, search: "x", page: "1/10" }]);
  });

  it("tell what the table changes, and a new filter goes back to page 1 with one request", async () => {
    const { held, state, asked } = await page({
      filters: {},
      searchTerm: "",
      pagination: { page: 3, itemsPerPage: 10 },
    });
    state.filters.value = status("open");
    expect(state.filters.value).toEqual(status("open"));
    await settle();
    expect(held).toEqual({
      filters: status("open"),
      searchTerm: "",
      pagination: { page: 1, itemsPerPage: 10 },
    });
    expect(asked().slice(1)).toEqual([
      { filter: { status: "open" }, search: undefined, page: "1/10" },
    ]);
    // The page after it is asked for as well.
    state.pagination.value = { page: 2, itemsPerPage: 10 };
    await settle();
    expect(held.pagination).toEqual({ page: 2, itemsPerPage: 10 });
    expect(asked().at(-1)?.page).toBe("2/10");
    expect(asked()).toHaveLength(3);
  });

  it("take over what the page writes, each with one request", async () => {
    const { held, state, asked } = await page({
      filters: {},
      searchTerm: "",
      pagination: { page: 1, itemsPerPage: 10 },
    });
    held.pagination = { page: 4, itemsPerPage: 10 };
    await settle();
    held.searchTerm = "abc";
    await settle();
    expect(state.searchTerm.value).toBe("abc");
    expect(held.pagination).toEqual({ page: 1, itemsPerPage: 10 });
    held.filters = status("shipped");
    await settle();
    expect(asked().slice(1)).toEqual([
      { filter: undefined, search: undefined, page: "4/10" },
      { filter: undefined, search: "abc", page: "1/10" },
      { filter: { status: "shipped" }, search: "abc", page: "1/10" },
    ]);
  });

  it("take a restored address in one go, with one request", async () => {
    const { held, asked } = await page({
      filters: {},
      searchTerm: "",
      pagination: { page: 1, itemsPerPage: 10 },
      urlQuery: "status=open&$search=x&$skip=20",
    });
    expect(asked()).toEqual([{ filter: { status: "open" }, search: "x", page: "3/10" }]);
    expect(held.filters).toEqual(status("open"));
    held.urlQuery = "status=shipped&$snapshot";
    await settle();
    expect(asked().slice(1)).toEqual([
      { filter: { status: "shipped" }, search: undefined, page: "1/10" },
    ]);
    expect(held).toMatchObject({
      filters: status("shipped"),
      searchTerm: "",
      pagination: { page: 1, itemsPerPage: 10 },
      urlQuery: "status=shipped&$snapshot",
    });
  });
});

it("`weekStart` moves what a `week` filter asks for, live", async () => {
  const { own, state, asked } = await page({}, { weekStart: 1, timeZone: "UTC" });
  state.allColumns.value = [mockColumn("createdAt", { type: "datetime", valueKind: "timestamp" })];
  state.setFieldFilter("createdAt", [{ type: "eq", value: ["week"] }]);
  await settle();
  const firstDay = () => {
    const { createdAt } = asked().at(-1)!.filter as { createdAt: { $gte: number } };
    return new Date(createdAt.$gte).getUTCDay();
  };
  expect([asked().length, firstDay()]).toEqual([2, 1]);
  own.weekStart = 7;
  await settle();
  expect([asked().length, firstDay()]).toEqual([3, 0]);
});

// WHY: each answer has new objects for its rows. The model held those of before, and the selection
// was gone with the first refresh, though `@meta.id` says which row is which.
it("`selectedRows` without `rowValueFn` holds rows, known by their key: a refresh keeps them", async () => {
  const { held, state, pagesFn } = await page({ selectedRows: [] });
  const load = async (...rows: { id: string; status: string }[]) => {
    pagesFn.mockResolvedValue({ data: rows, count: rows.length });
    state.query({ silent: true });
    await settle();
  };
  await load({ id: "1", status: "open" }, { id: "2", status: "open" });
  state.toggleRow(state.results.value[1]!, 1, "multi");
  await settle();
  expect(held.selectedRows).toEqual([{ id: "2", status: "open" }]);

  await load({ id: "2", status: "paid" }, { id: "1", status: "open" });
  expect(held.selectedRows).toEqual([{ id: "2", status: "paid" }]);
  expect(state.results.value.map((row) => state.isPkSelected(row))).toEqual([true, false]);
  state.toggleRow(state.results.value[0]!, 0, "multi");
  await settle();
  expect(held.selectedRows).toEqual([]);
});
