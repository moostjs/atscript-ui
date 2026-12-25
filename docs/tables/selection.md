---
description: Let users pick rows of a table with checkboxes, clicks or keys - read the choice in your page, keep it across pages, refuse single rows with a reason, and draw checkboxes of your own.
---

# Selection

Users pick rows, and a button does something with them: an [action](./actions) of the server, or one of your page. Turn it on with `select`, and hold the picked rows in your page if you need them there:

::: vue

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { ref } from "vue";
import { AsTable, AsTableRoot } from "@atscript/vue-table";

const ids = ref<unknown[]>([]);
</script>

<template>
  <p>{{ ids.length }} orders selected: {{ ids.join(", ") }}</p>
  <AsTableRoot v-model:selected-rows="ids" url="/api/orders" :row-value-fn="(row) => row.id">
    <AsTable select="multi" />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/orders-page.tsx
import { useState } from "react";
import { AsTable, AsTableRoot } from "@atscript/react-table";

export function OrdersPage() {
  const [ids, setIds] = useState<unknown[]>([]);
  return (
    <>
      <p>
        {ids.length} orders selected: {ids.join(", ")}
      </p>
      <AsTableRoot
        url="/api/orders"
        rowValueFn={(row) => row.id}
        selectedRows={ids}
        onSelectedRowsChange={setIds}
      >
        <AsTable select="multi" />
      </AsTableRoot>
    </>
  );
}
```

:::

| `select`   | The user                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------------ |
| `"none"`   | cannot select. This is the default                                                                     |
| `"single"` | picks one row, with its checkbox or a click. Another one takes its place, a second click takes it back |
| `"multi"`  | picks any number. A box in the head picks all rows of the page                                         |

A change to `"none"` empties the selection.

## Rows or keys {#key}

`rowValueFn` says what is kept for a picked row. Return the key, as above, if your page works with keys, or if picked rows may no longer be loaded, as with `"persist"` below.

Without it, your page gets the rows themselves. The table knows a row again by its key, the `@meta.id` of the type, so the selection stays after a request. The new rows then take the place of the old ones in it: your page hears of a change at each refresh, also at a [silent one](./refresh#silent-live-refresh), while something is picked.

**Rows without a key need `rowValueFn`:** [local rows](./local-rows), and those of a type without `@meta.id`. Without it, the selection is gone as soon as the table gets other row objects.

For a key of several fields, return one text, such as `` `${row.year}/${row.number}` ``. Actions can still find the loaded rows by it.

## After a new request {#persistence}

`selectionPersistence` of `<AsTableRoot>` says what becomes of the selection when other rows are shown, after a filter, on another page or after a refresh:

| Value                 | The selection                                                        |
| --------------------- | -------------------------------------------------------------------- |
| `"trim"`, the default | keeps the rows that are there again. The rest is dropped             |
| `"persist"`           | keeps everything, so that a user can collect rows from several pages |
| `"clear"`             | is emptied                                                           |

::: warning Rows that nobody sees
With `"persist"`, rows are still selected that a filter has hidden, or that somebody else or an action of the server has deleted. Only a row deleted with the table's own [Delete](./actions#delete) is taken out. Show the number near the button, with a way to empty the selection: `clearSelection()` of the table. The question of an action names the number too, if its text has a `$N`.
:::

In a [window table](./window-table), `"trim"` keeps only the rows around the view after a refresh, also after an action. Take `"persist"` there if users collect rows.

To pick all rows that match a filter, also those that were never loaded, see [Select All Matching Rows](./select-all-matching).

## Rows that cannot be picked {#per-row-selectability}

`rowSelectable` is asked for each row. Return `true`, `false`, or a text that says why not:

::: vue

```vue
<AsTable
  select="multi"
  :row-selectable="(row) => (row.status === 'shipped' ? 'Shipped already' : true)"
/>
```

:::

::: react

```tsx fragment
<AsTable
  select="multi"
  rowSelectable={(row) => (row.status === "shipped" ? "Shipped already" : true)}
