import { useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { expect, it, vi } from "vitest";
import {
  AsTable,
  AsTableRoot,
  AsWindowTable,
  useAsTableGrid,
  useAsTableRows,
  useTableContext,
  type AsCellComponentProps,
  type AsCells,
  type AsRow,
  type AsTableHandle,
  type ColumnDef,
} from "../index";
import { render, settle, type as typeInto } from "./helpers";
import { products, server } from "./server";

// WHY: a cell with state of its own (`<input defaultValue>`, `useState`) kept it at its place: after
// a page was turned, the text typed for one row was saved in another.

const column = (path: string) =>
  ({ path, label: path, type: "text", sortable: true, filterable: true }) as unknown as ColumnDef;
const COLUMNS = [column("name"), column("price")];
const inputs = (root: ParentNode) => [...root.querySelectorAll<HTMLInputElement>("tbody input")];
const texts = (root: ParentNode) => inputs(root).map((field) => field.value);

function editable(save: (id: unknown, text: string) => void) {
  const onEnter = (row: AsRow) => (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") save(row.id, event.currentTarget.value);
  };
  const cells: AsCells = {
    name: ({ row, value }) => <input defaultValue={String(value)} onKeyDown={onEnter(row)} />,
  };
  const Cell = ({ row, value, cellProps }: AsCellComponentProps) => (
    <td {...cellProps}>
      <input defaultValue={String(value)} onKeyDown={onEnter(row)} />
    </td>
  );
  return { cells, types: { text: Cell } };
}

let table!: AsTableHandle;
function Handle() {
  const own = useTableContext();
  return <span ref={() => void (table = own)} />;
}

it.each(["cells", "types"] as const)(
  "the state of a cell of `%s` goes with its row",
  async (way) => {
    const api = server(products(6));
    const save = vi.fn();
    const own = editable(save);
    const { container } = await render(
      <AsTableRoot
        url={api.url}
        clientFactory={api.clientFactory}
        limit={3}
        defaultColumnNames={["name", "price"]}
        types={way === "types" ? own.types : undefined}
      >
        <Handle />
        <AsTable cells={way === "cells" ? own.cells : undefined} />
      </AsTableRoot>,
    );
    await typeInto(inputs(container)[0]!, "Typed");
    table.set({ pagination: { page: 2, itemsPerPage: 3 } });
    await settle();
    expect(inputs(container)[0]!.value).toBe("Product 3");
    inputs(container)[0]!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    expect(save).toHaveBeenCalledExactlyOnceWith("p3", "Product 3");
  },
);

it("a row that moves takes the text typed in it along", async () => {
  let set!: (rows: AsRow[]) => void;
  const { cells } = editable(() => {});
  function Page() {
    const [rows, setRows] = useState<AsRow[]>(products(3));
    return (
      <AsTableRoot rows={rows} columns={COLUMNS} rowValueFn={(row) => row.id}>
        <span ref={() => void (set = setRows)} />
        <AsTable cells={cells} />
      </AsTableRoot>
    );
  }
  const { container } = await render(<Page />);
  const field = inputs(container)[1]!;
  await typeInto(field, "Typed");
  flushSync(() => set([{ id: "new", name: "New" }, ...products(3)]));
  expect(texts(container)).toEqual(["New", "Product 0", "Typed", "Product 2"]);
  expect(inputs(container)[2]).toBe(field);
  expect(document.activeElement).toBe(field);
});

it("a row without a key keeps its place, and so does the second one with the same key", async () => {
  const errors = vi.spyOn(console, "error");
  const { cells } = editable(() => {});
  const rows = products(3);
  const page = (list: AsRow[], keyed: boolean) => (
    <AsTableRoot
      rows={list}
      columns={COLUMNS}
      {...(keyed && { rowValueFn: (row: AsRow) => row.status })}
    >
      <AsTable cells={cells} />
    </AsTableRoot>
  );
  const plain = await render(page(rows, false));
  const before = inputs(plain.container);
  await plain.rerender(page([...rows].toReversed(), false));
  expect(inputs(plain.container)).toEqual(before);
  const doubled = await render(page(rows, true));
  expect(inputs(doubled.container)).toHaveLength(3);
  expect(errors).not.toHaveBeenCalled();
  errors.mockRestore();
});

it("a window table keeps the text of a row that is still in view, and drops that of others", async () => {
  const api = server(products(50));
  const { cells } = editable(() => {});
  const { container } = await render(
    <AsTableRoot
      url={api.url}
      clientFactory={api.clientFactory}
      defaultColumnNames={["name", "price"]}
    >
      <Handle />
      <AsWindowTable rows={5} cells={cells} />
    </AsTableRoot>,
  );
  await typeInto(inputs(container)[0]!, "First");
  await typeInto(inputs(container)[2]!, "Third");
  const body = container.querySelector("tbody")!;
  table.set({ topIndex: 2 });
  await settle();
  expect(texts(container).slice(0, 2)).toEqual(["Third", "Product 3"]);
  expect(document.activeElement).toBe(inputs(container)[0]);
  // The row with the focus goes: the keyboard stays in the table.
  table.set({ topIndex: 20 });
  await settle();
  expect(texts(container)[0]).toBe("Product 20");
  expect(document.activeElement).toBe(body);
  table.set({ topIndex: 0 });
  await settle();
  expect(texts(container)[0]).toBe("Product 0");
});

it("cells of ours keep their elements, whatever rows they show", async () => {
  const api = server(products(6));
  const { container } = await render(
    <AsTableRoot url={api.url} clientFactory={api.clientFactory} limit={3}>
      <Handle />
      <AsTable select="multi" />
    </AsTableRoot>,
  );
  const elements = () => [...container.querySelectorAll("tbody tr, tbody td, tbody span")];
  const before = elements();
  container.querySelector<HTMLElement>("tbody [role=checkbox]")!.focus();
  const focused = document.activeElement;
  table.set({ pagination: { page: 2, itemsPerPage: 3 } });
  await settle();
  expect(container.querySelector("tbody")!.textContent).toContain("Product 3");
  expect(elements()).toEqual(before);
  expect(document.activeElement).toBe(focused);
});

it("a table of one's own gets the key of each row", async () => {
  const api = server(products(4));
  const keys: unknown[][] = [];
  function Rows() {
    const { rows } = useAsTableRows(useAsTableGrid());
    keys.push(rows.map((view) => view.key));
    return null;
  }
  await render(
    <AsTableRoot url={api.url} clientFactory={api.clientFactory} limit={2}>
      <Handle />
      <Rows />
    </AsTableRoot>,
  );
  const first = keys.at(-1)!;
  expect(new Set(first).size).toBe(2);
  table.set({ sorters: [] });
  table.query();
  await settle();
  expect(keys.at(-1)).toEqual(first);
  table.set({ pagination: { page: 2, itemsPerPage: 2 } });
  await settle();
  expect(keys.at(-1)!.some((key) => first.includes(key))).toBe(false);
});
