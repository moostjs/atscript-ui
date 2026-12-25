---
description: Render your own table element with React - selection, keyboard, columns and row actions from hooks, markup of yours.
framework: react
counterpart: /tables/own-table-vue
---

# Your Own `<table>` with React

Build the `<table>` yourself when `<AsTable>` cannot give you the markup you need. First look at
[Replace Parts of a Table](/tables/customization): often one cell or a class is enough.

`useAsTableGrid` is `<AsTable>` without its markup: selection, keyboard, columns and their widths, row actions. It returns a
**grid**. Give it to the components of your table, and read in each one only the part that it shows:

```tsx
// src/OrdersTable.tsx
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
      {kind === "empty" && (
        <p>
          No orders here. <button onClick={clearFilters}>Show all</button>
        </p>
      )}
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
                  {column.label} {sort && (sort === "asc" ? "▲" : "▼")}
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

const always = () => true;

interface RowProps {
  grid: AsGrid;
  view: AsRowView;
  columns: ColumnDef[];
}

const Row = memo(function Row({ grid, view, columns }: RowProps) {
  const row = view.row as AsRow;
  const cells = useAsRowCells(row, view.index, columns, always);
  return (
    <tr {...grid.getRowProps(view)} className={view.active ? "active" : undefined}>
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
      disabled={!!action.disabledReason}
      title={action.disabledReason}
      onClick={(event) => {
        event.stopPropagation();
        void trigger(action, event);
      }}
    >
      {action.label}
    </button>
  ));
}
```

```tsx
// src/OrdersPage.tsx
import { AsFilters, AsTableRoot } from "@atscript/react-table";
import { OrderPages } from "./OrderPages";
import { OrdersTable } from "./OrdersTable";

export const OrdersPage = () => (
  <AsTableRoot url="/api/orders" limit={10}>
    <AsFilters />
    <OrdersTable />
    <OrderPages />
  </AsTableRoot>
);
```

`OrderPages` is in [Your Own Table UI](/tables/own-ui#pages).

## Rules

- **Pass on the props of the grid**: `containerProps`, `bodyProps`, `getRowProps`, `getHeaderProps`, `getSelectProps`. They
  hold the roles for screen readers, the keyboard and the clicks. Write your own `className` after them.
- **`memo` around the row.** A click on one row then renders only that row: its `view` is the same object for as long as it
  says the same.
- **`key={view.key}`** belongs to the row, so that the text in an input of a cell goes with it after a sort. The table knows
  a row by `@meta.id`, or by `rowValueFn`. Without both, the key is that of the place.
- **Run actions with `trigger`.** It asks, shows the form and follows a link, as our cell does.
- **Define functions such as `always` outside** of your components.

## Cells {#cells}

`useAsRowCells` gives the text our cells show, and in `attributes` the classes, styles and attributes from
[`@ui.table.*`](/tables/annotations). Its last argument says for a column whether you want the text. For a column that you
show with its component, return `false`, and take the component from `useAsCellComponents(columns)`.

## Buttons for the selected rows {#toolbar}

`useAsActionsToolbar()` has the actions that fit the selection, for a toolbar above the table: `resolved.defaultAction` and
`resolved.otherActions`. Inside `<AsTableRoot>` it works in every component.

## Many rows without pages {#window}

`useAsWindowTableGrid` does the same for a table that [scrolls through all rows](/tables/window-table). Two things are
different:

- Use `key={view.slot}`. When the user scrolls, the elements then show other rows, and none is made anew. Use `view.key`
  when a cell keeps something, such as the text of an input.
- A view without a `row` is still loading. Show an empty row of the same height.

## Next steps

- [Your Own Table UI](/tables/own-ui): cards, filters and pages
- [Dialogs of Your Own](/tables/own-dialogs)
- [Table State & Hooks](/api/react-table-state): all hooks and types
