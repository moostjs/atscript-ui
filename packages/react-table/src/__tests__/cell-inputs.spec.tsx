import { useEffect, useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { AsForm, createDefaultTypes, useAsFormDef, useAsTextInput } from "@atscript/react-form";
import { expect, it, vi } from "vitest";
import { AsTable, AsTableRoot, type AsCells, type AsRow, type ColumnDef } from "../index";
import { Product } from "./fixtures/products.as";
import { input, render, settle } from "./helpers";

// The text inputs of react-form in the cells of a table over the page's own rows.

const COLUMNS = [
  { path: "name", label: "Name", type: "text", sortable: true, filterable: true },
] as unknown as ColumnDef[];
const types = createDefaultTypes();

function Name({ value, onText }: { value: string; onText: (text: string) => void }) {
  return <input className="cell" {...useAsTextInput(value, onText).inputProps} />;
}

function Rows({ onRows, first }: { first: AsRow[]; onRows?: (set: SetRows) => void }) {
  const [rows, setRows] = useState(first);
  useEffect(() => onRows?.(setRows), [onRows]);
  const cells: AsCells = {
    name: ({ row }) => (
      <Name
        value={String(row.name)}
        onText={(name) => setRows((all) => all.map((r) => (r.id === row.id ? { ...r, name } : r)))}
      />
    ),
  };
  return (
    <AsTableRoot rows={rows} columns={COLUMNS} rowValueFn={(row) => row.id}>
      <AsTable cells={cells} />
    </AsTableRoot>
  );
}
type SetRows = (change: (rows: AsRow[]) => AsRow[]) => void;

const ROWS = [
  { id: 1, name: "one" },
  { id: 2, name: "two" },
];
const cellsOf = (root: ParentNode) => [...root.querySelectorAll<HTMLInputElement>("input.cell")];
const textsOf = (root: ParentNode) => cellsOf(root).map((cell) => cell.value);

it("a word being composed goes with its row", async () => {
  let set!: SetRows;
  const { container } = await render(<Rows first={ROWS} onRows={(next) => (set = next)} />);
  const [first] = cellsOf(container);
  first!.focus();
  first!.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
  input(first!, "oneに", { isComposing: true });
  await settle();
  set((rows) => [{ id: 0, name: "new" }, ...rows.toReversed()]);
  await settle();
  expect(textsOf(container)).toEqual(["new", "two", "oneに"]);
  expect(document.activeElement).toBe(first);
  first!.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "に" }));
  await settle();
  set((rows) => rows.toReversed());
  await settle();
  expect(textsOf(container)).toEqual(["oneに", "two", "new"]);
});

it("a form around the table takes over what was typed before its script ran, and no cell changes", async () => {
  function Page() {
    const { def, formData } = useAsFormDef(Product);
    return (
      <AsForm
        def={def}
        formData={formData}
        types={types}
        renderAfter={({ data }) => (
          <>
            <output>{(data as Product).name}</output>
            <Rows first={ROWS} />
          </>
        )}
      />
    );
  }
  const container = document.body.appendChild(document.createElement("div"));
  container.innerHTML = renderToString(<Page />);
  const field = container.querySelector<HTMLInputElement>("input[name=name]")!;
  field.value = "Typed early";
  const errors: unknown[] = [];
  const root = hydrateRoot(container, <Page />, { onRecoverableError: (e) => errors.push(e) });
  await vi.waitFor(() => expect(textsOf(container)).toEqual(["one", "two"]));
  await settle();
  expect(container.querySelector("output")!.textContent).toBe("Typed early");
  expect(field.value).toBe("Typed early");
  expect(textsOf(container)).toEqual(["one", "two"]);
  const [cell] = cellsOf(container);
  cell!.focus();
  input(cell!, "uno");
  expect(textsOf(container)).toEqual(["uno", "two"]);
  await settle();
  expect(container.querySelector("output")!.textContent).toBe("Typed early");
  expect(errors).toEqual([]);
  root.unmount();
});
