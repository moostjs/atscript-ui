---
description: Add a column that is no field on the server - a profit, a link, a small chart - calculated in the browser, sorted in the loaded page, or filled by your server.
---

# Columns the Server Does Not Know

The profit of an order is its total less its cost, and the server has no field for it. Such a column can come from the browser or from the server:

| The column                                              | Do this                                                                             |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| is for one screen, and the row has all it needs         | `displayColumns`, below                                                             |
| should be sorted and filtered over all rows             | a [computed column](https://db.atscript.dev/views/computed-columns) in the database |
| comes from another service, or is wanted in many places | a [field that your server fills](#host-computed-columns)                            |

## A column of the browser {#display-only-columns}

Give it a key and a label, and say what goes into its cells:

::: vue

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { AsTable, AsTableRoot, type DisplayColumnDef } from "@atscript/vue-table";

const profit = (row: Record<string, unknown>) => Number(row.total) - Number(row.cost);

const displayColumns: DisplayColumnDef[] = [
  { key: "profit", label: "Profit", width: "8em", sortable: "local", sortValue: profit },
];
</script>

<template>
  <AsTableRoot
    url="/api/orders"
    :display-columns="displayColumns"
    :always-selected="['total', 'cost']"
  >
    <AsTable>
      <template #cell-profit="{ row }">{{ profit(row).toFixed(2) }}</template>
    </AsTable>
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/orders-page.tsx
import {
  AsTable,
  AsTableRoot,
  type AsCells,
  type AsRow,
  type DisplayColumnDef,
} from "@atscript/react-table";

const profit = (row: AsRow) => Number(row.total) - Number(row.cost);

const displayColumns: DisplayColumnDef[] = [
  { key: "profit", label: "Profit", width: "8em", sortable: "local", sortValue: profit },
];
const cells: AsCells = { profit: ({ row }) => profit(row).toFixed(2) };

export const OrdersPage = () => (
  <AsTableRoot url="/api/orders" displayColumns={displayColumns} alwaysSelected={["total", "cost"]}>
    <AsTable cells={cells} />
  </AsTableRoot>
);
```

:::

`alwaysSelected` asks for the two fields, also when the user has hidden their columns: see [Fields a Cell Needs](./extra-fields).

The user can hide the column, move it, and keep it in a [saved view](./presets). The settings mark it as "client". The table never asks the server for it, and it cannot be filtered or searched.

| Option      | What it does                                                                                  |
| ----------- | --------------------------------------------------------------------------------------------- |
| `key`       | the path of the column. It must not be the path of a field                                    |
| `label`     | the head                                                                                      |
| `width`     | the width at the start: a CSS length                                                          |
| `order`     | the place, among the numbers of `@ui.table.order`. Without it, the column stands last         |
| `sortable`  | `"local"`: the user can sort by it, [within limits](#sortable-local). Otherwise not           |
| `sortValue` | what is sorted by. Without it, `row[key]`, which is empty unless your rows have it            |
| `component` | the name of [a cell in `components`](./custom-cells#by-name), in place of a cell at the table |
| `type`      | the type of [our cell](./cells), for `row[key]`. Default `"text"`                             |

The list is read once, when the table is made. An [export](./export#columns) leaves these columns out unless you say what to write.

## Sort by it {#sortable-local}

The browser can only sort the rows it has:

- **In a table with pages, only the page on the screen is sorted**, not all orders. Say so near the table, or leave `sortable` out: the largest profit may be on another page.
- In a table of [rows you already have](./local-rows), all rows are sorted.
- [`<AsWindowTable>`](./window-table) with a server offers no such sorting.

If the user sorts by several columns, all of them count, in their order.

## A column that your server fills {#host-computed-columns}

A value from another service, such as the number of unread messages, belongs on the server. Declare it in a view, with `@db.compute.host`, and fill it in the controller: [Fields Your Server Fills](https://db.atscript.dev/views/host-computed).

```atscript
// src/order-row.as
import { Order } from './order'

@db.view 'order_rows'
@db.view.for Order
export interface OrderRow extends Order {
    @meta.label 'Unread'
    @ui.table.width '6em'
    @db.compute.host 'id'
    unread?: number.int
}
```

For the table it is a column like any other, with its label, its cell and its place in the export. Only sorting and filtering are missing: the server refuses them for such a field. If the user may not see the field that it is made from, the column is not there.

## Next steps

- [Cells of Your Own](./custom-cells)
- [Export](./export#columns): the column in the file
- [Rows You Already Have](./local-rows)
