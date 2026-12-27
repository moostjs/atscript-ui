---
description: A page with a table of orders in Vue and React - filters, column settings and pages - the parts it is made of, and how annotations in the type change it.
---

# Your First Table

This page makes a table of orders that users can filter, sort and rearrange. You need an address that serves the orders. [A Server for Tables and Forms](/guide/server) has a complete one at `/api/orders`, and the examples here go on from it.

## The page

::: vue

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { AsFilters, AsTable, AsTableRoot, createDefaultCellTypes } from "@atscript/vue-table";
import TablePages from "./TablePages.vue";

const types = createDefaultCellTypes();
</script>

<template>
  <AsTableRoot
    v-slot="{ showConfigDialog }"
    url="/api/orders"
    :types="types"
    :filter-fields="['status', 'due']"
  >
    <div class="toolbar">
      <AsFilters />
      <button type="button" @click="showConfigDialog()">Settings</button>
    </div>
    <AsTable />
    <TablePages />
  </AsTableRoot>
</template>

<style scoped>
.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>
```

:::

::: react

```tsx
// src/orders-page.tsx
import {
  AsFilters,
  AsTable,
  AsTableRoot,
  createDefaultCellTypes,
  useTableContext,
} from "@atscript/react-table";
import { TablePages } from "./table-pages";

const types = createDefaultCellTypes(); // outside of the component

export function OrdersPage() {
  return (
    <AsTableRoot url="/api/orders" types={types} defaultFilterFields={["status", "due"]}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
        <AsFilters />
        <Settings />
      </div>
      <AsTable />
      <TablePages />
    </AsTableRoot>
  );
}

function Settings() {
  const table = useTableContext();
  return (
    <button type="button" onClick={() => table.showConfigDialog()}>
      Settings
    </button>
  );
}
```

:::

`TablePages` is a component of yours with the buttons "Back" and "Next". The table has none of its own: copy the one from [Pages](./pagination#build-your-own-pagination). Without it, only the first 25 rows can be reached.

::: picture
![The page: the title Orders with the button Settings, two filters, a table with six orders, and below it Back, Page 1 of 22, and Next.](/pictures/tables-first.webp)

What a user can do on this page.

1. **Filter:** [type](./filtering#what-a-user-can-type) into the bar.
2. **Set more conditions** in the [dialog](./filtering#dialog) of a field.
3. **Open the [settings](./config-dialog#the-settings):** show and hide columns, choose other filters, sort by several columns.
4. **Click on the head of a column** to sort by it, filter it or hide it. Dragging the head moves the column, dragging its edge changes the width.
5. **Turn the pages** with your buttons.

:::

## The parts

| Part            | What it does                                                                                                                                             |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<AsTableRoot>` | loads the columns and rows of `url`, and holds the [state](./state). It shows only its dialogs, which it loads when they are first opened                |
| `types`         | which component shows which kind of cell. `createDefaultCellTypes()` has [one for each](./cells). Without `types`, every cell is a plain text            |
| `<AsFilters>`   | one input for each path in the filter fields. It has no element around them, so put it into one that lays them out, as above. See [Filters](./filtering) |
| `<AsTable>`     | the table. For thousands of rows without pages take [`<AsWindowTable>`](./window-table)                                                                  |

Everything inside `<AsTableRoot>` can read the state and change it, a component of yours too. Two tables on a page have two roots.

## Change the columns

The columns come from the type on the server. To change them, change the type:

```atscript
// src/order.as
@meta.label 'Order'
@db.table 'orders'
export interface Order {
    @meta.id
    @db.default.increment
    @meta.label 'No.'
    @ui.table.width '6em' // [!code highlight]
    id: number

    @meta.label 'Status'
    @ui.literalLabel 'open', 'Open' // [!code highlight]
    @ui.literalLabel 'paid', 'Paid'
    status: 'open' | 'paid' | 'shipped'

    @meta.label 'Due'
    @meta.description 'The day the goods leave the house' // [!code highlight]
    due: string.day

    @meta.label 'Total'
    @db.amount.currency 'EUR'
    total: decimal

    @meta.label 'Note'
    @ui.table.exclude // [!code highlight]
    note?: string

    // the other fields stay as they are
}
```

The number gets a narrow column, the status its [labels](./value-labels), the head of "Due" a tooltip, and the note no column. [Table Annotations](./annotations) has all of them.

Order and choice of the columns are the user's to change. To show fewer at the start, give the table the list: see [Columns](./config-dialog).

::: warning A column that is not shown is not a secret
`@ui.table.exclude` and the list of columns are for the eye. Everybody who may read the table can ask the server for the field. Hide it [on the server](./hidden-fields#server).
:::

## If something does not show

- **An error in place of the table:** the table asks for [`/api/orders/meta`](https://db.atscript.dev/http/meta) first. Open this address in the browser: it has to answer with JSON. If the page itself answers, the request did not reach your server.
- **"401" or "403":** the server wants a sign-in. Cookies are sent; for a token in a header see [Sign the Requests](/forms/references#authenticated-fetches-clientfactory).
- **No row, and no error:** the list is empty, or a filter is on. `<AsTable>` then says so, with a button to clear the filters.

## Next steps

- [The State of a Table](./state): read and change it from your code
- [Filters](./filtering), [Sorting](./sorting) and [Search](./search)
- [Actions](./actions): buttons for the rows
- [The Table in the Address](./url-state): a reload keeps the view
