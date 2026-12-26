---
description: What a table holds - filters, sorting, page, columns, selection, rows - how your code reads and changes it, from inside and from outside, and which options can change later.
---

# The State of a Table

`<AsTableRoot>` holds everything a table knows: what the user has chosen, and the rows for it. `<AsTable>` and the filter bar read and change this state, and so can your code. To filter the table from a button of yours, you write the filter into the state. The table does the rest.

## What it holds

You can change these. Each is replaced as a whole, with a new array or object:

| Name              | Holds                                                                                                                             |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `filters`         | the conditions by column: `{ status: [{ type: "eq", value: ["open"] }] }`. See [Filters](./filtering)                             |
| `filterFields`    | which columns have an input in the filter bar. It has nothing to do with `filters`: hiding an input keeps its condition           |
| `residualFilters` | [conditions no field can hold](./custom-conditions)                                                                               |
| `sorters`         | `[{ field: "due", direction: "asc" }]`, the most important first                                                                  |
| `grouping`        | the groups and totals of a [table with totals](./totals): `{ by: [{ field: "country" }], totals: [{ fn: "count", field: "*" }] }` |
| `searchTerm`      | the search text                                                                                                                   |
| `pagination`      | `{ page: 1, itemsPerPage: 25 }`                                                                                                   |
| `columnNames`     | the visible columns, in their order                                                                                               |
| `columnWidths`    | the width of each column, now and by default: `{ due: { w: "160px", d: "160px" } }`                                               |
| `selectedRows`    | the [selection](./selection)                                                                                                      |

These you only read:

