import { memo } from "react";
import {
  AsTableRoot,
  ROW_ACTIONS_PATH,
  useAsConfirm,
  useAsRowActions,
  useAsRowCells,
  useAsSelectAll,
  useAsTable,
  useAsTableActions,
  useAsTableHeader,
  useAsTableLayout,
  useAsTableProps,
  useAsTableRows,
  useAsTableStatus,
  useTable,
  useTableContext,
  useTableNavBridge,
  useTableSearch,
  useTableState,
  type AsGrid,
  type AsRow,
  type AsRowView,
  type AsTableControls,
} from "@atscript/react-table";
import type { ColumnDef } from "@atscript/ui";
import { useMe } from "../api/me";

// Not one component with markup of ours and not one of our classes: hooks, and the markup of this
// page.

/** Our dialogs stay out; this page asks by itself. */
const NO_DIALOGS: AsTableControls = {
  filterDialog: null,
  configDialog: null,
  confirmDialog: null,
  actionFormDialog: null,
  presetDialog: null,
};
const COLUMNS = ["id", "title", "status", "priority", "estimate"];
const STATUSES = ["open", "in-progress", "done", "archived"];

export default function Page() {
  const loaded = useMe() !== undefined;
  return (
    <div data-testid="own-table" style={{ padding: "1em", overflow: "auto" }}>
      <h1>Tasks, with our own components</h1>
      {loaded && <Tasks />}
    </div>
  );
}

function Tasks() {
  const table = useTable({
    url: "/api/db/tables/tasks",
    defaultColumnNames: COLUMNS,
    defaultPagination: { page: 1, itemsPerPage: 10 },
    rowValueFn: (row) => row.id,
  });
  return (
    <AsTableRoot table={table} controls={NO_DIALOGS}>
      <Toolbar />
      <Grid />
      <Pages />
      <Question />
    </AsTableRoot>
  );
}

function Toolbar() {
  const table = useTableContext();
  const { inputProps } = useTableSearch();
  const { onKeyDown } = useTableNavBridge({ mode: "multi" });
  const status = useTableState((state) => state.filters.status);
  const selected = useTableState((state) => state.selectedCount);
  const actions = useAsTableActions();
  const { defaultAction, otherActions } = actions.resolved;
  return (
    <p>
      <label>
        Search <input {...inputProps} type="search" onKeyDown={(event) => onKeyDown(event)} />
      </label>{" "}
      <label>
        Status{" "}
        <select
          value={String(status?.[0]?.value[0] ?? "")}
          onChange={({ target }) =>
            table.setFieldFilter(
              "status",
              target.value ? [{ type: "eq", value: [target.value] }] : [],
            )
          }
        >
          <option value="">any</option>
          {STATUSES.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </label>{" "}
      <output>{selected} selected</output>{" "}
      {[...(defaultAction ? [defaultAction] : []), ...otherActions].map((action) => (
        <button
          key={action.name}
          type="button"
          aria-disabled={!!action.disabledReason}
          title={action.disabledReason}
          onClick={(event) => void actions.trigger(action, event.nativeEvent)}
        >
          {action.label}
        </button>
      ))}
    </p>
  );
}

function Grid() {
  const grid = useAsTable({ select: "multi", rowDelete: true, rowActionsColumn: "last" });
  const { columns } = useAsTableLayout(grid);
  const { rows, bodyProps } = useAsTableRows(grid);
  const { kind, error, clearFilters } = useAsTableStatus(grid);
  return (
    <div {...grid.containerProps}>
      <table {...useAsTableProps(grid)}>
        <Header grid={grid} />
        <tbody {...bodyProps}>
          {rows.map((view) => (
            <Row key={view.index} grid={grid} view={view} columns={columns} />
          ))}
        </tbody>
      </table>
      {kind === "error" && <p role="alert">{error?.message}</p>}
      {kind === "empty" && (
        <p>
          Nothing here.{" "}
          <button type="button" onClick={clearFilters}>
            Show all
          </button>
        </p>
      )}
    </div>
  );
}

const ARROWS = { asc: "▲", desc: "▼" };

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
              {column.path !== ROW_ACTIONS_PATH && (
                <button
                  type="button"
                  disabled={!column.sortable}
                  onClick={() => onSort(sort === "asc" ? "desc" : sort ? null : "asc")}
                >
                  {column.label} {sort && ARROWS[sort]}
                </button>
              )}
            </th>
          );
        })}
      </tr>
    </thead>
  );
}

interface RowProps {
  grid: AsGrid;
  view: AsRowView;
  columns: ColumnDef[];
}

const allTexts = () => true;

/** Memoized: selecting a row renders that row alone. */
const Row = memo(function Row({ grid, view, columns }: RowProps) {
  const row = view.row as AsRow;
  const cells = useAsRowCells(row, view.index, columns, allTexts);
  return (
    <tr
      {...grid.getRowProps(view)}
      style={{
        outline: view.active ? "2px solid" : undefined,
        fontWeight: view.selected ? 700 : undefined,
      }}
    >
      <td>
        <span {...grid.getSelectProps(view)} aria-label={`Task ${String(row.id)}`}>
          {view.selected ? "☑" : "☐"}
        </span>
      </td>
      {cells.map(({ path, text }) => (
        <td key={path} role="gridcell">
          {path === ROW_ACTIONS_PATH ? <RowActions row={row} /> : text}
        </td>
      ))}
    </tr>
  );
});

function RowActions({ row }: { row: AsRow }) {
  const { view, trigger } = useAsRowActions({ row });
  const actions = view.single ? [view.single] : view.menuGroups.flat();
  return actions.map((action) => (
    <button
      key={action.name}
      type="button"
      aria-disabled={!!action.disabledReason}
      title={action.disabledReason}
      onClick={(event) => {
        event.stopPropagation();
        void trigger(action, event.nativeEvent);
      }}
    >
      {action.label || action.name}
    </button>
  ));
}

function Pages() {
  const table = useTableContext();
  const { page, itemsPerPage } = useTableState((state) => state.pagination);
  const total = useTableState((state) => state.totalCount);
  const goTo = (next: number) => table.set({ pagination: { page: next, itemsPerPage } });
  const last = Math.max(1, Math.ceil(total / itemsPerPage));
  return (
    <p>
      <button type="button" disabled={page <= 1} onClick={() => goTo(page - 1)}>
        Back
      </button>{" "}
      <span>
        Page {page} of {last}
      </span>{" "}
      <button type="button" disabled={page >= last} onClick={() => goTo(page + 1)}>
        On
      </button>
    </p>
  );
}

function Question() {
  const { request, open, accept, dismiss, release } = useAsConfirm();
  if (!open || !request) return null;
  const answer = (say: () => void) => () => {
    say();
    release();
  };
  return (
    <dialog
      ref={(element) => {
        if (element && !element.open) element.showModal();
      }}
      onCancel={answer(dismiss)}
    >
      <p>{request.message}</p>
      <button type="button" onClick={answer(dismiss)}>
        No
      </button>
      <button type="button" onClick={answer(accept)}>
        Yes
      </button>
    </dialog>
  );
}
