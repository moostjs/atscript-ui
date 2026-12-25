---
description: Render your own table element with Vue - columns, sorting, selection and row actions from the package, markup of yours.
framework: vue
counterpart: /tables/own-table-react
---

# Your Own `<table>` with Vue

Build the `<table>` yourself when `<AsTable>` cannot give you the markup you need. Loading, sorting, selection and actions
still come from the package. First look at [Replace Parts of a Table](/tables/customization): often one cell or a class is
enough.

A component inside `<AsTableRoot>` gets the table with `useTableContext()`. The one that shows the rows calls
`useTableRenderer()`, once for each table. It says how rows are selected and where the actions go, and returns the columns
to show:

```vue
<!-- src/OrdersTable.vue -->
<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";
import {
  ROW_ACTIONS_PATH,
  resolveRowActions,
  useTableContext,
  useTableRenderer,
} from "@atscript/vue-table";

const { state } = useTableContext();
const columns = useTableRenderer({ select: () => "multi", rowActionsColumn: () => "last" });

const sortOf = (column: ColumnDef) =>
  state.sorters.value.find((sorter) => sorter.field === column.path)?.direction;

function sortBy(column: ColumnDef) {
  const direction = sortOf(column) === "asc" ? "desc" : "asc";
  state.sorters.value = [{ field: column.path, direction }];
}

function actionsOf(row: Record<string, unknown>) {
  const { default: main, others, rows, extra } = resolveRowActions(state, row);
  return [...(main ? [main] : []), ...others, ...rows, ...extra];
}
</script>

<template>
  <p v-if="state.metadataError.value ?? state.queryError.value" role="alert">
    The orders did not load.
  </p>
  <table v-else :aria-busy="state.loading.value">
    <thead>
      <tr>
        <th />
        <th
          v-for="column in columns"
          :key="column.path"
          :aria-sort="sortOf(column) && (sortOf(column) === 'asc' ? 'ascending' : 'descending')"
        >
          <button
            v-if="state.sortableColumns.value.includes(column)"
            type="button"
            @click="sortBy(column)"
          >
            {{ column.label }}
          </button>
          <template v-else>{{ column.label }}</template>
        </th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="(row, index) in state.renderedResults.value" :key="String(row.id)">
        <td>
          <input
            type="checkbox"
            :aria-label="`Select order ${row.id}`"
            :checked="state.isPkSelected(state.rowValueFn(row))"
            @change="state.toggleRow(row, index, 'multi')"
          />
        </td>
        <td
          v-for="column in columns"
          :key="column.path"
          v-bind="state.cellBindings(row, column, index)"
        >
          <template v-if="column.path === ROW_ACTIONS_PATH">
            <button
              v-for="action in actionsOf(row)"
              :key="action.name"
              type="button"
              :disabled="!!action.disabledReason"
              :title="action.disabledReason"
              @click="state.actions.trigger(action, { row, event: $event })"
            >
              {{ action.label }}
            </button>
          </template>
          <template v-else>{{ state.cellText(row, column) }}</template>
        </td>
      </tr>
    </tbody>
  </table>
</template>
```

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { AsFilters, AsTableRoot } from "@atscript/vue-table";
import OrderPages from "./OrderPages.vue";
import OrdersTable from "./OrdersTable.vue";
</script>

<template>
  <AsTableRoot url="/api/orders">
    <AsFilters />
    <OrdersTable />
    <OrderPages />
  </AsTableRoot>
</template>
```

`OrderPages.vue` is in [Your Own Table UI](/tables/own-ui#pages).

## What each part does

| Part                                 | Gives                                                                                                                |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `state.renderedResults`              | the rows, in the order to show them                                                                                  |
| `state.sortableColumns`              | the columns a user can sort by here                                                                                  |
| `state.cellText(row, column)`        | the text our cells show: labels, dates and amounts in the [language of the user](/tables/cells#cell-locale)          |
| `state.cellBindings(row, column, i)` | classes, styles and attributes from [`@ui.table.*`](/tables/annotations)                                             |
| `state.toggleRow(row, i, "multi")`   | selects the row, or takes it out. A row that [cannot be selected](/tables/selection#per-row-selectability) stays out |
| `resolveRowActions(state, row)`      | the actions this row has, for this user                                                                              |
| `state.actions.trigger(action, …)`   | runs one as our cells do: it asks, shows the form, follows a link                                                    |

- To show a cell with its component in place of a text, use
  [`resolveCellComponent`](/api/vue-table#resolvecellcomponent-column-ctx).
- **Only write to the state.** After a new sorting the table loads the rows itself. See
  [The State of a Table](/tables/state).
- The dialogs for questions, forms and settings come from `<AsTableRoot>`.
- The keyboard inside of the rows, column widths and dragging are part of `<AsTable>`. In a table of yours they are your
  work. Native buttons and checkboxes, as above, can be reached with Tab.

## Next steps

- [Your Own Table UI](/tables/own-ui): cards, filters and pages
- [Dialogs of Your Own](/tables/own-dialogs)
- [`@atscript/vue-table`](/api/vue-table): all composables and the state
