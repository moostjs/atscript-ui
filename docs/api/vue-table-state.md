---
description: The state of a table in Vue and its functions, and the composables of @atscript/vue-table for a table of your own, filters, actions, saved views, export and address.
package: "@atscript/vue-table"
outline: [2, 3]
framework: vue
counterpart: /api/react-table-state
---

# Table State & Composables (Vue)

What a table holds and can do, and the composables of [`@atscript/vue-table`](/api/vue-table) for components of your own. The guide is [The State of a Table](/tables/state).

```vue
<!-- Inside <AsTableRoot>. -->
<script setup lang="ts">
import { useTableContext } from "@atscript/vue-table";

const { state } = useTableContext();
const show = () => state.setFieldFilter("status", [{ type: "eq", value: ["open"] }]);
</script>

<template>
  <button type="button" @click="show">Only open ({{ state.totalCount.value }})</button>
</template>
```

**Inside and outside of a table.** The composables find the table around the component, so call them in `setup` of a component inside `<AsTableRoot>`. A page that renders `<AsTableRoot>` itself gets the state from a `ref` to it: [From outside of the table](/tables/state#from-outside).

## The table {#the-table}

### `useTableContext()` {#usetablecontext}

```typescript
function useTableContext(): TableContext;
/** The same, `undefined` outside of a table. */
function useTableContextOptional(): TableContext | undefined;

interface TableContext {
  state: ReactiveTableState;
  client: ClientLike;
  /** Where the rows come from. `undefined` for a table with `rows`. */
  source?: TableSource;
  /** The language that the table asks the server in. */
  locale?: string;
  /** The maps of `<AsTableRoot>`. */
  controls: TAsTableControls;
  types?: TAsCellTypeComponents;
  components?: Record<string, Component>;
  formTypes?: TAsTypeComponents;
  formComponents?: Record<string, Component>;
}
```

`TableSource` has the `url` of the table, and its options `metaKey`, `displayColumns`, `alwaysSelected` and `weekStart`, for a second table over the same rows.

The table around the component. It throws outside of one, also in the component that renders `<AsTableRoot>` itself.

### `ReactiveTableState` {#reactivetablestate}

The type of `state`: [what the table holds](#state-table) as refs, and its [functions](#functions). [The slot of `<AsTableRoot>`](/api/vue-table#root-slot) has most of it without `.value`.

### `useTable()` {#usetable}

```typescript
function useTable(url: string, opts?: UseTableOptions): ReactiveTableState;
```

Makes a table without `<AsTableRoot>`, for the component that calls it and those inside. `<AsTable>`, `<AsFilters>` and the others work there.

`UseTableOptions` are the [props of `<AsTableRoot>`](/api/vue-table#astableroot) with these differences:

- What your page holds is a `Ref`: `{ sorters: ref([]) }`.
- `forceFilters`, `forceSorters`, `alwaysSelected`, `timeZone` and `weekStart` may be a ref or a function, `blockQuery`, `queryRows` and `refreshOnAction` a function.
- The events are functions: `onActionResolved`, `onUnsupportedFilter`, `onFieldsDropped`, `onSelectionReset`. For the address there are `onUrlQueryChange` and `urlQueryReady`, a ref that turns `true` when the address has been read.
- There is no `rows`: see [`createStaticTableState()`](#createstatictablestate). `rowActions` and `selectAllMatching` are in the state.
- `provideContext: false` keeps it from the components inside, for a second table in one component. Default `true`.

::: warning It brings no dialogs
Put `<AsConfirmDialog />` and the others that you need beside your table. A question or a form that nothing shows counts as cancelled after a second: the action does not run, and `prompt()` returns `false`. In development the console says so.
:::

Call [`provideCellLocale()`](/api/vue-table#providecelllocale) and `provideAsLocale()` in a component **above** the one that calls `useTable()`: it does not see what its own component provides.

## What a table holds {#state-table}

**What the user has chosen.** Write these: `state.sorters.value = […]`. Pass new arrays and objects, do not change the old ones.

| State                                         | Holds                                                                                                                                                                                                                       |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `filters`                                     | The conditions of each column: [`FieldFilters`](/api/ui-table#fieldfilters)                                                                                                                                                 |
| `filterFields`                                | The columns that have an input in the filter bar. Independent of `filters`                                                                                                                                                  |
| `residualFilters`                             | [Conditions no field can hold](/tables/custom-conditions)                                                                                                                                                                   |
| `sorters`                                     | `[{ field: "due", direction: "asc" }]`                                                                                                                                                                                      |
| `grouping`                                    | The [groups and totals](#totals): a [`TableGrouping`](/api/ui-table#tablegrouping), always complete. `null` without any, and until the columns are loaded                                                                   |
| `charts`                                      | What the user has chosen in [charts with a `name`](/tables/charts#name), as `{ main: { by: "country" } }`: [`TableCharts`](/api/ui-table#tablecharts), a `ChartPick` for each. A chart that is as at its start is not in it |
| `searchTerm`                                  | The search text                                                                                                                                                                                                             |
| `ignoreSortersWhenSearched`                   | Whether [the best matches come first](/tables/search#search-relevance-sort-suppression)                                                                                                                                     |
| `pagination`                                  | `{ page: 1, itemsPerPage: 25 }`                                                                                                                                                                                             |
| `columnNames`                                 | The paths of the visible columns, in their order                                                                                                                                                                            |
| `columnWidths`                                | `{ due: { w: "160px", d: "12.3em" } }`: now, and by default                                                                                                                                                                 |
| `selectedRows`                                | The selection, as `rowValueFn` gives it, else the rows                                                                                                                                                                      |
| `querySelection`                              | The selection of [all matching rows](/tables/select-all-matching), or `null`                                                                                                                                                |
| `topIndex`                                    | In an `<AsWindowTable>`: the first row in view                                                                                                                                                                              |
| `configDialogOpen`, `configTab`, `configTabs` | Whether the settings are open, at `"columns"`, `"filters"`, `"sorters"` or `"groups"`, and [which tabs](/tables/config-dialog#tabs) they have                                                                               |

**The rows.**

| State                      | Holds                                                                                                                                                                                                                      |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `results`                  | The loaded rows, with [the fields that were asked for](/tables/extra-fields)                                                                                                                                               |
| `renderedResults`          | The same in the order shown, when a column is sorted in the browser                                                                                                                                                        |
| `totalCount`               | How many rows match. While `totalCountKnown` is `false`, there are [at least so many](/tables/pagination#astable-—-paginated)                                                                                              |
| `totalCountKnown`          | `false`: the source does not say how many there are                                                                                                                                                                        |
| `loadedCount`              | How many are loaded                                                                                                                                                                                                        |
| `loading`                  | Nothing can be said about the rows yet: show a table that is loading, not an empty one                                                                                                                                     |
| `querying`, `queryingNext` | Rows are on their way; more rows below the loaded ones are                                                                                                                                                                 |
| `mustRefresh`              | The rows no longer fit the filters and the sorting, and new ones are coming                                                                                                                                                |
| `queryError`               | Why there are no rows. `null` when a request succeeds                                                                                                                                                                      |
| `rowsAge`                  | `{ at, isOld, isOther }`: when the rows were read, in milliseconds, and whether they are old for want of [a connection](/tables/offline). `undefined` without rows                                                         |
| `lastError`                | `{ error, kind }` of the last failure, also of a block of rows. It stays after a later success. Of silent refreshes that fail in a row, it has the first. See [When a request fails](/tables/refresh#when-a-request-fails) |

**The table and its columns.**

| State                                                       | Holds                                                                                    |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `tableDef`                                                  | The [definition](/api/ui-tables#tabledef), `null` until it is loaded                     |
| `loadingMetadata`, `metadataError`                          | It is on its way; why it did not come                                                    |
| `allColumns`, `columns`, `sortableColumns`                  | All [columns](/api/ui-tables#columndef), the visible ones, those one can sort by         |
| `dimensions`, `measures`                                    | The columns of a [table with totals](/tables/totals) to group by, and those with a total |
| `localColumnPaths`                                          | The paths of the [extra columns](/tables/display-columns) of your page                   |
| `forceFilters`, `forceSorters`, `timeZone`, `clientFactory` | What your page has set                                                                   |

**Selection, actions, dialogs.**

| State                                    | Holds                                                                                    |
| ---------------------------------------- | ---------------------------------------------------------------------------------------- |
| `selectedCount`                          | How many rows are selected, of either kind                                               |
| `selectedRowObjects`                     | The selected rows themselves, as far as they are loaded                                  |
| `selection`                              | A [`TableSelection`](#tableselection): the ids, or the query for all matching rows       |
| `canSelectAllMatching`, `selectAllOffer` | Whether all matching rows can be selected, and whether to offer it now                   |
| `allowSelectAllMatching`, `rowActions`   | The props `selectAllMatching` and `rowActions`. Write them for a table from `useTable()` |
| `activeIndex`                            | The row the keyboard is on, `-1` for none                                                |
| `actions`                                | [The actions](#usetableactions)                                                          |
| `preset`                                 | [Saved views](#presetsurface)                                                            |
| `filterDialogColumn`                     | The column whose filter dialog is open, or `null`                                        |
| `confirmRequest`, `actionFormRequest`    | The question and the form that wait for the user. See [Dialogs](#dialog-hooks)           |

**Functions that only read.** In a template or a `computed` they follow the state.

| State                                                                                        | Returns                                                                          |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `isPkSelected(key)`                                                                          | Whether the row with this value of `rowValueFn` is selected                      |
| `isRowSelectable(row, index)`                                                                | `{ ok, reason }`: what `rowSelectable` says                                      |
| `selectAllState(rows?)`                                                                      | `"all"`, `"some"` or `"none"` of the rows are selected. Default: the loaded ones |
| `rowValueFn(row)`, `rowOf(key)`                                                              | The value of a row in the selection, and the loaded row for a value              |
| `cellText(row, column)`, `cellItems(row, column)`, `valueText(column, value)`, `textOptions` | [Texts](#value-texts)                                                            |
| `cellStatus(row, column)`                                                                    | [The status of a cell](#cell-status)                                             |

## Functions {#functions}

After a change the table loads the rows by itself: **do not call `query()` for that**.

**Load.**

| Function                                       | What it does                                                                                                                                                                    |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `query(options?)`                              | [Loads the rows again](/tables/refresh), and the totals. `{ silent: true }`: without a sign of loading, for a timer                                                             |
| `queryImmediate(options?)`                     | The same, without waiting for other changes. The promise ends when the rows are there                                                                                           |
| `queryNext()`                                  | Loads more rows below the loaded ones                                                                                                                                           |
| `invalidate()`                                 | Forgets all loaded rows. An `<AsWindowTable>` then loads those in view. For an `<AsTable>` call `query()` too                                                                   |
| `buildQuery({ columnPaths, includeActions }?)` | The query that the table would send, without the page (type `BuildQueryOptions`)                                                                                                |
| `fetchPage(query, page, size, { signal }?)`    | Loads a page of any query as the table does, `page` from 1, and changes nothing. Returns `{ data, count }`                                                                      |
| `applyUrlQuery(text, { mode }?)`               | Applies the query of a link. `"merge"` adds to what is there, `"replace"` removes other filters and sorting first. Without `mode` it adds, but a link with `$snapshot` replaces |

**Filters and columns.**

| Function                                                      | What it does                                                    |
| ------------------------------------------------------------- | --------------------------------------------------------------- |
| `setFieldFilter(path, conditions)`, `removeFieldFilter(path)` | The conditions of one column                                    |
| `setResidualFilters(list)`, `removeResidualFilter(index)`     | [Conditions no field can hold](/tables/custom-conditions)       |
| `resetFilters()`                                              | Removes all conditions. The inputs stay                         |
| `addFilterField(path)`, `removeFilterField(path)`             | Shows and hides an input of the filter bar. The condition stays |
| `setColumnWidth(path, width)`, `resetColumnWidth(path)`       | The width: `"160px"`                                            |

**Selection.**

| Function                                              | What it does                                                                    |
| ----------------------------------------------------- | ------------------------------------------------------------------------------- |
| `toggleRow(row, index, mode)`                         | Selects a row, or removes it from the selection. With `"single"` no other stays |
| `selectAll(rows)`, `deselectAll(rows)`                | Adds and removes rows. Those that cannot be selected are left out               |
| `toggleAll(rows?)`                                    | As the checkbox in the header. Default: the loaded rows                         |
| `clearSelection()`, `selectAllMatching()`             | Nothing, or [all matching rows](/tables/select-all-matching)                    |
| `setActive(index)`, `clearActive()`, `getActiveRow()` | The row the keyboard is on                                                      |
| `requestMainAction(event)`                            | Opens this row, as Enter does                                                   |

**Dialogs and the rest.**

| Function                                          | What it does                                                                                                                                                                 |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `showConfigDialog(tab?, tabs?)`                   | Opens the settings, at `"columns"`, `"filters"`, `"sorters"` or `"groups"`; `tabs` are [the tabs it has](/tables/config-dialog#tabs)                                         |
| `openFilterDialog(column)`, `closeFilterDialog()` | The filter dialog of a column                                                                                                                                                |
| `prompt(message, options?)`                       | Asks the user in the dialog of the table: `Promise<boolean>`. `options`: `confirmButton`, `cancelButton`, and `scope` for the color, such as `"error"` (type `ConfirmScope`) |
| `cellBindings(row, column, index)`                | [What `@ui.table.*` says](#cell-bindings) for a cell                                                                                                                         |
| `loadValueTexts(columns, rows)`                   | Loads the texts of codes, for rows that the table has not loaded                                                                                                             |
| `valuePickers`                                    | [Which values a column offers](#value-pickers)                                                                                                                               |

## Rows of your own table {#own-rows}

For a `<table>` that you write yourself. Guide: [Your Own `<table>` with Vue](/tables/own-table-vue). For cards and lists the state is enough: [Your Own Table UI](/tables/own-ui). The widths and dragging a column are part of `<AsTable>`; there is no composable for them.

### `useTableRenderer()` {#usetablerenderer}

```typescript
function useTableRenderer(opts: UseTableRendererOptions): ComputedRef<ColumnDef[]>;
```

Tells the table how its rows are drawn, and returns the columns to draw, with one for the actions. **Once for each table.** All options but `window` are functions, so that they can change:

| Option             | Default          | Meaning                                                                                                        |
| ------------------ | ---------------- | -------------------------------------------------------------------------------------------------------------- |
| `select`           | required         | `() => "none"`, `"single"` or `"multi"`                                                                        |
| `rowSelectable`    | all rows         | `() => hook`, the [hook](/api/vue-table#rowhookcontext) of `<AsTable>`                                         |
| `cellStatus`       | none             | `() => map`, as [`cellStatus`](/api/vue-table#cellstatusmap) of `<AsTable>`                                    |
| `quickView`        | none             | `() => map`, as [`quickView`](/api/vue-table#quickviewmap) of `<AsTable>`                                      |
| `rowActionsColumn` | `false`          | `() => "last"`: the column with the actions (type `RowActionsColumnPlacement`). Its path is `ROW_ACTIONS_PATH` |
| `rowDelete`        | `false`          | `() => true`: adds an action that deletes the row                                                              |
| `columns`          | the visible ones | `() => ColumnDef[]`: other columns                                                                             |
| `window`           | `false`          | `true`: rows are loaded while the user scrolls                                                                 |

For a table with `window: true`, and for the keyboard, the state has these too:

| State                                                 | What it is                                                                                                        |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `topIndex`, `viewportRowCount`                        | The first row in view, and how many fit. You write both                                                           |
| `loadRange(skip, limit)`                              | Loads these rows, in blocks of `blockSize`. It never rejects                                                      |
| `dataAt(index)`, `loadingAt(index)`, `errorAt(index)` | A row by its place in all rows, `undefined` until it is there; whether it is on its way; why it did not come      |
| `handleNavKey(event, options?)`                       | For `@keydown` of your rows: arrows, Space, Enter. A button or an input in a cell keeps Space and Enter to itself |
| `rowId(index)`                                        | The `id` for the `<tr>`, for `aria-activedescendant`                                                              |

### `cellBindings` {#cell-bindings}

```typescript
interface ReactiveTableState {
  cellBindings: (row: Record<string, unknown>, column: ColumnDef, index: number) => CellBindings;
  // …
}

type CellBindings = {
  class?: HTMLAttributes["class"];
  style?: StyleValue;
} & Record<string, unknown>;
```

The classes, styles and attributes that [`@ui.table.*`](/tables/annotations) gives a cell in this row: `<td v-bind="state.cellBindings(row, column, index)">`. The component for a cell comes from [`resolveCellComponent()`](/api/vue-table#resolvecellcomponent).

### `cellStatus` {#cell-status}

```typescript
interface ReactiveTableState {
  cellStatus: (
    row: Record<string, unknown>,
    column: Pick<ColumnDef, "path">,
  ) => UiStatusInfo | undefined;
  // …
}
```

What [`cellStatus`](/tables/customization#status) of the table says of this cell, for a cell of your own. The component of `resolveCellComponent()` shows it by itself.

### `useTableNavBridge()` {#usetablenavbridge}

```typescript
function useTableNavBridge(
  state?: ReactiveTableState,
  opts?: UseTableNavBridgeOptions,
): TableNavBridge;

interface TableNavBridge {
  onKeydown: (event: KeyboardEvent, opts?: NavKeyOptions) => void;
  activeIndex: Ref<number>;
  setActive: (absIndex: number) => void;
  clearActive: () => void;
}
```

For an input outside of the table, such as a search box: the arrow keys move through the rows, Enter opens or selects one. Space, Home, End and letters stay with the input. Outside of `<AsTableRoot>` pass the `state`; without any table it throws. The options, also for one key (type `NavKeyOptions`):

| Kind of option | Default         | Meaning                                                                   |
| -------------- | --------------- | ------------------------------------------------------------------------- |
| `mode`         | `"none"`        | `select` of your table. In the options of the composable, also a function |
| `selectOn`     | `"row"`         | `selectOn` of your table (type `SelectOn`)                                |
| `enterAction`  | `"main-action"` | [What Enter does](/api/vue-table#astable) (type `EnterAction`)            |

## Texts and language {#value-texts}

```typescript
/** `cellText` and `cellItems` of the table around the component. */
function useCellText(): CellTexts;

interface CellTexts {
  /** The text that our cells show, also of a code or a date. */
  cellText: (row: Record<string, unknown>, column: ColumnDef) => string;
  /** The texts of a list. `undefined` if there are objects in it. */
  cellItems: (row: Record<string, unknown>, column: ColumnDef) => string[] | undefined;
}

/** The language and the time zone of cells. */
function useCellLocale(): {
  locale: ComputedRef<string>;
  timezone: ComputedRef<string | undefined>;
};
```

`state.valueText(column, value)` is the text of a code from [its dictionary](/tables/value-labels), and `undefined` until it is loaded. With `{ peek: true }` as a third argument it loads nothing. `state.textOptions` are the [options](/api/ui-table#celltextoptions) for [`formatCellText()`](/api/ui-table#cell-text), which this package exports too, for a text without a table. Guide: [The text our cells show](/tables/custom-cells#cell-text).

## Search and filters {#search-and-filters}

### `useTableSearch()` {#usetablesearch}

```typescript
function useTableSearch(): {
  searchTerm: Ref<string>;
  /** For `@input`. */
  onSearchInput: (event: Event) => void;
};
```

The search box. The table waits half a second after the last letter. Guide: [Search](/tables/search).

### `useTableFilter()` {#usetablefilter}

```typescript
function useTableFilter(
  column: MaybeRefOrGetter<ColumnDef | null | undefined>,
  state: ReactiveTableState,
): TableFilterModel;
```

A copy of the filter of one column, for a dialog. Guide: [A dialog](/tables/own-filters#a-dialog).

| Member                                                                       | What it is                                                                                                                                             |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `column`                                                                     | The column to pass to the input for a value: for an [amount in cents](/tables/filtering#amounts-in-cents) it has the digits of the currency            |
| `hint`                                                                       | What the user has to do first, "Filter by one currency first", or `undefined`                                                                          |
| `filterType`, `availableConditions`, `defaultCondition`                      | What the column can be filtered by                                                                                                                     |
| `shortcuts`, `applyShortcut(shortcut)`                                       | Today, last week and so on, for a date                                                                                                                 |
| `pickerMode`                                                                 | Where the values to choose from come from: `"dictionary"`, `"options"`, `"distinct"`, or `undefined` for none                                          |
| `picked`                                                                     | The chosen values, to read and write                                                                                                                   |
| `conditions`                                                                 | The others, at least one empty one, to read and write                                                                                                  |
| `addCondition()`, `removeCondition(index)`, `updateCondition(index, change)` | Change them                                                                                                                                            |
| `paste(index, text)`, `pasteNote`                                            | Adds each value of a [pasted list](/tables/filtering#paste-many-values) to an "equals" or "not equals", and says what it did. `false`: it is one value |
| `filledCount`                                                                | How many have a value                                                                                                                                  |
| `reset()`, `clear()`                                                         | Starts again with the filter of the table, or with none                                                                                                |
| `apply()`                                                                    | Writes it into the table                                                                                                                               |

### `useAsFilterField()` {#useasfilterfield}

```typescript
function useAsFilterField(column: MaybeRefOrGetter<ColumnDef>): UseAsFilterFieldReturn;
```

One input of the filter bar, for markup of your own inside of a table. It writes the filter of the column, and the table loads by itself. Guide: [Your input that takes a pasted list](/tables/own-filters#pasted-list).

| Member                                                                                                                   | What it is                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `search`, `setSearch(text)`                                                                                              | The typed text                                                                                                                                                                                     |
| `commitTyped()`                                                                                                          | Makes a condition, or several, of it. `false` if it is none                                                                                                                                        |
| `hint`, `locked`                                                                                                         | While an [amount in cents](/tables/filtering#amounts-in-cents) takes no value                                                                                                                      |
| `paste(text)`                                                                                                            | Adds each value of a pasted list. `false` if the text is one value                                                                                                                                 |
| `pasteResult`                                                                                                            | `FilterPasteResult`: `message`; `added`, how many; `rest`, what does not fit; `refused`, when they were too many; `canUndo` and `canUseAsOne`. `undefined` once the filter or the text has changed |
| `undoPaste()`, `pasteAsOne()`                                                                                            | Take the values away again, or look for the text as it was                                                                                                                                         |
| `onPasteKey(event)`                                                                                                      | For `keydown`: Ctrl+Z or Cmd+Z right after a paste undoes it. `true` if it did                                                                                                                     |
| `linkNote`                                                                                                               | Says that the filter is [too long for the address](/tables/url-state#too-long)                                                                                                                     |
| `chips`                                                                                                                  | `FilterChip[]`: `key`, `label`, `condition`, and `count` for one that stands for more than ten values                                                                                              |
| `removeChip(chip)`, `removeLast()`, `clear()`                                                                            | Remove one, the last one, all                                                                                                                                                                      |
| `hasPicker`                                                                                                              | Whether there is a list of values                                                                                                                                                                  |
| `open`, `openPicker()`                                                                                                   | Whether it is open, to read and write                                                                                                                                                              |
| `columns`, `rows`, `matching(rows)`, `rowValueFn(row)`                                                                   | What it shows, and which rows fit the typed text                                                                                                                                                   |
| `selected`                                                                                                               | The chosen values, to read and write                                                                                                                                                               |
| `loadingMetadata`, `serverSearch`, `pending`, `querying`, `queryError`, `noMatches`, `count`, `countLabel`, `seeAllText` | How far the list is                                                                                                                                                                                |
| `openDialog()`                                                                                                           | Opens the filter dialog of the column                                                                                                                                                              |

It keeps the source of the values and the language it was made with. Give your component a `:key` of `state.valuePickers.mode(column)` when that can change.

### `useDistinctPicker()` {#usedistinctpicker}

```typescript
function useDistinctPicker(
  column: ColumnDef,
  opts?: { limit?: number },
): {
  /** Each has `__value` and `__label`. */
  results: ShallowRef<Record<string, unknown>[]>;
  /** There are more: let the user type. */
  more: Ref<boolean>;
  querying: Ref<boolean>;
  queryError: ShallowRef<Error | null>;
  /** Call it when the list opens, and while the user types. */
  search: (text: string) => Promise<void>;
};
```

[The values that a column has](/tables/filter-pickers#distinct-values), for a list to choose from. `limit` is how many are loaded, 100 by default.

### `useValueHelpTable()` {#usevaluehelptable}

```typescript
function useValueHelpTable(
  info: ValueHelpInfo,
  opts?: UseValueHelpTableOptions,
): {
  /** The table inside, over the address of the value help. */
  state: ReactiveTableState;
  /** `undefined` on a server. */
  source: ValueHelpSource | undefined;
  /** The columns to show. */
  columns: ComputedRef<ColumnDef[]>;
  resolve: () => Promise<ResolvedValueHelp | null>;
  /** Loads the definition. Then call `state.query()`. */
  open: () => Promise<ResolvedValueHelp | null>;
  /** For a list: loads the rows for a text, without `open()`. */
  search: (text: string) => Promise<void>;
};
```

A table over a [value help](/forms/reference-lists), to pick rows from. It loads nothing by itself. `open()` and `resolve()` give `null` when this user may not read it: let the user type then.

#### `UseValueHelpTableOptions`

| Option                 | Default                  | Meaning                                                                                       |
| ---------------------- | ------------------------ | --------------------------------------------------------------------------------------------- |
| `scope`                | that of `info`           | A function that returns `filter`, only these rows, and `pinned`, the fields that it has fixed |
| `limit`                | `100`                    | Rows per page, and those that `search()` loads                                                |
| `provideContext`       | `true`                   | `false`: the components inside get the table around, not this one                             |
| `selectedRows`         | —                        | A ref with the picked values                                                                  |
| `selectionPersistence` | `"trim"`                 | As at `<AsTableRoot>`                                                                         |
| `clientFactory`        | that of the table around | Makes the HTTP client                                                                         |

### `useConditionFormat()` {#useconditionformat}

```typescript
function useConditionFormat(
  state: ReactiveTableState,
  opts?: { draft?: boolean },
): {
  /** `"on or after Oct 05, 2026"` */
  formatCondition: (column: ColumnDef | null | undefined, condition: FilterCondition) => string;
  formatValue: (path: string, value: unknown) => string | undefined;
  /** The label of a column. */
  labelOf: (path: string) => string | undefined;
};
```

The words for a chip. Call the functions while rendering: the text of a code may come later. With `{ draft: true }` it loads no texts of codes, for conditions that the user is still editing.

### `useFilterSummary()` {#usefiltersummary}

```typescript
function useFilterSummary(): FilterSummary;

interface FilterSummary {
  items: ComputedRef<FilterSummaryItem[]>;
  count: ComputedRef<number>;
  /** `"2 filters"` */
  text: ComputedRef<string>;
  /** All in one line, for `aria-label`. */
  label: ComputedRef<string>;
}

interface FilterSummaryItem {
  /** `undefined` for a condition that no field can hold. */
  path: string | undefined;
  /** `"Country"` */
  label: string;
  /** `"DE, FR"`; empty for a custom filter. */
  text: string;
  /** Takes the filter away. */
  clear: () => void;
}
```

What filters the table, in words, one item for each field in the order they were set. It is the line of [`<AsFilters fold>`](/tables/filtering#fold), for [markup of your own](/tables/own-filters#fold). The search text and `forceFilters` are not in it.

### `TableValuePickers` {#value-pickers}

`state.valuePickers`, for a filter of your own that offers the same values as ours.

```typescript
interface TableValuePickers {
  /** Which kind of list a column has. `undefined`: the user types. */
  mode: (column: ColumnDef) => ValuePickerMode | undefined;
  /** The column to choose with: for `"options"` it has the `options`. */
  boundColumn: (column: ColumnDef) => ColumnDef;
  /** The column to read and to word its conditions with. Another one only for an amount in cents: with `minorDigits`. */
  filterColumn: (column: ColumnDef) => ColumnDef;
  /** The values of a column, page by page. */
  distinctPager: (column: ColumnDef) => DistinctPager;
  /** Which of these codes the other table has, as text: `"7"` for `7`. Rejects when it cannot be read. */
  knownCodes: (info: ValueHelpInfo, values: readonly unknown[]) => Promise<Set<string>>;
  /** A request of yours has failed. After a 4xx the column has no list any more. */
  decline: (info: ValueHelpInfo, err: unknown) => void;
}
```

`"options"` lists `boundColumn(column).options`, `"distinct"` takes `useDistinctPicker()`, `"dictionary"` takes `useValueHelpTable()`.

`filterColumn(column)` is for `parseColumnFilterInput()` and `formatColumnCondition()`. Without it, an [amount in cents](/tables/filtering#amounts-in-cents) whose currency is in another field takes no value.

The parts of our filter bar and dialogs have no composables of their own. Replace a part in [`controls`](/api/vue-table#tastablecontrols), or build on those above.

## Groups and totals {#totals}

For a table with a [`grouping`](/tables/totals#grouping); `{}` is enough. Guides: [Totals in Your Own Design](/tables/own-totals), [Your Own Chart](/tables/own-charts), [KPI tiles without our look](/tables/kpis#own).

### `useTableTotals()` {#usetabletotals}

```typescript
function useTableTotals(options?: MaybeRefOrGetter<TableTotalsOptions>): UseTableTotalsReturn;
```

Totals over all rows, or with `by` one row for each group. They follow the filters and the search of the table.

#### `TableTotalsOptions`

| Option      | Default                 | Meaning                                                                                                                                   |
| ----------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `by`        | none                    | `"country"`, or `{ field: "soldAt", period: "week" }`                                                                                     |
| `totals`    | those of the `grouping` | `[{ fn: "sum", field: "revenue" }]`                                                                                                       |
| `limit`     | `50`                    | With `by`: how many groups. At most 100                                                                                                   |
| `sort`      | by the group            | With `by`: `{ total, direction }`                                                                                                         |
| `ownFilter` | `true`                  | `false`: the user's filter on the field `by` does not count, so that a [list by this field](/tables/own-totals#by-a-field) keeps its rows |

#### `UseTableTotalsReturn`

All but `refresh()` are refs.

| Member          | Holds                                                                                                                                                                                                                                                                                                                                              |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `numbers`       | Without `by`: each total with its number, a `TotalNumber`                                                                                                                                                                                                                                                                                          |
| `rows`          | With `by`: one `TotalsRow` for each group. Without it, one for all rows                                                                                                                                                                                                                                                                            |
| `totals`        | The totals, a `TotalInfo` for each cell of a row                                                                                                                                                                                                                                                                                                   |
| `loading`       | Numbers are on their way, also the first ones. Not during a [silent refresh](/tables/refresh#silent-live-refresh)                                                                                                                                                                                                                                  |
| `outdated`      | The same, and old numbers are there meanwhile                                                                                                                                                                                                                                                                                                      |
| `error`         | Why there are no numbers, else `null`                                                                                                                                                                                                                                                                                                              |
| `more`          | There are more groups than `limit`                                                                                                                                                                                                                                                                                                                 |
| `offlineNote`   | `"Offline, data from 14:05"` while the page shows older numbers [without a connection](/tables/offline#own-markup), else empty. One part of a page has it, the others are empty                                                                                                                                                                    |
| `busyNote`      | `"The server is busy, waiting…"` once these numbers have waited more than two seconds [for a busy server](/tables/export#throttled), else empty. Of the parts of a page that wait one has it, the others are empty; when groups wait too, it is in the `note` of `useTableGroups()`                                                                |
| `searchNote`    | `"says"` or `"quiet"` while the user searches and the server [has no totals for that](/tables/kpis#search), else `undefined`. `"says"`: write that there are none, with a button for `clearSearch()`; `"quiet"`: another part of the page does. The tiles, charts and tables of Atscript UI go first: `"says"` comes here only without any of them |
| `clearSearch()` | Takes the search text away, and leaves the filters                                                                                                                                                                                                                                                                                                 |
| `refresh()`     | Asks again                                                                                                                                                                                                                                                                                                                                         |

```typescript
interface TotalInfo {
  /** `"sum(revenue)"` */
  key: string;
  total: GroupingTotal;
  /** `undefined` for the number of rows. */
  column: ColumnDef | undefined;
  /** The name of the column, or "Rows". */
  label: string;
  /** "Average". Empty for a sum, unless the field has two totals here. */
  fn: string;
  /** The function in any case. Empty for the number of rows. */
  fnName: string;
  /** `label` and `fn` together. */
  text: string;
}
interface TotalNumber extends TotalInfo {
  /** One for each currency or unit, "–" without any value. Empty before the first numbers. */
  lines: TotalLine[];
  /** How many lines to keep room for, so that nothing below moves when a filter leaves fewer currencies. */
  lineCount: number;
  /** The longest text of each currency or unit in that time, to keep the width of. */
  roomLines: string[];
  loading: boolean;
}
interface TotalLine {
  key: string;
  /** `"€1,234.50"`. Empty: this group has nothing in the currency of this line. */
  text: string;
  /** `{ value: "1234.5", refs: { currency: "EUR" } }`, as the server gave it. */
  entry: TotalEntry | undefined;
}
interface TotalsRow {
  key: string;
  path: readonly GroupStep[];
  /** `"DE"`, `"2026-03-01"` for a month, `null` for the rows without a value. */
  value: unknown;
  /** `"March 2026"` */
  text: string;
  /** One for each total, in the order of `totals`. */
  cells: TotalCell[];
}
interface TotalCell {
  key: string;
  lines: TotalLine[];
}
```

### `useTableKpis()` {#usetablekpis}

```typescript
function useTableKpis(options: MaybeRefOrGetter<TableKpisOptions>): UseTableKpisReturn;
```

All of the [KPI tiles](/tables/kpis) but their elements: the numbers, what they are compared with, and a line of months. The options are the props of [`<AsKpis>`](/api/vue-table#askpis). All members but the functions are refs. Guide: [Without our look](/tables/kpis#own).

#### `TableKpisOptions` {#tablekpisoptions}

| Option    | Default                                        | Meaning                                                                                                                                                                                                |
| --------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `tiles`   | required                                       | The tiles, in their order                                                                                                                                                                              |
| `compare` | required                                       | `"year"`, `"before"` or `false` (type `PeriodCompare`)                                                                                                                                                 |
| `date`    | the only timestamp, else the only date as text | The date to compare by: `number.timestamp`, `string.day`, `string.date` or `string.isoDate`. Of several timestamps the default is the only one marked `@db.column.dimension`, and so for dates as text |
| `total`   | —                                              | The `total` of the chosen tile, for `isChosen`                                                                                                                                                         |

#### `KpiTile` {#kpitile}

```typescript
interface KpiTile {
  /** `"revenue"` with its own total, or `{ fn: "count", field: "*" }`. */
  total: string | GroupingTotal;
  /** In place of the label of the field. */
  label?: string;
  /** Which way is good. Without it the change is grey. */
  better?: "more" | "less";
  /** Worse by up to this part is a warning, by more an error. Default `0.05`. */
  tolerance?: number;
  /** Your own rule, in place of `better` and `tolerance`. */
  status?: (of: KpiJudged) => UiStatusAnswer;
  /** What the number should be. Nothing, or not more than 0: the tile shows the change. */
  target?: (of: KpiTargetFor) => number | null | undefined;
}
/** All amounts in the main unit: euros, not cents. */
interface KpiJudged {
  value: number;
  /** The number of the period before; `null` for none. */
  before: number | null;
  /** `0.032` for +3.2%; `null` when `before` is `null`, 0 or less. */
  change: number | null;
  target: number | undefined;
}
interface KpiTargetFor {
  /** The currency that shows; `undefined` for a number without one. */
  currency: string | undefined;
  unit: string | undefined;
  /**
   * The period in milliseconds, `end` is the first moment after it. A running one ends now. Missing
   * without a single period.
   */
  start: number | undefined;
  end: number | undefined;
  /** The number covers the time from `start` to `end`, or without them all time. `false`: not sure. */
  isPeriodKnown: boolean;
  /** What the user has filtered, by field. */
  filters: FieldFilters;
  /** What the user has searched for, or `""`. */
  search: string;
  /** The address limits the rows by conditions that are not in `filters`. */
  hasOtherConditions: boolean;
}
```

A `target` returns nothing where it does not fit the rows, such as those of one country: [When there is no target](/tables/kpis#no-target). While `isPeriodKnown` is `false`, `better` gives a target no color, only `status` does. [`UiStatusAnswer`](/api/vue-table#cellstatusmap) is what a status of a cell can be, too.

#### `UseTableKpisReturn` {#kpi}

| Member               | Holds                                                                                                                                                                                                                                                                               |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tiles`              | One `Kpi` for each tile, without those of fields that this user may not see. They are there from the start, before their numbers                                                                                                                                                    |
| `period`             | The text above: `KpiPeriod`. `undefined` before the first numbers, and without a date to compare by                                                                                                                                                                                 |
| `switches`           | One `KpiSwitch` for each field with more than one currency or unit: as a rule one or none. While these tiles are on the page, the charts follow it and have no `refs` of their own                                                                                                  |
| `hasHead`            | The text above or a switch has something to say, or may have. `false` when neither will come, whatever the user filters                                                                                                                                                             |
| `hasLines`           | The tiles have a line, or a place for it. `false` when the server cannot [group by month](/tables/kpis#servers), and with a date as text                                                                                                                                            |
| `loading`            | Numbers are on their way, also the first ones. Not during a [silent refresh](/tables/refresh#silent-live-refresh)                                                                                                                                                                   |
| `outdated`           | The same, and old numbers are there meanwhile                                                                                                                                                                                                                                       |
| `error`, `refresh()` | Why there are no numbers, else `null`; asks again                                                                                                                                                                                                                                   |
| `hasNothing`         | This user may not see any of the totals: leave out all of it                                                                                                                                                                                                                        |
| `offlineNote`        | `"Offline, data from 14:05"` while the page shows older numbers [without a connection](/tables/offline#own-markup), else empty. One part of a page has it, the others are empty                                                                                                     |
| `busyNote`           | `"The server is busy, waiting…"` once these numbers have waited more than two seconds [for a busy server](/tables/export#throttled), else empty. Of the parts of a page that wait one has it, the others are empty; when groups wait too, it is in the `note` of `useTableGroups()` |
| `searchNote`         | `"says"` or `"quiet"` while the user searches and the server [has no totals for that](/tables/kpis#search), else `undefined`. `"says"`: write that there are none, with a button for `clearSearch()`; `"quiet"`: another part of the page does. Its type is `SearchNote`            |
| `clearSearch()`      | Takes the search text away, and leaves the filters                                                                                                                                                                                                                                  |

```typescript
interface Kpi {
  /** For your list: it never changes. */
  key: string;
  /** The `total` as you wrote it, for a click. */
  asked: string | GroupingTotal;
  total: GroupingTotal;
  /** `undefined` for the number of rows. */
  column: ColumnDef | undefined;
  /** `"Revenue"`. Empty until the table knows its fields, unless the tile has a `label`. */
  label: string;
  /**
   * `"EUR"`. For a number without a currency `"all currencies"`; the name when a filter leaves only
   * one; after a filter on the currency those that are left, `"EUR, USD"`, or empty when that is long.
   * Empty when the table has only one.
   */
  refText: string;
  /** `"€302,290"`, or `"–"` for no value; empty before the first number. */
  text: string;
  /** `"€302,290.15"` */
  exact: string;
  /** In the main unit of the currency. */
  value: number | null;
  before: number | null;
  target: number | undefined;
  /** `undefined`: nothing to compare with, or not loaded yet. */
  change: KpiChange | undefined;
  /** `undefined`: fewer than two months with a value, or not loaded yet. */
  line: KpiLine | undefined;
  isChosen: boolean;
  /** What has not come yet. */
  loading: { number: boolean; change: boolean; line: boolean };
}
interface KpiChange {
  /** `"+3.2%"`, `"-100%"` when nothing is left, else at most `"<-99%"`; `"96%"` of a target, `"+€1,234.00"` from zero; empty when there is only a `note`. */
  text: string;
  /** With its word, for a screen reader. `undefined`: grey, without an icon. */
  status: { status: UiStatus; text: string } | undefined;
  /** `"from €293,051"`, `"of the target €313,000"`, `"nothing before"`. */
  note: string;
}
/** For an SVG with `viewBox="0 0 100 100"`. */
interface KpiLine {
  path: string;
  /** From the line down to zero, to fill. */
  area: string;
  /** The months with a value. */
  points: KpiLinePoint[];
  /** The last one. */
  end: KpiLinePoint;
}
interface KpiLinePoint {
  key: string;
  /** In percent, from the left and from the top. */
  x: number;
  y: number;
  /** `"Oct 2025: €24,310"` */
  text: string;
}
interface KpiPeriod {
  /** `"1 Jan – 9 Oct 2026"` */
  text: string;
  /** `"compared with 1 Jan – 9 Oct 2025."`, or why nothing is compared. */
  note: string;
  /** `"Lines: Oct 2025 – Sep 2026."` */
  lines: string;
  /** Why nothing is compared. */
  why: KpiWhyNot | undefined;
}
type KpiWhyNot =
  | "all" // the date has no filter
  | "open" // the filter has no first day
  | "several" // several periods
  | "unclear" // the filter says no time
  | "ahead" // the period is still to come
  | "other" // another filter cuts one of the two periods
  | "nothing" // no rows before
  | "begins"; // the table begins too late
/** The switch between the currencies. */
interface KpiSwitch {
  key: string;
  /** `"Currency"`: the label of the field. */
  label: string;
  /** `{ value, text, isDisabled }`: a currency without rows now cannot be chosen. */
  refs: KpiRef[];
  /** The one that shows. */
  ref: string | undefined;
  /** More than five: better a list than buttons. */
  isList: boolean;
  set: (value: string) => void;
}
interface KpiRef {
  value: string;
  text: string;
  isDisabled: boolean;
}
```

#### `kpiPointAt()` {#kpipointat}

```typescript
function kpiPointAt(line: KpiLine | undefined, event: PointerEvent): KpiLinePoint | undefined;
```

The month of a line nearest to the pointer. Call it in `@pointermove` of the element around the line. For a finger it is `undefined`: that one scrolls.

### `useTableChart()` {#usetablechart}

```typescript
function useTableChart(options: MaybeRefOrGetter<TableChartOptions>): UseTableChartReturn;
```

All of a [chart](/tables/charts) but its elements, for [a chart of your own](/tables/own-charts#own). The options are `by`, `byChoices`, `total`, `totalChoices`, `name`, `sort`, `type`, `trend`, `limit`, `label`, `onByChange` and `onTotalChange`, as the props of [`<AsChart>`](/api/vue-table#aschart) (type `TableChartOptions`). The points follow the filters and the search of the table. All members but the functions are refs.

| Member                         | Holds                                                                                                                                                                                                                                                                               |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `points`                       | The bars, in their order: `ChartPoint`. The largest first, "Others" last, or as `sort` says; periods in the order of time                                                                                                                                                           |
| `pointCount`                   | So many bars below each other to keep the height of: the most there were for this total by this field. A filter that leaves fewer then moves nothing                                                                                                                                |
| `type`                         | How to draw it: `ChartType`. It can be [another one than you asked for](/tables/charts#types), and changes together with the points                                                                                                                                                 |
| `ticks`, `zero`                | The round numbers of the axis, `ChartTick`, for columns and a line, and the place of zero in percent                                                                                                                                                                                |
| `trend`                        | With the option `trend`: `ChartTrend`, the [straight line](/tables/charts#trend) over columns or a line. Else, or with too few periods, `undefined`                                                                                                                                 |
| `whole`                        | All points together, with "Others": `ChartWhole`. `undefined` where they do not add up: averages, or amounts below zero                                                                                                                                                             |
| `title`, `period`              | `"Revenue by week"`, `"week"`: the period in use, which can be longer than the one you asked for                                                                                                                                                                                    |
| `choose(point)`, `clear()`     | Filters the table by a point, and takes back one that is chosen; takes the choice back                                                                                                                                                                                              |
| `hasChoice`                    | The filter chooses values of this chart, perhaps one inside of "Others"                                                                                                                                                                                                             |
| `refs`, `ref`, `setRef(value)` | The currencies or units, `ChartRef`; the one that shows; shows another one. `refs` is empty for plain numbers, and while [KPI tiles](/tables/kpis#currencies) have the switch                                                                                                       |
| `refLabel`                     | The label of the field with the currency or unit                                                                                                                                                                                                                                    |
| `byChoices`, `totalChoices`    | What the user can [choose](/tables/charts#choices), `ChartChoice`, without what this user may not see. Empty without these options                                                                                                                                                  |
| `setBy(key)`, `setTotal(key)`  | Shows another field, another total: the `key` of a choice. The filters stay                                                                                                                                                                                                         |
| `more`, `moreText`             | There are older periods than the first one, or with `sort: "group"` values before it; the same in words, to stand beside the title: "only the last 12", else `undefined`                                                                                                            |
| `loading`                      | Numbers are on their way, also the first ones. Not during a [silent refresh](/tables/refresh#silent-live-refresh)                                                                                                                                                                   |
| `outdated`                     | The same, and old points are there meanwhile                                                                                                                                                                                                                                        |
| `error`, `refresh()`           | Why there are no points, else `null`; asks again                                                                                                                                                                                                                                    |
| `isEmpty`                      | It has loaded, and no row matches                                                                                                                                                                                                                                                   |
| `hasNothing`                   | There is nothing to draw: this user may not see `by` or `total`, or there is no total                                                                                                                                                                                               |
| `offlineNote`                  | `"Offline, data from 14:05"` while the page shows older numbers [without a connection](/tables/offline#own-markup), else empty. One part of a page has it, the others are empty                                                                                                     |
| `busyNote`                     | `"The server is busy, waiting…"` once these numbers have waited more than two seconds [for a busy server](/tables/export#throttled), else empty. Of the parts of a page that wait one has it, the others are empty; when groups wait too, it is in the `note` of `useTableGroups()` |
| `searchNote`                   | `"says"` or `"quiet"` while the user searches and the server [has no totals for that](/tables/kpis#search), else `undefined`. `"says"`: write that there are none, with a button for `clearSearch()`; `"quiet"`: another part of the page does                                      |
| `clearSearch()`                | Takes the search text away, and leaves the filters                                                                                                                                                                                                                                  |

```typescript
interface ChartPoint {
  /** For your list: it stays with its value. */
  key: string;
  /** `"DE"`, `"2026-03-01"` for a month, `null` for the rows without a value, `undefined` for "Others". */
  value: unknown;
  /** `"March 2026"` */
  text: string;
  /** `"€6,900.00"`, or "no value". */
  label: string;
  /** The number to draw with; `null` for no value. */
  size: number | null;
  /** The smaller end of the bar, and its length, in percent of the axis. */
  start: number;
  share: number;
  /** The filter of the table chooses it. */
  isChosen: boolean;
  /** "Others". */
  isRest: boolean;
  /** The rows without a value, or with an empty text. */
  isEmptyGroup: boolean;
  /** Where the others are the periods of a text: a value that is none. */
  isNoPeriod?: boolean;
  /** `false` for "Others", and where no filter can say it. */
  canChoose: boolean;
  /** Percent of the whole, not rounded; `null` where the points do not add up to one. */
  part: number | null;
  /** `"44%"`, `"<1%"`, or empty. */
  partText: string;
  /** `{ value: "6900", refs: { currency: "EUR" } }`, as the server gave it. */
  entry: TotalEntry | undefined;
}
interface ChartTick {
  value: number;
  /** `"€1.2M"` */
  text: string;
  /** In percent of the axis. */
  place: number;
}
/** A currency or a unit. */
interface ChartRef {
  value: string;
  text: string;
}
/** One entry of the menu at the title. */
interface ChartChoice {
  /** `"country"`, `"soldAt:quarter"`, `"avg(price)"` */
  key: string;
  /** `"Country"`, `"Average price"` */
  label: string;
  /** `"Quarter"`, for a field with a period. */
  period?: string;
  /** None is, while the chart shows a `by` that is no choice. */
  isChosen: boolean;
}
/** What `byChoices` takes. */
type ChartByChoice =
  | string
  | GroupingField
  | ({ by: string | GroupingField } & Pick<TableChartOptions, "type" | "sort" | "limit" | "trend">);
/** What `totalChoices` takes. Without a `label` a total is called after its field. */
type ChartTotalChoice = string | GroupingTotal | { total: string | GroupingTotal; label?: string };
/** The straight line nearest to the periods. */
interface ChartTrend {
  /** Its ends, in percent of the drawing from the left and from the top. */
  from: { x: number; y: number };
  to: { x: number; y: number };
  /** The change from one period to the next, in euros also for an amount in cents. */
  perStep: number;
  /** `"Trend: +€1,234.00 per month"` */
  label: string;
}
interface ChartWhole {
  value: number;
  /** `"€512,300.00"` */
  label: string;
}
type ChartType = "bars" | "columns" | "line" | "donut" | "pie";
```

### `useAsChartList()` {#useaschartlist}

```typescript
function useAsChartList(options: UseAsChartListOptions): UseAsChartListReturn;

interface UseAsChartListOptions {
  /** The element with the points. */
  list: Readonly<Ref<HTMLElement | null>>;
  /** What `useTableChart()` gives. */
  chart: Pick<UseTableChartReturn, "points" | "ref" | "choose"> & {
    type: Readonly<Ref<ChartType>>;
  };
  /** That of `useAsChartShown()`. */
  show?: ChartShown["show"];
}
```

The points of your own drawing as a list box: one stop of the Tab key, arrow keys inside, and a finger that slides over narrow columns. Guide: [Keyboard and screen readers](/tables/own-charts#accessibility).

| Member                                                      | What it is                                                                                                                                                                                    |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `listProps`                                                 | For the element around the points, with `v-bind="listProps"`. Give it a name: `aria-labelledby`                                                                                               |
| `getOptionProps(point)`                                     | For the `<button>` of a point. The buttons stand in the order of `points`, and nothing else in the list has the role `option`                                                                 |
| `onSliceClick`, `onSlicePointermove`, `onSlicePointerleave` | For the `<svg>` with the slices of a ring, as its `@click`, `@pointermove` and `@pointerleave`. Each slice needs the `key` of its point as `data-key`. They do what the rows of the legend do |

The keys go by `type`: left and right for `"columns"` and `"line"`, up and down for the others, where the list is a column of bars or a legend. Pass another `type` when your drawing lies the other way.

### `useAsChartShown()`, `chartNames()` {#useaschartshown}

```typescript
function useAsChartShown(points: MaybeRefOrGetter<readonly ChartPoint[]>): ChartShown;

interface ChartShown {
  /** The point under the pointer or with the focus, else the chosen one if there is only one. */
  shown: ComputedRef<ChartPoint | null>;
  /** The pointer or the focus is on this point; `null`: on none. */
  show: (point: Pick<ChartPoint, "key"> | null) => void;
}

/** The names that have room below columns or a line. `isLong`: one has more than 14 letters. */
function chartNames(points: readonly Pick<ChartPoint, "key" | "text">[]): {
  names: ChartName[];
  isLong: boolean;
};
interface ChartName {
  key: string;
  text: string;
  /** Leave out 3 first when the chart is narrow, then 2. */
  rank: 1 | 2 | 3;
  /** The first and the last name. */
  edge: "start" | "end" | undefined;
  /** The middle of its column, in percent. */
  at: number;
}
```

`shown` is the point to write out above the chart. Hand `show` to `useAsChartList()`.

`chartLine()`, `chartSlices()` and `chartTrend()` turn the points into shapes for an SVG: see [`@atscript/ui-table`](/api/ui-table#chartline), with their types `ChartLine`, `ChartNode`, `ChartSlice`, `ChartTrendLine` and `ChartShapePoint`. This package exports them too.

### `useTableGroups()` {#usetablegroups}

```typescript
function useTableGroups(options?: MaybeRefOrGetter<TableGroupsOptions>): UseTableGroupsReturn;
```

The groups that `<AsAnalyticalTable>` shows, for [a table of your own](/tables/own-totals#groups). The options are `pageSize`: how many groups a level loads at once, 50 if you do not say it and 100 at most; and `singleRows`, `{ limit, fields }`: the first rows [below each group](/tables/own-totals#single-rows) of the last level, or `null` for none (type `SingleRowsOptions`). What the groups are is `grouping` of the [state](#state-table).

It returns these refs:

| Member                | Holds                                                                                                                                                                                                                                          |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rows`                | What can be seen, from the top to the bottom: `TableGroupsRow`, with `singleRows` `TableGroupsOrSingleRow`. Empty while there is an `error`                                                                                                    |
| `total`               | `{ cells, isTall }`: the line over all rows, or `null`. `isTall`: it has more than 4 lines                                                                                                                                                     |
| `totals`              | A `TotalHeader` for each column                                                                                                                                                                                                                |
| `depth`               | How many levels there are                                                                                                                                                                                                                      |
| `groupDirection`      | `"asc"` or `"desc"` when the groups are sorted by their own value                                                                                                                                                                              |
| `loading`, `outdated` | The first level or the line over all rows is on its way; the same, and old numbers are there meanwhile                                                                                                                                         |
| `error`               | Why the first level or the line did not load. A deeper level has a row `"failed"`                                                                                                                                                              |
| `isEmpty`             | Nothing matches                                                                                                                                                                                                                                |
| `hasNothing`          | This user may see no field to group by and none to total                                                                                                                                                                                       |
| `offlineNote`         | `"Offline, data from 14:05"` while the page shows older numbers [without a connection](/tables/offline#own-markup), else empty. One part of a page has it, the others are empty                                                                |
| `searchNote`          | `"says"` or `"quiet"` while the user searches and the server [has no totals for that](/tables/kpis#search), else `undefined`. `"says"`: write that there are none, with a button for `clearSearch()`; `"quiet"`: another part of the page does |
| `clearSearch()`       | Takes the search text away, and leaves the filters                                                                                                                                                                                             |
| `message`             | For a `role="status"`: "DE: 3 groups" after a group was opened                                                                                                                                                                                 |
| `note`                | `openAll()` has stopped at 100 groups, in words, until the next change; or "The server is busy, waiting…", while groups wait [for a busy server](/tables/export#throttled) for more than two seconds. Else empty                               |

and these functions:

| Function                               | What it does                                                                                                                                                                                                    |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `toggle(row)`                          | Opens or closes a group                                                                                                                                                                                         |
| `openAll()`                            | Opens the loaded groups on all levels, at most 100 with one call, but not single rows. Returns `{ opened, stopped }`                                                                                            |
| `closeAll()`                           | Closes all                                                                                                                                                                                                      |
| `loadMore(row)`                        | For a row `"more"` or `"failed"`. Returns the key of the first new group, for the focus                                                                                                                         |
| `refresh()`                            | Loads all numbers again. Returns the key of the first group                                                                                                                                                     |
| `filterOf(row?)`                       | A [`SelectionQuery`](/api/ui-table#selection) for the [rows of a group](/tables/own-totals#group-rows), or without `row` for all rows                                                                           |
| `linkOf(row, { href, forceFilters? })` | The link to [a page with the rows](/tables/totals#rows-page) of a group: `href`, `follow(event)` for its click, `go()`. `undefined` where no address says exactly these rows (types `LinkOfGroup`, `GroupLink`) |
| `openRow(row, event)`                  | For the click and the double click on a row of kind `"row"`: the [main action](/tables/row-actions#row-level-default-action) of the table                                                                       |
| `canSort(total)`                       | Whether the groups can be sorted by this total                                                                                                                                                                  |
| `sortBy(what, direction?)`             | By a total, or by the `"group"` itself. Without a direction, a second call turns the order round                                                                                                                |

```typescript
interface GroupRow {
  kind: "group";
  key: string;
  /** From 0. */
  level: number;
  /** The groups around it, and itself at the end. */
  path: readonly GroupStep[];
  column: ColumnDef | undefined;
  value: unknown;
  text: string;
  /** The rows without a value, or with an empty text. */
  isEmpty: boolean;
  /** The groups around it: `"DE / Web shop"`. */
  parents: string;
  /** The same with itself. */
  pathText: string;
  cells: TotalCell[];
  /** There is a level below it, or its rows with `singleRows`. */
  canOpen: boolean;
  open: boolean;
  /** It is open, and its groups are on their way. */
  loading: boolean;
  /** Its numbers are old, and new ones are on their way. */
  outdated: boolean;
}
/** There are more groups in this place. */
interface MoreGroupsRow {
  kind: "more";
  key: string;
  level: number;
  path: readonly GroupStep[];
  /** The group they are in; `undefined` at the top. */
  parentKey: string | undefined;
  parents: string;
  loading: boolean;
}
/** The groups of this place did not load. */
interface FailedGroupsRow {
  kind: "failed";
  /** `"rows"`: it is about the single rows of its group. */
  of: "groups" | "rows";
  key: string;
  level: number;
  path: readonly GroupStep[];
  parentKey: string | undefined;
  parents: string;
  error: Error;
}
type TableGroupsRow = GroupRow | MoreGroupsRow | FailedGroupsRow;

/** With `singleRows`. */
interface SingleRow {
  kind: "row";
  key: string;
  /** One deeper than its group. */
  level: number;
  /** Of its group, as the next two. */
  path: readonly GroupStep[];
  parentKey: string;
  parents: string;
  row: Record<string, unknown>;
  /** From 0, in its group. */
  index: number;
  facts: RowFact[];
  /** In the order of `totals`. Empty below a count. */
  cells: { key: string; text: string }[];
  opens: "link" | "action" | undefined;
  href: string | undefined;
  /** It is old, and the new ones are on their way. */
  outdated: boolean;
}
interface RowFact {
  path: string;
  label: string;
  /** Empty: the row has nothing there. */
  text: string;
  column: ColumnDef;
}
/** Below them: there are more, or none any more. */
interface AllRowsRow {
  kind: "rows";
  key: string;
  level: number;
  path: readonly GroupStep[];
  parentKey: string;
  parents: string;
  shown: number;
  /** `undefined`: the server does not tell. */
  count: number | undefined;
}
type TableGroupsOrSingleRow = TableGroupsRow | SingleRow | AllRowsRow;

interface TotalHeader extends TotalRow {
  /** How the groups are sorted by it. */
  direction: "asc" | "desc" | undefined;
  /** Why they cannot be sorted by it, and the same in words. */
  issue: TotalSortIssue | undefined;
  reason: string | undefined;
}
```

The parts of a [page with the rows](/tables/totals#rows-page):

```typescript
interface GroupRowsTarget {
  href: string | ((page: GroupRowsPage) => string | null | undefined);
  /** Whether the address says the `forceFilters` of the table, too. */
  forceFilters?: boolean;
}
interface GroupRowsPage {
  row: GroupRow;
  /** `country=DE&soldAt='2026-11'&$snapshot` */
  query: string;
  /** The same for stateToUrlQueryRecord(). */
  state: UrlQueryStateLike;
}
interface GroupLink {
  href: string;
  /** For its click. A plain one goes there; tells whether it was one. */
  follow: (event: LinkClick) => boolean;
  go: () => void;
}
```

### `useAsGroupRowsTable()` {#useasgrouprowstable}

```typescript
function useAsGroupRowsTable(
  rows: MaybeRefOrGetter<SelectionQuery>,
): ComputedRef<GroupRowsTableProps>;
```

The props for an `<AsTableRoot>` with the rows of a group: `<AsTableRoot v-bind="table">`. Call it inside the table with the groups. `rows` comes from `filterOf(row)`. The new table has the address and the search of the one around it, and shares its columns, their widths and the sorting: what the user changes in it stays. `rowActions` and the listeners `main-action` and `action` of the one around it count here, too, and an action here loads its totals again. It has no saved views and is not in the address of the page. Give it the key of the group as `:key`. Example: [The rows of a group](/tables/own-totals#group-rows).

### `useAsGroupingBar()` {#useasgroupingbar}

```typescript
function useAsGroupingBar(): AsGroupingLists;
function useAsGroupingConfig(model: Ref<TableGrouping | null>): AsGroupingLists;
```

The groups, the totals and the order of the groups, to change, for a bar of your own or the menu of a head. It writes `state.grouping`. All who call it in one table have the same lists. All values are computed refs, and `search` is a ref to write. Example: [Choose the groups](/tables/own-totals#choose).

| Member     | What it is                                                                           |
| ---------- | ------------------------------------------------------------------------------------ |
| `levels`   | The groups, from the top                                                             |
| `totals`   | The totals: each is one column, so a field can be there several times                |
| `sort`     | `by` (`"group"` or the id of a total), `direction`, `choices`, `set(by, direction?)` |
| `pathText` | "Country › Month", for a small button                                                |
| `message`  | What the last change has made, for `role="status"`: "Revenue Average, 2 of 5"        |

`levels` is a `LevelList` and `totals` a `TotalList`, both a `GroupingList`; `sort` is a `GroupingSortPart`. The functions for the elements are those of `GroupingRowProps` and `TotalFnProps`.

| `levels` and `totals`           | What it does                                                                                                                                                               |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rows`                          | What is chosen: `LevelRow` or `TotalRow`                                                                                                                                   |
| `addable`, `add(field)`         | What can be added (`AddableField`), fields without a row first. `add` returns the id of the new row, or `null`                                                             |
| `canAdd`                        | There is something to add, whatever the search says                                                                                                                        |
| `search`, `hasSearch`           | A ref for the text of a search in `addable`. `hasSearch`: there are more than 12 fields                                                                                    |
| `remove(id)`                    | Returns the id of the row for the focus, or `null`                                                                                                                         |
| `move(id, step)`                | `-1` for one place up, `1` for down                                                                                                                                        |
| `reorder(id, target, position)` | Puts a row `"before"` or `"after"` another one                                                                                                                             |
| `getDragProps(row)`             | For a chip or a head, with `v-bind`: the mouse drags it                                                                                                                    |
| `getGripProps(row)`             | For a button in a row: mouse, pen and finger drag the row, arrow up and down move it. It needs `touch-action: none`, and the row the attribute `data-as-row` with its `id` |

| `levels` alone          |                              |
| ----------------------- | ---------------------------- |
| `setPeriod(id, period)` | Gives a level another period |

| `totals` alone         | What it does                                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `setFn(id, fn)`        | Gives a total another function; its sorting goes along. The server is asked at once                                                                                |
| `step(id, by)`         | Goes to the next (`1`) or previous (`-1`) function. The server is asked after the last step                                                                        |
| `addAnother(id)`       | One more column of the same field, with its next function. Returns its id                                                                                          |
| `addUsual()`           | The totals a table starts with when you name none                                                                                                                  |
| `words`                | The words of all functions, to make each control as wide as the longest                                                                                            |
| `getWordProps(row)`    | For a button with the function: its name for a screen reader, arrow left and right step                                                                            |
| `getStepperProps(row)` | For the control around it: a finger that swipes steps. It needs `touch-action: pan-y`, and slides an element with `data-as-track` by the CSS variable `--as-swipe` |

```typescript
interface GroupingListRow {
  /** Stays when the row moves or gets another function or period: `"revenue"`, `"revenue#2"`. Your `key`. */
  id: string;
  field: string;
  label: string;
  /** Its place, from 1. */
  index: number;
  canMoveUp: boolean;
  canMoveDown: boolean;
  /** It is being dragged. */
  dragging: boolean;
  /** The dragged row would go before or after this one. */
  drop: ColumnReorderPosition | undefined;
}
interface LevelRow extends GroupingListRow {
  period: PeriodUnit | undefined;
  /** "Month"; empty for a field without a period. */
  periodText: string;
  /** Its own, and those no other level of the field has. */
  periods: PeriodChoice[];
}
interface TotalRow extends GroupingListRow, TotalInfo {
  /** The function in a short word: "Average", "Different". */
  word: string;
  /** All functions of the field. */
  fns: FnChoice[];
  /** Where a step goes, past those that are taken. */
  previous: FnChoice | undefined;
  next: FnChoice | undefined;
  /** The field can have one more column. */
  canAddAnother: boolean;
}
interface PeriodChoice {
  value: PeriodUnit;
  label: string;
}
interface FnChoice {
  value: TotalFn;
  /** "Different values" */
  label: string;
  /** "Different" */
  word: string;
  /** This total has it. */
  checked: boolean;
  /** Another total of the field has it. */
  taken: boolean;
}
interface AddableField {
  field: string;
  label: string;
  /** `undefined` for the number of rows. */
  column: ColumnDef | undefined;
  /** It has a row already. */
  again: boolean;
}
interface SortChoice {
  /** `"group"`, or the id of a total. */
  value: string;
  label: string;
  /** Why it cannot be chosen now: "Filter by one currency first". */
  reason: string | undefined;
}
```

### `useAsGroupingConfig()` {#useasgroupingconfig}

`useAsGroupingConfig(model)` gives the same over a copy: it changes only your `model`, not the table. Take it for [a tab of yours in the settings](/tables/own-totals#settings-tab).

### `useAsFullNames()` {#useasfullnames}

```typescript
function useAsFullNames(): void;
```

Shows the whole of a name that is cut off in a small bubble: for a mouse that rests, at the focus of the keyboard and at a long tap. The text needs the attribute `data-as-name`, and what it belongs to, such as a row or a button, `data-as-name-box`. The bubble has the class `as-name-bubble`. It is one for the whole page, however many components call this.

## Quick view {#quick-view}

### `useAsQuickView()` {#useasquickview}

```typescript
function useAsQuickView(): UseAsQuickViewReturn;
```

The [quick view](/tables/quick-view) of the table, for [a window of your own](/tables/quick-view#own-window). All parts of a table share one, which shows one record at a time. `content` is a computed ref, as are the members of `useAsQuickViewName()`.

| Member                        | What it is                                                                                                                                                                                          |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content`                     | [`QuickViewContent`](/api/vue-table#quickviewcontent); `null` while it is closed                                                                                                                    |
| `open(row, column, options?)` | Opens it for the record that the cell names. `options` (`OpenQuickViewOptions`): `anchor` is the element that it stands beside and that gets the focus back, `byHover` leaves the focus where it is |
| `close()`                     | Closes it                                                                                                                                                                                           |
| `retry()`                     | Reads the record again, in the phase `"failed"`                                                                                                                                                     |
| `onLinkClick(event)`          | For the link to `content.link.href`: a plain click goes through [your router](/tables/action-links), any other is the browser's                                                                     |

### `useAsQuickViewWindow()` {#useasquickviewwindow}

```typescript
function useAsQuickViewWindow(
  element: MaybeRefOrGetter<HTMLDialogElement | null | undefined>,
): void;
```

Makes a `<dialog tabindex="-1">` of your own behave [like ours](/tables/quick-view#own-window). Put it on the page while there is a `content`, with `content.id` as its `key`.

### `useAsFacts()` {#useasfacts}

```typescript
function useAsFacts(
  type: MaybeRefOrGetter<TAtscriptAnnotatedType | undefined>,
  row: MaybeRefOrGetter<object | null | undefined>,
  fields?: MaybeRefOrGetter<readonly string[] | undefined>,
): ComputedRef<readonly Fact[]>;
```

What [`<AsFacts>`](/tables/quick-view#as-facts) shows, for markup of your own: each [`Fact`](/api/ui-table#recordfacts) has `path`, `label`, `text`, and `isNumber` where it is a number. Without `fields`, those with `@ui.dict.attr`. It works outside of a table, too.

### `useAsQuickViewName()` {#useasquickviewname}

```typescript
function useAsQuickViewName(
  row: () => Record<string, unknown>,
  column: () => ColumnDef,
): UseAsQuickViewNameReturn;
```

The name in [a cell of your own](/tables/quick-view#own-cell) that opens the quick view.

| Member        | What it is                                                                                                               |
| ------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `isOffered`   | The column has a quick view, and this user may read the record. If not, the name is plain text                           |
| `buttonProps` | For the `<button>`: opens and closes it. The row hears nothing of the click                                              |
| `linkProps`   | For an `<a>` with the name, when the column has `name: "link"`; else `undefined`. The button stands beside the link then |
| `isQuiet`     | Nothing else opens by the mouse or by a long tap on the name, so it may show itself whole there when it is cut off       |

## Without a network {#network}

### `useNetworkStatus()`, `useTableOfflineNote()` {#usenetworkstatus}

```typescript
function useNetworkStatus(): NetworkStatus;

interface NetworkStatus {
  /** `false` without a connection. Reactive. */
  readonly online: boolean;
  /** Asks the server at once, for a button. */
  readonly retryNow: () => void;
  /** Only while it is `"ready"`, `retryNow()` does something. */
  readonly retry: OfflineRetry;
}
type OfflineRetry = "ready" | "asking" | "unanswered";

/** The note for rows of your own. */
function useTableOfflineNote(): ComputedRef<string>;
```

`useNetworkStatus()` works in any component, also without a table. Of `retry`, `"unanswered"` stays for five seconds after nothing has answered. `useTableOfflineNote()` gives "Offline, data from 14:05" while the rows are older for want of a connection, else an empty text. Guide: [Without a Network](/tables/offline).

## Selection {#selection}

### `TableSelection` {#tableselection}

```typescript
type TableSelection =
  | { mode: "ids"; ids: unknown[]; count: number }
  | {
      mode: "query";
      /** `filter`, `search`, `index`. */
      query: SelectionQuery;
      /** The rows that the user has taken out again. */
      excluded: unknown[];
      total: number;
      count: number;
    };
```

`selection` of the state. With `mode: "query"` it stands for [all matching rows](/tables/select-all-matching): `selectedRows` is then empty. `querySelection` is a `QuerySelection`: `query`, `excluded`, `total`, and `signature`, a text for the filter it was made with.

For the line that offers all matching rows, use `selectAllOffer`, `querySelection` and `selectAllMatching()`: [A banner of your own](/tables/select-all-matching#banner-and-slots).

## Actions

Guide: [Actions & Selection](/tables/actions).

### `useTableActions()` {#usetableactions}

```typescript
function useTableActions(): TableActionsState;
```

The actions that the server offers, and the functions to run them. The same as `state.actions`.

| Member                                | What it is                                                                                                                                                                                              |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `table`, `row`, `rows`                | The actions for the table, for one row, for several                                                                                                                                                     |
| `default`, `others`                   | `default.table`, `default.row`, `default.rows`, and the lists without it. `cellRow`: all those of a row's cell                                                                                          |
| `invoking`, `lastResult`              | The names of the running actions, and the last result of each                                                                                                                                           |
| `trigger(action, options?)`           | Runs an action **like our buttons**: it asks the question, shows the form, counts and confirms all matching rows, follows a link. A disabled one does not run. Returns `undefined` when nothing has run |
| `invoke(action, pk?, options?)`       | Runs it **at once, without a question and without a check**. `pk` is an object, `{ id: 1024 }`, or a list of them, never a bare value. It does not throw: look at `ok` of the result                    |
| `href(action, options?)`              | The address of an action that is a link                                                                                                                                                                 |
| `countTarget(action, target, event?)` | How many rows it would change now, without running it                                                                                                                                                   |

An action is a `TVueTableActionInfo`: what the server says about it, `name`, `label`, `icon`, `intent` and so on. **`disabled` is the text of the rule on the server, not whether it is disabled:** test `disabledReason`.

Options of `trigger()` (type `ActionTriggerOpts`). Without `row`, `ids` and `target`, the action is for the selected rows:

| Kind of option | Meaning                                                          |
| -------------- | ---------------------------------------------------------------- |
| `row`          | The row it is for                                                |
| `ids`          | The rows it is for, as `extractIdentifier()` gives them          |
| `target`       | All matching rows (type `ActionSelectionTarget`)                 |
| `event`        | The event, for `@action`                                         |
| `newTab`       | Opens the address of the action in a new tab, after the question |

`invoke()` takes `row`, `target` and `event` too, and: `input`, the data of the form; `suppressRefresh`, not to load the rows again; `expectCount` with `target`, how many rows the user has confirmed; `confirmTargetChange(count)`, called when there are others by now (type `InvokeOpts`).

```typescript
type ActionResult =
  | {
      ok: true;
      kind: "backend";
      data: unknown;
      message?: string;
      target?: { matched: number; summary?: TDbActionTargetSummary };
    }
  | { ok: true; kind: "navigate" }
  /** One of the processor `"custom"`: your `@action` runs it. */
  | { ok: true; kind: "custom"; dispatched: true }
  /** `rowDelete`. */
  | { ok: true; kind: "remove"; data: TDbDeleteResult }
  | { ok: false; kind: "error"; error: ClientError | Error };
```

### `resolveRowActions()` {#resolverowactions}

```typescript
function resolveRowActions(
  state: ReactiveTableState,
  row: Record<string, unknown> | undefined,
  opts?: { withRows?: boolean },
): ResolvedRowActions;

interface ResolvedRowActions {
  default: TVueTableActionInfo | undefined;
  others: TVueTableActionInfo[];
  /** Those for several rows. Empty with `withRows: false`. */
  rows: TVueTableActionInfo[];
  /** The actions of your page. */
  extra: TVueTableActionInfo[];
}
```

The actions that one row has, for this user and with your `rowActions`. An action that is disabled has a `disabledReason`: show it as disabled. Guide: [Row actions with your design system](/tables/own-dialogs#row-actions).

For a toolbar with buttons of your own, take the default slot of [`<AsTableActions>`](/api/vue-table#astableactions).

## Dialogs {#dialog-hooks}

A dialog of your own is on the page all the time, and reads the state. Guide: [Dialogs of Your Own](/tables/own-dialogs).

| State                                 | For                                                                                                                                                                                             |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `confirmRequest`                      | [The question before an action](/tables/own-dialogs#confirm): `message`, `confirmButton`, `cancelButton`, `scope`. `null` while there is none. `acceptPrompt()` and `dismissPrompt()` answer it |
| `actionFormRequest`                   | A form waits for the user. `acceptActionForm(input)` sends it, `dismissActionForm()` closes it                                                                                                  |
| `actionForm`                          | [The form itself](#action-form)                                                                                                                                                                 |
| `confirmDisplay`, `actionFormDisplay` | For a dialog that fades out: the last question and form, until you call `releaseConfirm()` or `releaseActionForm()`                                                                             |
| `configDialogOpen`, `configTab`       | [The settings](/tables/own-dialogs#settings). Copy `columnNames`, `filterFields`, `sorters` and `grouping` when it opens, and write them back                                                   |
| `filterDialogColumn`                  | The filter of a column, with `useTableFilter()`                                                                                                                                                 |
| `preset.dialogOpen`                   | The dialog that manages views                                                                                                                                                                   |

### `ActionFormState` {#action-form}

`state.actionForm`: the form of an [action that needs input](/tables/run-actions), `null` while there is none.

```typescript
interface ActionFormState {
  request: ActionFormRequest;
  /** The names of the rows it is for. */
  identifierTexts: string[];
  /** The form is on its way. */
  loading: boolean;
  /** Why it did not come. */
  error: string | null;
  /** For `<AsForm>`: `def` and `form-data`. */
  def: FormDef | null;
  data: { value: Record<string, unknown> } | null;
  /** The action is running. */
  busy: boolean;
  /** What the server refused, by path. */
  errors: Record<string, string> | undefined;
  title: string;
  submitText: string;
  /** For the color of the button. */
  scope: ConfirmScope | undefined;
}
```

## Presets and preferences {#presets-and-preferences}

### `state.preset` {#presetsurface}

The [saved views](/tables/presets) of a table. All parts are refs, except `availableAspects` and `systemAspects`.

| State                                                   | Holds                                                                                                                                                              |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `available`                                             | Whether this user can have views. Else show no menu                                                                                                                |
| `ready`                                                 | `true` when the first view has been applied, and in a table without views                                                                                          |
| `presets`, `presetsById`                                | The own ones, and the public ones of others: [`AsPresetEntryRow[]`](/api/ui-table-presets#presets-application-types)                                               |
| `systemPresets`, `systemPresetsById`                    | Those of your app, "Standard" first                                                                                                                                |
| `activeId`, `activeSnapshot`                            | The id of the view that the table shows, and what it holds                                                                                                         |
| `isDirty`                                               | The table [differs](/tables/preset-rules#what-counts-as-a-change) from it                                                                                          |
| `canSaveActive`                                         | It belongs to the user, so it can be overwritten                                                                                                                   |
| `defaultId`, `favoriteIds`                              | The view to start with, `null` for "Standard", and the favorites. `userConf` is the row that has them                                                              |
| `capabilities`                                          | [What the user may do](/api/ui-table-presets#presets-application-types). **`null` while it is unknown, and when the server refused:** do not offer to publish then |
| `currentUser`, `isOwned(id)`                            | The id of the user, and whether a view belongs to the user                                                                                                         |
| `availableAspects`, `systemAspects`, `ownedAspects(id)` | The [parts](/tables/presets#aspects) a view can have, those of the views of your app, and those of one view                                                        |
| `lastError`                                             | Why the last change failed, until the next one begins                                                                                                              |
| `droppedFields`                                         | What the view names that this user may not see: a [`DroppedFields`](/api/ui-table-presets#droppedfields), or `null`                                                |
| `dialogOpen`                                            | The dialog that manages views is open                                                                                                                              |

From `saveActive()` on, the functions write to the server, and [reject when it refuses](/tables/preset-rules#when-a-preset-write-fails):

| Function                                              | What it does                                                                                                               |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `apply(idOrSnapshot)`                                 | Shows a view, or a [`PresetSnapshot`](/api/ui-table-presets#presetsnapshot)                                                |
| `resetActive()`                                       | Shows the active view again, without the changes                                                                           |
| `captureSnapshot(aspects?)`                           | The table as a `PresetSnapshot`                                                                                            |
| `resolveDefaultId()`                                  | The id of the view to start with, "Standard" if the chosen one is gone                                                     |
| `clearLocalDraft()`                                   | Deletes the [draft](/tables/preset-rules#drafts) in the browser                                                            |
| `saveActive()`                                        | Overwrites the active view, with the parts that it has                                                                     |
| `saveAs(label, { aspects, public }?)`                 | Makes a new view of the table, and shows it. Returns its id. `aspects`: `{ columns: true, sorters: true }`, by default all |
| `rename(id, label)`, `remove(id)`, `togglePublic(id)` | Change a view of the user                                                                                                  |
| `setDefault(id)`                                      | The view to start with; `null` for "Standard"                                                                              |
| `toggleFav(id)`, `setFavorites(ids)`                  | The favorites: one, or the whole list                                                                                      |
| `batch(write)`                                        | Several changes in one function: the views are loaded again only once, at the end                                          |

There is no composable for our menu and our dialog: [a menu of your own](/tables/presets#a-picker-of-your-own) uses these.

### `usePresets()` {#usepresets}

```typescript
function usePresets(opts: UsePresetsOptions): UsePresetsReturn;
```

Saved views without a table. You make the snapshots and apply them yourself.

| Option                       | Default                                                   | Meaning                                         |
| ---------------------------- | --------------------------------------------------------- | ----------------------------------------------- |
| `url` or `store`, `tableKey` | required                                                  | As for [`preset`](/api/vue-table#preset-option) |
| `app`                        | that of [`AS_PRESETS_APP`](/api/vue-table#as-presets-app) | The name of your app                            |
| `systemPresets`              | none                                                      | Views of your app                               |
| `clientFactory`              | that of the app                                           | Makes the HTTP client                           |
| `autoLoad`                   | `true`                                                    | `false`: loads nothing before `reload()`        |

It has `presets`, `presetsById`, `systemPresets`, `systemPresetsById`, `userConf`, `favoriteIds`, `defaultId`, `capabilities`, `available`, `loading`, `error`, `currentUser`, `isOwned(id)`, `activePresetId` and `activePreset`; and `reload()`, `savePreset(snapshot)`, `savePresetAs(label, snapshot, { public }?)`, `renamePreset(id, label)`, `deletePreset(id)`, `togglePublic(id)`, `setDefault(id)`, `toggleFav(id)`, `setFavorites(ids)`, `batch(write)`.

### `browserPresets()` {#browserpresets}

```typescript
function browserPresets(options?: BrowserPresetsOptions): PresetStore;

interface BrowserPresetsOptions {
  /** The id of who is signed in. Without it all users of the browser share the views. */
  user?: MaybeRefOrGetter<string | undefined>;
  /** How many views a table may have. Default 50. */
  limit?: number;
}
```

Keeps [saved views in the browser](/tables/browser-presets), as the `store` of [`preset`](/api/vue-table#preset-option). For a store of your own there are the types `PresetStore`, `PresetEntry` and `PresetScope`: see [In a place of your own](/api/ui-table-presets#presetstore).

### `moveBrowserPresets()` {#movebrowserpresets}

```typescript
function moveBrowserPresets(options: MoveBrowserPresetsOptions): Promise<MovedPresets>;

interface MoveBrowserPresetsOptions {
  /** The endpoint for views: "/api/presets". */
  to: string;
  /** The name of your app. */
  app: string;
  /** The `user` of `browserPresets()`, if you gave one. */
  user?: string;
  /** Makes the HTTP client. Default: that of the app. */
  clientFactory?: ClientFactory;
}

interface MovedPresets {
  /** On the server now, and no longer in the browser. */
  moved: number;
  /** Refused by the server, and still in the browser. */
  left: { tableKey: string; label: string; error: unknown }[];
}
```

[Moves these views to a server](/tables/browser-presets#move).

### `useAppPrefs()` {#useappprefs}

```typescript
function useAppPrefs(opts: UseAppPrefsOptions): UseAppPrefsReturn;

interface UseAppPrefsReturn {
  /** `{}` until something is known. */
  prefs: WritableComputedRef<AppConfData>;
  loading: Ref<boolean>;
  error: Ref<unknown>;
  /** `false`: the server answered 401, 403 or 404. */
  available: ComputedRef<boolean>;
  /** Changes only what you pass. */
  save(patch: Partial<AppConfData>): Promise<void>;
  reload(): Promise<void>;
  /** Forgets them, also in the browser. */
  reset(): void;
}
```

[Settings of the user](/tables/app-prefs), such as the language.

| Option          | Default                                                   | Meaning                                                                                                                                                       |
| --------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `url`           | required                                                  | The endpoint of the views                                                                                                                                     |
| `app`           | that of [`AS_PRESETS_APP`](/api/vue-table#as-presets-app) | The name of your app                                                                                                                                          |
| `clientFactory` | that of the app                                           | Makes the HTTP client                                                                                                                                         |
| `autoLoad`      | `true`                                                    | `false`: loads nothing before `reload()`                                                                                                                      |
| `cache`         | `true`                                                    | Keeps the last settings in the browser, **for the app, not for the user**. [Call `reset()` when a user signs out](/tables/app-prefs#privacy), or pass `false` |

### `useLocalDraft()` {#uselocaldraft}

```typescript
function useLocalDraft(opts: UseLocalDraftOptions): UseLocalDraftReturn;

interface UseLocalDraftReturn {
  /** `applied` with the draft on top of it. */
  hydrate(applied: PresetSnapshot): PresetSnapshot;
  /** Keeps the draft from now on. Returns a function that stops it. */
  watchAndPersist(
    currentSnapshot: () => PresetSnapshot,
    activePresetSnapshot: () => PresetSnapshot,
  ): () => void;
  clear(): void;
  readDraft(): PresetDraft | null;
}
```

The [draft](/tables/preset-rules#drafts) of a view, for views without a table. A table has it with `persistDrafts`.

| Option             | Default            | Meaning                                                                                         |
| ------------------ | ------------------ | ----------------------------------------------------------------------------------------------- |
| `app`, `tableKey`  | required           | Where it belongs                                                                                |
| `enabled`          | required           | `true`, or a ref                                                                                |
| `availableAspects` | required           | The parts to keep                                                                               |
| `scope`            | none               | The id of the user, a ref or a function. **Without it, all users of a browser share the draft** |
| `debounceMs`       | `300`              | How long it waits after a change                                                                |
| `storage`          | the `localStorage` | Another store with `getItem`, `setItem` and `removeItem` (type `StorageLike`). `null` for none  |

## The table in the address {#url}

### `useTableUrlQuery()` {#usetableurlquery}

```typescript
function useTableUrlQuery(
  route: TableUrlQueryRoute,
  router: TableUrlQueryRouter,
  opts?: UseTableUrlQueryOptions,
): WritableComputedRef<string>;

interface TableUrlQueryRoute {
  readonly query: UrlQueryRecordInput;
  /** The part behind `#`: every write of the table keeps it. */
  readonly hash?: string;
}

interface TableUrlQueryRouter {
  replace(to: { query: UrlQueryRecord; hash?: string }): unknown;
  /** Only for `mode: "push"`. */
  push?(to: { query: UrlQueryRecord; hash?: string }): unknown;
}
```

Connects a table with [Vue Router](https://router.vuejs.org/guide/), or another one: `const urlQuery = useTableUrlQuery(useRoute(), useRouter())` and `v-model:url-query="urlQuery"`. Guide: [The Table in the Address](/tables/url-state).

| Option         | Default     | Meaning                                                                                                                     |
| -------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------- |
| `mode`         | `"replace"` | `"push"` makes each change an entry in the history of the browser                                                           |
| `prefix`       | none        | For [two tables on one page](/tables/url-keys#two-tables-on-one-route)                                                      |
| `preserveKeys` | none        | Keys of your page [that are also columns](/tables/url-keys#a-host-key-that-is-also-a-column): a list, or `(key) => boolean` |

## Export

### `useTableExport()` {#usetableexport}

```typescript
function useTableExport(ctx?: TableContext): UseTableExportReturn;

interface UseTableExportReturn {
  /** A `format` written in the call says what the result has: `rows`, `csv` or `file`. */
  exportRows: {
    <F extends "csv" | "xlsx" | "rows">(
      opts: ExportRowsOptions & { format: F },
    ): Promise<Extract<ExportResult, { format: F }>>;
    (opts?: ExportRowsOptions): Promise<ExportResult>;
  };
  exporting: ComputedRef<boolean>;
  /** `{ done, total }` */
  progress: Ref<ExportProgress | null>;
}
```

All rows of the table, with its filters and sorting. A second export rejects while one is running. Guide: [Export](/tables/export).

#### `ExportRowsOptions`

| Option        | Default     | Meaning                                                                                                                                                                                                                    |
| ------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `columns`     | `"visible"` | A list of paths, in their order. Without it, extra columns of your page are left out unless `formatters` has them                                                                                                          |
| `format`      | `"csv"`     | `"xlsx"` writes an [Excel file](/tables/export#excel), whose code is loaded with the first one. `"rows"` returns lists of values, for another kind of file                                                                 |
| `filename`    | `"export"`  | The name of the file; the ending is added                                                                                                                                                                                  |
| `values`      | `"cell"`    | What stands in the file: `"cell"` as in the table, `"label"` the text of a code alone, `"raw"` as it is stored, or [by path](/tables/export#values)                                                                        |
| `content`     | `"rows"`    | With `"xlsx"`: `"groups"` of the table's `grouping`, or `"both"`                                                                                                                                                           |
| `totals`      | `false`     | With `"xlsx"`: [the totals](/tables/export#totals) below the rows                                                                                                                                                          |
| `filters`     | `false`     | With `"xlsx"`: a sheet with [the user's filters](/tables/export#filters)                                                                                                                                                   |
| `maxGroups`   | `2000`      | With the groups: how many at most                                                                                                                                                                                          |
| `csv`         | —           | [`CsvOptions`](/api/ui-table#tocsv), such as `{ bom: true }` for Excel                                                                                                                                                     |
| `formatters`  | —           | A function for a column: `{ total: (value, column, row) => … }`. It returns a value, a `Date` or [`{ value, format }`](/api/ui-table#createxlsx); `undefined` keeps the usual value. In CSV a `Date` is `2026-10-05 12:30` |
| `formatCell`  | —           | The same for all others                                                                                                                                                                                                    |
| `pageSize`    | `1000`      | Rows per request                                                                                                                                                                                                           |
| `concurrency` | `3`         | Requests at the same time, for the pages of rows after the first one, and [for the groups](/tables/export#requests)                                                                                                        |
| `maxRows`     | all         | Stops after so many rows                                                                                                                                                                                                   |
| `signal`      | —           | An `AbortSignal`. When it aborts, all requests on their way are cancelled, and the promise rejects at once with an `ExportAbortError`, whose `name` is `"AbortError"`                                                      |
| `onProgress`  | —           | `(done, total?)`                                                                                                                                                                                                           |

```typescript
type ExportResult =
  | (ExportResultBase & { format: "csv"; csv: string; filename: string })
  | (ExportResultBase & ExcelExport & { format: "xlsx"; filename: string })
  | (ExportResultBase & { format: "rows"; rows: ExportScalar[][] });

interface ExportResultBase {
  /** The labels, and the paths. With the groups alone those of the groups, without paths. */
  columns: string[];
  columnPaths: string[];
  rowCount: number;
  total?: number;
  /** The columns with a name that could not be read: their codes are in the file. */
  missingTexts: string[];
}

interface ExcelExport {
  file: Blob;
  /** Texts longer than a cell can hold: they end with "…". */
  cutTexts: number;
  /** With the groups: how many there are in the file, and whether there are more. */
  groupCount?: number;
  hasMoreGroups?: boolean;
}

/** Why there is no file, for a message to the user. A request that failed has its own error. */
class ExportError extends Error {
  readonly code: ExportErrorCode;
}
type ExportErrorCode = "tooManyRows" | "writerNotLoaded" | "noTotals";

/** The options that are data: what an app can keep, or let a user change. */
interface ExportSettings {
  format?: "csv" | "xlsx";
  filename?: string;
  columns?: "visible" | string[];
  values?: ExportValues;
  content?: "rows" | "groups" | "both";
  totals?: boolean;
  filters?: boolean;
  maxRows?: number;
  maxGroups?: number;
}
type ExportValue = "cell" | "label" | "raw";
type ExportValues =
  | ExportValue
  | Readonly<Record<string, ExportValue | readonly ExportValue[] | undefined>>;

/** Gives a CSV or Excel file to the user. `false` where there is no browser. */
function downloadExport(result: ExportResult): boolean;
```

### `useAsExportButton()` {#useasexportbutton}

```typescript
function useAsExportButton(
  options?: UseAsExportButtonOptions,
  ctx?: TableContext,
): UseAsExportButtonReturn;

interface UseAsExportButtonOptions {
  /** The props of `<AsExportButton>`, read at each start. */
  options?: MaybeRefOrGetter<ExportButtonOptions>;
  /** Gets the focus back when the button that cancels goes away. */
  button?: Readonly<Ref<HTMLElement | null>>;
  onExported?: (result: ExportResult) => void;
  onError?: (error: Error) => void;
}

interface UseAsExportButtonReturn {
  /** Exports and saves the file. `options` in place of yours, each by itself. */
  run: (options?: ExportButtonRun) => Promise<void>;
  cancel: () => void;
  running: ComputedRef<boolean>;
  /** `"3,000 of 12,345 rows"`; empty before the first answer. In a long wait: "The server is busy, waiting…". */
  text: ComputedRef<string>;
  /** The same in percent; `undefined` while nobody knows. */
  part: ComputedRef<number | undefined>;
  /** Why the last export gave no file, or what is not in it, for the user. */
  error: ComputedRef<string>;
  /** Why nothing can be exported now, such as "Not possible offline". Empty: it can. */
  off: ComputedRef<string>;
  /** For a screen reader, in an element with `role="status"`. */
  message: ComputedRef<string>;
  /** For a dialog with settings. A file that is saved closes it. */
  open: Ref<boolean>;
  show: () => void;
  options: ComputedRef<ExportButtonRun>;
  /** Shows an error of your own as that of the export. */
  fail: (error: Error) => void;
}
```

What [`<AsExportButton>`](/api/vue-table#asexportbutton) does, for a button of your own. The export goes on when the component is gone.

`ExportButtonOptions` are those of [`exportRows`](#usetableexport) without `format: "rows"`, `signal` and `onProgress`, and `settings`, the ones that are data as one object. `ExportButtonRun` is the same without `settings`.

### `useAsExportDialog()` {#useasexportdialog}

```typescript
function useAsExportDialog(
  exporter: UseAsExportButtonReturn,
  options?: UseAsExportDialogOptions,
  ctx?: TableContext,
): UseAsExportDialogReturn;

interface UseAsExportDialogOptions {
  /** What the user has chosen before; written when the user exports. */
  choice?: Ref<ExportSettings | undefined>;
}

interface UseAsExportDialogReturn {
  /** `"1,284 rows"` */
  count: ComputedRef<string>;
  /** The filters of the table in words. */
  scope: ComputedRef<string[]>;
  /** Why it cannot be exported like this; else empty. */
  warning: ComputedRef<string>;
  /** That it takes long; else empty. */
  hint: ComputedRef<string>;
  isFromLastTime: ComputedRef<boolean>;
  format: ComputedRef<"csv" | "xlsx">;
  formats: ComputedRef<readonly ExportOption<"csv" | "xlsx">[]>;
  content: ComputedRef<"rows" | "groups" | "both">;
  /** Empty for a table without groups. */
  contents: ComputedRef<readonly ExportOption<"rows" | "groups" | "both">[]>;
  /** How all names are written; `undefined`: they differ. */
  names: ComputedRef<ExportWay | undefined>;
  /** Empty without a name in the file. */
  ways: ComputedRef<readonly ExportOption<ExportWay>[]>;
  totals: ComputedRef<boolean>;
  hasTotals: ComputedRef<boolean>;
  /** Why neither groups nor totals can be chosen now, in words; empty: they can. */
  totalsNote: ComputedRef<string>;
  filters: ComputedRef<boolean>;
  /** All that can be in the file, also those that are off. Empty for the groups alone. */
  columns: ComputedRef<ExportDialogColumn[]>;
  /** How many of the table's columns are in the file: `"all 6 of the table"`, or `"4 of 6"`. */
  columnsText: ComputedRef<string>;
  fileName: ComputedRef<string>;
  /** The start of an Excel file; empty for CSV. */
  sheets: ComputedRef<ExportPreviewSheet[]>;
  /** The key of the sheet that is shown. */
  sheet: Ref<ExportPreviewSheet["key"]>;
  /** The start of a CSV file. */
  csv: ComputedRef<{ text: string; more: string } | undefined>;
  canExport: ComputedRef<boolean>;
  set: (change: ExportDialogChange) => void;
  setColumn: (path: string, change: { isOn?: boolean; way?: ExportWay }) => void;
  /** Takes your defaults again. */
  reset: () => void;
  /** Exports with these settings, and remembers them until the tab is closed. */
  run: () => void;
}

/** `"both"`: two columns. */
type ExportWay = ExportValue | "both";
interface ExportOption<V extends string = string> {
  value: V;
  text: string;
}
interface ExportDialogChange {
  format?: "csv" | "xlsx";
  content?: "rows" | "groups" | "both";
  names?: ExportWay;
  totals?: boolean;
  filters?: boolean;
}
interface ExportDialogColumn {
  path: string;
  label: string;
  /** It will be in the file. */
  isOn: boolean;
  way: ExportWay;
  /** Empty for a column that can be written in one way alone. */
  ways: readonly ExportOption<ExportWay>[];
}
interface ExportPreviewSheet {
  key: "rows" | "groups" | "filters";
  label: string;
  /** Of its columns: A, B, C. */
  letters: string[];
  /** Its first lines. The first one is the header, unless `isList`. */
  lines: ExportPreviewCell[][];
  /** Each line has a name and a value. */
  isList: boolean;
  /** `"and 1,281 more rows"` */
  more: string;
  totals: ExportPreviewCell[][];
}
interface ExportPreviewCell {
  text: string;
  /** It stands at the right. */
  isNumber: boolean;
}
```

The settings of an export and the start of the file, for [a dialog of your own](/tables/export-dialog#own-dialog). `exporter` is what `useAsExportButton()` gives. Call it in a component that is there while the dialog is open, as each opening starts anew.

## Helpers

```typescript
/** The value at a path such as `"shipTo.city"`. */
function getCellValue(row: Record<string, unknown>, path: string): unknown;

/** The names of the fields that identify a row for an action, and the object with them. */
function identifierFieldsOf(def: TableDef | null | undefined): readonly string[];
function extractIdentifier(
  source: unknown,
  fields: readonly string[],
): Record<string, unknown> | undefined;
```

- `ROW_ACTIONS_PATH` is the path of the column with the actions of a row, `ROW_ACTIONS_TYPE` its type: `"__actions"`.
- `clearTableCache()` is the old name of [`resetMetaCache()`](/api/ui-clients#meta-cache).
- `actionIdentifiers()`, `applyRowsGate()`, `queryTargetGate()`, `QUERY_TARGET_UNSUPPORTED_REASON` and `getColumnWidth()` are [for adapters](/api/ui-table#state-contracts).
- `resolveSystemPresets()`, `isSystemPresetId()`, `STANDARD_PRESET_ID`, `SYSTEM_PRESET_PREFIX` and `PRESET_ASPECTS` are in [Presets & Preferences](/api/ui-table-presets).

## Types

This package exports the types of its props and results. Those of columns, filters and sorting come from [`@atscript/ui`](/api/ui-tables) and [`@atscript/ui-table`](/api/ui-table).

- **The table**: `QueryFn`, the type of `queryFn`; `QueryOptions`, `ApplyUrlQueryOptions`, `SelectionPersistence`, `ConfigTab`, `DisplayColumnDef`, `UrlQuerySync`, `CellTextOptions`, `ClientFactory`, `QueryErrorKind`.
- **Rows and actions**: `RowSelectableVerdict`, `SelectAllState`, `SelectionResetEvent`, `SelectionQuery`, `MainActionRequest`, `ActionQueryTarget`, `ActionBuckets`.
- **Filters**: `UnsupportedFilter`, `UnsupportedFilterReason`.
- **Totals**: `TableGrouping`, `TableGroupingInput`, `GroupingField`, `GroupingTotal`, `GroupingSort`, `GroupStep`, `TotalEntry` ([Groups and totals](/api/ui-table#tablegrouping)).
- **Views**: `PresetSnapshot`, `PresetSnapshotWire`, `PresetData`, `PresetAspect`, `PresetCapabilities`, `SystemPreset`, `SystemPresetInput`, `UserConfData` ([Presets & Preferences](/api/ui-table-presets)); `ActivePresetView`, the type of `activePreset`.
- **Export**: `XlsxCell`, `XlsxValue`, `XlsxFormat`: what a [formatter](/tables/export#formatters) returns ([`createXlsx`](/api/ui-table#createxlsx)).
- **Export**: `ExportResultBase`, `ExportCellFormatter`, `ExportScalar`, `CsvOptions`.

## For adapters {#for-adapters}

For a root component of your own in place of `<AsTableRoot>`, or a test. An app does not need them.

### `createStaticTableState()` {#createstatictablestate}

```typescript
function createStaticTableState(opts: CreateStaticTableStateOptions): {
  state: ReactiveTableState;
  internals: TableStateInternals;
};
```

A table over rows that you have, as `<AsTableRoot :rows>` makes it. Hand it to the components with `provideTableContext()`.

| Option           | Default           | Meaning                                                                      |
| ---------------- | ----------------- | ---------------------------------------------------------------------------- |
| `rows`           | required          | The rows, a ref or a function                                                |
| `columns`        | required          | Their columns                                                                |
| `searchPaths`    | none              | The fields in which the search looks                                         |
| `localSort`      | `true`            | Sorts the rows                                                               |
| `limit`          | `25`              | Rows per page                                                                |
| `model`          | —                 | Refs for what the page holds: `{ sorters: ref([]) }` (type `TableModelRefs`) |
| `selection`      | —                 | `rowValueFn`, `selectedRows`, `querySelection`, `onSelectionReset`           |
| `actions`        | —                 | `refreshOnAction`, `resolveHref`, `onResolved`                               |
| `displayColumns` | none              | Extra columns                                                                |
| `queryOnMount`   | `true`            | Shows the rows at once                                                       |
| `remote`         | —                 | Loads the rows for a search text and a page from somewhere else              |
| `clientFactory`  | that of the app   | For the texts of codes                                                       |
| `timeZone`       | that of the cells | For dates                                                                    |

| Export                                              | What it does                                                                                                |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `provideTableContext(ctx)`                          | Makes a table the one of the components inside. `ctx` is a [`TableContext`](#usetablecontext)               |
| `createTableState(opts)`, `CreateTableStateOptions` | The state of a table over a client, which you start with `internals.init(tableDef)`                         |
| `TableStateInternals`                               | What only the maker of a state may call                                                                     |
| `useTableSelection(state, { mode }?)`               | What new rows do to the selection, for a state that you have made. `mode` is that of `selectionPersistence` |
