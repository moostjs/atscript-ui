import {
  memo,
  startTransition,
  StrictMode,
  Suspense,
  use,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AsTable,
  AsTableActions,
  AsTableRoot,
  AsWindowTable,
  createDefaultCellTypes,
  useAsRowActions,
  useAsTableGrid,
  useAsTableRows,
  useAsWindowTableGrid,
  useTable,
  useTableRenderer,
  useTableState,
  type AsGrid,
  type AsRow,
  type AsTableHandle,
  type ColumnDef,
  type UseAsTableGridOptions,
  type UseTableOptions,
} from "../index";
import { click, render, settle } from "./helpers";
import { products, server } from "./server";

// An app changes its rows and what its functions read in one go: `colors[row.id].name`. So a
// function of a render may get the rows of that render alone.

const column = (path: string, type = "text") =>
  ({ path, label: path, type, sortable: true, filterable: true }) as unknown as ColumnDef;
const COLUMNS = [column("name"), column("price", "number")];
const DATA = products(6);
const some = (...places: number[]): AsRow[] => places.map((place) => DATA[place]!);

/** What a function was called with that its render did not have. */
let wrong: Set<string>;
let called: Set<string>;
beforeEach(() => {
  wrong = new Set();
  called = new Set();
});
afterEach(() => vi.restoreAllMocks());

/** All functions that get a row, as a render with `rows` makes them. */
function functionsOf(rows: readonly AsRow[], who = "") {
  const meet =
    <T,>(name: string, say: (row: AsRow) => T) =>
    (row: AsRow): T => {
      called.add(name);
      if (!rows.includes(row)) wrong.add(`${name}${who}: ${String(row.id)}`);
      return say(row);
    };
  // Something of the render, so that another render says something else.
  const count = rows.length;
  return {
    grid: {
      rowClass: meet("rowClass", (row) => `of-${count} is-${String(row.id)}`),
      rowAttrs: meet("rowAttrs", () => ({ title: `${count}` })),
      rowSelectable: meet("rowSelectable", (row) => (row.id === "p1" ? `not ${count}` : true)),
    },
    table: {
      rowValueFn: meet("rowValueFn", (row) => row.id),
      defaultSelectedRows: ["p1"],
      rowActions: {
        extra: [
          {
            name: "go",
            label: "Go",
            enabled: meet("enabled", (row) => (row.id === "p1" ? `Not of ${count}` : true)),
            href: meet("href", (row) => `/${count}/${String(row.id)}`),
          },
          { name: "run", label: "Run", onInvoke: () => {} },
        ],
      },
    } satisfies UseTableOptions,
  };
}

interface State {
  rows: AsRow[];
  more?: UseTableOptions;
}

/** Each change is one update of the app. */
const CHANGES: [name: string, states: State[]][] = [
  ["a record is added", [{ rows: some(0, 1) }, { rows: some(0, 1, 2) }]],
  ["a record is removed", [{ rows: some(0, 1, 2) }, { rows: some(0, 2) }]],
  [
    "one comes and one goes, and comes back",
    [{ rows: some(0, 1) }, { rows: some(2, 1) }, { rows: some(0, 1) }],
  ],
  [
    "every row is another object",
    [{ rows: products(3) }, { rows: products(3) }, { rows: products(4) }],
  ],
  ["none, and all again", [{ rows: some(0, 1) }, { rows: [] }, { rows: some(2, 3, 4) }]],
  [
    "the page is another one too",
    [
      { rows: some(0, 1, 2), more: { pagination: { page: 1, itemsPerPage: 2 } } },
      { rows: some(0, 1, 2, 3, 4), more: { pagination: { page: 3, itemsPerPage: 2 } } },
      { rows: some(5, 1), more: { pagination: { page: 1, itemsPerPage: 2 } } },
    ],
  ],
  [
    "the order is another one too",
    [
      { rows: some(0, 1, 2), more: { sorters: [{ field: "price", direction: "asc" }] } },
      { rows: some(0, 1, 2, 3), more: { sorters: [{ field: "price", direction: "desc" }] } },
      { rows: some(1, 3), more: { sorters: [{ field: "price", direction: "asc" }] } },
    ],
  ],
];

type Page = (props: { state: State }) => ReactNode;

