// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { defineComponent, h, shallowRef, type Ref } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import {
  createMemoryHistory,
  createRouter,
  RouterView,
  useRoute,
  useRouter,
  type LocationQuery,
  type Router,
  type RouterOptions,
} from "vue-router";
import type { Client } from "@atscript/db-client";
import AsTableRoot from "../components/as-table-root.vue";
import { clearTableCache } from "../composables/use-table";
import { useTableUrlQuery, type UseTableUrlQueryOptions } from "../composables/use-table-url-query";
import type { ReactiveTableState } from "../types";
import { createMockClient, createMockMeta } from "./helpers";

afterEach(() => {
  clearTableCache();
  document.body.innerHTML = "";
});

/** Above the time a new filter waits for the next one. */
const FILTER_DEBOUNCE_MS = 500;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const settled = () => wait(FILTER_DEBOUNCE_MS + 60);

const spelledByBrowser: Pick<RouterOptions, "parseQuery" | "stringifyQuery"> = {
  parseQuery: (search) => Object.fromEntries(new URLSearchParams(search)) as LocationQuery,
  stringifyQuery: (query = {}) =>
    new URLSearchParams(
      Object.keys(query).map((key) => [key, (query[key] as string | null) ?? ""]),
    ).toString(),
};

/** A page with one table per prefix, all in the address of one router. */
async function openPage(
  prefixes: (string | undefined)[],
  {
    url = "/",
    ms = 0,
    options = {} as Partial<RouterOptions>,
    bridge = {} as UseTableUrlQueryOptions,
    props: tableProps = {} as Record<string, unknown>,
  } = {},
) {
  const asked: unknown[] = [];
  const Table = defineComponent({
    props: { prefix: String },
    setup(props) {
      const options: UseTableUrlQueryOptions = { prefix: props.prefix, ...bridge };
      const urlQuery = useTableUrlQuery(useRoute(), useRouter(), options);
      return () => tableOf(urlQuery, tableProps, asked);
    },
  });
  const Page = defineComponent(() => () => prefixes.map((prefix) => h(Table, { prefix })));
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/", component: Page }],
    ...options,
  });
  await router.push(url);
  if (ms) router.beforeEach(() => wait(ms).then(() => true));
  const wrapper = mount(RouterView, { global: { plugins: [router] } });
  await flushPromises();
  await flushPromises();
  return { router, tables: statesOf(wrapper), asked };
}

/** `asked`: the filter and the page of each request. */
function tableOf(urlQuery: Ref<string>, props = {}, asked: unknown[] = []) {
  const { client, pagesFn } = createMockClient({
    meta: createMockMeta(["id", "status", "customer"]),
    data: [],
    count: 100,
  });
  pagesFn.mockImplementation(async (query: { filter?: unknown }, page: number, size: number) => {
    asked.push([query.filter, page]);
    return { data: [], count: 100, page, itemsPerPage: size, pages: 100 / size };
  });
  return h(
    AsTableRoot as unknown as Parameters<typeof h>[0],
    {
      url: "/orders",
      clientFactory: () => client as Client,
      ...props,
      urlQuery: urlQuery.value,
      "onUpdate:urlQuery": (next: string) => (urlQuery.value = next),
    },
    { default: () => [] },
  );
}

const statesOf = (wrapper: ReturnType<typeof mount>) =>
  wrapper
    .findAllComponents(AsTableRoot as never)
    .map((root) => (root as unknown as { vm: { state: ReactiveTableState } }).vm.state);

const queryOf = (router: Router) => router.currentRoute.value.query;

async function type(state: ReactiveTableState, text: string) {
  for (const letter of text) {
    state.searchTerm.value += letter;
    await wait(10);
  }
}

describe("two tables in one address", () => {
  it.each([0, 40])("both changes of one handler stay, with a guard of %i ms", async (ms) => {
    const { router, tables } = await openPage(["a", "b"], { ms, url: "/?tab=1" });
    tables[0].searchTerm.value = "one";
    tables[1].searchTerm.value = "two";
    await wait(ms * 2 + 40);
    expect(queryOf(router)).toMatchObject({ tab: "1", "a.$search": "one", "b.$search": "two" });
    expect(tables.map((t) => t.searchTerm.value)).toEqual(["one", "two"]);
  });

  it("neither undoes what is typed in the other while the router is on its way", async () => {
    const { router, tables } = await openPage(["a", "b"], { ms: 40 });
    for (const letter of "abcdef") {
      tables[0].searchTerm.value += letter;
      await wait(8);
      tables[1].searchTerm.value += letter;
      await wait(8);
    }
    await wait(120);
    expect(queryOf(router)).toMatchObject({ "a.$search": "abcdef", "b.$search": "abcdef" });
    expect(tables.map((t) => t.searchTerm.value)).toEqual(["abcdef", "abcdef"]);
  });

  it("a change the router refused is not written with the next one", async () => {
    const { router, tables } = await openPage(["a", "b"]);
    const allow = router.beforeEach((to) => !("a.$search" in to.query));
    tables[0].searchTerm.value = "no";
    await wait(20);
    expect(queryOf(router)).toEqual({});
    tables[1].searchTerm.value = "two";
    await wait(20);
    expect(queryOf(router)).toMatchObject({ "b.$search": "two" });
    expect(queryOf(router)).not.toHaveProperty("a.$search");
    allow();
  });
});

