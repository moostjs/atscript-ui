# Columns

## Choice and order

A table shows all columns of the type, by `@ui.table.order`, then in the order of the fields. For one page give a list of paths, choice and order in one:

- Vue `:column-names="['id', 'due', 'status', 'total']"`, React `defaultColumnNames={[…]}`.
- An unknown or hidden path is left out; an empty list means all.
- `@ui.table.exclude` in the type: no column for anybody, and no filter or sorting.
- **A column that is not shown is no secret**: everybody who may read the table can ask for the field.

Users drag heads, hide columns in their menu and bring them back in the settings: put a button with `showConfigDialog("columns")` on the page, it is the only way for the keyboard, and the good one for a finger: rows are dragged there by their grip or moved with buttons. What they change is gone after a reload, unless you offer [saved views](presets.md) or hold `columnNames` and `columnWidths` in your page.

Head: `@meta.label`; its tooltip: `@meta.description`.

## Widths

- `@ui.table.width '12em'`: any CSS length; `em` grows with the text of the table, `px` stays. Without it the width follows from the type, the length of the label and `@expect.maxLength`, in `em`, up to 24.6: whole heads, numbers up to `1,234,567.00`, amounts such as `CHF 1,234,567.00`. So set it only to make a column narrower or wider than that, not for a larger text.
- `@ui.table.fill` on one column: it takes the space that is left, its width is the least one. If it is hidden, the next visible one with the annotation takes over. Give all columns lengths then: `auto` or `fit-content` in one squeezes them on a narrow screen.
- A user pulls the edge, down to `columnMinWidth`; a double click or "Fit width" in the menu fits the text; "Reset width" brings yours back. What the user chose is in pixels.
- Less for the user: `reorderable={false}`, `resizable={false}`, `columnMenu={{ sort: true }}` of `<AsTable>`.

## A column the server does not have

The tax, from the total of the row. It can be moved, hidden and kept in a saved view, but never filtered or searched, and the server never hears of it.

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { AsTable, AsTableRoot, type DisplayColumnDef } from "@atscript/vue-table";

const tax = (row: Record<string, unknown>) => Number(row.total) * 0.19;
const displayColumns: DisplayColumnDef[] = [
  { key: "tax", label: "Tax", width: "8em", sortable: "local", sortValue: tax },
];
</script>

<template>
  <AsTableRoot url="/api/orders" :display-columns="displayColumns" :always-selected="['total']">
    <AsTable>
      <template #cell-tax="{ row }">{{ tax(row).toFixed(2) }}</template>
    </AsTable>
  </AsTableRoot>
</template>
```

React: the same options, and `cells={{ tax: ({ row }) => tax(row).toFixed(2) }}` on `<AsTable>`; list and cells outside of the component.

| Option                                |                                                                                                                                                            |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `key`                                 | its path. Not the path of a field                                                                                                                          |
| `label`, `width`                      |                                                                                                                                                            |
| `order`                               | among the numbers of `@ui.table.order`; without it last                                                                                                    |
| `sortable: "local"`, `sortValue(row)` | **sorts only the page on the screen**, or all rows with local `rows`; never in an `<AsWindowTable>` with a server. Without `sortValue` it takes `row[key]` |
| `component`, `type`                   | a cell of `components`, or one of ours for `row[key]`                                                                                                      |

- `alwaysSelected` loads the fields it reads.
- Read once. An export leaves it out without a formatter: [export.md](export.md).
- To sort and filter over all rows it has to come from the server: a computed column of a view (`@db.compute`, skill `atscript-db`). `@db.compute.host` (filled by the controller) is a normal column without filter and sorting.
