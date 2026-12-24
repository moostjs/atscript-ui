---
outline: deep
framework: react
counterpart: /api/vue-table
---

# @atscript/react-table

Tables from annotated `.as` types, for React 19: the components, and the hooks they are made of. The guide is [Tables](/tables/); this page has the signatures.

```bash
pnpm add @atscript/react-table @atscript/react-form @atscript/ui-styles @atscript/db-client @atscript/typescript
```

It needs React 19. The forms of actions, the language and the components inside are those of `@atscript/react-form`: the app has one copy of it. Add `@atscript/ui` too when you import from it. The styles: [Styling](/styling/).

Everything is exported from the package itself. Each component has a file of its own too, with the same name: `import { AsCellDate } from "@atscript/react-table/as-cell-date"`. The hooks that give a table its behaviour take a table's handle as their last argument, `table`; inside `<AsTableRoot>` leave it out.

The components can be rendered on a server. A table asks for nothing there: it renders as loading, and the browser loads it. They are client components: a file of a React Server Components app that uses them has `"use client"` ([Next.js](/guide/nextjs)).

## Components

### `AsTableRoot`

```typescript
function AsTableRoot(props: AsTableRootProps): ReactElement;

type AsTableRootProps = AsTableMaps & {
  children?: ReactNode | ((state: AsTableState) => ReactNode);
} & (UseTableOptions | { table: AsTableHandle });
```