/>
```

:::

The checkbox is pale. The text is its tooltip, a tap or a click on it shows the text beside it, and screen readers read it. No click, no key and no box in the head picks such a row. A row that was picked before stays picked, and rows that your code writes into `selectedRows` are not checked. If the function reads a field that has no visible column, ask for it with [`alwaysSelected`](./extra-fields#alwaysselected).

This is help for the user, not a rule. What an order allows is decided [on the server](./action-availability).

## Clicks and keys {#row-click-vs-checkbox}

By default a click anywhere on a row picks it. If a click should open something, let only the checkbox pick:

::: vue

```vue
<AsTable select="multi" select-on="control" />
```

:::

::: react

```tsx fragment
<AsTable select="multi" selectOn="control" />
```

:::

| The user                     | `"row"`, the default                                                                | `"control"`                                           |
| ---------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------- |
| clicks a row                 | picks it, or takes it back                                                          | makes it the active row                               |
| clicks its checkbox          | the same                                                                            | picks it, or takes it back                            |
| double-clicks a row          | runs its [main action](./row-actions#row-level-default-action); the selection stays | runs its main action                                  |
| moves with the arrows, Space | picks the active row                                                                | picks the active row                                  |
| Enter                        | picks the active row                                                                | runs its main action. If there is none, picks the row |

`@row-click` in Vue and `onRowClick` in React of `<AsTable>` tell your page of a click on a row, in both cases.

## The box in the head {#what-the-header-checkbox-acts-on}

It stands for the rows of the page, not for all that match:

| It is  | When                                 | A click                                              |
| ------ | ------------------------------------ | ---------------------------------------------------- |
| empty  | no row of the page is picked         | picks all rows of the page                           |
| a dash | some are                             | picks the others, too                                |
| ticked | all are, except those that cannot be | takes them all back. Rows of other pages stay picked |

[`<AsWindowTable>`](./window-table) shows this box only when all rows are loaded. Before that, it would pick rows that the user has not seen. With [`selectAllMatching`](./select-all-matching#window) it is there from the start.

## From your code {#read-and-write}

| State                                                 | What it is                                                                               |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `selectedRows`                                        | what `rowValueFn` gave for each picked row, else the rows. Write a new list to change it |
| `selectedCount`                                       | the number to show. It is also right for all matching rows, when `selectedRows` is empty |
| `isPkSelected(key)`                                   | is this one picked?                                                                      |
| `selectedRowObjects`                                  | the picked rows that are loaded, whole                                                   |
| `clearSelection()`                                    | empties it                                                                               |
| `selectAll(rows)`, `deselectAll(rows)`, `toggleAll()` | pick loaded rows, take them back, or do what the box in the head does                    |

How to reach them is in [The State of a Table](./state#the-handle-and-the-state).

## Checkboxes of your own {#custom-selection-controls}

::: vue

Two slots of `<AsTable>` and `<AsWindowTable>` stand in the column of the checkboxes:

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { AsTable, AsTableRoot } from "@atscript/vue-table";
</script>

<template>
  <AsTableRoot url="/api/orders" :row-value-fn="(row) => row.id">
    <AsTable select="multi">
      <template #header-__select="{ state, toggle, selectedCount }">
        <input
          v-if="state"
          type="checkbox"
          :checked="state === 'all'"
          :indeterminate="state === 'some'"
          aria-label="Select all rows"
          @change="toggle"
        />
        <span v-else>{{ selectedCount }}</span>
      </template>
      <template #cell-__select="{ row, selected, selectable, reason, toggle }">
        <input
          type="checkbox"
          :checked="selected"
          :disabled="!selectable"
          :title="reason"
          :aria-label="`Select order ${row.id}`"
          @click.stop
          @change="toggle"
        />
      </template>
    </AsTable>
  </AsTableRoot>
</template>
```

:::

::: react

Two props of `<AsTable>` and `<AsWindowTable>` stand in the column of the checkboxes:

```tsx
// src/orders-page.tsx
import { AsTable, AsTableRoot } from "@atscript/react-table";

export const OrdersPage = () => (
  <AsTableRoot url="/api/orders" rowValueFn={(row) => row.id}>
    <AsTable
      select="multi"
      renderSelectHeader={({ state, toggle, selectedCount }) =>
        state ? (
          <input
            type="checkbox"
            checked={state === "all"}
            ref={(box) => {
              if (box) box.indeterminate = state === "some";
            }}
            aria-label="Select all rows"
            onChange={toggle}
          />
        ) : (
          <span>{selectedCount}</span>
        )
      }
      renderSelectCell={({ row, selected, selectable, reason, toggle }) => (
        <input
          type="checkbox"
          checked={selected}
          disabled={!selectable}
          title={reason}
          aria-label={`Select order ${row.id}`}
          onClick={(event) => event.stopPropagation()}
          onChange={toggle}
        />
      )}
    />
  </AsTableRoot>
);
```

:::

- **Stop the click.** Otherwise it is a click on the row as well, which takes the row back at once.
- `state` in the head is missing while there is nothing to pick all of, as in a long window table.
- With `"single"` there is a column with checkboxes too, but none in the head. Both get more than shown here, for [all matching rows](./select-all-matching#banner-and-slots).

## Next steps

- [Actions](./actions)
- [Select All Matching Rows](./select-all-matching)
- [Export](./export) reads all rows of the filter, not the selected ones
