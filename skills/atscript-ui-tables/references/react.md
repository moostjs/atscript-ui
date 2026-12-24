Tables with `@atscript/react-table` (React 19). Install, Next.js and the rules of rendering (R1–R8) come first: [react.md of `atscript-ui`](../../atscript-ui/references/react.md). Own markup, cards, own dialogs: [react-own-ui.md](react-own-ui.md).

## What the other references are to you

Annotations, filters, presets, actions, export, URL query and the server work the same. Read their tables and rules ([filtering.md](filtering.md), [actions-selection.md](actions-selection.md), [state-persistence.md](state-persistence.md), [select-all-matching.md](select-all-matching.md), [hidden-fields.md](hidden-fields.md), [export.md](export.md), [query.md](query.md)) and translate their Vue names:

| There                                                                                            | Here                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `:force-filters`, `select-all-matching`, …                                                       | the same prop in camelCase                                                                                                                                                                                                                |
| `v-model:sorters`                                                                                | `sorters` + `onSortersChange`; `defaultSorters` for a start value alone. The same for `filters`, `filterFields`, `columnNames`, `columnWidths`, `pagination`, `searchTerm`, `ignoreSortersWhenSearched`, `selectedRows`, `querySelection` |
| `@action`, `@main-action`, `@error`, `@fields-dropped`, …                                        | `onAction(action, ids, result, event?)`, `onMainAction(row, index, event)`, `onError(error, kind)`, `onFieldsDropped(report)`, …                                                                                                          |
| `state.x.value` in a template                                                                    | `useTableState((s) => s.x)`                                                                                                                                                                                                               |
| `state.x.value` in a handler                                                                     | `table.getState().x`                                                                                                                                                                                                                      |
| `state.sorters.value = …`                                                                        | `table.set({ sorters: … })`                                                                                                                                                                                                               |
| `state.setFieldFilter(…)`, `state.query()`, `state.actions.trigger(…)`, `state.preset.apply(id)` | the same on the handle: `table.setFieldFilter(…)`, …                                                                                                                                                                                      |
| `useTableContext().state`                                                                        | `useTableContext()` returns the handle itself                                                                                                                                                                                             |
| slot `#cell-<path>` (renders the `<td>`)                                                         | `cells={{ [path]: ({ value, row, column }) => … }}`: what goes INTO the `<td>`                                                                                                                                                            |
| slot `#header-<path>`                                                                            | `headers={{ [path]: ({ column }) => … }}`                                                                                                                                                                                                 |
| `#empty`, `#error`, `#query-loading`, `#last-row`                                                | `renderEmpty`, `renderError`, `loadingIndicator` (an element), `lastRow` (an element)                                                                                                                                                     |
| `#cell-__select`, `#header-__select`, `#selection-banner`                                        | `renderSelectCell`, `renderSelectHeader`, `renderSelectionBanner`                                                                                                                                                                         |
| slots `#button`, `#menu-item` of `<AsTableActions>`                                              | `renderButton(action)`, `renderMenuItem(action)`                                                                                                                                                                                          |
| `provideCellLocale(getter)`                                                                      | `<AsCellLocaleProvider locale timeZone>`                                                                                                                                                                                                  |
| `provide(AS_PRESETS_APP, "shop")`                                                                | `<AsPresetsAppProvider app="shop">`                                                                                                                                                                                                       |
| `useTableUrlQuery(route, router, opts)` + `v-model:url-query`                                    | `{...useTableUrlQuery({ search, replace }, opts)}` on the table                                                                                                                                                                           |
| `:headless`                                                                                      | `headless`: `<AsTable>` without a header row. A table without `<AsTable>` is a "renderless" one                                                                                                                                           |

## Quick start

```atscript
// product.as
@db.table 'products'
export interface Product {
    @meta.id
    id: number

    @meta.label 'Name'
    name: string

    @meta.label 'Status'
    status: 'active' | 'archived'

    @meta.label 'Price'
    price: number
}
```