A table without markup of its own. It runs the table while it is on the page and hands it to everything inside; its dialogs come with it. Give it either the options of [`useTable`](#usetable-options), or a `table` that you made with it. The maps:

```typescript
interface AsTableMaps {
  /** The cells, by cell type. Left out, each cell shows its text. */
  types?: AsCellTypeComponents;
  /** Cells by the name `@ui.table.component` gives. */
  components?: AsCellTypeComponents;
  controls?: AsTableControls;
  /** The components of an action's form. Default: `createDefaultTypes()` of react-form. */
  formTypes?: AsTypeComponents;
  formComponents?: AsFieldComponents;
}

/** What is left out is ours. `null` for a dialog leaves it out. */
interface AsTableControls {
  headerCell?: ComponentType<AsTableHeaderCellProps>;
  columnMenu?: ComponentType<AsColumnMenuProps>;
  rowActions?: ComponentType<AsRowActionsProps>;
  filterField?: ComponentType<AsFilterFieldProps>;
  filterInput?: ComponentType<AsFilterInputProps>;
  filterValueHelp?: ComponentType<AsFilterValueHelpProps>;
  residualFilter?: ComponentType<AsResidualFilterProps>;
  fieldsSelector?: ComponentType<AsFieldsSelectorProps>;
  sortersConfig?: ComponentType<AsSortersConfigProps>;
  filterDialog?: ComponentType | null;
  configDialog?: ComponentType | null;
  confirmDialog?: ComponentType | null;
  actionFormDialog?: ComponentType | null;
  presetDialog?: ComponentType | null;
}
```

What each control is: [Controls map](/tables/customization#controls-map-controls).

### `AsTable`

```typescript
interface AsTableProps extends UseAsTableGridOptions, AsTableRenderProps {
  /** The header stays while the rows scroll. Default `true`. */
  stickyHeader?: boolean;
  /** Below the rows, in the box that scrolls. */
  lastRow?: ReactNode;
}
```

The rows of the table around it, page by page. The options are those of [`useAsTableGrid`](#useastablegrid-options-table); what it renders in place of ours:

```typescript
interface AsTableRenderProps {
  /** What goes into the cells of single columns, by path. See `defineCells`. */
  cells?: AsCells;
  /** What goes into single header cells. */
  headers?: AsHeaders;
  renderSelectCell?: (cell: AsSelectCellState) => ReactNode;
  renderSelectHeader?: (header: AsSelectHeaderState) => ReactNode;
  renderError?: (failure: AsTableErrorState) => ReactNode; // { error, retry }
  renderEmpty?: (empty: AsTableEmptyState) => ReactNode;
  renderSelectionBanner?: (banner: UseAsSelectionBannerReturn) => ReactNode;
  /** Over the table while it asks for rows. */
  loadingIndicator?: ReactNode;
  /** No header. The columns keep their widths. */
  headless?: boolean;
  className?: string;
}
```

See [Around the rows](/tables/customization#around-the-rows).

### `AsWindowTable`

```typescript
interface AsWindowTableProps extends UseAsWindowTableGridOptions, AsTableRenderProps {}
```

A table of any length without pages. As tall as its box, or as `rows`, `minRows` and `maxRows` say. See [Pagination & Virtualization](/tables/pagination#aswindowtable-—-virtualised).

### `AsFilters`

```typescript
interface AsFiltersProps {
  /** The fields to show. Default: the table's `filterFields`. */
  filterFields?: string[];
  /** Fields shown in the bar itself; the others go behind a button. Default: all of them. */
  maxVisible?: number;
  /** `"none"`: the fields past `maxVisible` are not shown at all. */
  overflow?: "popover" | "none";
  /** Shows the conditions no field can hold. Default `true`. */
  residual?: boolean;
  overflowOpen?: boolean;
  onOverflowOpenChange?: (open: boolean) => void;
  onOverflowOpenAutoFocus?: (event: Event) => void;
  onOverflowCloseAutoFocus?: (event: Event) => void;
  renderOverflowTrigger?: (state: AsFiltersTriggerState) => ReactElement; // { activeCount, isOpen }
  renderOverflow?: (state: AsFiltersOverflowState) => ReactNode; // { columns, close }
}
```

The filter bar. It has no element of its own. See [the filter bar](/tables/filtering#asfilters-—-the-filter-bar).

### `AsTableActions`

```typescript
interface AsTableActionsProps {
  /** What it acts on. Default `"auto"`: the table, the selected row, or all of them. */
  level?: "table" | "row" | "rows" | "auto";
  /** The buttons, in place of ours. */
  children?: (actions: UseAsActionsToolbarReturn) => ReactNode;
  /** What the button of the default action shows. */
  renderButton?: (action: TTableActionInfo) => ReactNode;
  /** What an action in the menu shows. */
  renderMenuItem?: (action: TTableActionInfo) => ReactNode;
}
```

The actions for the table or for its selected rows. See [Actions & Selection](/tables/actions).

### `AsPresetPicker`

The menu that applies, saves and resets [presets](/tables/presets#the-picker). No props; nothing in a table without presets.

### Providers

```typescript
/** The app's name for presets and preferences: one, around everything. */
function AsPresetsAppProvider(props: AsPresetsAppProviderProps): ReactElement;
interface AsPresetsAppProviderProps {
  app: string;
  children?: ReactNode;
}

/** The language and the time zone of the cells below. */
function AsCellLocaleProvider(props: AsCellLocaleProviderProps): ReactElement;
interface AsCellLocaleProviderProps {
  locale?: string;
  timeZone?: string;
  children?: ReactNode;
}
```

## Parts you can replace

The components `types` and `controls` have by default. Use them in a map, or wrap them in one of yours.

### Cells

`AsTableCellValue` (its text), `AsCellNumber`, `AsCellDate`, `AsCellArray`, `AsCellJson`, `AsCellUnion`. Which one is for which type: [Cells](/tables/cells#default-cell-type-map).

```typescript
/** Our component for the cells of every type. */
function createDefaultCellTypes(): AsCellTypeComponents;

type AsCellTypeComponents = Readonly<Record<string, AsCellComponent | undefined>>;
type AsCellComponent = ComponentType<AsCellComponentProps>;

/** A cell component renders the `<td>` itself and spreads `cellProps` on it. */
interface AsCellComponentProps extends AsCellState {
  cellProps: ComponentPropsWithoutRef<"td">;
}
interface AsCellState<TRow = AsRow, TValue = unknown> {
  row: TRow;
  value: TValue;
  column: ColumnDef;
}

/** For `cells` and `headers` of a table: what goes into the element. */
type AsCells = Readonly<Record<string, ((cell: AsCellState) => ReactNode) | undefined>>;
type AsHeaders = Readonly<Record<string, ((header: AsHeaderState) => ReactNode) | undefined>>;

/** `cells` with rows and values typed from the model: `defineCells<typeof Product>({ … })`. */
function defineCells<T extends TAtscriptAnnotatedType>(cells: AsCellsOf<T>): AsCells;
```

### Header and row actions

| Component           | Props                                                                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AsTableHeaderCell` | `AsTableHeaderCellProps`: `column`, `sort`, `filters`, `columnMenu`, `width`, `onSort(direction)`, `onHide`, `onFilter`, `onFiltersOff`, `onResetWidth` |
| `AsColumnMenu`      | `AsColumnMenuProps`: the same, and `children({ isOpen, hasMenu })`, the button that opens it                                                            |
| `AsRowActions`      | `AsRowActionsProps`: the props of a cell; `pk`, the row's identifier (default: built from the row); `actions`, exactly these instead of the row's own   |

### Filters

| Component          | Props                                                                            |
| ------------------ | -------------------------------------------------------------------------------- |
| `AsFilterField`    | `AsFilterFieldProps`: `column`                                                   |
| `AsFilterInput`    | `AsFilterInputProps`: `column`, `condition`, `filterType`, `onChange(condition)` |
| `AsResidualFilter` | `AsResidualFilterProps`: `expr`, `index` (its place in `residualFilters`)        |

A component of yours for `filterValueHelp` gets `AsFilterValueHelpProps` (`column`, `value`, `onChange(picked)`), one for `fieldsSelector` `AsFieldsSelectorProps` (`columns`, `value`, `onChange(paths)`, `renderLabel`), one for `sortersConfig` `AsSortersConfigProps` (`columns`, `forceSorters`, `value`, `onChange(sorters)`).

### Dialogs

`AsFilterDialog`, `AsConfigDialog`, `AsPresetDialog`, `AsConfirmDialog`, `AsActionFormDialog`. No props: they show the table around them, and are open when its state says so. See [Dialogs of your own](/tables/own-ui-react#dialogs-of-your-own).

### `AsValueHelpDialog`

A dictionary as a table in a dialog, to pick one row of.

```typescript
interface AsValueHelpDialogProps {
  /** The binding whose dictionary it lists. */
  info: ValueHelpInfo;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A row was picked: Enter, or a double click. The dialog closes. */
  onPick: (row: AsRow) => void;
  /** The scope with the values of the form. Default: the binding's own. */
  scope?: ValueHelpScope;
  /** Text to search for first. */
  search?: string;
  title?: string;
  clientFactory?: ClientFactory;
  /** It closed and gives the focus back; `event.preventDefault()` to put it elsewhere. */
  onCloseAutoFocus?: (event: Event) => void;
}
```

### `AsRefPicker`

`AsRef` of react-form with that dialog, for the `types` of a form: `{ ...createDefaultTypes(), ref: AsRefPicker }`. Its props (`AsRefPickerProps`) are those of `AsRef`. See [A picker dialog](/forms/references#a-picker-dialog-asrefpicker).

## The table

### `useTable(options)`

```typescript
function useTable<TRow = AsRow>(options: UseTableOptions<TRow>): AsTableHandle;
```

Makes a table and returns its [handle](#astablehandle), the same object at every render; with `rows`, for as long as the rows are the same ones, in whatever array. `<AsTableRoot table={table}>` runs it. Which options follow a later render: [the table there](/tables/own-ui-react#which-options-follow-the-last-render).

`TRow` is the type of the rows for `rowActions` and `onMainAction`: `useTable<Order>({ … })` or
`<AsTableRoot<Order> …>`. Without it a row is a `Record<string, unknown>`. The type is taken as you say it: which fields a
row has depends on what the table asks for.

The rows, either from an endpoint or your own:

| Option            | What it does                                                                                                                |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `url`             | The table's endpoint, such as `/db/tables/products`                                                                         |
| `queryFn`         | `(query, page, size) => Promise<PageResult>`: loads the rows in place of the client                                         |
| `clientFactory`   | Makes the client from a URL. Default: that of [`setDefaultClientFactory`](#setdefaultclientfactory), else `new Client(url)` |
| `metaKey`         | A key for `/meta` shared by several URLs, such as the route `"/api/db/ticket-issue/:key"`                                   |
| `rows`, `columns` | Rows you have already, and their columns. No requests                                                                       |
| `searchPaths`     | With `rows`: the fields the search text is looked for in                                                                    |
| `localSort`       | With `rows`: sorts them. Default `true`                                                                                     |

What is asked for:

| Option                                           | What it does                                                                                               |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `limit`                                          | Rows per page at the start. Default 25                                                                     |
| `blockSize`                                      | Rows per request of a window table. Default 100                                                            |
| `dragReleaseDebounceMs`                          | How long a window table waits after a scroll. Default 300                                                  |
| `forceFilters`, `forceSorters`, `alwaysSelected` | A filter, sorters and fields of the app: [Forced scope](/tables/filtering#forced-scope-is-live)            |
| `queryOnMount`                                   | `false`: nothing is asked for before the first `query()` or change                                         |
| `blockQuery`                                     | Holds back every request while it is `true`                                                                |
| `refreshOnAction`                                | Asks for the rows again after an action. Default `true`                                                    |
| `timeZone`, `weekStart`                          | Where "today" starts, and the first day of a week (1 for Monday): [Time zone](/tables/filtering#time-zone) |

Selection, actions, columns:

| Option                 | What it does                                                                                          |
| ---------------------- | ----------------------------------------------------------------------------------------------------- |
| `rowValueFn`           | `(row) => key`: what the selection holds for a row. Default: the row                                  |
| `selectionPersistence` | `"trim"` (default), `"clear"` or `"persist"`: [Selection](/tables/actions#selection)                  |
| `selectAllMatching`    | Offers to [select every row that matches](/tables/select-all-matching)                                |
| `rowActions`           | `RowActionsConfig`: [which actions a row offers](/tables/actions#selecting-and-extending-row-actions) |
| `resolveHref`          | `(url) => string`: [the address in a link](/tables/actions#wiring-vue-router-both-halves)             |
| `displayColumns`       | `DisplayColumnDef[]`: [columns of the app](/tables/customization#display-only-columns)                |
| `preset`               | `AsPresetConfig`: [presets](/tables/presets#turn-them-on)                                             |

The parts of the state your page may hold (`AsTableModelProps`) each have `…`, `default…` and `on…Change`: `filters`, `filterFields`, `sorters`, `columnNames`, `columnWidths`, `pagination`, `searchTerm`, `ignoreSortersWhenSearched`, `selectedRows`, `querySelection`. None is strictly controlled: [Models your page holds](/tables/own-ui-react#models-your-page-holds). The address: `urlQuery` with `onUrlQueryChange` from [`useTableUrlQuery`](#usetableurlquery-adapter-options), and `urlQuerySync`.

What it tells you:

| Option                | Called                                                                                                                  |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `onAction`            | `(action, ids, result, event?)`: [an action ran](/tables/actions#the-action-emit), or it is one of the app, to run here |
| `onMainAction`        | `(row, index, event)`: a row was opened, by a double click or Enter. Without it the row's default action runs           |
| `onError`             | `(error, kind)`: [a request failed](/tables/own-ui-react#when-a-request-fails)                                          |
| `onUnsupportedFilter` | `(issue)`: [a part of a link](/tables/url-state#links-the-filter-model-cannot-hold) the table cannot apply              |
| `onFieldsDropped`     | `(report)`: [fields the user may not read](/tables/hidden-fields#the-report)                                            |
| `onSelectionReset`    | `({ reason })`: [the selection of all matching rows](/tables/select-all-matching#when-it-is-dropped) was dropped        |

`event` is React's, as in `onRowClick`: an `AsTableEvent`, of the mouse or of a key.

### `AsTableHandle`

What to do with a table. It has these functions and no others; they are for events and effects.

| Function                                                                                                                                                                   | What it does                                                                                                           |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `set(models)`                                                                                                                                                              | Writes parts of the state (`AsTableModels`): [The handle and the state](/tables/own-ui-react#the-handle-and-the-state) |
| `getState()`                                                                                                                                                               | What the table shows now, for an event handler                                                                         |
| `query(options?)`, `queryImmediate(options?)`                                                                                                                              | Asks for the rows again; the second returns a promise. `{ silent: true }`: without a sign of loading                   |
| `queryNext()`                                                                                                                                                              | Asks for more rows below the loaded ones                                                                               |
| `invalidate()`                                                                                                                                                             | Forgets every loaded row. A window table loads those in view again; else call `query()`                                |
| `setFieldFilter(path, conditions)`, `removeFieldFilter(path)`                                                                                                              | The filter of one column                                                                                               |
| `setResidualFilters(exprs)`, `removeResidualFilter(index)`                                                                                                                 | [Custom filter conditions](/tables/filtering#custom-filter-conditions)                                                 |
| `resetFilters()`                                                                                                                                                           | Takes away all filters                                                                                                 |
| `addFilterField(path)`, `removeFilterField(path)`                                                                                                                          | A field in the filter bar                                                                                              |
| `setColumnWidth(path, width)`, `resetColumnWidth(path)`                                                                                                                    | The width of a column                                                                                                  |
| `showConfigDialog(tab?)`, `openFilterDialog(column)`, `closeFilterDialog()`                                                                                                | The dialogs                                                                                                            |
| `selectAll(rows)`, `deselectAll(rows)`, `toggleAll(rows?)`, `toggleRow(row, index, mode)`, `clearSelection()`, `selectAllMatching()`                                       | The selection                                                                                                          |
| `setActive(index)`, `clearActive()`, `getActiveRow()`                                                                                                                      | The active row                                                                                                         |
| `prompt(message, options?)`                                                                                                                                                | Asks the user in the table's dialog: `Promise<boolean>`                                                                |
| `applyUrlQuery(text, options?)`                                                                                                                                            | Applies the query string of a link                                                                                     |
| `buildQuery(options?)`, `fetchPage(query, page, size)`                                                                                                                     | The query as the table sends it, and a request with it                                                                 |
| `cellText(row, column)`, `cellItems(row, column)`, `valueText(column, value)`, `loadValueTexts(columns, rows)`                                                             | [Value texts](#value-texts)                                                                                            |
| `actions.trigger(action, options?)`, `actions.invoke(…)`, `actions.href(…)`, `actions.countTarget(…)`                                                                      | [Runs an action](/tables/actions#custom-action-triggers)                                                               |
| `preset.apply(id)`, `resetActive()`, `saveActive()`, `saveAs(label, options?)`, `rename`, `remove`, `togglePublic`, `setDefault`, `toggleFav`, `setFavorites`, `batch(fn)` | [Presets](/tables/presets#a-picker-of-your-own)                                                                        |

### `useTableContext()`

The handle of the table around the component. Throws outside of `<AsTableRoot>`.

### `useTableState(select?, table?)`

```typescript
function useTableState(select?: undefined, table?: AsTableHandle): AsTableState;
function useTableState<R>(select: (state: AsTableState) => R, table?: AsTableHandle): R;
```

What the table shows, as plain values. With `select` the component renders again only when the selected value changes. It may return a value, a part of the state (`(state) => state.pagination`), or a new object or array of several: `(state) => ({ total: state.totalCount, page: state.pagination.page })` renders when one of its parts is another.

| Part of the state                                                                                                                                                                            | What it is                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tableDef`                                                                                                                                                                                   | The [definition](/api/ui) of the table, `null` before it is loaded                                                                                                                          |
| `allColumns`, `columns`, `sortableColumns`                                                                                                                                                   | All columns, the visible ones in order, the ones a sort control offers                                                                                                                      |
| `results`, `renderedResults`                                                                                                                                                                 | The loaded rows, and in the order shown (with a local sort)                                                                                                                                 |
| `totalCount`, `totalCountKnown`, `loadedCount`                                                                                                                                               | How many there are; `false`: the source gives no total                                                                                                                                      |
| `loading`, `querying`, `queryingNext`, `loadingMetadata`                                                                                                                                     | What is being loaded: anything, the rows, more rows, the definition                                                                                                                         |
| `lastError`                                                                                                                                                                                  | `{ error, kind }`: the last request that failed. `onError` tells of each                                                                                                                    |
| `queryError`, `metadataError`                                                                                                                                                                | Why there are no rows                                                                                                                                                                       |
| `mustRefresh`                                                                                                                                                                                | The rows do not answer the filters and sorters any more; new ones are asked for                                                                                                             |
| `filters`, `residualFilters`, `filterFields`, `sorters`, `searchTerm`, `pagination`, `columnNames`, `columnWidths`, `ignoreSortersWhenSearched`                                              | What the user has chosen                                                                                                                                                                    |
| `forceFilters`, `forceSorters`, `timeZone`                                                                                                                                                   | What the app has set                                                                                                                                                                        |
| `selectedRows`, `selectedCount`, `selectedRowObjects`, `selection`, `querySelection`, `canSelectAllMatching`                                                                                 | The selection; `selectedRowObjects` are the loaded rows of it                                                                                                                               |
| `topIndex`                                                                                                                                                                                   | In a window table: the first row in view                                                                                                                                                    |
| `activeIndex`                                                                                                                                                                                | The row the keyboard is on; `-1`: none                                                                                                                                                      |
| `configDialogOpen`, `configTab`, `filterDialogColumn`                                                                                                                                        | Which dialog is open                                                                                                                                                                        |
| `actions`                                                                                                                                                                                    | `table`, `row`, `rows`: what the server declares; `default`; `invoking`, the names of those that run                                                                                        |
| `preset`                                                                                                                                                                                     | `available`, `presets`, `systemPresets`, `activeId`, `isDirty`, `canSaveActive`, `defaultId`, `favoriteIds`, `capabilities`, `availableAspects`, `lastError`, `droppedFields`, `dialogOpen` |
| `isPkSelected(key)`, `isRowSelectable(row, index)`, `selectAllState(rows?)`, `cellText(row, column)`, `cellItems(row, column)`, `valueText(column, value)`, `actions.href(action, options?)` | The functions that only read. Called in `select`, the component follows what they read                                                                                                      |

### Value texts

```typescript
/** The text our cells show: an option's label, a code with its name, a number or a date. */
function useCellText(row: AsRow, column: ColumnDef): string;
/** The texts of the items of a list; `undefined` when they are no texts or numbers. */
function useCellItems(row: AsRow, column: ColumnDef): string[] | undefined;
/** The language and the time zone cells are shown in. */
function useCellLocale(): { locale: string; timeZone: string | undefined };
```

`valueText(column, value)` of the state is the text of a code in its [dictionary](/forms/references#a-code-with-its-text-ui-dict-label): `{ label, … }`, or `undefined` until it has arrived. `formatCellText(column, row, options)` formats without a table.

## A table of your own

How they go together: [A table of your own](/tables/own-ui-react#a-table-of-your-own).

### `useAsTableGrid(options?, table?)`

```typescript
function useAsTableGrid(options?: UseAsTableGridOptions, table?: AsTableHandle): AsGrid;

interface UseAsTableGridOptions extends AsGridOptions {
  /** Rows to show in place of the page the table loaded. */
  rows?: AsRow[];
  /** Height of a row, in px: only the rows in view are rendered then. */
  virtualRowHeight?: number;
  /** Rows rendered past each end of the box. Default 5. */
  virtualOverscan?: number;
}
```

`<AsTable>` without its markup; one per table.

```typescript
interface AsGridOptions {
  columns?: ColumnDef[];
  select?: "none" | "single" | "multi";
  /** `"control"`: only the checkbox selects. Default `"row"`. */
  selectOn?: "row" | "control";
  /** `false`, or a text that says why not. */
  rowSelectable?: (row, context: RowHookContext) => boolean | string;
  /** Offers to delete a row: `true`, or how it is called. */
  rowDelete?: boolean | RowDeleteOpt;
  rowActionsColumn?: "first" | "last" | "merge-select" | false;
  rowClass?: (row, context: RowHookContext) => string | undefined;
  rowAttrs?: (row, context: RowHookContext) => AsRowAttributes | undefined;
  onRowClick?: (row, event: MouseEvent) => void;
  onRowDoubleClick?: (row, event: MouseEvent) => void;
  /** Left out: all entries. */
  columnMenu?: { sort?: boolean; filters?: boolean; hide?: boolean; resetWidth?: boolean };
  reorderable?: boolean; // default true
  resizable?: boolean; // default true
  columnMinWidth?: number; // default 48
  /** What Enter does. Default: opens the row, or selects it when there is nothing to open. */
  enterAction?: "main-action" | "toggle-select";
}
```

To open a row use `onMainAction` of the table instead of `onRowDoubleClick`: Enter does it too.

### `useAsWindowTableGrid(options?, table?)`

```typescript
interface UseAsWindowTableGridOptions extends AsGridOptions {
  /** Height of a row, in px. Default 32. */
  rowHeight?: number;
  /** Rows one step of the wheel moves. Default 1. */
  wheelRowsPerTick?: number;
  rows?: number;
  minRows?: number;
  maxRows?: number;
}

interface AsWindowGrid extends AsGrid {
  /** For the element around it all. */
  outerProps: AsMeasuredProps;
  /** For an element in it above the table, such as a banner. */
  aboveProps: AsMeasuredProps;
}
```

`<AsWindowTable>` without its markup. Render the rows with `key={view.slot}`: a scroll then changes what the elements show, and makes none. When a cell has state of its own, such as an input, with `key={view.key}`. `useAsWindowScrollbar({ thumbMinHeight }?)` has its scrollbar: `visible`, `trackProps`, `thumbProps`, `dragging`.

### `AsGrid`

```typescript
interface AsGrid {
  /** For the element around the table that scrolls. */
  containerProps: AsMeasuredProps;
  getRowProps: (view: AsRowView) => AsRowAttributes;
  /** For the control that selects a row, with `role="checkbox"`. */
  getSelectProps: (view: AsRowView) => ComponentPropsWithoutRef<"span">;
  toggleRow: (view: AsRowView) => void;
  /** For a `<th>`: its width, and the dragging. */
  getHeaderProps: (view: AsHeaderCellView) => ComponentPropsWithoutRef<"th">;
  /** For the handle in the `<th>` that changes the width. */
  resizeProps: ComponentPropsWithoutRef<"div">;
  /** `onSort(direction)`, `onHide`, `onFilter`, `onFiltersOff`, `onResetWidth`. */
  getColumnHandlers: (column: ColumnDef) => AsColumnHandlers;
}
```

The same object for the life of its component while `select` is the same; with `rows` of its own, or made with the handle of a table with `rows`, for as long as the rows are the same ones too. What it shows is read with these:

| Hook                       | What it returns                                                                                                                                                                                                                               |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useAsTableProps(grid)`    | For the `<table>`                                                                                                                                                                                                                             |
| `useAsTableLayout(grid)`   | `columns` to render; `select`; `withFiller`, an empty column at the end takes the rest of the width; `fillPath`, or this one does; `tableStyle`                                                                                               |
| `useAsColumnStyles(grid)`  | The width of each column, for its `<col>`                                                                                                                                                                                                     |
| `useAsTableHeader(grid)`   | `cells`: `AsHeaderCellView[]` (`column`, `sort`, `filters`, `width`, `style`, `dragging`, `drop`, `resizing`, `draggable`); `columnMenu`, `reorderable`, `resizable`                                                                          |
| `useAsHeaderLabel(column)` | The name for a screen reader of a header without a visible one                                                                                                                                                                                |
| `useAsSelectAll(grid)`     | `state`, `toggle`, `selectedCount`, `mode`, `canSelectAllMatching`, `selectAllMatching`, and `controlProps` for the control                                                                                                                   |
| `useAsTableRows(grid)`     | `rows`: `AsRowView[]` (`key`, to render it with; `row`, `index`, `id`, `active`, `selected`, `selectable`, `reason`, `className`, `attributes`; in a window table `slot`, `clipped`, `failed`); `bodyProps`; `spaceAbove`, `spaceBelow` in px |
| `useAsTableStatus(grid)`   | `kind` (`"error"`, `"empty"` or `undefined`), `error`, `retry`, `searchTerm`, `noMatchText`, `hasActiveFilters`, `clearFilters`                                                                                                               |

### `useAsRowCells(row, index, columns, withText)`

```typescript
function useAsRowCells(
  row: AsRow,
  index: number,
  columns: readonly ColumnDef[],
  /** Whether a column's text is needed. The same function at every render. */
  withText: (column: ColumnDef) => boolean,
): AsCellView[]; // { path, text, attributes }
```

The cells of one row. `useAsCellComponents(columns)` has the component of each column by path, `useAsTableMaps()` the maps of the table around, and `useAsControls({ filterField: AsFilterField })` the app's component for a part, else the given one.

### `useAsSelectionBanner(scope, table?)` {#useasselectionbanner}

```typescript
function useAsSelectionBanner(scope: "page" | "loaded"): UseAsSelectionBannerReturn;

interface UseAsSelectionBannerReturn {
  /** `"offer"`: every loaded row is selected, and there are more. `"query"`: all are. */
  kind: "offer" | "query" | undefined;
  /** The table selects several rows. */
  live: boolean;
  text: string;
  totalCount: number;
  loadedCount: number;
  selection: QuerySelection | null;
  canSelectAllMatching: boolean;
  selectAllMatching: () => void;
  clearSelection: () => void;
}
```

### More for the rows

| Hook                                   | What it is for                                                                                                                                     |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useAsColumnMenu(options)`             | The menu of a column: `showSort`, `showFilters`, `showResetWidth`, `showHide`, `hasAnyItem`, `filledCount`, `sort(direction)`, `isOpen`, `setOpen` |
| `useTableNavBridge({ mode }?, table?)` | `onKeyDown` for an input outside the table: the arrows move the active row, Enter opens it                                                         |
| `useTableRenderer(options, table?)`    | For rows rendered without `useAsTableGrid`: tells the table how they are selected and about the row actions, and returns the columns               |

## Search and filters

### `useTableSearch(table?)`

`{ searchTerm, setSearchTerm, inputProps }`: `<input {...inputProps} />`. The table searches when the typing has paused.

### `useTableFilter(column, table?)`

The filter of one column to edit: a copy of the applied one, for a dialog.

```typescript
function useTableFilter(
  column: ColumnDef | null | undefined,
  table?: AsTableHandle,
): UseTableFilterReturn;

interface UseTableFilterReturn {
  filterType: ColumnFilterType | undefined;
  availableConditions: readonly FilterConditionType[];
  defaultCondition: FilterConditionType;
  /** Quick filters of a date column. */
  shortcuts: TemporalShortcut[];
  /** Where the values to pick come from; `undefined`: there are none. */
  pickerMode: "dictionary" | "options" | "distinct" | undefined;
  /** The picked values, as conditions. */
  picked: FilterCondition[];
  /** The typed ones, never empty. */
  conditions: FilterCondition[];
  filledCount: number;
  set(values: { picked?: FilterCondition[]; conditions?: FilterCondition[] }): void;
  addCondition(): void;
  removeCondition(index: number): void;
  updateCondition(index: number, update: Partial<FilterCondition>): void;
  applyShortcut(shortcut: TemporalShortcut): void;
  /** Starts from the applied filter again. */
  reset(): void;
  clear(): void;
  /** Writes it to the table. */
  apply(): void;
}
```

### `useValueHelpTable(info, options?)` {#usevaluehelptable}

```typescript
function useValueHelpTable(
  info: ValueHelpInfo,
  options?: {
    filter?: FilterExpr;
    pinned?: string[];
    search?: string;
    limit?: number; // default 100
    clientFactory?: ClientFactory;
    onPick?: (row: AsRow) => void;
  },
): AsTableHandle;
```

A dictionary as a table to pick from, with the columns its model gives it: `<AsTableRoot table={useValueHelpTable(info, { onPick })}>`. `info` is read once.

### `useDistinctPicker(column, options?, table?)` {#usedistinctpicker}

A dropdown over the values a column has (`@ui.valueHelp.distinct`): `results` (rows with `__value` and `__label`), `more`, `querying`, `queryError`, and `search(text)`, which you call when it opens and as the user types. `options.limit` is 100 by default.

### Our filter parts

What our filter bar and dialog are made of, for your own:

| Hook                                                            | What it has                                                                                                                                                                                                     |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useAsFilterBar({ fields, maxVisible }?)`                       | `visible`, `overflow`, `activeOverflowCount`, `residualFilters`                                                                                                                                                 |
| `useAsFilterField(column)`                                      | One field: `chips`, `search`, `setSearch`, `pending`, `commitTyped`, `removeChip`, `clear`, `openDialog`; its dropdown: `hasPicker`, `isOpen`, `setOpen`, `openPicker`, `shown`, `isPicked(row)`, `toggle(row)` |
| `useAsFilterDialog()`                                           | The dialog: `column`, `filter` (a `UseTableFilterReturn`), `hasPicker`, `activeTab`, `chips`, `visibleChips`, `hiddenChipCount`, `keys`, `apply`, `cancel`                                                      |
| `useAsFilterInput({ column, condition, filterType, onChange })` | The value of one condition: `needsInput`, `isBetween`, `isTemporal`, `texts`, `type(index, text)`, `setValue(index, value)`, `boolOptions`, `selectBool`, `timeOn`, `toggleTime`                                |
| `useAsTemporalValue(column, value, inputType)`                  | One date, which may be a relative one: `text`, `editable`, `label`, `resolve()`                                                                                                                                 |
| `useAsResidualFilter(expr, index)`                              | `text` in words, `remove()`                                                                                                                                                                                     |
| `useAsFilterValues({ column, value, onChange })`                | `table`, the values of a column to pick from, and `isDictionary`                                                                                                                                                |
| `useAsValuePicker(column)`                                      | `mode`, where the values of a column come from, and `column`, the one to pick with                                                                                                                              |
| `useAsValueHelpToolbar()`                                       | Above a table to pick from: `searchable`, `showFilters`, `hasFilterFields`, `hasActiveFilters`, `recordCount`                                                                                                   |
| `useConditionFormat({ draft }?)`                                | The words of chips: `formatCondition(column, condition)`, `formatValue(path, value)`, `labelOf(path)`                                                                                                           |
| `useAsDragScroll()`                                             | `ref` for a row of chips that is dragged sideways, `scrollToEnd()`                                                                                                                                              |

## Actions

### `useAsActionsToolbar({ level }?, table?)`

```typescript
interface UseAsActionsToolbarReturn {
  /** `defaultAction`, `otherActions`, `trailingRowActions`; `row` and `ids` they are for. */
  resolved: ResolvedToolbar;
  hasAny: boolean;
  trigger(action: TTableActionInfo, event?: AsTableEvent): Promise<ActionResult | undefined>;
  hrefFor(action: TTableActionInfo): string | undefined;
  /** For an open menu: the actions of each group with their links, `{ action, href }`. */
  menuItems(groups: TTableActionInfo[][]): ActionMenuItem[][];
  openNewTab(action: TTableActionInfo): void;
  isRunning(action: TTableActionInfo | undefined): boolean;
  /** Its accessible name: it says when the action is running. */
  triggerLabel(action: TTableActionInfo): string;
  menuBusy: boolean;
  /** For a live region: what started, and how it ended. */
  liveMessage: string;
  /** The names of the actions that are running. */
  running: ReadonlySet<string>;
}
```

### `useAsRowActions({ row, pk, actions }, table?)`

The actions of one row: `view` with `total`, `single` (the only one), `default` and `menuGroups`; `trigger(action, event?)`, `hrefFor(action)`, `menuItems(groups)`, `openNewTab(action)`; `isOpen` and `setOpen` of a menu, which closes when the cell shows another row.

`actionTriggerProps(actions, action, href)` has the handlers of a button or a link for one action, with what a middle click and Ctrl or Cmd do. `useAsActionItem({ action, href, onSelect, onNewTab })` has the props of one in a menu: `isLink`, `itemProps`, `onSelect`. The `onSelect` is for the `Item` of Radix; it also keeps the browser from following the link.

`hrefFor` throws what the `href` of an action [throws](/tables/customization#a-row-function-that-throws). `menuItems(view.menuGroups)` does not: it has the items of our menu, for as long as yours is open.

`useTableActions(table?)` has the actions of the table as the server declares them (`table`, `row`, `rows`, `default`, `invoking`) with `trigger`, `invoke`, `href` and `countTarget`.

## Dialogs {#dialog-hooks}

| Hook                                                 | What it has                                                                                                                                                                     |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useAsConfirm()`                                     | `request` (`message`, the texts of the buttons, …), `isOpen`, `accept`, `dismiss`, `release`                                                                                    |
| `useAsActionForm()`                                  | `form` (`def`, `formData`, `title`, `submitText`, `identifierTexts`, `loading`, `busy`, `error`, `errors`), `isOpen`, `submit(input)`, `dismiss`, `release`                     |
| `useAsConfigDialog()`                                | A copy of the settings: `columns`, `filters`, `sorters`, `set({ … })`, `filterableColumns`, `localPaths`, `summary`, `tab`, `setTab`, `apply`, `cancel`                         |
| `useAsOrderableList(options)`                        | A list to choose from and to put in order: `items`, `getValue`, `getLabel`, `value`, `onChange`, `disabled` in; `search`, `shown`, `selectAll`, `moveBy`, the drag handlers out |
| `useAsSorterList({ value, onChange, forceSorters })` | `sorters` (`field`, `direction`, `priority`, `forced`), `setFields(fields)`, `setDirection(field, direction)`                                                                   |
| `useAsChipRow(texts)`                                | As many texts as fit on one line: `visible`, `hiddenCount`, `measured`, `rowRef`, `measureRef`                                                                                  |

`CONFIG_TABS` are the tabs of the settings in order, and `goToTab(event, tabs, setTab, isAvailable?)` goes to the one a key names (Ctrl or Cmd with its number).

## Presets and preferences

```typescript
/** Appearance, language, time zone of the signed-in user. */
function useAppPrefs(options: {
  url: string;
  app?: string; // default: `<AsPresetsAppProvider>`
  clientFactory?: ClientFactory;
  autoLoad?: boolean;
  cache?: boolean;
}): {
  prefs: AppConfData;
  loading: boolean;
  error: unknown;
  /** `false`: the user may not have any. */
  available: boolean;
  save(patch: Partial<AppConfData>): Promise<void>;
  reload(): Promise<void>;
  reset(): void;
};
```

`usePresets({ url, tableKey, app?, systemPresets?, … })` has the presets of a table without a table: `presets`, `savePresetAs`, `renamePreset`, `deletePreset`, `togglePublic`, `setDefault`, `setFavorites`, `reload`, `error`. Inside a table: `useAsPresetPicker()` for the menu (`isOpen`, `setOpen`, `sections`, `activeLabel`, `canSave`, `applyPreset`, `saveActive`, `resetActive`, `saveAs`, …), and `useAsPresetManager()` for the dialog that renames and deletes them (`sections`, `search`, `startRename`, `toggleDeleted`, `toggleFavorite`, `save`, …).

`resolveSystemPresets`, `isSystemPresetId`, `STANDARD_PRESET_ID`, `SYSTEM_PRESET_PREFIX` and `PRESET_ASPECTS` are for code that handles presets itself: [`@atscript/ui-table`](/api/ui-table).

## `useTableUrlQuery(adapter, options?)` {#usetableurlquery-adapter-options}

```typescript
function useTableUrlQuery(
  adapter: {
    /** The query string of the address, as it is while rendering. */
    search: string;
    replace: (search: string) => void;
    push?: (search: string) => void;
  },
  options?: {
    /** For two tables on one page. */
    prefix?: string;
    /** Keys of your own that are also columns: a list, or `(key) => boolean`. */
    preserveKeys?: string[] | ((key: string) => boolean);
    /** `"push"`: every change is a new entry in the history. Default `"replace"`. */
    mode?: "replace" | "push";
  },
): { urlQuery: string; onUrlQueryChange: (query: string) => void };
```

Keeps a table in the address: [URL State](/tables/url-state).

## `useTableExport(table?)`

`{ exportRows(options?), exporting, progress }`: every row of the table's query. With `downloadExport(result)`, which gives the file to the user. The options: [Export](/tables/export#options). A cancelled export rejects with an `ExportAbortError`.

## Clients {#setdefaultclientfactory}

```typescript
/** Every table, form and picker without a `clientFactory` of its own uses it. */
function setDefaultClientFactory(factory: ClientFactory): void;
function resetDefaultClientFactory(): void;
```

The same functions as those of [`@atscript/ui`](/api/ui#client-factory).

## Helpers

| Export                                                           | What it does                                                                                                     |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `getCellValue(row, path)`                                        | The value at a path such as `address.city`                                                                       |
| `getColumnWidth(column)`                                         | The default width of a column                                                                                    |
| `extractIdentifier(row, fields)`, `identifierFieldsOf(tableDef)` | The identifier of a row for an action                                                                            |
| `actionIdentifiers(action, ids, preferredId)`                    | The identifiers as one action takes them                                                                         |
| `applyRowsGate(buckets, rows)`, `queryTargetGate(count)`         | Which bulk actions a selection allows; `QUERY_TARGET_UNSUPPORTED_REASON` is the text for one that takes no query |
| `ROW_ACTIONS_PATH`, `ROW_ACTIONS_TYPE`                           | Path and cell type of the column with the row actions (`"__actions"`)                                            |

## Types

Next to the ones above, the package exports the types of what its props, hooks and state use, so an app needs no other package for them:

- **Table**: `TableDef`, `ColumnDef`, `SortControl`, `PaginationControl`, `RelationInfo`, `SearchIndexInfo`, `DisplayColumnDef`, `ColumnWidthsMap`, `ColumnWidthEntry`, `QueryFn`, `QueryOptions`, `UrlQuerySync`, `ApplyUrlQueryOptions`, `AsTableErrorKind`, `AsRowsPage`, `CellLocale`, `CellTextOptions`
- **Filters**: `FieldFilters`, `FilterCondition`, `FilterConditionType`, `ColumnFilterType`, `TemporalShortcut`, `UnsupportedFilter`, `UnsupportedFilterReason`, `DroppedFieldsReport`, `FilterChip`, `FilterDialogChip`, `FilterDialogTab`, `ValuePickerMode`
- **Selection and rows**: `SelectionMode`, `SelectAllState`, `QuerySelection`, `SelectionQuery`, `TableSelection`, `SelectionResetEvent`, `RowHookContext`, `RowSelectableHook`, `RowSelectableVerdict`, `RowDeleteOpt`, `ColumnMenuConfig`, `NavKeyOptions`
- **Actions**: `AsTableEvent`, `AsTableActionsHandle`, `AsTableActionsState`, `TTableActionInfo`, `TableActionsModel`, `RowActionsConfig`, `LocalRowAction`, `ActionResult`, `AsActionTriggerOptions`, `AsActionInvokeOptions`, `ActionQueryTarget`, `ActionSelectionTarget`, `ActionFormRequest`, `ActionMenuItem`, `AsActionFormState`, `ActionsLevel`, `ActionBuckets`, `ActionGate`, `ActionVerdict`, `RowActionsView`, `ResolvedToolbar`, `ConfirmOptions`, `ConfirmRequest`
- **Presets**: `AsTablePresetHandle`, `AsTablePresetState`, `AsPresetConfig`, `PresetSnapshot`, `PresetSnapshotWire`, `PresetData`, `PresetAspect`, `PresetCapabilities`, `PresetColumnWidthEntry`, `PresetFilterOpEntry`, `PresetSorterEntry`, `SystemPreset`, `SystemPresetInput`, `ActivePresetView`, `AsPresetEntryRow`, `AsPresetEntryData`, `UserConfData`, `AppConfData`, `PresetPickerItem`, `PresetPickerSection`, `PresetManagerRow`, `PresetManagerSection`, `PresetRowKind`
- **Export**: `ExportRowsOptions`, `ExportResult`, `ExportResultBase`, `ExportProgress`, `ExportCellFormatter`, `ExportScalar`, `CsvOptions`
- **Settings**: `ConfigTab`, `ConfigSummary`, `OrderableItem`, `AsSorterEntry`
- **Hooks**: their options and results by the name of the hook (`UseAsRowActionsOptions`, `UseTableSearchReturn`, …), `AsControlsOf`, `AsConditionKeys`, `AsActionTriggers`, `AsPresetSaveAs`, `AsTableUrlQueryAdapter`

## See also

- [Tables](/tables/): the guide.
- [`@atscript/react-form`](/api/react-form): the forms, and the language of the texts.
- [`@atscript/ui-table`](/api/ui-table) and [`@atscript/ui`](/api/ui): filters, queries and definitions without a framework.
