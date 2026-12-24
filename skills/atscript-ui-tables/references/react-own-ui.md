A React table without `<AsTable>` (a "renderless" one): cards, a `<table>` of your own, own filters and dialogs. `<AsTableRoot>` keeps filters, sorting, paging, selection, actions, presets, the address. Start from [react.md](react.md).

## Handle and state

- `useTableContext()` inside `<AsTableRoot>`, or `useTable(options)` around it: the handle, one object for good (that of `useTable` with `rows`: another one when the rows are others). It acts: `set`, `query`, `setFieldFilter`, `clearSelection`, `actions.trigger`, `preset.apply`, `showConfigDialog`, `prompt`.
- `useTableState(select, table?)`: what shows. Select a part, one hook per part.
- `table.set` writes `filters`, `residualFilters`, `filterFields`, `sorters`, `columnNames`, `columnWidths`, `pagination`, `searchTerm`, `selectedRows`, `querySelection`, `configDialogOpen`, … in one go; one request follows.

## Cards, own search and filter

```tsx
import { AsTableRoot, useTableContext, useTableSearch, useTableState } from "@atscript/react-table";

const FIELDS = ["avatar", "name"]; // rows carry visible columns only

export function Users() {
  return (
    <AsTableRoot url="/api/db/tables/users" alwaysSelected={FIELDS} limit={12}>
      <Search />
      <StatusFilter />
      <Cards />
    </AsTableRoot>
  );
}

function Search() {
  const { inputProps } = useTableSearch();
  return <input type="search" aria-label="Search" {...inputProps} />;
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
      <option value="active">Active</option>
    </select>
  );
}

function Cards() {
  const users = useTableState((state) => state.results);
  const querying = useTableState((state) => state.querying);
  const error = useTableState((state) => state.queryError ?? state.metadataError);
  if (error) return <p role="alert">{error.message}</p>;
  return (
    <section aria-busy={querying}>
      {users.map((user) => (
        <article key={String(user.id)}>{String(user.name)}</article>
      ))}
    </section>
  );
}
```

## A `<table>` of your own

`useAsTableGrid(options)` is `<AsTable>` without markup. It returns a grid, the same object at every render while `select` is the same (with `rows`, of its own or of `useTable`: while the rows are the same ones too); each part of it is read with a hook in the component that shows it.

```tsx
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
import { memo } from "react";

/** Inside `<AsTableRoot>`. */
export function Grid() {
  const grid = useAsTableGrid({ select: "multi", rowActionsColumn: "last" });
  const { columns } = useAsTableLayout(grid);
  const { rows, bodyProps } = useAsTableRows(grid);
  const { kind, error, retry, clearFilters } = useAsTableStatus(grid);
  return (
    <div {...grid.containerProps} className="scroll-box">
      <table {...useAsTableProps(grid)}>
        <Header grid={grid} />
        <tbody {...bodyProps}>
          {rows.map((view) => (
            <Row key={view.key} grid={grid} view={view} columns={columns} />
          ))}
        </tbody>
      </table>
      {kind === "error" && <button onClick={retry}>{error?.message}</button>}
      {kind === "empty" && <button onClick={clearFilters}>Nothing here. Show all</button>}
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
        <span {...grid.getSelectProps(view)} aria-label="Select row">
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

| #   | Rule                                                                                                                                                                                                                                                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Spread every props object of the grid (`containerProps`, `bodyProps`, `getRowProps`, `getHeaderProps`, `getSelectProps`): roles, keyboard, handlers. Your `className` after it.                                                                                         |
| 2   | One `useAsTableGrid` per table. Without pages: `useAsWindowTableGrid`, rows with `key={view.slot}`, and a placeholder for a view without `row` (loading). A cell that keeps something (an input): `key={view.key}` in both, the row's own by `@meta.id` / `rowValueFn`. |
| 3   | `memo` on the row: a `view` stays the same object while it says the same, so a selected row renders alone.                                                                                                                                                              |
| 4   | Components in cells: `withText` says `false` for these columns, `useAsCellComponents(columns)` has the component by path.                                                                                                                                               |
| 5   | Rows without `useAsTableGrid` (a list, a map) that offer selection or row actions: call `useTableRenderer({ select, rowActionsColumn })`, else per-row actions and "select all matching" don't work.                                                                    |
| 6   | Run actions with `trigger` (asks, opens the input form, follows links, refuses a disabled one), never `invoke` from a button.                                                                                                                                           |

## Own dialogs

One in `controls` takes the place of ours, `null` leaves it out. It is mounted all the time, gets no props, and asks a hook whether it is open:

```tsx
import { AsTable, AsTableRoot, useAsConfirm, type AsTableControls } from "@atscript/react-table";

/** Outside of the component, so that it runs once. */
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
    <dialog ref={openModal} onCancel={answer(dismiss)}>
      <p>{request.message}</p>
      <button onClick={answer(dismiss)}>No</button>
      <button onClick={answer(accept)}>Yes</button>
    </dialog>
  );
}

const controls: AsTableControls = { confirmDialog: ConfirmDialog };

export const Tasks = () => (
  <AsTableRoot url="/api/db/tables/tasks" controls={controls}>
    <AsTable rowActionsColumn="last" />
  </AsTableRoot>
);
```

| Control            | Hook                   | Open when                                           |
| ------------------ | ---------------------- | --------------------------------------------------- |
| `confirmDialog`    | `useAsConfirm()`       | `isOpen`                                            |
| `actionFormDialog` | `useAsActionForm()`    | `isOpen`                                            |
| `filterDialog`     | `useAsFilterDialog()`  | `useTableState((s) => s.filterDialogColumn)` is set |
| `configDialog`     | `useAsConfigDialog()`  | `useTableState((s) => s.configDialogOpen)`          |
| `presetDialog`     | `useAsPresetManager()` | `useTableState((s) => s.preset.dialogOpen)`         |

`useAsFilterDialog` and `useAsConfigDialog` copy what they edit when their component mounts: call them in a component rendered only while open.

## More hooks

Toolbar: `useAsActionsToolbar()` (`resolved.defaultAction`, `resolved.otherActions`, `trigger`, `isRunning`). Filter bar: `useAsFilterBar()`, `useAsFilterField(column)`, `useTableFilter(column)` (a draft with `apply()`), `useConditionFormat()` (words of chips). Banner of select-all-matching: `useAsSelectionBanner("page")`. Presets: `useAsPresetPicker()`, `usePresets({ url, tableKey })` without a table. A dictionary as a table: `useValueHelpTable(info, { onPick })`, `<AsValueHelpDialog>`. Settings of the user: `useAppPrefs({ url })`.

## See also

https://ui.atscript.dev/tables/own-ui-react.
