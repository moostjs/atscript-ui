---
outline: deep
---

# Hello World

The shortest path from a `.as` type to a working, server-driven table.
You write the schema once; the server exposes it; the client mounts two
components. No column definitions, no row mappers, no AJAX glue.

::: info Prerequisites
This guide assumes you have a moost-db backend serving the `/meta` +
CRUD HTTP surface for an `.as` table. [A server for tables and forms](/guide/server)
is a complete one to copy. With a backend of another kind, jump to
[Query Function](/tables/query-function) for the custom `queryFn`
escape hatch — it lets you skip moost-db entirely.
:::

## 1. Define the schema

```atscript
// src/schemas/Product.as
@db.table 'products'
export interface ProductsTable {
    @meta.id
    @db.default.increment
    id: number

    @meta.label 'Product Name'
    @db.index.fulltext 'products_search'
    name: string

    @meta.label 'Description'
    @db.index.fulltext 'products_search'
    description?: string

    @meta.label 'Price'
    price: number

    @meta.label 'In Stock'
    @db.default 'true'
    inStock: boolean

    @meta.label 'Category'
    category: 'electronics' | 'clothing' | 'food' | 'books' | 'toys' | 'other'

    @meta.label 'SKU'
    @db.index.unique 'sku_idx'
    sku: string

    @meta.label 'Created'
    @db.default.now
    createdAt: number
}
```

A handful of annotations carry a lot of weight here:

- `@meta.id` — primary key. Surfaces in `/meta.primaryKeys`, drives row
  addressing for actions and `__remove`.
- `@meta.label` — column header text. Falls back to a humanised path
  when omitted.
- `@db.index.fulltext` — server-side `$search` index. Makes the table
  searchable (`tableDef.searchable === true`); the search box wires up
  automatically.
- `@db.index.unique` — no two products with the same SKU. Sorting and
  filtering need no index: every column offers them, unless the table says
  `'manual'` (see [Annotations](/tables/annotations)). An index makes them fast
  in a large table.
- The `'electronics' | 'clothing' | …` literal union becomes a
  preset list of options for the filter dialog without any extra
  wiring.

See [Annotations Reference](/tables/annotations) for the complete list.

## 2. Expose it

With moost-db wired up, the same `.as` file becomes a REST endpoint via
`@db.http.path` (or via your moost-db routing). For the example below
we assume `/db/tables/products` resolves to the standard
`AsDbController` (`/meta`, `/pages`, `/query`, CRUD, actions, value-help).

