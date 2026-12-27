---
description: Connect a table with a server that is not made with Atscript DB - describe its columns, load the rows with a function of your own, and what to do at sign-in and sign-out.
---

# Rows from Your Own Server

A table needs two answers: which columns there are, and the rows. It asks the address that you give it:

| Request         | Answer                                                                                                   |
| --------------- | -------------------------------------------------------------------------------------------------------- |
| `{url}/meta`    | the type of the rows, and what this user may do: which columns can be filtered and sorted, which actions |
| `{url}/pages?…` | one page of rows, and how many there are                                                                 |

A controller of [Atscript DB](https://db.atscript.dev/http/setup) answers both, so `url="/api/orders"` is all you write: see [A Server for Tables and Forms](/guide/server). This page is for a server that knows nothing of this, such as an existing API. If the page has all the rows already, take [Rows You Already Have](./local-rows).

As an example, `GET /shop/orders?page=1&size=25&sort=due&q=tea` answers with `{ "orders": […], "total": 812 }`.

## 1. Describe the table

You write the type of a row, and say what the server can do. Install `@atscript/db` and `@atscript/db-client` for this:

```ts
// src/shop-orders.ts
import { Client, type MetaResponse } from "@atscript/db-client";
import { serializeMetaType } from "@atscript/db/meta";
import type { ClientFactory } from "@atscript/ui";
import { Order } from "./order.as";

const meta: MetaResponse = {
  type: serializeMetaType(Order),
  // Only fields that stand here become columns.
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

// Other addresses, such as those of filter lists, keep the normal client.
export const clientFactory: ClientFactory = (url, options) =>
  url === "/shop/orders" ? new ShopOrders(url, options) : new Client(url, options);
```

The annotations of `Order` count as always: labels, widths, cells. If your server can answer `/shop/orders/meta` itself, let it, and leave out the `clientFactory`: then it can give each user other columns. The exact form is in [The `/meta` Contract](https://db.atscript.dev/http/meta-contract).

## 2. Load the rows {#path-b-custom-queryfn}

`queryFn` gets what the table wants to show, and returns a page of rows:

```ts
// src/load-orders.ts
import type { PageResult, Uniquery } from "@atscript/db-client";

export async function loadOrders(
  query: Uniquery,
  page: number,
  size: number,
  options?: { signal: AbortSignal },
): Promise<PageResult<Record<string, unknown>>> {
  const params = new URLSearchParams({ page: String(page), size: String(size) });

  // { due: 1, id: -1 } means: by `due`, then by `id` descending
  const sort = Object.entries(query.controls?.$sort ?? {});
  if (sort.length) params.set("sort", sort.map(([f, dir]) => (dir === -1 ? `-${f}` : f)).join());

  const search = query.controls?.$search;
  if (search) params.set("q", String(search));

  const answer = await fetch(`/shop/orders?${params}`, options);
  // The table shows this message in place of the rows.
  if (!answer.ok) throw new Error("The orders did not load.");
  const { orders, total } = await answer.json();
  return {
    data: orders,
    count: total, // of all pages
    page,
    itemsPerPage: size,
    pages: Math.ceil(total / size),
  };
}
```

::: vue

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { AsTable, AsTableRoot } from "@atscript/vue-table";
import { loadOrders } from "./load-orders";
import { clientFactory } from "./shop-orders";
</script>

<template>
  <AsTableRoot url="/shop/orders" :client-factory="clientFactory" :query-fn="loadOrders">
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/orders-page.tsx
import { AsTable, AsTableRoot } from "@atscript/react-table";
import { loadOrders } from "./load-orders";
import { clientFactory } from "./shop-orders";

export function OrdersPage() {
  return (
    <AsTableRoot url="/shop/orders" clientFactory={clientFactory} queryFn={loadOrders}>
      <AsTable />
    </AsTableRoot>
  );
}
```

`queryFn` may use props and state of your page: each request calls the function of the last render. Another function alone loads nothing. When the rows depend on a value of the page, give it to the table as a [forced filter](./forced-scope), or as `key`.

:::

- **Give equal rows a fixed order**, for example by adding the key at the end of each sorting. Otherwise a row can be on two pages.
- `query.controls.$select` has the fields that the table needs. You may return more.
- The table calls the function again for each page, sorting and search. An answer that comes too late is dropped.
- A [pasted list](./filtering#paste-many-values) in a filter is refused when it would not fit into an address, as nobody but you knows how your function sends the query. If it does so in another way, such as in the body of a request, turn the limit off with `:max-query-length="Infinity"` in Vue, `maxQueryLength={Infinity}` in React.
- **An [export](./export#options) calls it for three pages at the same time**, once the first answer has said how many rows there are. So keep nothing between two calls, such as "the last page".
- `options` is there only for an export. Give its `signal` to your request, as above, and a cancel ends that too. If you leave it out, the export still ends at once.
- `<AsWindowTable>`, the [export](./export) and the selection work with it. ["Select all matching"](./select-all-matching) and [the values of a column](./filter-pickers#distinct-values) as a filter do not.

### Filters {#filters}

Set `filterable: true` for a field that your server can filter, and the table offers a filter for it. What the user has chosen is in `query.filter`, for example:

```js
{
  $and: [{ status: "open" }, { due: { $gte: "2027-01-01", $lt: "2027-02-01" } }];
}
```

All operators are listed in [Filter Rows](https://db.atscript.dev/api/filters). `filterOps` limits a field to some of them, and the table then offers only the conditions that need no others: `{ filterable: true, filterOps: ["$eq", "$ne"], sortable: true }`.

::: warning Check on the server what arrives there
Anybody can send another request than your page does. Accept only fields that the user may see, and limit `size`. If your server gets the filter as a text, never put it into a database query as it is.
:::

## When another user signs in {#identity}

`/meta` belongs to a user: another one [may see other columns and actions](https://db.atscript.dev/http/meta#change-it-per-user). The browser keeps the answer for the whole page, for all tables with this address. So tell it who is signed in, at each sign-in and sign-out, and whenever you load the current user again:

```ts
import { setMetaCacheIdentity } from "@atscript/ui";

export function onUserChange(user: { id: string; role: string } | null) {
  setMetaCacheIdentity(user && `${user.id}:${user.role}`);
}
```

::: danger Without this call the next user sees the columns of the last one
This is so with every server, also with Atscript DB, when the page is not loaded anew in between. A table that stays on the page needs the user as its `key` too.
:::

More about this memory, and how to empty it: [The meta cache](/api/ui-clients#meta-cache). On a page that is rendered on a server, the table asks for nothing there. It starts in the browser.

## Next steps

- [Rows You Already Have](./local-rows): without any server
- [Refresh and Failures](./refresh): what the user sees when a request fails
- [Write Your Own Client](https://db.atscript.dev/http/client-like): to support actions and saving too
