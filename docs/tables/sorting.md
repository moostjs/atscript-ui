---
description: Sort a table by one or several columns - in the head, in the settings, at the start and from your code - and keep rows with the same value in a fixed order.
---

# Sorting

Users sort a table in the menu of a column. The server does the sorting, over all rows and not only those on the page. You need no code for it.

## What the user can do

- **In the menu of a column**, "Ascending" and "Descending" sort by this column alone. Any other sorting is gone, also that of a saved view. The direction that is on already takes the sorting off.
- **In the settings**, the tab "Sorters" has the whole list: several columns, their order and their direction. Open it with a [button of yours](./hello-world), or directly with `showConfigDialog("sorters")`.

Which columns can be sorted is the decision of the server. With Atscript DB all are, except lists, objects and fields that only [your server computes](./display-columns). `@db.table.sortable 'manual'` limits it to the columns with `@db.column.sortable`: [Limit What Clients Filter and Sort By](https://db.atscript.dev/http/query-gate). An [index](https://db.atscript.dev/api/indexes) is not needed, but on a large table sorting without one is slow.

## Sort at the start

::: vue

```vue
<script setup lang="ts">
import { AsTable, AsTableRoot } from "@atscript/vue-table";
</script>

<template>
  <AsTableRoot
    url="/api/orders"
    :sorters="[
      { field: 'due', direction: 'asc' },
      { field: 'total', direction: 'desc' },
    ]"
  >
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { AsTable, AsTableRoot, type SortControl } from "@atscript/react-table";

const DUE_FIRST: SortControl[] = [
  { field: "due", direction: "asc" },
  { field: "total", direction: "desc" },
];

export function OrdersPage() {
  return (
    <AsTableRoot url="/api/orders" defaultSorters={DUE_FIRST}>
      <AsTable />
    </AsTableRoot>
  );
}
```

:::

The first column is the most important one. The second one decides only between rows with the same value in the first. The user can change this sorting. For one that always comes first, take [`forceSorters`](./forced-scope#force-sorters). With [saved views](./presets#what-a-system-preset-owns), the start is a part of the view "Standard".

## Equal and empty values {#ties}

- **A hundred orders are due on the same day:** Atscript DB sorts them by their key, so the pages of a table [do not overlap](https://db.atscript.dev/api/sort-and-page#tie-breaker). [A server of your own](./query-function) has to do the same, or a row can be on page 1 and on page 2.
- **Orders without a value** stand first or last, depending on the database. [`@db.sort.nulls 'last'`](https://db.atscript.dev/api/sort-and-page#nulls) in the type decides it for all.

## Sort from your code {#programmatic-sorting}

Write the list. The table asks for the rows by itself:

::: vue

```vue
<!-- src/SortByTotal.vue -->
<script setup lang="ts">
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();

function sort() {
  state.sorters.value = [{ field: "total", direction: "desc" }];
}
</script>

<template>
  <button type="button" @click="sort">The largest first</button>
</template>
```

`v-model:sorters` keeps the list in your page.

:::

::: react

```tsx
// src/sort-by-total.tsx
import { useTableContext } from "@atscript/react-table";

export function SortByTotal() {
  const table = useTableContext();
  return (
    <button
      type="button"
      onClick={() => table.set({ sorters: [{ field: "total", direction: "desc" }] })}
    >
      The largest first
    </button>
  );
}
```

`sorters` with `onSortersChange` keeps the list in your page.

:::

See [Hold a part in your page](./state#models-your-page-holds). A column that this user cannot read is left out of the request, without an error.

## Next steps

- [Search](./search): the best matches first, or the sorting of the user?
- [The Table in the Address](./url-state): `$sort=due,-total` in a link
- [Columns the Server Does Not Know](./display-columns): sort by a value that your page computes
