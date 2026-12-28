# The state: read, change, refresh

`<AsTableRoot>` holds everything a table knows. A component inside it reads and changes that state.

Vue: `useTableContext().state` has refs.

```vue
<!-- src/QuickViews.vue -->
<script setup lang="ts">
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();

function showOpen() {
  state.setFieldFilter("status", [{ type: "eq", value: ["open"] }]);
  state.sorters.value = [{ field: "due", direction: "asc" }];
}
</script>

<template>
  <button type="button" @click="showOpen">Open, the oldest first</button>
  <button type="button" @click="state.resetFilters()">All</button>
  <span>{{ state.totalCount.value }} orders</span>
</template>
```

The slot of the root has the same without `.value`, functions too: `<AsTableRoot v-slot="{ totalCount, setFieldFilter }">`. It also has `state` itself.

React: the handle of `useTableContext()` acts, `useTableState(select)` shows.

```tsx
// src/quick-views.tsx
import { useTableContext, useTableState } from "@atscript/react-table";

export function QuickViews() {
  const table = useTableContext();
  const total = useTableState((state) => state.totalCount);
  const showOpen = () =>
    table.set({
      filters: { status: [{ type: "eq", value: ["open"] }] },
      sorters: [{ field: "due", direction: "asc" }],
    });
  return (
    <>
      <button type="button" onClick={showOpen}>
        Open, the oldest first
      </button>
      <button type="button" onClick={() => table.resetFilters()}>
        All
      </button>
      <span>{total} orders</span>
    </>
  );
}
```

## What it holds

**To write** (Vue `state.x.value = …`, React `table.set({ x: … })`, always a new array or object): `filters` (`{ status: [{ type: "eq", value: ["open"] }] }`), `filterFields`, `residualFilters`, `sorters` (the first is the most important), `grouping` ([totals.md](totals.md)), `searchTerm`, `ignoreSortersWhenSearched`, `pagination` (`{ page: 1, itemsPerPage: 25 }`), `columnNames` (visible, in order), `columnWidths` (`{ due: { w: "160px", d: "160px" } }`: now, default), `selectedRows`, `querySelection`, `configDialogOpen`.

**To read:**

