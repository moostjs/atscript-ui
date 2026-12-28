---
description: Keep filters, sorting, search, page and groups of a table in the address, so that a reload, Back and a shared link show the same view.
---

# The Table in the Address

Filters, sorting, the search text and the page of a table can live in the address of your page. A reload and the Back
button then keep the view, and a user can send it to somebody as a link.

## Connect the router

::: vue

`useTableUrlQuery` connects the table with [Vue Router](https://router.vuejs.org/guide/):

```vue
<script setup lang="ts">
import { AsFilters, AsTable, AsTableRoot, useTableUrlQuery } from "@atscript/vue-table";
import { useRoute, useRouter } from "vue-router";

const urlQuery = useTableUrlQuery(useRoute(), useRouter());
</script>

<template>
  <AsTableRoot url="/api/orders" v-model:url-query="urlQuery">
    <AsFilters />
    <AsTable />
  </AsTableRoot>
</template>
```

Another router fits too. The first argument needs `{ query }`, the second `replace({ query })`. With a `hash`
in the first, the second gets it back, so that the `#…` of the address stays.

:::

::: react

`useTableUrlQuery` gets the query string of the address and a function that changes it. It returns two props for
`<AsTableRoot>`. With [React Router](https://reactrouter.com/start/data/routing):

```tsx
import { AsFilters, AsTable, AsTableRoot, useTableUrlQuery } from "@atscript/react-table";
import { useLocation, useNavigate } from "react-router";

export function OrdersPage() {
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const urlQuery = useTableUrlQuery({
    search,
    replace: (search) => navigate({ search, hash }, { replace: true }),
  });
  return (
    <AsTableRoot url="/api/orders" {...urlQuery}>
      <AsFilters />
      <AsTable />
    </AsTableRoot>
  );
}
```

Another router fits too: `search` is its query string (`?status=open`, or empty), and `replace` changes it. `hash`
keeps the `#…` of the address, which React Router drops otherwise.

:::

Sort by a column or filter, and the address follows. Open the same address in another tab, and the table is the same.

## What is in the address

| Part        | Looks like                      | Not there when                                                                         |
| ----------- | ------------------------------- | -------------------------------------------------------------------------------------- |
| Filters     | `status=open&total>'100'`       | nothing is filtered                                                                    |
| Sorting     | `$sort=-createdAt,id`           | nothing is sorted. A `-` means descending                                              |
| Search text | `$search=tea`                   | the search box is empty                                                                |
| Page        | `$skip=50`: rows before it      | it is the first page                                                                   |
| Groups      | `$group=country,soldAt:month`   | the table has [no totals](/tables/totals)                                              |
| Totals      | `$totals=sum(revenue),count(*)` | the same                                                                               |
| Their order | `$groupSort=-sum(revenue)`      | the groups are sorted by their own value, ascending. `-group` turns that round         |
| Charts      | `$chart.main=country`           | no chart with a `name` shows [another question](/tables/charts#name) than at its start |
| Relevance   | `$relevance=1`                  | nobody [searches](/tables/search), or the order of the results is the usual            |
| A marker    | `$snapshot`, always the last    | [it is turned off](#leave-parts-out)                                                   |

The marker says that the address is the whole view: see [Links to a View](/tables/url-links#hydration-and-restoration).
The filters are written in the [query syntax of the server](https://db.atscript.dev/http/query-syntax). A value gets
quotes only where it would be read as a number without them, such as the decimal in `total>'100'`. An amount [in cents](/tables/filtering#amounts-in-cents) stands there in cents: `total>=1999` is €19.99.

**Not in the address** are the page size, the columns with their order and width, the selected rows, and the
[filters the user cannot remove](/tables/forced-scope). So somebody with 50 rows on a page who opens `$skip=25` gets page
1 with rows 1 to 50, while the sender saw rows 26 to 50. To share the columns too, use [saved views](/tables/presets).

::: warning What a user searches for is in the address
It stays in the history of the browser, and may get into logs and into messages. Turn `search` or a filter off when it
can hold a name or a number that should not go there. An address gives no rights: which rows somebody sees is decided
by your server.
:::

### A filter that is too long {#too-long}

Browsers and servers take only so long an address. When the part of the table would be longer than 6,000 characters, for example after somebody has [pasted 700 numbers](/tables/filtering#paste-many-values) into a filter, that filter is left out of the address. The others stay in it. The table keeps its filter, and the field says so: "Too long for the link." With [saved views](/tables/presets) it adds "Save it as a view to keep or share it."

## Leave parts out

`urlQuerySync` turns parts off. A part that is off is neither written nor read:

::: vue

```vue
<script setup lang="ts">
import { AsTable, AsTableRoot, useTableUrlQuery, type UrlQuerySync } from "@atscript/vue-table";
import { useRoute, useRouter } from "vue-router";

const urlQuery = useTableUrlQuery(useRoute(), useRouter());
const sync: UrlQuerySync = { filters: ["status", "due"], pagination: false };
</script>

<template>
  <AsTableRoot url="/api/orders" v-model:url-query="urlQuery" :url-query-sync="sync">
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import {
  AsTable,
  AsTableRoot,
  useTableUrlQuery,
  type AsTableUrlQueryAdapter,
  type UrlQuerySync,
} from "@atscript/react-table";

const SYNC: UrlQuerySync = { filters: ["status", "due"], pagination: false };

/** `address` is the object with `search` and `replace` from above. */
export function Orders({ address }: { address: AsTableUrlQueryAdapter }) {
  const urlQuery = useTableUrlQuery(address);
  return (
    <AsTableRoot url="/api/orders" {...urlQuery} urlQuerySync={SYNC}>
      <AsTable />
    </AsTableRoot>
  );
}
```

:::

Here a link has the filters on two fields and opens on the first page.

| Key          | Values                         | `false` leaves out                                                                                |
| ------------ | ------------------------------ | ------------------------------------------------------------------------------------------------- |
| `filters`    | `true`, `false`, list of paths | the filters, or those that are not in the list                                                    |
| `sorters`    | `true`, `false`, list of paths | the sorting, or that by other columns                                                             |
| `search`     | `true`, `false`                | the search text and `$relevance`                                                                  |
| `grouping`   | `true`, `false`                | the groups, the totals and their order                                                            |
| `charts`     | `true`, `false`                | the choices in charts with a `name`                                                               |
| `pagination` | `true`, `false`                | the page                                                                                          |
| `snapshot`   | `true`, `false`                | the marker. Every address is then laid over the [start of the table](/tables/url-links#the-start) |
| `residual`   | `true`, `false`                | [conditions no single field can hold](/tables/url-links#links-the-filter-model-cannot-hold)       |

Everything is on by default. The filters that are off stay as they are when the address changes. `urlQuerySync` is read
once, when the table is made.

## Steps for the Back button {#push}

By default a change replaces the current entry in the history: a typed search would otherwise make ten of them. So Back
leaves the page. With `mode: "push"` every change is a step of its own:

::: vue

```ts fragment
const urlQuery = useTableUrlQuery(useRoute(), useRouter(), { mode: "push" });
```

The router then needs `push` as well. Vue Router has it.

:::

::: react

```tsx fragment
const urlQuery = useTableUrlQuery(
  {
    search,
    replace: (search) => navigate({ search, hash }, { replace: true }),
    push: (search) => navigate({ search, hash }),
  },
  { mode: "push" },
);
```

:::

In both modes the table follows Back and Forward.

## One page for several tables {#end-to-end-wiring}

A table belongs to one `url`. When the same page shows orders or customers by its address, give `<AsTableRoot>` the
`url` as its `key` too. A change then makes another table, which reads the address anew. For two tables on one page at
the same time, see [Other Keys in the Address](/tables/url-keys#two-tables-on-one-route).

## Next steps

- [Links to a View](/tables/url-links): what a link does to the table, and how to write one
- [Other Keys in the Address](/tables/url-keys): keys of your page, and two tables
- [Saved Views](/tables/presets): views with a name, on the server
