# Your own rows in React

Rules, filters and the list of helpers: [own-ui.md](own-ui.md). Names: [react.md](react.md).

## Cards and a filter

```tsx
// src/order-cards.tsx
import { AsTableRoot, useTableContext, useTableState } from "@atscript/react-table";
import { TablePages } from "./table-pages";

const FIELDS = ["id", "status", "total", "due"]; // every field that is shown

export function OrderCards() {
  return (
    <AsTableRoot url="/api/orders" alwaysSelected={FIELDS} limit={12}>
      <StatusFilter />
      <Cards />
      <TablePages />
    </AsTableRoot>
  );
}

function StatusFilter() {
  const table = useTableContext();
  const status = useTableState((state) => state.filters.status?.[0]?.value[0]);
  return (
    <select
      aria-label="Status"
      value={String(status ?? "")}
      onChange={({ target: { value } }) =>
        table.setFieldFilter("status", value ? [{ type: "eq", value: [value] }] : [])
      }
    >
      <option value="">Any status</option>
      <option value="open">Open</option>
      <option value="paid">Paid</option>
    </select>
  );
}

function Cards() {
  const table = useTableContext();
  const orders = useTableState((state) => state.results);
  const loading = useTableState((state) => state.loading);
  const noTable = useTableState((state) => state.metadataError);
  const failed = useTableState((state) => state.queryError);

  if (noTable) return <p role="alert">The orders did not load.</p>;
  if (failed) {
    return (
      <p role="alert">
        The orders did not load. <button onClick={() => table.query()}>Try again</button>
      </p>
    );
  }
  if (!loading && orders.length === 0) return <p>No orders here.</p>;
  return (
    <ul aria-busy={loading}>
      {orders.map((order) => (
        <li key={String(order.id)}>
          Order {String(order.id)}: {String(order.status)}, {String(order.total)} EUR
        </li>
      ))}
    </ul>
  );
}
```

## A `<table>` of your own

`useAsTableGrid(options)` is `<AsTable>` without markup: selection, keyboard, columns, widths, row actions. Its options are the props of `<AsTable>` that say how it behaves. Read each part in the component that shows it.

```tsx
// src/orders-table.tsx, inside <AsTableRoot>
import { memo } from "react";
import {
  ROW_ACTIONS_PATH,
  useAsRowActions,
  useAsRowCells,
  useAsSelectAll,
  useAsTableGrid,
  useAsTableHeader,
  useAsTableLayout,
  useAsTableProps,
  useAsTableRows,
  useAsTableStatus,
  type AsGrid,
  type AsRow,
  type AsRowView,
  type ColumnDef,
} from "@atscript/react-table";

export function OrdersTable() {
  const grid = useAsTableGrid({ select: "multi", rowActionsColumn: "last" });
  const { columns } = useAsTableLayout(grid);
  const { rows, bodyProps } = useAsTableRows(grid);
  const { kind, error, clearFilters } = useAsTableStatus(grid);
  return (
    <div {...grid.containerProps} style={{ overflow: "auto" }}>
      <table {...useAsTableProps(grid)}>
        <Header grid={grid} />
        <tbody {...bodyProps}>
          {rows.map((view) => (
            <Row key={view.key} grid={grid} view={view} columns={columns} />
          ))}
        </tbody>
      </table>
      {kind === "error" && <p role="alert">{error?.message}</p>}
      {kind === "empty" && <button onClick={clearFilters}>No orders here. Show all</button>}
    </div>
  );
}

function Header({ grid }: { grid: AsGrid }) {
  const { cells } = useAsTableHeader(grid);
  const { state, controlProps } = useAsSelectAll(grid);
  return (
    <thead>
      <tr>
        <th>{state && <span {...controlProps}>{state === "all" ? "☑" : "☐"}</span>}</th>
        {cells.map((view) => {
          const { column, sort } = view;
          const { onSort } = grid.getColumnHandlers(column);
          return (
            <th key={column.path} {...grid.getHeaderProps(view)}>
              {column.sortable ? (
                <button onClick={() => onSort(sort === "asc" ? "desc" : "asc")}>
                  {column.label}
                </button>
              ) : (
                column.label
              )}
            </th>
          );
        })}
      </tr>
    </thead>
  );
}

const always = () => true; // the same function at every render

interface RowProps {
  grid: AsGrid;
  view: AsRowView;
  columns: ColumnDef[];
}

const Row = memo(function Row({ grid, view, columns }: RowProps) {
  const row = view.row as AsRow;
  const cells = useAsRowCells(row, view.index, columns, always);
  return (
    <tr {...grid.getRowProps(view)}>
      <td>
        <span {...grid.getSelectProps(view)} aria-label={`Select order ${String(row.id)}`}>
          {view.selected ? "☑" : "☐"}
        </span>
      </td>
      {cells.map(({ path, text, attributes }) => (
        <td key={path} {...attributes}>
          {path === ROW_ACTIONS_PATH ? <RowActions row={row} /> : text}
        </td>
      ))}
    </tr>
  );
});

function RowActions({ row }: { row: AsRow }) {
  const { view, trigger } = useAsRowActions({ row });
  return view.menuGroups.flat().map((action) => (
    <button
      key={action.name}
      aria-disabled={!!action.disabledReason}
      title={action.disabledReason}
      onClick={(event) => {
        event.stopPropagation(); // else the click also selects the row
        void trigger(action, event);
      }}
    >
      {action.label}
    </button>
  ));
}
```

