import { describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { createUrlQuerySync } from "./url-query-sync";
import { mockColumn, startTableStateDeferred } from "../__tests__/table-helpers";

function setup(url: string | undefined) {
  const urlQuery = ref(url);
  const ready = ref(false);
  const table = startTableStateDeferred({
    columns: [mockColumn("status"), mockColumn("name")],
    urlQueryReady: ready,
    onUrlQueryChange: (query) => (urlQuery.value = query),
  });
  const apply = vi.spyOn(table.state, "applyUrlQuery");
  return {
    ...table,
    urlQuery,
    ready,
    apply,
    sync: createUrlQuerySync(table.state, urlQuery, ready),
  };
}

const settle = async () => {
  await nextTick();
  await nextTick();
};

describe("createUrlQuerySync", () => {
  it("reads nothing before its start, nor before the definition is there", async () => {
    const { sync, init, apply, ready } = setup("status=active");
    init();
    await settle();
    expect(apply).not.toHaveBeenCalled();
    expect(ready.value).toBe(false);
    sync.start();
    expect(apply.mock.calls).toEqual([["status=active"]]);
    expect(ready.value).toBe(true);
  });

  it("opens the first query, which carries the URL's filter", async () => {
    const { sync, init, pagesFn } = setup("status=active");
    sync.start();
    await settle();
    expect(pagesFn).not.toHaveBeenCalled();
    init();
    await settle();
    expect(pagesFn).toHaveBeenCalledTimes(1);
    expect(pagesFn.mock.calls[0]![0].filter).toEqual({ status: "active" });
  });

  it("does not read back what the table wrote", async () => {
    const { sync, init, state, urlQuery, pagesFn } = setup("");
    sync.start();
    init();
    await settle();
    pagesFn.mockClear();
    state.sorters.value = [{ field: "name", direction: "desc" }];
    await settle();
    expect(urlQuery.value).toContain("$sort=-name");
    await settle();
    expect(state.sorters.value).toEqual([{ field: "name", direction: "desc" }]);
    expect(pagesFn).toHaveBeenCalledTimes(1);
  });

  it("a key of the page itself in the address changes nothing for the table", async () => {
    const { sync, init, state, urlQuery, pagesFn, apply } = setup("utm=1");
    sync.start();
    init();
    await settle();
    expect(pagesFn).toHaveBeenCalledTimes(1);
    pagesFn.mockClear();
    state.filters.value = { status: [{ type: "eq", value: ["active"] }] };
    await settle();
    // The address as the page has it: with its own key, which the table did not write.
    urlQuery.value = `utm=1&${urlQuery.value}`;
    await settle();
    expect(apply).toHaveBeenCalledWith("utm=1&status=active&$snapshot");
    // Debounced: read as another address, it would be asked for at once, and then again.
    expect(pagesFn).not.toHaveBeenCalled();
    urlQuery.value = "utm=1";
    await settle();
    expect(state.filters.value).toEqual({});
  });

  it("follows Back and Forward", async () => {
    const { sync, init, state, urlQuery } = setup("status=active&$snapshot");
    sync.start();
    init();
    await settle();
    urlQuery.value = "status=closed&$snapshot";
    await settle();
    expect(state.filters.value.status?.[0]?.value).toEqual(["closed"]);
    urlQuery.value = undefined;
    await settle();
    expect(state.filters.value).toEqual({});
  });

  it("a stop and start again reads the same URL once, and what changed meanwhile", async () => {
    const { sync, init, apply, urlQuery } = setup("status=active");
    init();
    sync.start()();
    const stop = sync.start();
    expect(apply).toHaveBeenCalledTimes(1);
    stop();
    urlQuery.value = "status=closed";
    await settle();
    expect(apply).toHaveBeenCalledTimes(1);
    sync.start();
    expect(apply).toHaveBeenLastCalledWith("status=closed");
  });

  it("does not read a query the app hands back late", async () => {
    const { init, apply, state, urlQuery, ready } = setup("");
    init();
    const sync = createUrlQuerySync(state, urlQuery, ready, (query) => query === "status=old");
    sync.start();
    apply.mockClear();
    urlQuery.value = "status=old";
    await settle();
    expect(apply).not.toHaveBeenCalled();
    urlQuery.value = "status=new";
    await settle();
    expect(apply.mock.calls).toEqual([["status=new"]]);
  });

  it("leaves a filter out that an address is too short for, and Back brings it again", async () => {
    const { sync, init, state, urlQuery } = setup("");
    sync.start();
    init();
    await settle();
    const names = Array.from({ length: 900 }, (_, i) => ({
      type: "eq" as const,
      value: [`name-${i}`],
    }));
    state.filters.value = { status: [{ type: "eq", value: ["active"] }], name: names };
    await settle();
    expect(urlQuery.value).toBe("status=active&$snapshot");
    expect(state.urlLeftOut.value).toEqual(["name"]);
    expect(state.filters.value.name).toHaveLength(900);
    const long = urlQuery.value;

    state.filters.value = { status: [{ type: "eq", value: ["closed"] }] };
    await settle();
    expect(state.urlLeftOut.value).toEqual([]);
    urlQuery.value = long;
    await settle();
    expect(state.filters.value.name).toEqual(names);
    expect(state.filters.value.status).toEqual([{ type: "eq", value: ["active"] }]);
    expect(state.urlLeftOut.value).toEqual(["name"]);
  });
});