/** Renders each state in turn; the functions met nothing that is not theirs. */
async function through<S extends object | string>(
  Page: (props: { state: S }) => ReactNode,
  states: S[],
  strict: boolean,
  check: (container: HTMLElement, state: S) => void = () => {},
) {
  let set!: (state: S) => void;
  function Holder() {
    const [state, setState] = useState(states[0]!);
    useEffect(() => {
      set = setState;
    }, []);
    return <Page state={state} />;
  }
  const view = await render(strict ? <StrictMode children={<Holder />} /> : <Holder />);
  for (const state of states.slice(1)) {
    flushSync(() => set(state));
    expect([...wrong]).toEqual([]);
    await settle();
    expect([...wrong]).toEqual([]);
    check(view.container, state);
  }
  return { ...view, set: (state: S) => flushSync(() => set(state)) };
}

const shownRows = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>("tbody tr")];

/** The rows of a grid with elements of the app. */
function Rows({ grid, table }: { grid: AsGrid; table?: AsTableHandle }) {
  const { rows, bodyProps } = useAsTableRows(grid);
  return (
    <div {...grid.containerProps}>
      <table>
        <tbody {...bodyProps}>
          {rows.map((view) => (
            <tr key={view.key} {...grid.getRowProps(view)} className={view.className}>
              <td>{view.row && <Links row={view.row} table={table} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Links({ row, table }: { row: AsRow; table?: AsTableHandle | undefined }) {
  const { view, hrefFor } = useAsRowActions({ row }, table);
  return view.menuGroups.flat().map((action) => <a key={action.name} href={hrefFor(action)} />);
}

const GRID = { select: "multi", rowActionsColumn: "last" } as const;
/** The actions are there in the first render. */
const types = createDefaultCellTypes();

function Below({ options, window }: { options: UseAsTableGridOptions; window?: boolean }) {
  return window ? <WindowBelow options={options} /> : <PagesBelow options={options} />;
}
const PagesBelow = ({ options }: { options: UseAsTableGridOptions }) => (
  <Rows grid={useAsTableGrid(options)} />
);
const WindowBelow = ({ options }: { options: UseAsTableGridOptions }) => (
  <Rows grid={useAsWindowTableGrid({ ...options, rows: 4 } as never)} />
);

/** Another component than the one with the rows, which renders with it. */
const Around = ({ children, ...options }: UseTableOptions & { children: ReactNode }) => (
  <AsTableRoot table={useTable(options)}>{children}</AsTableRoot>
);

const ELSEWHERE: AsRow[] = [{ id: "other", name: "Other", price: 1 }];

const PAGES: Record<string, Page> = {
  "<AsTableRoot rows> and <AsTable>": function Stock({ state: { rows, more } }) {
    const { grid, table } = functionsOf(rows);
    return (
      <AsTableRoot rows={rows} columns={COLUMNS} {...table} {...more} types={types}>
        <AsTable {...GRID} {...grid} />
        <AsTableActions />
      </AsTableRoot>
    );
  },
  "the same, with the functions before the rows": function FunctionsFirst({
    state: { rows, more },
  }) {
    const { grid, table } = functionsOf(rows);
    return (
      <AsTableRoot {...table} {...more} types={types} columns={COLUMNS} rows={rows}>
        <AsTableActions />
        <AsTable {...grid} {...GRID} />
      </AsTableRoot>
    );
  },
  "<AsWindowTable>": function StockWindow({ state: { rows, more } }) {
    const { grid, table } = functionsOf(rows);
    return (
      <AsTableRoot rows={rows} columns={COLUMNS} {...table} {...more} types={types}>
        <AsWindowTable {...GRID} {...grid} rows={4} />
        <AsTableActions />
      </AsTableRoot>
    );
  },
  "the root in a component of its own": function RootApart({ state: { rows, more } }) {
    const { grid, table } = functionsOf(rows);
    return (
      <Around rows={rows} columns={COLUMNS} {...table} {...more}>
        <Below options={{ ...GRID, ...grid }} />
      </Around>
    );
  },
  "the same, a window table": function RootApartWindow({ state: { rows, more } }) {
    const { grid, table } = functionsOf(rows);
    return (
      <Around rows={rows} columns={COLUMNS} {...table} {...more}>
        <Below options={{ ...GRID, ...grid }} window />
      </Around>
    );
  },
  "`useTable` and `useAsTableGrid` in one component": function InOne({ state: { rows, more } }) {
    const { grid, table } = functionsOf(rows);
    const own = useTable({ rows, columns: COLUMNS, ...table, ...more });
    const made = useAsTableGrid({ ...GRID, ...grid }, own);
    return <AsTableRoot table={own} children={<Rows grid={made} table={own} />} />;
  },
  "`useTable` and `useAsWindowTableGrid` in one component": function InOneWindow({
    state: { rows, more },
  }) {
    const { grid, table } = functionsOf(rows);
    const own = useTable({ rows, columns: COLUMNS, ...table, ...more });
    const made = useAsWindowTableGrid({ ...GRID, ...grid, rows: 4 } as never, own);
    return <AsTableRoot table={own} children={<Rows grid={made} table={own} />} />;
  },
  "`useTableRenderer`, with rows of `useTableState`": function OwnRenderer({
    state: { rows, more },
  }) {
    const { grid, table } = functionsOf(rows);
    const own = useTable({ rows, columns: COLUMNS, ...table, ...more });
    const { rowSelectable } = grid;
    useTableRenderer({ ...GRID, rowSelectable }, own);
    const { results, isRowSelectable } = useTableState(undefined, own);
    return (
      <AsTableRoot table={own}>
        {results.map((row, i) => `${isRowSelectable(row, i).reason} `)}
      </AsTableRoot>
    );
  },
  "<AsTable rows>": function GridRows({ state: { rows } }) {
    const { grid, table } = functionsOf([...rows, ...ELSEWHERE]);
    return (
      <AsTableRoot rows={ELSEWHERE} columns={COLUMNS} {...table} types={types}>
        <AsTable {...GRID} {...grid} rows={rows} />
      </AsTableRoot>
    );
  },
  "<AsTable rows>, part of those of the table": function GridRowsOfTable({ state: { rows } }) {
    const { grid, table } = functionsOf(DATA.includes(rows[0] as never) ? DATA : rows);
    const all = DATA.includes(rows[0] as never) ? DATA : rows;
    return (
      <AsTableRoot rows={all} columns={COLUMNS} {...table} types={types}>
        <AsTable {...GRID} {...grid} rows={rows} />
      </AsTableRoot>
    );
  },
  "`useAsTableGrid({ rows })` in the component of the table": function InOneGridRows({
    state: { rows },
  }) {
    const { grid, table } = functionsOf([...rows, ...ELSEWHERE]);
    const own = useTable({ rows: ELSEWHERE, columns: COLUMNS, ...table });
    const made = useAsTableGrid({ ...GRID, ...grid, rows }, own);
    return <AsTableRoot table={own} children={<Rows grid={made} table={own} />} />;
  },
};

/** What the functions of `functionsOf` say on that page. */
function countOf(name: string, rows: readonly AsRow[]) {
  if (name.includes("part of")) return DATA.includes(rows[0] as never) ? DATA.length : rows.length;
  return (name.includes("rows>") && !name.includes("Root")) || name.includes("{ rows }")
    ? rows.length + ELSEWHERE.length
    : rows.length;
}

describe.each([false, true])("StrictMode: %s", (strict) => {
  describe.each(Object.keys(PAGES))("%s", (name) => {
    it.each(CHANGES)("%s", async (_, states) => {
      await through(PAGES[name]!, states, strict, (container, { rows }) => {
        // What they say now is what the page shows.
        for (const row of shownRows(container)) {
          expect(row.title).toBe(String(countOf(name, rows)));
          expect(row.className).toContain(`of-${row.title} is-`);
        }
      });
      const names = ["enabled", "href", "rowAttrs", "rowClass", "rowSelectable", "rowValueFn"];
      const isStock = name.startsWith("<") || name.startsWith("the same, with");
      if (!name.startsWith("`useTableRenderer`")) {
        // The menus of our own table are closed, and ask for no link.
        expect([...called].toSorted()).toEqual(names.filter((one) => !isStock || one !== "href"));
      }
    });
  });
});

it("a page that changes rows and what its functions read in one update stays up", async () => {
  type Colors = Record<string, { name: string }>;
  const colorsOf = (rows: readonly AsRow[]): Colors =>
    Object.fromEntries(rows.map((row) => [row.id, { name: `is-${String(row.id)}` }]));
  const said = vi.spyOn(console, "error").mockImplementation(() => {});
  const { container, set } = await through(
    ({ state: rows }: { state: AsRow[] }) => {
      const colors = colorsOf(rows);
      const of = (row: AsRow) => colors[row.id as string]!.name;
      return (
        <AsTableRoot
          rows={rows}
          columns={COLUMNS}
          rowActions={{ extra: [{ name: "a", label: "A", enabled: (row) => !!of(row) }] }}
          types={types}
        >
          <AsTable {...GRID} rowClass={of} rowSelectable={(row) => !!of(row)} />
        </AsTableRoot>
      );
    },
    [some(0, 1)],
    false,
  );
  for (const rows of [some(0, 1, 2), some(0), some(3, 4), products(2)]) {
    set(rows);
    expect(shownRows(container).map((row) => row.className)).toEqual(
      rows.map((row) => `is-${String(row.id)}`),
    );
    await settle();
  }
  expect(said).not.toHaveBeenCalled();
});

describe("rows that are not in the table", () => {
  it.each([false, true])(
    "one a component of the app shows the actions of (StrictMode: %s)",
    async (strict) => {
      const { set, container } = await through(
        ({ state: { rows } }: { state: State }) => {
          const { table } = functionsOf([...ELSEWHERE, ...rows]);
          const own = useTable({ rows: ELSEWHERE, columns: COLUMNS, ...table });
          useAsRowActions({ row: rows.at(-1) }, own);
          return (
            <AsTableRoot table={own}>
              {rows.map((row, i) => (
                <Links key={i} row={row} />
              ))}
            </AsTableRoot>
          );
        },
        [{ rows: some(0, 1) }, { rows: some(2) }, { rows: some(3, 2) }, { rows: some(0) }],
        strict,
      );
      set({ rows: some(4, 5, 0) });
      await settle();
      expect([...wrong]).toEqual([]);
      const links = [...container.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
      expect(links).toEqual(["/4/p4", "/4/p5", "/4/p0"]);
    },
  );

  it("one that is gone and still selected, in the toolbar", async () => {
    await through(
      ({ state: { rows } }: { state: State }) => (
        <AsTableRoot
          rows={rows}
          columns={COLUMNS}
          rowActions={functionsOf(rows).table.rowActions}
          selectionPersistence="persist"
          defaultSelectedRows={some(0)}
        >
          <AsTable select="multi" />
          <AsTableActions />
        </AsTableRoot>
      ),
      [{ rows: some(0, 1) }, { rows: some(1) }, { rows: some(1, 2) }, { rows: some(3, 4, 5) }],
      false,
      () => {
        // The toolbar asks for it each time: no other place shows actions.
        expect(called).toContain("enabled");
        called.clear();
      },
    );
  });
});

it("a component of `types`, and one of `components`, gets the rows of its render", async () => {
  const seen = new Set<string>();
  const cellOf = (rows: readonly AsRow[]) =>
    function Cell({ row }: { row: AsRow }) {
      seen.add(rows.includes(row) ? "its own" : `another: ${String(row.id)}`);
      return <td>{String(row.name)}</td>;
    };
  const { container } = await through(
    ({ state: { rows } }: { state: State }) => (
      <AsTableRoot rows={rows} columns={COLUMNS} types={{ text: cellOf(rows) } as never}>
        <AsTable />
      </AsTableRoot>
    ),
    [{ rows: some(0, 1) }, { rows: some(0, 1, 2) }, { rows: some(2) }, { rows: products(2) }],
    false,
  );
  expect(shownRows(container)).toHaveLength(2);
  expect([...seen]).toEqual(["its own"]);
});

it("a selector of `useTableState` gets the rows of its render", async () => {
  const seen = new Set<string>();
  function Names({ rows, table }: { rows: readonly AsRow[]; table?: AsTableHandle }) {
    const names = useTableState((state) => {
      for (const row of state.results) {
        seen.add(rows.includes(row) ? "its own" : `another: ${String(row.id)}`);
      }
      return state.results.map((row) => row.name).join();
    }, table);
    return <output>{names}</output>;
  }
  const { container } = await through(
    ({ state: { rows } }: { state: State }) => {
      const own = useTable({ rows, columns: COLUMNS });
      return (
        <>
          <Names rows={rows} table={own} />
          <AsTableRoot table={own} children={<Names rows={rows} />} />
        </>
      );
    },
    [{ rows: some(0, 1) }, { rows: some(0, 1, 2) }, { rows: some(2) }, { rows: some(3, 2) }],
    false,
  );
  expect([...container.querySelectorAll("output")].map((one) => one.textContent)).toEqual([
    "Product 3,Product 2",
    "Product 3,Product 2",
  ]);
  expect([...seen]).toEqual(["its own"]);
});

it("the last function goes on with new rows, when the component that has it does not render", async () => {
  const rowClass = vi.fn((row: AsRow) => `is-${String(row.id)}`);
  const Still = memo(() => <AsTable rowClass={rowClass} />);
  const { container } = await through(
    ({ state: { rows } }: { state: State }) => (
      <AsTableRoot rows={rows} columns={COLUMNS} children={<Still />} />
    ),
    [{ rows: some(0) }, { rows: some(1, 2) }],
    false,
  );
  expect(shownRows(container).map((row) => row.className)).toEqual(["is-p1", "is-p2"]);
  expect(rowClass).toHaveBeenCalled();
});

it("calls no function of a render that React drops", async () => {
  const never = new Promise<never>(() => {});
  const Wait = ({ wait }: { wait: boolean }) => (wait ? use(never) : null);
  let set!: (state: State & { wait?: boolean }) => void;
  let again!: (count: number) => void;
  function Again({ children }: { children: (count: number) => ReactNode }) {
    const [count, setCount] = useState(0);
    useEffect(() => {
      again = setCount;
    }, []);
    return children(count);
  }
  function Page() {
    const [state, setState] = useState<State & { wait?: boolean }>({ rows: some(0, 1) });
    useEffect(() => {
      set = setState;
    }, []);
    const { rows, wait = false } = state;
    const { grid, table } = functionsOf(rows);
    return (
      <Suspense>
        <AsTableRoot rows={rows} columns={COLUMNS} {...table} types={types}>
          <Again>
            {(count) => (
              <AsTable {...GRID} {...grid} rowClass={(row) => `${count} ${grid.rowClass(row)}`} />
            )}
          </Again>
        </AsTableRoot>
        <Wait wait={wait} />
      </Suspense>
    );
  }
  const { container } = await render(<Page />);
  startTransition(() => set({ rows: some(0, 1, 2), wait: true }));
  await settle();
  flushSync(() => again(1));
  await settle();
  expect(shownRows(container).map((row) => row.className)).toEqual([
    "1 of-2 is-p0",
    "1 of-2 is-p1",
  ]);
  flushSync(() => set({ rows: some(2, 1), wait: false }));
  await settle();
  expect([...wrong]).toEqual([]);
  expect(shownRows(container).map((row) => row.title)).toEqual(["2", "2"]);
});

it("a table that loads its rows calls the functions of the last render on the page", async () => {
  const { url, clientFactory } = server(products(2));
  const { container, set } = await through(
    ({ state }: { state: string }) => (
      <AsTableRoot
        url={url}
        clientFactory={clientFactory}
        types={types}
        rowActions={{ extra: [{ name: "a", label: "A", enabled: () => state !== "none" }] }}
      >
        <AsTable {...GRID} rowClass={(row) => `${state}-${String(row.id)}`} />
      </AsTableRoot>
    ),
    ["a", "b"] as string[],
    false,
  );
  expect(shownRows(container).map((row) => row.className)).toEqual(["b-p0", "b-p1"]);
  expect(container.querySelectorAll(".as-row-actions-btn")).toHaveLength(2);
  set("none");
  await settle();
  expect(container.querySelectorAll(".as-row-actions-btn")).toHaveLength(0);
});

it("a handler gets the row, and is that of the last render", async () => {
  const ran: string[] = [];
  const { container } = await through(
    ({ state: { rows } }: { state: State }) => (
      <AsTableRoot
        rows={rows}
        columns={COLUMNS}
        types={types}
        rowActions={{
          extra: [
            {
              name: "run",
              label: "Run",
              onInvoke: (row) => void ran.push(`${rows.length} ${String(row.id)}`),
            },
          ],
        }}
      >
        <AsTable
          rowActionsColumn="last"
          rowAttrs={() => ({
            onContextMenu: () => void ran.push(`menu ${rows.length}`),
          })}
        />
      </AsTableRoot>
    ),
    [{ rows: some(0, 1) }, { rows: some(0, 1, 2) }],
    false,
  );
  await click(container.querySelectorAll(".as-row-actions-btn")[2]);
  shownRows(container)[0]!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }));
  expect(ran).toEqual(["3 p2", "menu 3"]);
});

describe("after a render that React drops", () => {
  /** A page whose next render never gets on the page, and a component that renders by itself. */
  async function dropped(first: AsRow[], next: AsRow[], own: { before: AsRow; after: AsRow }) {
    const never = new Promise<never>(() => {});
    const Wait = ({ wait }: { wait: boolean }) => (wait ? use(never) : null);
    let set!: (state: { rows: AsRow[]; wait: boolean }) => void;
    let again!: (count: number) => void;
    let show!: (row: AsRow) => void;
    const made = new Map<unknown, string>();
    function Alone() {
      const [row, setRow] = useState(own.before);
      useEffect(() => {
        show = setRow;
      }, []);
      return <Links row={row} />;
    }
    const alone = <Alone />;
    function Page() {
      const [{ rows, wait }, setState] = useState({ rows: first, wait: false });
      const [count, setCount] = useState(0);
      useEffect(() => {
        set = setState;
        again = setCount;
      }, []);
      const who = wait ? "dropped" : `${count}`;
      const say = (name: string) => (row: AsRow) => {
        made.set(name, who);
        if (!rows.includes(row) && row !== own.after)
          wrong.add(`${name} ${who}: ${String(row.id)}`);
        return `${who} ${String(row.id)}`;
      };
      return (
        <Suspense>
          <AsTableRoot
            rows={rows}
            columns={COLUMNS}
            types={types}
            rowActions={{
              extra: [
                { name: "a", label: "A", href: say("href") },
                { name: "b", label: "B", enabled: (row) => !!say("enabled")(row) },
              ],
            }}
          >
            <AsTable {...GRID} rowClass={say("rowClass")} rowSelectable={say("rowSelectable")} />
            {alone}
          </AsTableRoot>
          <Wait wait={wait} />
        </Suspense>
      );
    }
    const { container } = await render(<Page />);
    startTransition(() => set({ rows: next, wait: true }));
    await settle();
    expect(made.get("rowClass")).toBe("dropped");
    made.clear();
    return {
      made,
      container,
      again: (count: number) => flushSync(() => again(count)),
      show: (row: AsRow) => flushSync(() => show(row)),
      set: (rows: AsRow[]) => flushSync(() => set({ rows, wait: false })),
      own,
    };
  }
  const links = (root: ParentNode) =>
    [...root.querySelectorAll("a[href]")].map((link) => link.getAttribute("href"));

  it("the page that renders again with its rows calls its own functions", async () => {
    const own = { before: DATA[0]!, after: DATA[0]! };
    const { again, made, container } = await dropped(some(0, 1), some(1, 2), own);
    again(1);
    await settle();
    // React tries the other one again after it, with the rows of that.
    expect(made.get("rowClass")).toBeDefined();
    expect([...wrong]).toEqual([]);
    expect(shownRows(container).map((row) => row.className)).toEqual(["1 p0", "1 p1"]);
  });

  it("rows of that render that come with another one have the functions of that", async () => {
    const own = { before: DATA[0]!, after: DATA[0]! };
    const { set, made, container } = await dropped(some(0, 1), some(1, 2), own);
    set(some(2, 0));
    await settle();
    expect(new Set(made.values())).toEqual(new Set(["0"]));
    expect([...wrong]).toEqual([]);
    expect(shownRows(container).map((row) => row.className)).toEqual(["0 p2", "0 p0"]);
  });

  // To be fixed: it has those of the render that was dropped, which said last what is next.
  it.fails.each([
    ["a row of no render", 5],
    ["a row of the dropped one", 2],
  ])("a component that renders by itself has those of the page: %s", async (_, place) => {
    const own = { before: DATA[0]!, after: DATA[place]! };
    const { show, made, container } = await dropped(some(0, 1), some(1, 2), own);
    show(own.after);
    await settle();
    expect(links(container)).toEqual([`0 p${place}`]);
    expect([...made.values()]).not.toContain("dropped");
  });
});
