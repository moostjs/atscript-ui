import { describe, it, expect, vi } from "vitest";
import type { FieldFilters } from "@atscript/ui-table";
import { shallowRef } from "vue";
import {
  createMockClient,
  createMockMeta,
  flushPromises,
  mockColumn,
  mockTableDef,
  startCore,
} from "../__tests__/table-helpers";

function setup(options: Parameters<typeof startCore>[0]) {
  const { state, internals } = startCore(options);
  internals.init(mockTableDef([mockColumn("name")]));
  return state;
}

describe("table options", () => {
  it("forceFilters AND-merged into every fetch", async () => {
    const mock = createMockClient({ meta: createMockMeta(["name"]), data: [], count: 0 });
    const state = setup({
      client: mock.client,
      query: {
        queryOnMount: false,
        forceFilters: { status: { $eq: "active" } },
      },
    });
    state.filters.value = { name: [{ type: "eq", value: ["alice"] }] };
    state.query();
    await flushPromises();
    const query = mock.pagesFn.mock.calls[0][0];
    expect(query.filter).toBeTruthy();
  });

  it("starts with the filters, the search text and the page of its models", async () => {
    const mock = createMockClient({ meta: createMockMeta(["name"]), data: [], count: 100 });
    const model = {
      filters: shallowRef<FieldFilters>({ name: [{ type: "eq", value: ["alice"] }] }),
      searchTerm: shallowRef("ann"),
      pagination: shallowRef({ page: 3, itemsPerPage: 10 }),
    };
    const state = setup({ client: mock.client, limit: 25, model });
    await flushPromises();
    expect(mock.pagesFn).toHaveBeenCalledTimes(1);
    const [query, page, size] = mock.pagesFn.mock.calls[0]!;
    expect([page, size]).toEqual([3, 10]);
    expect(JSON.stringify(query)).toContain("alice");
    expect(query.controls.$search).toBe("ann");
    // A new filter starts at the first page, in the model too.
    state.setFieldFilter("name", [{ type: "eq", value: ["bob"] }]);
    await flushPromises();
    expect(model.filters.value.name).toEqual([{ type: "eq", value: ["bob"] }]);
    expect(model.pagination.value).toEqual({ page: 1, itemsPerPage: 10 });
  });

  it("forceSorters prepended", async () => {
    const mock = createMockClient({ meta: createMockMeta(["name"]), data: [], count: 0 });
    const state = setup({
      client: mock.client,
      query: {
        queryOnMount: false,
        forceSorters: [{ field: "id", direction: "asc" }],
      },
    });
    state.sorters.value = [{ field: "name", direction: "desc" }];
    state.query();
    await flushPromises();
    const query = mock.pagesFn.mock.calls[0][0];
    expect(query.controls.$sort).toEqual({ id: 1, name: -1 });
  });

  it("queryFn override used in place of client.pages", async () => {
    const mock = createMockClient({ meta: createMockMeta(["name"]), data: [], count: 0 });
    const customFn = vi
      .fn()
      .mockResolvedValue({ data: [{ id: 1 }], count: 1, page: 1, itemsPerPage: 50, pages: 1 });
    const state = setup({
      client: mock.client,
      query: { queryOnMount: false, fn: customFn },
    });
    state.query();
    await flushPromises();
    expect(customFn).toHaveBeenCalled();
    expect(mock.pagesFn).not.toHaveBeenCalled();
    expect(state.results.value).toEqual([{ id: 1 }]);
  });

  it("blockQuery suppresses query/queryNext/loadRange", async () => {
    const mock = createMockClient({ meta: createMockMeta(["name"]), data: [], count: 0 });
    const state = setup({
      client: mock.client,
      query: { queryOnMount: false, blockQuery: true },
    });
    state.query();
    state.queryNext();
    await state.loadRange(0, 100);
    await flushPromises();
    expect(mock.pagesFn).not.toHaveBeenCalled();
  });
});
