import { memo } from "react";
import {
  AsTableRoot,
  ROW_ACTIONS_PATH,
  useAsRowActions,
  useAsRowCells,
  useAsTableLayout,
  useAsTableProps,
  useAsTableRows,
  useAsWindowTableGrid,
  type AsGrid,
  type AsRow,
  type AsRowView,
  type ColumnDef,
  type LocalRowAction,
} from "@atscript/react-table";

// A window table with the markup of this page: a row's elements stay in their place, and show
// another row after a scroll.

const column = (path: string, label: string, order: number): ColumnDef => ({
  path,
  label,
  type: "text",
  sortable: false,
  filterable: false,
  nullable: false,
  order,
});
const COLUMNS = [column("id", "ID", 0), column("name", "Name", 1)];
const PEOPLE: AsRow[] = Array.from({ length: 1000 }, (_, i) => ({
  id: `r${i}`,
  name: `Person ${i}`,
}));
const ACTIONS: LocalRowAction[] = [
  { name: "open", label: "Open", href: (row) => `/people/${String(row.id)}` },
  { name: "mail", label: "Mail", href: (row) => `mailto:${String(row.id)}@example.com` },
];

export default function Page() {
  return (
    <main style={{ padding: "1em" }}>
      <h1>People, in a window</h1>
      <AsTableRoot rows={PEOPLE} columns={COLUMNS} rowActions={{ extra: ACTIONS }}>
        <Grid />
      </AsTableRoot>
    </main>
  );
}

function Grid() {
  const grid = useAsWindowTableGrid({ rows: 8, rowHeight: 32, rowActionsColumn: "last" });
  const { columns } = useAsTableLayout(grid);
  const { rows, bodyProps } = useAsTableRows(grid);
  return (
    <div {...grid.outerProps} style={{ display: "flex" }}>
      <div {...grid.containerProps} style={{ flex: 1, overflow: "hidden" }}>
        <table {...useAsTableProps(grid)}>
          <tbody {...bodyProps}>
            {rows.map((view) =>
              view.row ? (
                <Row key={view.slot} grid={grid} view={view} columns={columns} />
              ) : (
                <tr key={view.slot} {...grid.getRowProps(view)} style={{ height: 32 }} />
              ),
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const allTexts = () => true;

interface RowProps {
  grid: AsGrid;
  view: AsRowView;
  columns: ColumnDef[];
}

const Row = memo(function Row({ grid, view, columns }: RowProps) {
  const row = view.row as AsRow;
  const cells = useAsRowCells(row, view.index, columns, allTexts);
  return (
    <tr {...grid.getRowProps(view)} style={{ height: 32 }}>
      {cells.map(({ path, text }) => (
        <td key={path} role="gridcell">
          {path === ROW_ACTIONS_PATH ? <RowLinks row={row} /> : text}
        </td>
      ))}
    </tr>
  );
});

function RowLinks({ row }: { row: AsRow }) {
  const { view, hrefFor, onTriggerClick } = useAsRowActions({ row });
  return view.menuGroups.flat().map((action) => {
    const href = hrefFor(action);
    return (
      <a key={action.name} href={href} onClick={(event) => onTriggerClick(action, href, event)}>
        {action.label}{" "}
      </a>
    );
  });
}
