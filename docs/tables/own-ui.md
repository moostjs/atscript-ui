---
outline: deep
framework: vue
counterpart: /tables/own-ui-react
---

# Your Own Table UI with Vue

`<AsTableRoot>` has everything a table does — filters, sorting, paging, selection, actions, presets, the
address — and renders nothing of it. What is inside is up to you: our components, yours, or both. A table
without `<AsTable>` is a **renderless** one.

| You want                                | Take                                                                             |
| --------------------------------------- | -------------------------------------------------------------------------------- |
| Other cells or headers                  | slots, `types`, `components`: [Custom Cells](/tables/custom-cells)               |
| Another dialog, menu or row action cell | the `controls` map: [Customization](/tables/customization#controls-map-controls) |
| Cards, a list, a map                    | the slot of `<AsTableRoot>`: [below](#cards-or-a-list)                           |
| A `<table>` of your own                 | `useTableContext()` and `useTableRenderer()`: [below](#a-table-of-your-own)      |
| Only our behaviour for one part         | the composables: [below](#the-composables)                                       |

## Cards, or a list

The slot of `<AsTableRoot>` gets the whole state. Rows have the fields of the visible columns only;
`alwaysSelected` asks for the ones your markup needs:

```vue
<script setup lang="ts">
import { AsFilters, AsTableRoot } from "@atscript/vue-table";
import TablePagination from "./TablePagination.vue";
</script>

<template>
  <AsTableRoot
    url="/db/users"
    :always-selected="['avatar', 'firstName', 'lastName']"
    :limit="12"
    v-slot="{ results, querying }"
  >
    <div class="filters"><AsFilters /></div>
    <section :aria-busy="querying">
      <article v-for="user in results" :key="String(user.id)">
        <img :src="String(user.avatar)" alt="" />
        <h3>{{ user.firstName }} {{ user.lastName }}</h3>
      </article>
    </section>
    <TablePagination />
  </AsTableRoot>
</template>
```

## A table of your own

A component inside `<AsTableRoot>` gets the table with `useTableContext()`. The one that renders the rows calls
`useTableRenderer()`, once for each table: it tells the table how rows are selected and whether there is a column
for the row actions, and returns the columns to render.

```vue
<script setup lang="ts">
import { computed } from "vue";
import type { ColumnDef } from "@atscript/ui";
import {
  ROW_ACTIONS_PATH,
  resolveRowActions,
  useTableContext,
  useTableRenderer,
} from "@atscript/vue-table";

const { state } = useTableContext();
const columns = useTableRenderer({ select: () => "multi", rowActionsColumn: () => "last" });
const rows = computed(() => state.renderedResults.value);

const sortOf = (column: ColumnDef) =>
  state.sorters.value.find((sorter) => sorter.field === column.path)?.direction;

function sortBy(column: ColumnDef) {
  const direction = sortOf(column) === "asc" ? "desc" : "asc";
  state.sorters.value = [{ field: column.path, direction }];
}

function actionsOf(row: Record<string, unknown>) {
  const { default: main, others, rows: forRows, extra } = resolveRowActions(state, row);
  return [...(main ? [main] : []), ...others, ...forRows, ...extra];
}
</script>

<template>
  <p v-if="state.queryError.value" role="alert">{{ state.queryError.value.message }}</p>
  <table v-else :aria-busy="state.querying.value">
    <thead>
      <tr>
        <th />
        <th v-for="column in columns" :key="column.path">
          <button v-if="column.sortable" type="button" @click="sortBy(column)">
            {{ column.label }} {{ { asc: "▲", desc: "▼" }[sortOf(column)!] }}
          </button>
          <template v-else>{{ column.label }}</template>
        </th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="(row, index) in rows" :key="String(row.id)">
        <td>
          <input
            type="checkbox"
            aria-label="Select row"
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

- `state.cellText` gives the text our cells show, `state.cellBindings` what `@ui.table.classes`, `styles` and
  `attr` say. To render a cell with its component instead, use
  [`resolveCellComponent`](/api/vue-table#resolvecellcomponent-column-ctx).
- `state.actions.trigger` runs an action as ours do: it asks, shows the form of an action with an input, follows
  a link. The dialogs for it come from `<AsTableRoot>`.
- Only write state: the table asks for the rows itself. See
  [Change the state, and the table follows](/tables/#change-the-state-and-the-table-follows).

## The composables

What our components do is there without them, for the one part you replace:

| For                                              | Composable                                                              |
| ------------------------------------------------ | ----------------------------------------------------------------------- |
| A search box                                     | [`useTableSearch`](/api/vue-table#usetablesearch)                       |
| Arrows and Enter in an input move the active row | [`useTableNavBridge`](/api/vue-table#usetablenavbridge)                 |
| A filter dialog: a draft of one column's filter  | [`useTableFilter`](/api/vue-table#usetablefilter-column-state)          |
| A choice of the values a column has              | [`useDistinctPicker`](/api/vue-table#usedistinctpicker-column-opts)     |
| A value help dialog                              | [`useValueHelpTable`](/api/vue-table#usevaluehelptable-info-opts)       |
| The words of filter chips                        | [`useConditionFormat`](/api/vue-table#useconditionformat-state-opts)    |
| Buttons for actions                              | [`useTableActions`](/api/vue-table#usetableactions)                     |
| Export                                           | [`useTableExport`](/api/vue-table#usetableexport-ctx)                   |
| Presets                                          | [`usePresets`](/api/vue-table#usepresets-options)                       |
| The address                                      | [`useTableUrlQuery`](/api/vue-table#usetableurlquery-route-router-opts) |

Not even `<AsTableRoot>`: `useTable()` or `createStaticTableState()` make the state, and `provideTableContext()`
hands it to `<AsTable>` or to your components. See the [API reference](/api/vue-table#composables-table-root).

## Next steps

- [Customization](/tables/customization) — slots and maps, when `<AsTable>` stays.
- [Fetching sibling fields a cell needs](/tables/custom-cells#fetching-sibling-fields-a-cell-needs) — fields that
  are no columns.