```tsx
import {
  AsFilters,
  AsTable,
  AsTableActions,
  AsTableRoot,
  createDefaultCellTypes,
  defineCells,
} from "@atscript/react-table";
import { useState } from "react";
import { Pages } from "./pages";
import type { Product } from "./product.as";

// Outside of the component.
const types = createDefaultCellTypes();
const FILTERS = ["name", "status"];
const cells = defineCells<typeof Product>({
  price: ({ value }) => <b>{value.toFixed(2)}</b>, // into the <td>
});

export function Products() {
  const [message, setMessage] = useState("");
  return (
    <AsTableRoot
      url="/api/db/tables/products"
      types={types}
      defaultFilterFields={FILTERS}
      defaultSorters={[{ field: "name", direction: "asc" }]}
      onError={(error) => setMessage(error.message)}
    >
      <AsTableActions />
      {/* AsFilters has no element of its own: the one around it sets row and gap. */}
      <div className="filters">
        <AsFilters />
      </div>
      {message && <p role="alert">{message}</p>}
      <AsTable cells={cells} select="multi" rowActionsColumn="last" />
      <Pages />
    </AsTableRoot>
  );
}
```

`<AsTable>` draws no page control. Yours:

```tsx
import { useTableContext, useTableState } from "@atscript/react-table";

export function Pages() {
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
      {page} / {last}
      <button type="button" disabled={page >= last} onClick={() => goTo(page + 1)}>
        Next
      </button>
    </nav>
  );
}
```

`<AsWindowTable rowHeight={32} minRows={20} />` in place of `<AsTable>` needs none; it loads by `blockSize` of the root.

## Invariants