- **Spread every props object of the grid**: roles, keyboard and clicks are in them. Your `className` stands after it.
- `memo` on the row: its `view` is the same object while it says the same, so a click renders one row.
- `key={view.key}` belongs to the row, by `@meta.id` or `rowValueFn`; without both, to the place.
- A column shown with its component: return `false` for it in the last argument of `useAsRowCells`, and take the component from `useAsCellComponents(columns)`.
- Many rows without pages: `useAsWindowTableGrid`, `key={view.slot}` (`view.key` when a cell keeps something), and an empty row of the same height for a view without `row`.
- Rows without this hook (a list with checkboxes): call `useTableRenderer({ select: "multi", rowActionsColumn: "last" })` once, else there are no actions of a row and no "all matching rows".

## A dialog

```tsx
// src/confirm-dialog.tsx
import { useAsConfirm, type AsTableControls } from "@atscript/react-table";

// outside of the component, so that it runs once
const openModal = (dialog: HTMLDialogElement) => {
  dialog.showModal();
  return () => dialog.close(); // gives the focus back
};

function ConfirmDialog() {
  const { request, isOpen, accept, dismiss, release } = useAsConfirm();
  if (!isOpen || !request) return null;
  const answer = (say: () => void) => () => {
    say();
    release(); // the dialog is off the page; after its fade-out, if it has one
  };
  return (
    <dialog ref={openModal} aria-label="Please confirm" onCancel={answer(dismiss)}>
      <p>{request.message}</p>
      <button onClick={answer(dismiss)}>No</button>
      <button onClick={answer(accept)}>Yes</button>
    </dialog>
  );
}

export const controls: AsTableControls = { confirmDialog: ConfirmDialog };
```

The other dialogs and their hooks: [customization.md](customization.md#dialogs-menus-and-controls). A cell for the actions of a row (`controls.rowActions`) gets `{ row, pk, actions, cellProps }`: `useAsRowActions({ row, pk, actions })` has `view.menuGroups` and `trigger`; it makes the `<td {...cellProps}>` and stops the click.

## Hooks for single parts

Toolbar `useAsActionsToolbar()`; filter bar `useAsFilterBar()`, `useAsFilterField(column)`; its filters in words `useFilterSummary()` (`<AsFilters fold>` is our bar as one such line, folded below 640 px; `folded` with `onFoldedChange`, `renderFoldTrigger`); a filter in a dialog `useTableFilter(column)`; words of a chip `useConditionFormat()`; menu of views `useAsPresetPicker()`; totals and groups `useTableTotals()`, `useTableGroups()` ([totals.md](totals.md)); line for all matching rows `useAsSelectionBanner("page")`; export with progress and cancel `useAsExportButton(options)`; a table to pick from `useValueHelpTable(info, { onPick })`. Each takes the handle as its last argument when used outside of the table, and its members are in the type `Use…Return`.
