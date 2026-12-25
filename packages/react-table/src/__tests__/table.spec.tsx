import { StrictMode, useEffect, useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AsFilters,
  AsTable,
  AsTableRoot,
  createDefaultCellTypes,
  useTable,
  useTableSearch,
  useTableContext,
  useTableState,
  AsWindowTable,
  type AsHeaders,
  type AsSelectCellState,
  type AsTableHandle,
} from "../index";
import { click, input, press, render, settle } from "./helpers";
import { products, server } from "./server";

afterEach(() => vi.restoreAllMocks());
const complaints = () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  return () => [...error.mock.calls, ...warn.mock.calls].map((call) => String(call[0]));
};
const texts = (root: ParentNode, row: number) =>
  [...root.querySelectorAll(`tbody tr:nth-child(${row}) td`)].map((td) => td.textContent);
const types = createDefaultCellTypes();

function Clear() {
  const table = useTableContext();
  return <button type="button" className="clear" onClick={table.resetFilters} />;
}

describe("a table", () => {
  it("asks for its metadata and its first page once, in StrictMode too", async () => {
    const said = complaints();
    const { url, meta, pages, clientFactory } = server();
    const { container } = await render(
      <StrictMode>
        <AsTableRoot url={url} clientFactory={clientFactory} types={types} limit={10}>
          <AsTable />
        </AsTableRoot>
      </StrictMode>,
    );
    expect(container.querySelectorAll("tbody tr")).toHaveLength(10);
    expect(texts(container, 1).slice(0, 4)).toEqual(["Product 0", "1", "On sale", "newt0"]);
    expect(meta).toHaveBeenCalledTimes(1);
    expect(pages).toHaveBeenCalledTimes(1);
    expect(said()).toEqual([]);
  });

  it("starts with its models, tells of a change after it, and takes another value over", async () => {
    const { url, pages, clientFactory } = server();
    const onSorters = vi.fn();
    const onPagination = vi.fn();
    const page = (number: number) => (
      <AsTableRoot
        url={url}
        clientFactory={clientFactory}
        defaultFilters={{ name: [{ type: "contains", value: ["Pro"] }] }}
        pagination={{ page: number, itemsPerPage: 5 }}
        onPaginationChange={onPagination}
        onSortersChange={onSorters}
      >
        {(state) => (
          <>
            <output>{state.pagination.page}</output>
            <Clear />
            <AsTable />
          </>
        )}
      </AsTableRoot>
    );
    const { container, rerender } = await render(page(2));
    expect(pages.mock.calls.map(([, at, size]) => [at, size])).toEqual([[2, 5]]);
    expect(JSON.stringify(pages.mock.calls[0]![0])).toContain("Pro");
    // The same content in a new object changes nothing.
    await rerender(page(2));
    expect(pages).toHaveBeenCalledTimes(1);
    await rerender(page(3));
    expect(pages.mock.lastCall![1]).toBe(3);
    expect(container.querySelector("output")!.textContent).toBe("3");
    expect(onPagination).not.toHaveBeenCalled();
    // A sorter keeps the page.
    await click(container.querySelector(".as-th-btn"));
    await click(document.querySelector("[role=menuitem]"));
    expect(onSorters).toHaveBeenCalledWith([{ field: "name", direction: "asc" }]);
    expect(onPagination).not.toHaveBeenCalled();
    expect(pages.mock.lastCall![1]).toBe(3);
    // A filter goes back to the first page, though the app holds on to page 3.
    await click(container.querySelector(".clear"));
    expect(onPagination).toHaveBeenCalledWith({ page: 1, itemsPerPage: 5 });
    expect(container.querySelector("output")!.textContent).toBe("1");
  });

  it("is rendered on a server without a request, and hydrates without a complaint", async () => {
    const { url, meta, pages, clientFactory } = server();
    const page = (
      <AsTableRoot url={url} clientFactory={clientFactory} limit={5}>
        <AsTable select="multi" />
      </AsTableRoot>
    );
    const html = renderToString(page);
    expect(html).toContain('role="grid"');
    expect(meta).not.toHaveBeenCalled();
    const said = complaints();
    const container = document.body.appendChild(document.createElement("div"));
    container.innerHTML = html;
    const root = hydrateRoot(container, page);
    await settle();
    expect(container.querySelectorAll("tbody tr")).toHaveLength(5);
    expect(pages).toHaveBeenCalledTimes(1);
    expect(said()).toEqual([]);
    root.unmount();
  });
});

