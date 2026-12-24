import { Component, memo, StrictMode, useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AsTable,
  AsTableRoot,
  AsWindowTable,
  createDefaultCellTypes,
  useAsActionsToolbar,
  useAsFilterField,
  useAsResidualFilter,
  useAsRowActions,
  useAsTableGrid,
  useAsTableRows,
  useAsWindowTableGrid,
  useConditionFormat,
  useTable,
  useTableActions,
  useTableContext,
  useTableState,
  type AsGrid,
  type AsRow,
  type AsRowView,
  type AsTableHandle,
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

class Failing extends Component<{ children: ReactNode; onError?: (error: unknown) => void }> {
  override state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  override componentDidCatch = (error: unknown) => this.props.onError?.(error);
  override render = () => (this.state.failed ? "failed" : this.props.children);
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

  // Without a layout a window table has as many rows as `rows` says.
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
        <div {...grid.containerProps}>
          <table>
            <tbody {...bodyProps}>
              {rows.map((view) => (
                <tr key={view.key} {...grid.getRowProps(view)} />
              ))}
            </tbody>
          </table>
        </div>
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
    expect(rowsOf(container)).toHaveLength(3);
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

describe("what a function says shows, as what it reads changes", () => {
  const LINKS = [
    { name: "go", label: "Go", href: (row: AsRow) => `/item/${String(row.id)}` },
    { name: "run", label: "Run", onInvoke: () => {} },
  ];
  /** The links of a row's actions, in a cell of the app. */
  function Links({ row, table }: { row: AsRow; table?: AsTableHandle }) {
    const { view, hrefFor } = useAsRowActions({ row }, table);
    return view.menuGroups.flat().map((action) => (
      <a key={action.name} href={hrefFor(action)}>
        {action.label}
      </a>
    ));
  }
  const links = (root: ParentNode) =>
    [...root.querySelectorAll("a[href]")].map((link) => link.getAttribute("href"));

  it.each([false, true])(
    "the link of a row that is another one (StrictMode: %s)",
    async (strict) => {
      const { container, set } = await page(
        "a",
        ({ state }) => (
          <AsTableRoot rows={DATA} columns={COLUMNS} rowActions={{ extra: LINKS }}>
            <Links row={{ id: state }} />
          </AsTableRoot>
        ),
        strict,
      );
      expect(links(container)).toEqual(["/item/a"]);
      for (const id of ["b", "c", "d"]) {
        set(id);
        expect(links(container)).toEqual([`/item/${id}`]);
      }
    },
  );

  it("the link of a row is right in the first render with it", async () => {
    const seen: (string | undefined)[] = [];
    function Seen({ row }: { row: AsRow }) {
      const { view, hrefFor } = useAsRowActions({ row });
      const href = hrefFor(view.menuGroups.flat()[0]!);
      useEffect(() => void seen.push(`${String(row.id)} ${href}`));
      return null;
    }
    const { set } = await page("a", ({ state }) => (
      <AsTableRoot rows={DATA} columns={COLUMNS} rowActions={{ extra: LINKS }}>
        <Holds children={<Seen row={{ id: state }} />} />
      </AsTableRoot>
    ));
    seen.length = 0;
    set("b");
    await settle();
    expect(seen).toEqual(["b /item/b"]);
  });
  /** The actions are there with its first render. */
  function Holds({ children }: { children: ReactNode }) {
    return useTableState((state) => state.columns.length > 0) && children;
  }

  it.each([false, true])(
    "the link of an `href` with a state of the page (StrictMode: %s)",
    async (strict) => {
      const { container, set } = await page(
        "a",
        ({ state }) => {
          const table = useTable({
            rows: DATA,
            columns: COLUMNS,
            rowValueFn: (row) => row.id,
            defaultSelectedRows: ["p1"],
            rowActions: {
              extra: [
                { name: "go", label: "Go", href: (row) => `/${state}/${String(row.id)}` },
                { name: "run", label: "Run", onInvoke: () => {} },
              ],
            },
          });
          return (
            <AsTableRoot table={table}>
              <Links row={DATA[0]!} />
              <Toolbar />
            </AsTableRoot>
          );
        },
        strict,
      );
      expect(links(container)).toEqual(["/a/p0", "/a/p1"]);
      for (const at of ["b", "c"]) {
        set(at);
        await settle();
        expect(links(container)).toEqual([`/${at}/p0`, `/${at}/p1`]);
      }
    },
  );
  function Toolbar() {
    const { resolved, hrefFor } = useAsActionsToolbar();
    return resolved.otherActions.map((action) => <a key={action.name} href={hrefFor(action)} />);
  }

  it("the links of rows that are rendered by place, on the next page", async () => {
    function Grid() {
      const { rows, bodyProps } = useAsTableRows(useAsTableGrid());
      return (
        <table>
          <tbody {...bodyProps}>
            {rows.map(({ index, row }) => (
              <tr key={index} title={String(row!.id)}>
                <td>
                  <Links row={row!} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    let table!: AsTableHandle;
    const { container } = await render(
      <AsTableRoot rows={products(6)} columns={COLUMNS} limit={2} rowActions={{ extra: LINKS }}>
        <Grid />
        <Handle use={(handle) => (table = handle)} />
      </AsTableRoot>,
    );
    for (const at of [1, 2, 3, 1]) {
      flushSync(() => table.set({ pagination: { page: at, itemsPerPage: 2 } }));
      await settle();
      const ids = rowsOf(container).map((row) => row.title);
      expect(ids).toEqual([`p${at * 2 - 2}`, `p${at * 2 - 1}`]);
      expect(links(container)).toEqual(ids.map((id) => `/item/${id}`));
    }
  });
  function Handle({ use }: { use: (table: AsTableHandle) => unknown }) {
    const table = useTableContext();
    useEffect(() => void use(table));
    return null;
  }

  it("the link of an action of the server, for a row that is not said, is that of the selected one", async () => {
    const { url, clientFactory } = server(products(3), [
      { name: "show", label: "Show", level: "row", processor: "navigate", value: "/show/$1" },
    ] as never);
    function Show() {
      const { row, href } = useTableActions();
      return row.map((action) => <a key={action.name} href={href(action)} />);
    }
    let table!: AsTableHandle;
    const { container } = await render(
      <AsTableRoot url={url} clientFactory={clientFactory} rowValueFn={(row) => row.id}>
        <Show />
        <Handle use={(handle) => (table = handle)} />
      </AsTableRoot>,
    );
    for (const id of ["p1", "p2"]) {
      flushSync(() => table.set({ selectedRows: [id] }));
      expect(links(container)).toEqual([`/show/${id}`]);
    }
  });

  it("the words of a condition, once the table is loaded", async () => {
    const { url, clientFactory } = server();
    function Words() {
      const { labelOf } = useConditionFormat();
      const { text } = useAsResidualFilter({ $or: [{ name: "a" }, { price: 2 }] }, 0);
      return (
        <output>
          {labelOf("name")}|{text}
        </output>
      );
    }
    const { container } = await render(
      <AsTableRoot url={url} clientFactory={clientFactory}>
        <Words />
      </AsTableRoot>,
    );
    await settle();
    expect(container.querySelector("output")!.textContent).toMatch(/^Name\|.*Name.*Price/);
  });

  it("whether all rows are selected, with the rows of the same commit", async () => {
    const seen: string[] = [];
    const { set } = await page(DATA.slice(0, 2), ({ state }) => {
      const table = useTable({
        rows: state,
        columns: COLUMNS,
        rowValueFn: (row) => row.id,
        defaultSelectedRows: ["p0", "p1"],
      });
      const { selectAllState } = useTableState(undefined, table);
      const all = selectAllState();
      useEffect(() => void seen.push(all));
      return <AsTableRoot table={table} />;
    });
    await settle();
    expect(seen.at(-1)).toBe("all");
    set(DATA);
    await settle();
    expect(seen.at(-1)).toBe("some");
  });

  it("whether a row is selected, in a table that lets rows be selected later", async () => {
    const Row = memo(({ grid, view }: { grid: AsGrid; view: AsRowView }) => (
      <tr {...grid.getRowProps(view)} />
    ));
    function Grid({ select }: { select: "none" | "multi" }) {
      const grid = useAsTableGrid({ select });
      const { rows, bodyProps } = useAsTableRows(grid);
      return (
        <table>
          <tbody {...bodyProps}>
            {rows.map((view) => (
              <Row key={view.key} grid={grid} view={view} />
            ))}
          </tbody>
        </table>
      );
    }
    const { container, set } = await page<"none" | "multi">("none", ({ state }) => (
      <AsTableRoot rows={DATA} columns={COLUMNS}>
        <Grid select={state} />
      </AsTableRoot>
    ));
    const said = () => rowsOf(container)[0]!.getAttribute("aria-selected");
    expect(said()).toBe(null);
    set("multi");
    await settle();
    expect(said()).toBe("false");
    set("none");
    await settle();
    expect(said()).toBe(null);
  });

  it("the values of a filter's dropdown, when its text is emptied after a pick", async () => {
    const status = {
      ...column("status"),
      options: [
        { key: "on", label: "On" },
        { key: "off", label: "Off" },
      ],
    } as unknown as ColumnDef;
    let field!: ReturnType<typeof useAsFilterField>;
    function Field() {
      const own = useAsFilterField(status);
      useEffect(() => {
        field = own;
      });
      return own.shown.length;
    }
    const { container } = await render(
      <AsTableRoot rows={DATA} columns={[...COLUMNS, status]}>
        <Field />
      </AsTableRoot>,
    );
    const now = async (run: () => void) => {
      run();
      await settle();
      return container.textContent;
    };
    expect(await now(() => field.setOpen(true))).toBe("2");
    expect(await now(() => field.setSearch("of"))).toBe("1");
    expect(await now(() => field.toggle(field.shown[0]!))).toBe("1");
    expect(await now(() => field.setSearch(""))).toBe("2");
  });
});

describe("a link is asked of the app for the actions a component asks for, and no other", () => {
  const ADA: AsRow = { id: "a", owner: { id: "ada" } };
  const NONE: AsRow = { id: "b" };
  const ownerOf = (row: AsRow) => (row.owner as { id: string }).id;
  /** `isGated`: a row without an owner has no "Owner". */
  const makeActions = (isGated: boolean) => {
    const href = vi.fn((row: AsRow) => `/people/${ownerOf(row)}`);
    const extra = [
      { name: "owner", label: "Owner", href, enabled: (row: AsRow) => !isGated || !!row.owner },
      { name: "show", label: "Show", href: (row: AsRow) => `/items/${String(row.id)}` },
      { name: "run", label: "Run", onInvoke: () => {} },
    ];
    return { href, rowActions: { extra } };
  };
  function Links({ row }: { row: AsRow }) {
    const { view, hrefFor } = useAsRowActions({ row });
    return view.menuGroups.flat().map((action) => <a key={action.name} href={hrefFor(action)} />);
  }
  const links = (root: ParentNode) =>
    [...root.querySelectorAll("a[href]")].map((link) => link.getAttribute("href"));
  it.each([false, true])(
    "not for the next row, when that hides the action (StrictMode: %s)",
    async (strict) => {
      const { rowActions } = makeActions(true);
      const { container, set } = await page(
        ADA,
        ({ state }) => (
          <AsTableRoot rows={DATA} columns={COLUMNS} rowActions={rowActions}>
            <Links row={state} />
          </AsTableRoot>
        ),
        strict,
      );
      for (const row of [NONE, ADA, NONE]) {
        set(row);
        expect(links(container)).toEqual([
          ...(row.owner ? ["/people/ada"] : []),
          `/items/${String(row.id)}`,
        ]);
      }
    },
  );

  it.each([
    ["one that throws for a row takes nothing away then", false, 1, ["/people/ada", "/items/a"]],
    ["opened, it asks for those it shows", true, 0, ["/items/b"]],
  ])("not while the menu of a cell is closed: %s", async (_, isGated, at, shown) => {
    const { rowActions, href } = makeActions(isGated);
    const { container, set } = await page([ADA, NONE], ({ state }) => (
      <AsTableRoot
        rows={state}
        columns={COLUMNS}
        rowActions={rowActions}
        types={createDefaultCellTypes()}
      >
        <AsTable rowActionsColumn="last" />
      </AsTableRoot>
    ));
    set([NONE, ADA]);
    await settle();
    const menus = container.querySelectorAll(".as-row-actions-more");
    expect(menus).toHaveLength(2);
    expect(href).not.toHaveBeenCalled();
    await click(menus[at]);
    expect(links(document)).toEqual(shown);
  });

  it("not for a toolbar that shows no link", async () => {
    const { rowActions, href } = makeActions(false);
    const Count = () => useAsActionsToolbar().resolved.otherActions.length;
    const { container } = await render(
      <AsTableRoot
        rows={[ADA, NONE]}
        columns={COLUMNS}
        rowActions={rowActions}
        rowValueFn={(row) => row.id}
        defaultSelectedRows={["b"]}
      >
        <Count />
      </AsTableRoot>,
    );
    expect(container.textContent).toBe("3");
    expect(href).not.toHaveBeenCalled();
  });

  it("`resolveHref` hears of no action that is hidden, or that nobody shows", async () => {
    const navigate = (name: string) => ({
      name,
      label: name,
      level: "row",
      processor: "navigate",
      value: `/${name}/$1`,
    });
    const { url, clientFactory } = server(products(3), [
      navigate("show"),
      navigate("print"),
      navigate("secret"),
    ] as never);
    const resolveHref = vi.fn((href: string) => href);
    function Counts() {
      return `${useAsRowActions({ row: DATA[0]! }).view.total} ${useTableActions().row.length}`;
    }
    const { container } = await render(
      <AsTableRoot
        url={url}
        clientFactory={clientFactory}
        rowValueFn={(row) => row.id}
        defaultSelectedRows={["p1"]}
        rowActions={{ exclude: ["secret"] }}
        resolveHref={resolveHref}
      >
        <Counts />
        <Links row={DATA[0]!} />
      </AsTableRoot>,
    );
    await settle();
    expect(container.textContent).toBe("2 3");
    expect(links(container)).toEqual(["/show/p0", "/print/p0"]);
    expect(new Set(resolveHref.mock.calls.flat())).toEqual(new Set(["/show/p0", "/print/p0"]));
  });

  it("an app that asks for one that throws gets the error of its own function", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { rowActions } = makeActions(false);
    const failed = vi.fn();
    const { container } = await render(
      <Failing onError={failed}>
        <AsTableRoot rows={DATA} columns={COLUMNS} rowActions={rowActions}>
          <Links row={NONE} />
        </AsTableRoot>
      </Failing>,
    );
    expect(container.textContent).toBe("failed");
    expect(String(failed.mock.calls[0]![0])).toContain("TypeError");
  });

  it("a link that is shown and throws later reaches the component as its error too", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { container, set } = await page<AsRow | null>(ADA, ({ state }) => (
      <Failing>
        <AsTableRoot
          rows={DATA}
          columns={COLUMNS}
          rowActions={{
            extra: [
              { name: "owner", label: "Owner", href: () => `/${ownerOf(state!)}` },
              { name: "run", label: "Run", onInvoke: () => {} },
            ],
          }}
        >
          <Links row={ADA} />
        </AsTableRoot>
      </Failing>
    ));
    expect(links(container)).toEqual(["/ada"]);
    set(null);
    await settle();
    expect(container.textContent).toBe("failed");
  });

  it("once for each in a render", async () => {
    const { rowActions, href } = makeActions(true);
    const { set } = await page(ADA, ({ state }) => (
      <AsTableRoot rows={DATA} columns={COLUMNS} rowActions={rowActions}>
        <Links row={state} />
      </AsTableRoot>
    ));
    href.mockClear();
    set({ id: "c", owner: { id: "cid" } });
    await settle();
    expect(href).toHaveBeenCalledTimes(1);
  });

  it("once too, when the action is another object at each render", async () => {
    const href = vi.fn((row: AsRow, at: string) => `/${at}/${String(row.id)}`);
    let again!: (count: number) => void;
    function Copies() {
      const [, setCount] = useState(0);
      useEffect(() => {
        again = setCount;
      }, []);
      const { view, hrefFor } = useAsRowActions({ row: ADA });
      return view.menuGroups.flat().map((one) => <a key={one.name} href={hrefFor({ ...one })} />);
    }
    const copies = <Copies />;
    const { container, set } = await page({ at: "x" }, ({ state }) => (
      <AsTableRoot
        rows={DATA}
        columns={COLUMNS}
        rowActions={{
          extra: [
            { name: "a", label: "A", href: (row) => href(row, state.at) },
            { name: "b", label: "B", onInvoke: () => {} },
          ],
        }}
        children={copies}
      />
    ));
    for (let count = 1; count <= 20; count++) flushSync(() => again(count));
    href.mockClear();
    set({ at: "x" });
    await settle();
    expect(href).toHaveBeenCalledTimes(1);
    set({ at: "y" });
    await settle();
    expect(links(container)).toEqual(["/y/a"]);
  });
});

describe("an object that was edited, and then copied, is another one", () => {
  it("columns", async () => {
    let columns = [COLUMNS[0]!];
    const { container, set } = await page(columns, ({ state }) => (
      <AsTableRoot rows={DATA} columns={COLUMNS}>
        <AsTable columns={state} />
      </AsTableRoot>
    ));
    const shown = () => container.querySelectorAll("th[data-column-path]").length;
    const headers = async (edit: () => void) => {
      edit();
      set((columns = [...columns]));
      await settle();
      return shown();
    };
    expect(await headers(() => columns.push(COLUMNS[1]!))).toBe(2);
    expect(await headers(() => columns.pop())).toBe(1);
    expect(await headers(() => {})).toBe(1);
    // Edited, and then without the edit: what is on the page has to be right too.
    const before = [...columns];
    columns.push(COLUMNS[1]!);
    set(before);
    await settle();
    expect(shown()).toBe(1);
  });

  it.each(["forceFilters", "filters"] as const)("`%s`", async (name) => {
    const { url, clientFactory, pages } = server();
    const of = (value: string) => (name === "filters" ? [{ type: "eq", value: [value] }] : value);
    let filters: Record<string, unknown> = { status: of("on") };
    const { container, set } = await page(filters, ({ state }) => {
      const table = useTable({ url, clientFactory, [name]: state });
      const shown = useTableState((s) => s[name], table);
      return <AsTableRoot table={table} children={JSON.stringify(shown)} />;
    });
    await settle();
    expect(pages).toHaveBeenCalledTimes(1);
    set((filters = { ...filters }));
    await settle();
    expect(pages).toHaveBeenCalledTimes(1);
    for (const [value, times] of [
      ["off", 2],
      ["on", 3],
    ] as const) {
      filters.status = of(value);
      set((filters = { ...filters }));
      await settle();
      expect(container.textContent).toBe(JSON.stringify({ status: of(value) }));
      // It waits for the typing to pause.
      await vi.waitFor(() => expect(pages).toHaveBeenCalledTimes(times));
    }
  });

  it("deeper inside too: a condition, a list of a policy", async () => {
    const { url, clientFactory, pages } = server(products(3), [
      { name: "one", label: "One", level: "row", processor: "backend", value: "one" },
      { name: "two", label: "Two", level: "row", processor: "backend", value: "two" },
    ] as never);
    const given = {
      forceFilters: { $and: [{ status: "on" }] },
      rowActions: { exclude: [] as string[], extra: [{ name: "own", label: "Own" }] },
    };
    function Names() {
      const { view } = useAsRowActions({ row: DATA[0]! });
      return view.menuGroups.flat().map((action) => action.label);
    }
    const { container, set } = await page(given, ({ state }) => (
      <AsTableRoot url={url} clientFactory={clientFactory} {...state}>
        <Names />
      </AsTableRoot>
    ));
    await settle();
    expect(container.textContent).toBe("OneTwoOwn");
    given.forceFilters.$and.push({ status: "off" });
    given.rowActions.exclude.push("two");
    set({ forceFilters: { ...given.forceFilters }, rowActions: { ...given.rowActions } });
    await settle();
    expect(pages).toHaveBeenCalledTimes(2);
    expect(container.textContent).toBe("OneOwn");
  });

  it("rows", async () => {
    const rows = products(2);
    const { container, set } = await page(rows, ({ state }) => (
      <AsTableRoot rows={state} columns={COLUMNS}>
        <AsTable />
      </AsTableRoot>
    ));
    rows.push(...products(3).slice(2));
    set([...rows]);
    await settle();
    expect(rowsOf(container)).toHaveLength(3);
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
  await render(<Failing children={<Page />} />);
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
