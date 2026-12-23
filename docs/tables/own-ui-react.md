---
outline: deep
framework: react
counterpart: /tables/own-ui
---

# Your Own Table UI with React

`<AsTableRoot>` has everything a table does — filters, sorting, paging, selection, actions, presets, the
address — and renders nothing of it but its dialogs. Our components are made of public hooks, and what is inside
is up to you: our components, yours, or both. A table without `<AsTable>` is a **renderless** one.

| You want                                | Take                                                                             |
| --------------------------------------- | -------------------------------------------------------------------------------- |
| Other cells or headers                  | `cells`, `types`, `components`: [Custom Cells](/tables/custom-cells)             |
| Another dialog, menu or row action cell | the `controls` map: [Customization](/tables/customization#controls-map-controls) |
| Cards, a list, a map                    | `useTableState`: [below](#cards-or-a-list)                                       |
| A `<table>` of your own                 | `useAsTableGrid` and the hooks around it: [below](#a-table-of-your-own)          |
| Buttons around the table                | the handle of the table: [below](#the-handle-and-the-state)                      |

## The handle and the state

There are two sides to a table:

- **The handle** does things: `table.set({ searchTerm: "bolt" })`, `table.query()`, `table.clearSelection()`. Get
  it with `useTableContext()` inside `<AsTableRoot>`: the same object at every render, so it is safe in the
  dependencies of an effect. So is the one `useTable` returns, but for a table with `rows`: that is another object
  when the rows are others.
- **The state** is what the table shows. Read it with `useTableState`; with a function that selects a part, the
  component renders again only when that part changes. It may be a new object of several values.

```tsx
import { useTableContext, useTableState } from "@atscript/react-table";

function SelectionInfo() {
  const table = useTableContext();
  const count = useTableState((state) => state.selectedCount);
  if (count === 0) return null;
  return (
    <p>
      {count} selected <button onClick={() => table.clearSelection()}>Clear</button>
    </p>
  );
}
```

`table.set` writes any of `filters`, `residualFilters`, `filterFields`, `sorters`, `columnNames`, `columnWidths`,
`pagination`, `searchTerm`, `ignoreSortersWhenSearched`, `selectedRows`, `querySelection`, `topIndex`,
`configDialogOpen` and `configTab`; what you leave out stays. Never call `query()` after it: the table asks for the
rows itself, once for all changes made together.

In an event handler `table.getState()` is the state at that moment. While rendering, use `useTableState`: a value
read from `getState()` there does not make the component render again.

### From outside of the table

A component around `<AsTableRoot>` makes the table itself, with the same options, and hands it over:

```tsx
import { AsTable, AsTableRoot, useTable, useTableState } from "@atscript/react-table";

export function ProductsPage() {
  const table = useTable({ url: "/db/tables/products", limit: 50 });
  const total = useTableState((state) => state.totalCount, table);
  return (
    <>
      <header>
        <h1>Products ({total})</h1>
        <button onClick={() => table.showConfigDialog()}>Settings</button>
      </header>
      <AsTableRoot table={table}>
        <AsTable />
      </AsTableRoot>
    </>
  );
}
```

One handle belongs to one `<AsTableRoot>`. `useTableState` and the other hooks take the handle as their last
argument; inside `<AsTableRoot>` leave it out.

### Models your page holds

Each part of the state can be a prop of `<AsTableRoot>` or an option of `useTable`, with the names React gives such
pairs:

| Value                                     | At the start             | Told of a change          |
| ----------------------------------------- | ------------------------ | ------------------------- |
| `filters`, `filterFields`                 | `defaultFilters`, …      | `onFiltersChange`, …      |
| `sorters`                                 | `defaultSorters`         | `onSortersChange`         |
| `columnNames`, `columnWidths`             | `defaultColumnNames`, …  | `onColumnNamesChange`, …  |
| `pagination`                              | `defaultPagination`      | `onPaginationChange`      |
| `searchTerm`, `ignoreSortersWhenSearched` | `defaultSearchTerm`, …   | `onSearchTermChange`, …   |
| `selectedRows`, `querySelection`          | `defaultSelectedRows`, … | `onSelectedRowsChange`, … |

```tsx fragment
const [sorters, setSorters] = useState<SortControl[]>([{ field: "name", direction: "asc" }]);

<AsTableRoot url="/db/tables/products" sorters={sorters} onSortersChange={setSorters}>
  <AsTable />
</AsTableRoot>;
```

**The table owns its state.** It changes at once, and `on…Change` tells you after it did. So an `on…Change` that
does nothing undoes nothing, unlike with an `<input>`. To take a change back or to change it, write it into the
table, which works inside `on…Change` too:

```tsx fragment
const table = useTable({
  url: "/db/tables/products",
  onSortersChange(sorters) {
    // At most one sorter.
    if (sorters.length > 1) table.set({ sorters: sorters.slice(-1) });
  },
});
```

### Which options follow the last render

| Option                                                                                                                                                                                                      | A new value                                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `forceFilters`, `forceSorters`, `alwaysSelected`, `rows`, `blockQuery`, `rowActions`, `selectAllMatching`, `timeZone`, `weekStart`, `refreshOnAction`                                                       | is used at once                                                                                 |
| every `on…` function                                                                                                                                                                                        | is called from then on; it may be a new function at every render                                |
| `queryFn`, `rowValueFn`, `resolveHref`                                                                                                                                                                      | the same, for a table that had the option at its first render. One that comes later is not used |
| `url`, `limit`, `columns`, `searchPaths`, `localSort`, `queryOnMount`, `blockSize`, `dragReleaseDebounceMs`, `selectionPersistence`, `preset`, `displayColumns`, `clientFactory`, `metaKey`, `urlQuerySync` | is not read: they belong to the table. Give `<AsTableRoot>` another `key`                       |

In development the console says when one of the last row has changed, or when a function of the row above it comes later or goes.

Rows made while rendering, `rows={orders.map(toRow)}`, are other rows at every render, and each of them renders
again. Make them with `useMemo`: `useMemo(() => orders.map(toRow), [orders])`. With functions or elements in them
it is a must: see [When a component renders without end](/guide/react-renders#when-a-component-renders-without-end).

## Cards, or a list

Rows have the fields of the visible columns only; `alwaysSelected` asks for the ones your markup needs:

```tsx
import { AsFilters, AsTableRoot, useTableState } from "@atscript/react-table";
import { TablePagination } from "./TablePagination";

const FIELDS = ["avatar", "firstName", "lastName"];

export function UsersPage() {
  return (
    <AsTableRoot url="/db/users" alwaysSelected={FIELDS} limit={12}>
      <div className="filters">
        <AsFilters />
      </div>
      <UserCards />
      <TablePagination />
    </AsTableRoot>
  );
}

function UserCards() {
  const users = useTableState((state) => state.results);
  const querying = useTableState((state) => state.querying);
  return (
    <section aria-busy={querying}>
      {users.map((user) => (
        <article key={String(user.id)}>
          <img src={String(user.avatar)} alt="" />
          <h3>
            {String(user.firstName)} {String(user.lastName)}
          </h3>
        </article>
      ))}
    </section>
  );
}
```

## A table of your own

`useAsTableGrid` is `<AsTable>` without its markup: selection, keyboard, the order and the width of the columns, the
column for the row actions. It returns a **grid**, the same object at every render while `select` is the same, or with `rows` for as long as they are the same ones too. What the grid shows is read with
a hook for each part, in the component that shows it, so that a selected row does not render the header.

```tsx
import { memo } from "react";
import {
  AsTableRoot,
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
  useTableSearch,
  type AsGrid,
  type AsRow,
  type AsRowView,
  type ColumnDef,
} from "@atscript/react-table";
import { TablePagination } from "./TablePagination";

export function TasksPage() {
  return (
    <AsTableRoot url="/db/tables/tasks" limit={10}>
      <Search />
      <Grid />
      <TablePagination />
    </AsTableRoot>
  );
}

function Search() {
  const { inputProps } = useTableSearch();
  return <input type="search" aria-label="Search" {...inputProps} />;
}

function Grid() {
  const grid = useAsTableGrid({ select: "multi", rowActionsColumn: "last" });
  const { columns } = useAsTableLayout(grid);
  const { rows, bodyProps } = useAsTableRows(grid);
  const { kind, error, clearFilters } = useAsTableStatus(grid);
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
      {kind === "error" && <p role="alert">{error?.message}</p>}
      {kind === "empty" && (
        <p>
          Nothing here. <button onClick={clearFilters}>Show all</button>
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

- **Spread the props the grid gives**: `containerProps`, `bodyProps`, `getRowProps`, `getHeaderProps`, `getSelectProps`.
  They have the roles, the keyboard and the handlers. Your own class comes after them.
- **`memo` on the row** makes a click on one row render that row alone: a row's `view` stays the same object for as
  long as it says the same.
- **`key={view.key}`** is the row's own: what a cell of yours keeps, such as the text of an input, goes with the row
  after a sort. The table knows a row by `@meta.id` or `rowValueFn`; without either the key is that of the place.
- **`useAsRowCells`** gives the texts our cells show, and in `attributes` what `@ui.table.classes`, `styles` and
  `attr` say. For a cell with a component, pass a function that says `false` for its column (define it outside, as
  `always` here), and take the component from `useAsCellComponents(columns)`.
- **`trigger`** runs an action as our cell does: it asks, shows the form of an action with an input, follows a link.
- **`useAsActionsToolbar()`** has the actions for a toolbar: `resolved.defaultAction` and `resolved.otherActions`
  follow the selection.

`useAsWindowTableGrid` does the same for a table without pages, such as `<AsWindowTable>`. Render its rows with
`key={view.slot}`: a scroll then changes what the elements show, and makes none. Take `view.key` when a cell keeps
something. A view without a `row` is still loading: show a placeholder.

## Filters of your own

One value needs no more than the handle:

```tsx
import { useTableContext, useTableState } from "@atscript/react-table";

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
      <option value="done">Done</option>
    </select>
  );
}
```

A dialog edits a copy of the filter, which `useTableFilter(column)` makes, and `apply()` writes. `useAsFilterBar()` has the
fields of the filter bar, `useAsFilterField(column)` one of them with its chips and its dropdown, and
`useConditionFormat()` the words of a chip. See [Filtering](/tables/filtering).

## Dialogs of your own

`<AsTableRoot>` brings the dialogs of the table. One given in `controls` takes the place of ours, and `null` leaves
it out. Yours is on the page all the time and gets no props: a hook says when it is open.

The examples of these pages use the `<dialog>` of the browser, in a component of its own:

```tsx
// Modal.tsx
import { useEffect, useRef, type ReactNode } from "react";

interface ModalProps {
  label: string;
  /** Escape was pressed. */
  onCancel: () => void;
  children: ReactNode;
}

export function Modal({ label, onCancel, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={label} onCancel={onCancel}>
      {children}
    </dialog>
  );
}
```

The question before an action:

```tsx
import { AsTable, AsTableRoot, useAsConfirm, type AsTableControls } from "@atscript/react-table";
import { Modal } from "./Modal";

function ConfirmDialog() {
  const { request, isOpen, accept, dismiss, release } = useAsConfirm();
  if (!isOpen || !request) return null;
  const answer = (say: () => void) => () => {
    say();
    release();
  };
  return (
    <Modal label="Please confirm" onCancel={answer(dismiss)}>
      <p>{request.message}</p>
      <button onClick={answer(dismiss)}>No</button>
      <button onClick={answer(accept)}>Yes</button>
    </Modal>
  );
}

const controls: AsTableControls = { confirmDialog: ConfirmDialog };

export const Tasks = () => (
  <AsTableRoot url="/db/tables/tasks" controls={controls}>
    <AsTable rowActionsColumn="last" />
  </AsTableRoot>
);
```

`release()` says that the dialog is out of the page. A dialog that fades out calls it at the end, and shows `request`
until then.

| Dialog             | Its hook               | It is open when                                                  |
| ------------------ | ---------------------- | ---------------------------------------------------------------- |
| `confirmDialog`    | `useAsConfirm()`       | `isOpen`                                                         |
| `actionFormDialog` | `useAsActionForm()`    | `isOpen`                                                         |
| `filterDialog`     | `useAsFilterDialog()`  | `useTableState((state) => state.filterDialogColumn)` is a column |
| `configDialog`     | `useAsConfigDialog()`  | `useTableState((state) => state.configDialogOpen)`               |
| `presetDialog`     | `useAsPresetManager()` | `useTableState((state) => state.preset.dialogOpen)`              |

`useAsFilterDialog` and `useAsConfigDialog` take a copy of what is edited when their component comes onto the page.
So call them in a component you render only while the dialog is open.

Your own code can ask too: `if (await table.prompt("Discard the changes?")) …`.

## When a request fails

The rows of a failed request are missing, and `<AsTable>` says so. For a message elsewhere, `onError` is called once
for each failure:

```tsx fragment
<AsTableRoot
  url="/db/tables/products"
  onError={(error, kind) => {
    if (kind === "dialog") showToast("This did not load. Please reload the page.");
    else showToast(error.message);
  }}
>
  <AsTable />
</AsTableRoot>
```

| `kind`                       | What failed                                                          |
| ---------------------------- | -------------------------------------------------------------------- |
| `"initial"`                  | The first request for rows                                           |
| `"query"`                    | A later request for rows                                             |
| `"queryNext"`, `"loadRange"` | More rows, or a block of a window table                              |
| `"dialog"`                   | The code of a dialog could not be loaded, so the dialog did not open |

When the table itself cannot be read (its `/meta`), the error is `metadataError` in the state, and `<AsTable>` shows
it; `onError` is not called.

The code of the larger dialogs is a chunk of its own, and loading it fails when the network is gone, or when a new
release of your app has removed the old files. Opening the dialog again asks for it again; but browsers remember that
a module failed, so with a bundler that uses native modules, such as Vite, only loading the page anew helps.
Without `onError` the errors go to the console.

## Next steps

- [`@atscript/react-table`](/api/react-table) — every hook, component and type.
- [Customization](/tables/customization) — maps and render props, when `<AsTable>` stays.
- [URL State](/tables/url-state), [Presets](/tables/presets), [Export](/tables/export) — with hooks of their own.
