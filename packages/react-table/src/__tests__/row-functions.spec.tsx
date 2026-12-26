import {
  Activity,
  Fragment,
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
  useTableContext,
  useTableRenderer,
  useTableState,
  type AsGrid,
  type AsRow,
  type AsTableHandle,
  type ColumnDef,
  type UiStatus,
  type DisplayColumnDef,
  type UseAsTableGridOptions,
  type UseTableOptions,
} from "../index";
import type { LocalRowAction } from "@atscript/ui-table";
import { click, press, render, settle } from "./helpers";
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
      rowStatus: meet("rowStatus", () => (count % 2 ? "good" : "error") as UiStatus),
      cellStatus: {
        price: meet("cellStatus", () => ({ status: "info" as const, text: `${count}` })),
      },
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
  /** What else the page shows: 0 or 1, and another one in each state. */
  tab?: number;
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
  update: (change: () => void) => void = flushSync,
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
    update(() => set(state));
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

/** Takes a while, while `isSlow`: React then does other things in the middle of a transition. */
function Slow() {
  const end = performance.now() + (isSlow ? 6 : 0);
  while (performance.now() < end);
  return null;
}
let isSlow = false;

/** A table whose grids are `children`, as a tab of the page has them. */
function tabs(children: (tab: number, grid: Options["grid"]) => ReactNode): Page {
  return function Tabs({ state: { rows, more, tab = 0 } }) {
    const { grid, table } = functionsOf(rows);
    return (
      <AsTableRoot rows={rows} columns={COLUMNS} {...table} {...more} types={types}>
        <Slow />
        {children(tab, grid)}
        <Slow />
        <AsTableActions key={`actions ${tab}`} />
      </AsTableRoot>
    );
  };
}
type Options = ReturnType<typeof functionsOf>;
/** The functions `names` and no other, in every other state. */
const comesAndGoes = (...names: (keyof Options["grid"])[]) =>
  tabs((tab, grid) => (
    <AsTable
      {...GRID}
      {...(tab === 1 && Object.fromEntries(names.map((name) => [name, grid[name]])))}
    />
  ));

/** Pages with another grid, or another function, in the update that brings the rows. */
const TABS: Record<string, Page> = {
  "a grid with the key of the tab": tabs((tab, grid) => <AsTable key={tab} {...GRID} {...grid} />),
  "a window table with the key of the tab": tabs((tab, grid) => (
    <AsWindowTable key={tab} {...GRID} {...grid} rows={4} />
  )),
  "a table or a window table": tabs((tab, grid) =>
    tab ? <AsWindowTable {...GRID} {...grid} rows={4} /> : <AsTable {...GRID} {...grid} />,
  ),
  "a grid or none": tabs((tab, grid) => (tab ? <AsTable {...GRID} {...grid} /> : <p />)),
  "a grid of the app or none": tabs(
    (tab, grid) => tab === 1 && <Below options={{ ...GRID, ...grid }} />,
  ),
  "<Activity> around the grid": tabs((tab, grid) => (
    <Activity mode={tab ? "visible" : "hidden"}>
      <AsTable {...GRID} {...grid} />
    </Activity>
  )),
  "<Activity> around the root": function Hidden({ state }) {
    const Shown = TABS["a grid with the key of the tab"]!;
    return (
      <Activity mode={state.tab ? "visible" : "hidden"}>
        <Shown state={state} />
      </Activity>
    );
  },
  "a root with the key of the tab": function Keyed({ state }) {
    const Shown = PAGES["<AsTableRoot rows> and <AsTable>"]!;
    return <Shown key={state.tab} state={state} />;
  },
  "`useTable`, and a grid with a key below": function KeyedBelow({ state: { rows, more, tab } }) {
    const { grid, table } = functionsOf(rows);
    const own = useTable({ rows, columns: COLUMNS, ...table, ...more });
    return (
      <AsTableRoot table={own} children={<Below key={tab} options={{ ...GRID, ...grid }} />} />
    );
  },
  "<AsTable rows> with a key": function KeyedRows({ state: { rows, tab } }) {
    const { grid, table } = functionsOf([...rows, ...ELSEWHERE]);
    return (
      <AsTableRoot rows={ELSEWHERE} columns={COLUMNS} {...table} types={types}>
        <AsTable key={tab} {...GRID} {...grid} rows={rows} />
      </AsTableRoot>
    );
  },
  "`rowClass` comes and goes": comesAndGoes("rowClass"),
  "`rowAttrs` comes and goes": comesAndGoes("rowAttrs"),
  "`rowSelectable` comes and goes": comesAndGoes("rowSelectable"),
  "all three come and go": comesAndGoes("rowClass", "rowAttrs", "rowSelectable"),
  "`rowActions` comes and goes": function Actions({ state: { rows, more, tab } }) {
    const { grid, table } = functionsOf(rows);
    const { rowActions, ...others } = table;
    return (
      <AsTableRoot
        rows={rows}
        columns={COLUMNS}
        {...others}
        {...more}
        {...(tab && { rowActions })}
        types={types}
      >
        <AsTable {...GRID} {...grid} />
        <AsTableActions />
      </AsTableRoot>
    );
  },
};

