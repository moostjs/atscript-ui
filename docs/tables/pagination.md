---
outline: deep
---

# Pagination & Virtualization

Two components render the rows of an `<AsTableRoot>`: `<AsTable>`, page by
page, and the virtualised `<AsWindowTable>`, which loads blocks as the user
scrolls. The state is the same — only the look and the way rows are loaded
differ.

## Choosing a mode

|                            | `<AsTable>` (paginated)                             | `<AsWindowTable>` (virtual)                                |
| -------------------------- | --------------------------------------------------- | ---------------------------------------------------------- |
| Row count it scales to     | hundreds to low thousands per page                  | tens of thousands or unbounded                             |
| Visible rows               | the whole page is in the DOM                        | only the viewport window (+ overscan)                      |
| Fetch unit                 | one page at a time                                  | blocks of `blockSize` rows                                 |
| Pagination control         | yours, over `pagination`                            | none — scroll is the controller                            |
| Best for                   | CRUD admin, value-help, lists you act on row-by-row | logs, ledgers, analytics drilldowns, infinite-scroll feels |
| Mounts the loading overlay | yes (`loading`)                                     | yes (`loading`) + per-row skeleton (`windowLoading`)       |

If you're not sure, start with `<AsTable>`. Swap to `<AsWindowTable>`
once you actually hit row counts where loading every page is wasteful.

## `<AsTable>` — paginated

The table has no pagination bar of its own: you put yours next to it, over
the `pagination` of the table.

::: vue

```vue
<AsTableRoot url="/db/tables/products" :limit="10">
  <AsTable />
  <TablePagination />
</AsTableRoot>
```

:::

::: react

```tsx fragment
<AsTableRoot url="/db/tables/products" limit={10}>
  <AsTable />
  <TablePagination />
</AsTableRoot>
```

:::

It is a `PaginationControl`:

```typescript
interface PaginationControl {
  page: number; // 1-based
  itemsPerPage: number;
}
```

Another one makes the table ask for that page. A filter, a search or another
`itemsPerPage` goes back to page 1 (the query of a filter or search edit
waits ~500ms, so the user can type freely); a sort change keeps the page.
When the rows shrink and the current page lies past the last one, the table
goes to the last page.

A source whose `/meta` lists no `pages` in `crud` reports no total. The
table then reads it with `query()` and pages on while rows follow:
`state.totalCountKnown` is `false`, and `state.totalCount` counts the rows
known so far, one more than loaded. Show it as `100+`, not as a total. Once
the last row is reached the count is the real one.

