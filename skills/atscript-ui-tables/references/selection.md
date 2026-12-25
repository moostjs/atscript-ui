# Selection

`select="multi"` (or `"single"`) on `<AsTable>`, and a key for each row on the root:

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { ref } from "vue";
import { AsTable, AsTableRoot } from "@atscript/vue-table";

const ids = ref<unknown[]>([]);
</script>

<template>
  <p>{{ ids.length }} orders selected</p>
  <AsTableRoot v-model:selected-rows="ids" url="/api/orders" :row-value-fn="(row) => row.id">
    <AsTable select="multi" />
  </AsTableRoot>
</template>
```

React: `rowValueFn={(row) => row.id} selectedRows={ids} onSelectedRowsChange={setIds}`, with `useState<unknown[]>([])`.

**Keys or rows.** `rowValueFn` returns the key: `selectedRows` holds keys, also of rows that are no longer loaded. Without it, it holds the rows: the table compares them by `@meta.id`, and after each request, a silent refresh too, the new rows take the place of the old ones, so the model changes. Local `rows` and a type without `@meta.id` need `rowValueFn`, else other row objects empty the selection. For a key of several fields return one text: `` `${row.year}/${row.number}` ``.

## After a new request

`selectionPersistence` of the root: `"trim"` (default) keeps the rows that are there again, `"persist"` everything, to collect from several pages, `"clear"` nothing. With `"persist"` rows stay selected that a filter hides, or that somebody else or an action of the server has deleted (the table's own Delete takes its row out): show the number and a button for `clearSelection()`. In a window table `"trim"` keeps only the rows around the view after a refresh, also after an action: take `"persist"` there to collect rows. A change of `select` to `"none"` empties the selection.

## Clicks and rows that cannot be picked

- A click anywhere on a row picks it. `selectOn="control"`: only the checkbox does, a click makes the row active, and Enter runs its main action.
- `rowSelectable={(row) => (row.status === "shipped" ? "Shipped already" : true)}` on `<AsTable>`: `false` or the reason. It is no rule: values your code writes into `selectedRows` are not checked. Fields without a column: `alwaysSelected`.
- The box in the head stands for the rows **of the page**. Rows of other pages stay as they are.

## From your code

| State                                                                                                       |                                                         |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `selectedRows`                                                                                              | what `rowValueFn` gave, else the rows; write a new list |
| `selectedCount`                                                                                             | the number to show, right for all matching rows too     |
| `selectedRowObjects`                                                                                        | the picked rows that are loaded                         |
| `isPkSelected(key)`, `isRowSelectable(row, index)`                                                          | the second gives `{ ok, reason }`                       |
| `clearSelection()`, `selectAll(rows)`, `deselectAll(rows)`, `toggleAll()`, `toggleRow(row, index, "multi")` |                                                         |

**Checkboxes of your own**: Vue slots `#cell-__select="{ row, selected, selectable, reason, toggle }"` and `#header-__select="{ state, toggle, selectedCount }"`; React `renderSelectCell`, `renderSelectHeader` with the same. `state` is `"none"`, `"some"`, `"all"`, or missing when there is nothing to pick all of. Give each checkbox a name, call `toggle` on change, and **stop the click** (`@click.stop`), else the row takes it back at once.

## All matching rows

The user filters 3,000 orders and runs one action on all of them; the page has loaded 25. The table then selects by the filter, not by keys.

```vue
<AsTableRoot
  url="/api/orders"
  :row-value-fn="(row) => row.id"
  select-all-matching
  @action="onAction"
>
  <AsTableActions />
  <AsTable select="multi" />
</AsTableRoot>
```

After the box in the head is ticked, a line above the rows offers "Select all 3000 matching". It appears only when an action for several rows has `queryTarget` in its `@DbAction` options on the server (`queryTarget: { maxRows: 5000 }`), rows come from `url` (no `queryFn`, no `rows`), the total is known, and `rowActions` does not hide the action.

- **Limit rows and action on the server first**: a request with a filter reaches every row the user may list.
- `trigger` counts on the server, asks with that number (`$N` in `promptText`), and runs. If the number is another one by now, it asks once more. Only the number is compared: for something final let the rule of the action test each row.
- An action without `queryTarget`, or with a lower `maxRows`, is disabled with the reason. What each row allows is decided by the server, which skips rows.
- Tell the user the outcome. `ids` is empty; `result.target?.summary` is there when the method returns it:

```ts fragment
if (result.ok && result.kind === "backend" && result.target?.summary) {
  const { matched, processed, skipped, failed, aborted } = result.target.summary;
  message = `${processed} of ${matched}, ${skipped.length} left out, ${failed.length} failed`;
  if (aborted) message += `. It stopped early: ${aborted.message}`;
}
```

- `selectedRows` is `[]` meanwhile. `selection` is `{ mode: "ids", ids, count }` or `{ mode: "query", query, excluded, total, count }`: `excluded` are rows the user took out again.
- A new filter or search drops it (`@selection-reset` / `onSelectionReset`); sorting, paging and a refresh keep it; an action that worked empties it. `selectionPersistence` has no part in it.
- Your own line: Vue slot `#selection-banner="{ selection, selectAllMatching, clearSelection }"`, React `renderSelectionBanner({ kind, text, selectAllMatching, clearSelection })`. Elsewhere: `canSelectAllMatching`, `selectAllMatching()` of the state.
