---
description: Give a cell or a card the fields it needs without a column for each - next to the column with @ui.table.selectWith, or for the whole table with alwaysSelected.
---

# Fields a Cell Needs

A table asks the server for the visible columns, and nothing more. So a cell that shows the city below the name of the customer finds no `city` in its row, unless there is a column for it. There are two ways to ask for more.

## With the column {#fetching-sibling-fields-a-cell-needs}

Name the fields above the one whose cell needs them:

```atscript
// src/customer.as
@db.table 'customers'
export interface Customer {
    @meta.id
    id: number

    @meta.label 'Customer'
    @ui.table.component 'nameAndCity'
    @ui.table.selectWith 'city' // [!code highlight]
    @ui.table.selectWith 'vip'
    name: string

    @ui.table.exclude // [!code highlight]
    city: string

    @ui.table.exclude
    vip?: boolean
}
```

`city` and `vip` come with each row while the column "Customer" is visible. With `@ui.table.exclude` they have no column of their own. Leave it out if they should have one.

The cell reads them from the row:

::: vue

```vue
<!-- src/NameAndCity.vue -->
<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";

defineProps<{ row: Record<string, unknown>; column: ColumnDef }>();
</script>

<template>
  <td>
    {{ row.name }} <span v-if="row.vip" title="Important customer">★</span>
    <small>{{ row.city }}</small>
  </td>
</template>
```

```vue
<!-- src/CustomersPage.vue -->
<script setup lang="ts">
import { AsTable, AsTableRoot } from "@atscript/vue-table";
import NameAndCity from "./NameAndCity.vue";

const components = { nameAndCity: NameAndCity };
</script>

<template>
  <AsTableRoot url="/api/customers" :components="components">
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/customers-page.tsx
import { AsTable, AsTableRoot, type AsCellComponentProps } from "@atscript/react-table";

function NameAndCity({ row, cellProps }: AsCellComponentProps) {
  return (
    <td {...cellProps}>
      {String(row.name)} {row.vip === true && <span title="Important customer">★</span>}
      <small>{String(row.city ?? "")}</small>
    </td>
  );
}

const components = { nameAndCity: NameAndCity };

export const CustomersPage = () => (
  <AsTableRoot url="/api/customers" components={components}>
    <AsTable />
  </AsTableRoot>
);
```

:::

- One line for each field. A field inside an object is `'address.city'`; the object itself, only if it has `@db.json`.
- This also works for a cell that you write [right at the table](./customization#slots), and for the [functions of the type](./annotations#ui-table-fn-—-dynamic-column-annotations) that look at other fields.
- The field with the currency or the unit of a number, and the text of `@ui.valueLabel`, come by themselves.

## For the whole table {#alwaysselected}

Cards, a [display column](./display-columns), `rowClass`, a [status](./customization#status) or an [action of yours](./row-actions) have no field to put the annotation on. Then name the fields at the table:

::: vue

```vue
<script setup lang="ts">
import { AsTable, AsTableRoot } from "@atscript/vue-table";
</script>

<template>
  <AsTableRoot url="/api/orders" :column-names="['id', 'total']" :always-selected="['status']">
    <AsTable :row-class="(row) => ({ 'is-shipped': row.status === 'shipped' })" />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { AsTable, AsTableRoot } from "@atscript/react-table";

export const Orders = () => (
  <AsTableRoot url="/api/orders" defaultColumnNames={["id", "total"]} alwaysSelected={["status"]}>
    <AsTable rowClass={(row) => (row.status === "shipped" ? "is-shipped" : undefined)} />
  </AsTableRoot>
);
```

:::

These fields come with every row, whatever columns the user chooses. Another list loads the rows again.

## A field the user may not see {#hidden}

If the server hides a field from this user, the table does not ask for it, and your cell finds nothing in the row. So write a cell that works without it. The table cannot protect a field: what is in the row can be read in the browser, also without a column. See [Fields Hidden by Role](./hidden-fields).

## Next steps

- [Cells of Your Own](./custom-cells)
- [Your Own Table UI](./own-ui): cards with `alwaysSelected`
- [Columns the Server Does Not Know](./display-columns)