::: tip
The whole server, from the `.as` type to the start of the app, is on one page:
[A server for tables and forms](/guide/server). moost-db is documented in detail at
[db.atscript.dev — HTTP CRUD](https://db.atscript.dev/http/crud).
:::

If you don't run moost-db, see
[Query Function — Path B](/tables/query-function#path-b-custom-queryfn).

## 3. Mount the table

::: vue

```vue
<script setup lang="ts">
import { AsFilters, AsTable, AsTableRoot, createDefaultCellTypes } from "@atscript/vue-table";
import TablePagination from "./TablePagination.vue";

const types = createDefaultCellTypes();
</script>

<template>
  <AsTableRoot url="/db/tables/products" :types="types" :limit="10">
    <div class="filters">
      <AsFilters />
    </div>
    <AsTable :column-menu="{ sort: true, filters: true, hide: true, resetWidth: true }" />
    <TablePagination />
  </AsTableRoot>
</template>
```

`TablePagination` is a component of yours: the table has no pagination bar
of its own. [Pagination](/tables/pagination#build-your-own-pagination) has one to copy.

:::

::: react

```tsx
import { AsFilters, AsTable, AsTableRoot, createDefaultCellTypes } from "@atscript/react-table";
import { TablePagination } from "./TablePagination";

const types = createDefaultCellTypes();

export function ProductsPage() {
  return (
    <AsTableRoot url="/db/tables/products" types={types} limit={10}>
      <div className="filters">
        <AsFilters />
      </div>
      <AsTable columnMenu={{ sort: true, filters: true, hide: true, resetWidth: true }} />
      <TablePagination />
    </AsTableRoot>
  );
}
```

`TablePagination` is a component of yours: the table has no pagination bar
of its own. [Pagination](/tables/pagination#build-your-own-pagination) has one to copy.

:::

`<AsFilters>` has no element of its own; the one around it sets the row and the
space between the fields: `.filters { display: flex; flex-wrap: wrap; gap: 0.5rem; }`.

That's the whole client.

## Anatomy of the mount

### `<AsTableRoot>` — the renderless orchestrator

`AsTableRoot` renders nothing of its own but its dialogs. It fetches `/meta`,
builds the `TableDef`, and owns the state of the table. Key props:

| Prop           | Purpose                                                                                                                                 |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `url`          | The data endpoint. moost-db serves `/meta`, `/pages` and `/query` under the same path.                                                  |
| `limit`        | Default page size. `<AsWindowTable>` loads by `blockSize`.                                                                              |
| `types`        | Cell-type → component dispatch map. Seed with `createDefaultCellTypes()`, override entries as you go.                                   |
| `components`   | Named component overrides looked up via `@ui.table.component "name"`.                                                                   |
| `controls`     | Your component instead of a built-in part: header cell, column menu, filter dialog, config dialog, etc. Pass only the ones you replace. |
| `queryFn`      | Replace the built-in moost-db data fetcher with your own. See [Query Function](/tables/query-function).                                 |
| `forceFilters` | Always-applied `FilterExpr` (Uniquery shape), AND-merged with user filters. Live — a change re-queries on page 1.                       |
| `forceSorters` | Always-applied `SortControl[]`, prepended before user sorters; user can't remove them. Live — a change re-queries on the same page.     |
| `timeZone`     | IANA zone dates are read in (date filters, "today"). Default: the cell locale's, else the browser's.                                    |
| `preset`       | Opt-in preset configuration. Omit to disable presets.                                                                                   |
| `queryOnMount` | Default `true`. Set `false` if you want to defer the first fetch.                                                                       |

::: vue

The default slot exposes the full reactive state — `tableDef`,
`allColumns`, `columns`, `columnNames`, `columnWidths`,
`filterFields`, `filters`, `residualFilters`, `sorters`, `results`, `pagination`,
`searchTerm`, `selectedRows`, `selectedCount`, `totalCount`,
`totalCountKnown`, `loadedCount`, plus the loading/error flags (`loading`,
`querying`, `queryingNext`, `loadingMetadata`, `queryError`, `metadataError`,
`mustRefresh`), the keyboard nav bridge (`navBridge`), and the
public methods (`query`, `queryNext`, `resetFilters`,
`showConfigDialog`, `openFilterDialog`, `closeFilterDialog`,
`setFieldFilter`, `removeFieldFilter`, `setResidualFilters`,
`removeResidualFilter`, `addFilterField`, `removeFilterField`,
`actions`, `prompt`). External `v-model`s are
supported for `filterFields`, `columnNames`, `columnWidths`,
`sorters`, `selectedRows` and the URL bridge `urlQuery`.

:::

::: react

What the table shows is read with `useTableState`, in a component inside
`<AsTableRoot>`; with a function that selects a part of it, the component
renders again only when that part changes:

```tsx
import { useTableState } from "@atscript/react-table";

function Total() {
  const loading = useTableState((state) => state.querying);
  const total = useTableState((state) => state.totalCount);
  return <span>{loading ? "…" : `${total} products`}</span>;
}
```

The children of `<AsTableRoot>` can be a function too, which gets the whole
state: `{(state) => <p>{state.totalCount}</p>}`. It runs again at each change
of the table, so it is for small tables.

What the state has: `tableDef`, `allColumns`, `columns`, `columnNames`,
`columnWidths`, `filterFields`, `filters`, `residualFilters`, `sorters`,
`results`, `pagination`, `searchTerm`, `selectedRows`, `selectedCount`,
`totalCount`, `totalCountKnown`, `loadedCount`, the flags `loading`,
`querying`, `queryingNext`, `loadingMetadata`, `mustRefresh`, the errors
`queryError` and `metadataError`, and the functions that read it, such as
`cellText`.

To hold a part of the state in your page, pass it: `filters`,
`filterFields`, `sorters`, `columnNames`, `columnWidths`, `pagination`,
`searchTerm`, `selectedRows` and `querySelection` each come with
`default…` and `on…Change`. See
[Models your page holds](/tables/own-ui-react#models-your-page-holds).

:::

`<AsTableRoot>` also brings the dialogs its table needs: filters, settings,
presets, the question before an action and the form of an action with an
input. The column menu and the row actions open them without any wiring of
yours. The code of the larger ones is loaded when they are first opened.

### `<AsTable>` — the renderer

`<AsTable>` renders the actual `<table>` of the `<AsTableRoot>` around it.
Its props are about the look and the handling: `stickyHeader`, `select`
(selection mode), `rowActionsColumn` (the column with the row actions),
`columnMenu` (which entries the header menu has), `reorderable`,
`resizable`, `columnMinWidth`. The rows and columns are those of the table;
`rows` and `columns` show others instead.

`<AsWindowTable>` is the virtualised twin. Same context, different
renderer — see [Pagination & Virtualization](/tables/pagination).

### `createDefaultCellTypes()` and `controls`

`createDefaultCellTypes()` returns a fresh map of cell components by cell
type; spread it to replace some or to add your own. Without the `types` prop
each cell shows its plain text. For `controls`, pass only the entries you
replace: everything else stays ours.

::: vue

```ts
import StatusBadgeCell from "./StatusBadgeCell.vue";
import MyFilterDialog from "./MyFilterDialog.vue";

const components = {
  status: StatusBadgeCell, // matches @ui.table.component 'status'
};

const controls = {
  filterDialog: MyFilterDialog, // only the ones you replace
};
```

:::

::: react

```tsx
import { createDefaultCellTypes } from "@atscript/react-table";
import { MyFilterDialog } from "./MyFilterDialog";
import { StatusBadgeCell } from "./StatusBadgeCell";

const types = createDefaultCellTypes();

const components = {
  status: StatusBadgeCell, // matches @ui.table.component 'status'
};

const controls = {
  filterDialog: MyFilterDialog, // only the ones you replace
};
```

Define the maps outside your component, or in `useMemo`.

:::

The default cell-type map:

| Cell type   | Default component  |
| ----------- | ------------------ |
| `text`      | `AsTableCellValue` |
| `number`    | `AsCellNumber`     |
| `boolean`   | `AsTableCellValue` |
| `date`      | `AsCellDate`       |
| `datetime`  | `AsCellDate`       |
| `relative`  | `AsCellDate`       |
| `array`     | `AsCellArray`      |
| `object`    | `AsCellJson`       |
| `union`     | `AsCellUnion`      |
| `enum`      | `AsTableCellValue` |
| `ref`       | `AsTableCellValue` |
| `__actions` | `AsRowActions`     |

## Next steps

- [Annotations Reference](/tables/annotations) — every annotation the
  table reads.
- [Query Function](/tables/query-function) — non-moost backends and
  force filters.
- [Filtering](/tables/filtering) — the filter bar, value-help, and how
  filters become Uniquery.
