import { describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { mockColumn, startTableState } from "../__tests__/table-helpers";

describe("URL query bridge — state↔URL integration", () => {
  it("does not call onUrlQueryChange when callback is not wired (zero overhead)", async () => {
    const { state, pagesFn } = startTableState({
      columns: [mockColumn("status"), mockColumn("name")],
      queryOnMount: true,
    });
    await nextTick();
    await nextTick();
    pagesFn.mockClear();

    state.setFieldFilter("status", [{ type: "eq", value: ["active"] }]);
    await new Promise((resolve) => setTimeout(resolve, 600));
    // No URL emit happened (we'd see no spy) — and the existing query path still works
    expect(pagesFn).toHaveBeenCalled();
  });

  it("emits URL on filter change with the encoded Uniquery shape", async () => {
    const onUrlQueryChange = vi.fn();
    const { state } = startTableState({
      columns: [mockColumn("status")],
      queryOnMount: false,
      onUrlQueryChange,
    });
    await nextTick();

    state.setFieldFilter("status", [{ type: "eq", value: ["active"] }]);
    await nextTick();

    expect(onUrlQueryChange).toHaveBeenCalledWith("status=active&$snapshot");
  });

  it("emits URL on sorter change", async () => {
    const onUrlQueryChange = vi.fn();
    const { state } = startTableState({
      columns: [mockColumn("createdAt")],
      queryOnMount: false,
      onUrlQueryChange,
    });
    await nextTick();

    state.sorters.value = [{ field: "createdAt", direction: "desc" }];
    await nextTick();

    expect(onUrlQueryChange).toHaveBeenCalledWith("$sort=-createdAt&$snapshot");
  });

  it("emits URL on pagination change", async () => {
    const onUrlQueryChange = vi.fn();
    const { state } = startTableState({
      columns: [mockColumn("name")],
      queryOnMount: false,
      onUrlQueryChange,
      limit: 50,
    });
    await nextTick();

    state.pagination.value = { page: 3, itemsPerPage: 50 };
    await nextTick();

    expect(onUrlQueryChange).toHaveBeenCalledWith("$skip=100&$snapshot");
  });

  it("emits URL on searchTerm change (after debounce)", async () => {
    const onUrlQueryChange = vi.fn();
    const { state } = startTableState({
      columns: [mockColumn("name")],
      queryOnMount: false,
      onUrlQueryChange,
    });
    await nextTick();

    state.searchTerm.value = "foo";
    await nextTick();

    // Watcher fires synchronously on the next tick — emit happens immediately,
    // it's only the actual fetch that's debounced.
    expect(onUrlQueryChange).toHaveBeenCalledWith("$search=foo&$snapshot");
  });

  it("does NOT re-emit on echo (loop guard via lastEmittedUrl)", async () => {
    const onUrlQueryChange = vi.fn();
    const { state } = startTableState({
      columns: [mockColumn("status")],
      queryOnMount: false,
      onUrlQueryChange,
    });
    await nextTick();

    state.setFieldFilter("status", [{ type: "eq", value: ["active"] }]);
    await nextTick();
    expect(onUrlQueryChange).toHaveBeenCalledTimes(1);

    // Identical mutation — same encoded URL — must not re-fire.
    state.setFieldFilter("status", [{ type: "eq", value: ["active"] }]);
    await nextTick();
    expect(onUrlQueryChange).toHaveBeenCalledTimes(1);
  });

  it("hydrates state from a URL via state.applyUrlQuery", async () => {
    const { state } = startTableState({
      columns: [mockColumn("status"), mockColumn("createdAt")],
      queryOnMount: false,
    });
    await nextTick();

    state.applyUrlQuery("status=active&$sort=-createdAt&$search=foo");
    await nextTick();

    expect(state.filters.value).toEqual({
      status: [{ type: "eq", value: ["active"] }],
    });
    expect(state.sorters.value).toEqual([{ field: "createdAt", direction: "desc" }]);
    expect(state.searchTerm.value).toBe("foo");
  });

  it("hydrating populates filterFields (union, not replace)", async () => {
    const { state } = startTableState({
      columns: [mockColumn("status"), mockColumn("name")],
      queryOnMount: false,
    });
    state.filterFields.value = ["name"];
    await nextTick();

    state.applyUrlQuery("status=active");
    await nextTick();

    expect(state.filterFields.value).toContain("name");
    expect(state.filterFields.value).toContain("status");
  });

  it("hydrating with $skip preserves the URL's page (does not resetPagination)", async () => {
    const { state } = startTableState({
      columns: [mockColumn("status")],
      queryOnMount: false,
      limit: 50,
    });
    await nextTick();

    state.applyUrlQuery("status=active&$skip=100");
    await nextTick();
    await nextTick();

    expect(state.filters.value).toEqual({
      status: [{ type: "eq", value: ["active"] }],
    });
    expect(state.pagination.value.page).toBe(3);
  });

  it("does NOT emit URL during hydration (lastEmittedUrl primed)", async () => {
    const onUrlQueryChange = vi.fn();
    const { state } = startTableState({
      columns: [mockColumn("status")],
      queryOnMount: false,
      onUrlQueryChange,
    });
    await nextTick();

    state.applyUrlQuery("status=active");
    await nextTick();
    await nextTick();

    // Hydration writes state but must not re-emit the same URL we just received.
    expect(onUrlQueryChange).not.toHaveBeenCalled();
  });

  it("emits URL after hydrate when state diverges from the hydrated baseline", async () => {
    const onUrlQueryChange = vi.fn();
    const { state } = startTableState({
      columns: [mockColumn("status")],
      queryOnMount: false,
      onUrlQueryChange,
    });
    await nextTick();

    state.applyUrlQuery("status=active");
    await nextTick();
    await nextTick();
    expect(onUrlQueryChange).not.toHaveBeenCalled();

    // User toggles filter off — URL diverges, must emit.
    state.setFieldFilter("status", []);
    await nextTick();

    expect(onUrlQueryChange).toHaveBeenCalledWith("$snapshot");
  });

  it("ignores cross-encoder echo (URLSearchParams %24 vs buildUrl $) — no spurious refetch", async () => {
    // Reproduces the production bug where typing 'bob' in search fired 4
    // queries instead of one debounced fetch. The outbound emit serializes
    // via `buildUrl` (`$search=b`) but `useTableUrlQuery`'s vue-router getter
    // re-encodes via URLSearchParams (`%24search=b`). Without an encoder-
    // tolerant echo check, applyUrlQuery would treat its own write as a
    // foreign URL change and re-hydrate + scheduleQuery on every keystroke.
    const onUrlQueryChange = vi.fn();
    const { state, pagesFn } = startTableState({
      columns: [mockColumn("name")],
      queryOnMount: false,
      onUrlQueryChange,
    });
    await nextTick();

    state.searchTerm.value = "bob";
    await nextTick();
    expect(onUrlQueryChange).toHaveBeenLastCalledWith("$search=bob&$snapshot");
    pagesFn.mockClear();

    // Simulate the percent-encoded round-trip vue-router would deliver.
    state.applyUrlQuery("%24search=bob");
    await nextTick();
    await nextTick();

    // No re-hydration write storm, no immediate fetch — the debounced
    // filter watcher is the single source of refetch.
    expect(pagesFn).not.toHaveBeenCalled();
  });

  it("ignores URLSearchParams round-trip echo for nested-path filters with operator chars", async () => {
    // Reproduces the production bug user hit on the users page: typing a
    // contains-filter on `profile.firstName` fired two `/pages` queries —
    // one immediate, one ~500ms later. Root cause: `useTableUrlQuery`'s
    // vue-router bridge round-trips through `URLSearchParams.toString()`,
    // which percent-encodes `~` (operator marker), `/`, and `'` — but
    // `buildUrl` from `@uniqu/url` emits them raw. Strings differ byte-wise
    // ("profile.firstName~='/bob/i'" vs "profile.firstName%7E=%27%2Fbob%2Fi%27")
    // even though they decode to the same URL, so applyUrlQuery's echo
    // guard missed the round-trip and scheduled a redundant query.
    const onUrlQueryChange = vi.fn();
    const { state, pagesFn } = startTableState({
      columns: [mockColumn("profile.firstName")],
      queryOnMount: false,
      onUrlQueryChange,
    });
    await nextTick();

    state.setFieldFilter("profile.firstName", [{ type: "contains", value: ["bob"] }]);
    await nextTick();
    const emitted = onUrlQueryChange.mock.calls.at(-1)?.[0] as string;
    // Sanity: the emit IS the buildUrl-format string (operator/regex chars raw).
    expect(emitted).toContain("profile.firstName~=");
    pagesFn.mockClear();

    // Simulate the URLSearchParams-encoded form vue-router delivers back.
    const encodedEcho = emitted.replace(/~/g, "%7E").replace(/'/g, "%27").replace(/\//g, "%2F");
    expect(encodedEcho).not.toBe(emitted); // confirms encoding actually differs
    state.applyUrlQuery(encodedEcho);
    await nextTick();
    await nextTick();

    // Echo guard must catch the round-trip. The debounced filter watcher
    // (mutation path) is the single source of refetch.
    expect(pagesFn).not.toHaveBeenCalled();
  });

  it("hydrating drops filter conditions on unknown fields", async () => {
    const { state } = startTableState({
      columns: [mockColumn("status")],
      queryOnMount: false,
    });
    await nextTick();

    state.applyUrlQuery("status=active&bogus=42");
    await nextTick();

    expect(state.filters.value).toEqual({
      status: [{ type: "eq", value: ["active"] }],
    });
    expect(state.filters.value.bogus).toBeUndefined();
  });
});

describe("URL query bridge — first-query gate via urlQueryReady", () => {
  it("skips initial query while urlQueryReady is false", async () => {
    const urlQueryReady = ref(false);
    const { pagesFn } = startTableState({
      columns: [mockColumn("name")],
      queryOnMount: true,
      urlQueryReady,
    });

    await nextTick();
    await nextTick();
    expect(pagesFn).not.toHaveBeenCalled();
  });

  it("fires initial query when urlQueryReady flips to true", async () => {
    const urlQueryReady = ref(false);
    const { pagesFn } = startTableState({
      columns: [mockColumn("name")],
      queryOnMount: true,
      urlQueryReady,
    });
    await nextTick();
    expect(pagesFn).not.toHaveBeenCalled();

    urlQueryReady.value = true;
    await nextTick();
    await nextTick();

    expect(pagesFn).toHaveBeenCalledTimes(1);
  });

  it("composes hydrate + initial query into a single fetch", async () => {
    const urlQueryReady = ref(false);
    const onUrlQueryChange = vi.fn();
    const { state, pagesFn } = startTableState({
      columns: [mockColumn("status")],
      queryOnMount: true,
      urlQueryReady,
      onUrlQueryChange,
    });
    await nextTick();

    // Caller does this in onMounted: hydrate then open the gate.
    state.applyUrlQuery("status=active");
    urlQueryReady.value = true;
    await nextTick();
    await nextTick();

    // Exactly one fetch — no "defaults then URL" double-fetch.
    expect(pagesFn).toHaveBeenCalledTimes(1);
    // The fetch body carries the hydrated filter, not defaults.
    const [query] = pagesFn.mock.calls[0];
    expect(query).toMatchObject({ filter: { status: "active" } });
  });

  it("suppresses URL emit while urlQueryReady is false (preset baseline can't ricochet the deep-link query)", async () => {
    // Pre-hydration mutations (preset apply, programmatic seed) must not
    // serialize through the router — otherwise they overwrite the user's
    // deep-link query before `applyUrlQuery` overlays on top.
    const urlQueryReady = ref(false);
    const onUrlQueryChange = vi.fn();
    const { state } = startTableState({
      columns: [mockColumn("status"), mockColumn("customer")],
      queryOnMount: true,
      urlQueryReady,
      onUrlQueryChange,
    });
    await nextTick();

    // Preset baseline write before the gate releases.
    state.filters.value = {
      status: [{ type: "eq", value: ["pending"] }],
      customer: [{ type: "eq", value: ["5"] }],
    };
    await nextTick();
    await nextTick();
    expect(onUrlQueryChange).not.toHaveBeenCalled();

    urlQueryReady.value = true;
    await nextTick();

    state.setFieldFilter("status", [{ type: "eq", value: ["shipped"] }]);
    await nextTick();
    expect(onUrlQueryChange).toHaveBeenCalled();
  });

  it("URL deep-link overrides preset baseline at the field level (preset's other fields preserved)", async () => {
    const urlQueryReady = ref(false);
    const onUrlQueryChange = vi.fn();
    const { state, pagesFn } = startTableState({
      columns: [mockColumn("status"), mockColumn("customer")],
      queryOnMount: true,
      urlQueryReady,
      onUrlQueryChange,
    });
    await nextTick();

    state.filters.value = {
      status: [{ type: "eq", value: ["pending"] }],
      customer: [{ type: "eq", value: ["5"] }],
    };
    await nextTick();

    // URL specifies only `status`; preset's `customer` must survive.
    state.applyUrlQuery("status=shipped");
    urlQueryReady.value = true;
    await nextTick();
    await nextTick();

    expect(state.filters.value).toEqual({
      status: [{ type: "eq", value: ["shipped"] }],
      customer: [{ type: "eq", value: ["5"] }],
    });

    // Single composed fetch carries the merged multi-field state.
    expect(pagesFn).toHaveBeenCalledTimes(1);
    const [query] = pagesFn.mock.calls[0];
    expect(query).toMatchObject({
      filter: { $and: [{ status: "shipped" }, { customer: "5" }] },
    });
  });
});

describe("urlQuerySync — emit gating", () => {
  it("sorters: false omits $sort from emitted URL", async () => {
    const onUrlQueryChange = vi.fn();
    const { state } = startTableState({
      columns: [mockColumn("createdAt")],
      queryOnMount: false,
      onUrlQueryChange,
      urlQuerySync: { sorters: false },
    });
    await nextTick();

    state.sorters.value = [{ field: "createdAt", direction: "desc" }];
    await nextTick();

    // Sorter mutation produced no URL change → no emit (URL stayed "").
    expect(onUrlQueryChange).not.toHaveBeenCalled();
  });

  it("pagination: false omits $skip from emitted URL but still triggers refetch", async () => {
    const onUrlQueryChange = vi.fn();
    const { state, pagesFn } = startTableState({
      columns: [mockColumn("name")],
      queryOnMount: true,
      onUrlQueryChange,
      limit: 50,
      urlQuerySync: { pagination: false },
    });
    await nextTick();
    await nextTick();
    pagesFn.mockClear();

    state.pagination.value = { page: 3, itemsPerPage: 50 };
    await nextTick();
    await nextTick();

    // Pagination is gated OUT of the URL — no emit, but the refetch still fires
    // (gating affects URL only, not query scheduling).
    expect(onUrlQueryChange).not.toHaveBeenCalled();
    expect(pagesFn).toHaveBeenCalledTimes(1);
  });

  it("filters: ['status'] only emits status entries to URL", async () => {
    const onUrlQueryChange = vi.fn();
    const { state } = startTableState({
      columns: [mockColumn("status"), mockColumn("name")],
      queryOnMount: false,
      onUrlQueryChange,
      urlQuerySync: { filters: ["status"] },
    });
    await nextTick();

    state.setFieldFilter("name", [{ type: "eq", value: ["foo"] }]);
    await nextTick();
    expect(onUrlQueryChange).not.toHaveBeenCalled();

    state.setFieldFilter("status", [{ type: "eq", value: ["active"] }]);
    await nextTick();
    expect(onUrlQueryChange).toHaveBeenCalledWith("status=active&$snapshot");
  });

  it("search: false omits $search from emitted URL", async () => {
    const onUrlQueryChange = vi.fn();
    const { state } = startTableState({
      columns: [mockColumn("name")],
      queryOnMount: false,
      onUrlQueryChange,
      urlQuerySync: { search: false },
    });
    await nextTick();

    state.searchTerm.value = "foo";
    await nextTick();

    expect(onUrlQueryChange).not.toHaveBeenCalled();
  });
});

describe("urlQuerySync — hydrate gating", () => {
  it("filters: false leaves state.filters untouched on applyUrlQuery", async () => {
    const { state } = startTableState({
      columns: [mockColumn("status")],
      queryOnMount: false,
      urlQuerySync: { filters: false },
    });
    await nextTick();

    state.applyUrlQuery("status=active");
    await nextTick();
    await nextTick();

    expect(state.filters.value).toEqual({});
  });

  it("sorters: false leaves state.sorters untouched on applyUrlQuery", async () => {
    const { state } = startTableState({
      columns: [mockColumn("createdAt")],
      queryOnMount: false,
      urlQuerySync: { sorters: false },
    });
    await nextTick();

    state.applyUrlQuery("$sort=-createdAt");
    await nextTick();
    await nextTick();

    expect(state.sorters.value).toEqual([]);
  });

  it("search: false leaves state.searchTerm at empty on applyUrlQuery", async () => {
    const { state } = startTableState({
      columns: [mockColumn("name")],
      queryOnMount: false,
      urlQuerySync: { search: false },
    });
    await nextTick();

    state.applyUrlQuery("$search=foo");
    await nextTick();
    await nextTick();

    expect(state.searchTerm.value).toBe("");
  });

  it("pagination: false leaves state.pagination at default on applyUrlQuery", async () => {
    const { state } = startTableState({
      columns: [mockColumn("status")],
      queryOnMount: false,
      limit: 50,
      urlQuerySync: { pagination: false },
    });
    await nextTick();

    state.applyUrlQuery("status=active&$skip=100");
    await nextTick();
    await nextTick();

    expect(state.pagination.value.page).toBe(1);
    // Filter still hydrated — only pagination was gated.
    expect(state.filters.value).toEqual({
      status: [{ type: "eq", value: ["active"] }],
    });
  });

  it("filters: ['status'] preserves non-allowlist filter state on hydrate", async () => {
    const { state } = startTableState({
      columns: [mockColumn("status"), mockColumn("name")],
      queryOnMount: false,
      urlQuerySync: { filters: ["status"] },
    });
    await nextTick();

    // Consumer programmatically set a non-allowlist filter.
    state.setFieldFilter("name", [{ type: "contains", value: ["foo"] }]);
    await nextTick();

    state.applyUrlQuery("status=active");
    await nextTick();
    await nextTick();

    // status replaced from URL; name preserved (private to consumer).
    expect(state.filters.value.status).toEqual([{ type: "eq", value: ["active"] }]);
    expect(state.filters.value.name).toEqual([{ type: "contains", value: ["foo"] }]);
  });

  it("sorters: ['createdAt'] replaces allowlist sorter; preserves non-allowlist", async () => {
    const { state } = startTableState({
      columns: [mockColumn("createdAt"), mockColumn("name")],
      queryOnMount: false,
      urlQuerySync: { sorters: ["createdAt"] },
    });
    await nextTick();

    state.sorters.value = [
      { field: "name", direction: "asc" },
      { field: "createdAt", direction: "desc" },
    ];
    await nextTick();

    state.applyUrlQuery("$sort=createdAt");
    await nextTick();
    await nextTick();

    expect(state.sorters.value).toEqual([
      { field: "name", direction: "asc" },
      { field: "createdAt", direction: "asc" },
    ]);
  });
});

describe("urlQuerySync — echo guard symmetry (no spurious refetch)", () => {
  // The encoder + decoder must use the same `sync` config so the canonical
  // re-serialization in `applyUrlQuery` matches `lastEmittedUrl` and the echo
  // is dropped. Mirrors the existing cross-encoder echo test pattern.

  it("sorters: false — feeding back emitted URL doesn't refetch", async () => {
    const onUrlQueryChange = vi.fn();
    const { state, pagesFn } = startTableState({
      columns: [mockColumn("createdAt"), mockColumn("status")],
      queryOnMount: false,
      onUrlQueryChange,
      urlQuerySync: { sorters: false },
    });
    await nextTick();

    state.sorters.value = [{ field: "createdAt", direction: "desc" }];
    state.setFieldFilter("status", [{ type: "eq", value: ["active"] }]);
    await nextTick();
    expect(onUrlQueryChange).toHaveBeenLastCalledWith("status=active&$snapshot");
    pagesFn.mockClear();

    // Feed the emitted URL back (simulating a vue-router echo).
    state.applyUrlQuery("status=active");
    await nextTick();
    await nextTick();

    expect(pagesFn).not.toHaveBeenCalled();
  });

  it("filters: ['status'] — feeding back emitted URL doesn't refetch", async () => {
    const onUrlQueryChange = vi.fn();
    const { state, pagesFn } = startTableState({
      columns: [mockColumn("status"), mockColumn("name")],
      queryOnMount: false,
      onUrlQueryChange,
      urlQuerySync: { filters: ["status"] },
    });
    await nextTick();

    state.setFieldFilter("status", [{ type: "eq", value: ["active"] }]);
    state.setFieldFilter("name", [{ type: "contains", value: ["bar"] }]);
    await nextTick();

    const emitted = onUrlQueryChange.mock.calls.at(-1)?.[0];
    expect(emitted).toBe("status=active&$snapshot");
    pagesFn.mockClear();

    state.applyUrlQuery(emitted as string);
    await nextTick();
    await nextTick();

    expect(pagesFn).not.toHaveBeenCalled();
  });

  it("pagination: false — feeding back emitted URL doesn't refetch", async () => {
    const onUrlQueryChange = vi.fn();
    const { state, pagesFn } = startTableState({
      columns: [mockColumn("status")],
      queryOnMount: false,
      onUrlQueryChange,
      limit: 50,
      urlQuerySync: { pagination: false },
    });
    await nextTick();

    state.setFieldFilter("status", [{ type: "eq", value: ["active"] }]);
    state.pagination.value = { page: 3, itemsPerPage: 50 };
    await nextTick();
    await nextTick();

    const emitted = onUrlQueryChange.mock.calls.at(-1)?.[0];
    expect(emitted).toBe("status=active&$snapshot");
    pagesFn.mockClear();

    state.applyUrlQuery(emitted as string);
    await nextTick();
    await nextTick();

    expect(pagesFn).not.toHaveBeenCalled();
  });
});

describe("applyUrlQuery — merge vs replace (history restoration)", () => {
  // The bug this pins: one `applyUrlQuery` served both mount-time deep-link
  // hydration and back/forward navigation, always merging per field. Merging is
  // right for the first (the URL overlays a preset baseline) and wrong for the
  // second (the URL is a full snapshot), so pressing Back never undid a filter
  // or sorter the user had just added — it stayed in state and in the query.

  it("replace clears a filter the URL omits (Back undoes an added filter)", async () => {
    const { state } = startTableState({
      columns: [mockColumn("status"), mockColumn("customer")],
      queryOnMount: false,
    });
    await nextTick();

    // User is filtered on status, then adds customer — the state Back must undo.
    state.filters.value = {
      status: [{ type: "eq", value: ["active"] }],
      customer: [{ type: "eq", value: ["5"] }],
    };
    await nextTick();

    state.applyUrlQuery("status=active", { mode: "replace" });
    await nextTick();

    expect(state.filters.value).toEqual({ status: [{ type: "eq", value: ["active"] }] });
  });

  it("merge (default) keeps a filter the URL omits — preset baseline survives", async () => {
    const { state } = startTableState({
      columns: [mockColumn("status"), mockColumn("customer")],
      queryOnMount: false,
    });
    await nextTick();

    state.filters.value = {
      status: [{ type: "eq", value: ["active"] }],
      customer: [{ type: "eq", value: ["5"] }],
    };
    await nextTick();

    state.applyUrlQuery("status=shipped");
    await nextTick();

    expect(state.filters.value).toEqual({
      status: [{ type: "eq", value: ["shipped"] }],
      customer: [{ type: "eq", value: ["5"] }],
    });
  });

  it("replace clears a sorter the URL omits and takes the URL's ordering", async () => {
    const { state } = startTableState({
      columns: [mockColumn("name"), mockColumn("createdAt")],
      queryOnMount: false,
    });
    await nextTick();

    state.sorters.value = [
      { field: "name", direction: "asc" },
      { field: "createdAt", direction: "desc" },
    ];
    await nextTick();

    state.applyUrlQuery("$sort=-createdAt", { mode: "replace" });
    await nextTick();

    expect(state.sorters.value).toEqual([{ field: "createdAt", direction: "desc" }]);
  });

  it("replace with an empty query clears every synced aspect", async () => {
    const onUrlQueryChange = vi.fn();
    const { state } = startTableState({
      columns: [mockColumn("status"), mockColumn("createdAt")],
      queryOnMount: false,
      limit: 50,
      onUrlQueryChange,
    });
    await nextTick();

    state.setFieldFilter("status", [{ type: "eq", value: ["active"] }]);
    state.sorters.value = [{ field: "createdAt", direction: "desc" }];
    state.searchTerm.value = "foo";
    state.pagination.value = { page: 3, itemsPerPage: 50 };
    await nextTick();
    await nextTick();
    // The URL the user is at — also what the echo guard now holds, so the
    // empty query below is a real navigation and not a self-echo.
    expect(onUrlQueryChange).toHaveBeenCalled();

    // Back to the pristine view: the bridge emits "" for default state, so ""
    // arriving after mount means "clear", not "no opinion".
    state.applyUrlQuery("", { mode: "replace" });
    await nextTick();

    expect(state.filters.value).toEqual({});
    expect(state.sorters.value).toEqual([]);
    expect(state.searchTerm.value).toBe("");
    expect(state.pagination.value.page).toBe(1);
  });

  it("replace leaves non-allowlisted filters alone (a private filter is not URL-clearable)", async () => {
    const onUrlQueryChange = vi.fn();
    const { state } = startTableState({
      columns: [mockColumn("status"), mockColumn("customer")],
      queryOnMount: false,
      urlQuerySync: { filters: ["status"] },
      onUrlQueryChange,
    });
    await nextTick();

    state.setFieldFilter("status", [{ type: "eq", value: ["active"] }]);
    state.setFieldFilter("customer", [{ type: "eq", value: ["5"] }]);
    await nextTick();
    await nextTick();
    // Only the allowlisted field round-trips.
    expect(onUrlQueryChange).toHaveBeenLastCalledWith("status=active&$snapshot");

    // `customer` never round-trips through the URL, so an omitting URL says
    // nothing about it — clearing it would lose state the user cannot restore.
    state.applyUrlQuery("", { mode: "replace" });
    await nextTick();

    expect(state.filters.value).toEqual({ customer: [{ type: "eq", value: ["5"] }] });
  });

  it("replace leaves non-allowlisted sorters alone", async () => {
    const onUrlQueryChange = vi.fn();
    const { state } = startTableState({
      columns: [mockColumn("name"), mockColumn("createdAt")],
      queryOnMount: false,
      urlQuerySync: { sorters: ["createdAt"] },
      onUrlQueryChange,
    });
    await nextTick();

    state.sorters.value = [
      { field: "name", direction: "asc" },
      { field: "createdAt", direction: "desc" },
    ];
    await nextTick();
    await nextTick();
    expect(onUrlQueryChange).toHaveBeenLastCalledWith("$sort=-createdAt&$snapshot");

    state.applyUrlQuery("", { mode: "replace" });
    await nextTick();

    expect(state.sorters.value).toEqual([{ field: "name", direction: "asc" }]);
  });

  it("replace honours filters: false / sorters: false (nothing synced, nothing cleared)", async () => {
    const onUrlQueryChange = vi.fn();
    const { state } = startTableState({
      columns: [mockColumn("status"), mockColumn("createdAt")],
      queryOnMount: false,
      urlQuerySync: { filters: false, sorters: false },
      onUrlQueryChange,
    });
    await nextTick();

    state.setFieldFilter("status", [{ type: "eq", value: ["active"] }]);
    state.sorters.value = [{ field: "createdAt", direction: "desc" }];
    state.searchTerm.value = "foo";
    await nextTick();
    await nextTick();
    // Search is the only synced aspect here, so it is what primes the guard.
    // Neither filters nor sorters sync, so no `$snapshot` marker either.
    expect(onUrlQueryChange).toHaveBeenLastCalledWith("$search=foo");

    state.applyUrlQuery("", { mode: "replace" });
    await nextTick();

    expect(state.filters.value).toEqual({ status: [{ type: "eq", value: ["active"] }] });
    expect(state.sorters.value).toEqual([{ field: "createdAt", direction: "desc" }]);
  });

  it("replace re-fetches with the narrowed filter set", async () => {
    const { state, pagesFn } = startTableState({
      columns: [mockColumn("status"), mockColumn("customer")],
      queryOnMount: true,
    });
    await nextTick();
    await nextTick();

    state.filters.value = {
      status: [{ type: "eq", value: ["active"] }],
      customer: [{ type: "eq", value: ["5"] }],
    };
    await new Promise((resolve) => setTimeout(resolve, 600));
    pagesFn.mockClear();

    state.applyUrlQuery("status=active", { mode: "replace" });
    await new Promise((resolve) => setTimeout(resolve, 600));

    expect(pagesFn).toHaveBeenCalled();
    const [query] = pagesFn.mock.calls.at(-1) as [{ filter?: unknown }];
    expect(query.filter).toEqual({ status: "active" });
  });
});

describe("applyUrlQuery — residual filter conditions", () => {
  it("never carries a condition on a client-owned column; reports it instead", async () => {
    const { state } = startTableState({
      columns: [mockColumn("status"), mockColumn("name")],
      displayColumns: [{ key: "badge", label: "Badge" }],
      queryOnMount: false,
      onUrlQueryChange: () => {},
    });
    await nextTick();
    // No `onUnsupportedFilter` wired → the report is the dev-mode warning.
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      state.applyUrlQuery("(status=a^badge=x)&(status=b^name=y)&$snapshot");
      await nextTick();
      expect(state.residualFilters.value).toEqual([{ $or: [{ status: "b" }, { name: "y" }] }]);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0][0])).toContain("badge");
    } finally {
      warn.mockRestore();
    }
  });
});

describe("applyUrlQuery — hand-written links", () => {
  it("applies `status=in-progress` (a hyphenated value)", async () => {
    const { state } = startTableState({
      columns: [mockColumn("status"), mockColumn("name")],
      queryOnMount: false,
      onUrlQueryChange: () => {},
    });
    await nextTick();
    state.applyUrlQuery("status=in-progress");
    await nextTick();
    expect(state.filters.value).toEqual({ status: [{ type: "eq", value: ["in-progress"] }] });
  });

  it("reports a segment that does not parse and keeps the rest of the link", async () => {
    const { state } = startTableState({
      columns: [mockColumn("status"), mockColumn("name")],
      queryOnMount: false,
      onUrlQueryChange: () => {},
    });
    await nextTick();
    // No `onUnsupportedFilter` wired → the report is the dev-mode warning.
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      state.applyUrlQuery("status=in-progress&name>>2");
      await nextTick();
      expect(state.filters.value).toEqual({ status: [{ type: "eq", value: ["in-progress"] }] });
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0][0])).toContain("URL filter left out (syntax): name>>2");
    } finally {
      warn.mockRestore();
    }
  });
});
