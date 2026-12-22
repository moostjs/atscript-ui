---
outline: deep
---

# Pagination & Virtualization

`vue-table` ships two renderers that share the same `<AsTableRoot>`
context: classic page-by-page `<AsTable>`, and the virtualised
`<AsWindowTable>` that streams blocks as the user scrolls. The state
contract is identical — only the chrome and the fetch strategy differ.

## Choosing a mode

|                            | `<AsTable>` (paginated)                             | `<AsWindowTable>` (virtual)                                |
| -------------------------- | --------------------------------------------------- | ---------------------------------------------------------- |
| Row count it scales to     | hundreds to low thousands per page                  | tens of thousands or unbounded                             |
| Visible rows               | the whole page is in the DOM                        | only the viewport window (+ overscan)                      |
| Fetch unit                 | one page at a time                                  | block-aligned slices of `:limit` rows                      |
| Pagination control         | external (you pair `state.pagination`)              | none — scroll is the controller                            |
| Best for                   | CRUD admin, value-help, lists you act on row-by-row | logs, ledgers, analytics drilldowns, infinite-scroll feels |
| Mounts the loading overlay | yes (`loading`)                                     | yes (`loading`) + per-row skeleton (`windowLoading`)       |

If you're not sure, start with `<AsTable>`. Swap to `<AsWindowTable>`
once you actually hit row counts where loading every page is wasteful.

## `<AsTable>` — paginated

The renderer itself doesn't draw the pagination control — you pair it
with whatever UI you like, bound to `state.pagination`.

```vue
<AsTableRoot url="/db/tables/products" :limit="10" v-slot="slot">
  <AsTable :column-menu="{ sort: true, filters: true, hide: true, resetWidth: true }" />
  <TablePagination mode="pagination" />
</AsTableRoot>
```

`state.pagination` is a `Ref<PaginationControl>`:

```typescript
interface PaginationControl {
  page: number; // 1-based
  itemsPerPage: number;
}
```

Writing to it triggers the root watcher; a new query fires
automatically. A filter, a search or another `itemsPerPage` resets
`state.pagination.page` back to 1 (the query of a filter or search edit
waits ~500ms, so the user can type freely); a sort change keeps the page.
When the rows shrink and the current page lies past the last one, the table
goes to the last page.

A source whose `/meta` lists no `pages` in `crud` reports no total. The
table then reads it with `query()` and pages on while rows follow:
`state.totalCountKnown` is `false`, and `state.totalCount` counts the rows
known so far, one more than loaded. Show it as `100+`, not as a total. Once
the last row is reached the count is the real one.