/** The rows in sight say what the functions of this state say, and nothing is left out. */
function expectAnswers(container: HTMLElement, name: string, { rows, tab }: State) {
  const comes = /^all three|^`row(Class|Attrs|Selectable)`/.test(name);
  const isOff = (what: string) =>
    comes && (!tab || !(name.startsWith(what) || name.startsWith("all three")));
  const isHidden = !tab && /or none$|^<Activity>/.test(name);
  const count = countOf(name, rows);
  if (isHidden) return;
  expect(shownRows(container).length > 0).toBe(rows.length > 0);
  for (const row of shownRows(container)) {
    // A window table that is new loads some of its rows a moment later.
    if (row.classList.contains("as-window-skeleton-row")) continue;
    const id = String(rows.find((one) => row.textContent?.includes(String(one.name)))?.id);
    if (!isOff("`rowClass`")) expect(row.className).toMatch(new RegExp(`of-${count} is-p\\d`));
    if (!isOff("`rowAttrs`")) expect(row.title).toBe(String(count));
    if (!comes) expect(row.dataset.asStatus).toBe(count % 2 ? "good" : "error");
    // A page with elements of its own shows no status in its cells.
    const cell = row.querySelector<HTMLElement>("td [data-as-status]");
    if (cell) expect(cell.title).toBe(String(count));
    const isP1 = id === "undefined" ? row.className.includes("is-p1") : id === "p1";
    const isFree = isOff("`rowSelectable`") || !isP1;
    expect(row.getAttribute("data-selectable")).toBe(isFree ? null : "false");
  }
}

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
        if (!name.startsWith("`useTableRenderer`")) expectAnswers(container, name, { rows });
      });
      const names = [
        "cellStatus",
        "enabled",
        "href",
        "rowAttrs",
        "rowClass",
        "rowSelectable",
        "rowStatus",
        "rowValueFn",
      ];
      const isStock = name.startsWith("<") || name.startsWith("the same, with");
      if (!name.startsWith("`useTableRenderer`")) {
        // The menus of our own table are closed, and ask for no link.
        // A page with elements of its own has no cell of ours that shows a status.
        const notAsked = isStock ? "href" : "cellStatus";
        expect([...called].toSorted()).toEqual(names.filter((one) => one !== notAsked));
      }
    });
  });
});

describe.each([
  ["at once", false, flushSync],
  ["at once, in StrictMode", true, flushSync],
  ["in a transition", false, startTransition],
] as const)("another part of the page with the rows, %s", (_, strict, update) => {
  describe.each(Object.keys(TABS))("%s", (name) => {
    it.each(
      [0, 1].flatMap((first) => CHANGES.map(([change, states]) => ({ first, change, states }))),
    )("$change, from tab $first", async ({ first, states }) => {
      const said = vi.spyOn(console, "error");
      await through(
        TABS[name]!,
        states.map((state, i) => ({ ...state, tab: (i + first) % 2 })),
        strict,
        (container, state) => expectAnswers(container, name, state),
        update,
      );
      expect(said).not.toHaveBeenCalled();
    });
  });
});

