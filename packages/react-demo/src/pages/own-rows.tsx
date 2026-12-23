import { useState } from "react";
import {
  AsTable,
  AsTableRoot,
  createDefaultCellTypes,
  useTable,
  useTableState,
  type AsCells,
  type AsRow,
  type ColumnDef,
} from "@atscript/react-table";

// Rows the page holds, with inputs in the cells: every letter makes new rows.

const column = (path: string, label: string, order: number): ColumnDef => ({
  path,
  label,
  type: "text",
  sortable: true,
  filterable: false,
  nullable: false,
  order,
});
const COLUMNS = [column("id", "ID", 0), column("name", "Name", 1), column("note", "Note", 2)];
const types = createDefaultCellTypes();
const people = (count: number): AsRow[] =>
  Array.from({ length: count }, (_, i) => ({ id: `r${i}`, name: `Person ${i}`, note: "" }));

export default function Page({ search }: { search: string }) {
  const count = Number(new URLSearchParams(search).get("rows") ?? 5);
  const [data, setData] = useState<AsRow[] | undefined>(() => people(count));
  // Another array at every render while there are no rows, as with a query that is loading.
  const table = useTable({
    rows: data ?? [],
    columns: COLUMNS,
    limit: count,
    rowValueFn: (row) => row.id,
  });
  const names = useTableState((state) => state.results.map((row) => row.name).join(", "), table);
  const total = useTableState((state) => state.totalCount, table);
  const write = (id: unknown, name: string) =>
    setData((rows) => rows?.map((row) => (row.id === id ? { ...row, name } : row)));
  const cells: AsCells = {
    name: ({ row }) => (
      <input
        aria-label={`Name of ${String(row.id)}`}
        value={String(row.name)}
        onChange={(event) => write(row.id, event.target.value)}
      />
    ),
    note: ({ row }) => <input aria-label={`Note of ${String(row.id)}`} />,
  };
  return (
    <main style={{ padding: "1em" }}>
      <h1>{total} people</h1>
      {count <= 5 && <output>{names}</output>}
      <p>
        <button type="button" onClick={() => setData(undefined)}>
          Take the rows away
        </button>{" "}
        <button type="button" onClick={() => setData(people(count))}>
          Bring them back
        </button>{" "}
        <button
          type="button"
          onClick={() => setData((rows = []) => [{ id: "new", name: "New", note: "" }, ...rows])}
        >
          Add one on top
        </button>
      </p>
      <AsTableRoot table={table} types={types}>
        <AsTable cells={cells} />
      </AsTableRoot>
    </main>
  );
}
