import { Component, StrictMode, useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AsTable,
  AsTableRoot,
  AsWindowTable,
  createDefaultCellTypes,
  useAsActionsToolbar,
  useAsTableGrid,
  useAsTableRows,
  useAsWindowTableGrid,
  useTable,
  useTableState,
  type AsRow,
  type ColumnDef,
} from "../index";
import { click, input, render, settle } from "./helpers";
import { products, server } from "./server";

// What a component passes in may be new at every render, and what says the same is kept. Nothing may
// be lost by that: a change shows, and the functions called are those of the last render.

afterEach(() => vi.restoreAllMocks());

const column = (path: string, type = "text") =>
  ({ path, label: path, type, sortable: true, filterable: true }) as unknown as ColumnDef;
const COLUMNS = [column("name"), column("price", "number")];
const DATA = products(3);

/** A page with a state of its own, which it renders with new functions and objects. */
async function page<S>(initial: S, Page: (props: { state: S }) => ReactNode, strict = false) {
  let set!: (state: S) => void;
  function Holder() {
    const [state, setState] = useState(initial);
    useEffect(() => {
      set = setState;
    }, []);
    return <Page state={state} />;
  }
  const view = await render(strict ? <StrictMode children={<Holder />} /> : <Holder />);
  return { ...view, set: (state: S) => flushSync(() => set(state)) };
}

const rowsOf = (root: ParentNode) => [...root.querySelectorAll<HTMLTableRowElement>("tbody tr")];

describe("as the review found them", () => {
  it("a selector with a new object ends in the component that passes mapped rows", async () => {
    let renders = 0;
    const { container, set } = await page(DATA, ({ state }) => {
      renders++;
      const rows = state.map(({ id, name }) => ({ id, name: `${name}!` }));
      const table = useTable({ rows, columns: COLUMNS });
      const { total } = useTableState(
        (s) => ({ total: s.totalCount, page: s.pagination.page }),
        table,
      );
      return (
        <AsTableRoot table={table}>
          <output>{total}</output>
          <AsTable />
        </AsTableRoot>
      );
    });
    expect(container.querySelector("output")!.textContent).toBe("3");
    renders = 0;
    set(DATA.slice(1));
    await settle();
    expect(container.querySelector("output")!.textContent).toBe("2");
    expect(renders).toBe(1);
  });

  it.each([
    ["a table", useAsTableGrid, {}],
    ["a window table", useAsWindowTableGrid, { rows: 3 }],
  ] as const)("a grid with an inline handler ends: %s", async (_, useGrid, options) => {
    let renders = 0;
    const opened = vi.fn();
    function Grid({ who }: { who: string }) {
      renders++;
      const grid = useGrid({
        ...options,
        rowAttrs: (row: AsRow) => ({ onClick: () => opened(who, row.id) }),
      } as never);
      const { rows, bodyProps } = useAsTableRows(grid);
      return (
        <table>
          <tbody {...bodyProps}>
            {rows.map((view) => (
              <tr key={view.key} {...grid.getRowProps(view)} />
            ))}
          </tbody>
        </table>
      );
    }
    const { container, set } = await page("Ada", ({ state }) => (
      <AsTableRoot rows={DATA} columns={COLUMNS}>
        <Grid who={state} />
      </AsTableRoot>
    ));
    const first = renders;
    expect(first).toBeLessThan(5);
    set("Bob");
    await settle();
    expect(renders - first).toBeLessThan(3);
    if (rowsOf(container).length === 0) return; // happy-dom measures no window.
    await click(rowsOf(container)[1]);
    expect(opened.mock.calls).toEqual([["Bob", "p1"]]);
  });
});

