---
outline: deep
---

# Tables

`@atscript/vue-table` and `@atscript/react-table` render smart, server-driven
tables straight from an annotated `.as` type. Sorting, filtering, pagination, virtual scrolling,
column resize/reorder, row selection and contextual actions all flow from
the same metadata you already wrote for your DB layer — no schema
duplication, no hand-wired column definitions, no per-cell glue.

## Mental model

The pipeline is three short steps:

```text
.as type + /meta  →  TableDef  →  <AsTable> / <AsWindowTable>
   (source)          (parsed)        (rendered)
```

1. **`.as` type.** A normal atscript interface, usually the same one that
   describes your DB table — decorated with `@db.*` (for the server),
   `@meta.*`, `@expect.*`, `@ui.table.*` and `@ui.dict.*`. Optional
   dynamic annotations come from `@atscript/ui-fns`.

2. **`createTableDef(meta, type)`** in `@atscript/ui` combines the server's
   `/meta` response (capabilities, CRUD permissions, actions, search
   indexes) with the deserialised type to produce a framework-agnostic
   `TableDef` — a list of `ColumnDef`s plus action and CRUD descriptors.
   `<AsTableRoot>` calls this for you; consumers rarely invoke it
   directly.

3. **`<AsTableRoot url="..">`** owns the state. It fetches `/meta`, builds
   the `TableDef`, holds what the query is made of (`filters`, `sorters`,
   `searchTerm`, `pagination`, `columnNames`), runs the queries and hands
   all of it to what is inside: through its `v-slot` and
   `useTableContext()` in Vue, through `useTableState` and
   `useTableContext` in React. A child `<AsTable>` (paginated) or
   `<AsWindowTable>` (virtualised) renders the rows.

## The components

- **What you write in your markup:** `AsTableRoot`, `AsTable`,
  `AsWindowTable`, `AsTableActions`, `AsFilters`, `AsPresetPicker`.
- **What they use, and you can replace:** the cells (`AsCellDate`,
  `AsCellNumber`, …) by the `types` and `components` maps, and the header
  cell, menus and dialogs (`AsFilterDialog`, `AsConfigDialog`, …) by the
  `controls` map. See [Customization](/tables/customization).
- **Nothing of ours.** `<AsTableRoot>` renders no markup of its own but its
  dialogs. Filters, sorting, paging, selection, actions and presets work
  inside it with an interface you write yourself: see
  [Your own UI](/tables/own-ui).

## Paginated vs windowed

Two renderers consume the same root context:

- **`<AsTable>`** — classic paginated table. Pair with a pagination
  control bound to `state.pagination`. Best for stable, smaller
  result sets and CRUD-heavy admin screens.
- **`<AsWindowTable>`** — virtualised, block-aligned fetcher. Renders
  only the visible window of rows and streams them in blocks
  as the user scrolls. Best for 10k+ row datasets or infinite-scroll
  feels.

See [Pagination & Virtualization](/tables/pagination) for the trade-offs
and tuning knobs.

## Change the state, and the table follows

Whatever changes the table — a dialog, your toolbar, a value your page
holds — only writes its state: `filterFields`, `filters`, `columnNames`,
`sorters`, `searchTerm`, `pagination`. The table watches that state and does
the rest: it asks for the rows again, and goes back to the first page after
a new filter. Every change leads to the same behaviour, wherever it came
from.

Each part stands for itself. In particular, `filterFields` (which filter
inputs are shown) and `filters` (applied conditions) are independent: hiding
an input does not clear its value, clearing a value does not hide its input.

::: vue

```vue
<script setup lang="ts">
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();
</script>

<template>
  <button @click="state.setFieldFilter('status', [{ type: 'eq', value: ['open'] }])">Open</button>
  <button @click="state.sorters.value = [{ field: 'createdAt', direction: 'desc' }]">
    Newest first
  </button>
</template>
```

:::

::: react

```tsx
import { useTableContext } from "@atscript/react-table";

function QuickViews() {
  const table = useTableContext();
  return (
    <>
      <button onClick={() => table.setFieldFilter("status", [{ type: "eq", value: ["open"] }])}>
        Open
      </button>
      <button onClick={() => table.set({ sorters: [{ field: "createdAt", direction: "desc" }] })}>
        Newest first
      </button>
    </>
  );
}
```

`table` is the handle of the table: `table.set({ … })` writes its state, and
the functions do single things. Read what is shown with `useTableState`. More
in [The handle and the state](/tables/own-ui-react#the-handle-and-the-state).

:::

`query()` is for a refresh the user asks for (a refresh button,
pull-to-refresh), and `query({ silent: true })` for a live refresh on a timer
([Silent live refresh](/tables/pagination#silent-live-refresh)). To apply a
change you never need it: the table asks for the rows itself.

## Where to go next

- [Hello World](/tables/hello-world) — a full working table in 25 lines.
- [Annotations Reference](/tables/annotations) — every `@ui.table.*`,
  `@ui.dict.*`, `@meta.*`, `@expect.*` and `@db.*` key the table reads.
- [Query Function](/tables/query-function) — moost-db wiring AND the
  custom `queryFn` escape hatch.
- [Filtering](/tables/filtering) — the filter model, value-help, which
  columns take which conditions, and how filters translate to and from
  Uniquery.
- [Sorting](/tables/sorting) — multi-sort, force sorters, header
  interactions.
- [URL State](/tables/url-state) — address-bar sync, `$snapshot` URLs
  that reload exactly, and cross-view links.
- [Fields Hidden by Role](/tables/hidden-fields) — presets and links that
  name fields the caller cannot read degrade instead of failing.
- [Pagination & Virtualization](/tables/pagination) — choosing between
  `<AsTable>` and `<AsWindowTable>`, tuning block size.
- [Actions & Selection](/tables/actions) — row, bulk and table actions,
  the selection model, row actions a view delegates to its source table.
- [Select All Matching Rows](/tables/select-all-matching) — "Select all N
  matching" and running bulk actions on every row of a query.
- [Model Routes & Nav](/tables/model-routes) — generate router entries
  and side-nav items for every DB model with `buildModelRoutes`.
- [Your own UI](/tables/own-ui) — the table's behaviour without our
  components.

::: tip A server to try it with
[A server for tables and forms](/guide/server) is a complete small one: type, database,
controller, start.
:::

::: tip Related ecosystem docs
The `.as` language, `asc` CLI and the core `@meta.*` / `@expect.*`
families live in the [atscript core docs](https://atscript.dev). The
`@db.*` annotations and the moost-db HTTP surface (`/meta`, `/pages`,
relations, search indexes) are documented in the
[atscript-db docs](https://db.atscript.dev).
:::