Selection, the main action of the active row and the `level="row"` toolbar
find the right row on **every page**. See
[Actions & Selection](/tables/actions#row-level-default-action).

### Build your own pagination

Any pagination component will do: it reads and writes `pagination`.

::: vue

```vue
<!-- TablePagination.vue -->
<script setup lang="ts">
import { computed } from "vue";
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();

const last = computed(() =>
  Math.max(1, Math.ceil(state.totalCount.value / state.pagination.value.itemsPerPage)),
);
const page = computed({
  get: () => state.pagination.value.page,
  set: (page) => {
    state.pagination.value = { ...state.pagination.value, page };
  },
});
</script>

<template>
  <nav aria-label="Pages">
    <button type="button" :disabled="page <= 1" @click="page--">Back</button>
    <span>Page {{ page }} of {{ last }}</span>
    <button type="button" :disabled="page >= last" @click="page++">Next</button>
  </nav>
</template>
```

:::

::: react

```tsx
// TablePagination.tsx
import { useTableContext, useTableState } from "@atscript/react-table";

export function TablePagination() {
  const table = useTableContext();
  const { page, itemsPerPage } = useTableState((state) => state.pagination);
  const total = useTableState((state) => state.totalCount);
  const last = Math.max(1, Math.ceil(total / itemsPerPage));
  const goTo = (next: number) => table.set({ pagination: { page: next, itemsPerPage } });
  return (
    <nav aria-label="Pages">
      <button type="button" disabled={page <= 1} onClick={() => goTo(page - 1)}>
        Back
      </button>
      <span>
        Page {page} of {last}
      </span>
      <button type="button" disabled={page >= last} onClick={() => goTo(page + 1)}>
        Next
      </button>
    </nav>
  );
}
```

:::

### Props of `<AsTable>`

- **`select="multi"`** — a column with checkboxes in front. A click on a
  row, `Space` / `Enter` on the active row and the select-all checkbox in
  the header (over the loaded rows) work at once. See
  [Selection](/tables/actions#selection).
- **`rowActionsColumn`** — `"first"`, `"last"` or `"merge-select"`: a locked
  column with the actions of each row. See
  [Actions & Selection](/tables/actions).
- **`columnMenu`** — `{ sort, filters, hide, resetWidth }`: the entries of
  the menu in the header.
- **`reorderable`** / **`resizable`** — column drag and resize. Default
  `true`.
- **`rowDelete`** — offers to delete a row, when the server lets the user
  (`tableDef.canRemove`).
- **`virtualRowHeight`** — renders only the rows in view of a long page, each
  as high as this, in px. `virtualOverscan` (default 5) is how many more are
  rendered past each end.

## `<AsWindowTable>` — virtualised

The same root with another table in it. The rows are loaded in blocks as they
scroll into view:

::: vue

```vue
<AsTableRoot url="/db/tables/big_logs" :block-size="200">
  <AsWindowTable :row-height="32" :min-rows="20" />
</AsTableRoot>
```

:::

::: react

```tsx fragment
<AsTableRoot url="/db/tables/big_logs" blockSize={200}>
  <AsWindowTable rowHeight={32} minRows={20} />
</AsTableRoot>
```

:::

### How fetching works

When the user has scrolled (`dragReleaseDebounceMs` after the last move of the
scrollbar, default 300 ms), the table loads the blocks that cover the rows in
view:

- A block starts at a multiple of `blockSize` (default 100).
- Rows that are loaded stay, by their place in the whole table, and are not
  asked for again until the query changes or `invalidate()` is called.
- A row that is still loading shows a placeholder.
- When a query lands — the first one, and each one after a filter, sort
  or search change — the table loads the rest of its viewport and the
  read-ahead rows below it right away, without waiting for a scroll, so a
  viewport taller than one block shows no leftover skeleton rows. Each
  block is requested once per query this way; a block that failed is
  asked for again on the next scroll or re-query.

### Touch

On a touch screen a drag on the rows keeps the direction it starts in: up
or down moves the rows, sideways scrolls a table wider than its container. A
dominantly sideways trackpad gesture scrolls sideways the same way.

### Filling the box

A box rarely holds a whole number of rows. The rows run to its bottom edge:
under the last whole row the table renders one more, cut off by the box.
The scrollbar, PageDown and keyboard navigation count whole rows only. A
click on the cut-off row acts on it where it is — the rows stay put, so a
double-click hits that row; the arrow keys onto it move the table one row so
it shows whole. Its checkbox is no Tab stop. At the end of the data the last
row is whole and there is no extra row.
A box sized from its rows (`rows`, or `minRows` / `maxRows` when they set
its height) leaves no band and gets no extra row.

### Tunables on `<AsWindowTable>`

| Prop               | Default         | Purpose                                                                              |
| ------------------ | --------------- | ------------------------------------------------------------------------------------ |
| `rowHeight`        | 32              | The height of every row, in px.                                                      |
| `rows`             | undefined       | Exactly so many rows high (wins over the two below).                                 |
| `minRows`          | undefined       | At least so many rows high; for a dialog that should never collapse.                 |
| `maxRows`          | undefined       | At most so many; for a table on a dashboard card.                                    |
| `select`           | `"none"`        | `"multi"`: a column with checkboxes.                                                 |
| `rowDelete`        | `false`         | Offers to delete a row.                                                              |
| `rowActionsColumn` | none            | `"first"` / `"last"` / `"merge-select"` — the row-actions column, as on `<AsTable>`. |
| `columnMenu`       | all             | The entries of the column menu.                                                      |
| `enterAction`      | `"main-action"` | `"toggle-select"`: Enter selects the row; for a table to pick from.                  |

### Tunables on `<AsTableRoot>` for windowed mode

| Prop                    | Default | Purpose                                                                 |
| ----------------------- | ------- | ----------------------------------------------------------------------- |
| `blockSize`             | 100     | Rows per request. `limit` is for pages, and says nothing here.          |
| `dragReleaseDebounceMs` | 300     | How long the table waits after the user stops scrolling before it asks. |

## State changes that invalidate

Both renderers share one rule: any change that affects the rows
re-queries (paginated mode) or invalidates the window cache and re-fetches
the visible range (windowed mode):

- `filters` / `residualFilters` / `searchTerm`
  (debounced 500ms): from page 1; the page resets at once.
- `itemsPerPage` of `pagination`: from page 1, unless the same write sets
  the `page` too.
- `sorters`: the page stays.
- `columnNames` only when the underlying projection (`$select`)
  changes: the page stays.

`mustRefresh` of the state is `true` while the rows shown do not answer the
filters and sorters any more — for a toolbar that wants to show it. The new
rows are asked for without your doing.

## Manual refresh

`query()` is for a refresh the user asks for, such as a button in the
toolbar:

::: vue

```vue
<button :disabled="state.querying.value" @click="state.query()">Refresh</button>
```

:::

::: react

```tsx
import { useTableContext, useTableState } from "@atscript/react-table";

function RefreshButton() {
  const table = useTableContext();
  const querying = useTableState((state) => state.querying);
  return (
    <button type="button" disabled={querying} onClick={() => table.query()}>
      Refresh
    </button>
  );
}
```

:::

Changes your code makes (filters, sorters, pagination, columns) need no call:
the table asks for the rows itself, once for all changes made together.

### Search on Enter

A query reads the live filters and search term, so any query that runs —
`query()`, `queryImmediate()`, a sort change — replaces a debounced one that
is still waiting. A custom search box can search
at once on Enter, in the same tick as the edit — one request, from
page 1:

::: vue

```ts
async function onEnter(text: string) {
  state.searchTerm.value = text;
  await state.queryImmediate();
}
```

:::

::: react

```tsx
import { useTableContext, useTableSearch } from "@atscript/react-table";

function SearchBox() {
  const table = useTableContext();
  const { inputProps } = useTableSearch();
  return (
    <input
      type="search"
      {...inputProps}
      onKeyDown={(event) => {
        if (event.key === "Enter") void table.queryImmediate();
      }}
    />
  );
}
```

:::

### Silent live refresh

For live "ops" grids that re-run the current query on a timer, pass
`{ silent: true }`. It runs the exact same query — current filters,
sorters, search, pagination and `$actions` all respected — but does
**not** set `querying`, so no spinner and no overlay appear. The view stays where it is: the current page, or in
`<AsWindowTable>` the rows on screen, which are read again while the
scroll position is kept. Rows swap in only once the response settles
(see below), and a failed refresh leaves the
currently displayed rows untouched — a background refresh never blanks
or toasts the grid. A tick that lands while a filter or search edit is
still waiting for its debounced query runs that edit as a normal, loud
query, and one that lands while a loud query runs takes its place, as a
loud query.

::: vue

```ts
import { useIntervalFn } from "@vueuse/core";

// Re-run the current query every 15s without loading affordances.
useIntervalFn(() => state.query({ silent: true }), 15_000);
```

:::

::: react

```tsx
import { useEffect } from "react";
import { useTableContext } from "@atscript/react-table";

/** Inside `<AsTableRoot>`: runs the current query again every 15 seconds. */
function LiveRefresh() {
  const table = useTableContext();
  useEffect(() => {
    const timer = setInterval(() => table.query({ silent: true }), 15_000);
    return () => clearInterval(timer);
  }, [table]);
  return null;
}
```

:::

`queryImmediate({ silent: true })` is the awaitable form — it
returns a `Promise<void>` that settles once the response (or error) has
been processed, so you can gate the next tick on completion or await it
in a hidden-tab guard.

#### The rows stay until the new ones are there {#keep-rows-until-settle-contract}

Every query — silent or not — keeps the previously loaded rows visible
until the new response is there, then swaps `results` and `totalCount`
together. This is why a silent refresh does not flicker.

## Next steps

- [URL State](/tables/url-state) — pagination is included in the URL
  by default; you can leave it out.
- [Actions & Selection](/tables/actions) — whether the selection survives a
  new query is `selectionPersistence`.
- [Cells](/tables/cells) — what a cell costs to render decides how fast a
  window table scrolls.
