// @vitest-environment node
import { getUiTexts, type ClientFactory } from "@atscript/ui";
import { expect, it, vi } from "vitest";
import { computed, createSSRApp, nextTick, ref, type WatchSource } from "vue";
import { renderToString } from "vue/server-renderer";
import { createMockClient, createMockMeta } from "./__tests__/table-helpers";
import { createTable } from "./table/create-table";
import type { QuerySelection } from "./table/types";
import { createWatcher } from "./units";

const renderSetup = (setup: () => void) =>
  renderToString(createSSRApp({ setup: () => (setup(), () => "") }));

// WHY: a server render caches no computed past a change, so a computed that builds a new array was
// another value at the start than at the creation: its watcher handled a change nobody made.
it.each<[string, (list: WatchSource<number[]>, seen: () => void) => { start: () => () => void }]>([
  ["one source", (list, seen) => createWatcher(list, seen)],
  ["several", (list, seen) => createWatcher([() => 1, list], seen)],
  ["sync", (list, seen) => createWatcher(list, seen, { flush: "sync" })],
])("a watcher does nothing in a server render: %s", async (_, create) => {
  const handler = vi.fn();
  await renderSetup(() => {
    const other = ref(0);
    const watcher = create(
      computed(() => [other.value]),
      handler,
    );
    other.value++;
    watcher.start()();
  });
  expect(handler).not.toHaveBeenCalled();
});

it("outside a server render it handles what changed before the start, and then", async () => {
  const handler = vi.fn();
  const count = ref(0);
  const watcher = createWatcher(count, handler);
  count.value = 1;
  const stop = watcher.start();
  expect(handler.mock.calls).toEqual([[1, 0]]);
  count.value = 2;
  await nextTick();
  expect(handler).toHaveBeenLastCalledWith(2, 1);
  stop();
  count.value = 3;
  await nextTick();
  expect(handler).toHaveBeenCalledTimes(2);
});

it("a server render keeps the query selection a table is given", async () => {
  const { client } = createMockClient({ meta: createMockMeta(["id"]), data: [] });
  Object.assign(client, { query: async () => [] });
  const held: QuerySelection = { query: {}, signature: "", total: 3, excluded: [] };
  const querySelection = ref<QuerySelection | null>(held);
  await renderSetup(() => {
    const rows = ref<unknown[]>([1]);
    const table = createTable(
      "/db/items",
      {
        clientFactory: (() => client) as unknown as ClientFactory,
        preset: { url: "/db/presets", tableKey: "items" },
        selectedRows: computed({ get: () => [...rows.value], set: (v) => (rows.value = v) }),
        querySelection,
      },
      { texts: getUiTexts(), presetsApp: "app" },
    );
    table.start();
  });
  expect(querySelection.value).toEqual(held);
});