| State                                                                  |                                                                                                                                                           |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `results`, `renderedResults`                                           | the loaded rows; the second in the order shown, also when a column is sorted in the browser                                                               |
| `totalCount`, `totalCountKnown`, `loadedCount`                         | matching rows. While `totalCountKnown` is `false` there are at least so many: show "100+"                                                                 |
| `loading`                                                              | nothing can be said yet: show "loading", not "no rows"                                                                                                    |
| `querying`, `mustRefresh`                                              | rows are on their way; the rows shown no longer fit the filters (pale them)                                                                               |
| `queryError`, `metadataError`, `lastError`                             | why there are no rows; why there are no columns; `{ error, kind }` of the last failure, stays after a success                                             |
| `tableDef`, `allColumns`, `columns`, `sortableColumns`                 | what `/meta` said (`null` until then), all, visible, sortable columns                                                                                     |
| `selectedCount`, `selection`, `selectedRowObjects`                     | [selection.md](selection.md#from-your-code)                                                                                                               |
| `actions`, `preset`                                                    | [actions.md](actions.md#a-button-of-your-own), [presets.md](presets.md#a-menu-of-your-own)                                                                |
| `cellText(row, column)`, `cellItems(row, column)`                      | the text our cells show; one text for each value of a list                                                                                                |
| `cellStatus(row, column)`                                              | `{ status, text }` of the [status](customization.md#the-status-of-cells-and-rows) of a cell, or `undefined`. React: the hook `useCellStatus(row, column)` |
| `isPkSelected(key)`, `isRowSelectable(row, index)`, `selectAllState()` | in React call them inside `select`                                                                                                                        |

A `ColumnDef` has `path`, `label`, `type`, `valueKind`, `sortable`, `filterable`, `nullable`, `options` (`{ key, label, value }[]`), `valueHelpInfo`, `width`.

**Functions** (Vue `state.…`, React `table.…`):

| Function                                                                                        |                                                                                       |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `setFieldFilter(path, conditions)`, `removeFieldFilter(path)`, `resetFilters()`                 | conditions; an empty list removes. The inputs stay                                    |
| `addFilterField(path)`, `removeFilterField(path)`                                               | shows, hides an input. The condition stays                                            |
| `setResidualFilters(list)`, `removeResidualFilter(index)`                                       | [conditions no field can hold](filtering.md#conditions-no-field-can-hold)             |
| `setColumnWidth(path, "160px")`, `resetColumnWidth(path)`                                       |                                                                                       |
| `showConfigDialog("columns" \| "filters" \| "sorters" \| "groups")`, `openFilterDialog(column)` | our dialogs; a second argument names the tabs                                         |
| `prompt(message, { confirmButton, cancelButton, scope })`                                       | asks the user in the dialog of the table: `Promise<boolean>`. `scope: "error"` is red |
| `query(options)`, `queryImmediate(options)`                                                     | below                                                                                 |
| `buildQuery()`, `fetchPage(query, page, size)`                                                  | the query the table would send; any page of it, without a change of the table         |
| `applyUrlQuery(text, { mode })`                                                                 | applies a link: [url.md](url.md#write-a-link)                                         |

## From outside of the table

Vue: a template ref.

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { computed, useTemplateRef } from "vue";
import { AsTable, AsTableRoot } from "@atscript/vue-table";

const root = useTemplateRef<InstanceType<typeof AsTableRoot>>("root");
const total = computed(() => root.value?.state.totalCount.value ?? 0);
</script>

<template>
  <h1>Orders ({{ total }})</h1>
  <button type="button" @click="root?.state.query()">Refresh</button>
  <AsTableRoot ref="root" url="/api/orders"><AsTable /></AsTableRoot>
</template>
```

React: make the handle yourself. All options but `types`, `components`, `controls`, `formTypes` and `formComponents` then go into `useTable`. One handle, one `<AsTableRoot>`.

```tsx
// src/orders-page.tsx
import { AsTable, AsTableRoot, useTable, useTableState } from "@atscript/react-table";

export function OrdersPage() {
  const table = useTable({ url: "/api/orders" });
  const total = useTableState((state) => state.totalCount, table);
  return (
    <>
      <h1>Orders ({total})</h1>
      <button type="button" onClick={() => table.query()}>
        Refresh
      </button>
      <AsTableRoot table={table}>
        <AsTable />
      </AsTableRoot>
    </>
  );
}
```

Vue has `useTable(url, options)` too, for a component without `<AsTableRoot>`. It brings **no dialogs**: put `<AsConfirmDialog />` and the others you need beside your rows. A question that nothing shows counts as cancelled after a second.

## What asks for the rows

| A change of                                                           | Asks                           | The page                                |
| --------------------------------------------------------------------- | ------------------------------ | --------------------------------------- |
| `filters`, `residualFilters`, `searchTerm`                            | after 500 ms without another   | goes to 1                               |
| `sorters`, a column shown or hidden, `forceSorters`, `alwaysSelected` | at once                        | stays                                   |
| `pagination`                                                          | at once                        | as you say; another page size goes to 1 |
| `forceFilters`                                                        | at once                        | goes to 1                               |
| time zone, first day of the week                                      | at once, if a date is filtered | stays                                   |
| an action has run, a row was deleted                                  | at once                        | stays                                   |

Changes made together are one request. Order and width of columns and the selection ask for nothing. A late answer to an older request is dropped, and the old rows stay until the new ones are there. Past the end the table goes to the last page.

## Load again

- `query()`: the data on the server have changed, for example a form next to the table has saved. It loads [totals](totals.md) again too, also with `queryRows` = `false`. A window table goes to the top.
- `query({ silent: true })`: the user sees only the new values, no sign of loading; page and place stay. For a timer, `if (!document.hidden)`, cleared when the component goes. So does the selection ([rows without a key](selection.md) need `rowValueFn`). If it fails, the old rows stay, `queryError` stays empty, and the listener below gets the kind `"refresh"`: say there that the numbers are old. The table does the same after each action and Delete. **With endless scrolling (`queryNext()`) it reads all loaded rows again, one request for each block**: ten blocks are ten requests, also at each tick of a timer. A window table reads only the blocks in view.
- `queryImmediate()`: also ends the wait of 500 ms (search on Enter), and its promise ends when the rows are there. It never rejects: look at `queryError`.

## Failures

`<AsTable>` and `<AsWindowTable>` show the message in place of the rows, with a button to try again. The listener `@error` / `onError` gets `(error, kind)` once for each failure, for a toast or a log:

| `kind`                       |                                                                                                                                                                                                                  |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `"initial"`, `"query"`       | the first request for rows, a later one                                                                                                                                                                          |
| `"queryNext"`, `"loadRange"` | a block of a window table. The other rows stay                                                                                                                                                                   |
| `"refresh"`                  | a silent refresh, also the one after an action. The rows stay. For a timer that fails again and again only the first is told, until rows load or a request that is not silent goes out; after an action each one |
| `"dialog"`                   | the code of a dialog did not load (no network, or a new version of the app without the old files). With Vite only loading the page anew helps: say so                                                            |

- `/meta` failed: **no call**. `metadataError` has it; rows, groups, key figures and charts show it with a button that asks again, and so does `query()`. A 429 is waited for first (`params.retryAfter`, else 1, 2, 4 s).
- An error of the server is a `ClientError` of `@atscript/db-client` with `status` and, often, `body.code`.
- "The table is an error at once": open `/api/orders/meta` in the browser. HTML in place of JSON means that the request did not reach the server.

## Without a network

Nothing to switch on, and no request while all others are answered.

- **Rows, groups, key figures and charts stay**, with "Offline, data from 14:05" once above the first part of the page. A filter, page or group that was not loaded: "Not available offline" (`queryError` / `error` with `name === "OfflineError"`, its `cause` is the error of the request). The filter stays; without it the rows of before are back. In the default look this is neutral text (`as-table-offline`), not red as an error (`as-table-error`).
- **Off** with `disabledReason` "Not possible offline": actions of the server, the built-in delete, the export (not with a `queryFn`). Links and `custom` actions stay on.
- **Back online** every table loads again by itself, once. The note has the button "Try now" for a user who does not want to wait; its words are `UI_OFFLINE_RETRY`, `UI_OFFLINE_RETRYING`, `UI_OFFLINE_NO_ANSWER`.
- **Offline** is: the browser says so, or a request of a table got no answer at all, or a 502-504 without `params.retryAfter` from a proxy, and its `/meta`, asked at once, has no answer or a 502-504 either. One request that fails alone (ad blocker, CORS, a second API that is down, a 504 for one slow query, a service behind your server while that still answers `/meta`) is an error of its part, with its own message and "Try again"; the page stays online. 4xx, 429, 500, a 502-504 that says when to come again and a cancel by the table are not offline; a request that the app's own `fetch` gives up counts as one without an answer (`AbortSignal.timeout()`: only then a store on the device answers in its place). The `Client` of Atscript DB takes each error of an own `fetch` for no answer; from an own client or a `queryFn` that is the `TypeError` of `fetch` as it is, or an error with `name === "TransportError"` and no `status`. It ends with an answer to something asked since, or with the `online` event. Wi-Fi without a way to the server: the table asks `/meta` after 2, 5, 10, 20, 40 s, then each minute, not in a hidden tab. Losses that follow each other within two minutes: longer and longer pauses (up to 60 s) before the page is taken for online and loads again.
- **Own components:** `const network = useNetworkStatus()` from `@atscript/vue-table` or `@atscript/react-table`, then `network.online`. Works outside of a table; `true` in a server render. For a button: `network.retryNow()` asks the server at once, `network.retry` is `"ready"`, `"asking"` or, for 5 s after no answer, `"unanswered"`; until `"ready"` a press does nothing. Use `aria-disabled`, not `disabled`: it keeps the focus.
- **Own markup:** `useTableOfflineNote()` (Vue: a ref) is the text of the note or empty; `offlineNote` of `useTableGroups()`, `useTableTotals()`, `useTableChart()`, `useTableKpis()` is the same. Show it wherever there is one: only one part has it at a time.
- **Rows after a new start of the app** need a store on the device (`@atscript/db-client/offline`), and `@db.http.offline` in the model (the same requests again) or `@db.http.offline 'all'` (whole table up to 5,000 rows: other filters, searches, orders and totals, too):

```ts
import { Client } from "@atscript/db-client";
import { createOfflineStore } from "@atscript/db-client/offline";
import { setDefaultClientFactory, setMetaCacheIdentity } from "@atscript/ui";

const offline = createOfflineStore();
setDefaultClientFactory((url, options) => new Client(url, { ...options, offline }));

export async function setUser(id: string | null) {
  await offline.setUser(id); // null at sign-out: deletes everything
  setMetaCacheIdentity(id);
}
```

Call `setUser()` before the first table: without a user nothing is kept. **Never `setUser(null)` because the request for the user got no answer**: the rows would be gone. With Aooth the server names the user of each answer; throw in `onRefreshError` of `createAuthedFetch()`, or a refresh that fails for a moment deletes everything: https://aooth.moost.org/auth/client#offline. Without Aooth, and for plain controllers beside it, override `offlineOwner()`. Not encrypted. A single request that fails while the server answers others: the rows of the device with their note, asked for again after growing pauses. Mark the tables that codes take their names from, too. The export, the delete and server actions stay off. For a form: `client.one(id, undefined, { offline: false })`. A `queryFn` returns the client's own answer: a copy (`{ ...page }`) loses the time. All rules: https://db.atscript.dev/http/offline

- Nothing is sent later. `<AsForm>` keeps what was typed; the app says that the save had no answer.
