# Where the rows come from

A controller of Atscript DB answers `{url}/meta` and `{url}/pages`: `url="/api/orders"` is all. This file is for everything else, and for limits your page sets.

## An API of your own

Two steps for an API that knows nothing of `/meta`: describe the table, then load a page. Example: `GET /shop/orders?page=1&size=25&sort=due&q=tea` answers `{ "orders": […], "total": 812 }`. Needs `@atscript/db` and `@atscript/db-client`.

```ts
// src/shop-orders.ts
import { Client, type MetaResponse, type PageResult, type Uniquery } from "@atscript/db-client";
import { serializeMetaType } from "@atscript/db/meta";
import type { ClientFactory } from "@atscript/ui";
import { Order } from "./order.as";

const meta: MetaResponse = {
  type: serializeMetaType(Order),
  // only fields that stand here become columns
  fields: {
    id: { sortable: true, filterable: false },
    status: { sortable: true, filterable: false },
    due: { sortable: true, filterable: false },
    total: { sortable: false, filterable: false },
  },
  primaryKeys: ["id"],
  preferredId: ["id"],
  searchable: true, // there is a `q`
  vectorSearchable: false,
  searchIndexes: [],
  relations: [],
  actions: [],
  crud: { pages: [] }, // only reading, page by page
};

class ShopOrders extends Client {
  override meta(): Promise<MetaResponse> {
    return Promise.resolve(meta);
  }
}

// other addresses, such as those of filter lists, keep the normal client
export const clientFactory: ClientFactory = (url, options) =>
  url === "/shop/orders" ? new ShopOrders(url, options) : new Client(url, options);

export async function loadOrders(
  query: Uniquery,
  page: number, // from 1
  size: number,
): Promise<PageResult<Record<string, unknown>>> {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  // { due: 1, id: -1 } means: by `due`, then by `id` descending
  const sort = Object.entries(query.controls?.$sort ?? {});
  if (sort.length) params.set("sort", sort.map(([f, dir]) => (dir === -1 ? `-${f}` : f)).join());
  const search = query.controls?.$search;
  if (search) params.set("q", String(search));

  const answer = await fetch(`/shop/orders?${params}`);
  if (!answer.ok) throw new Error("The orders did not load."); // shown in place of the rows
  const { orders, total } = await answer.json();
  const pages = Math.ceil(total / size);
  return { data: orders, count: total, page, itemsPerPage: size, pages };
}
```

Vue `<AsTableRoot url="/shop/orders" :client-factory="clientFactory" :query-fn="loadOrders">`, React `clientFactory={clientFactory} queryFn={loadOrders}`.

- If the API can answer `/shop/orders/meta` itself, leave the `clientFactory` out: then each user can get other columns.
- `url` is needed with `queryFn` too.
- Filters: `filterable: true` for each field the API can filter; the conditions are in `query.filter`: `{ $and: [{ status: "open" }, { due: { $gte: "2027-01-01" } }] }`. `filterOps: ["$eq", "$ne"]` limits what is offered.
- Give equal rows a fixed order (add the key to each sorting), else a row can be on two pages.
- `query.controls.$select` has the fields that are needed; you may return more.
- Not available: "all matching rows" and the values of a column as a filter list.
- React: each request calls the `queryFn` of the last render, but a new function alone loads nothing. When the rows depend on a value of the page, pass it as `forceFilters` or as `key`.

## Rows without a server

`rows` and `columns` in place of `url`. Sorting, search and paging run in the browser.

Vue:

```vue
<!-- src/OrderLines.vue -->
<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";
import { AsTable, AsTableRoot, createDefaultCellTypes } from "@atscript/vue-table";

defineProps<{ lines: { id: number; product: string; pieces: number }[] }>();

const same = { sortable: true, filterable: false, nullable: false };
const columns: ColumnDef[] = [
  { path: "product", label: "Product", type: "text", order: 1, ...same },
  { path: "pieces", label: "Pieces", type: "number", order: 2, ...same },
];
const types = createDefaultCellTypes();
</script>

<template>
  <AsTableRoot
    v-slot="{ state }"
    :rows="lines"
    :columns="columns"
    :search-paths="['product']"
    :types="types"
    :limit="10"
  >
    <input v-model="state.searchTerm.value" type="search" aria-label="Search the lines" />
    <AsTable />
  </AsTableRoot>
</template>
```

React: the same options, `<AsTableRoot<Line> rows={lines} columns={columns} searchPaths={["product"]} types={types} limit={10}>`, with `columns` and `types` outside of the component. `rows={orders.map(toRow)}` are new rows at every render: make them in `useMemo`.

- Give another array when the rows change; a `push` is not seen. More rows than `limit` need a pager.
- `localSort={false}` keeps the order of the array. Prices that are texts need `valueKind: "decimal"` in the column, else they sort as texts.
- Set `rowValueFn` for a selection.
- **Filters do nothing here**: filter the array yourself. Nor do `preset`, the address, `queryFn`, `forceFilters`, `forceSorters`, `alwaysSelected`, `blockQuery`, `refreshOnAction`, `weekStart`, `ignoreSortersWhenSearched`. Actions: only `extra` ones ([actions.md](actions.md#actions-of-one-page)).

## Filters the user cannot remove

`forceFilters` for the orders of one customer. A row has to match it **and** the filters of the user, of a link and of a saved view. `resetFilters()` keeps it; it is neither in the address nor in a view; the export, "all matching rows" and the lists of values stay inside it. **It is no access control**: anybody can send another request.

```vue
<AsTableRoot
  url="/api/orders"
  :force-filters="{ customerId: props.customerId ?? 0 }"
  :block-query="props.customerId === undefined"
>
  <AsTable />
</AsTableRoot>
```

- React: `forceFilters={{ customerId: customerId ?? 0 }} blockQuery={customerId === undefined}`.
- **`blockQuery` holds the rows back while the value is unknown** ([totals](totals.md) not: render the table only when you know it); without a filter the table shows the orders of all.
- Another value loads the rows again from page 1 and keeps what the user has set. An equal new object is no change, so write it into the template.
- It is written as a filter of Atscript DB, `{ status: { $in: ["open", "paid"] }, total: { $gte: "100" } }`, with values as the column stores them: `decimal` as text, amounts in cents as `1999`, timestamps in milliseconds. `"today"` does not work here.
- The user sees no sign of it: say it in the title of the page.
- A field that a user may not read makes the server refuse the request: use fields that every role reads.

`forceSorters={[{ field: "express", direction: "desc" }]}` puts your sorting before that of the user; a change keeps the page.

## Another user signs in

The answer of `/meta` is kept for the whole page. Call `setMetaCacheIdentity` of `@atscript/ui` with user **and** role at each sign-in and sign-out, else the next user sees the columns and actions of the last: [core-functions.md](../../atscript-ui/references/core-functions.md#requests). A table that stays on the page needs the user as its `key` too.