describe("in any order, at once or in a transition that waits, is dropped or goes on later", () => {
  beforeEach(() => void (isSlow = true));
  afterEach(() => void (isSlow = false));
  it.each(Object.entries({ ...PAGES, ...TABS }))("%s", async (name, Page) => {
    const said = vi.spyOn(console, "error");
    // The same numbers in each run.
    let seed = 7919;
    const random = (below: number) =>
      Math.floor(((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000) * below);
    const waits = new Map<number, { promise: Promise<void>; go: () => void }>();
    function Wait({ of }: { of: number }) {
      if (!of) return null;
      if (!waits.has(of)) {
        let go!: () => void;
        waits.set(of, { promise: new Promise((resolve) => (go = resolve)), go });
      }
      use(waits.get(of)!.promise);
      return null;
    }
    interface Step extends State {
      wait: number;
    }
    let set!: (step: Step) => void;
    function Holder() {
      const [step, setStep] = useState<Step>({ rows: some(0, 1, 2), tab: 1, wait: 0 });
      useEffect(() => {
        set = setStep;
      }, []);
      return (
        <Suspense>
          <Page state={step} />
          <Wait of={step.wait} />
        </Suspense>
      );
    }
    const { container } = await render(<Holder />);
    const next = (wait: number): Step => {
      const rows = DATA.filter(() => random(2));
      return { rows: random(6) ? rows : products(3), tab: random(2), wait };
    };
    for (let i = 1; i <= 25; i++) {
      const kind = random(10);
      if (kind < 4) flushSync(() => set(next(0)));
      else if (kind < 8) startTransition(() => set(next(random(2) * i)));
      else for (const { go } of waits.values()) go();
      if (random(2)) await new Promise((resolve) => setTimeout(resolve, random(12)));
      expect([...wrong]).toEqual([]);
    }
    const last = { ...next(0), tab: 1 };
    flushSync(() => set(last));
    await settle();
    expect([...wrong]).toEqual([]);
    expect(said).not.toHaveBeenCalled();
    if (!name.startsWith("`useTableRenderer`")) expectAnswers(container, name, last);
  });
});

describe("a row that is shown always has its answer", () => {
  const said = (root: ParentNode) => shownRows(root).map((row) => row.className);
  const isIt = (row: AsRow) => `is-${String(row.id)}`;

  it("in a new grid with a function that is the same one for ever", async () => {
    const { container } = await through(
      ({ state: { rows, tab } }: { state: State }) => (
        <AsTableRoot rows={rows} columns={COLUMNS}>
          <AsTable key={tab} rowClass={isIt} />
        </AsTableRoot>
      ),
      [0, 1, 0, 1, 0].map((tab) => ({ rows: tab ? some(2, 1) : some(0, 1), tab })),
      false,
      (root, { rows }) => expect(said(root)).toEqual(rows.map(isIt)),
    );
    expect(said(container)).toEqual(["is-p0", "is-p1"]);
  });

  it("in a grid with a handle of an earlier render", async () => {
    let first: AsTableHandle | undefined;
    function Old({ table }: { table: AsTableHandle }) {
      const { rows } = useAsTableRows(useAsTableGrid({ rowClass: isIt }, table));
      return rows.map((view) => <p key={view.key}>{view.className}</p>);
    }
    function Page({ state: { rows } }: { state: State }) {
      const table = useTable({ rows, columns: COLUMNS });
      first ??= table;
      return (
        <>
          <Old table={first} />
          <AsTableRoot table={table} />
        </>
      );
    }
    const { container } = await through(Page, [{ rows: some(0) }, { rows: some(1, 2) }], false);
    expect([...container.querySelectorAll("p")].map((one) => one.textContent)).toEqual([
      "is-p1",
      "is-p2",
    ]);
  });

  it("in a window table that is scrolled, and when a row comes back", async () => {
    let table!: AsTableHandle;
    function Page({ state: { rows } }: { state: State }) {
      const own = useTable({ rows, columns: COLUMNS, blockSize: 5 });
      useEffect(() => {
        table = own;
      });
      return (
        <AsTableRoot table={own}>
          <AsWindowTable rows={3} rowClass={isIt} />
        </AsTableRoot>
      );
    }
    const all = products(40);
    const { container, set } = await through(Page, [{ rows: all }], false);
    const check = (from: number) =>
      expect(said(container).slice(0, 3)).toEqual(
        [0, 1, 2].map((i) => expect.stringContaining(`is-p${from + i}`)),
      );
    for (const top of [20, 0, 30]) {
      table.set({ topIndex: top } as never);
      await settle();
      check(top);
    }
    set({ rows: all.slice(0, 10) });
    await settle();
    set({ rows: all });
    table.set({ topIndex: 30 } as never);
    await settle();
    check(30);
  });

  it("when all are selected: also rows of the table that the grid does not show", async () => {
    let table!: AsTableHandle;
    function Page({ state: { rows } }: { state: State }) {
      const own = useTable({ rows: DATA, columns: COLUMNS, rowValueFn: (row) => row.id });
      useEffect(() => {
        table = own;
      });
      return (
        <AsTableRoot table={own}>
          <AsTable select="multi" rows={rows} rowSelectable={(row) => row.id !== "p3"} />
        </AsTableRoot>
      );
    }
    await through(Page, [{ rows: some(0) }, { rows: some(1) }], false);
    table.selectAll(DATA);
    expect(table.getState().selectedRows).toEqual(["p0", "p1", "p2", "p4", "p5"]);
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
  it.each([
    [false, flushSync],
    [true, flushSync],
    [false, startTransition],
  ] as const)(
    "one a component of the app shows the actions of (StrictMode: %s, %o)",
    async (strict, update) => {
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
        undefined,
        update,
      );
      set({ rows: some(4, 5, 0) });
      await settle();
      expect([...wrong]).toEqual([]);
      const links = [...container.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
      expect(links).toEqual(["/4/p4", "/4/p5", "/4/p0"]);
    },
  );

  it.each([
    ["", [1, 1, 1, 1]],
    [", with actions that come", [0, 1, 0, 1]],
    [", with actions that go", [1, 0, 1, 0]],
  ])("one that is gone and still selected, in the toolbar%s", async (_, tabs) => {
    const rows = [some(0, 1), some(1), some(1, 2), some(3, 4, 5)];
    await through(
      ({ state: { rows, tab } }: { state: State }) => (
        <AsTableRoot
          rows={rows}
          columns={COLUMNS}
          rowActions={tab ? functionsOf(rows).table.rowActions : undefined}
          selectionPersistence="persist"
          defaultSelectedRows={some(0)}
        >
          <AsTable select="multi" />
          <AsTableActions />
        </AsTableRoot>
      ),
      rows.map((of, i) => ({ rows: of, tab: tabs[i]! })),
      false,
      () => {
        // The toolbar asks for it each time: no other place shows actions.
        if (tabs.every(Boolean)) expect(called).toContain("enabled");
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

  it.each([
    ["a row of no render", 5],
    ["a row of the dropped one", 2],
  ])("a component that renders by itself has those of the page: %s", async (_, place) => {
    const own = { before: DATA[0]!, after: DATA[place]! };
    const { show, container } = await dropped(some(0, 1), some(1, 2), own);
    show(own.after);
    await settle();
    expect(links(container)).toEqual([`0 p${place}`]);
  });
});

describe("a row function that throws for one row", () => {
  /** Not for p4. */
  const say = (row: AsRow) => {
    if (row.id === "p4") throw new Error("nothing of p4");
    return `of-${String(row.id)}`;
  };
  const actions = (action: Partial<LocalRowAction>): UseTableOptions => ({
    rowActions: {
      extra: [{ name: "a", label: "A", href: (row) => `/${String(row.id)}`, ...action }],
    },
  });
  const THROWS: Record<string, { root?: UseTableOptions; grid?: UseAsTableGridOptions }> = {
    rowClass: { grid: { rowClass: say } },
    rowAttrs: { grid: { rowAttrs: (row) => ({ title: say(row) }) } },
    rowSelectable: { grid: { rowSelectable: (row) => !!say(row) } },
    rowStatus: { grid: { rowStatus: (row) => (say(row) ? "good" : undefined) } },
    rowValueFn: { root: { rowValueFn: (row) => say(row) && row.id } },
    enabled: { root: actions({ enabled: (row) => !!say(row) }) },
    href: { root: actions({ href: (row) => `/${say(row).slice(3)}` }) },
  };
  /** With the text of the row, and its link. */
  function Own({ options }: { options: UseAsTableGridOptions }) {
    const grid = useAsTableGrid(options);
    const { rows, bodyProps } = useAsTableRows(grid);
    return (
      <table>
        <tbody {...bodyProps}>
          {rows.map((view) => (
            <tr key={view.index} {...grid.getRowProps(view)} className={view.className}>
              <td>
                <span {...grid.getSelectProps(view)} />
                {String(view.row!.name)}
                <Single row={view.row!} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  function Single({ row }: { row: AsRow }) {
    const { view } = useAsRowActions({ row });
    return view.single && <a href={view.singleHref}>{view.single.label}</a>;
  }
  const KINDS: Record<string, (options: UseAsTableGridOptions) => ReactNode> = {
    "a table": (options) => <AsTable {...options} />,
    "a table with the key of the tab": (options) => <AsTable {...options} />,
    "a window table": (options) => <AsWindowTable {...options} rows={4} />,
    "a table of the app": (options) => <Own options={options} />,
  };
  const STATES: [name: string, states: State[]][] = [
    ["it comes in", [{ rows: some(0, 1, 2) }, { rows: some(3, 4, 5) }, { rows: some(0, 1) }]],
    ["it is there at first, and moves", [{ rows: some(4, 1) }, { rows: some(1, 4) }]],
    ["it is alone, in the place of another", [{ rows: some(0) }, { rows: some(4) }]],
    ["every row is another object", [{ rows: products(5) }, { rows: products(5).toReversed() }]],
    [
      "it is on the next page",
      [
        { rows: products(6), more: { pagination: { page: 1, itemsPerPage: 3 } } },
        { rows: products(6), more: { pagination: { page: 2, itemsPerPage: 3 } } },
      ],
    ],
    [
      "the order is another one",
      [
        { rows: products(5), more: { sorters: [{ field: "price", direction: "asc" }] } },
        { rows: products(5), more: { sorters: [{ field: "price", direction: "desc" }] } },
      ],
    ],
  ];
  const idOf = (row: HTMLElement) =>
    [...row.children]
      .map((cell) => /Product (\d+)/.exec(cell.textContent!))
      .flatMap((name) => (name ? `p${name[1]}` : []))[0]!;

  describe.each([
    ["at once", false, flushSync],
    ["in StrictMode", true, flushSync],
    ["in a transition", false, startTransition],
  ] as const)("%s", (_, strict, update) => {
    describe.each(Object.keys(THROWS))("%s", (name) => {
      describe.each(Object.keys(KINDS))("%s", (kind) => {
        // A window table has no pages.
        const states = STATES.filter(
          ([what]) => !(kind.includes("window") && what.includes("page")),
        );
        it.each(states)("%s: an event acts on the record the row shows", async (_, states) => {
          const reported = vi.fn();
          vi.stubGlobal("reportError", reported);
          const acted: string[] = [];
          let picked: unknown[] = [];
          let table!: AsTableHandle;
          const { root = {}, grid = {} } = THROWS[name]!;
          const options = { ...grid, ...GRID, selectOn: "control" } as const;
          function Page({ state: { rows, more, tab } }: { state: State }) {
            const own = useTable({
              rows,
              columns: COLUMNS,
              rowValueFn: (row) => row.id,
              selectionPersistence: "persist",
              onMainAction: (row) => void acted.push(String(row.id)),
              onSelectedRowsChange: (next) => (picked = next),
              ...root,
              ...more,
            });
            useEffect(() => {
              table = own;
            });
            return (
              <AsTableRoot table={own} types={types}>
                <Fragment key={kind.includes("key") ? tab : 0}>{KINDS[kind]!(options)}</Fragment>
              </AsTableRoot>
            );
          }
          async function check(container: HTMLElement) {
            const shown = () =>
              shownRows(container).filter((row) => row.textContent!.includes("Product"));
            const ids = shown().map(idOf);
            const loaded = table.getState().results.map((row) => row.id);
            expect(ids.length).toBeGreaterThan(0);
            // A window table has one more in sight.
            expect(ids.slice(0, loaded.length)).toEqual(loaded.slice(0, ids.length));
            for (const [i, id] of ids.entries()) {
              const row = shown()[i]!;
              const isBad = id === "p4";
              if (name === "rowClass") expect(row.classList.contains(`of-${id}`)).toBe(!isBad);
              if (name === "rowAttrs") expect(row.title).toBe(isBad ? "" : `of-${id}`);
              if (name === "enabled" || name === "href") {
                const link = row.querySelector("a")?.getAttribute("href");
                expect(link).toBe(isBad ? undefined : `/${id}`);
              }
              const isFree = !(isBad && name === "rowSelectable");
              expect(row.getAttribute("data-selectable")).toBe(isFree ? null : "false");
              acted.length = 0;
              row.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
              flushSync(() => table.setActive(i));
              press(row, "Enter");
              expect(acted).toEqual([id, id]);
              flushSync(() => table.clearSelection());
              await click(shown()[i]!.querySelector("[role=checkbox]"));
              expect(picked.map((one) => (one as AsRow).id ?? one)).toEqual(isFree ? [id] : []);
            }
          }
          const steps = states.map((state, i) => ({ ...state, tab: i % 2 }));
          const { container, set } = await through(Page, steps.slice(0, 1), strict);
          await check(container);
          for (const state of steps.slice(1)) {
            update(() => set(state));
            await settle();
            await check(container);
          }
          await settle();
          expect(reported.mock.calls.map(([error]) => String(error))).toEqual([
            "Error: nothing of p4",
          ]);
          vi.unstubAllGlobals();
        });
      });
    });
  });

  it("on a page the server sends", async () => {
    vi.stubGlobal("reportError", vi.fn());
    const { url, clientFactory } = server(products(9));
    const opened: string[] = [];
    const { container } = await through(
      ({ state: { tab = 1 } }: { state: State }) => (
        <AsTableRoot
          url={url}
          clientFactory={clientFactory}
          pagination={{ page: tab, itemsPerPage: 3 }}
          onMainAction={(row) => void opened.push(String(row.id))}
        >
          <AsTable rowClass={say} />
        </AsTableRoot>
      ),
      [{ rows: [] }, { rows: [], tab: 2 }],
      false,
    );
    await vi.waitFor(() => expect(shownRows(container).map(idOf)).toEqual(["p3", "p4", "p5"]));
    for (const row of shownRows(container)) {
      row.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    }
    expect(opened).toEqual(["p3", "p4", "p5"]);
    expect(shownRows(container).map((row) => row.className)).toEqual(["of-p3", "", "of-p5"]);
    vi.unstubAllGlobals();
  });
});

it.each(["rows", "url"])("a copy of a row can be selected when the row can: %s", async (how) => {
  const { url, clientFactory } = server(products(3));
  const own = how === "rows" ? { rows: some(0, 1, 2), columns: COLUMNS } : { url, clientFactory };
  let table!: AsTableHandle;
  let picked: unknown[] = [];
  function Copies() {
    const handle = useTableContext();
    useEffect(() => {
      table = handle;
    });
    const { results, isRowSelectable } = useTableState();
    return results.map((row, i) => String(isRowSelectable({ ...row }, i).ok)).join();
  }
  const { container } = await render(
    <AsTableRoot {...own} rowValueFn={(row) => row.id} onSelectedRowsChange={(to) => (picked = to)}>
      <AsTable select="multi" rowSelectable={(row) => row.id !== "p1"} />
      <output>
        <Copies />
      </output>
    </AsTableRoot>,
  );
  await settle();
  expect(container.querySelector("output")!.textContent).toBe("true,false,true");
  for (const [i, row] of table.getState().results.entries())
    table.toggleRow({ ...row }, i, "multi");
  expect(picked).toEqual(["p0", "p2"]);
});

// WHY: such a value is no row, so the function was asked about none, and all copies could be selected.
it.each([
  ["an object of the row", (row: AsRow) => row.ref],
  ["another object each time", (row: AsRow) => ({ id: row.id })],
  ["the row itself", undefined],
] as const)("a copy is judged as the row when its value is %s", async (_, rowValueFn) => {
  let table!: AsTableHandle;
  let picked: unknown[] = [];
  const asked: unknown[] = [];
  function Table() {
    const handle = useTableContext();
    useEffect(() => {
      table = handle;
    });
    return null;
  }
  const rows = some(0, 1, 2).map((row) => ({ ...row, ref: { of: row.id } }));
  await render(
    <AsTableRoot
      rows={rows}
      columns={COLUMNS}
      rowValueFn={rowValueFn}
      onSelectedRowsChange={(to) => (picked = to)}
    >
      <AsTable
        select="multi"
        rowSelectable={(row) => {
          asked.push(row.id);
          return row.id !== "p1";
        }}
      />
      <Table />
    </AsTableRoot>,
  );
  await settle();
  asked.length = 0;
  const { results, isRowSelectable } = table.getState();
  expect(results.map((row, i) => isRowSelectable({ ...row }, i).ok)).toEqual([true, false, true]);
  expect(asked).toEqual(["p0", "p1", "p2"]);
  for (const [i, row] of results.entries()) table.toggleRow({ ...row }, i, "multi");
  expect(picked).toHaveLength(2);
});

it("a row for which `sortValue` throws is sorted as one without a value", async () => {
  const reported = vi.fn();
  vi.stubGlobal("reportError", reported);
  const displayColumns: DisplayColumnDef[] = [
    {
      key: "rank",
      label: "Rank",
      sortable: "local",
      sortValue: (row) => {
        if (row.id === "p4") throw new Error("no rank of p4");
        return String(row.id);
      },
    },
  ];
  const page = (rows: AsRow[], direction: "asc" | "desc" = "asc") => (
    <AsTableRoot
      rows={rows}
      columns={COLUMNS}
      displayColumns={displayColumns}
      sorters={[{ field: "rank", direction }]}
    >
      <AsTable />
    </AsTableRoot>
  );
  const { container, rerender } = await render(page(some(5, 3)));
  const shown = () => shownRows(container).map((row) => /Product \d/.exec(row.textContent!)![0]);
  await settle();
  expect(shown()).toEqual(["Product 3", "Product 5"]);
  await rerender(page(some(5, 4, 3)));
  await settle();
  expect(shown()).toEqual(["Product 4", "Product 3", "Product 5"]);
  await rerender(page(some(5, 4, 3), "desc"));
  await settle();
  expect(shown()).toEqual(["Product 5", "Product 3", "Product 4"]);
  expect(reported.mock.calls.map(([error]) => String(error))).toEqual(["Error: no rank of p4"]);
  vi.unstubAllGlobals();
});

describe("the menu of a row for which a link throws", () => {
  const say = (row: AsRow) => {
    if (row.id === "p1") throw new Error("nothing of p1");
    return `/${String(row.id)}`;
  };
  const items = () => [...document.querySelectorAll<HTMLElement>("[role=menuitem]")];
  const texts = () =>
    items().map((item) => [item.textContent, item.tagName, item.getAttribute("href")]);

  async function page(where: string) {
    const ran: unknown[] = [];
    const told: string[] = [];
    const reported = vi.fn();
    vi.stubGlobal("reportError", reported);
    const onInvoke = (row: AsRow) => void ran.push(row.id);
    const extra: LocalRowAction[] = [
      { name: "open", label: "Open", href: say },
      { name: "both", label: "Both", href: say, onInvoke },
      { name: "run", label: "Run", onInvoke },
    ];
    const { container } = await render(
      <AsTableRoot
        rows={some(0, 1)}
        columns={COLUMNS}
        types={types}
        rowValueFn={(row) => row.id}
        rowActions={{ extra }}
        defaultSelectedRows={where === "toolbar" ? ["p1"] : []}
        onAction={(action) => void told.push(action.name)}
      >
        <AsTableActions />
        <AsTable {...GRID} />
      </AsTableRoot>,
    );
    async function open(place = 1) {
      const button =
        where === "toolbar"
          ? container.querySelector(".as-table-actions-more")!
          : container.querySelectorAll(".as-row-actions-more")[place]!;
      await click(button);
    }
    return { container, open, ran, told, reported };
  }
  afterEach(() => vi.unstubAllGlobals());

  it("the row for which it does not throw has all of them", async () => {
    const { open } = await page("row");
    await open(0);
    expect(texts()).toEqual([
      ["Open", "A", "/p0"],
      ["Both", "A", "/p0"],
      ["Run", "DIV", null],
    ]);
  });

  describe.each(["row", "toolbar"])("%s", (where) => {
    it("opens, without the action that is nothing but this link", async () => {
      const { container, open, reported } = await page(where);
      await open();
      expect(texts()).toEqual([
        ["Both", "DIV", null],
        ["Run", "DIV", null],
      ]);
      expect(shownRows(container)).toHaveLength(2);
      expect(reported).toHaveBeenCalledTimes(1);
    });

    it.each([{}, { ctrlKey: true }, { metaKey: true }])(
      "a click with %o runs the action on this row, and opens no page",
      async (keys) => {
        const { open, ran, told, reported } = await page(where);
        const opened = vi.spyOn(window, "open").mockImplementation(() => null);
        const { href } = location;
        await open();
        const [both] = items();
        both!.dispatchEvent(new MouseEvent("auxclick", { bubbles: true, button: 1 }));
        await settle();
        expect(ran).toEqual([]);
        both!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, ...keys }));
        both!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...keys }));
        await settle();
        expect([ran, told]).toEqual([["p1"], ["both"]]);
        expect(opened).not.toHaveBeenCalled();
        expect(location.href).toBe(href);
        expect(reported).toHaveBeenCalledTimes(1);
      },
    );
  });
});

it("an open menu has the link as soon as it does not throw any more", async () => {
  const lookups: { of: string }[] = [{ of: "found" }];
  vi.stubGlobal("reportError", vi.fn());
  const { container, set } = await through(
    ({ state: { tab } }: { state: State }) => (
      <AsTableRoot
        rows={DATA}
        columns={COLUMNS}
        types={types}
        rowActions={{
          extra: [
            { name: "open", label: "Open", href: () => `/${lookups[tab!]!.of}` },
            { name: "run", label: "Run", onInvoke: () => {} },
          ],
        }}
      >
        <AsTable {...GRID} />
      </AsTableRoot>
    ),
    [{ rows: [], tab: 1 }],
    false,
  );
  const links = () =>
    [...document.querySelectorAll("[role=menuitem]")].map((item) => item.getAttribute("href"));
  await click(container.querySelector(".as-row-actions-more"));
  expect(links()).toEqual([null]);
  set({ rows: [], tab: 0 });
  await settle();
  expect(links()).toEqual(["/found", null]);
  vi.unstubAllGlobals();
});

it("the functions of an action may be methods, and each gets its arguments", async () => {
  const heard = new Set<string>();
  const kindOf = (value: unknown) =>
    Object.keys(value as object)
      .toSorted()
      .join();
  function told<R>(name: string, say: (row: AsRow) => R) {
    return (...args: unknown[]): R => {
      heard.add(`${name}: ${args.map(kindOf).join(" | ")}`);
      return say(args[0] as AsRow);
    };
  }
  const ran: unknown[] = [];
  const actions = () => {
    const own = {
      name: "x",
      label: "X",
      only: ["p1"],
      enabled(row: AsRow) {
        return this.only.includes(row.id as string);
      },
      href(row: AsRow) {
        return `/${this.name}/${String(row.id)}`;
      },
    };
    const other = {
      name: "y",
      label: "Y",
      only: ["p0"],
      enabled(row: AsRow) {
        return this.only.includes(row.id as string);
      },
      onInvoke(row: AsRow, pk?: Record<string, unknown>) {
        ran.push([this.only, row.id, pk]);
      },
    };
    return { extra: [own, other] };
  };
  const { container } = await through(
    ({ state: { rows } }: { state: State }) => (
      <AsTableRoot
        rows={rows}
        columns={COLUMNS}
        types={types}
        rowActions={actions()}
        rowValueFn={told("rowValueFn", (row) => row.id)}
      >
        <AsTable
          {...GRID}
          rowClass={told("rowClass", () => "x")}
          rowAttrs={told("rowAttrs", () => ({}))}
          rowSelectable={told("rowSelectable", () => true)}
        />
      </AsTableRoot>
    ),
    [{ rows: [{ id: "p0" }, { id: "p1" }] }, { rows: [{ id: "p1" }, { id: "p0" }] }],
    false,
  );
  const links = shownRows(container).map((row) => row.querySelector("a")?.getAttribute("href"));
  expect(links).toEqual(["/x/p1", undefined]);
  await click(shownRows(container)[1]!.querySelector("button"));
  expect(ran).toEqual([[["p0"], "p0", undefined]]);
  expect([...heard].toSorted()).toEqual([
    "rowAttrs: id | index,selected",
    "rowClass: id | index,selected",
    "rowSelectable: id | index,selected",
    "rowValueFn: id",
  ]);
});
