---
description: What a link does to the filters, the sorting and the groups of a table, how to write a link to a filtered table, and what happens to conditions the filter bar cannot show.
---

# Links to a View

A dashboard shows "12 open orders", and a click opens the orders table with these twelve. Such a link is an address with
filters in it. The table has to be [connected with the router](/tables/url-state).

## What a link does to the table {#hydration-and-restoration}

The table may have filters and sorting of its own when somebody opens the link: those your page passes, or a
[saved view](/tables/presets) that this user has as the default. The marker `$snapshot` in the address decides what
happens to them:

| Address                  | Written by | Filters and sorting it does not name         |
| ------------------------ | ---------- | -------------------------------------------- |
| `?status=open&$snapshot` | the table  | are removed. The address is the whole view   |
| `?status=open`           | your app   | stay as they were at [the start](#the-start) |

So an address that a user copies from the table shows the same filters to everybody. In both cases:

- The search text and the page are those of the address. Without them the search is empty and the page is the first.
- A field that the address filters by gets an input in the filter bar. No input goes away.
- Columns and page size stay as they are.
- Whether the marker has a value makes no difference: `$snapshot=0` counts too.

### The start of the table {#the-start}

This is what filters and sorting were just before the table read its first address. It does not change afterwards, not
even when the user selects another saved view. So Back to a link without the marker shows the table as that link
showed it first.

The filters of a link without the marker take the place of the start's filters on **the same fields**. Its sorting
comes **after** the start's: with a table sorted by `createdAt`, the link `?$sort=-total` sorts by `createdAt` and
then by `total`. To sort by `total` alone, write a link with the marker.

## Write a link {#building-links}

::: vue

`stateToUrlQueryRecord` makes the `query` of a route, as the table would write it. Install `@atscript/ui-table` for it:

```vue
<script setup lang="ts">
import { stateToUrlQueryRecord } from "@atscript/ui-table";

const open = stateToUrlQueryRecord(
  {
    filters: {
      status: [{ type: "eq", value: ["open"] }],
      total: [{ type: "gt", value: ["100"] }],
    },
    sorters: [{ field: "due", direction: "asc" }],
  },
  { defaultItemsPerPage: 25 },
);
</script>

<template>
  <!-- Exactly these orders: status=open&total>'100'&$sort=due&$snapshot -->
  <RouterLink :to="{ path: '/orders', query: open }">Large open orders</RouterLink>
  <!-- The user's own view of the orders, and only the open ones of it -->
  <RouterLink :to="{ path: '/orders', query: { status: 'open' } }">Open orders</RouterLink>
</template>
```

By hand, a link for the whole view gets the key without a value: `{ status: 'open', $snapshot: null }`.

:::

::: react

`stateToUrlQueryString` makes the query string, as the table would write it. Install `@atscript/ui-table` for it:

```tsx
import { stateToUrlQueryString } from "@atscript/ui-table";
import { Link } from "react-router";

const open = stateToUrlQueryString(
  {
    filters: {
      status: [{ type: "eq", value: ["open"] }],
      total: [{ type: "gt", value: ["100"] }],
    },
    sorters: [{ field: "due", direction: "asc" }],
  },
  { defaultItemsPerPage: 25 },
);

export function OrderLinks() {
  return (
    <>
      {/* Exactly these orders: status=open&total>'100'&$sort=due&$snapshot */}
      <Link to={`/orders?${open}`}>Large open orders</Link>
      {/* The user's own view of the orders, and only the open ones of it */}
      <Link to="/orders?status=open">Open orders</Link>
    </>
  );
}
```

By hand, a link for the whole view gets the key at its end: `/orders?status=open&$snapshot`.

:::

- **When the number must be right, use the marker**: for a dashboard, an alert, an email. Without it, a filter in the
  user's default view hides some of the orders the link promises.
- **Without the marker** a link says "your view, with this filter". It can add a filter, but remove none.
- `defaultItemsPerPage` counts only with `page`, for a link to a later page. The page size itself is never in a link.
- For a table with a [`prefix`](/tables/url-keys#two-tables-on-one-route), pass `{ prefix: "orders" }` as the third
  argument of `stateToUrlQueryRecord`. Without [Vue Router](https://router.vuejs.org/guide/), `stringifySearch` makes the query string of its result.
- A date can stay relative: `createdAt>='today-6'` always means the last seven days. See
  [Date Filters](/tables/date-filters#urls-and-presets-stay-relative).

To apply such a query string from your code, without a link, there is `applyUrlQuery(text)` of the table. With
`{ mode: "replace" }` it treats the text as a whole view, with `{ mode: "merge" }` as one without the marker.

## Links with groups {#groups}

On a [table with totals](/tables/totals) a link can say the groups as well:

```txt
/sales?country=DE&$group=channel,soldAt:month&$totals=sum(revenue),count(*)&$groupSort=-count(*)
```

| Key          | Says                                                                                                                              |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `$group`     | the levels, from the outside to the inside. After a timestamp comes the period: `soldAt:month`. Empty (`$group=`) means no groups |
| `$totals`    | the totals as function and field. `count(*)` is the number of rows                                                                |
| `$groupSort` | a total, or `group` for the value of the groups. A `-` means descending                                                           |

**A key that is missing changes nothing**, also in a link with the marker: `?$group=channel` keeps the totals and their order of the start. Only when a link has both `$group` and `$totals`, a missing `$groupSort` means the usual order.

`stateToUrlQueryRecord` and `stateToUrlQueryString` write these keys from `grouping`. Name both parts there, each level as an object: `{ by: [{ field: "channel" }], totals: [{ fn: "count", field: "*" }] }`.

## Links with charts {#charts}

A link can say what a [chart with a `name`](/tables/charts#name) shows. For a chart with the name `main`:

| Key                            | Shows                                                     |
| ------------------------------ | --------------------------------------------------------- |
| `$chart.main=country`          | another field                                             |
| `$chart.main=soldAt:quarter`   | another period                                            |
| `$chart.main=country/quantity` | another field and another total: here the sum of this one |
| `$chart.main=/avg(price)`      | another total alone, with its function                    |

The chart takes only what its `byChoices` and `totalChoices` offer to this user, and shows its start for the rest. In a link with the marker, a chart that is not named shows its start too.

## Conditions no single field can hold {#links-the-filter-model-cannot-hold}

The filter bar has one input for each field. A link can say more, such as "large and shipped, or small and open":

```txt
?((status=shipped&total>'500')^(status=open&total<='50'))&$snapshot
```

The table shows exactly these rows, and the filter bar has a chip "Custom filter" with the condition in words. The user
can remove it. It stays in the address like every other filter. See
[Conditions No Field Can Hold](/tables/custom-conditions).

## Parts that are left out {#unsupported-filter}

A part of a link that the table cannot use is dropped, and the rest still applies. The user then sees **more** rows than
the link meant, never fewer. This happens to:

- a part that is written wrong: `?status=open&total>>'2'` filters by the status only
- a function or a period that does not exist: `$totals=median(total)`
- a condition that joins a column of the server with a
  [column the server does not know](/tables/display-columns)
- conditions as in the section above, when `urlQuerySync` has `residual: false`

Tell the user:

::: vue

```vue
<script setup lang="ts">
import { ref } from "vue";
import {
  AsTable,
  AsTableRoot,
  useTableUrlQuery,
  type UnsupportedFilter,
} from "@atscript/vue-table";
import { useRoute, useRouter } from "vue-router";

const urlQuery = useTableUrlQuery(useRoute(), useRouter());
const ignored = ref<string[]>([]);

function onUnsupported({ raw, fields }: UnsupportedFilter) {
  ignored.value.push(raw ?? fields.join(", "));
}
</script>

<template>
  <p v-if="ignored.length" role="status">Not used from the link: {{ ignored.join("; ") }}</p>
  <AsTableRoot url="/api/orders" v-model:url-query="urlQuery" @unsupported-filter="onUnsupported">
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { useState } from "react";
import {
  AsTable,
  AsTableRoot,
  useTableUrlQuery,
  type AsTableUrlQueryAdapter,
} from "@atscript/react-table";

export function Orders({ address }: { address: AsTableUrlQueryAdapter }) {
  const urlQuery = useTableUrlQuery(address);
  const [ignored, setIgnored] = useState<string[]>([]);
  return (
    <>
      {ignored.length > 0 && <p role="status">Not used from the link: {ignored.join("; ")}</p>}
      <AsTableRoot
        url="/api/orders"
        {...urlQuery}
        onUnsupportedFilter={({ raw, fields }) =>
          setIgnored((before) => [...before, raw ?? fields.join(", ")])
        }
      >
        <AsTable />
      </AsTableRoot>
    </>
  );
}
```

`address` is the object with `search` and `replace` from [The Table in the Address](/tables/url-state#connect-the-router).

:::

It is called once for each part. `raw` is the text that could not be read, `fields` are the fields of a condition that
could not be used. Without a listener there is a warning in the console during development.

A field that this user may not see is dropped as well, and reported apart: see
[Fields Hidden by Role](/tables/hidden-fields#urls).

## Next steps

- [The Table in the Address](/tables/url-state): which parts are in it
- [Other Keys in the Address](/tables/url-keys): a key of your page with the name of a column
- [Filters](/tables/filtering): how conditions combine
