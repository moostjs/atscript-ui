# Your own rows and filters

`<AsTableRoot>` loads, filters, sorts, selects and runs actions, and renders no rows, only its dialogs. What stands inside is yours. Only write the state; the table loads by itself. First look at [customization.md](customization.md): often one cell or a class is enough. Numbers, charts and groups: [totals.md](totals.md). React: this file for the rules, the code in [react-own-ui.md](react-own-ui.md).

## Cards

```vue
<!-- src/OrderCards.vue -->
<script setup lang="ts">
import { AsFilters, AsTableRoot } from "@atscript/vue-table";
import TablePages from "./TablePages.vue";

const FIELDS = ["id", "status", "total", "due"];
</script>

<template>
  <AsTableRoot
    v-slot="{ results, loading, queryError, metadataError, query }"
    url="/api/orders"
    :always-selected="FIELDS"
    :limit="12"
  >
    <AsFilters />
    <p v-if="metadataError ?? queryError" role="alert">
      The orders did not load.
      <button v-if="!metadataError" type="button" @click="query()">Try again</button>
    </p>
    <p v-else-if="!loading && !results.length">No orders here.</p>
    <ul :aria-busy="loading">
      <li v-for="order in results" :key="String(order.id)">
        Order {{ order.id }}: {{ order.status }}, {{ order.total }} EUR, due {{ order.due }}
      </li>
    </ul>
    <TablePages />
  </AsTableRoot>
</template>
```

- **Name every field you show in `alwaysSelected`**: else a user who hides a column, or a saved view, empties the card.
- Show both errors. `query()` helps for `queryError` only.
- Texts with labels, money and dates as our cells write them: `cellText(row, column)` of the slot or the state, `column` from `allColumns`.

## A `<table>` of your own (Vue)

The component that shows the rows calls `useTableRenderer()`, **once for each table**: it says how rows are selected and where actions go, and returns the columns to draw. Without it there are no actions for a row and no "all matching rows".

```vue
<!-- src/OrdersTable.vue, inside <AsTableRoot> -->
<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";
import {
  ROW_ACTIONS_PATH,
  resolveRowActions,
  useTableContext,
  useTableRenderer,
} from "@atscript/vue-table";

const { state } = useTableContext();
// functions, so that they can change; also rowSelectable, rowDelete, columns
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
      <!-- renderedResults: in the order shown -->
      <tr v-for="(row, index) in state.renderedResults.value" :key="String(row.id)">
        <td>
          <input
            type="checkbox"
            :aria-label="`Select order ${row.id}`"
            :checked="state.isPkSelected(state.rowValueFn(row))"
            @change="state.toggleRow(row, index, 'multi')"
          />
        </td>
        <!-- cellBindings: classes, styles, attributes of @ui.table.* -->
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

- The component of a cell in place of its text: `<component :is="resolveCellComponent(column, context)" :row="row" :column="column" />`, `context` from `useTableContext()`; it makes its own `<td>`.
- Arrow keys, widths and dragging belong to `<AsTable>`. In your table they are your work.
- A table that loads while scrolling: `window: true`, then `loadRange(skip, limit)`, `dataAt(index)`, `loadingAt(index)`, `errorAt(index)`; write `topIndex` and `viewportRowCount`.

## Filters of your own

One select for one column:

```vue
<!-- src/StatusFilter.vue, inside <AsTableRoot> -->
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
  </select>
</template>
```

- **Your date picker in our dialog**: `controls.filterInput`. Take over `filterType === "date"` with a condition of one value, and give all other cases to `<AsFilterInput>` with the same props. A date can be a word such as `today-6`: leave it to ours.
- **Your dialog**: `controls.filterDialog` with `useTableFilter(column, state)` (React `useTableFilter(column)`), a **copy** of the filter of one column: `conditions` (at least one empty one), `availableConditions`, `filterType`, `addCondition()`, `updateCondition(index, change)`, `removeCondition(index)`, `shortcuts` + `applyShortcut(shortcut)` for dates, `picked` (values chosen from a list: show them too), `clear()`, `apply()`, `column` (pass it to `<AsFilterInput>`) and `hint` (show it: an amount in cents needs one currency first). Then `closeFilterDialog()`. Give the dialog the column's path as key.
- **The values a column offers**: `state.valuePickers.mode(column)` gives `"options"` (`state.valuePickers.boundColumn(column).options`, filter by `value`, not `key`), `"distinct"` (`useDistinctPicker(column)`: `search(text)`, `results` with `__value` and `__label`, `more`), `"dictionary"` (`useValueHelpTable(info)`) or `undefined`. `useAsFilterField(column)`, in Vue and React, has all of it.
- **An input that takes a pasted list** (cells of a spreadsheet, `1, 2, 3`): `useAsFilterField(column)` and one line in the paste event, `if (paste(event.clipboardData?.getData("text") ?? "")) event.preventDefault()`. Not from the text of the input afterwards: the browser drops line breaks, and `type="number"` makes `123` of `1 2 3`. Show `pasteResult.message` with `role="status"` and `undoPaste()` while `pasteResult.canUndo`; what does not fit is in `search`, and `commitTyped()` on Enter reads it again. Also `pasteAsOne()` (`canUseAsOne`), `onPasteKey(event)` for Ctrl+Z, `linkNote`. In your dialog `filter.paste(index, text)` and `filter.pasteNote`. Without a table: `splitFilterValues(text, column)` of `@atscript/ui-table`.
- `parseColumnFilterInput(text, column)` for an amount in cents: pass `state.valuePickers.filterColumn(column)` (React `useTableFilter(column).column`), which knows the digits.
- What filters the table, in words, each with `clear()`: `useFilterSummary()` (`items`, `count`, `text`, `label`). Our bar as one such line: `<AsFilters fold>`, folded below 640 px, `v-model:folded` to decide it yourself; slot `#fold-trigger`.
- Words of a condition for a chip: `useConditionFormat(state).formatCondition(column, condition)`.
- A search box outside of the rows whose arrow keys move through them: `useTableNavBridge()`, `onKeydown` (React `onKeyDown`).
