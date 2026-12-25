---
description: Show a table page by page - buttons for the pages and the page size, when a table goes back to the first page, and tables whose number of rows is not known.
---

# Pages

`<AsTable>` loads and shows one page of rows, 25 by default. It has no buttons for the pages: they are often a part of your design system, and a few lines connect them.

## Buttons for the pages {#build-your-own-pagination}

A component inside `<AsTableRoot>` reads the page and the number of rows, and writes the page:

::: vue

```vue
<!-- src/TablePages.vue -->
<script setup lang="ts">
import { computed } from "vue";
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();
const page = computed(() => state.pagination.value.page);
const size = computed(() => state.pagination.value.itemsPerPage);
const last = computed(() => Math.max(1, Math.ceil(state.totalCount.value / size.value)));

function go(to: number) {
  state.pagination.value = { page: to, itemsPerPage: size.value };
}
function setSize(event: Event) {
  const itemsPerPage = Number((event.target as HTMLSelectElement).value);
  state.pagination.value = { page: 1, itemsPerPage };
}
</script>

<template>
  <nav aria-label="Pages">
    <button type="button" :disabled="page <= 1" @click="go(page - 1)">Back</button>
    Page {{ page }} of {{ last }}, {{ state.totalCount.value }} rows
    <button type="button" :disabled="page >= last" @click="go(page + 1)">Next</button>
    <select aria-label="Rows on a page" :value="size" @change="setSize">
      <option v-for="n in [10, 25, 50, 100]" :key="n" :value="n">{{ n }}</option>
    </select>
  </nav>
</template>
```

Put it next to the table: `<AsTableRoot url="/api/orders"><AsTable /><TablePages /></AsTableRoot>`.

:::

::: react

```tsx
// src/table-pages.tsx
import { useTableContext, useTableState } from "@atscript/react-table";

export function TablePages() {
  const table = useTableContext();
  const { page, itemsPerPage } = useTableState((state) => state.pagination);
  const total = useTableState((state) => state.totalCount);
  const last = Math.max(1, Math.ceil(total / itemsPerPage));
  const go = (to: number) => table.set({ pagination: { page: to, itemsPerPage } });

  return (
    <nav aria-label="Pages">
      <button type="button" disabled={page <= 1} onClick={() => go(page - 1)}>
        Back
      </button>{" "}
      Page {page} of {last}, {total} rows{" "}
      <button type="button" disabled={page >= last} onClick={() => go(page + 1)}>
        Next
      </button>
      <select
        aria-label="Rows on a page"
        value={itemsPerPage}
        onChange={(event) =>
          table.set({ pagination: { page: 1, itemsPerPage: Number(event.target.value) } })
        }
      >
        {[10, 25, 50, 100].map((n) => (
          <option key={n}>{n}</option>
        ))}
      </select>
    </nav>
  );
}
```

Put it next to the table: `<AsTableRoot url="/api/orders"><AsTable /><TablePages /></AsTableRoot>`.

:::

`limit` of `<AsTableRoot>` is the page size at the start. If the size is one of your choices, a user can also keep it in a [saved view](./preset-rules).

## What the table does by itself

- **Back to page 1** goes the table after a new filter, a new search and another page size.
- **It keeps the page** after another sorting, and after other columns.
- **Past the end** it goes to the last page, for example when somebody has deleted the last rows.
- **The old rows stay** until the new ones are there. `loading` of the state is `true` meanwhile.

::: tip Rows that move
Between page 1 and page 2 somebody may add an order at the top. Then the last row of page 1 shows again on page 2. That is so with all pages that are counted by number.
:::

## When the number of rows is not known {#astable-—-paginated}

A server can leave out the count, as it is slow on a very large table. It then has no `pages` in `crud` of [`/meta`](https://db.atscript.dev/http/meta#crud). The table asks for one row more than it shows, and so knows whether there is a next page:

- `totalCountKnown` of the state is `false`, and `totalCount` is one more than the rows seen so far. Show "100+" and not a total.
- The buttons above work: "Next" goes on until the last row was seen. From then on `totalCount` is right.

## Very long pages

A page of 500 rows is slow to draw. With `virtualRowHeight` the table draws only the rows in view:

::: vue

```vue
<AsTable :virtual-row-height="44" />
```

:::

::: react

```tsx fragment
<AsTable virtualRowHeight={44} />
```

:::

All rows then need this height, in pixels, and the table needs a box of a limited height around it that scrolls.

## Pages or one long scrollbar? {#choosing-a-mode}

|                                                      | `<AsTable>`                        | [`<AsWindowTable>`](./window-table)     |
| ---------------------------------------------------- | ---------------------------------- | --------------------------------------- |
| Loads                                                | one page                           | blocks of 100 rows, as the user scrolls |
| Good for                                             | working through a list, row by row | looking through thousands of rows       |
| "Page 3" as a [link](./url-state)                    | yes                                | no                                      |
| Height of a row                                      | any                                | the same for all                        |
| Box to select all rows in the head                   | selects the page                   | only when all rows are loaded           |
| [Sorting by a column of your own](./display-columns) | sorts the page                     | no                                      |

In doubt, start with `<AsTable>`. The state is the same, so you can change later.

## Next steps

- [The Table in the Address](./url-state): a reload opens the same page
- [Refresh and Failures](./refresh)
- [Pagination of your own look](./own-ui#pages): the same for cards
