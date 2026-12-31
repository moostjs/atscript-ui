---
description: The components of @atscript/vue-table - their props, events and slots, and the props and events of every dialog, menu, filter and cell that you can replace.
outline: [2, 3]
framework: vue
counterpart: /api/react-table
---

# @atscript/vue-table

Tables from your [`.as` types](https://atscript.dev/packages/typescript/what), for Vue 3. This page has the components, and what a part of your own gets in place of ours. The state of a table and all composables are in [Table State & Composables](/api/vue-table-state). The guide is [Tables](/tables/).

```bash
npm install @atscript/ui @atscript/ui-styles @atscript/vue-form @atscript/vue-table @atscript/db-client
```

```vue
<script setup lang="ts">
import { AsFilters, AsTable, AsTableRoot, createDefaultCellTypes } from "@atscript/vue-table";

const types = createDefaultCellTypes();
</script>

<template>
  <AsTableRoot url="/api/orders" :types="types" :filter-fields="['status', 'due']">
    <AsFilters />
    <AsTable />
  </AsTableRoot>
</template>
```

Every component also has a file of its own, such as `@atscript/vue-table/as-cell-date`, with the component as the default export. The language, and the forms of actions, come from [`@atscript/vue-form`](/api/vue-form), so an app has one copy of it.

The components render on a server, as an empty table that is loading.

## Components

### `<AsTableRoot>` {#astableroot}

Holds a table and brings its dialogs. It draws nothing around its slot. Everything else on this page goes inside.

| Prop                          | Default | Meaning                                                                                                        |
| ----------------------------- | ------- | -------------------------------------------------------------------------------------------------------------- |
| `types`                       | texts   | The cells by type: [`createDefaultCellTypes()`](#createdefaultcelltypes). Without it, every cell is plain text |
| `components`                  | —       | Your cells by the name in `@ui.table.component`                                                                |
| `controls`                    | ours    | [Dialogs, menus and filters](#tastablecontrols) of your own                                                    |
| `formTypes`, `formComponents` | ours    | `types` and `components` for the [form of an action](/tables/run-actions)                                      |

**The rows.** Either an address, or rows that you have.

| Prop                    | Default         | Meaning                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `url`                   | —               | The address of the rows: `"/api/orders"`                                                                                                                                                                                                                                                                                                                                                                       |
| `rows`                  | —               | Rows that you [already have](/tables/local-rows). The table then asks no server                                                                                                                                                                                                                                                                                                                                |
| `columns`               | —               | The columns of `rows`                                                                                                                                                                                                                                                                                                                                                                                          |
| `searchPaths`           | —               | With `rows`: the fields in which the search looks                                                                                                                                                                                                                                                                                                                                                              |
| `localSort`             | `true`          | With `rows`: the table sorts them                                                                                                                                                                                                                                                                                                                                                                              |
| `queryFn`               | —               | [A function that loads the rows](/tables/query-function), in place of our client                                                                                                                                                                                                                                                                                                                               |
| `clientFactory`         | that of the app | Makes the [HTTP client](/api/ui-clients#clientfactory), for example with a token                                                                                                                                                                                                                                                                                                                               |
| `metaKey`               | `url`           | One key for addresses that differ only in a parameter, so that their `/meta` is loaded once: [`metaKey`](/api/ui-clients#parametric-mounts-metakey)                                                                                                                                                                                                                                                            |
| `limit`                 | `25`            | Rows per page                                                                                                                                                                                                                                                                                                                                                                                                  |
| `blockSize`             | `100`           | Rows per request of an `<AsWindowTable>`                                                                                                                                                                                                                                                                                                                                                                       |
| `dragReleaseDebounceMs` | `300`           | How long an `<AsWindowTable>` waits after a jump before it loads                                                                                                                                                                                                                                                                                                                                               |
| `queryOnMount`          | `true`          | `false` loads nothing before the first change or `query()`                                                                                                                                                                                                                                                                                                                                                     |
| `blockQuery`            | `false`         | [Holds back every request](/tables/forced-scope), for rows and for totals, while it is `true`                                                                                                                                                                                                                                                                                                                  |
| `queryRows`             | `true`          | `false` never asks for rows, for a page [with totals only](/tables/totals#page). The totals load as ever, also after `query()` and an action                                                                                                                                                                                                                                                                   |
| `maxQueryLength`        | see right       | How long the address of a request may be, together with that of the page. A [pasted list](/tables/filtering#paste-many-values) that would make it longer is refused. Without it: no limit for a server that also reads by `POST` (`readsByPost` in its `/meta`), only 5,000 conditions and 30,000 values; else, and with a `queryFn`, `13000`. `Infinity` for a `queryFn` that sends the filter in another way |

**What is loaded.**

| Prop             | Default              | Meaning                                                                                                                                                                                                       |
| ---------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `forceFilters`   | —                    | A [filter the user cannot remove](/tables/forced-scope). **It is no protection:** the server has to check it. Use only fields that every user [may read](/tables/hidden-fields#forcefilters-and-forcesorters) |
| `forceSorters`   | —                    | A sorting that comes before that of the user                                                                                                                                                                  |
| `alwaysSelected` | —                    | [Fields to load](/tables/extra-fields) that have no visible column                                                                                                                                            |
| `timeZone`       | that of the cells    | Where `today` begins in a [date filter](/tables/date-filters#time-zone)                                                                                                                                       |
| `weekStart`      | that of the language | `1` Monday to `7` Sunday                                                                                                                                                                                      |
| `displayColumns` | —                    | [Extra columns](/tables/display-columns), a list of [`DisplayColumnDef`](/api/ui-table#display-columns)                                                                                                       |

**Selection, actions, views.**

| Prop                   | Default           | Meaning                                                                                                                                    |
| ---------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `rowValueFn`           | the row           | `(row) => row.id`: what the selection holds for a row. Without it, the table compares rows by their [`@meta.id`](/tables/selection#key)    |
| `selectionPersistence` | `"trim"`          | What new rows do to the selection. `"trim"` keeps what is loaded again, `"clear"` nothing, `"persist"` everything                          |
| `selectAllMatching`    | `false`           | Offers to [select all matching rows](/tables/select-all-matching)                                                                          |
| `rowActions`           | all of the server | [`RowActionsConfig`](#rowactionsconfig): which actions a row has                                                                           |
| `refreshOnAction`      | `true`            | Loads the rows again after an action                                                                                                       |
| `resolveHref`          | as it is          | `(url) => string`: [the address in a link](/tables/action-links#base-path), for a router with a base path. Asked only for paths of the app |
| `preset`               | —                 | [`AsPresetConfig`](#preset-option): turns on [saved views](/tables/presets#turn-them-on)                                                   |

**What your page holds.** Each part has a `v-model`, such as `v-model:sorters`. Without it, `:sorters="…"` says only how the table starts. Write a new array or object, do not change the old one. The table applies a change before it tells you, so ignoring it undoes nothing.

| Prop                        | Holds                                                                                                                                                |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `filters`                   | The conditions of each column: [`FieldFilters`](/api/ui-table#fieldfilters)                                                                          |
| `filterFields`              | Which columns have a filter input                                                                                                                    |
| `sorters`                   | `[{ field: "due", direction: "asc" }]`                                                                                                               |
| `grouping`                  | The groups and totals of a [table with totals](/tables/totals#grouping): [`TableGroupingInput`](/api/ui-table#tablegrouping). Give it from the start |
| `searchTerm`                | The search text                                                                                                                                      |
| `ignoreSortersWhenSearched` | Whether [the best matches come first](/tables/search#search-relevance-sort-suppression) in a search                                                  |
| `pagination`                | `{ page: 1, itemsPerPage: 25 }`. It wins over `limit`                                                                                                |
| `columnNames`               | The visible columns, in their order. An empty list means all                                                                                         |
| `columnWidths`              | The widths: [`ColumnWidthsMap`](/api/ui-table#column-widths)                                                                                         |
| `selectedRows`              | The selection, as `rowValueFn` gives it, else the rows                                                                                               |
| `querySelection`            | The selection of all matching rows, or `null`                                                                                                        |
| `urlQuery`                  | The part of the [address](/tables/url-state), from [`useTableUrlQuery()`](/api/vue-table-state#usetableurlquery)                                     |

`urlQuerySync` says [what belongs into the address](/api/ui-table-url#urlquerysync).

**What the table tells you.**

| Event                 | With                            | When                                                                                                                                                                                                                                                                                                   |
| --------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@action`             | `(action, ids, result, event?)` | [An action has run](/tables/actions#the-action-emit) or has failed. One with the processor `"custom"` is run by you, here. `ids` are objects: `{ id: 1024 }`                                                                                                                                           |
| `@main-action`        | `(row, index, event)`           | A row was opened, by a double click or Enter. With a listener, the default action of the row does not run                                                                                                                                                                                              |
| `@error`              | `(error, kind)`                 | [A request failed](/tables/refresh#when-a-request-fails). `kind`: `"initial"` for the first request for rows, `"query"`, `"queryNext"`, `"loadRange"` for later ones, `"refresh"` for a silent one, `"dialog"` for the code of a dialog. Not for `/meta`: see `metadataError`. Type `AsTableErrorKind` |
| `@unsupported-filter` | `(issue)`                       | [A part of a link](/tables/url-links#links-the-filter-model-cannot-hold) could not be used: the table shows more rows than was meant                                                                                                                                                                   |
| `@fields-dropped`     | `(report)`                      | A view or a link names [fields this user may not see](/tables/hidden-fields#the-report). `report` is a [`DroppedFields`](/api/ui-table-presets#droppedfields) with `source` and `presetId` (type `DroppedFieldsReport`)                                                                                |
| `@selection-reset`    | `({ reason: "scope" })`         | The selection of all matching rows [was dropped](/tables/select-all-matching#when-it-is-dropped), because the filter or the search has changed                                                                                                                                                         |

#### The slot and the `ref` {#root-slot}

The slot `default` gets `state`, the whole [state](/api/vue-table-state#state-table), and most of it by name, without `.value`:

- the rows: `results`, `totalCount`, `totalCountKnown`, `loadedCount`, `loading`, `querying`, `queryingNext`, `queryError`, `mustRefresh`, `pagination`, `query()`, `queryNext()`
- the table: `tableDef`, `loadingMetadata`, `metadataError`, `allColumns`, `columns`, `columnNames`, `columnWidths`, `sorters`, `grouping`, `showConfigDialog()`
- filters and search: `filters`, `filterFields`, `residualFilters`, `searchTerm`, `ignoreSortersWhenSearched`, `setFieldFilter()`, `removeFieldFilter()`, `setResidualFilters()`, `removeResidualFilter()`, `addFilterField()`, `removeFilterField()`, `resetFilters()`, `openFilterDialog()`, `closeFilterDialog()`
- the selection: `selection`, `selectedRows`, `selectedCount`, `clearSelection()`, `canSelectAllMatching`, `selectAllMatching()`
- `actions`, `prompt()`, `valueText()`, `loadValueTexts()`, `textOptions`, `cellText()`, `cellItems()`, and `navBridge`, as from [`useTableNavBridge()`](/api/vue-table-state#usetablenavbridge)

A `ref` to the component has `state` and `navBridge`.

#### What can change later {#live-props}

Only `rows`, `forceFilters`, `forceSorters`, `alwaysSelected`, `timeZone`, `weekStart`, `blockQuery`, `queryRows`, `refreshOnAction`, `rowActions`, `selectAllMatching` and the models can change later. For another `url`, give the component another `:key`. See [Options that can change later](/tables/state#which-options-follow-the-last-render).

::: warning Not everything works with `rows`
`url`, `preset`, `queryFn`, the filters, `forceFilters`, `forceSorters`, `alwaysSelected`, `blockQuery`, `queryRows`, `refreshOnAction`, `weekStart`, `ignoreSortersWhenSearched` and the address do nothing for rows of your own. The console says so in development. Filter the list before you pass it.
:::

### `<AsTable>` {#astable}

The rows of one page, as a `<table>`.

| Prop               | Default          | Meaning                                                                                                                                                                                     |
| ------------------ | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rows`             | the loaded ones  | Other rows to show, for example sorted by you                                                                                                                                               |
| `columns`          | the visible ones | Other columns                                                                                                                                                                               |
| `select`           | `"none"`         | `"single"`, or `"multi"` with checkboxes: [Select Rows](/tables/selection)                                                                                                                  |
| `selectOn`         | `"row"`          | `"control"`: only the checkbox selects, a click on the row does not                                                                                                                         |
| `rowSelectable`    | all rows         | `(row, context) => true`, `false`, or a text that says why not                                                                                                                              |
| `enterAction`      | `"main-action"`  | What Enter does (type `EnterAction`). `"main-action"`: the same as a click selects the row, or opens it if clicks do not select. `"toggle-select"` always selects. `"passthrough"`: nothing |
| `rowDelete`        | `false`          | Adds an action that deletes the row. `true`, or a [`RowDeleteOpt`](#rowdeleteopt)                                                                                                           |
| `rowActionsColumn` | `false`          | The column with the [actions of a row](/tables/row-actions): `"first"`, `"last"`, or `"merge-select"` in the column with the checkbox                                                       |
| `rowClass`         | —                | `(row, context) => ({ late: row.due < today })`: all that `:class` takes                                                                                                                    |
| `rowAttrs`         | —                | `(row, context) => ({ "data-status": row.status })`                                                                                                                                         |
| `cellStatus`       | —                | `{ stock: (row) => (row.stock < 10 ? 'warning' : undefined) }`: [the status of cells](/tables/customization#status), a function per column (type [`CellStatusMap`](#cellstatusmap))         |
| `rowStatus`        | —                | `(row) => (row.late ? 'error' : undefined)`: a mark at the side of the row                                                                                                                  |
| `quickView`        | —                | `{ customerId: { href: "/customers/$1" }, officeId: true }`: a press on the name opens [the key facts of the record](/tables/quick-view) (type [`QuickViewMap`](#quickviewmap))             |
| `columnMenu`       | all entries      | [`ColumnMenuConfig`](#columnmenuconfig): which entries the menu of a column has                                                                                                             |
| `reorderable`      | `true`           | Users can drag columns to another place                                                                                                                                                     |
| `resizable`        | `true`           | Users can drag the width of a column                                                                                                                                                        |
| `columnMinWidth`   | `48`             | The smallest width in px                                                                                                                                                                    |
| `stickyHeader`     | `true`           | The header stays while the rows scroll                                                                                                                                                      |
| `virtualRowHeight` | —                | The height of a row in px. With it only the rows in view are drawn: for [very long pages](/tables/pagination#very-long-pages)                                                               |
| `virtualOverscan`  | `5`              | Then: how many rows more are drawn above and below                                                                                                                                          |
| `headless`         | `false`          | No [header](/tables/customization#headless)                                                                                                                                                 |

`context` is a [`RowHookContext`](#rowhookcontext). The rows have only the fields that were loaded: see [Fields a Cell Needs](/tables/extra-fields).

| Event           | With                  | When                                                    |
| --------------- | --------------------- | ------------------------------------------------------- |
| `@row-click`    | `(row, event)`        |                                                         |
| `@row-dblclick` | `(row, event)`        | To open a row, take `@main-action`: Enter causes it too |
| `@main-action`  | `(row, index, event)` | As at `<AsTableRoot>`                                   |

| Name of the slot     | Gets                                                                                                                                                                      | Is                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `cell-<path>`        | `row`, `value`, `column`                                                                                                                                                  | What goes [into the cells](/tables/customization#slots) of a column: `#cell-total`        |
| `header-<path>`      | `column`                                                                                                                                                                  | The same for the header                                                                   |
| `cell-__select`      | `row`, `index`, `selected`, `selectable`, `reason`, `toggle()`                                                                                                            | [A control of your own](/tables/selection#custom-selection-controls) for a row            |
| `header-__select`    | `state` (`"none"`, `"some"`, `"all"`, or `undefined` when there is nothing to select), `toggle()`, `selectedCount`, `mode`, `canSelectAllMatching`, `selectAllMatching()` | The one in the header                                                                     |
| `selection-banner`   | `selection`, `canSelectAllMatching`, `selectAllMatching()`, `clearSelection()`, `loadedCount`                                                                             | The line that [offers all matching rows](/tables/select-all-matching)                     |
| `empty`              | `searchTerm`, `hasActiveFilters`, `onClearFilters()`                                                                                                                      | No rows                                                                                   |
| `error`              | `error`, `retry()`                                                                                                                                                        | A failure                                                                                 |
| `query-loading`      | —                                                                                                                                                                         | Over the rows while new ones are loaded                                                   |
| `quick-view-content` | [`QuickViewContent`](#quickviewcontent)                                                                                                                                   | In a [quick view](/tables/quick-view#footer), in place of the facts                       |
| `quick-view-footer`  | the same                                                                                                                                                                  | Below the facts, once the record is there                                                 |
| `last-row`           | —                                                                                                                                                                         | Below the rows, in the box that scrolls: a sentinel that [loads more](/tables/pagination) |

Guides: [Around the rows](/tables/customization#around-the-rows), [Functions for a row](/tables/customization#row-hooks).

### `<AsWindowTable>` {#aswindowtable}

All rows with one scrollbar, loaded while the user scrolls. Guide: [Scroll Thousands of Rows](/tables/window-table).

It takes the props `select`, `selectOn`, `rowSelectable`, `enterAction`, `rowDelete`, `rowActionsColumn`, `rowClass`, `rowAttrs`, `cellStatus`, `rowStatus`, `quickView`, `columnMenu`, `reorderable`, `resizable`, `columnMinWidth` and `headless` of [`<AsTable>`](#astable), and has its events (`@row-click`, `@row-dblclick`, `@main-action`) and its slots, also `selection-banner`, `query-loading` and those of the quick view, but not `last-row`. The columns are always those of the table. In addition:

| Prop                 | Default | Meaning                                                                                                                 |
| -------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------- |
| `rows`               | —       | The height, as a number of rows. Else that of its box                                                                   |
| `minRows`, `maxRows` | —       | The least and the greatest height, as a number of rows. With fewer rows than `maxRows` the table is as high as they are |
| `rowHeight`          | `32`    | The height of a row in px. All are the same                                                                             |
| `wheelRowsPerTick`   | `1`     | How many rows one step of the mouse wheel moves                                                                         |

`@error`, with `(error, kind)`, tells of its failures, as at `<AsTableRoot>`.

### `<AsAnalyticalTable>` {#asanalyticaltable}

The [totals per group](/tables/totals), in a table whose [`grouping`](/tables/totals#grouping) is set.

| Prop        | Default    | Meaning                                                                                                                                                                                                                                                                                                        |
| ----------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `label`     | `"Groups"` | The name of the table for screen readers                                                                                                                                                                                                                                                                       |
| `bar`       | `true`     | The bar above it, where the user chooses the groups and the totals                                                                                                                                                                                                                                             |
| `pageSize`  | `50`       | How many groups a level loads at once. At most 100                                                                                                                                                                                                                                                             |
| `groupRows` | `"dialog"` | Where a group of the last level [leads](/tables/totals#rows): `"dialog"`, `"inside"`, `{ open: "inside", limit?, fields?, href?, forceFilters? }`, `{ open: "dialog", href?, forceFilters?, rowActionsColumn? }`, `{ open: "page", href, forceFilters? }`, or `null`: only the event (type `GroupRowsSetting`) |

| Event        | With            | When                                                                                                                                                                                                                                                                    |
| ------------ | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@open-rows` | `(row, filter)` | The user opens the [rows of a group](/tables/own-totals#group-rows). `filter` is a [`SelectionQuery`](/api/ui-table#selection). What `group-rows` says happens as well; with a link only at a plain click. With `"inside"`: at "All 132 rows", not when the group opens |

| Slot     | Gets                                      | Replaces                                                                             |
| -------- | ----------------------------------------- | ------------------------------------------------------------------------------------ |
| `#group` | `row`, `text`                             | The name of a group                                                                  |
| `#total` | `row`, `total`, `column`, `entry`, `text` | One number. `row` is `null` in the line "Total"                                      |
| `#rows`  | `row`, `text`, `filter`, `href`, `open()` | The first cell of a group at the last level. `href` is there when it leads to a page |
| `#empty` | as in [`<AsTable>`](#astable)             | The text when nothing matches                                                        |

`row` is a [`GroupRow`](/api/vue-table-state#usetablegroups).

### `<AsKpis>` {#askpis}

[KPI tiles](/tables/kpis): one large number each, better or worse than before, and the last twelve months. In a table whose [`grouping`](/tables/totals#grouping) is set.

| Prop      | Default                                        | Meaning                                                                                                                           |
| --------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `tiles`   | required                                       | The tiles, a list of [`KpiTile`](/api/vue-table-state#kpitile)                                                                    |
| `compare` | required                                       | What to [compare with](/tables/kpis#compare): `"year"`, the same days last year; `"before"`, the period before; `false`, nothing  |
| `date`    | the only timestamp, else the only date as text | The [date to compare by](/tables/kpis#page). Needed when the table has several                                                    |
| `total`   | —                                              | The `total` of the [chosen tile](/tables/kpis#choose), with `v-model:total`. With it, or with its listener, the tiles are buttons |

The slot `tile` replaces the [content of a tile](/tables/kpis#tile). It gets `kpi`, a [`Kpi`](/api/vue-table-state#kpi).

A user who may not see any of the totals gets nothing. The class [`as-no-card`](/tables/charts#card) takes the frames away.

### `<AsExportButton>` {#asexportbutton}

Exports all rows and saves the file: a button that opens [a dialog with the settings](/tables/export-dialog) and shows the progress. Its props are the defaults of the dialog. Guide: [Export](/tables/export).

| Prop                                                                                                                                                  | Default | Meaning                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `format`                                                                                                                                              | `"csv"` | `"csv"` or `"xlsx"`                                                                                                                 |
| `filename`, `columns`, `values`, `content`, `totals`, `filters`, `maxGroups`, `csv`, `formatters`, `formatCell`, `pageSize`, `concurrency`, `maxRows` |         | The [options of `exportRows`](/api/vue-table-state#usetableexport), read at each start                                              |
| `direct`                                                                                                                                              | `false` | No dialog: exports at once, with "Cancel" beside the button                                                                         |
| `settings`                                                                                                                                            | —       | The options that are data as one object of the type [`ExportSettings`](/api/vue-table-state#usetableexport). A prop of its own wins |
| `choice`                                                                                                                                              | —       | [What the user has chosen](/tables/export-dialog#choice), as `ExportSettings`; `undefined`: the defaults. With `v-model:choice`     |

| Event      | Gets                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------- |
| `exported` | The [`ExportResult`](/api/vue-table-state#usetableexport), when the file was given to the browser |
| `error`    | The error. The button says it by itself. A cancel is none                                         |

The default slot replaces the text of the button. It gets `running`, `text` (`"3,000 of 12,345 rows"`, empty before the first answer) and `part`, how far it is in percent.

For buttons and a dialog of your own: [`useAsExportButton()`](/api/vue-table-state#useasexportbutton), [`useAsExportDialog()`](/api/vue-table-state#useasexportdialog).

### `<AsChart>` {#aschart}

A total by a field, as a [chart](/tables/charts) that filters the table, in a table whose [`grouping`](/tables/totals#grouping) is set.

| Prop           | Default                                             | Meaning                                                                                                                                                                                                                     |
| -------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `by`           | required without `byChoices`                        | `"country"`, or `{ field: "soldAt", period: "week" }`. A text or a whole number with a `period` is [a month, a day, a quarter or a year](/tables/charts#text-periods)                                                       |
| `total`        | the first of `totalChoices`, else of the `grouping` | `"revenue"` with its own total, or `{ fn: "avg", field: "revenue" }`                                                                                                                                                        |
| `sort`         | `"total"`                                           | `"group"`: the values in [their own order](/tables/charts#sort) in place of the largest first. Periods are always in the order of time                                                                                      |
| `type`         | by the field                                        | `"columns"` for periods, else `"bars"`. Also `"line"`, `"donut"` and `"pie"`: see [Which type](/tables/charts#types)                                                                                                        |
| `trend`        | `false`                                             | A dashed [trend line](/tables/charts#trend) over columns or a line                                                                                                                                                          |
| `limit`        | `10`, for slices `5`                                | How many values before "Others". At most 100, for slices 8. With `sort="group"` so many of the last ones, and of the periods of a text too, there 60 by default and at most. It does nothing for the periods of a timestamp |
| `label`        | `"Revenue by country"`                              | Another title                                                                                                                                                                                                               |
| `byChoices`    | —                                                   | The fields the user can [choose](/tables/charts#choices) at the title: `["soldAt", "country"]`. One can have its own `type`, `sort`, `limit` and `trend`: `{ by: "stars", sort: "group" }` (type `ChartByChoice`)           |
| `totalChoices` | —                                                   | The totals the user can choose, each as in `total`, or with a name for the menu and the title: `{ total: "amount", label: "Revenue" }` (type `ChartTotalChoice`)                                                            |
| `name`         | —                                                   | Keeps the choice in the [address and in saved views](/tables/charts#name)                                                                                                                                                   |

| Event                       | Gets                                                                                                                      |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `update:by`, `update:total` | What the user has chosen, or an address or a view has: for [`v-model:by` and `v-model:total`](/tables/charts#held-choice) |

| Slot      | Gets                                                                                                                                    | Replaces                                                                                 |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `default` | `chart` (what [`useTableChart()`](/api/vue-table-state#usetablechart) gives), `type`, `labelledby`, `shown`, `show()`, `trendId`        | The [drawing](/tables/own-charts#drawing)                                                |
| `head`    | `title`, `moreText`, `id`, `shown`, `refs`, `ref`, `setRef()`, `trend`, `trendId`, `byChoices`, `totalChoices`, `setBy()`, `setTotal()` | The content of the head. The title in it needs the `id`, the text of the trend `trendId` |
| `tools`   | —                                                                                                                                       | Nothing: [controls of yours](/tables/charts#tools) in the head. Not with the slot `head` |
| `empty`   | —                                                                                                                                       | The text when nothing matches                                                            |

A user who may not see the field or the total gets no chart. `controls.chart` replaces the drawing of all charts. The class [`as-no-card`](/tables/charts#card) takes the frame away. The token `--as-chart-height` is the [height](/tables/charts#size) of the drawing, `--as-chart-color-1` to `--as-chart-color-8` are the [colors](/tables/charts#colors) of the slices.

### `<AsFilters>` {#asfilters}

The filter bar: one input for each filter field. It has no element of its own: other attributes go to every input.

| Prop           | Default            | Meaning                                                                          |
| -------------- | ------------------ | -------------------------------------------------------------------------------- |
| `filterFields` | those of the table | The columns to show                                                              |
| `maxVisible`   | all                | How many stand in the bar. The others go behind a button                         |
| `overflow`     | `"popover"`        | `"none"` leaves the others out                                                   |
| `residual`     | `true`             | Shows the [conditions no field can hold](/tables/custom-conditions)              |
| `overflowOpen` | —                  | Whether the popover is open. With `v-model:overflow-open`                        |
| `fold`         | `false`            | The bar can be [folded to one line](/tables/filtering#fold), and is below 640 px |
| `folded`       | by the width       | With `fold`: whether it is folded. With `v-model:folded`                         |

| Event                                                     | When                                                                       |
| --------------------------------------------------------- | -------------------------------------------------------------------------- |
| `@overflow-open-auto-focus`, `@overflow-close-auto-focus` | The popover moves the focus. `event.preventDefault()` keeps it where it is |

| Slot               | Gets                               | Is                                                                                                                    |
| ------------------ | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `overflow-trigger` | `activeCount`, `open`              | The button                                                                                                            |
| `overflow`         | `columns`, `close()`               | The content of the popover                                                                                            |
| `fold-trigger`     | `text`, `count`, `items`, `folded` | What is in the button that folds the bar. `items` as in [`useFilterSummary()`](/api/vue-table-state#usefiltersummary) |

Guides: [The filter bar](/tables/filtering#asfilters-—-the-filter-bar), [Fewer inputs in the bar](/tables/own-filters#overflow).

### `<AsTableActions>` {#astableactions}

The buttons for the actions of the table, or of the selected rows. It shows nothing when there are none.

`level` says which ones: `"table"`, `"row"`, `"rows"`. By default it is `"auto"`, and goes by the selection: none, one row, several.

| Slot        | Gets                                                                                                                                               | Is                                              |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `default`   | `defaultAction`, `otherActions`, `trailingRowActions` (those for several rows, while one is selected), `level`, `ids`, `target`, `count`, `invoke` | Your buttons in place of ours                   |
| `button`    | `action`                                                                                                                                           | What stands in the button of the default action |
| `menu-item` | `action`                                                                                                                                           | What stands in an entry of the menu             |

In the slot `default`, run an action with [`state.actions.trigger()`](/api/vue-table-state#usetableactions). `invoke` runs it without asking. Guide: [Actions & Selection](/tables/actions).

### `<AsPresetPicker>` {#aspresetpicker}

The menu for [saved views](/tables/presets#the-picker). It has no props. In a table without `preset`, and for a user who may not have views, it shows nothing.

### `<AsStatusBadge>` {#asstatusbadge}

A word with the color and the icon of a status: `<AsStatusBadge status="error">Overdue</AsStatusBadge>`. It needs no table around it.

| Prop     | Default  | Meaning                                                                                       |
| -------- | -------- | --------------------------------------------------------------------------------------------- |
| `status` | required | `"good"`, `"warning"`, `"error"`, `"info"` or `"neutral"` (type [`UiStatus`](#cellstatusmap)) |
| `text`   | —        | Why it has this status: the tooltip, and what a screen reader says                            |

The slot `default` is the word. Without it, the badge shows `text`, else the name of the status.

### `<AsQuickView>` {#asquickview}

The window of a [quick view](/tables/quick-view). `<AsTable>` and `<AsWindowTable>` bring it; [a table of your own](/tables/own-ui) puts it once inside `<AsTableRoot>`. It has no props. The slots `content`, in place of the facts, and `footer`, below them, get the [`QuickViewContent`](#quickviewcontent).

### `<AsFacts>` {#asfacts}

Some fields of one record, each with its label, written as a table writes them: `<AsFacts :type="Customer" :row="customer" />`. It needs no table around it.

| Prop      | Default                    | Meaning                                                                                                     |
| --------- | -------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `type`    | —                          | The type of the record, imported from its `.as` file                                                        |
| `row`     | —                          | The record. Without it, the labels stand there alone                                                        |
| `fields`  | those with `@ui.dict.attr` | The paths of the fields, in this order                                                                      |
| `facts`   | —                          | In place of these three: labels and texts of your own, or from [`recordFacts()`](/api/ui-table#recordfacts) |
| `loading` | `false`                    | A pale bar in the place of each missing value                                                               |

## Options in detail {#option-types}

### `RowActionsConfig` {#rowactionsconfig}

The prop `rowActions`. Guide: [Actions of a Row](/tables/row-actions).

| Option      | Default | Meaning                                                                                                                                            |
| ----------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `include`   | all     | The names of the actions to offer. It can only take away: a row never gets an action that the server does not allow. It does not count for `extra` |
| `exclude`   | none    | The names of the actions to leave out                                                                                                              |
| `overrides` | none    | Another `label`, `icon`, `intent` or `promptText`, by the name of the action                                                                       |
| `extra`     | none    | Actions of your page: `LocalRowAction[]`                                                                                                           |

```typescript
interface LocalRowAction<TRow extends Record<string, any> = Record<string, unknown>> {
  name: string;
  label: string;
  icon?: string;
  /** The color: `"positive"`, `"negative"`, `"warning"`, `"primary"` or `"secondary"`. */
  intent?: TDbActionInfo["intent"];
  /** The question before. `$1` is the name of the row. */
  promptText?: string | [string, string];
  /** Makes it a link. */
  href?: (row: TRow) => string;
  /** Runs it. A rejection counts as a failure. */
  onInvoke?: (row: TRow, pk?: Record<string, unknown>) => void | Promise<void>;
  /** `false` hides it, a text disables it and says why. */
  enabled?: (row: TRow) => boolean | string;
}
```

### `AsPresetConfig` {#preset-option}

The prop `preset`. It is read once, but for the place of the views: another `url`, or a `url` in place of a `store`, [is followed](/tables/browser-presets#move-live). The view of the user replaces the filters, the sorting and the columns that your page starts with.

| Name            | Default                                     | Meaning                                                                                                                               |
| --------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `url`           | this or `store`                             | The [endpoint for the views](/tables/server-presets): `"/api/presets"`                                                                |
| `store`         | this or `url`                               | A [place without an endpoint](/tables/browser-presets): `browserPresets()`                                                            |
| `tableKey`      | required                                    | A name for this table                                                                                                                 |
| `app`           | that of [`AS_PRESETS_APP`](#as-presets-app) | The name of your app                                                                                                                  |
| `systemPresets` | none                                        | [Views of your app](/tables/presets#what-a-system-preset-owns): [`SystemPresetInput[]`](/api/ui-table-presets#presets-system-presets) |
| `aspects`       | all but `itemsPerPage`                      | The [parts](/tables/presets#aspects) a view can have                                                                                  |
| `systemAspects` | `aspects`                                   | The parts that the views of your app have                                                                                             |
| `persistDrafts` | `false`                                     | Keeps [changes that are not saved](/tables/preset-rules#drafts) in the browser. **Pass `draftScope` with it**                         |
| `draftScope`    | none                                        | The id of the user, a ref or a function. Without it, all users of a browser share one draft                                           |

### `ColumnMenuConfig` {#columnmenuconfig}

Each entry of the menu of a column, `true` by default: `sort`, `filters`, `hide`, `resetWidth`. `resetWidth` stands for both entries of the width, "Fit width" and "Reset width"; "Fit width" is there only while columns can be resized. Without any entry, a click on the header does nothing.

### `RowDeleteOpt` {#rowdeleteopt}

`label`, `icon` and `intent` of the action that deletes a row, and `confirm`, the question before. `confirm: ""` deletes **without asking**.

### `RowHookContext` {#rowhookcontext}

```typescript
interface RowHookContext {
  /** The place on the page; in an `<AsWindowTable>`, in all rows. */
  index: number;
  readonly selected: boolean;
}
```

The types of the functions are `RowClassHook`, `RowAttrsHook` and `RowSelectableHook`.

### `QuickViewMap`, `QuickViewSettings` {#quickviewmap}

The prop `quickView`. Guide: [Quick View of a Record](/tables/quick-view#settings).

```typescript
/** By the path of the column. */
type QuickViewMap = { readonly [path: string]: QuickViewEntry };
/** `true`: the facts that the model marks. A list: these fields. `null`, `false`: none. */
type QuickViewEntry = boolean | readonly string[] | QuickViewSettings | null | undefined;

interface QuickViewSettings {
  /** Default: the fields with `@ui.dict.attr`. */
  fields?: readonly string[] | undefined;
  /** The record's page: `"/customers/$1"`, or a function of the key. */
  href?: string | ((key: any) => string | null | undefined) | undefined;
  /** What the name opens. Default `"view"`. */
  name?: "view" | "link" | undefined;
  /** Also when the mouse rests on the name. */
  hover?: boolean | undefined;
}
```

### `QuickViewContent` {#quickviewcontent}

What a quick view shows now: what the slots `quick-view-content` and `quick-view-footer` get, and `content` of [`useAsQuickView()`](/api/vue-table-state#useasquickview).

| Member          | What it is                                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `row`, `column` | The row and the column of the name that opened it                                                                                           |
| `phase`         | `"wait"` for the first 150 ms, `"loading"`, `"ready"`; `"none"`: there is no such record, or it is not for this user; `"failed"`: ask again |
| `error`         | Of `"failed"`: why. Its `name` is `"OfflineError"` when the server did not answer                                                           |
| `title`         | The name                                                                                                                                    |
| `description`   | The line below it. `null` while it loads, `undefined` when there is none                                                                    |
| `facts`         | The facts (type [`Fact`](/api/ui-table#recordfacts)): `path`, `label` and `text`, which is `undefined` while it loads                       |
| `record`        | The fields read of the record; `undefined` until it is there                                                                                |
| `link`          | `href` and `text` ("Open customer") of the record's page, if the column has an address (type `QuickViewLink`)                               |
| `id`            | Another number for each record it opens                                                                                                     |
| `anchor`        | The element that opened it                                                                                                                  |
| `byHover`       | The mouse alone opened it, so it goes with the mouse                                                                                        |

### `CellStatusMap`, `UiStatus` {#cellstatusmap}

The props `cellStatus` and `rowStatus`. Guide: [The status of cells and rows](/tables/customization#status).

```typescript
type UiStatus = "good" | "warning" | "error" | "info" | "neutral";
interface UiStatusInfo {
  status: UiStatus;
  /** The tooltip, and what a screen reader says. */
  text?: string | undefined;
}
/** Nothing: the cell or the row stays as it is. */
type UiStatusAnswer = UiStatus | UiStatusInfo | null | undefined;

/** By the path of the column. `null` is none. `OwnColumns`: the keys of `displayColumns`. */
type CellStatusMap<Row = any, OwnColumns extends string = never> = {
  readonly [Path in FieldPathOf<Row> | OwnColumns]?:
    | ((row: Row) => UiStatusAnswer)
    | null
    | undefined;
};
type RowStatusHook<Row = any> = (row: Row) => UiStatusAnswer;
```

## Parts you can replace {#controls}

### `TAsTableControls` {#tastablecontrols}

The map for the prop `controls`. Name only what you replace; `null` for a dialog leaves it out. Your component gets these props, and has to emit these events:

| Key                                                                                 | Props                                                                                                                                                                                                                                         | Events and slots                                                                                                                               |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `headerCell`                                                                        | `column`, `sortDirection` (`"asc"`, `"desc"` or `null`), `filters`, `columnMenu`, `widthEntry`, and `onFitWidth(column)`, a function, or nothing where columns cannot be resized                                                              | `sort(column, direction)`, `filter(column)`, `hide(column)`, `filters-off(column)`, `reset-width(column)`                                      |
| `columnMenu`                                                                        | `column`, `order`, `filters`, `config`, `widthEntry`, and `onFitWidth()` as above                                                                                                                                                             | `sort(direction)`, `filter`, `hide`, `filters-off`, `reset-width`. The default slot is the button that opens it, and gets `open` and `hasMenu` |
| `rowActions`                                                                        | Those of a [cell](#cell-contract), and `pk` and `actions`                                                                                                                                                                                     | —                                                                                                                                              |
| `filterField`                                                                       | `column`                                                                                                                                                                                                                                      | —                                                                                                                                              |
| `filterInput`                                                                       | `column`, `condition`, `filterType`                                                                                                                                                                                                           | `update:condition(condition)`                                                                                                                  |
| `filterValueHelp`                                                                   | `column`, `modelValue` (the picked conditions)                                                                                                                                                                                                | `update:modelValue(picked)`                                                                                                                    |
| `residualFilter`                                                                    | `expr`, and `index`, its place in `residualFilters`                                                                                                                                                                                           | —                                                                                                                                              |
| `fieldsSelector`                                                                    | `columns`, `modelValue` (paths), and the attribute `aria-label`, the name of the list for a screen reader. It is used twice, for the columns and for the filters                                                                              | `update:modelValue(paths)`. The slot `label` gets `label` and `value`                                                                          |
| `sortersConfig`                                                                     | `columns`, `forceSorters`, `modelValue`                                                                                                                                                                                                       | `update:modelValue(sorters)`                                                                                                                   |
| `groupingConfig`                                                                    | `modelValue` (a [`TableGrouping`](/api/ui-table#tablegrouping))                                                                                                                                                                               | `update:modelValue(grouping)`                                                                                                                  |
| `groupRowsDialog`                                                                   | `row`, `filter`, `open`, `link` (`href`, `follow(event)`) and `rowActionsColumn` of [`group-rows`](/tables/totals#rows-page), and `onCloseAutoFocus(event)`, a function that puts the focus back on the group                                 | `update:open(open)`                                                                                                                            |
| `exportDialog`                                                                      | `exporter` (what [`useAsExportButton()`](/api/vue-table-state#useasexportbutton) gives; `open` tells whether to show it), `choice`                                                                                                            | `update:choice(choice)`                                                                                                                        |
| `quickView`                                                                         | none. It takes what it shows from [`useAsQuickView()`](/api/vue-table-state#useasquickview). `null`: no window                                                                                                                                |                                                                                                                                                |
| `chart`                                                                             | `chart`, `type`, `labelledby`, `shown`, `trendId` (the element with the text of the trend, for `aria-describedby` of the list), and `show(point)`, a function (type `AsChartDrawingProps`): see [Another drawing](/tables/own-charts#drawing) |
| `filterDialog`, `configDialog`, `confirmDialog`, `actionFormDialog`, `presetDialog` | None. A dialog reads the table and is on the page all the time: see [Dialogs](/api/vue-table-state#dialog-hooks)                                                                                                                              | —                                                                                                                                              |

Guides: [Dialogs, menus and controls](/tables/customization#controls-map-controls), [Dialogs of Your Own](/tables/own-dialogs).

### Our components {#default-parts}

They work inside a table, on their own or around yours:

| Component                                                               | Shows                                                                                                                    |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `AsTableHeaderCell`                                                     | The label of a column, the arrow, the button of the menu                                                                 |
| `AsColumnMenu`                                                          | The menu of a column                                                                                                     |
| `AsRowActions`                                                          | The actions of a row. Without `pk`, the id comes from `row`. `actions` shows exactly these, in place of those of the row |
| `AsFilterField`                                                         | The filter of one column, as in the bar: `<AsFilterField :column="column" />`                                            |
| `AsFilterInput`                                                         | The value of one condition                                                                                               |
| `AsResidualFilter`                                                      | The chip of a condition no field can hold                                                                                |
| `AsFilterDialog`, `AsConfigDialog`, `AsPresetDialog`, `AsConfirmDialog` | The dialogs. A table loads them when they are needed. One given in `controls` is there from the start                    |
| `AsGroupRowsDialog`                                                     | The [rows of a group](/tables/totals#rows). It takes the props of `groupRowsDialog` above                                |
| `AsChartBars`, `AsChartColumns`, `AsChartLine`, `AsChartPie`            | The drawings of a [chart](/tables/charts). `AsChartPie` is for a donut too. They take the props of `chart` above         |

The form of an action, `AsActionFormDialog`, is only in `@atscript/vue-table/as-action-form-dialog`, and the [dialog of an export](/tables/export-dialog), `AsExportDialog`, only in `@atscript/vue-table/as-export-dialog`.

### `createDefaultControls()` {#createdefaultcontrols}

```typescript
function createDefaultControls(): TAsTableControls;
```

Our components as a map. A table has them **without this map**. It puts the code of all dialogs into the first file of your app.

## Cells

### `createDefaultCellTypes()` {#createdefaultcelltypes}

```typescript
function createDefaultCellTypes(): TAsCellTypeComponents;

/** Cells by type. */
type TAsCellTypeComponents = {
  text: Component;
  number: Component;
  boolean: Component;
  date: Component;
  datetime?: Component;
  relative?: Component;
  array: Component;
  object: Component;
  enum: Component;
  ref: Component;
  /** The actions of a row. */
  __actions?: Component;
} & Record<string, Component>;
```

The cells for `types`. To change some: `{ ...createDefaultCellTypes(), date: MyDateCell }`. [Which cell a column gets](/tables/cells#default-cell-type-map) lists the types.

| Component          | Shows                                                    |
| ------------------ | -------------------------------------------------------- |
| `AsTableCellValue` | The text of the value, for all types without another one |
| `AsCellNumber`     | Numbers, money and units, at the right                   |
| `AsCellDate`       | Dates and times, with the full one as a hint             |
| `AsCellArray`      | A list as chips                                          |
| `AsCellJson`       | An object as JSON                                        |
| `AsCellUnion`      | A value of several types                                 |

### A cell of your own {#cell-contract}

It gets the props `row` and `column`, and **renders the `<td>` itself**. Its role, width and classes come as attributes, which Vue puts on the root element: so let the `<td>` be the only root. For the value, take `getCellValue(row, column.path)`. For a single column there is no need for a component: use the slot `cell-<path>`, which is only what goes into the `<td>`. Guide: [Cells of Your Own](/tables/custom-cells#the-cell-contract).

### `resolveCellComponent()` {#resolvecellcomponent}

```typescript
function resolveCellComponent(
  column: ColumnDef,
  ctx?: Pick<TableContext, "types" | "components" | "controls"> &
    Partial<Pick<TableContext, "state">>,
): Component;
```

The component for the cells of a column, for a table of your own: `ctx` is the result of [`useTableContext()`](/api/vue-table-state#usetablecontext). The name in `@ui.table.component` comes first, then the type, then `AsTableCellValue`. Guide: [Your Own `<table>` with Vue](/tables/own-table-vue).

### `useTableComponent()` {#usetablecomponent}

```typescript
function useTableComponent<K extends keyof TAsTableControls>(
  key: K,
  fallback: Component,
): Component;
```

The component that the app has in `controls` for a part, else `fallback`.

## Pick a row in a form {#pick-a-row}

### `<AsValueHelpDialog>` {#asvaluehelpdialog}

A dialog with the table of a [value help](/forms/reference-lists), to pick one row. It works without a table around it.

| Prop            | Default                | Meaning                                                                            |
| --------------- | ---------------------- | ---------------------------------------------------------------------------------- |
| `info`          | required               | Which table: `valueHelpInfo` of a field or a column                                |
| `open`          | `false`                | Whether it is open. With `v-model:open`                                            |
| `scope`         | that of `info`         | [Which rows are offered](/api/ui-value-help), for the values that the form has now |
| `search`        | none                   | A text to search for at the start                                                  |
| `title`         | the label of the table | The heading                                                                        |
| `clientFactory` | that of the app        | Makes the HTTP client                                                              |

| Event               | With      | When                                                                           |
| ------------------- | --------- | ------------------------------------------------------------------------------ |
| `@pick`             | `(row)`   | The user has picked it, with Enter or a double click. The dialog closes itself |
| `@close-auto-focus` | `(event)` | The focus goes back. `event.preventDefault()`, to put it elsewhere             |

### `<AsRefPicker>` {#asrefpicker}

The input for a reference, with a button that opens this dialog. Put it into the `types` of a form: `{ ...createDefaultTypes(), ref: AsRefPicker }`. It takes the [props of a field component](/api/vue-form), as [`<AsRef>`](/api/vue-form#asref-slots) does. Guide: [A picker dialog](/forms/reference-lists#a-picker-dialog-asrefpicker).

## For the whole app {#providers}

### `AS_PRESETS_APP` {#as-presets-app}

```typescript
const AS_PRESETS_APP: InjectionKey<string>;

/** The name that a component has, for a component of your own. It throws if there is none. */
function injectPresetsApp(explicit?: string): string;
```

The name of your app, for saved views and [settings of the user](/tables/app-prefs). Once: `app.provide(AS_PRESETS_APP, "shop")`.

### `provideCellLocale()` {#providecelllocale}

```typescript
function provideCellLocale(source: MaybeRefOrGetter<CellLocale | undefined>): void;

interface CellLocale {
  /** `"de-DE"`. Default: that of the app (`provideAsLocale()`) with the country of the user, else of the browser. */
  locale?: string;
  /** `"Europe/Berlin"`. Default: that of the browser. */
  timeZone?: string;
  /** Another name of `locale`, which goes first. */
  language?: string;
  /** Another name of `timeZone`, which goes first. */
  timezone?: string;
}
```

The language and the time zone of the cells below the component that calls it, where they are not those of the app and the browser. It does not translate our texts, see [Languages](/guide/i18n). Guide: [The language and time zone of cells](/tables/cells#cell-locale).

### `setDefaultClientFactory()` {#setdefaultclientfactory}

```typescript
function setDefaultClientFactory(factory: ClientFactory): void;
function getDefaultClientFactory(): TypedClientFactory;
function resetDefaultClientFactory(): void;
```

How all tables, forms and pickers of the app make their HTTP client, for example with a token. The same functions as [in `@atscript/ui`](/api/ui-clients#clientfactory).