describe("what a table renders again", () => {
  async function counted() {
    const rendered: string[] = [];
    // Called whenever its row renders, unlike a cell, which the React Compiler skips while its
    // value is the same.
    const select = ({ row, selected }: AsSelectCellState) => {
      rendered.push(row.id as string);
      return <input type="checkbox" checked={selected} readOnly />;
    };
    const { url, clientFactory } = server();
    let handle!: AsTableHandle;
    function Search() {
      return <input {...useTableSearch().inputProps} />;
    }
    function Page() {
      const table = useTable({ url, clientFactory, limit: 10 });
      const [, again] = useState(0);
      useEffect(() => {
        handle = table;
      });
      return (
        <AsTableRoot table={table}>
          <Search />
          <AsFilters />
          <button type="button" className="again" onClick={() => again((n) => n + 1)} />
          <AsTable select="multi" renderSelectCell={select} />
        </AsTableRoot>
      );
    }
    const { container } = await render(<Page />);
    const taken = () => rendered.splice(0);
    return { container, taken, table: () => handle };
  }

  it("each row once for a page", async () => {
    const { taken, table } = await counted();
    expect(taken()).toHaveLength(10);
    table().set({ pagination: { page: 2, itemsPerPage: 10 } });
    await settle();
    expect(taken()).toEqual(Array.from({ length: 10 }, (_, i) => `p${10 + i}`));
  });

  it("the row that was active and the one that is, for a click and an arrow key", async () => {
    const { container, taken } = await counted();
    const row = (n: number) => container.querySelector(`tbody tr:nth-child(${n})`);
    await click(row(2));
    taken();
    await click(row(4));
    expect(taken().toSorted()).toEqual(["p1", "p3"]);
    expect(row(4)!.getAttribute("aria-selected")).toBe("true");
    press(container.querySelector("tbody")!, "ArrowDown");
    await settle();
    expect(taken().toSorted()).toEqual(["p3", "p4"]);
  });

  it("no row for a letter typed into a filter field", async () => {
    const { container, taken, table } = await counted();
    table().set({ filterFields: ["price"] });
    await settle();
    taken();
    const field = container.querySelector<HTMLInputElement>(".as-filter-field-search")!;
    field.focus();
    input(field, "1");
    await settle();
    expect(field.value).toBe("1");
    expect(taken()).toEqual([]);
  });

  it("no row for a letter typed into the search, nor for a render of the page around", async () => {
    const { container, taken } = await counted();
    taken();
    input(container.querySelector("input")!, "a");
    await settle();
    await click(container.querySelector(".again"));
    expect(container.querySelector("input")!.value).toBe("a");
    expect(taken()).toEqual([]);
  });
});

it("useTableState renders again only for what is selected", async () => {
  const { url, clientFactory } = server();
  let renders = 0;
  let handle!: AsTableHandle;
  function Total() {
    renders++;
    return <output>{useTableState((state) => state.totalCount)}</output>;
  }
  function Page() {
    const table = useTable({ url, clientFactory });
    useEffect(() => {
      handle = table;
    });
    return (
      <AsTableRoot table={table}>
        <Total />
      </AsTableRoot>
    );
  }
  const { container } = await render(<Page />);
  expect(container.textContent).toBe("60");
  const before = renders;
  handle.set({ searchTerm: "x", filterFields: ["name"] });
  await settle();
  expect(renders).toBe(before);
});

it.each([
  ["AsTable", AsTable],
  ["AsWindowTable", AsWindowTable],
])("the description of a column is the tooltip of its header's button in %s", async (_, Table) => {
  const tooltips = async (headers?: AsHeaders) => {
    const api = server();
    const { container } = await render(
      <AsTableRoot url={api.url} clientFactory={api.clientFactory}>
        <Table headers={headers} />
      </AsTableRoot>,
    );
    return [...container.querySelectorAll("th")].map((th) => th.querySelector("button")?.title);
  };
  expect(await tooltips()).toEqual(["", "Without tax", "", "", undefined]);
  expect(await tooltips({ price: () => "Own" })).toEqual(["", undefined, "", "", undefined]);
});

// WHY: each answer has new objects for its rows. The page held those of before, and the selection
// was gone with the first refresh, though `@meta.id` says which row is which.
it("a selection without `rowValueFn` holds rows, known by their key: a refresh keeps them", async () => {
  const rows = products(3);
  const { url, clientFactory } = server(rows);
  let table!: AsTableHandle;
  let held: unknown[] = [];
  function Page() {
    const [selected, setSelected] = useState<unknown[]>([]);
    const own = useTable({
      url,
      clientFactory,
      selectedRows: selected,
      onSelectedRowsChange: setSelected,
    });
    useEffect(() => {
      table = own;
      held = selected;
    });
    return (
      <AsTableRoot table={own} types={types}>
        <AsTable select="multi" />
      </AsTableRoot>
    );
  }
  const { container } = await render(<Page />);
  const selected = () =>
    [...container.querySelectorAll("tbody tr")].map((tr) => tr.getAttribute("aria-selected"));
  await click(container.querySelector("tbody tr:nth-child(2)"));
  expect(held).toEqual([rows[1]]);

  rows.splice(0, 3, { ...rows[1]!, name: "Renamed" }, { ...rows[0]! }, { ...rows[2]! });
  table.query({ silent: true });
  await settle();
  expect(selected()).toEqual(["true", "false", "false"]);
  expect(held).toEqual([rows[0]]);
  await click(container.querySelector("tbody tr"));
  expect(held).toEqual([]);
});
