---
description: Keep the keys of your own page in the address next to those of a table, also when one has the name of a column, and put two tables on one page.
---

# Other Keys in the Address

Your page may have keys of its own in the address, such as `?tab=history` or `?utm_source=mail`. The table leaves them
where they are, and changes only its own. Two cases need a setting: a key of yours that is also a column, and two tables
on one page.

## Whose key is it {#host-owned-query-keys}

| Key                                                                                                   | Belongs to                                                              |
| ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `$sort`, `$search`, `$relevance`, `$skip`, `$group`, `$totals`, `$groupSort`, `$chart.…`, `$snapshot` | the table                                                               |
| a filter with an operator: `total>'100'`, `(a=1^b=2)`                                                 | the table                                                               |
| any other key with a `$`, such as `$limit`                                                            | the page. The table does not read it                                    |
| `status=open`, and `status` is a column                                                               | the table. It reads the key as a filter, and removes it with the filter |
| `tab=history`, and there is no such column                                                            | the page                                                                |

## A key of the page that is also a column {#a-host-key-that-is-also-a-column}

The page `/orders?status=open` has tabs for "Open", "Paid" and "Shipped", and its key `status` says which one is
active. The orders have a column `status` as well. So the table takes the key for a filter: it shows a chip, and when the
user clears the filters, the key is gone and with it the tab.

`preserveKeys` names the keys the table must leave alone. Then let the page itself limit the rows, with
[`forceFilters`](/tables/forced-scope):

::: vue

```vue
<script setup lang="ts">
import { computed } from "vue";
import { AsFilters, AsTable, AsTableRoot, useTableUrlQuery } from "@atscript/vue-table";
import { useRoute, useRouter } from "vue-router";

const route = useRoute();
const urlQuery = useTableUrlQuery(route, useRouter(), { preserveKeys: ["status"] });
const scope = computed(() =>
  route.query.status ? { status: String(route.query.status) } : undefined,
);
</script>

<template>
  <nav>
    <RouterLink :to="{ query: { status: 'open' } }">Open</RouterLink>
    <RouterLink :to="{ query: { status: 'paid' } }">Paid</RouterLink>
  </nav>
  <AsTableRoot url="/api/orders" v-model:url-query="urlQuery" :force-filters="scope">
    <AsFilters />
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { AsFilters, AsTable, AsTableRoot, useTableUrlQuery } from "@atscript/react-table";
import { Link, useLocation, useNavigate } from "react-router";

export function OrdersPage() {
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const urlQuery = useTableUrlQuery(
    { search, replace: (search) => navigate({ search, hash }, { replace: true }) },
    { preserveKeys: ["status"] },
  );
  const status = new URLSearchParams(search).get("status");
  return (
    <>
      <nav>
        <Link to="?status=open">Open</Link> <Link to="?status=paid">Paid</Link>
      </nav>
      <AsTableRoot url="/api/orders" {...urlQuery} forceFilters={status ? { status } : undefined}>
        <AsFilters />
        <AsTable />
      </AsTableRoot>
    </>
  );
}
```

:::

- The table never reads, writes or removes such a key, also not with an operator: `status!='paid'`.
- The user can still filter by the status in the filter bar. That filter works, but it is not in the address, so a
  reload loses it. In development the console says so once.
- `preserveKeys` can be a function too: `(key) => key.startsWith("page.")`.

::: warning The user can change the address
`forceFilters` from a key of the address is a view, not a rule. Which orders somebody may see is for the server to
decide: [Limit Rows](https://db.atscript.dev/http/row-access).
:::

## Two tables on one page {#two-tables-on-one-route}

Give each table a `prefix`. All its keys then begin with it, and it reads and removes no others:

::: vue

```vue
<script setup lang="ts">
import { AsTable, AsTableRoot, useTableUrlQuery } from "@atscript/vue-table";
import { useRoute, useRouter } from "vue-router";

const route = useRoute();
const router = useRouter();
const orders = useTableUrlQuery(route, router, { prefix: "orders" });
const customers = useTableUrlQuery(route, router, { prefix: "customers" });
</script>

<template>
  <AsTableRoot url="/api/orders" v-model:url-query="orders">
    <AsTable />
  </AsTableRoot>
  <AsTableRoot url="/api/customers" v-model:url-query="customers">
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { AsTable, AsTableRoot, useTableUrlQuery } from "@atscript/react-table";
import { useLocation, useNavigate } from "react-router";

export function SalesPage() {
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const address = {
    search,
    replace: (search: string) => navigate({ search, hash }, { replace: true }),
  };
  const orders = useTableUrlQuery(address, { prefix: "orders" });
  const customers = useTableUrlQuery(address, { prefix: "customers" });
  return (
    <>
      <AsTableRoot url="/api/orders" {...orders}>
        <AsTable />
      </AsTableRoot>
      <AsTableRoot url="/api/customers" {...customers}>
        <AsTable />
      </AsTableRoot>
    </>
  );
}
```

:::

```txt
?orders.status=open&orders.$snapshot&customers.name=Ada&customers.$snapshot&tab=split
```

Both tables may change at the same time, for example with one button that clears both: the address gets both changes.

A `prefix` also solves the case above, but it changes the addresses of the table. Links that people have saved then no
longer work.

## Next steps

- [The Table in the Address](/tables/url-state)
- [Links to a View](/tables/url-links)
- [Filters the User Cannot Remove](/tables/forced-scope)