describe("the functions of the last render are called", () => {
  it.each([false, true])(
    "`rowAttrs`, without a render of the rows (StrictMode: %s)",
    async (strict) => {
      const opened = vi.fn();
      const cell = vi.fn();
      const cells = {
        name: ({ value }: { value: unknown }) => {
          cell();
          return String(value);
        },
      };
      const { container, set } = await page(
        "Ada",
        ({ state }) => (
          <AsTableRoot rows={DATA.map((row) => row)} columns={COLUMNS}>
            <AsTable cells={cells} rowAttrs={(row) => ({ onClick: () => opened(state, row.id) })} />
          </AsTableRoot>
        ),
        strict,
      );
      cell.mockClear();
      set("Bob");
      await settle();
      expect(cell).not.toHaveBeenCalled();
      await click(rowsOf(container)[0]);
      set("Cid");
      await click(rowsOf(container)[2]);
      expect(opened.mock.calls).toEqual([
        ["Bob", "p0"],
        ["Cid", "p2"],
      ]);
    },
  );

  it("`rowAttrs` with rows that are new too: with the row of the last render", async () => {
    const opened = vi.fn();
    const { container, set } = await page("Ada", ({ state }) => {
      const rows = DATA.map((row) => ({ ...row }));
      return (
        <AsTableRoot rows={rows} columns={COLUMNS}>
          <AsTable
            rowAttrs={(row) => ({ onClick: () => opened(state, rows.indexOf(row as never)) })}
          />
        </AsTableRoot>
      );
    });
    set("Bob");
    await click(rowsOf(container)[1]);
    expect(opened.mock.calls).toEqual([["Bob", 1]]);
  });

  it("a handler that comes or goes is a change", async () => {
    const opened = vi.fn();
    const { container, set } = await page(false, ({ state }) => (
      <AsTableRoot rows={DATA} columns={COLUMNS}>
        <AsTable rowAttrs={() => (state ? { onClick: () => opened() } : {})} />
      </AsTableRoot>
    ));
    await click(rowsOf(container)[0]);
    expect(opened).not.toHaveBeenCalled();
    set(true);
    await click(rowsOf(container)[0]);
    expect(opened).toHaveBeenCalledOnce();
    set(false);
    await click(rowsOf(container)[0]);
    expect(opened).toHaveBeenCalledOnce();
  });

  it("those of `rowActions`: what is run, where it leads, and whether it is there", async () => {
    const ran = vi.fn();
    const types = createDefaultCellTypes();
    const { container, set } = await page({ who: "Ada", may: true }, ({ state: { who, may } }) => (
      <AsTableRoot
        rows={DATA}
        columns={COLUMNS}
        types={types}
        rowActions={{
          extra: [
            { name: "run", label: "Run", onInvoke: (row) => ran(who, row.id), enabled: () => may },
          ],
        }}
      >
        <AsTable rowActionsColumn="last" />
      </AsTableRoot>
    ));
    const buttons = () => container.querySelectorAll("tbody .as-row-actions-btn");
    expect(buttons()).toHaveLength(3);
    set({ who: "Bob", may: true });
    await settle();
    await click(buttons()[1]);
    expect(ran.mock.calls).toEqual([["Bob", "p1"]]);
    set({ who: "Bob", may: false });
    await settle();
    expect(buttons()).toHaveLength(0);
  });
});

describe("a change shows", () => {
  it("what `rowClass`, `rowAttrs` and `rowSelectable` say with another state of the page", async () => {
    const { container, set } = await page("p0", ({ state }) => (
      <AsTableRoot rows={DATA} columns={COLUMNS}>
        <AsTable
          select="multi"
          rowClass={(row) => (row.id === state ? "open" : undefined)}
          rowAttrs={(row) => ({
            title: `${row.id === state}`,
            "data-since": new Date(state === "p0" ? 2020 : 2021, 1) as never,
          })}
          rowSelectable={(row) => row.id !== state}
        />
      </AsTableRoot>
    ));
    const said = () =>
      rowsOf(container).map((row) => [
        row.classList.contains("open"),
        row.title,
        row.getAttribute("data-selectable"),
      ]);
    const since = () => rowsOf(container)[2]!.getAttribute("data-since");
    const before = since();
    expect(said()[0]).toEqual([true, "true", "false"]);
    set("p1");
    await settle();
    expect(said()[0]).toEqual([false, "false", null]);
    expect(said()[1]).toEqual([true, "true", "false"]);
    expect(since()).not.toBe(before);
  });

  it("one selected value of several, and a selector with another state of the page", async () => {
    const { container, set } = await page({ rows: DATA, at: 0 }, ({ state: { rows, at } }) => {
      const table = useTable({ rows, columns: COLUMNS, limit: 2 });
      const { total, name } = useTableState(
        (s) => ({ total: s.totalCount, page: s.pagination.page, name: s.results[at]?.name }),
        table,
      );
      return (
        <AsTableRoot table={table}>
          <output>{`${total} ${String(name)}`}</output>
          <button onClick={() => table.set({ pagination: { page: 2, itemsPerPage: 2 } })} />
        </AsTableRoot>
      );
    });
    const said = () => container.querySelector("output")!.textContent;
    expect(said()).toBe("3 Product 0");
    set({ rows: DATA, at: 1 });
    expect(said()).toBe("3 Product 1");
    set({ rows: [...DATA, ...DATA], at: 1 });
    expect(said()).toBe("6 Product 1");
    await click(container.querySelector("button"));
    expect(said()).toBe("6 Product 0");
  });

  it("a row with the same key and another value, and the row a cell gets is the app's own", async () => {
    const isOwn: boolean[] = [];
    const { container, set } = await page(DATA, ({ state }) => (
      <AsTableRoot rows={state} columns={COLUMNS} rowValueFn={(row) => row.id}>
        <AsTable
          cells={{
            name: ({ row, value }) => {
              isOwn.push(state.includes(row as never));
              return String(value);
            },
          }}
          rowAttrs={() => ({ onClick: () => {} })}
        />
      </AsTableRoot>
    ));
    set(DATA.map((row) => (row.id === "p1" ? { ...row, name: "New" } : row)));
    expect(rowsOf(container).map((row) => row.cells[0]!.textContent)).toEqual([
      "Product 0",
      "New",
      "Product 2",
    ]);
    // Read again, with the same content: an app finds its rows by identity.
    set(products(3));
    await settle();
    expect(isOwn).not.toContain(false);
  });

  it("the `rows` of a grid are there in the same commit, and an input in a cell keeps its caret", async () => {
    let setRows!: (rows: AsRow[]) => void;
    function Page() {
      const [rows, set] = useState<AsRow[]>(products(2));
      useEffect(() => {
        setRows = set;
      }, []);
      return (
        <AsTableRoot rows={DATA} columns={COLUMNS}>
          <AsTable
            rows={rows}
            columns={COLUMNS.map((one) => ({ ...one }))}
            cells={{
              name: ({ row, value }) => (
                <input
                  value={String(value)}
                  onChange={({ target }) =>
                    set(rows.map((one) => (one === row ? { ...one, name: target.value } : one)))
                  }
                />
              ),
            }}
          />
        </AsTableRoot>
      );
    }
    const { container } = await render(<Page />);
    const field = container.querySelector("input")!;
    const writes: string[] = [];
    const value = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
    Object.defineProperty(field, "value", {
      ...value,
      set(text: string) {
        writes.push(text);
        value.set!.call(field, text);
      },
    });
    input(field, "ProXduct 0");
    await settle();
    expect(field.value).toBe("ProXduct 0");
    expect(writes).toEqual([]);
    flushSync(() => setRows(products(1)));
    expect(rowsOf(container)).toHaveLength(1);
  });

  it("asks once with a new `forceFilters` that says the same, and again with another one", async () => {
    const { url, clientFactory, pages } = server();
    const { set } = await page(1, ({ state }) => {
      const table = useTable({
        url,
        clientFactory,
        forceFilters: { $and: [{ price: { $gt: state } }] },
        forceSorters: [{ field: "price", direction: "asc" }],
        alwaysSelected: ["id"],
      });
      useTableState(undefined, table);
      return <AsTableRoot table={table} />;
    });
    await settle();
    expect(pages).toHaveBeenCalledTimes(1);
    set(1);
    await settle();
    expect(pages).toHaveBeenCalledTimes(1);
    set(2);
    await settle();
    expect(pages).toHaveBeenCalledTimes(2);
  });
});

