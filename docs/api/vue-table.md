# @atscript/vue-table

Vue 3 smart table powered by `@atscript/ui` + `@atscript/ui-table`. Tier-1 primary components (`AsTableRoot`, `AsTable`, `AsWindowTable`, `AsFilters`, `AsPresetPicker`, `AsTableActions`) are tagged in templates; Tier-2 defaults (cells, dialogs, header cells, filter UI) are swapped via the `controls` / `types` / `components` prop maps. A single `useTable()` call returns a `ReactiveTableState` that every Vue piece subscribes to.

## Contents

- [Tier 1 — Primary components](#tier-1-primary-components)
- [Tier 2 — Cells](#tier-2-cells)
- [Tier 2 — Dialogs](#tier-2-dialogs)
- [Tier 2 — Filter UI](#tier-2-filter-ui)
- [Tier 2 — Headers & rows](#tier-2-headers-rows)
- [Composables — table root](#composables-table-root)
- [Composables — state contracts](#composables-state-contracts)
- [Composables — features](#composables-features)
- [Composables — presets](#composables-presets)
- [Factories](#factories)
- [Types](#types)
- [Utilities](#utilities)

## Tier 1 — Primary components {#tier-1-primary-components}

### `AsTableRoot`

Sets up `useTable()` once, provides the context, and renders the table chrome. Most apps tag this at the page level.

**Props** (excerpt — see [`UseTableOptions`](#composables-table-root) for the full reactive surface):

```typescript
interface AsTableRootProps {
  /** Required unless `rows` is given (local mode). */
  url?: string;
  /** Local mode: render this array instead of fetching. Reactive — replacing it re-queries locally. Since 0.1.134. See [Local rows](/tables/query-function#path-c-local-rows). */
  rows?: Record<string, unknown>[];
  /** Local mode: the columns to render, read once at setup. Since 0.1.134. */
  columns?: ColumnDef[];
  /** Local mode: field paths the search term matches (substring, case-insensitive). Since 0.1.134. */
  searchPaths?: string[];
  /** Local mode: sort in memory from the active sorters. Default `true`. Since 0.1.134. */
  localSort?: boolean;
  /** Client-owned columns merged into the server's column list — never in `$select`, server sort or filters. Since 0.1.134. See [Display-only columns](/tables/customization#display-only-columns). */
  displayColumns?: DisplayColumnDef[];
  /** Per-screen row-action policy: `include` / `exclude` / `overrides` / `extra`. The server's per-row `$actions` gate still wins. Since 0.1.134. See [Selecting and extending row actions](/tables/actions#selecting-and-extending-row-actions). */
  rowActions?: RowActionsConfig;
  limit?: number;
  rowValueFn?: (row: Record<string, unknown>) => unknown;
  selectionPersistence?: "clear" | "trim" | "persist";
  /** Offer "Select all N matching" — a query selection of every row matching the filter / search. Default `false`. Since 0.1.147. See [Select All Matching Rows](/tables/select-all-matching). */
  selectAllMatching?: boolean;
  /** Always-applied filter, AND-ed with the user's. Live since 0.1.148: a changed value re-queries on page 1 (structural compare, user state kept). */
  forceFilters?: FilterExpr;
  /** Always-applied sorters. Live since 0.1.148 (keeps the page). */
  forceSorters?: SortControl[];
  /** IANA zone dates are read in — "today", which instant a day filter means. Default: the cell locale's, else the browser's — in every table, a local-mode `:rows` table too since 0.1.207. Also re-provided to the subtree as the cell locale's zone. Since 0.1.148. */
  timeZone?: string;
  /** Opt in to suppressing user sorters while a search is active, to preserve relevance ranking. Default `false`. Also a `v-model`. See [Sorting](/tables/sorting#search-relevance-sort-suppression). */
  ignoreSortersWhenSearched?: boolean;
  /** Leaf paths always added to `$select`, regardless of visible columns — for renderless cell renderers. Live since 0.1.148. */
  alwaysSelected?: string[];
  queryFn?: (
    query: Uniquery,
    page: number,
    size: number,
  ) => Promise<PageResult<Record<string, unknown>>>;
  queryOnMount?: boolean;
  /**
   * Suppress every query trigger (`query` / `queryNext` / `loadRange`). The
   * prop stays a plain boolean, but `AsTableRoot` forwards it to `useTable`
   * as a getter, so it is reactive (since 0.1.133): a table mounted while
   * blocked starts fetching the moment the flag clears, and an
   * already-queried table replays one query for whatever state changed while
   * it was blocked.
   */
  blockQuery?: boolean;
  blockSize?: number;
  dragReleaseDebounceMs?: number;
  clientFactory?: ClientFactory;
  /** `/meta` revalidation key (default: the URL). The route template of a parametric mount, e.g. `"/api/db/ticket-issue/:key"`. Setup-only. Since 0.1.153 — see [Parametric mounts](/api/ui#parametric-mounts-metakey). */
  metaKey?: string;
  controls?: TAsTableControls;
  types?: TAsCellTypeComponents;
  components?: Record<string, Component>;
  formTypes?: TAsTypeComponents;
  formComponents?: Record<string, Component>;
  preset?: PresetConfig;
  refreshOnAction?: boolean;
  /** Base-path href mapping for navigate-action anchors (also a `useTable` option). Applied only to the `href` attribute / new-tab target, never to the invoke path. Default: identity. See [Navigate actions](/tables/actions#navigate-actions). */
  resolveHref?: (url: string) => string;
  urlQuerySync?: UrlQuerySync;
}
```

**v-models**: `urlQuery` (string), `filterFields` (string[]), `columnNames` (string[]), `columnWidths` (ColumnWidthsMap), `sorters` (SortControl[]), `selectedRows` (unknown[]), `ignoreSortersWhenSearched` (boolean), `querySelection` (`QuerySelection | null`, since 0.1.147).

**Emits**: `action(action, ids, result, event?)`, `main-action(row, absIndex, event)`, `unsupported-filter(issue: UnsupportedFilter)` (since 0.1.139 — once per piece of a restored URL's filter that field filters cannot express and that was left out; unbound → a dev-mode `console.warn`. Since 0.1.140 a piece on server-backed columns is kept as a residual condition instead and not reported — the event means "dropped"; `urlQuerySync: { residual: false }` restores 0.1.139. See [Links the filter model cannot hold](/tables/url-state#links-the-filter-model-cannot-hold)), `fields-dropped(report: DroppedFieldsReport)` (since 0.1.141 — once per apply of a preset (the local draft included) or a restored URL that named fields the caller cannot use, only when something was dropped; state written straight to the model is left out of the query without a report; unbound → a dev-mode `console.warn`. A URL piece mixing such a field with usable ones is reported here, no longer as `unsupported-filter`. See [Fields Hidden by Role](/tables/hidden-fields)), `selection-reset(event: SelectionResetEvent)` (since 0.1.147 — the table dropped a query selection because the filter, search or index changed: `{ reason: "scope" }`).

`forceFilters` / `forceSorters` are never pruned of hidden fields — keep them to fields every role reads.

**Live vs setup-only props (since 0.1.148).** `forceFilters`, `forceSorters` and `alwaysSelected` are live; the props that wire the table up (`url`, `queryFn`, `clientFactory`, `metaKey`, `preset`, `urlQuerySync`, `displayColumns`, `limit`, …) are read once and warn in development when changed after mount. See [Forced scope is live](/tables/filtering#forced-scope-is-live).

**Slot props** (default slot, bound from `state`): `state` (since 0.1.208 — the `ReactiveTableState` itself, so template-only chrome writes the models: `state.searchTerm.value`, `state.pagination.value`, `state.sorters.value`, `state.columnNames.value`, and calls `state.actions.trigger`), `tableDef`, `loadingMetadata`, `metadataError`, `allColumns`, `columnNames`, `columnWidths`, `columns`, `filterFields`, `filters`, `residualFilters`, `sorters`, `results`, `querying`, `queryingNext`, `totalCount`, `loadedCount`, `pagination`, `queryError`, `mustRefresh`, `searchTerm`, `selectedRows`, `selectedCount`, `selection`, `canSelectAllMatching`, `selectAllMatching`, `clearSelection` (these four since 0.1.147), `navBridge`, `query`, `queryNext`, `resetFilters`, `showConfigDialog`, `openFilterDialog`, `closeFilterDialog`, `setFieldFilter`, `removeFieldFilter`, `setResidualFilters`, `removeResidualFilter`, `addFilterField`, `removeFilterField`, `actions`, `prompt` (`residualFilters` and its two mutators since 0.1.140), `valueText`, `loadValueTexts`, `textOptions`, `cellText`, `cellItems` (since 0.1.207 — see [value texts](#value-texts); a custom table built in the slot shows the same text the stock cells do).

**Expose** (template ref): `{ state, navBridge }` — `state` is the table's `ReactiveTableState` (the same object [`useTable`](#usetable-url-opts) returns and the slot props are bound from), `navBridge` the [`TableNavBridge`](#usetablenavbridge) for driving the row highlight from your own input. Use it from outside the default slot:

```ts
const root = ref<InstanceType<typeof AsTableRoot> | null>(null);
// ...
root.value!.state.sorters.value = [{ field: "amount", direction: "desc" }];
```

### `AsTable`

Paginated table renderer. Subscribes to `useTableContext()`. Use inside `<AsTableRoot>` or supply your own context.

```typescript
interface AsTableProps {
  rows?: Record<string, unknown>[];
  columns?: ColumnDef[];
  stickyHeader?: boolean;
  virtualRowHeight?: number;
  virtualOverscan?: number;
  columnMenu?: ColumnMenuConfig;
  reorderable?: boolean;
  resizable?: boolean;
  columnMinWidth?: number;
  /**
   * Render without a header row — omits `<thead>` entirely (not
   * `display:none`). Column widths are carried by a `<colgroup>`, so data
   * columns keep their `@ui.table.width` / seeded widths without a header.
   * Header-driven interactions (sort/filter/reorder/resize) are unavailable.
   * Not to be confused with a *renderless* table (drop `<AsTable>` and build
   * your own UI from `<AsTableRoot>` state).
   */
  headless?: boolean;
  /** Selection mode: "none" | "single" | "multi". */
  select?: SelectionMode;
  /** See `SelectOn`. Since 0.1.142. */
  selectOn?: SelectOn;
  /** Row-delete opt-in. */
  rowDelete?: boolean | RowDeleteOpt;
  /**
   * Synthesised row-actions pseudo-column. `'first'` / `'last'` prepend or
   * append a fixed `__actions` column; `'merge-select'` only renders when
   * `select === 'none'` so the row gutter shares space with the multi-select
   * checkbox column. `false` (default) hides the column entirely.
   */
  rowActionsColumn?: "first" | "last" | "merge-select" | false;
  /**
   * Per-row selectability (since 0.1.133). Return `false` — or a string,
   * surfaced as the disabled reason on the row's selection control — to make
   * a row not selectable. Enforced on every path: row click, Space/Enter
   * toggle, and the header select-all, which also stops counting ineligible
   * rows. Example:
   * `:row-selectable="(row) => (row.locked ? 'Locked by another user' : true)"`.
   */
  rowSelectable?: RowSelectableHook;
  /**
   * Extra classes for the row element (since 0.1.133) — string, array, or
   * `{ class: boolean }` map, merged with the framework's own row classes.
   */
  rowClass?: RowClassHook;
  /**
   * Extra attributes for the row element (since 0.1.133). The framework's own
   * `id`, `role`, `aria-*`, `data-*`, `class` and `style` always win, so a
   * hook can decorate a row but never rewrite its accessibility contract.
   */
  rowAttrs?: RowAttrsHook;
}
```

The three hooks are typed under [Row hooks](#row-hooks). `AsWindowTable` accepts the same three props; the gate lives in the selection model (`state.rowSelectable` / `isRowSelectable` / `selectAll`), so click, keyboard, select-all and the header tri-state all share it.

**Emits**: `row-click(row, event)`, `row-dblclick(row, event)`, `main-action(row, absIndex, event)`.

**Slots**: `cell-<path>` / `header-<path>` per column, plus the selection pseudo-column `__select` (since 0.1.142):

```typescript
"header-__select": (props: {
  state: SelectAllState | undefined;
  toggle: () => void;
  selectedCount: number;
  /** Since 0.1.147. */
  mode: "ids" | "query";
  canSelectAllMatching: boolean;
  selectAllMatching: () => void;
}) => unknown;
"cell-__select": (props: {
  row: Record<string, unknown>;
  index: number;
  selected: boolean;
  selectable: boolean;
  reason: string | undefined;
  toggle: () => void;
}) => unknown;
```

Since 0.1.147 both renderers also take a `selection-banner` slot — it replaces the content of the "Select all N matching" banner (rendered only while the banner shows):

```typescript
"selection-banner": (props: {
  selection: TableSelection;
  canSelectAllMatching: boolean;
  selectAllMatching: () => void;
  clearSelection: () => void;
  /** Loaded eligible rows ("all N rows on this page"). */
  loadedCount: number;
}) => unknown;
```

Behaviour and scope: [Custom selection controls](/tables/actions#custom-selection-controls), [What the header checkbox acts on](/tables/actions#what-the-header-checkbox-acts-on), [Select All Matching Rows](/tables/select-all-matching).

### `AsWindowTable`

Windowed (virtualized) renderer for million-row datasets. Uses `planFetch` / page-aligned blocks under the hood. Same props and selection slots as `AsTable` plus `rowHeight?: number`.

### `AsFilters`

Renders the active-filters bar. Reads `state.filterFields` and `state.filters`, emits writes through the same refs.

```typescript
interface AsFiltersProps {
  /** Explicit field list; defaults to the displayed `state.filterFields`. */
  filterFields?: string[];
  /**
   * Hard cap on how many filter fields render inline (since 0.1.133).
   * Deterministic and count-based — the component never measures the toolbar,
   * so width-driven responsiveness stays with the host (feed a shorter
   * `filterFields` list, or a smaller `maxVisible`). Omitted (the default)
   * renders every field inline, exactly as before.
   */
  maxVisible?: number;
  /**
   * What happens to the fields past `maxVisible` (since 0.1.133). Ignored
   * when `maxVisible` is omitted.
   *
   * - `'popover'` (the default whenever `maxVisible` is set) — they move into
   *   a popover behind a "More filters" trigger, badged with the number of
   *   ACTIVE hidden filters so nothing silently narrows the table from
   *   off-screen.
   * - `'none'` — they are not rendered at all. Pick this only when the host
   *   surfaces them elsewhere (e.g. its own filter dialog); an active filter
   *   on a dropped field still applies to the query.
   */
  overflow?: "popover" | "none";
  /**
   * Render `state.residualFilters` as "Custom filter" chips after the fields
   * (since 0.1.140). Default `true`; always inline, never in the overflow
   * popover. `false` when the host places `<AsResidualFilter>` itself.
   */
  residual?: boolean;
}
```

Since 0.1.142 — behaviour in [Controlling the popover](/tables/filtering#controlling-the-popover):

- **v-model**: `overflowOpen` (boolean).
- **Emits**: `overflow-open-auto-focus(event: Event)`, `overflow-close-auto-focus(event: Event)`.
- **Slots**: `#overflow-trigger="{ activeCount: number, open: boolean }"`, `#overflow="{ columns: ColumnDef[], close: () => void }"`.

`$attrs` are still forwarded to every filter field: the component sets
`inheritAttrs: false` and renders a multi-root fragment (no wrapper element),
so the fields (and the overflow trigger beside them) stay direct children of
the host's filter row and no existing layout changed.

### `AsTableActions`

Toolbar action row. Reads `state.actions` and renders default/other actions per level. Slot-customizable — slot actions may be disabled; see [Disabled with a reason](/tables/actions#disabled-with-a-reason). The default slot's `invoke(action, event?)` is [`state.actions.trigger`](#tableactionsstate) over the toolbar's `ids` / `target` / row.

### `AsPresetPicker`

Dropdown picker showing the active preset, the system presets, the user's saved presets, and the favorite row. Backed by `state.preset`.

## Tier 2 — Cells {#tier-2-cells}

Default cell renderers — all implement the standard cell-props contract (path, value, row, column, locale).

| Component          | Default cell type                          | Notes                                                                    |
| ------------------ | ------------------------------------------ | ------------------------------------------------------------------------ |
| `AsTableCellValue` | `text`, `number`, `boolean`, `enum`, `ref` | Generic value renderer: option labels, a code with its dictionary label. |
| `AsCellNumber`     | `number` (when used explicitly)            | Decimal-aware numeric cell.                                              |
| `AsCellDate`       | `date`, `datetime`, `relative`             | Locale-aware date renderer.                                              |
| `AsCellArray`      | `array`                                    | Pill chips for array values.                                             |
| `AsCellJson`       | `object`                                   | Collapsible JSON renderer.                                               |
| `AsCellUnion`      | unions                                     | Per-row dispatcher that renders the active union variant.                |

Imports:

```typescript
import {
  AsTableCellValue,
  AsCellNumber,
  AsCellDate,
  AsCellArray,
  AsCellJson,
  AsCellUnion,
} from "@atscript/vue-table";
```

The text cells write the table's [`state.cellText`](#value-texts), the
array and union cells their chips from `state.cellItems` (since 0.1.207). A
custom cell takes the same texts from `useCellText()`:

```typescript
/**
 * Inside a table, the state's `cellText` / `cellItems`; outside one (a bare `AsTableBase`),
 * the same rule in the cell locale and its zone, without dictionary texts. Call in setup. Since 0.1.207.
 */
function useCellText(): CellTexts;

// `CellTexts` and `formatCellItems` come from `@atscript/ui-table`
interface CellTexts {
  /** The cell's text (`formatCellText`). */
  cellText(row: Record<string, unknown>, column: ColumnDef): string;
  /** The texts of an array cell's items (`formatCellItems`); `undefined` unless a non-empty array of strings, numbers and booleans. */
  cellItems(row: Record<string, unknown>, column: ColumnDef): string[] | undefined;
}
```

## Tier 2 — Dialogs {#tier-2-dialogs}

### `AsConfigDialog`

Tabbed config dialog (columns / filters / sorters). Open via `state.configDialogOpen = true`.

### `AsFilterDialog`

Per-column filter editor. Open via `state.filterDialogColumn = column`.

### `AsPresetDialog`

Manage saved presets — rename, delete, public toggle, favorite, default.

### `AsConfirmDialog`

Pure confirm dialog driven by `state.prompt(message, opts?)`. Replaces `window.confirm()`.

### `AsActionFormDialog`

Dialog for actions that declare an `@InputForm` schema. Opens via `state.requestActionInput(action, ctx)` and renders [`state.actionForm`](#action-form) — the table loads the form; a replacement `controls.actionFormDialog` renders the same. Pulls in the full `@atscript/vue-form` runtime, so it is **not** exported from the main entry — `<AsTableRoot>` lazy-mounts it only when an `@InputForm` action is detected. Import from the dedicated subpath when you need to override or eager-load:

```typescript
import AsActionFormDialog from "@atscript/vue-table/as-action-form-dialog";
```

### `AsValueHelpDialog`

_Since 0.1.190._ A form field's picker dialog: the binding's dictionary as a
table — its `@ui.valueHelp.column` columns, else the dictionary's key, label
and description — in the field's scope, with search, filters, sorting and
paging. Enter or a double-click picks a row: `pick` hands it over and the
dialog closes. The table mounts on open.

```typescript
defineProps<{
  info: ValueHelpInfo;
  /** The scope with the form's host values (`useAsValueHelp().scope`); its `pinned` fields get no column. Default: `info.filter`. */
  scope?: ValueHelpScope;
  /** Text searched for on open (a searchable dictionary). */
  search?: string;
  /** The dialog's title — the field's label. */
  title?: string;
  /** Builds the dictionary's client. Default: the app's. */
  clientFactory?: ClientFactory;
}>();
// v-model:open — whether the dialog is open
defineEmits<{
  pick: [row: Record<string, unknown>];
  // closing, about to give the focus back: `preventDefault()` to place it yourself
  closeAutoFocus: [event: Event];
}>();
```

Wire `pick` to the field's `selectItem` (from `useAsValueHelp`, or `AsRef`'s
[slots](/api/vue-form#asref-slots)) so the fills come from the row picked.
Its classes are `as-value-help-dialog-*` (the table inside keeps
`as-filter-value-help-*`).

### `AsRefPicker`

_Since 0.1.190._ The reference field with a picker dialog: vue-form's `AsRef`
plus a button after the input and a **See all** entry under its list. Both
open `AsValueHelpDialog` with the typed text as its search; a row picked
there goes through the field's `selectItem`. Closing the dialog gives the
focus back to what opened it: the button, or — for **See all**, which closed
with the list — the field's input, with the list closed. A disabled or read-only field
shows neither. Register it for the `ref` type:

```typescript
import { createDefaultTypes } from "@atscript/vue-form";
import { AsRefPicker } from "@atscript/vue-table";

const types = { ...createDefaultTypes(), ref: AsRefPicker };
```

Guide: [A picker dialog](/forms/references#a-picker-dialog-asrefpicker).

## Tier 2 — Filter UI {#tier-2-filter-ui}

### `AsFilterField`

Single column's filter row inside the filter dialog or active-filters bar. Since 0.1.168 it is rebuilt when the app's UI locale changes, so its value pickers (dictionary, distinct values) ask in the new locale, through the table's `clientFactory`.

### `AsResidualFilter`

Since 0.1.140. One [custom filter condition](/tables/filtering#custom-filter-conditions) as a chip: label, the condition in words (`formatFilterExpr` with column labels), and a remove button. Props: `expr: FilterExpr`, `index: number` (its position in `state.residualFilters`). Rendered by `<AsFilters>`; override via `controls.residualFilter`. Subpath: `@atscript/vue-table/as-residual-filter`.

### `AsFilterInput`

Input control for one condition — switches between text / number / date / date-time / boolean / ref based on the column's filter kind. Props: `column: ColumnDef`, `condition: FilterCondition`, `filterType: ColumnFilterType`; emits `update:condition`.

`filterType` may be `"datetime"` (since 0.1.148 — a timestamp or ISO date-time column, see [Date and time filters](/tables/filtering#date-and-time-filters)). A custom `controls.filterInput` with an exhaustive `switch` must handle it; falling through to a text input keeps working, because the query encoder accepts typed day, minute and ISO strings. The default input renders a number box that stays empty (never `0`) when cleared, a native date input — plus a clock toggle (`as-filter-input-time-toggle`, `aria-label="Pick a time"`) on date-time columns that switches to `datetime-local` — and a pill (`as-filter-input-token`) for a relative or epoch value.

## Tier 2 — Headers & rows {#tier-2-headers-rows}

### `AsTableHeaderCell`

Default header cell — label, sort indicator, resize handle, column menu trigger.

### `AsColumnMenu`

Dropdown menu shown on header click — sort, filter, hide, reset width. Configurable via `ColumnMenuConfig`.

### `AsRowActions`

Per-row actions cell — single button or `…` dropdown. Actions the row disabled with a reason render `aria-disabled` with the reason (see [Disabled with a reason](/tables/actions#disabled-with-a-reason)).

## Composables — table root {#composables-table-root}

### `useTable(url, opts?)`

Main entry point. Resolves table metadata, builds the `TableDef`, wires presets/drafts/selection, and returns the reactive state. During a server render it loads no metadata (the state stays `loadingMetadata`, its context `client` is built without asking `/meta`); the browser loads it after hydration.

```typescript
function useTable(url: string, opts?: UseTableOptions): ReactiveTableState;
```

**`UseTableOptions`** (key fields):

```typescript
interface UseTableOptions {
  limit?: number;
  rowValueFn?: (row: Record<string, unknown>) => unknown;
  selectionPersistence?: "clear" | "trim" | "persist";
  filterFields?: Ref<string[]>;
  columnNames?: Ref<string[]>;
  columnWidths?: Ref<ColumnWidthsMap>;
  sorters?: Ref<SortControl[]>;
  selectedRows?: Ref<unknown[]>;
  /** Live since 0.1.148: a ref or getter; a change re-queries on page 1 (structural compare). Plain values still work. */
  forceFilters?: MaybeRefOrGetter<FilterExpr | undefined>;
  /** Live since 0.1.148; a change re-queries and keeps the page. */
  forceSorters?: MaybeRefOrGetter<SortControl[] | undefined>;
  /** IANA zone dates are read in (date filters, "today"). Default: the cell locale's zone, else the browser's. Since 0.1.148. */
  timeZone?: MaybeRefOrGetter<string | undefined>;
  /** First day of the week for `week` filters, `1` Monday … `7` Sunday. Default: from the cell locale's language, else Monday. Since 0.1.148. */
  weekStart?: MaybeRefOrGetter<number | undefined>;
  /** Suppress user sorters while searching (preserve relevance). `boolean` = configured default; `Ref<boolean>` = external model whose initial value is the default. Default `false`. */
  ignoreSortersWhenSearched?: boolean | Ref<boolean>;
  /** Leaf paths always added to `$select`, regardless of visible columns — see [Custom Cells](/tables/custom-cells). */
  alwaysSelected?: MaybeRefOrGetter<string[] | undefined>;
  queryFn?: QueryFn;
  queryOnMount?: boolean;
  /** When true, all triggers (query/queryNext/loadRange) early-return. Pass a getter (or a ref) to keep it reactive — the held-back query runs once when it flips back to `false` (since 0.1.133). */
  blockQuery?: boolean | (() => boolean);
  blockSize?: number;
  dragReleaseDebounceMs?: number;
  clientFactory?: ClientFactory;
  /** `/meta` revalidation key (default: the URL). The route template of a parametric mount, e.g. `"/api/db/ticket-issue/:key"`. Setup-only. Since 0.1.153 — see [Parametric mounts](/api/ui#parametric-mounts-metakey). */
  metaKey?: string;
  controls?: TAsTableControls;
  types?: TAsCellTypeComponents;
  components?: Record<string, Component>;
  formTypes?: TAsTypeComponents;
  formComponents?: Record<string, Component>;
  provideContext?: boolean;
  refreshOnAction?: () => boolean;
  onActionResolved?: (action, ids, result, event?) => void;
  urlQueryReady?: Ref<boolean>;
  onUrlQueryChange?: (urlString: string) => void;
  urlQuerySync?: UrlQuerySync;
  /** Each left-out piece of a restored URL's filter (since 0.1.140: only those not carried as residual conditions). Omitted → dev-mode `console.warn`. Since 0.1.139. */
  onUnsupportedFilter?: (issue: UnsupportedFilter) => void;
  /** What an apply left out because it names fields the caller cannot use. Omitted → dev-mode `console.warn`. Since 0.1.141. */
  onFieldsDropped?: (report: DroppedFieldsReport) => void;
  preset?: PresetConfig;
}
```

### `clearTableCache()`

Drops the shared `/meta` cache (alias of `resetMetaCache` from `@atscript/ui`). For login / logout / role changes prefer `setMetaCacheIdentity` — see the [meta cache reference](/api/ui#meta-cache).

## Composables — state contracts {#composables-state-contracts}

### `useTableContext()` / `useTableContextOptional()`

Inject the context provided by `AsTableRoot` (or `provideTableContext`).

```typescript
interface TableContext {
  state: ReactiveTableState;
  client: ClientLike; // `Client` before 0.1.190
  locale?: string; // since 0.1.165 — the UI locale `client` asks in; what it serves belongs to it
  controls: TAsTableControls;
  types?: TAsCellTypeComponents;
  components?: Record<string, Component>;
  formTypes?: TAsTypeComponents;
  formComponents?: Record<string, Component>;
}

function useTableContext(): TableContext;
function useTableContextOptional(): TableContext | undefined;
```

### `createTableState(opts)`

Lower-level factory used by `useTable`. Returns `{ state, internals }`. Reach for this when building a custom root (e.g. a multi-table dashboard).

```typescript
function createTableState(opts: CreateTableStateOptions): {
  state: ReactiveTableState;
  internals: TableStateInternals;
};
```

`opts.locale` (since 0.1.208) — the UI locale `opts.client` asks the server
in (`useTable` passes its own; pass the context's `locale` too). An action
form's served texts are merged into the app's while the app shows it.

`opts.clientFactory` (since 0.1.207) — the factory the dictionaries' clients
are built with, `state.clientFactory`: [`valueText`](#value-texts) reads the
codes' texts through it, and the filter pickers build theirs with it
(default: the app-wide one). Call it in a component's `setup`: the state takes
the cell locale from there — the language of `cellText`, and the default of
`timeZone` and `weekStart`.

### `createStaticTableState(opts)`

Builds a `ReactiveTableState` for static / in-memory data (no server, no `/meta`). Useful for stubs, demos, and unit tests. `<AsTableRoot :rows>` uses it for [local mode](/tables/query-function#path-c-local-rows).

```typescript
function createStaticTableState(opts: CreateStaticTableStateOptions): {
  state: ReactiveTableState;
  internals: TableStateInternals;
};

interface CreateStaticTableStateOptions {
  /** The rows. A getter or ref keeps it reactive — each local fetch re-reads it. Since 0.1.134. */
  rows: MaybeRefOrGetter<Record<string, unknown>[]>;
  columns: ColumnDef[];
  searchPaths?: string[];
  selection?: TableSelectionOptions;
  limit?: number;
  /** Sort in memory from the active sorters. Default `true`. Since 0.1.134. */
  localSort?: boolean;
  /** Client-owned columns merged into `columns`. Since 0.1.134. */
  displayColumns?: readonly DisplayColumnDef[];
  /** External refs from `defineModel`. Since 0.1.134. */
  model?: TableModelRefs;
  queryOnMount?: boolean;
  actions?: TableActionsOptions;
  /** The factory `valueText` reads the codes' dictionary texts with. Since 0.1.207. */
  clientFactory?: ClientFactory;
  /** The zone dates are shown and filtered in. Default: the cell locale's. Since 0.1.207. */
  timeZone?: MaybeRefOrGetter<string | undefined>;
}
```

Since 0.1.207 a static table takes its zone and week start from the cell
locale like any other — before, its date chips and date inputs used the
browser's zone while its cells used the cell locale's.

### `provideTableContext(ctx)`

Provide a `TableContext` to the subtree. Exported since 0.1.134 so a custom root can build any state — including `createStaticTableState` — and hand it to `<AsTable>` / `<AsWindowTable>`. Advanced: `<AsTableRoot>` already covers both the fetching and the local case. The texts and the pickers read through the state's factory, `state.clientFactory` — pass yours to `createTableState` / `createStaticTableState`.

```typescript
function provideTableContext(ctx: TableContext): void;
```

## Composables — features {#composables-features}

### `useTableSelection(state, opts?)`

Wires the selection persistence policy onto an existing `state`. Called automatically by `useTable`; expose it for `createStaticTableState` consumers.

```typescript
type SelectionPersistence = "clear" | "trim" | "persist";

function useTableSelection(state: ReactiveTableState, opts?: { mode?: SelectionPersistence }): void;
```

### `useTableRenderer(opts)`

_Since 0.1.208._ Wires a custom renderer inside `<AsTableRoot>` the way `<AsTable>` and `<AsWindowTable>` are wired: pushes the selection mode into `state.selectMode` ("Select all N matching" needs it; a switch to `"none"` clears the selection, leaving `"multi"` ends a query selection), the row delete into `state.rowDelete` and the selectability hook into `state.rowSelectable`, and adds the synthesised row-actions column — asking for each row's `$actions` (`state.includeActions`) while it is shown. Returns the columns to render.

**One renderer per state**: on unmount it gives back what it set (`selectMode`, `rowDelete`, `rowSelectable`, `includeActions`, `navMode`), so a renderer swapped for another starts clean.

**A paginated renderer** renders `state.renderedResults` (the page in the order shown, a local sort applied) and hands `setActive` / `toggleRow` the position there — `getActiveRow()` reads the same list. **A windowed renderer** passes `window: true`: `state.navMode` becomes `"window"`, so the active row, keyboard paging and the loaded rows read the window cache by absolute index (`setActive(absIndex)`, `dataAt`, `loadRange`). Either way, a header checkbox without its own rows calls `state.selectAllState()` / `state.toggleAll()`: the loaded rows, with the index the `rowSelectable` predicate sees, counted once per load.

```typescript
interface UseTableRendererOptions {
  select: () => SelectionMode;
  /** "first" | "last" | "merge-select" (only while `select` is "none") | false (default). */
  rowActionsColumn?: () => RowActionsColumnPlacement | false | undefined;
  rowDelete?: () => boolean | RowDeleteOpt | undefined;
  rowSelectable?: () => RowSelectableHook | undefined;
  /** Default: `state.columns`. */
  columns?: () => ColumnDef[] | undefined;
  /** A windowed renderer: `state.navMode` becomes `"window"`. */
  window?: boolean;
}

function useTableRenderer(opts: UseTableRendererOptions): ComputedRef<ColumnDef[]>;
```

The row-actions column has `path` `ROW_ACTIONS_PATH` and cell `type` `ROW_ACTIONS_TYPE` (both `"__actions"`, exported): render [`resolveRowActions(state, row)`](#utilities) in it and run them with [`state.actions.trigger`](#tableactionsstate).

```vue
<script setup lang="ts">
import { ROW_ACTIONS_PATH, useTableContext, useTableRenderer } from "@atscript/vue-table";
import MyRowActions from "./MyRowActions.vue";

const { state } = useTableContext();
const columns = useTableRenderer({ select: () => "multi", rowActionsColumn: () => "last" });
</script>

<template>
  <table>
    <tr v-for="(row, i) in state.renderedResults.value" :key="String(row.id)">
      <td v-for="col in columns" :key="col.path" v-bind="state.cellBindings(row, col, i)">
        <MyRowActions v-if="col.path === ROW_ACTIONS_PATH" :row="row" />
        <template v-else>{{ state.cellText(row, col) }}</template>
      </td>
    </tr>
  </table>
</template>
```

To render the cells with the table's components instead of text, use
[`resolveCellComponent`](#resolvecellcomponent-column-ctx)`(col, useTableContext())`.

### `useTableNavBridge()`

Returns the keyboard nav bridge for binding external inputs (custom search box, command palette).

```typescript
function useTableNavBridge(): TableNavBridge;

interface TableNavBridge {
  onKeydown: (event: KeyboardEvent, opts?: NavKeyOptions) => void;
  activeIndex: Ref<number>;
  setActive: (absIndex: number) => void;
  clearActive: () => void;
}
```

### `useTableFilter(column, state)`

The editing model of one column's filter: a cancel-safe draft of
`state.filters[column.path]`. The stock filter dialog and its conditions tab
edit it (since 0.1.208); a custom filter dialog uses the same one.

```typescript
function useTableFilter(
  column: MaybeRefOrGetter<ColumnDef | null | undefined>, // a getter or ref: one dialog, every column
  state: ReactiveTableState,
): TableFilterModel;

interface TableFilterModel {
  filterType: ComputedRef<ColumnFilterType | undefined>;
  availableConditions: ComputedRef<readonly FilterConditionType[]>; // columnFilterConditions
  defaultCondition: ComputedRef<FilterConditionType>; // a new row's
  /** The quick temporal filters (relative tokens) of a date / date-time column, worded in the table's texts; `[]` otherwise. */
  shortcuts: ComputedRef<TemporalShortcut[]>;
  /** The column's value picker (`state.valuePickers.mode`), `undefined` without one. */
  pickerMode: ComputedRef<ValuePickerMode | undefined>;
  /** The picked values — the plain `eq` conditions — while the column has a picker; `[]` otherwise (a picker declined meanwhile turns them into `conditions`). */
  picked: Ref<FilterCondition[]>;
  /** The typed conditions, never empty: a blank row of `defaultCondition` stands in. */
  conditions: Ref<FilterCondition[]>;
  filledCount: ComputedRef<number>; // filled `conditions`
  addCondition(): void;
  removeCondition(index: number): void; // the last one leaves a blank row
  updateCondition(index: number, update: Partial<FilterCondition>): void;
  applyShortcut(shortcut: TemporalShortcut): void; // replaces `conditions`
  /** Seed the draft from the applied filter — done at call and whenever `column` changes; call it to discard the edits. */
  reset(): void;
  /** Empty the draft (the applied filter stays). */
  clear(): void;
  /** Write `picked` and the filled `conditions` to the column; nothing filled removes its filter. */
  apply(): void;
}
```

Takes `state` rather than injecting it; call it in `setup` (it watches
`column`). The shortcuts are worded with the table's UI texts: provide the app's locale
above the table ([Installation](/guide/installation)).

### `useValueHelpTable(info, opts?)`

_Since 0.1.208._ The picker table over a binding's dictionary — the one the
stock filter field's dropdown, the filter dialog's value-help tab and a form
field's picker dialog list — for a custom filter or picker. Call it in `setup`,
inside the table whose column it serves.

```typescript
function useValueHelpTable(
  info: ValueHelpInfo,
  opts?: UseValueHelpTableOptions,
): {
  state: ReactiveTableState; // the inner table over `info.url`
  source: ValueHelpSource | undefined; // `undefined` during a server render
  columns: ComputedRef<ColumnDef[]>; // what it lists (valueHelpColumns)
  resolve(): Promise<ResolvedValueHelp | null>;
  open(): Promise<ResolvedValueHelp | null>;
  search(text: string): Promise<void>; // a dropdown's search, into `state.results`
};

interface UseValueHelpTableOptions {
  /** The picker's scope, read live. Default: the binding's own (`info.filter`, `info.pinned`). */
  scope?: () => Pick<ValueHelpInfo, "filter" | "pinned">;
  /** Default: the factory of the table around the picker (`state.clientFactory`). */
  clientFactory?: ClientFactory;
  limit?: number;
  provideContext?: boolean; // default true: the inner table is the context of its subtree
  selectionPersistence?: SelectionPersistence;
  selectedRows?: Ref<unknown[]>; // the picked values (row value: `info.targetField`)
}
```

The inner table's rows are valued by `info.targetField`, every query ANDs the
scope's `filter`, selects what every value-help read selects
(`valueHelpSelect`) and fills the texts of the dictionary's codes. It does not
query by itself: `await open()` (resolves the binding, waits for the inner
table's definition, clamps its columns to `columns`), then `state.query()`. A
dropdown calls `search(text)` instead: the first `limit` rows matching `text`
(the value-help search, in the scope) land in `state.results` — the latest
search wins, also over a first page still in flight — with `state.querying` and `state.queryError` following it. A 4xx from the
dictionary declines its picker in the table around
([`state.valuePickers.decline`](#value-pickers)): `open()` and `resolve()`
give `null`.

```ts
const dictionary = useValueHelpTable(column.valueHelpInfo!, { limit: 10, provideContext: false });
async function onOpen() {
  if (await dictionary.open()) dictionary.state.query();
}
const onType = (text: string) => dictionary.search(text); // debounce it
```

### `useDistinctPicker(column, opts?)`

_Since 0.1.208._ A dropdown over a column's distinct values
(`@ui.valueHelp.distinct`) — the stock filter field's — for a custom filter.
Call it in `setup`, inside the table whose column it serves.

```typescript
function useDistinctPicker(
  column: ColumnDef,
  opts?: { limit?: number }, // default 100
): {
  results: ShallowRef<Record<string, unknown>[]>; // `__value` (the value) and `__label` (its text)
  more: Ref<boolean>; // more values follow — the filter dialog pages them
  querying: Ref<boolean>;
  queryError: ShallowRef<Error | null>;
  search(text: string): Promise<void>;
};
```

`search(text)` puts the first `limit` values matching `text` into `results`
(a text prefix, case-insensitive; a number exactly), with `querying` and
`queryError` following it — the latest search wins, as in
[`useValueHelpTable`](#usevaluehelptable-info-opts). It reads through
[`state.valuePickers.distinctPager(column)`](#value-pickers), in the table's
`forceFilters`, so an unsearched first page of 100 is the one the filter
dialog lists, and a repeated one is
[reused](/api/ui#createdistinctpager-column-opts) — search on every open:

```ts
const picker = useDistinctPicker(column);
// on every open, and as the user types (debounce it): the text in the box, "" at first
const onSearch = (text: string) => picker.search(text);
```

### `useConditionFormat(state, opts?)`

_Since 0.1.208._ The words of filter chips, as the stock filter field and
filter dialog write them, with the table's text options
(`state.textOptions`): `Last 7 days`, `on Oct 5, 2026` on date columns, the
operator symbols elsewhere, and a code with its text as the cells show it
(the query keeps the code).

```typescript
function useConditionFormat(
  state: ReactiveTableState,
  opts?: { draft?: boolean },
): {
  /** One condition on `column` as a chip label. */
  formatCondition(column: ColumnDef | null | undefined, cond: FilterCondition): string;
  /** One value of the field at `path`; `undefined` for a field the table does not have. */
  formatValue(path: string, value: unknown): string | undefined;
  /** The label of the field at `path`; `undefined` for a field the table does not have. */
  labelOf(path: string): string | undefined;
};
```

`draft: true` words the chips of conditions still being edited, as the stock
filter dialog does: they use only the texts already known (a value picked
from a list, a code the table shows), so typing a code asks the dictionary
nothing. The functions read reactive sources: call them in a `computed` or a
template.

### `useTableSearch()`

Search-term composable — reads/writes `state.searchTerm`, applies debouncing.

### `useTableActions()`

Returns `state.actions` (the full `TableActionsState`) from the closest `<AsTableRoot>` ancestor. Throws when called outside the provider tree.

```typescript
function useTableActions(): TableActionsState;
```

### `useTableUrlQuery(route, router, opts?)`

Bridge `<AsTableRoot v-model:url-query>` to a router. Since 0.1.148 it takes **structural** route and router types — `TableUrlQueryRoute` (`{ query }`) and `TableUrlQueryRouter` (`{ replace(to), push?(to) }`) — so `@atscript/vue-table` imports nothing from `vue-router`: `useRoute()` / `useRouter()` type-check as they are, with or without typed-route augmentation, and a plain fake works in tests.

**Scope (since 0.1.133): the bridge owns only the keys it serializes.** It used
to replace `route.query` wholesale; now every write merges into the current
query. A key is table-owned iff the URL parser consumes it
(`urlQueryConsumesKey(key)` from `@atscript/ui-table`: the `$sort` / `$search` /
`$relevance` / `$skip` controls and operator-bearing filter keys) or the bridge
wrote it before; owned keys are replaced or removed, every other key is left
untouched, in place. Read and write agree: a key the parser ignores is never
deleted.

Without a `prefix` the bridge cannot tell a plain `field=value` filter from a
page-owned flag of the same shape: the table reads every unprefixed key, so a
host key that is also a column path (`?team=…` on a table with a `team` column)
becomes a user filter. Pass `preserveKeys` to fence such host keys off, or
`prefix` to namespace the table (which changes its URLs) — and `prefix` when a
route carries two tables.

```typescript
interface TableUrlQueryRoute {
  readonly query: UrlQueryRecordInput; // vue-router's LocationQuery fits
}
interface TableUrlQueryRouter {
  replace(to: { query: UrlQueryRecord }): unknown;
  push?(to: { query: UrlQueryRecord }): unknown; // required only for mode "push" (throws at setup if missing)
}

interface UseTableUrlQueryOptions {
  /** `"replace"` (default) or `"push"`. */
  mode?: "replace" | "push";
  /**
   * Namespace for this table's query keys (since 0.1.133). With
   * `prefix: "t1"` every key the bridge writes becomes `t1.<key>`
   * (`t1.$skip`, `t1.status`, `t1.total>100`), and only keys under that
   * prefix are read back or removed — keys with no prefix, or another
   * table's prefix, are foreign and preserved untouched.
   */
  prefix?: string;
  /**
   * Host keys (wire form) the table never reads, writes or removes, even when
   * a column has the same name — a list or a predicate. Since 0.1.148.
   */
  preserveKeys?: readonly string[] | ((key: string) => boolean);
}

function useTableUrlQuery(
  route: TableUrlQueryRoute,
  router: TableUrlQueryRouter,
  opts?: UseTableUrlQueryOptions,
): WritableComputedRef<string>;
```

**`preserveKeys`** (since 0.1.148) keeps a host key that is also a column path out of the table's filters. See [A host key that is also a column](/tables/url-state#a-host-key-that-is-also-a-column).

```vue
<script setup>
import { useRoute, useRouter } from "vue-router";
import { useTableUrlQuery } from "@atscript/vue-table";
const urlQuery = useTableUrlQuery(useRoute(), useRouter());
// A `?status=` the page owns, beside a `status` column:
// const urlQuery = useTableUrlQuery(useRoute(), useRouter(), { preserveKeys: ["status"] });
// Two tables on one route:
// const left = useTableUrlQuery(useRoute(), useRouter(), { prefix: "a" });
// const right = useTableUrlQuery(useRoute(), useRouter(), { prefix: "b" });
</script>
<template>
  <AsTableRoot v-model:url-query="urlQuery" url="/db/products" />
</template>
```

For links, use `stateToUrlQueryRecord` from `@atscript/ui-table` ([API](/api/ui-table#url-query-records), [Building links](/tables/url-state#building-links)).

### `useTableExport(ctx?)`

Export the table's data as it is queried right now — same filters, sorters, search and visible column order, paged over every matching row. Since 0.1.134. Full guide: [Export](/tables/export).

```typescript
function useTableExport(ctx?: TableContext): {
  /** Rejects when a run is already in flight — one handle runs one export. */
  exportRows: (opts?: ExportRowsOptions) => Promise<ExportResult>;
  /** `true` while a run is in flight (derived from `progress`). */
  exporting: ComputedRef<boolean>;
  /** Progress of the in-flight run, `null` while idle. */
  progress: Ref<{ done: number; total?: number } | null>;
};

interface ExportRowsOptions {
  /**
   * `"visible"` (default) — the visible columns minus the client-owned ones,
   * unless a `formatters` entry fills them — or an explicit list of column
   * paths, in export order.
   */
  columns?: "visible" | string[];
  /** `"csv"` (default) → `{ csv, filename }`; `"rows"` → `{ rows }`. */
  format?: "csv" | "rows";
  /** Rows per request. Default 500. */
  pageSize?: number;
  /** Aborts between pages; the promise rejects with an `AbortError`. */
  signal?: AbortSignal;
  onProgress?: (done: number, total?: number) => void;
  /** Global cell formatter; `undefined` falls through to the default. */
  formatCell?: ExportCellFormatter;
  /** Per-column formatters keyed by column path. Win over `formatCell`. */
  formatters?: Record<string, ExportCellFormatter>;
  /** `.csv` appended when missing. Default `"export.csv"`. */
  filename?: string;
  /** CSV writer settings — `bom`, `escapeFormulas`, `delimiter`. Ignored by `format: "rows"`. */
  csv?: CsvOptions;
  maxRows?: number;
}

type ExportResult =
  | {
      format: "csv";
      csv: string;
      filename: string;
      columns: string[];
      columnPaths: string[];
      rowCount: number;
      total?: number;
    }
  | {
      format: "rows";
      rows: ExportScalar[][];
      columns: string[];
      columnPaths: string[];
      rowCount: number;
      total?: number;
    };
```

The query is built by `state.buildQuery()` and run through `state.fetchPage()`, so a custom `:query-fn` is honoured. The primary key(s) are appended to `$sort` as a tiebreaker so paging can neither skip nor duplicate rows; `$actions` is never requested; client-owned display columns are stripped from `$select`. Since 0.1.207 each page's dictionary texts are loaded (`state.loadValueTexts`) before its rows are written, so a code exports with its text.

### `downloadExport(result)`

Hand a finished CSV export to the browser as a file download. Returns `false` without doing anything when there is no DOM (SSR / worker), so it is safe to call unguarded. Throws on a `format: "rows"` result. Since 0.1.134.

```typescript
function downloadExport(result: ExportResult): boolean;
```

### `useTableComponent(key, fallback)`

Resolve a single chrome skin-slot from the injected `controls` map, falling back to the supplied component when the consumer left that entry unset. `key` is one of the `TAsTableControls` keys (`headerCell`, `columnMenu`, `filterDialog`, etc.) — this is for chrome, not cell-type dispatch.

```typescript
function useTableComponent<K extends keyof TAsTableControls>(
  key: K,
  fallback: Component,
): Component;
```

### `resolveCellComponent(column, ctx?)`

_Since 0.1.208._ The component that renders `column`'s cells in the table of
`ctx` (`useTableContext()`), as the stock renderers resolve it: the order of
[`resolveComponent`](/api/ui#misc-utilities), `AsTableCellValue` when it
finds none; the row-actions column (`ROW_ACTIONS_TYPE`) takes
`controls.rowActions`, else `ctx.types.__actions`, else `AsRowActions`.

```typescript
function resolveCellComponent(
  column: ColumnDef,
  ctx?: Pick<TableContext, "types" | "components" | "controls">,
): Component;
```

### `provideCellLocale(source)` / `useCellLocale()`

Locale source for date / number cells. The provider takes a `MaybeRefOrGetter` so apps can wire it to `useAppPrefs` or to a global store without re-providing. The consumer side returns computed `locale` (falls back to `navigator.language`, then `"en-US"`) and `timezone` (`undefined` lets `Intl` pick the browser TZ).

```typescript
interface CellLocale {
  language?: string;
  timezone?: string;
}

function provideCellLocale(source: MaybeRefOrGetter<CellLocale | undefined>): void;
function useCellLocale(): {
  locale: ComputedRef<string>;
  timezone: ComputedRef<string | undefined>;
};
```

Since 0.1.148 the cell locale's `timezone` is also the zone the table's **date filters** read ("today", which instant a day means), so cells, filter inputs, chips and queries agree — since 0.1.207 in every table, a local-mode `<AsTableRoot :rows>` too. `<AsTableRoot :time-zone>` overrides it for the table and re-provides it to the subtree.

## Composables — presets {#composables-presets}

### `usePresets(options)`

Manages preset rows, userConf, capabilities, and the apply/save plumbing. `useTable` instantiates this internally when `preset` is configured; expose it for advanced consumers.

```typescript
interface UsePresetsOptions {
  url: string;
  /** Defaults to `inject(AS_PRESETS_APP)`. */
  app?: string;
  tableKey: string;
  clientFactory?: ClientFactory;
  systemPresets?: SystemPresetInput[];
  /** Auto-load on setup. Default `true`. */
  autoLoad?: boolean;
}

interface UsePresetsReturn {
  presets: ShallowRef<AsPresetEntryRow[]>;
  presetsById: ComputedRef<Map<string, AsPresetEntryRow>>;
  userConf: ShallowRef<AsPresetEntryRow | null>;
  /** `userConf.favPresetIds` (since 0.1.208). */
  favoriteIds: ComputedRef<ReadonlySet<string>>;
  /** `userConf.defaultPresetId` as stored, or `null` (since 0.1.208). */
  defaultId: ComputedRef<string | null>;
  capabilities: Ref<PresetCapabilities | null>;
  systemPresets: ComputedRef<SystemPreset[]>;
  systemPresetsById: ComputedRef<Map<string, SystemPreset>>;
  /** False when the initial load returned 401/403/404 — UI hides itself. */
  available: ComputedRef<boolean>;
  /** Preset rows loading. Capabilities never hold it (since 0.1.153); a load served from the session cache never sets it. */
  loading: Ref<boolean>;
  /** Last failure. Since 0.1.133 the mutators write here as well as rethrowing. */
  error: Ref<unknown>;
  currentUser: ComputedRef<string | null>;
  activePresetId: Ref<string | null>;
  activePreset: ComputedRef<ActivePresetView | null>;
  isOwned(id: string): boolean;
  reload(): Promise<void>;
  batch<T>(fn: () => Promise<T>): Promise<T>;
  savePreset(snapshot: PresetSnapshot): Promise<void>;
  savePresetAs(
    label: string,
    snapshot: PresetSnapshot,
    opts?: { public?: boolean },
  ): Promise<string>;
  renamePreset(id: string, label: string): Promise<void>;
  deletePreset(id: string): Promise<void>;
  togglePublic(id: string): Promise<void>;
  setDefault(id: string | null): Promise<void>;
  toggleFav(id: string): Promise<void>;
  setFavorites(ids: string[]): Promise<void>;
}
```

Once the app calls `setMetaCacheIdentity()`, loads and writes go through the [presets session cache](/tables/presets#session-cache) (since 0.1.153): a re-mount applies cached rows synchronously, and a write refreshes every other mounted `usePresets` on the same `(url, app, tableKey)`, in this tab and others.

Since 0.1.168 the presets client asks in the app's UI locale (`useAsTexts().locale()` at setup, like the table): its error and preflight messages come back in that language.

Every mutator rethrows on failure; `error` here is the **load** channel only.
Mutation failures are recorded on the wired `state.preset.lastError`
(since 0.1.133), so a UI that only needs to render the failure can watch that
ref instead of wrapping each call.

`apply` is not on `usePresets` — it lives on the wired `state.preset` surface (`PresetSurface`) and accepts a system id (`sys:*`), a stored row id, or a raw `PresetSnapshot`. Bypassing it and writing the underlying model arrays directly works too — the root watcher reacts either way.

### `useAppPrefs(options)`

Manages the `appConf` row (app-wide user prefs: appearance, density, locale). Calls with the same `(app, url)` share a single underlying instance — duplicate widgets make one `/query?type=appConf` request total. Cross-tab sync rides BroadcastChannel; in-window sync rides a `useEventBus`. Since 0.1.168 each request asks in its app's UI locale of the moment — the `provideAsLocale` of the first caller below one (else `setUiLocale`'s) — so error and preflight messages come back translated.

```typescript
interface UseAppPrefsOptions {
  /** App namespace; defaults to `inject(AS_PRESETS_APP)`. */
  app?: string;
  /** Presets controller URL, e.g. `"/db/_presets"`. */
  url: string;
  clientFactory?: ClientFactory;
  /** Auto-load on setup. Default `true`. */
  autoLoad?: boolean;
  /** Cache most recent prefs in `localStorage` keyed by app. Default `true`. */
  cache?: boolean;
}

interface UseAppPrefsReturn {
  /** Reactive prefs. Always non-null; defaults to `{}` until first load resolves. */
  prefs: WritableComputedRef<AppConfData>;
  loading: Ref<boolean>;
  /** Last error, or `null`. Unavailable responses flip `available` instead. */
  error: Ref<unknown>;
  /** False on 401/403/404 from initial load — hide pref-bound controls. */
  available: ComputedRef<boolean>;
  reload(): Promise<void>;
  /** Optimistic shallow-merge save; rolls back on error. */
  save(patch: Partial<AppConfData>): Promise<void>;
  reset(): void;
}
```

### `useLocalDraft(options)`

localStorage overlay manager for table preset drafts. One overlay per `(app, scope, tableKey)`; switching presets clears it (the caller decides when to call `clear()`).

```typescript
interface UseLocalDraftOptions {
  app: string;
  tableKey: string;
  enabled: Ref<boolean> | boolean;
  availableAspects: readonly PresetAspect[];
  /**
   * Identity the draft is keyed under (since 0.1.133) — pass the signed-in
   * user's id so a shared browser never restores the previous user's draft.
   * Reactive: when it changes, reads and writes move to the new key and the
   * old scope's draft is neither read nor overwritten. Omitted (or
   * `undefined`) keeps the pre-0.1.133 unscoped key.
   */
  scope?: MaybeRefOrGetter<string | undefined>;
  debounceMs?: number;
  storage?: StorageLike | null;
}

interface UseLocalDraftReturn {
  /** Layer the persisted draft (if any) on top of `applied`. */
  hydrate(applied: PresetSnapshot): PresetSnapshot;
  /**
   * Wire a debounced watcher that mirrors persisted aspects to localStorage.
   * Returns the unwatch handle.
   */
  watchAndPersist(
    currentSnapshot: () => PresetSnapshot,
    activePresetSnapshot: () => PresetSnapshot,
  ): () => void;
  clear(): void;
  readDraft(): PresetDraft | null;
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
```

### `injectPresetsApp(override?)` / `AS_PRESETS_APP`

```typescript
const AS_PRESETS_APP: InjectionKey<string>;
function injectPresetsApp(override?: string): string;
```

`AS_PRESETS_APP` lets a parent component declare the active "app" id (multi-app deployments). `injectPresetsApp(override)` returns the override when provided, else falls back to the injected value or `'default'`.

## Factories

### `createDefaultControls()`

Returns a fresh `TAsTableControls` map pre-filled with the eight always-on Tier-2 defaults: `headerCell`, `columnMenu`, `filterInput`, `filterDialog`, `filterField`, `residualFilter` (since 0.1.140), `configDialog`, `confirmDialog`. The other six slots are intentionally **not** seeded: `rowActions` already falls back to the `types` map's `__actions` entry and then the built-in `AsRowActions` (set `controls.rowActions` only to override explicitly — it wins over the `types` entry); `fieldsSelector`, `sortersConfig`, and `filterValueHelp` default to internal (unexported) components resolved at their mount sites; `presetDialog` is lazy-mounted on first open; and `actionFormDialog` is lazy-loaded so it only pulls in `@atscript/vue-form` when an `@InputForm` action is detected.

You rarely need this helper for `:controls` — every dispatch site falls back to its built-in internally, and passing defaults wholesale statically bundles (and eager-mounts) the lazy dialogs. Pass only the entries you replace:

```typescript
function createDefaultControls(): TAsTableControls;

const controls = {
  filterDialog: MyFilterDialog,
};
```

### `createDefaultCellTypes()`

Returns a pre-built `TAsCellTypeComponents` map with `AsTableCellValue` for every built-in type.

```typescript
function createDefaultCellTypes(): TAsCellTypeComponents;
```

## Types

### `TAsTableControls`

Skin-slot override map for table chrome. Set any subset — unset slots fall back to defaults.

```typescript
interface TAsTableControls {
  headerCell?: Component;
  columnMenu?: Component;
  rowActions?: Component;
  filterInput?: Component;
  filterDialog?: Component;
  filterField?: Component;
  filterValueHelp?: Component;
  /** One residual-condition chip in `<AsFilters>` (props `expr`, `index`). Since 0.1.140. */
  residualFilter?: Component;
  configDialog?: Component;
  fieldsSelector?: Component;
  sortersConfig?: Component;
  confirmDialog?: Component;
  actionFormDialog?: Component;
  presetDialog?: Component;
}
```

### `TAsCellTypeComponents`

```typescript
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
  __actions?: Component;
} & Record<string, Component>;
```

### `ReactiveTableState`

The full reactive state object (the `ReactiveTableState` type exported by `@atscript/vue-table`); the main slots are:

- **Metadata**: `tableDef`, `loadingMetadata`, `metadataError`.
- **Columns**: `columns`, `allColumns`, `columnNames`, `columnWidths`.
- **Forced scope** (since 0.1.148): `forceFilters` (`ComputedRef<FilterExpr | undefined>`) and `forceSorters` (`ComputedRef<SortControl[]>`) — the live app-authored scope, for chrome such as a "scoped to …" badge — and `timeZone` (`ComputedRef<string | undefined>`; `undefined` = the browser's) — the zone dates are read in: the `timeZone` option, else the cell locale's (in every table since 0.1.207). Cells, chips and date inputs all read it.
- **Filters / sorters / search**: `filters`, `filterFields`, `residualFilters` (`ShallowRef<FilterExpr[]>`, since 0.1.140 — AND-ed conditions field filters cannot hold; `setResidualFilters(exprs)`, `removeResidualFilter(index)`, cleared by `resetFilters()`; see [Custom filter conditions](/tables/filtering#custom-filter-conditions)), `sorters`, `searchTerm`, `ignoreSortersWhenSearched` (`Ref<boolean>` — suppress user sorters while searching; see [Sorting](/tables/sorting#search-relevance-sort-suppression)).
- **Results**: `results`, `renderedResults` (since 0.1.208 — `results` in the order a paginated renderer shows them, `applyLocalSort` applied; `getActiveRow()` reads it), `windowCache`, `windowLoading`, `topIndex`, `viewportRowCount`, `totalCount`, `loadedCount`, `resultsStart`.
- **Pagination**: `pagination`.
- **Selection**: `selectedRows`, `selectedCount`, `rowValueFn`, `isPkSelected`; since 0.1.133 `rowSelectable` (renderer-pushed hook ref), `isRowSelectable(row, index)`, `selectableRows(rows)`, `selectableCount(rows)`, `selectAll(rows, indexOf?)` — pre-selected ineligible pks survive select-all and the header tri-state counts eligible rows only; since 0.1.142 `deselectAll(rows)`, `toggleAll(rows)` (the header's action) and `clearSelection()`; since 0.1.208 `selectAllState(rows?, indexOf?)` (the header's `"none" | "some" | "all"` over the rows `toggleAll` acts on, with the same `indexOf`: eligible rows only, never `"none"` in a query selection; both default to the loaded rows — the window cache by absolute index in window mode, else `renderedResults` — counted once per load, `loadedEligiblePks` / `loadedSelectedCount`) and `toggleRow(row, index, mode)` (a click on a row or its checkbox: toggles that row — no-op in `"none"` and on an ineligible row, edits `excluded` in a query selection); since 0.1.144 `rowByValue` (loaded rows keyed by `rowValueFn` value — lazy, rebuilt once per fetch), `rowOf(value)` (the loaded row behind a selection value: an object is itself, a scalar is looked up; `undefined` when not loaded) and `selectedRowObjects` (the loaded rows of the selection, in order — unloaded values left out). Semantics: [Selection](/tables/actions#what-the-header-checkbox-acts-on).
- **Query selection** (since 0.1.147): `querySelection` (`Ref<QuerySelection | null>` — "every row matching the query" minus `excluded`; while set `selectedRows` is empty, `isPkSelected` is "not excluded", `selectedCount` is `total − excluded.length` and `selectedRowObjects` lists the loaded non-excluded rows), `selection` (`ComputedRef<TableSelection>` — one value for both modes), `canSelectAllMatching`, `selectAllOffer` (since 0.1.208 — offer it now: `canSelectAllMatching`, no query selection, every loaded eligible row picked; the stock banner shows its offer exactly then), `selectAllMatching()`, `allowSelectAllMatching` (`Ref<boolean>`, pushed by `<AsTableRoot :select-all-matching>`), `selectMode` (`Ref<SelectionMode>`, pushed by the renderers), `loadedEligiblePks` (keys of the loaded rows `rowSelectable` admits). `clearSelection()` ends a query selection too. Semantics: [Select All Matching Rows](/tables/select-all-matching).
- **Active row / nav**: `activeIndex`, `navMode`, `navViewportRowCount`, `hasMainActionListener`, `rowId`, `getActiveRow`, `setActive`, `clearActive`, `toggleActiveSelection`, `requestMainAction`, `handleNavKey`, `registerMainActionListener`.

  `getActiveRow(): Record<string, unknown> | undefined` resolves the currently-active row — nav-mode-aware: page-relative into `renderedResults` (the order shown, since 0.1.208; `results` before, so a local sort resolved the wrong row) for paginated `<AsTable>`, absolute via `windowCache` for `<AsWindowTable>`. Returns `undefined` when no row is active (`activeIndex < 0`). It is the single resolver shared by selection, the `@main-action` emit, and the `level="row"` toolbar.

- **Value texts** (since 0.1.207): `valueText`, `loadValueTexts`, `textOptions`, `cellText`, `cellItems`, and `clientFactory` (the factory the dictionaries are read through) — see [value texts](#value-texts).
- **Cell bindings** (since 0.1.208): `cellBindings(row, column, index)` — a cell's `@ui.table.classes` / `styles` / `attr`, see [Cell bindings](#cell-bindings).
- **Value pickers** (since 0.1.208): `valuePickers` — which picker a column's filter offers, the dictionaries the server declined, the distinct values' pager and the bound-select column, see [Value pickers](#value-pickers).
- **Errors**: `queryError`, `lastError`, `mustRefresh`.
- **Dialog exit retention** (since 0.1.133): `confirmDisplay` / `actionFormDisplay` keep the last non-null request while the dialog animates out; `releaseConfirm()` / `releaseActionForm()` clear them (bound to the content's `after-leave`) and are no-ops when a new request was raised meanwhile.
- **Querying flags**: `querying`, `queryingNext`.
- **Actions namespace**: `actions: TableActionsState`.
- **Prompt / action-form**: `confirmRequest`, `prompt`, `acceptPrompt`, `dismissPrompt`, `actionFormRequest`, `requestActionInput`, `acceptActionForm`, `dismissActionForm`, and `actionForm` (since 0.1.208 — the loaded form on show, see [Action form](#action-form)), `identifierText(id)` (since 0.1.208 — how an action names a targeted row: the key over `preferredId`, arranged with the label the table's rows declare, `TableDef.label`, when the loaded row holds a text — the dialog's chips and a prompt's `$1`).
- **Presets namespace**: `preset: PresetSurface` — see [`PresetSurface`](#presetsurface).
- **Row-action policy** (since 0.1.134): `rowActions: Ref<RowActionsConfig | undefined>` — renderer-pushed by `<AsTableRoot :row-actions>` — and `rowActionsPolicy`, the compiled view of it. Both `<AsRowActions>` and `<AsTableActions>` read the compiled policy, so the row cell and the selection toolbar always agree.
- **Query surface** (since 0.1.134): `buildQuery(opts?)` returns the `Uniquery` the table's own fetch would send right now (`{ columnPaths?, includeActions? }` overrides; since 0.1.190 the `selectWith` fields are those of the `columnPaths` columns, not of the visible ones); `fetchPage(query, page, size)` runs one page through the configured `queryFn` / client. These are the two seams `useTableExport` builds on.
- **Local sorting** (since 0.1.134): `localColumnPaths` (paths of the client-owned columns) and `applyLocalSort(rows)` — `<AsTable>` runs the loaded page through it, sorting by the FULL sorter list so the server's ordering survives and a local sorter lands at its real priority. Inert without [display columns](/tables/customization#display-only-columns), in window mode, and for an in-memory table (its query function sorts the dataset itself, which is also what lets a window-mode in-memory table keep the affordance). `localSortAvailable` (since 0.1.135) tells whether a local sorter does anything; `sortableColumns` (since 0.1.208) is the one sortable-column rule built on it — the `sortable` columns minus client-owned ones while a local sort does nothing — that the header and the config dialog both read.
- **URL bridge**: `applyUrlQuery(urlString, opts?)`. The URL decides what happens to filters and sorters it omits, within the `urlQuerySync` gates: a URL carrying `$snapshot` (every URL the table writes) clears them; any other URL resets them to the table's boot baseline (the owned filters and sorters it had before the first URL was applied — preset, persisted draft, props) and lays its own on top. `opts.mode` (`"merge"` / `"replace"`) overrides the marker. `<AsTableRoot>` calls it on every pass without a mode. Since 0.1.140 filter pieces the field model cannot hold are restored as `residualFilters`, and a marker-less URL owns every path it mentions (inside such a condition too). Since 0.1.139; 0.1.137–0.1.138 merged onto the current state on the first pass and replaced on every later one — see [Hydration and restoration](/tables/url-state#hydration-and-restoration).
- **Query methods**: `query(opts?: { silent?: boolean })` (microtask-coalesced refresh; `{ silent: true }` runs the current query with no `querying` flip and leaves rows as-is on failure — for timer-driven live refresh), `queryImmediate(opts?: { silent?: boolean })` (awaitable form, same `silent` semantics), `queryNext()`, `loadRange()`, `invalidate()`. Every query keeps prior rows until the response settles, then swaps `results` + `totalCount` atomically (keep-rows-until-settle contract).

### Value texts

_Since 0.1.207._ The text a code shows with, and the text of a cell — the one
flow behind the stock cells, the filter chips and the export, on the state
(`useTableContext().state`) and on [`AsTableRoot`'s slot](#astableroot):

```typescript
interface ReactiveTableState {
  /**
   * The dictionary text of `value` in `column` — on a column bound to a
   * dictionary whose binding declares a label: the dictionary row's, read by
   * key (one batched request per dictionary, cached). `undefined` while it
   * loads or when there is none. `opts.peek`: only a text already known, no
   * lookup — a value still being typed. Reactive. (`cellText` lets a
   * `@ui.valueLabel` sibling in the row win.)
   */
  valueText(
    column: Pick<ColumnDef, "valueHelpInfo">,
    value: unknown,
    opts?: { peek?: boolean },
  ): ValueText | undefined;
  /**
   * Loads the dictionary texts of `rows` in `columns`, batched; never rejects.
   * The table runs it for every page or range of rows that lands, so its cells
   * find the texts — one request per labelled column, not one per scroll step.
   */
  loadValueTexts(
    columns: readonly ColumnDef[],
    rows: readonly Record<string, unknown>[],
  ): Promise<void>;
  /**
   * How the table words its values (`CellTextOptions`: the cell locale's
   * language, the table's `timeZone`, the app's UI texts, `valueText`) — what
   * the cells, the filter chips and date pills and the export read. A custom
   * filter or export words with it the same way. Reactive.
   */
  textOptions: ComputedRef<CellTextOptions>;
  /** The text the stock cells show (`formatCellText` with the cell locale, the table's `timeZone` and `valueText`). Reactive. */
  cellText(row: Record<string, unknown>, column: ColumnDef): string;
  /** The texts of an array cell's items — the chips of the stock array and union cells (`formatCellItems`); `undefined` unless a non-empty array of strings, numbers and booleans. Reactive. */
  cellItems(row: Record<string, unknown>, column: ColumnDef): string[] | undefined;
}
```

Render a `ValueText` with `displayValue` (or `arrangeText(code, text, arrangement)`)
from `@atscript/ui`, or a whole cell with `formatCellText(column, row, textOptions)`.
A custom export awaits `loadValueTexts` for each page before reading
`valueText` / `cellText` / `cellItems`, and passes `textOptions` to
`resolveExportValue`. The filter dialog's draft chips read with `{ peek: true }`. What declares a label, and the fallbacks:
[A code with its text](/forms/references#a-code-with-its-text-ui-dict-label).

```vue
<AsTableRoot url="/db/tables/products" v-slot="{ results, columns, cellText }">
  <ul>
    <li v-for="row in results" :key="row.id">
      <span v-for="col in columns" :key="col.path">{{ cellText(row, col) }}</span>
    </li>
  </ul>
</AsTableRoot>
```

### Cell bindings

_Since 0.1.208._ The attributes of a cell, for a custom renderer — what the
stock renderers bind on every `<td>`:

```typescript
interface ReactiveTableState {
  /**
   * `column`'s `@ui.table.classes` / `@ui.table.styles` / `@ui.table.attr` for
   * `row`, flat for `v-bind` (`class`, `style`, every attribute). A
   * `@ui.table.fn.*` one is called with the row, `ctx` — `{ searchTerm,
   * filters, sorters, rowIndex }`, `rowIndex` being `index` — and the app's `t`.
   * A frozen empty object for a column without any. Reactive.
   */
  cellBindings(row: Record<string, unknown>, column: ColumnDef, index: number): CellBindings;
}

type CellBindings = { class?: unknown; style?: unknown } & Record<string, unknown>;
```

The [`useTableRenderer`](#usetablerenderer-opts) example binds it; the
component a cell renders with is [`resolveCellComponent`](#resolvecellcomponent-column-ctx).
The annotations: [Cells — styling](/tables/cells).

### Value pickers

_Since 0.1.208._ What a filter needs to offer a column's value picker — the
stock filter field and filter dialog read it, and so does a custom filter
(`useTableContext().state.valuePickers`):

```typescript
interface TableValuePickers {
  /**
   * The picker `column` offers: `valuePickerMode` (`@atscript/ui`) of its
   * `boundColumn`, with the dictionaries this table's server declined —
   * "dictionary", "options", "distinct", or `undefined` (typed conditions
   * only). Reactive: a `select` dictionary column turns to "options" once its
   * values load.
   */
  mode(column: ColumnDef): ValuePickerMode | undefined;
  /** A dictionary read failed with `err`: a 4xx declines its picker in this table until it reloads. */
  decline(info: ValueHelpInfo, err: unknown): void;
  /** `createDistinctPager` over `column.distinct` in the table's `forceFilters` — one per column, its first page shared. */
  distinctPager(column: ColumnDef): DistinctPager;
  /**
   * The column a picker of `column` works with: a column that lists its dictionary
   * (`listsDictionary`) carries the dictionary's values as `options` once they
   * load (≤ `VALUE_HELP_OPTIONS_CAP`); otherwise `column`. The first read starts
   * the load. Reactive.
   */
  boundColumn(column: ColumnDef): ColumnDef;
}
```

What the table learned (declines, cached first pages, loaded options) is
dropped when its definition reloads. A dictionary picker reads through
[`useValueHelpTable`](#usevaluehelptable-info-opts), which declines on a 4xx
itself; the options picker lists `boundColumn(column).options` (`optionValue`
gives each option's typed value); a distinct-values dropdown searches with
[`useDistinctPicker`](#usedistinctpicker-column-opts); edit the picked values with `pickedValues` /
`pickedConditions` (`@atscript/ui-table`) or [`useTableFilter`](#usetablefilter-column-state).
Which source a column gets: [Value-help filters](/tables/filtering#value-help-filters).

```vue
<script setup lang="ts">
import { computed } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { useTableContext } from "@atscript/vue-table";

const props = defineProps<{ column: ColumnDef }>();
const { state } = useTableContext();
const mode = computed(() => state.valuePickers.mode(props.column));
const picker = computed(() => state.valuePickers.boundColumn(props.column));
// "options": picker.value.options · "distinct": useDistinctPicker(picker.value) in a child
// "dictionary": useValueHelpTable(picker.value.valueHelpInfo!) in a child keyed by `mode`
</script>
```

### `TableActionsState`

```typescript
interface TableActionsState {
  table: TVueTableActionInfo[];
  row: TVueTableActionInfo[];
  rows: TVueTableActionInfo[];
  default: {
    table?: TVueTableActionInfo;
    row?: TVueTableActionInfo;
    rows?: TVueTableActionInfo;
  };
  others: {
    table: TVueTableActionInfo[];
    row: TVueTableActionInfo[];
    rows: TVueTableActionInfo[];
  };
  cellRow: TVueTableActionInfo[];
  /** Runs the action as is — asks nothing, checks nothing. A user's click goes through `trigger`. */
  invoke: (
    action: TVueTableActionInfo,
    pk?: Record<string, unknown> | Record<string, unknown>[],
    opts?: InvokeOpts,
  ) => Promise<ActionResult>;
  /**
   * Since 0.1.208. Runs the action the way the stock surfaces do — see
   * [Custom action triggers](/tables/actions#custom-action-triggers).
   * Without `row` / `ids` / `target`, a row or rows action acts on the
   * current selection. `undefined` when nothing ran.
   */
  trigger: (
    action: TVueTableActionInfo,
    opts?: ActionTriggerOpts,
  ) => Promise<ActionResult | undefined>;
  /**
   * Since 0.1.208. The action's link for `opts.row` / `opts.ids[0]` (default:
   * the selection), mapped through `resolveHref` — a navigate action without
   * an input form, or a client-only action's `href(row)`; `undefined`
   * otherwise (and when disabled).
   */
  href: (
    action: TVueTableActionInfo,
    opts?: Pick<ActionTriggerOpts, "row" | "ids">,
  ) => string | undefined;
  /**
   * Dry-run count of a query-targeted run (`client.countActionTarget`).
   * `undefined` when it failed — settled as the action's error result
   * (`lastResult` + `@action`). Since 0.1.147.
   */
  countTarget: (
    action: TVueTableActionInfo,
    target: ActionQueryTarget,
    event?: KeyboardEvent | MouseEvent,
  ) => Promise<number | undefined>;
  invoking: ShallowRef<Set<string>>;
  lastResult: ShallowRef<Map<string, ActionResult>>;
}
```

### `ActionTriggerOpts` / `ActionSelectionTarget`

_Since 0.1.208._ What `state.actions.trigger` and `href` act on. Without `row`, `ids` or `target`, a row or rows action acts on the current selection — a query selection's `target`, else the selected rows' `ids` (and the `row` when one is selected); a table action on the table. See [Custom action triggers](/tables/actions#custom-action-triggers).

```typescript
interface ActionTriggerOpts {
  /** The row it is triggered from; its identifier (built from `identifierFields`) is the default `ids`. */
  row?: Record<string, unknown>;
  /** The targeted rows' identifiers. Default: `row`'s. */
  ids?: Record<string, unknown>[];
  /** Run on every row matching a query selection instead (an action with `queryTarget`; one without is refused, a table action ignores it). */
  target?: ActionSelectionTarget;
  /** Handed to the `@action` emit. */
  event?: KeyboardEvent | MouseEvent;
  /** Confirm, then open the action's link in a new tab instead of running it — never on a query `target`. */
  newTab?: boolean;
}

/** A query selection as a target — `<AsTableActions>`' slot `target`. */
type ActionSelectionTarget = SelectionQuery & { exclude: Record<string, unknown>[] };
```

### Action form

_Since 0.1.208._ `state.actionForm: ComputedRef<ActionFormState | null>` — the input form of the request on show (`actionFormDisplay`, kept while the dialog leaves), loaded by the table as the request is raised. A request superseded while its form loads never shows it; `null` while no form is on show.

```typescript
interface ActionFormState {
  request: ActionFormRequest; // action, identifiers, preferredId, count?
  /**
   * The targeted rows as the dialog names them, in `request.identifiers` order:
   * the key (`preferredId`'s values), arranged with the label the table's rows
   * declare (`@ui.dict.label`, `TableDef.label`) when the loaded row holds a
   * text — `Dune (3f2a9c1e-7b4d-4e2a-9f10-6c8b2d4e1a05)`; the key alone otherwise.
   */
  identifierTexts: string[];
  loading: boolean;
  error: string | null;
  def: FormDef | null;
  /** Reactive `{ value }` container — `AsForm`'s `form-data`. */
  data: { value: Record<string, unknown> } | null;
  /** `@meta.label` of the form, else the action's label; a query-targeted run adds "· N rows". */
  title: string;
  /** `@ui.form.submit.text` of the form, else "Proceed". */
  submitText: string;
  /** The action's intent as a scope (`negative` → `"error"`, …). */
  scope: ConfirmScope | undefined;
}
```

The stock dialog shows `identifierTexts` as its target chips. A `controls.actionFormDialog` replacement renders it, answers with `state.acceptActionForm(input)` (the form's submit payload) or `state.dismissActionForm()`, and calls `state.releaseActionForm()` once its surface has left:

```vue
<script setup lang="ts">
import { computed } from "vue";
import { AsForm, createDefaultTypes } from "@atscript/vue-form";
import { useTableContext } from "@atscript/vue-table";
import { DsDialog } from "@my-org/design-system";

const { state } = useTableContext();
const form = state.actionForm;
const open = computed(() => state.actionFormRequest.value !== null);
const types = createDefaultTypes();
</script>

<template>
  <DsDialog
    :open="open"
    :title="form?.title"
    @close="state.dismissActionForm()"
    @after-leave="state.releaseActionForm()"
  >
    <p v-if="form?.loading">Loading…</p>
    <p v-else-if="form?.error">{{ form.error }}</p>
    <AsForm
      v-else-if="form?.def && form.data"
      id="action-form"
      :def="form.def"
      :form-data="form.data"
      :types="types"
      hide-submit
      @submit="state.acceptActionForm"
    />
    <button v-if="form?.def" type="submit" form="action-form">{{ form.submitText }}</button>
  </DsDialog>
</template>
```

### `ActionResult`

```typescript
type ActionResult =
  | {
      ok: true;
      kind: "backend";
      data: unknown;
      message?: string;
      /** A query-targeted run (since 0.1.147): rows matched + the handler's summary, if it returned one. */
      target?: { matched: number; summary?: TDbActionTargetSummary };
    }
  | { ok: true; kind: "navigate" }
  | { ok: true; kind: "custom"; dispatched: true }
  | { ok: true; kind: "remove"; data: TDbDeleteResult }
  | { ok: false; kind: "error"; error: ClientError | Error };
```

### `RowActionsConfig` / `LocalRowAction`

Per-screen row-action policy. Since 0.1.134 — see [Selecting and extending row actions](/tables/actions#selecting-and-extending-row-actions).

```typescript
interface RowActionsConfig {
  /** Allowlist of server action names. Omitted = every eligible action. */
  include?: string[];
  /** Denylist, applied after `include`. Also removes an `extra` of the same name. */
  exclude?: string[];
  /** Presentation patches keyed by server action name. */
  overrides?: Record<
    string,
    Partial<Pick<TVueTableActionInfo, "label" | "icon" | "intent" | "promptText">>
  >;
  /** App-owned actions, appended after the server ones. */
  extra?: LocalRowAction[];
}

interface LocalRowAction {
  name: string;
  label: string;
  icon?: string;
  intent?: TDbActionInfo["intent"];
  promptText?: string | [string, string];
  /** Renders a real anchor, mapped through `state.resolveHref`. */
  href?: (row: Record<string, unknown>) => string;
  /** Awaited locally, then settled as an `@action` emit with `kind: 'custom'`. */
  onInvoke?: (row: Record<string, unknown>, pk?: Record<string, unknown>) => void | Promise<void>;
  /** Per-row gate: `false` hides, a non-empty string disables with that reason (since 0.1.144). */
  enabled?: (row: Record<string, unknown>) => boolean | string;
}
```

The server's per-row `$actions` gate runs **before** this policy, so `include` can only narrow what a row was already allowed and `overrides` never re-enable a gated action. `include` does not apply to `extra` — being listed there is the opt-in; `include: []` therefore hides every server action and keeps the extras. The policy applies wherever row actions resolve: the row-actions cell, the `level="row"` selection toolbar and (since 0.1.144) the Enter / double-click main action — all through [`resolveRowActions`](#utilities).

### `ColumnMenuConfig`

```typescript
interface ColumnMenuConfig {
  sort?: boolean;
  filters?: boolean;
  hide?: boolean;
  /** "Reset width" entry — shown only when current ≠ default. */
  resetWidth?: boolean;
}
```

### Row hooks

Exported types behind `<AsTable>`'s `rowSelectable` / `rowClass` / `rowAttrs`
props. All new in 0.1.133.

```typescript
/** Context handed to every per-row hook. */
interface RowHookContext {
  /** Position of the row in the rows the renderer is currently rendering. */
  index: number;
  /** Whether the row's pk is in `state.selectedRows` right now. */
  selected: boolean;
}

/**
 * Per-row selectability predicate. Return `false` — or a string, surfaced as
 * the disabled reason on the selection control — to make the row not
 * selectable; `true` (or omitting the prop) keeps it selectable.
 */
type RowSelectableHook = (row: Record<string, unknown>, ctx: RowHookContext) => boolean | string;

/** Extra classes for the row element. */
type RowClassHook = (
  row: Record<string, unknown>,
  ctx: RowHookContext,
) => string | string[] | Record<string, boolean> | undefined;

/**
 * Extra attributes for the row element. The framework's own `id`, `role`,
 * `aria-*`, `data-*`, `class` and `style` always win.
 */
type RowAttrsHook = (
  row: Record<string, unknown>,
  ctx: RowHookContext,
) => Record<string, unknown> | undefined;

/** Normalised `RowSelectableHook` verdict. */
interface RowSelectableVerdict {
  ok: boolean;
  /** Disabled reason, when the predicate returned a string. */
  reason?: string;
}

/** Header select-all tri-state, over the rows the header acts on. Exported since 0.1.142. */
type SelectAllState = "none" | "some" | "all";

/**
 * What toggles a row's selection by pointer (`:select-on`): `"row"` — a click
 * anywhere on the row (default); `"control"` — only the row's checkbox, a
 * row click just moves the active row. Space / Enter behave the same in
 * both. Since 0.1.142.
 */
type SelectOn = "row" | "control";
```

A rejected row's selection control renders with `as-table-checkbox-disabled`
(see [@atscript/ui-styles](/api/ui-styles)), carries `aria-disabled`, and puts
the reason in its accessible name.

### `PresetConfig`

Preset feature configuration passed to `useTable({ preset })` / `<AsTableRoot :preset>`. Presence of the object enables the feature; omit it entirely to disable.

```typescript
interface PresetConfig {
  /** Preset controller URL, e.g. `"/api/db/_presets"`. */
  url: string;
  /** Per-table identifier — scopes preset rows under `(app, tableKey)`. */
  tableKey: string;
  /** Optional override; defaults to `inject(AS_PRESETS_APP)`. */
  app?: string;
  /** Consumer-supplied synthetic system presets (`sys:*`, never persisted). */
  systemPresets?: SystemPresetInput[];
  /** App-declared aspect set. Default `['columns','filters','filterOps','sorters']`. */
  aspects?: PresetAspect[];
  /**
   * Aspects a SYSTEM preset owns (since 0.1.133). Intersected with `aspects`;
   * defaults to all of them. Narrow it to e.g. `['filterOps']` when system
   * presets are filter-only views that must not reset the user's columns,
   * displayed filters, sorters or page size.
   */
  systemAspects?: PresetAspect[];
  /** Opt-in localStorage overlay for in-flight tweaks. Default `false`. */
  persistDrafts?: boolean;
  /**
   * Identity the draft is stored under (since 0.1.133) — pass the signed-in
   * user's id whenever `persistDrafts` is on, so a shared browser never
   * restores the previous user's draft. Reactive. Omitted keeps the
   * pre-0.1.133 unscoped key.
   */
  draftScope?: MaybeRefOrGetter<string | undefined>;
}
```

### `PresetSurface`

The preset namespace on `state.preset`. Always present; inert (`available` is `false`, mutators throw) when `preset` was not configured. Read-only refs for picker UI; mutators are pure batched writes and never call `query()` — the root watchers refetch.

- **Rows**: `presets`, `presetsById`, `userConf`, `capabilities`, `systemPresets`, `systemPresetsById`.
- **Favourites and default** (since 0.1.208): `favoriteIds` (`ComputedRef<ReadonlySet<string>>`, `userConf.favPresetIds`) and `defaultId` (`ComputedRef<string | null>`, `userConf.defaultPresetId` as stored — possibly stale; `resolveDefaultId()` falls back from one). The stock picker and manage dialog read them; a custom picker reads the same.
- **Aspects**: `availableAspects` (app-declared; static), and `systemAspects` (since 0.1.133) — the subset a SYSTEM preset owns, equal to `availableAspects` unless `preset.systemAspects` narrowed it. It drives apply/reset, the dirty baseline, the picker/dialog badges, and the Save-As defaults for system presets.
- **Status**: `available` (false when `preset` is absent, the initial load returned 401/403/404, or any other error — the picker / dialog hide themselves), `ready` (`true` once the default preset is applied at bootstrap, or always without the feature; the URL bridge waits for it), `isOwned(id)` (the current user owns the stored preset; `false` for system ids) — both in the type since 0.1.208 —, `activeId`, `activeSnapshot` (since 0.1.141 pruned of fields the caller cannot use, so such a preset is not dirty; the stored row is untouched), `isDirty`, `canSaveActive`, `currentUser`, `dialogOpen`.
- **Dropped fields** (since 0.1.141): `droppedFields: ComputedRef<DroppedFieldsReport | null>` — what the active preset names that the caller cannot use, computed from the stored preset (always `source: "preset"`); `null` when nothing is dropped. `<AsPresetPicker>` shows a quiet note while it is set. `saveActive` appends those entries back after the visible ones; `saveAs` stores only what the caller can see. See [Fields Hidden by Role](/tables/hidden-fields#presets).
- **Mutation status** (since 0.1.133): `lastError: Ref<Error | null>` — the error thrown by the most recent outermost mutator, cleared when the next outermost mutator starts (a `batch()` is one frame: the last failure inside it wins); mutators still rethrow, so a caller can handle a single call and this ref is for UI that only renders the failure.
- **Aspect ownership** (since 0.1.133): `ownedAspects(id: string | null): PresetAspect[]` — `systemAspects` for a system id, the stored row's own `aspects` for a saved preset, `availableAspects` otherwise. Apply, dirty baseline, badges and Save-as defaults all use it.
- **Methods**: `captureSnapshot`, `apply`, `resetActive`, `clearLocalDraft`, `resolveDefaultId`, `saveActive`, `saveAs`, `rename`, `remove`, `togglePublic`, `setDefault`, `toggleFav`, `setFavorites`, `batch`.

### `DroppedFieldsReport`

Since 0.1.141. The `@fields-dropped` / `onFieldsDropped` payload. Extends `DroppedFields` from [`@atscript/ui-table`](/api/ui-table#hidden-field-pruning) (`fields`, `columns`, `filterFields`, `filters`, `residual`, `sorters`).

```typescript
interface DroppedFieldsReport extends DroppedFields {
  /** preset: a preset applied (the bootstrap default with the local draft included) · url: a restored URL (its dropped filter pieces are in `residual`). */
  source: "preset" | "url";
  /** The preset applied (`"preset"`). */
  presetId?: string;
}
```

### `RowDeleteOpt` / `InvokeOpts` / `NavKeyOptions` / `MainActionRequest` / `QueryErrorKind` / `TVueTableActionInfo`

```typescript
interface RowDeleteOpt {
  label?: string;
  icon?: string;
  confirm?: string;
  intent?: TDbActionInfo["intent"];
}

interface InvokeOpts {
  suppressRefresh?: boolean;
  event?: KeyboardEvent | MouseEvent;
  input?: unknown;
  row?: Record<string, unknown>;
  /** Since 0.1.147: run a `'rows'` action on every row matching this query (`pk` = `undefined`). */
  target?: ActionQueryTarget;
  /** With `target`: the confirmed count — a different one answers 409 `TARGET_CHANGED`. */
  expectCount?: number;
  /** With `target`: asked once with the new count on `TARGET_CHANGED`; `true` runs again. */
  confirmTargetChange?: (matched: number) => Promise<boolean>;
}

/** Since 0.1.147. The filter / search / index of a query + identifiers to leave out. */
type ActionQueryTarget = Pick<TDbQueryTarget, "filter" | "search" | "index" | "exclude" | "maxRows">;

/** Since 0.1.147 — `state.querySelection`. */
interface QuerySelection {
  query: SelectionQuery; // { filter?, search?, index? }
  signature: string; // selectionSignature(query)
  excluded: unknown[]; // rowValueFn values unticked after "select all"
  total: number; // rows the query matched (refreshed on same-scope refetches)
}

/** Since 0.1.147 — `state.selection`. */
type TableSelection =
  | { mode: "ids"; ids: unknown[]; count: number }
  | { mode: "query"; query: SelectionQuery; excluded: unknown[]; total: number; count: number };

/** Since 0.1.147 — `@selection-reset`. */
interface SelectionResetEvent {
  reason: "scope";
}

interface NavKeyOptions {
  enterAction?: "main-action" | "toggle-select" | "passthrough";
  mode?: SelectionMode;
}

Since 0.1.133 Enter and Space are always left to native handling when the
event target (or an ancestor inside the cell) is interactive — `button`,
`a[href]`, form controls, `summary`, `[contenteditable]`, or a widget `role` —
and the row is not activated. An interactive element hands the keys back to
table navigation with the `data-as-nav-keys` attribute. Arrow and paging keys
are unaffected. The search-input bridge is not affected: its handler is bound
on the input itself.

interface MainActionRequest {
  /** Active row, resolved nav-mode-aware via `state.getActiveRow()` — the reliable field on every page. */
  row: Record<string, unknown>;
  absIndex: number;
  event: KeyboardEvent | MouseEvent;
}

type QueryErrorKind = "initial" | "query" | "queryNext" | "loadRange";

type TVueTableActionInfo = Omit<TDbActionInfo, "processor"> & {
  processor: TDbActionProcessor | "__remove";
  /** Set on the gated copy a surface renders when the row disabled it with a reason. Since 0.1.144. */
  disabledReason?: string;
};
```

### Re-exports from `@atscript/ui-table`

`ConfigTab`, `UrlQuerySync`, `SelectionQuery` (since 0.1.147), `AppConfData`, `AsPresetEntryRow`, `PresetAspect`, `PresetCapabilities`, `PresetData`, `PresetSnapshot`, `PresetSnapshotWire`, `SystemPreset`, `SystemPresetInput`, `UserConfData`, `PRESET_ASPECTS`, `STANDARD_PRESET_ID`, `SYSTEM_PRESET_PREFIX`, `isSystemPresetId`, `resolveSystemPresets`. See [@atscript/ui-table](/api/ui-table) for definitions.

### Re-exports from `@atscript/ui`

`setDefaultClientFactory`, `getDefaultClientFactory`, `resetDefaultClientFactory`, `ClientFactory`, `TypedClientFactory`.

## Utilities

```typescript
function getColumnWidth(column: ColumnDef, widths: ColumnWidthsMap): string;
// re-exported from `@atscript/ui-table` — see its API: getCellValue, formatCellText (since 0.1.207)
function getCellValue(row: Record<string, unknown>, path: string): unknown;
function formatCellText(
  column: ColumnDef,
  row: Record<string, unknown>,
  opts?: CellTextOptions,
): string;
function extractIdentifier(
  source: unknown, // a row, or a scalar rowValueFn value
  fields: readonly string[],
): Record<string, unknown> | undefined;
function identifierFieldsOf(def: TableDef | null | undefined): readonly string[]; // since 0.1.147
function actionIdentifiers(
  action: Pick<TVueTableActionInfo, "idMap">,
  ids: Record<string, unknown>[],
  preferredId: readonly string[],
): Record<string, unknown>[]; // since 0.1.147
function queryTargetGate(count: number, t?: UiT): (a: TVueTableActionInfo) => boolean | string; // since 0.1.147
const QUERY_TARGET_UNSUPPORTED_REASON: string; // since 0.1.147 — the English text of UI_ACTION_QUERY_UNSUPPORTED
function resolveRowActions(
  state: ReactiveTableState,
  row: Record<string, unknown> | undefined,
  opts?: { withRows?: boolean },
): ResolvedRowActions;
// since 0.1.208 — the toolbar's bulk gate: an action is enabled when ≥1 of the LOADED
// selected rows (`state.selectedRowObjects`) allows it, disabled with their reasons, else hidden
function applyRowsGate(buckets: ActionBuckets, rows: readonly unknown[]): ActionBuckets;
interface ActionBuckets {
  default: TVueTableActionInfo | undefined;
  others: TVueTableActionInfo[];
  rows: TVueTableActionInfo[];
}
const ROW_ACTIONS_PATH: "__actions"; // since 0.1.208 — the synthesised row-actions column's path…
const ROW_ACTIONS_TYPE: "__actions"; // …and cell type (see useTableRenderer)

interface ResolvedRowActions {
  default: TVueTableActionInfo | undefined; // actions.default.row
  others: TVueTableActionInfo[]; // actions.others.row
  rows: TVueTableActionInfo[]; // actions.rows ([] with withRows: false)
  extra: TVueTableActionInfo[]; // RowActionsConfig.extra
}
```

`extractIdentifier` builds the identifier object sent with action invocations and URL `$1` substitution. Per `@atscript/db-client` invariant #11 the server rejects bare scalars — even single-field PK tables send `{ id: '...' }`. Since 0.1.147 the built-in surfaces extract `identifierFieldsOf(tableDef)` — `preferredId` plus the columns a delegated action's `idMap` reads (dot paths keep their dotted key) — and `actionIdentifiers` narrows them per action: a delegated action keeps exactly its `idMap` paths (the client maps them to the owner's id), any other action exactly `preferredId`. See [Row actions on a view](/tables/actions#row-actions-on-a-view).

`queryTargetGate(count)` is the toolbar's gate in a query selection: an action is enabled iff its `queryTarget.maxRows` covers `count`, else kept disabled with "At most N rows" (`UI_ACTION_AT_MOST`) or the `UI_ACTION_QUERY_UNSUPPORTED` text — `QUERY_TARGET_UNSUPPORTED_REASON` in English; pass `useAsLocale().t` to word them in the app's locale. Use it in a custom toolbar. See [Select All Matching Rows](/tables/select-all-matching#running-actions-on-it).

`resolveRowActions` is the per-row pipeline every built-in surface uses (the row-actions cell, the `level="row"` toolbar, the main-action fallback), exported for a custom row-actions cell: the row's `$actions` / `$disabledReasons` gate and the `:row-actions` policy in one pass, plus the policy's `extra` actions. Hidden and excluded actions drop out; ones disabled with a reason come back as copies carrying `disabledReason` (render them disabled; `state.actions.invoke` does not check it). Untouched arrays keep their source reference. Since 0.1.144. See [Disabled with a reason](/tables/actions#disabled-with-a-reason).

## Cross-links

- [Tables — Hello World](/tables/hello-world)
- [Tables — Annotations Reference](/tables/annotations)
- [Tables — Query Function](/tables/query-function)
- [Tables — Filtering](/tables/filtering), [Sorting](/tables/sorting)
- [Tables — Pagination & Virtualization](/tables/pagination)
- [Tables — Cells](/tables/cells), [Custom Cells](/tables/custom-cells)
- [Tables — Config Dialog](/tables/config-dialog)
- [Tables — URL State](/tables/url-state)
- [Tables — Presets](/tables/presets), [Server-Side Presets](/tables/server-presets)
- [Tables — Actions & Selection](/tables/actions)
- [Tables — Slot Overrides & Swaps](/tables/customization)
- [@atscript/ui](/api/ui), [@atscript/ui-table](/api/ui-table)
- [@atscript/moost-ui-presets](/api/moost-ui-presets)
