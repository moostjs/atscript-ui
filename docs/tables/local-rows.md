---
description: A table without a server - give it an array and its columns, and search, sort and page in memory. What works, and what does nothing.
---

# Rows You Already Have

A page that has all its rows, such as the lines of an order it has loaded, can show them in a table without an address. Sorting, searching and paging then run in the browser.

::: vue

```vue
<!-- src/OrderLines.vue -->
<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";
import { AsTable, AsTableRoot, createDefaultCellTypes } from "@atscript/vue-table";

defineProps<{ lines: { id: number; product: string; pieces: number }[] }>();

const same = { sortable: true, filterable: false, nullable: false };
const columns: ColumnDef[] = [
  { path: "product", label: "Product", type: "text", order: 1, ...same },
  { path: "pieces", label: "Pieces", type: "number", order: 2, ...same },
];
const types = createDefaultCellTypes();
</script>

<template>
  <AsTableRoot
    v-slot="{ state }"
    :rows="lines"
    :columns="columns"
    :search-paths="['product']"
    :types="types"
    :limit="10"
  >
    <input v-model="state.searchTerm.value" type="search" aria-label="Search the lines" />
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/order-lines.tsx
import {
  AsTable,
  AsTableRoot,
  createDefaultCellTypes,
  useTableSearch,
  type ColumnDef,
} from "@atscript/react-table";

interface Line {
  id: number;
  product: string;
  pieces: number;
}

const same = { sortable: true, filterable: false, nullable: false };
const columns: ColumnDef[] = [
  { path: "product", label: "Product", type: "text", order: 1, ...same },
  { path: "pieces", label: "Pieces", type: "number", order: 2, ...same },
];
const types = createDefaultCellTypes();

export function OrderLines({ lines }: { lines: Line[] }) {
  return (
    <AsTableRoot<Line>
      rows={lines}
      columns={columns}
      searchPaths={["product"]}
      types={types}
      limit={10}
    >
      <Search />
      <AsTable />
    </AsTableRoot>
  );
}

function Search() {
  const { inputProps } = useTableSearch();
  return <input type="search" aria-label="Search the lines" {...inputProps} />;
}
```

:::

| Option        | Default   | Meaning                                                                                                       |
| ------------- | --------- | ------------------------------------------------------------------------------------------------------------- |
| `rows`        | required  | the rows. Give another array when they change. The table shows it at once, and keeps the page and the sorting |
| `columns`     | required  | the columns. Read once                                                                                        |
| `searchPaths` | no search | the fields that the search text is looked for in, without regard to case. Read once                           |
| `localSort`   | `true`    | sorts the rows. `false` keeps the order of the array. Read once                                               |
| `limit`       | `25`      | rows on a page. For more than that you need [the buttons for pages](./pagination#build-your-own-pagination)   |

`type` and `valueKind` of a column say how it is shown and sorted. Prices that are texts, `"9.50"`, need `valueKind: "decimal"`, or they are sorted as texts. All keys of a column are in the [reference](/api/ui-tables#columndef).

::: vue

Change the array by giving another one: `lines.value = [...lines.value, line]`. The table does not see a `push`.

:::

::: react

Rows made while rendering, as in `rows={orders.map(toRow)}`, are other rows at every render. Make them with `useMemo`: see [What Stays the Same](/guide/react-renders).

:::

## What works, and what does not

All that needs no server works as in every table: cells, the settings, the selection, the keyboard, `<AsWindowTable>`, [actions of your app](./row-actions). For the selection, give a [`rowValueFn`](./selection#key): the table does not know the key of these rows.

**Filters do nothing here.** Filter the array before you give it to the table, and leave `filterable` on `false`, so that no filter is offered. Saved views, the address, a `queryFn`, forced filters and forced sorting do nothing either, nor do `alwaysSelected`, `blockQuery`, `queryRows`, `refreshOnAction`, `weekStart` and `ignoreSortersWhenSearched`: there is no request that they could change. The console names what you have set in vain during development.

## Next steps

- [Built-in Cells](./cells): the values of `type`
- [Sorting](./sorting) and [Pages](./pagination)
- [Actions of One Screen](./row-actions): buttons that call your code
