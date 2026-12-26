---
description: Rows as cards, a list or a custom table in your own design, without our table on the page, also for a phone - loading, sorting, search, selection and actions stay in the package (headless).
---

# Your Own Table UI

`<AsTableRoot>` does everything a table does: it loads the rows, filters, sorts, turns pages, keeps the selection and runs
actions. It renders no rows, only its dialogs. What stands inside it is up to you: `<AsTable>`, parts of your own, or
both.

| You want                         | Take                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------ |
| other cells, another dialog      | stay with `<AsTable>`: [Replace Parts of a Table](/tables/customization)                   |
| cards, a list, a map             | the state of the table, on this page                                                       |
| a chart                          | [Your Own Chart](/tables/own-charts)                                                       |
| totals in cards or groups        | [Totals in Your Own Design](/tables/own-totals)                                            |
| a `<table>` with your own markup | [with Vue](/tables/own-table-vue), [with React](/tables/own-table-react)                   |
| the same model without a table   | nothing of this: read the rows with the [HTTP client](https://db.atscript.dev/http/client) |

## Cards {#cards-or-a-list}

::: vue

The slot of `<AsTableRoot>` gives you the state of the table:

```vue
<!-- src/OrderCards.vue -->
<script setup lang="ts">
import { AsFilters, AsTableRoot } from "@atscript/vue-table";
import OrderPages from "./OrderPages.vue";
import StatusFilter from "./StatusFilter.vue";

const FIELDS = ["id", "status", "total", "due"];
</script>

<template>
  <AsTableRoot
    v-slot="{ results, loading, queryError, metadataError, query }"
    url="/api/orders"
    :always-selected="FIELDS"
    :limit="12"
  >
    <StatusFilter />
    <AsFilters />
    <p v-if="metadataError ?? queryError" role="alert">
      The orders did not load.
      <button v-if="!metadataError" type="button" @click="query()">Try again</button>
    </p>
    <p v-else-if="!loading && !results.length">No orders here.</p>
    <ul :aria-busy="loading">
      <li v-for="order in results" :key="String(order.id)">
        <h3>Order {{ order.id }}</h3>
        <p>{{ order.status }}, {{ order.total }} EUR, due {{ order.due }}</p>
      </li>
    </ul>
    <OrderPages />
  </AsTableRoot>
</template>
```

:::

::: react

`useTableState` reads the state of the table, in any component inside `<AsTableRoot>`:

```tsx
// src/OrderCards.tsx
import { AsFilters, AsTableRoot, useTableContext, useTableState } from "@atscript/react-table";
import { OrderPages } from "./OrderPages";
import { StatusFilter } from "./StatusFilter";

const FIELDS = ["id", "status", "total", "due"];

export function OrderCards() {
  return (
    <AsTableRoot url="/api/orders" alwaysSelected={FIELDS} limit={12}>
      <StatusFilter />
      <AsFilters />
      <Cards />
      <OrderPages />
    </AsTableRoot>
  );
}

function Cards() {
  const table = useTableContext();
  const orders = useTableState((state) => state.results);
  const loading = useTableState((state) => state.loading);
  const noTable = useTableState((state) => state.metadataError);
  const failed = useTableState((state) => state.queryError);

  if (noTable) return <p role="alert">The orders did not load.</p>;
  if (failed) {
    return (
      <p role="alert">
        The orders did not load. <button onClick={() => void table.query()}>Try again</button>
      </p>
    );
  }
  if (!loading && orders.length === 0) return <p>No orders here.</p>;
  return (
    <ul aria-busy={loading}>
      {orders.map((order) => (
        <li key={String(order.id)}>
          <h3>Order {String(order.id)}</h3>
          <p>
            {String(order.status)}, {String(order.total)} EUR, due {String(order.due)}
          </p>
        </li>
      ))}
    </ul>
  );
}
```

Select one value for each `useTableState`, or a new object of several. The component renders again when that value changes.
If you select the whole `state`, it renders again at every change of the table.

:::

- **Name the fields you show** in `alwaysSelected`. The table asks the server only for the visible columns, and a user may
  hide one in the settings or with a saved view.
- **Show both errors.** `queryError`: the rows did not load, and `query()` asks again. `metadataError`: the table does not
  know its columns.
- `loading` is `true` while rows are on the way that the user waits for. The old ones stay until then.

For the look of a card, take the [cards](https://vunor.atscript.dev/guide/cards) of Vunor, or CSS of your own.

## A filter of your own {#filters-of-your-own}

Write the filter into the state. The table loads the rows by itself, and the address and the saved views follow:

::: vue

```vue
<!-- src/StatusFilter.vue -->
<script setup lang="ts">
import { computed } from "vue";
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();
const status = computed({
  get: () => String(state.filters.value.status?.[0]?.value[0] ?? ""),
  set: (value) =>
    value
      ? state.setFieldFilter("status", [{ type: "eq", value: [value] }])
      : state.removeFieldFilter("status"),
});
</script>

<template>
  <select v-model="status" aria-label="Status">
    <option value="">Any status</option>
    <option value="open">Open</option>
    <option value="paid">Paid</option>
    <option value="shipped">Shipped</option>
  </select>
</template>
```

:::

::: react

```tsx
// src/StatusFilter.tsx
import { useTableContext, useTableState } from "@atscript/react-table";

export function StatusFilter() {
  const table = useTableContext();
  const status = useTableState((state) => state.filters.status?.[0]?.value[0]);

  function choose(value: string) {
    if (value) table.setFieldFilter("status", [{ type: "eq", value: [value] }]);
    else table.removeFieldFilter("status");
  }

  return (
    <select
      aria-label="Status"
      value={String(status ?? "")}
      onChange={(event) => choose(event.target.value)}
    >
      <option value="">Any status</option>
      <option value="open">Open</option>
      <option value="paid">Paid</option>
      <option value="shipped">Shipped</option>
    </select>
  );
}
```

:::

Lists of conditions, dates and a dialog are in [Filter Controls of Your Own](/tables/own-filters).

## Pages

::: vue

```vue
<!-- src/OrderPages.vue -->
<script setup lang="ts">
import { computed } from "vue";
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();
const page = computed(() => state.pagination.value.page);
const pages = computed(() =>
  Math.max(1, Math.ceil(state.totalCount.value / state.pagination.value.itemsPerPage)),
);

function go(to: number) {
  state.pagination.value = { ...state.pagination.value, page: to };
}
</script>

<template>
  <nav aria-label="Pages">
    <button type="button" :disabled="page <= 1" @click="go(page - 1)">Previous</button>
    {{ page }} of {{ pages }}
    <button type="button" :disabled="page >= pages" @click="go(page + 1)">Next</button>
  </nav>
</template>
```

:::

::: react

```tsx
// src/OrderPages.tsx
import { useTableContext, useTableState } from "@atscript/react-table";

export function OrderPages() {
  const table = useTableContext();
  const { page, itemsPerPage } = useTableState((state) => state.pagination);
  const total = useTableState((state) => state.totalCount);
  const pages = Math.max(1, Math.ceil(total / itemsPerPage));
  const go = (to: number) => table.set({ pagination: { page: to, itemsPerPage } });

  return (
    <nav aria-label="Pages">
      <button disabled={page <= 1} onClick={() => go(page - 1)}>
        Previous
      </button>{" "}
      {page} of {pages}{" "}
      <button disabled={page >= pages} onClick={() => go(page + 1)}>
        Next
      </button>
    </nav>
  );
}
```

:::

More about pages, and a page size the user chooses: [Pages](/tables/pagination#build-your-own-pagination).

## Our behavior for one part {#the-composables}

What our components do can be used without them:

::: vue

| For                                              | Composable                                                      |
| ------------------------------------------------ | --------------------------------------------------------------- |
| a search box                                     | [`useTableSearch`](/api/vue-table-state#usetablesearch)         |
| the arrow keys in an input move through the rows | [`useTableNavBridge`](/api/vue-table-state#usetablenavbridge)   |
| a filter dialog                                  | [`useTableFilter`](/api/vue-table-state#usetablefilter)         |
| an input of the filter bar                       | [`useAsFilterField`](/api/vue-table-state#useasfilterfield)     |
| the words on a filter chip                       | [`useConditionFormat`](/api/vue-table-state#useconditionformat) |
| the values a column has                          | [`useDistinctPicker`](/api/vue-table-state#usedistinctpicker)   |
| a list of customers to choose from               | [`useValueHelpTable`](/api/vue-table-state#usevaluehelptable)   |
| buttons for actions                              | [`useTableActions`](/api/vue-table-state#usetableactions)       |
| the export                                       | [`useTableExport`](/api/vue-table-state#usetableexport)         |

:::

::: react

| For                                 | Hook                                           |
| ----------------------------------- | ---------------------------------------------- |
| a search box                        | `useTableSearch()`                             |
| the filter bar, and one field of it | `useAsFilterBar()`, `useAsFilterField(column)` |
| a filter dialog                     | `useTableFilter(column)`                       |
| the words on a filter chip          | `useConditionFormat()`                         |
| buttons for actions                 | `useAsActionsToolbar()`                        |
| the menu of saved views             | `useAsPresetPicker()`                          |
| the export                          | `useTableExport()`                             |

All are in the [reference](/api/react-table-state).

:::

## Next steps

- [The State of a Table](/tables/state): all it holds, and how to change it
- [Fields a Cell Needs](/tables/extra-fields)
- [Selection](/tables/selection#custom-selection-controls), with checkboxes of your own
