# Pages, one long scrollbar, sorting, search

## Pages

`<AsTable>` shows one page and has no buttons for others. Copy this pager and put it inside `<AsTableRoot>`.

Vue:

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

React:

```tsx
// src/table-pages.tsx
import { useTableContext, useTableState } from "@atscript/react-table";

export function TablePages() {
  const table = useTableContext();
  const { page, itemsPerPage } = useTableState((state) => state.pagination);
  const total = useTableState((state) => state.totalCount);
  const last = Math.max(1, Math.ceil(total / itemsPerPage));
  const go = (to: number, size = itemsPerPage) =>
    table.set({ pagination: { page: to, itemsPerPage: size } });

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
        onChange={(event) => go(1, Number(event.target.value))}
      >
        {[10, 25, 50, 100].map((n) => (
          <option key={n}>{n}</option>
        ))}
      </select>
    </nav>
  );
}
```

`limit` is the size at the start. When the server does not count (`totalCountKnown` is `false`), `totalCount` is one more than the rows seen: show "100+"; the buttons still work.

## Thousands of rows

`<AsWindowTable>` in place of `<AsTable>`: one scrollbar over all rows, loaded in blocks as they come into view. No pager.

**The box around it needs a height**, else few rows or none show:

```vue
<div style="height: 70vh"><AsWindowTable /></div>
```

- In a flex column `flex: 1; min-height: 0` does it. Or say the height in rows: `rows={15}` exactly so many, also when empty; `minRows` at least; `maxRows` at most, as high as its rows when they are fewer (the full height until the first rows are there), or lower when its box is lower.
- `rowHeight` (32) is the least height; all rows are alike, one cell cannot grow alone.
- `blockSize` of the root is the size of a request; `limit` means nothing here.
- The box in the head that picks all rows is there only when all are loaded, or with `selectAllMatching`.
- `state.results` has only the rows around the view. A column of your own cannot be sorted here, except with local `rows`.
- Cells are used again for other rows while scrolling: a cell with a state needs a key ([cells.md](cells.md#a-cell-with-a-state-of-its-own)).

|                    | `<AsTable>`            | `<AsWindowTable>`                 |
| ------------------ | ---------------------- | --------------------------------- |
| Good for           | working through a list | looking through thousands of rows |
| "Page 3" in a link | yes                    | no                                |
| Row heights        | any                    | all alike                         |

The state is the same: change the tag, and the rest of the page stays.

## Sorting

- The menu of a column sorts by **this column alone** and drops every other sorting; the direction that is on takes it off. Several columns: the tab "Sorters" of the settings, `showConfigDialog("sorters")`.
- At the start: Vue `:sorters="[{ field: 'due', direction: 'asc' }]"`, React `defaultSorters`. From code: write `sorters`. A sorting that always comes first: `forceSorters` ([data.md](data.md#filters-the-user-cannot-remove)).
- The server sorts over all rows. Lists, objects and `@db.compute.host` fields cannot be sorted. Labels and texts of codes: sorted by the stored value.
- Atscript DB adds the key, so equal rows do not show on two pages; a server of your own has to do the same. Empty values first or last: `@db.sort.nulls 'last'`.

## Search

The table has no search box. The server decides which columns are searched: `@db.index.fulltext 'orders_search'` (whole words, best matches first) or `@db.column.searchable` (parts of words, no ranking). **With neither the server ignores the text and returns all rows**, so show the box only when `tableDef.searchable`.

Vue:

```vue
<!-- src/OrderSearch.vue -->
<script setup lang="ts">
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();
</script>

<template>
  <input
    v-if="state.tableDef.value?.searchable"
    v-model="state.searchTerm.value"
    type="search"
    aria-label="Search the orders"
    @keydown.enter="state.queryImmediate()"
  />
</template>
```

React:

```tsx
// src/order-search.tsx
import { useTableContext, useTableSearch, useTableState } from "@atscript/react-table";

export function OrderSearch() {
  const table = useTableContext();
  const searchable = useTableState((state) => state.tableDef?.searchable);
  const { inputProps } = useTableSearch();
  if (!searchable) return null;
  return (
    <input
      type="search"
      aria-label="Search the orders"
      {...inputProps}
      onKeyDown={(event) => {
        if (event.key === "Enter") void table.queryImmediate();
      }}
    />
  );
}
```

The table waits 500 ms after the last letter; `queryImmediate()` does not. Filters stay on: a row has to match both.

**Best matches first.** Any sorting replaces the ranking of a search. `ignoreSortersWhenSearched` on the root (React: `defaultIgnoreSortersWhenSearched`) leaves the user's sorting out while a text is searched for; it comes back with the empty box, and a sorting chosen during a search counts. `forceSorters` always stay. Only for a search that ranks (`@db.index.fulltext`), else the order is arbitrary.