| #   | Rule                                                                                                                                                                                                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **Models are not strictly controlled.** The table changes its state and tells you after it: an `onSortersChange` that does nothing undoes nothing. To refuse or correct a change write `table.set({ … })`, also inside `on…Change`.                                                                                      |
| 2   | **Never call `query()` after `set()` or a model change**: the table asks for the rows itself, once. `query()` is for a refresh button, `query({ silent: true })` for a timer.                                                                                                                                            |
| 3   | **Read once:** `url`, `limit`, `columns`, `searchPaths`, `localSort`, `queryOnMount`, `blockSize`, `dragReleaseDebounceMs`, `selectionPersistence`, `preset`, `displayColumns`, `clientFactory`, `metaKey`, `urlQuerySync`. Another value → another `key` on `<AsTableRoot>`; the console says so in development.        |
| 4   | **`queryFn`, `rowValueFn`, `resolveHref`** may be new at every render, the last one is called; but only when the table had one at its FIRST render. A `queryFn` that depends on props does not reload by itself: pass `forceFilters` or another `key`.                                                                   |
| 5   | **Used at once:** `forceFilters`, `forceSorters`, `alwaysSelected`, `rows`, `blockQuery`, `rowActions`, `selectAllMatching`, `timeZone`, `weekStart`, `refreshOnAction`.                                                                                                                                                 |
| 6   | **`cells` renders into the `<td>`; a component of `types` / `components` renders the `<td>` itself** and MUST spread `cellProps`. Text as our cells show it: the hook `useCellText(row, column)`.                                                                                                                        |
| 7   | **Rows carry the visible columns only.** What a cell or an action needs besides: `alwaysSelected={["currency"]}`.                                                                                                                                                                                                        |
| 8   | **`onError(error, kind)`**: `"initial"`, `"query"`, `"queryNext"`, `"loadRange"`, `"dialog"`. `"dialog"` = the code of a dialog did not load (new release, no network): offer a reload, with Vite trying again doesn't help. A failed `/meta` is not reported there: `metadataError` in the state, shown by `<AsTable>`. |
| 9   | **Events are React's**, those of `onAction` and `onMainAction` too. Pass them on as they are: `trigger(action, { row, event })`.                                                                                                                                                                                         |
| 10  | **`disabledReason` disables your button, not `action.disabled`** (the text of the server's rule, on every row).                                                                                                                                                                                                          |
| 11  | **Dialogs come with `<AsTableRoot>`.** `controls={{ configDialog: null }}` leaves one out. Nothing opens the settings by itself: `table.showConfigDialog("columns")` from a button of yours.                                                                                                                             |
| 12  | **Presets need an app name** (`<AsPresetsAppProvider app>` or `preset.app`), else they throw. `draftScope` is a string: the user's id, and another user needs another `key`.                                                                                                                                             |
| 13  | **State inside a cell** (an input, an open detail) goes with its row, which the table knows by `@meta.id` or `rowValueFn`. Without either it stays at the place: set `rowValueFn` for `rows` of your own. A row that leaves the page loses it.                                                                           |
| 14  | **A row function that throws for one row** (`rowClass`, `rowSelectable`, `enabled`, …) has no answer for that row, and goes to `reportError` once per message. Unlike a form, a table never shows what it said last.                                                                                                     |

## A cell component

```tsx
import { useCellText, type AsCellComponentProps } from "@atscript/react-table";

export function StatusCell({ row, column, value, cellProps }: AsCellComponentProps) {
  const text = useCellText(row, column);
  return (
    <td {...cellProps}>
      <span className={value === "active" ? "good" : "bad"}>{text}</span>
    </td>
  );
}
```

`@ui.table.component 'status'` + `components={{ status: StatusCell }}`, or `types={{ ...createDefaultCellTypes(), date: MyDateCell }}` for a type.

## The page around the table

A component outside of `<AsTableRoot>` makes the table and hands it over. The address and presets on the same page:

```tsx
import {
  AsPresetPicker,
  AsTable,
  AsTableRoot,
  useTable,
  useTableExport,
  useTableState,
  useTableUrlQuery,
  downloadExport,
} from "@atscript/react-table";
import { useLocation, useNavigate } from "react-router";

const PRESET = { url: "/api/db/_presets", tableKey: "orders", app: "shop" };

export function OrdersPage() {
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const urlQuery = useTableUrlQuery(
    { search, replace: (search) => navigate({ search, hash }, { replace: true }) },
    { preserveKeys: ["tab"] }, // keys of the page itself; `prefix` for two tables
  );
  const table = useTable({ url: "/api/db/tables/orders", preset: PRESET, ...urlQuery });
  const total = useTableState((state) => state.totalCount, table);
  const { exportRows, exporting } = useTableExport(table);
  return (
    <>
      <h1>Orders ({total})</h1>
      <button type="button" onClick={() => table.showConfigDialog()}>
        Settings
      </button>
      <button
        type="button"
        disabled={exporting}
        onClick={async () => downloadExport(await exportRows({ filename: "orders.csv" }))}
      >
        Export
      </button>
      <AsTableRoot table={table}>
        <AsPresetPicker />
        <AsTable />
      </AsTableRoot>
    </>
  );
}
```

Next.js: `search` from `useSearchParams()` (`"?" + params`), `replace` = `router.replace(pathname + search)`. Leave out `hash` and React Router drops the `#…`. Another router hands over a query object: `parseSearch` / `stringifySearch` from `@atscript/ui-table`.

## Forms in a table

The input form of an action takes `formTypes` / `formComponents` of `<AsTableRoot>` (maps of react-form). A foreign key in a form with a table to pick from: `{ ...createDefaultTypes(), ref: AsRefPicker }`, `AsRefPicker` from this package. Edit page of a row: [react.md of the forms skill](../../atscript-ui-forms/references/react.md#edit-page-patch-cas-conflicts).

## See also

A server to copy: https://ui.atscript.dev/guide/server. Docs: https://ui.atscript.dev/api/react-table, https://ui.atscript.dev/tables/own-ui-react.