| Name                                | Holds                                                                                                       |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `results`                           | the loaded rows. Each has the fields of the visible columns only, see [Fields a Cell Needs](./extra-fields) |
| `totalCount`, `loadedCount`         | how many rows match, and how many are loaded                                                                |
| `loading`, `querying`               | nothing can be shown yet, and: rows are on their way                                                        |
| `queryError`, `metadataError`       | [what went wrong](./refresh#when-a-request-fails)                                                           |
| `tableDef`, `allColumns`, `columns` | what the server said about the table, all columns, and the visible ones                                     |
| `dimensions`, `measures`            | the columns that a [table with totals](./totals) can be grouped by, and those with a total                  |
| `selectedCount`                     | how many rows are selected                                                                                  |

The complete list is in the reference, for [Vue](/api/vue-table-state#state-table) and [React](/api/react-table-state#state-table).

## Read and change it {#the-handle-and-the-state}

:::: vue

A component inside `<AsTableRoot>` gets the state from `useTableContext()`. Its parts are refs:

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

In the template of the page itself, the slot has the same values without `.value`: `<AsTableRoot v-slot="{ totalCount, setFieldFilter }">`. It has the functions too.

::: warning Write a new value, do not change the old one
`state.sorters.value.push(…)` and `state.pagination.value.page = 2` load no rows. Write a new array or object: `state.pagination.value = { ...state.pagination.value, page: 2 }`.
:::

::::

::: react

A component inside `<AsTableRoot>` has two hooks. `useTableContext()` gives the **handle**, which changes the table. `useTableState()` reads what it shows:

```tsx
// src/quick-views.tsx
import { useTableContext, useTableState } from "@atscript/react-table";

export function QuickViews() {
  const table = useTableContext();
  const total = useTableState((state) => state.totalCount);

  function showOpen() {
    table.set({
      filters: { status: [{ type: "eq", value: ["open"] }] },
      sorters: [{ field: "due", direction: "asc" }],
    });
  }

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

- `table.set` takes any of the first list above, and what you leave out stays. There are functions for single steps too, such as `setFieldFilter(path, conditions)`.
- The handle is the same object at every render. In an event handler, `table.getState()` is the state of that moment.
- Give `useTableState` a function that picks what you show: one value, or a new object of several. The component renders again only when that changes. If it picks the whole `state`, it renders at every change of the table.

:::

## The table follows by itself {#change}

Never ask for the rows after a change. The table sees each change, wherever it comes from: the filter dialog, your button, a link, a saved view. It asks once for all changes made together, and goes back to the first page after a new filter. [What asks for the rows again](./refresh#state-changes-that-invalidate) has the list.

`query()` is for one case: the rows on the **server** have changed. See [Refresh and Failures](./refresh).

## From outside of the table {#from-outside}

::: vue

A page that has `<AsTableRoot>` in its own template reaches the state through a ref:

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { computed, useTemplateRef } from "vue";
import { AsTable, AsTableRoot } from "@atscript/vue-table";

const root = useTemplateRef<InstanceType<typeof AsTableRoot>>("root");
const total = computed(() => root.value?.state.totalCount.value ?? 0);
</script>

<template>
  <header>
    <h1>Orders ({{ total }})</h1>
    <button type="button" @click="root?.state.showConfigDialog()">Settings</button>
  </header>
  <AsTableRoot ref="root" url="/api/orders">
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

A page around the table makes the handle itself, with `useTable`. It takes the options of `<AsTableRoot>`:

```tsx
// src/orders-page.tsx
import { AsTable, AsTableRoot, useTable, useTableState } from "@atscript/react-table";

export function OrdersPage() {
  const table = useTable({ url: "/api/orders" });
  const total = useTableState((state) => state.totalCount, table);
  return (
    <>
      <header>
        <h1>Orders ({total})</h1>
        <button type="button" onClick={() => table.showConfigDialog()}>
          Settings
        </button>
      </header>
      <AsTableRoot table={table}>
        <AsTable />
      </AsTableRoot>
    </>
  );
}
```

One handle belongs to one `<AsTableRoot>`. The other options, such as `limit`, go into `useTable` then; `types`, `components` and `controls` stay at `<AsTableRoot>`.

:::

## Hold a part in your page {#models-your-page-holds}

When the page needs a part all the time, for example to store the sorting, let the page hold it:

::: vue

The type of the filters is in `@atscript/ui-table`. Install it to name the type:

```vue
<script setup lang="ts">
import { ref } from "vue";
import type { SortControl } from "@atscript/ui";
import type { FieldFilters } from "@atscript/ui-table";
import { AsTable, AsTableRoot } from "@atscript/vue-table";

const filters = ref<FieldFilters>({ status: [{ type: "eq", value: ["open"] }] });
const sorters = ref<SortControl[]>([{ field: "due", direction: "asc" }]);
</script>

<template>
  <p>{{ Object.keys(filters).length }} columns filtered</p>
  <AsTableRoot url="/api/orders" v-model:filters="filters" v-model:sorters="sorters">
    <AsTable />
  </AsTableRoot>
</template>
```

- There is a `v-model` for `filters`, `filterFields`, `sorters`, `grouping`, `searchTerm`, `ignoreSortersWhenSearched`, `pagination`, `columnNames`, `columnWidths`, `selectedRows`, `querySelection` and [`urlQuery`](./url-state).
- Without `v-model`, `:filters="…"` says only how the table **starts**.
- Here too: write a new array or object, and do not change the old one.

:::

::: react

```tsx
import { useState } from "react";
import { AsTable, AsTableRoot, type SortControl } from "@atscript/react-table";

export function OrdersPage() {
  const [sorters, setSorters] = useState<SortControl[]>([{ field: "due", direction: "asc" }]);
  return (
    <>
      <p>{sorters.length} columns sorted</p>
      <AsTableRoot
        url="/api/orders"
        defaultFilters={{ status: [{ type: "eq", value: ["open"] }] }}
        sorters={sorters}
        onSortersChange={setSorters}
      >
        <AsTable />
      </AsTableRoot>
    </>
  );
}
```

Each part has three props, here for `sorters`: `defaultSorters` says how the table starts, `sorters` holds it in your page, and `onSortersChange` tells of a change. The others are `filters`, `filterFields`, `grouping`, `searchTerm`, `ignoreSortersWhenSearched`, `pagination`, `columnNames`, `columnWidths`, `selectedRows` and `querySelection`.

:::

::: warning The table owns its state
It changes at once and tells your page afterwards. A page that ignores the change undoes nothing. To take a change back, write the old value into the table.
:::

With [saved views](./presets) the view of the user replaces these start values.

## Options that can change later {#which-options-follow-the-last-render}

| Option                                                                                                                                                             | A new value                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| `forceFilters`, `forceSorters`, `alwaysSelected`, `rows`, `blockQuery`, `queryRows`, `rowActions`, `selectAllMatching`, `timeZone`, `weekStart`, `refreshOnAction` | is used at once                                  |
| `url`, `limit`, `queryFn`, `preset`, `urlQuerySync`, `displayColumns`, `columns`, `clientFactory` and all others                                                   | is ignored: the table read them when it was made |

::: vue

To change one of the second row, give `<AsTableRoot>` another `:key`, for example `:key="url"`: that makes a new table. `types`, `components` and `controls` are read once too. The console warns in development when `url` or another one of the named options changes.

:::

::: react

To change one of the second row, give `<AsTableRoot>` another `key`, for example `key={url}`: that makes a new table. The console warns in development.

Functions are followed: the table calls your callbacks of the last render, and so `queryFn`, `rowValueFn` and `resolveHref`, if they were there at the first render. `types`, `components` and `controls` are followed too, but make them outside of the component, or in `useMemo`. The same is true for rows made while rendering, `rows={orders.map(toRow)}`: see [What Stays the Same](/guide/react-renders).

:::

## Next steps

- [Filters](./filtering), [Sorting](./sorting), [Pages](./pagination): each part in detail
- [Your Own Table UI](./own-ui): show the rows without `<AsTable>`
- [The Table in the Address](./url-state): keep the state in the address
