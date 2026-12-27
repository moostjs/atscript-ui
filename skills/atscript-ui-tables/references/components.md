# Components and their options

Names here are those of React and of Vue in code; a Vue template writes them with dashes (`:force-filters`, `row-actions-column="last"`). Slots and `render…` props: [customization.md](customization.md).

## `<AsTableRoot>`

Holds the table and brings its dialogs (settings, filter, question, form of an action, saved views), so never put `<AsConfigDialog>` or the like inside. It draws nothing around its content.

**A change is used at once** only for the options marked ●. All others are read when the table is made: another value needs another `key` on `<AsTableRoot>`. The console says so in development.

| Option                                          | Default         |                                                                                                                                                                                                                                                                   |
| ----------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `url`                                           |                 | address of the controller: `/meta` and `/pages` are asked below it                                                                                                                                                                                                |
| `types`                                         | plain texts     | `createDefaultCellTypes()`: [cells.md](cells.md)                                                                                                                                                                                                                  |
| `components`                                    |                 | cells by the name in `@ui.table.component`                                                                                                                                                                                                                        |
| `controls`                                      | ours            | dialogs and menus of your own: [customization.md](customization.md#dialogs-menus-and-controls)                                                                                                                                                                    |
| `formTypes`, `formComponents`                   | ours            | `types` and `components` for the form of an action                                                                                                                                                                                                                |
| `rows` ●, `columns`, `searchPaths`, `localSort` |                 | in place of `url`: [data.md](data.md#rows-without-a-server)                                                                                                                                                                                                       |
| `queryFn`                                       |                 | loads the rows from another API: [data.md](data.md#an-api-of-your-own)                                                                                                                                                                                            |
| `clientFactory`                                 | that of the app | HTTP client, for a token: [core-functions.md](../../atscript-ui/references/core-functions.md#requests)                                                                                                                                                            |
| `metaKey`                                       | `url`           | `"/api/shops/:shop/orders"` when `/meta` is the same for each shop                                                                                                                                                                                                |
| `limit`                                         | `25`            | rows on a page at the start                                                                                                                                                                                                                                       |
| `blockSize`, `dragReleaseDebounceMs`            | `100`, `300`    | rows per request, and the wait after a jump, of `<AsWindowTable>`                                                                                                                                                                                                 |
| `queryOnMount`                                  | `true`          | `false`: no rows before the first change or `query()`                                                                                                                                                                                                             |
| `blockQuery` ●                                  | `false`         | `true` holds back every request, for rows and for [totals](totals.md)                                                                                                                                                                                             |
| `queryRows` ●                                   | `true`          | `false`: never asks for rows, for a page with totals only                                                                                                                                                                                                         |
| `maxQueryLength`                                | see right       | longest address of a request, with that of the page; a pasted filter list beyond it is refused. Default: 13,000 characters, but none with a server whose `/meta` has `readsByPost: true` (Atscript DB). `Infinity` for a `queryFn` that sends the query in a body |
| `forceFilters` ●, `forceSorters` ●              |                 | [data.md](data.md#filters-the-user-cannot-remove)                                                                                                                                                                                                                 |
| `alwaysSelected` ●                              |                 | fields to load without a visible column                                                                                                                                                                                                                           |
| `timeZone` ●, `weekStart` ●                     | of the cells    | where "today" begins; `1` Monday to `7` Sunday                                                                                                                                                                                                                    |
| `displayColumns`                                |                 | [columns.md](columns.md#a-column-the-server-does-not-have)                                                                                                                                                                                                        |
| `rowValueFn`                                    | the row         | `(row) => row.id`: what the selection holds: [selection.md](selection.md)                                                                                                                                                                                         |
| `selectionPersistence`                          | `"trim"`        | `"persist"`, `"clear"`: [selection.md](selection.md#after-a-new-request)                                                                                                                                                                                          |
| `selectAllMatching` ●                           | `false`         | [selection.md](selection.md#all-matching-rows)                                                                                                                                                                                                                    |
| `rowActions` ●                                  |                 | which actions this page shows, and own ones: [actions.md](actions.md#actions-of-one-page)                                                                                                                                                                         |
| `refreshOnAction` ●                             | `true`          | loads the rows again after an action                                                                                                                                                                                                                              |
| `resolveHref`                                   | as it is        | puts the base path of the app into links: [actions.md](actions.md#links)                                                                                                                                                                                          |
| `preset`                                        |                 | saved views: [presets.md](presets.md)                                                                                                                                                                                                                             |
| `urlQuerySync`                                  | everything      | what is in the address: [url.md](url.md#leave-parts-out)                                                                                                                                                                                                          |

### What your page can hold

`filters`, `filterFields`, `sorters`, `grouping`, `searchTerm`, `ignoreSortersWhenSearched`, `pagination`, `columnNames`, `columnWidths`, `selectedRows`, `querySelection`; `urlQuery` comes from `useTableUrlQuery()`.

- Vue: `v-model:sorters="sorters"` holds it in your page, `:sorters="…"` alone is only the start.
- React: `sorters` + `onSortersChange` holds it, `defaultSorters` is only the start.
- **The table applies a change before it tells you**: a listener that ignores it undoes nothing. To refuse one, write the old value back.
- `pagination` wins over `limit`. An empty `columnNames` means all columns.

### Events

| Vue                   | React                 | With                                                                                                                 |
| --------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `@action`             | `onAction`            | `(action, ids, result, event?)`: an action has run or failed: [actions.md](actions.md#tell-the-user-what-happened)   |
| `@main-action`        | `onMainAction`        | `(row, index, event)`: double click or Enter on a row. With a listener the default action of the server does not run |
| `@error`              | `onError`             | `(error, kind)`: a request failed: [state.md](state.md#failures)                                                     |
| `@fields-dropped`     | `onFieldsDropped`     | a view or a link named fields this user may not see: [hidden-fields.md](hidden-fields.md)                            |
| `@unsupported-filter` | `onUnsupportedFilter` | a part of a link was left out: [url.md](url.md#parts-that-are-left-out)                                              |
| `@selection-reset`    | `onSelectionReset`    | "all matching rows" was dropped, because the filter changed                                                          |

## `<AsTable>`

One page of rows.

| Prop                                    | Default            |                                                                                                                                                       |
| --------------------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `select`                                | `"none"`           | `"single"`, `"multi"`                                                                                                                                 |
| `selectOn`                              | `"row"`            | `"control"`: only the checkbox picks, not a click on the row                                                                                          |
| `rowSelectable`, `rowClass`, `rowAttrs` |                    | functions of a row: [customization.md](customization.md#functions-for-a-row)                                                                          |
| `cellStatus`, `rowStatus`               |                    | what is good or bad: [customization.md](customization.md#the-status-of-cells-and-rows)                                                                |
| `quickView`                             |                    | the key facts of the record that a cell names: [customization.md](customization.md#quick-view-of-a-record)                                            |
| `rowActionsColumn`                      | `false`            | `"first"`, `"last"`, or `"merge-select"`: first, and only while `select` is `"none"`                                                                  |
| `rowDelete`                             | `false`            | `true` or `{ label, icon, intent, confirm }`: an action that deletes the row                                                                          |
| `enterAction`                           | `"main-action"`    | what Enter does: `"toggle-select"` always picks, `"passthrough"` nothing                                                                              |
| `columnMenu`                            | all                | `{ sort: true }` leaves only the sorting. Entries: `sort`, `filters`, `hide`, `resetWidth` ("Fit width" and "Reset width"); `{}`: no menu             |
| `reorderable`, `resizable`              | `true`             | dragging heads and their edges                                                                                                                        |
| `columnMinWidth`                        | `48`               | pixels                                                                                                                                                |
| `stickyHeader`                          | `true`             |                                                                                                                                                       |
| `headless`                              | `false`            | no head, so no sorting, menu or resizing; the widths stay. Do not hide the head with CSS                                                              |
| `virtualRowHeight`, `virtualOverscan`   | –, `5`             | for pages of hundreds of rows: draws only those in view. All rows get this height in pixels, and the table needs a box of limited height that scrolls |
| `rows`, `columns`                       | those of the table | others to show                                                                                                                                        |

Events: Vue `@row-click(row, event)`, `@row-dblclick`, `@main-action`; React `onRowClick`, `onRowDoubleClick`, and `className`. To open a row take the main action: Enter causes it too.

## `<AsWindowTable>`

All rows with one scrollbar: [pages-sorting-search.md](pages-sorting-search.md#thousands-of-rows). The props of `<AsTable>` without `stickyHeader`, `virtual…` and the last row; in Vue also without `columns`. Its own: `rows`, `minRows`, `maxRows` (here **numbers**: the height in rows, `maxRows` at most), `rowHeight` `32`, `wheelRowsPerTick` `1`.

## `<AsFilters>`

One input for each filter field, and a chip for each [condition no field can hold](filtering.md#conditions-no-field-can-hold). It has **no element of its own**: the element around it does the layout.

| Prop           | Default            |                                                                                                                       |
| -------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `filterFields` | those of the table | a fixed choice for this place                                                                                         |
| `maxVisible`   | all                | the others go behind a button "More filters" with the number of active ones. A fixed number: the bar measures nothing |
| `overflow`     | `"popover"`        | `"none"` does not show the others at all; they still filter                                                           |
| `residual`     | `true`             | the chips                                                                                                             |

The button is yours with Vue `#overflow-trigger="{ activeCount, open }"`, React `renderOverflowTrigger`: **one** element that takes the focus, and in React passes its props and `ref` on. The content: `#overflow` / `renderOverflow` with `columns`, `close()`. Open from outside: `v-model:overflow-open` / `overflowOpen` + `onOverflowOpenChange`.

## `<AsTableActions>`, `<AsPresetPicker>`

`<AsTableActions>` shows the actions that fit the selection: none → those of the table, one row → its own, several → bulk. `level="table"`, `"row"` or `"rows"` fixes that. With nothing to show it is empty. `<AsPresetPicker>` is the menu of saved views, without props; it shows nothing without `preset` or when the server refuses.

## `<AsAnalyticalTable>`, `<AsKpis>`, `<AsChart>`

In a table with `grouping`, all over the same filters: totals per group (`label`, `bar`, `pageSize`, `@open-rows` / `onOpenRows`), [totals.md](totals.md); numbers that are better or worse than before, [kpis.md](kpis.md); [charts.md](charts.md).

## `<AsExportButton>`

All rows as an Excel or CSV file, with a dialog for the user, or at once with `direct`: [export.md](export.md).

## One import per file

`@atscript/vue-table/as-cell-date` (default export), `@atscript/react-table/as-cell-date` (named). In Vue `AsActionFormDialog` exists only as `@atscript/vue-table/as-action-form-dialog`, as it brings the form package.
