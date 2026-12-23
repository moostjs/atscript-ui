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

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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
  { url = "/", ms = 0, options = {} as Partial<RouterOptions> } = {},
) {
  const Table = defineComponent({
    props: { prefix: String },
    setup(props) {
      const options: UseTableUrlQueryOptions = { prefix: props.prefix };
      const urlQuery = useTableUrlQuery(useRoute(), useRouter(), options);
      return () => tableOf(urlQuery);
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
  return { router, tables: statesOf(wrapper) };
}

function tableOf(urlQuery: Ref<string>) {
  const { client } = createMockClient({
    meta: createMockMeta(["id", "status", "customer"]),
    data: [],
  });
  return h(
    AsTableRoot as unknown as Parameters<typeof h>[0],
    {
      url: "/orders",
      clientFactory: () => client as Client,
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
