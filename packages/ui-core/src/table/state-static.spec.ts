import { describe, it, expect } from "vitest";
import { flushPromises, mockColumn, startStaticCore } from "../__tests__/table-helpers";
import type { ReactiveTableState } from "./types";

function setupStatic(rows: Record<string, unknown>[], searchPaths?: string[]): ReactiveTableState {
  return startStaticCore({
    rows,
    columns: [mockColumn("label", { sortable: true, filterable: false })],
    searchPaths,
    selection: { rowValueFn: (r) => r.id },
  });
}

describe("createStaticTableCore", () => {
  it("populates tableDef synchronously without a network fetcher", () => {
    const state = setupStatic([{ id: "a", label: "Alpha" }]);
    expect(state.loadingMetadata.value).toBe(false);
    expect(state.tableDef.value).not.toBeNull();
    expect(state.tableDef.value?.columns).toHaveLength(1);
  });

  it("produces results + windowCache from in-memory rows on the bootstrap query", async () => {
    const data = [
      { id: "a", label: "Alpha" },
      { id: "b", label: "Bravo" },
      { id: "c", label: "Charlie" },
    ];
    const state = setupStatic(data);
    await flushPromises();
    expect(state.totalCount.value).toBe(3);
    expect(state.results.value).toHaveLength(3);
    expect(state.windowCache.value.size).toBe(3);
    expect(state.querying.value).toBe(false);
  });

  it("filters by searchTerm against searchPaths (substring, case-insensitive)", async () => {
    const data = [
      { id: "a", label: "Apple" },
      { id: "b", label: "Banana" },
      { id: "c", label: "apricot" },
    ];
    const state = setupStatic(data, ["label"]);
    await flushPromises();
    expect(state.totalCount.value).toBe(3);

    state.searchTerm.value = "ap";
    // Search is debounced (500ms) — trigger an immediate query for the test
    // instead of advancing fake timers; the static fetcher reads
    // `searchTerm.value` directly.
    state.query();
    await flushPromises();
    expect(state.totalCount.value).toBe(2);
    expect((state.results.value[0] as Record<string, unknown>).label).toBe("Apple");
  });

  it("sorts by sorter direction (asc/desc) on the static dataset", async () => {
    const data = [
      { id: "c", label: "Charlie" },
      { id: "a", label: "Alpha" },
      { id: "b", label: "Bravo" },
    ];
    const state = setupStatic(data);
    await flushPromises();

    state.sorters.value = [{ field: "label", direction: "asc" }];
    await flushPromises();
    expect(state.results.value.map((r) => (r as Record<string, unknown>).id)).toEqual([
      "a",
      "b",
      "c",
    ]);

    state.sorters.value = [{ field: "label", direction: "desc" }];
    await flushPromises();
    expect(state.results.value.map((r) => (r as Record<string, unknown>).id)).toEqual([
      "c",
      "b",
      "a",
    ]);
  });

  // WHY: such a sort never reaches a server, so nothing was asked; here the query is what sorts.
  it("sorts by a display column too, again at each change", async () => {
    const state = startStaticCore({
      rows: [{ id: 2 }, { id: 3 }, { id: 1 }],
      columns: [mockColumn("id")],
      displayColumns: [
        { key: "rank", label: "Rank", sortable: "local", sortValue: (row) => row.id },
      ],
    });
    await flushPromises();
    for (const [direction, ids] of [
      ["asc", [1, 2, 3]],
      ["desc", [3, 2, 1]],
    ] as const) {
      state.sorters.value = [{ field: "rank", direction }];
      await flushPromises();
      expect(state.results.value.map((row) => row.id)).toEqual(ids);
    }
    state.sorters.value = [];
    await flushPromises();
    expect(state.results.value.map((row) => row.id)).toEqual([2, 3, 1]);
  });

  it("respects no client and never throws", async () => {
    const state = setupStatic([{ id: "a", label: "Alpha" }]);
    await flushPromises();
    expect(state.queryError.value).toBeNull();
  });
});

describe("createStaticTableCore — remote pages", () => {
  it("takes each page (and its count) from `remote` instead of slicing rows; passes the search term", async () => {
    const seen: Array<[string, number, number]> = [];
    const state = startStaticCore({
      rows: [],
      columns: [mockColumn("label", { sortable: false, filterable: false })],
      searchPaths: ["label"],
      limit: 2,
      selection: { rowValueFn: (r) => r.id },
      remote: async ({ searchTerm }, page, size) => {
        seen.push([searchTerm, page, size]);
        return {
          data: [
            { id: "a", label: `A:${searchTerm}` },
            { id: "b", label: "B" },
          ],
          count: 3,
          page,
          itemsPerPage: size,
          pages: 2,
        };
      },
    });
    await flushPromises();
    expect(seen[0]).toEqual(["", 1, 2]);
    expect(state.totalCount.value).toBe(3);
    expect(state.results.value).toHaveLength(2);
    expect(state.tableDef.value?.searchable).toBe(true);
  });
});