describe("a router or an app that spells the address its own way", () => {
  it.each([0, 40])("does not undo what is typed, with a guard of %i ms", async (ms) => {
    const { tables } = await openPage([undefined], { ms, options: spelledByBrowser });
    await type(tables[0], "Item 1&2 é+3");
    await wait(ms * 2 + 40);
    expect(tables[0].searchTerm.value).toBe("Item 1&2 é+3");
  });

  /** The query in a ref of the app, spelled by `URLSearchParams` and set `ms` later. */
  async function openWithRef(first = "", ms = 0) {
    const query = shallowRef(first);
    const model = {
      get value() {
        return query.value;
      },
      set value(next: string) {
        const text = new URLSearchParams(next).toString();
        if (ms) setTimeout(() => (query.value = text), ms);
        else query.value = text;
      },
    } as Ref<string>;
    const wrapper = mount({ render: () => tableOf(model) });
    await flushPromises();
    await flushPromises();
    return { query, table: statesOf(wrapper)[0] };
  }

  it.each([0, 40])("nor with the query in a ref that is set %i ms later", async (ms) => {
    const { table } = await openWithRef("", ms);
    await type(table, "Item 123");
    await wait(ms * 2 + 40);
    expect(table.searchTerm.value).toBe("Item 123");
  });

  it("reads such a query at the start, and goes back to one", async () => {
    const first = "%24search=Item+1%2B2&%24snapshot=";
    const { query, table } = await openWithRef(first);
    expect(table.searchTerm.value).toBe("Item 1+2");
    table.searchTerm.value = "other";
    await flushPromises();
    expect(query.value).toBe("%24search=other&%24snapshot=");
    query.value = first;
    await flushPromises();
    expect(table.searchTerm.value).toBe("Item 1+2");
  });
});

describe("a filter of the address that is a plain `field=value`", () => {
  const SORTED = { sorters: [{ field: "id", direction: "asc" }] };

  it.each(["?tab=2&status=open", "?tab=2&status=open&$snapshot", "?status=open&tab=2&$sort=id"])(
    "stays cleared once it is cleared: %s",
    async (search) => {
      const { router, tables, asked } = await openPage([undefined], {
        url: `/${search}`,
        props: SORTED,
      });
      expect(asked).toEqual([[{ status: "open" }, 1]]);
      tables[0].resetFilters();
      await settled();
      expect(tables[0].filters.value).toEqual({});
      expect(asked.slice(1)).toEqual([[undefined, 1]]);
      expect(queryOf(router)).toEqual({
        tab: "2",
        ...(search.includes("$snapshot") ? {} : { $sort: "id" }),
        $snapshot: null,
      });
      // A link brings it back, and another filter takes its place.
      await router.push("/?status=open");
      await settled();
      expect(asked.slice(2)).toEqual([[{ status: "open" }, 1]]);
      tables[0].setFieldFilter("customer", [{ type: "eq", value: ["7"] }]);
      tables[0].removeFieldFilter("status");
      await settled();
      expect(asked.slice(3)).toEqual([[{ customer: "7" }, 1]]);
      expect(queryOf(router)).not.toHaveProperty("status");
    },
  );

  it.each([
    ["`preserveKeys` says so", { bridge: { preserveKeys: ["status"] } }],
    ["no filter is in the address", { props: { urlQuerySync: { filters: false } } }],
    ["this filter is not in the address", { props: { urlQuerySync: { filters: ["customer"] } } }],
  ])("is the page's own when %s, and a change asks once", async (_, given) => {
    const { router, tables, asked } = await openPage([undefined], {
      url: "/?status=open&tab=2",
      ...given,
    });
    expect(asked).toEqual([[undefined, 1]]);
    tables[0].pagination.value = { page: 2, itemsPerPage: 50 };
    await settled();
    expect(asked.slice(1)).toEqual([[undefined, 2]]);
    tables[0].sorters.value = [{ field: "id", direction: "desc" }];
    await settled();
    expect(asked.slice(2)).toEqual([[undefined, 2]]);
    expect(queryOf(router)).toMatchObject({ status: "open", tab: "2", $sort: "-id" });
  });
});

// WHY: Vue Router drops the part behind `#` from an address that is changed without it.
it.each(["replace", "push"] as const)("the `#…` of the address stays: %s", async (mode) => {
  const { router, tables } = await openPage([undefined], {
    url: "/?tab=1#notes",
    bridge: { mode },
  });
  tables[0].searchTerm.value = "one";
  await settled();
  expect(router.currentRoute.value.fullPath).toBe("/?tab=1&$search=one&$snapshot#notes");
  tables[0].searchTerm.value = "";
  await settled();
  expect(router.currentRoute.value.hash).toBe("#notes");
  // The page itself takes it away, and it does not come back.
  await router.push({ query: { tab: "2" } });
  tables[0].searchTerm.value = "two";
  await settled();
  expect(router.currentRoute.value.hash).toBe("");
});

// WHY: a link to a part of the page must leave the table alone.
it("another `#…` alone neither writes the address nor asks for rows", async () => {
  const { router, tables, asked } = await openPage([undefined], { url: "/?tab=1" });
  tables[0].searchTerm.value = "one";
  await settled();
  const before = asked.length;
  const seen: string[] = [];
  router.afterEach((to) => void seen.push(to.fullPath));
  await router.push({ query: queryOf(router), hash: "#notes" });
  await router.push({ query: queryOf(router), hash: "#more" });
  await settled();
  expect(seen).toEqual(["#notes", "#more"].map((hash) => `/?tab=1&$search=one&$snapshot${hash}`));
  expect(asked).toHaveLength(before);
  expect(tables[0].searchTerm.value).toBe("one");
});