it("a selected object is the same one from render to render, for the dependencies of an effect", async () => {
  const seen = vi.fn();
  const { set } = await page(0, () => {
    const table = useTable({ rows: DATA.map((row) => ({ ...row })), columns: COLUMNS });
    const chosen = useTableState((s) => ({ total: s.totalCount }), table);
    useEffect(() => seen(chosen), [chosen]);
    return <AsTableRoot table={table} />;
  });
  await settle();
  seen.mockClear();
  set(1);
  set(2);
  await settle();
  expect(seen).not.toHaveBeenCalled();
});

it("in development says what is new each time, when nothing can end it", async () => {
  class Boundary extends Component<{ children: ReactNode }> {
    override state = { failed: false };
    static getDerivedStateFromError = () => ({ failed: true });
    override render = () => (this.state.failed ? null : this.props.children);
  }
  const said = vi.spyOn(console, "error").mockImplementation(() => {});
  function Page() {
    "use no memo";
    // The toolbar shows the selected row, which has another function at each render.
    const rows = DATA.map((row) => ({ ...row, open: () => row.id }));
    const table = useTable({
      rows,
      columns: COLUMNS,
      rowValueFn: (row) => row.id,
      defaultSelectedRows: ["p1"],
    });
    useAsActionsToolbar({}, table);
    return <AsTableRoot table={table} children={<AsWindowTable rows={3} />} />;
  }
  await render(<Boundary children={<Page />} />);
  const messages = said.mock.calls.map(([first]) => String(first));
  const ours = messages.filter((message) => message.startsWith("[atscript-ui]"));
  expect(ours).toHaveLength(1);
  expect(ours[0]).toMatch(/row\.open`/);
  expect(ours[0]).toContain("useMemo");
});

it("a handler is called once and ends, however often two lists of the same rows change places", async () => {
  const opened = vi.fn();
  const one = products(2);
  const { container, set } = await page(0, ({ state }) => (
    <AsTableRoot rows={DATA} columns={COLUMNS}>
      <AsTable
        rows={state % 2 === 0 ? one : [...one, ...products(state)]}
        rowAttrs={() => ({ onClick: () => opened(state) })}
      />
    </AsTableRoot>
  ));
  for (let round = 1; round < 7; round++) {
    set(round);
    await click(rowsOf(container)[0]);
  }
  expect(opened.mock.calls).toEqual([[1], [2], [3], [4], [5], [6]]);
});
