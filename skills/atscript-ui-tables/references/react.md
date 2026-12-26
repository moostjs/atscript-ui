# Tables in React

Read [react.md of `atscript-ui`](../../atscript-ui/references/react.md) first: rules of rendering, Next.js. All facts in the other files hold here; where an example is Vue only, translate it with this table.

| There (Vue)                                                          | Here                                                                                                                                                                                                         |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `:force-filters`, `row-actions-column="last"`                        | the same prop in camelCase                                                                                                                                                                                   |
| `v-model:sorters="x"`                                                | `sorters={x} onSortersChange={setX}`; so for `filters`, `filterFields`, `grouping`, `searchTerm`, `ignoreSortersWhenSearched`, `pagination`, `columnNames`, `columnWidths`, `selectedRows`, `querySelection` |
| `:sorters="[…]"`, only the start                                     | `defaultSorters={[…]}`                                                                                                                                                                                       |
| `@action`, `@main-action`, `@row-dblclick`                           | `onAction`, `onMainAction`, `onRowDoubleClick`                                                                                                                                                               |
| `state.x.value` in a template                                        | `useTableState((state) => state.x)`                                                                                                                                                                          |
| `state.x.value` in an event                                          | `table.getState().x`                                                                                                                                                                                         |
| `state.sorters.value = […]`                                          | `table.set({ sorters: […] })`                                                                                                                                                                                |
| `state.query()`, `state.setFieldFilter(…)`, `state.preset.apply(id)` | `table.query()`, `table.setFieldFilter(…)`, `table.preset.apply(id)`                                                                                                                                         |
| `state.actions.trigger(action, { row })`                             | `trigger` of `useTableActions()`, or `table.actions.trigger(…)`                                                                                                                                              |
| `useTableContext().state`                                            | `useTableContext()` is the handle itself                                                                                                                                                                     |
| slot `#cell-id`, `#header-due`                                       | `cells={{ id: ({ value, row }) => … }}`, `headers={{ due: ({ column }) => … }}` on `<AsTable>`                                                                                                               |
| other slots                                                          | `render…` props: [customization.md](customization.md#around-the-rows)                                                                                                                                        |
| `useCellText().cellText(row, column)`                                | the hook `useCellText(row, column)`; `useCellItems(row, column)` for a list                                                                                                                                  |
| `state.cellStatus(row, column)`                                      | the hook `useCellStatus(row, column)`                                                                                                                                                                        |
| `provideCellLocale({ language, timezone })`                          | `<AsCellLocaleProvider locale timeZone>`                                                                                                                                                                     |
| `provide(AS_PRESETS_APP, "shop")`                                    | `<AsPresetsAppProvider app="shop">`                                                                                                                                                                          |
| `useTableUrlQuery(route, router)` + `v-model:url-query`              | `{...useTableUrlQuery({ search, replace })}`                                                                                                                                                                 |
| `TVueTableActionInfo`, `TAsTableControls`                            | `TTableActionInfo`, `AsTableControls`                                                                                                                                                                        |

## Rules

| #   | Rule                                                                                                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **Reading**: one `useTableState` for each value, or a new object of values. Without a function it renders at every change of the table. `getState()` is for events, never while rendering.                               |
| 2   | **`types`, `components`, `controls`, `cells`, `headers`, `preset`, column lists live outside of the component** (or in `useMemo`). Row functions (`rowClass`, `rowSelectable`) and callbacks may be new at every render. |
| 3   | `queryFn`, `rowValueFn`, `resolveHref`: the last one is called, if there was one at the first render. A new `queryFn` alone loads nothing.                                                                               |
| 4   | **Another `url`, `preset` or `limit` needs another `key`** on `<AsTableRoot>`, or on the component that calls `useTable`.                                                                                                |
| 5   | The table changes first and calls `on…Change` after it: a callback that does nothing undoes nothing.                                                                                                                     |
| 6   | One handle belongs to one `<AsTableRoot>`.                                                                                                                                                                               |
| 7   | Types of a row: `<AsTable<Order> …>`, `<AsTableRoot<Order> …>`, `defineCells<typeof Order>(…)`. They are taken as said, not checked.                                                                                     |

## The page around the table

A heading with the number, a refresh, the address and an export, all outside of the table:

```tsx
// src/orders-page.tsx
import {
  AsFilters,
  AsTable,
  AsTableRoot,
  createDefaultCellTypes,
  downloadExport,
  useTable,
  useTableExport,
  useTableState,
  useTableUrlQuery,
} from "@atscript/react-table";
import { useLocation, useNavigate } from "react-router";
import { TablePages } from "./table-pages";

const types = createDefaultCellTypes();

export function OrdersPage() {
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const urlQuery = useTableUrlQuery({
    search,
    replace: (search) => navigate({ search, hash }, { replace: true }),
  });
  const table = useTable({
    url: "/api/orders",
    rowValueFn: (row) => row.id,
    defaultFilterFields: ["status"],
    ...urlQuery,
  });
  const total = useTableState((state) => state.totalCount, table);
  const { exportRows, exporting } = useTableExport(table);

  async function save() {
    try {
      downloadExport(await exportRows({ filename: "orders.csv", csv: { bom: true } }));
    } catch {
      alert("The export did not work.");
    }
  }

  return (
    <>
      <h1>Orders ({total})</h1>
      <button type="button" onClick={() => table.showConfigDialog()}>
        Settings
      </button>
      <button type="button" disabled={exporting} onClick={() => void save()}>
        Export
      </button>
      <AsTableRoot table={table} types={types}>
        <AsFilters />
        <AsTable select="multi" />
        <TablePages />
      </AsTableRoot>
    </>
  );
}
```

**A table to pick from in a form**: `types={{ ...createDefaultTypes(), ref: AsRefPicker }}`, `AsRefPicker` from this package (Vue: from `@atscript/vue-table`): [pickers.md](../../atscript-ui-forms/references/pickers.md).