Selection, the active-row main-action, and the `level="row"` toolbar
resolve the right row on **every page** — the active row is resolved
page-relative into `results`. See
[Actions & Selection](/tables/actions#row-level-default-action).

::: details Build your own pagination
A `TablePagination.vue` that wraps Reka UI's `PaginationRoot` +
page-size selector is a one-pager:

```vue
const currentPage = computed({ get: () => state.pagination.value.page, set: (page) => {
state.pagination.value = { ...state.pagination.value, page }; }, });
```

Use any pagination component; you only need to write to
`state.pagination.value`.
:::

The `<AsTable>` renderer accepts presentational props for the chrome:

- **`:select="multi"`** — render a leading checkbox column. Row click,
  `Space` / `Enter` on the active row and the header select-all checkbox
  (over the loaded rows) are wired automatically. See
  [Selection](/tables/actions#selection).
- **`:rowActionsColumn="first" | "last" | "merge-select"`** — synthesise
  a locked `__actions` pseudo-column from `state.actions.row`. See
  [Actions & Selection](/tables/actions).
- **`:columnMenu="{ sort, filters, hide, resetWidth }"`** — toggle each
  entry of the header dropdown.
- **`:reorderable`** / **`:resizable`** — column drag and resize. Default
  `true`.
- **`:rowDelete`** — opt into the synthesised `__remove` action. Only
  surfaces when `tableDef.canRemove === true`.

## `<AsWindowTable>` — virtualised

Same root, different renderer. A windowed table view typically looks
like this:

```vue
<script setup lang="ts">
import { AsTableRoot, AsTable, createDefaultCellTypes } from "@atscript/vue-table";
import TableToolbar from "../../components/TableToolbar.vue";
import TableFilterBar from "../../components/TableFilterBar.vue";

const types = createDefaultCellTypes();
</script>

<template>
  <div class="table-page">
    <AsTableRoot
      url="/db/tables/products"
      :types="types"
      :limit="5000"
      v-slot="{ tableDef, loadedCount, totalCount }"
    >
      <TableToolbar
        title="Virtual Scroll — 5,000 Products"
        :table-def="tableDef"
        :loaded-count="loadedCount"
        :total-count="totalCount"
      />
      <div class="table-page-filters">
        <TableFilterBar />
      </div>
      <div class="table-page-body">
        <AsTable sticky-header :virtual-row-height="36" :virtual-overscan="10" />
      </div>
    </AsTableRoot>
  </div>
</template>
```

Notice the example uses `<AsTable>` with `:virtual-row-height` set —
that's the `<AsTable>` path doing TanStack-Vue-Virtual rendering when a
row height is provided. For the dedicated windowed renderer with
block-aligned scroll-driven fetches, use `<AsWindowTable>`:

```vue
<AsTableRoot url="/db/tables/big_logs" :limit="200" :block-size="200">
  <AsWindowTable :row-height="32" :min-rows="20" />
</AsTableRoot>
```

### How fetching works

`<AsWindowTable>` watches its viewport top and row count. When either
changes (after a debounce — `dragReleaseDebounceMs`, default 300ms),
the state computes the set of block-aligned slices needed to cover the
visible range and calls `state.loadRange(skip, limit)`:

- Blocks are aligned to multiples of `blockSize` (default `:limit`).
- Rows land in `state.windowCache: Map<absIdx, row>`.
- Block fetches in flight populate `state.windowLoading` — the per-row
  skeleton uses this for placeholder rendering.
- Successive viewport changes that already have cached rows DON'T
  refetch; the cache is the single source of truth until
  `state.invalidate()` is called.
- When a query lands — the first one, and each one after a filter, sort
  or search change — the table loads the rest of its viewport and the
  read-ahead rows below it right away, without waiting for a scroll, so a
  viewport taller than one block shows no leftover skeleton rows. Each
  block is requested once per query this way; a block that failed is
  asked for again on the next scroll or re-query.

`state.results` and `state.windowCache` share row references — when a
forward / backward scroll reveals contiguous already-loaded rows, the
state merges them into `results` so existing UI bindings stay stable.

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
A box sized from its rows (`:rows`, or `:min-rows` / `:max-rows` when they set
its height) leaves no band and gets no extra row.

### Tunables on `<AsWindowTable>`

| Prop                  | Default                      | Purpose                                                                              |
| --------------------- | ---------------------------- | ------------------------------------------------------------------------------------ |
| `:row-height`         | `DEFAULT_ROW_HEIGHT_PX` (32) | Fixed row height in pixels. Virtual scroll requires this.                            |
| `:rows`               | undefined                    | Force exactly N rows of height (overrides min/max).                                  |
| `:min-rows`           | undefined                    | Floor; useful for value-help dialogs that should never collapse.                     |
| `:max-rows`           | undefined                    | Cap; useful for embedded tables on dashboard cards.                                  |
| `:select="multi"`     | `"none"`                     | Multi-select checkbox column.                                                        |
| `:row-delete`         | `false`                      | Synthesised `__remove` action.                                                       |
| `:row-actions-column` | `false`                      | `"first"` / `"last"` / `"merge-select"` — the row-actions column, as on `<AsTable>`. |
| `:column-menu`        | (full set)                   | Column-menu entries.                                                                 |
| `:enter-action`       | `"main-action"`              | `"toggle-select"` for value-help tables where Enter shouldn't fire main action.      |

### Tunables on `<AsTableRoot>` for windowed mode

| Prop                        | Default | Purpose                                                                                    |
| --------------------------- | ------- | ------------------------------------------------------------------------------------------ |
| `:limit`                    | 25      | Default page size + block size for `loadRange`.                                            |
| `:block-size`               | 100     | Override the page-alignment unit independently of `:limit`.                                |
| `:drag-release-debounce-ms` | 300     | How long the viewport watcher waits after the user stops scrolling before issuing fetches. |

## State changes that invalidate

Both renderers share one rule: any change that affects the rows
re-queries (paginated mode) or invalidates the window cache and re-fetches
the visible range (windowed mode):

- `state.filters` / `state.residualFilters` / `state.searchTerm`
  (debounced 500ms): from page 1; the page resets at once.
- `state.pagination.itemsPerPage`: from page 1, unless the same write sets
  the `page` too.
- `state.sorters`: the page stays.
- `state.columnNames` only when the underlying projection (`$select`)
  changes: the page stays.

`state.mustRefresh` flips to `true` when a state mutation lands while a
query is in flight — surfaces a "results are stale, refresh to apply"
indicator in toolbars. The next watcher tick will fire the refetch
automatically; the flag is there for UI.

## Manual refresh

`state.query()` is reserved for user-initiated refresh. Wire it to a
toolbar button or pull-to-refresh gesture:

```vue
<button :disabled="state.querying.value" @click="state.query">Refresh</button>
```

It's the contract for the table state machine: programmatic changes
(filters, sorters, pagination, column changes) re-fetch automatically
through internal watchers — you don't call `state.query()` to apply
them. If you find yourself reaching for it after a mutation, the
watcher is what you actually want.

### Search on Enter

A query reads the live filters and search term, so any query that runs —
`state.query()`, `state.queryImmediate()`, a sort change — drops a
pending debounced filter / search query. A custom search box can search
at once on Enter, in the same tick as the edit — one request, from
page 1:

```ts
async function onEnter(text: string) {
  state.searchTerm.value = text;
  await state.queryImmediate();
}
```

### Silent live refresh

For live "ops" grids that re-run the current query on a timer, pass
`{ silent: true }`. It runs the exact same query — current filters,
sorters, search, pagination and `$actions` all respected — but does
**not** flip `state.querying`, so no toolbar spinner, skeletons or query
overlay appear. The view stays where it is: the current page, or in
`<AsWindowTable>` the rows on screen, which are read again while the
scroll position is kept. Rows swap in only once the response settles
(keep-rows-until-settle, see below), and a failed refresh leaves the
currently displayed rows untouched — a background refresh never blanks
or toasts the grid. A tick that lands while a filter or search edit is
still waiting for its debounced query runs that edit as a normal, loud
query, and one that lands while a loud query runs takes its place, as a
loud query.

```ts
import { useIntervalFn } from "@vueuse/core";

// Re-run the current query every 15s without loading affordances.
useIntervalFn(() => state.query({ silent: true }), 15_000);
```

`state.queryImmediate({ silent: true })` is the awaitable form — it
returns a `Promise<void>` that settles once the response (or error) has
been processed, so you can gate the next tick on completion or await it
in a hidden-tab guard.

#### Keep-rows-until-settle (contract)

Every query — silent or not — keeps the previously loaded rows visible
until the new response settles, then swaps `results` + `totalCount` in a
single shot. Results are never pre-wiped on the way out. This is what
makes a silent refresh flicker-free, and it is a stable contract you can
rely on.

## Next steps

- [URL State](/tables/url-state) — pagination is included in the URL
  bridge by default; you can opt it out per-aspect.
- [Actions & Selection](/tables/actions) — `state.selectedRows`
  survives a `selectionPersistence` policy across re-queries.
- [Cells](/tables/cells) — per-cell render cost is the main driver of
  windowed-mode performance; the defaults are tuned to be cheap.
