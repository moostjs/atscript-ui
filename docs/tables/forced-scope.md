---
description: Limit a table to the orders of one customer or to open ones - a filter and a sorting that the user can neither see nor remove - and why the server has to check it as well.
---

# Filters the User Cannot Remove

The page of a customer shows a table with the orders of this customer. Users can filter and sort it as they like, but never leave this customer. That is what `forceFilters` is for:

::: danger This is not access control
The filter is a part of the request, and everybody can send another request. If a user must not see the orders of other customers, [limit the rows on the server](https://db.atscript.dev/http/row-access), in the controller or with [a role of Aooth](https://aooth.moost.org/moost/db-read#rows). `forceFilters` only makes the page show the right part.
:::

::: vue

```vue
<!-- src/CustomerOrders.vue -->
<script setup lang="ts">
import { computed } from "vue";
import { AsFilters, AsTable, AsTableRoot } from "@atscript/vue-table";

const props = defineProps<{ customerId: number }>();
const scope = computed(() => ({ customerId: props.customerId }));
</script>

<template>
  <AsTableRoot url="/api/orders" :force-filters="scope">
    <AsFilters :filter-fields="['status']" />
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/customer-orders.tsx
import { AsFilters, AsTable, AsTableRoot } from "@atscript/react-table";

export function CustomerOrders({ customerId }: { customerId: number }) {
  return (
    <AsTableRoot url="/api/orders" forceFilters={{ customerId }}>
      <AsFilters filterFields={["status"]} />
      <AsTable />
    </AsTableRoot>
  );
}
```

:::

It is written like a filter of [Atscript DB](https://db.atscript.dev/api/filters), so it can say more than one value: `{ status: { $in: ["open", "paid"] }, total: { $gte: "100" } }`. Give each value as the column stores it: a `decimal` as a text, a timestamp in milliseconds, an [amount in cents](./filtering#amounts-in-cents) in cents. "Today" and the like do not work here.

## What the user can do with it

- **Nothing takes it away.** A row has to match your filter **and** those of the user, of a [link](./url-links) and of a [saved view](./presets). `resetFilters()` keeps it.
- **It is not shown.** No field and no chip says that the table is limited, so say it in the title of the page.
- **It is neither in the address nor in a saved view.**
- The [export](./export), ["Select all matching"](./select-all-matching) and the [values offered in a filter](./filter-pickers#distinct-values) stay inside it.

A field that a user may not see must not be in it: the server refuses the request then. See [Fields Hidden by Role](./hidden-fields#forcefilters-and-forcesorters).

## Change it {#forced-scope-is-live}

Another value loads the rows again from page 1, and keeps the filters, the search and the sorting of the user. A new object with the same content changes nothing, so you may write it into the template or the JSX.

## Wait until it is known

While the page still loads the customer there is nothing to filter by. Without a filter the table shows **all** orders. Hold it back with `blockQuery`:

::: vue

```vue
<script setup lang="ts">
import { AsTable, AsTableRoot } from "@atscript/vue-table";

const props = defineProps<{ customerId?: number }>();
</script>

<template>
  <AsTableRoot
    url="/api/orders"
    :force-filters="{ customerId: props.customerId ?? 0 }"
    :block-query="props.customerId === undefined"
  >
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { AsTable, AsTableRoot } from "@atscript/react-table";

export function CustomerOrders({ customerId }: { customerId?: number }) {
  return (
    <AsTableRoot
      url="/api/orders"
      forceFilters={{ customerId: customerId ?? 0 }}
      blockQuery={customerId === undefined}
    >
      <AsTable />
    </AsTableRoot>
  );
}
```

:::

While `blockQuery` is `true`, the table sends no request for rows, whatever the user does. When it becomes `false`, one request has all that was changed meanwhile. The columns are loaded in any case.

[Totals](./totals) are not held back: a page with totals uses `blockQuery` to have no rows at all. Render such a table only when the customer is known, with `v-if` in Vue or a condition in the JSX.

## A sorting that always comes first {#force-sorters}

`forceSorters` puts your sorting before the one of the user: express orders on top, and among them the order that the user has chosen.

::: vue

```vue
<AsTableRoot url="/api/orders" :force-sorters="[{ field: 'express', direction: 'desc' }]">
  <AsTable />
</AsTableRoot>
```

:::

::: react

```tsx fragment
<AsTableRoot url="/api/orders" forceSorters={[{ field: "express", direction: "desc" }]}>
  <AsTable />
</AsTableRoot>
```

:::

- If the user sorts by the same column, yours counts. The settings show it as locked.
- It also counts during a [search by relevance](./search#search-relevance-sort-suppression).
- Another value loads the rows again and keeps the page.

## Next steps

- [Filters](./filtering#start-with-a-filter): a filter at the start that the user **can** remove
- [Limit Rows](https://db.atscript.dev/http/row-access): the part that protects
- [Edit Forms](./edit-form-occ): the page of one order
