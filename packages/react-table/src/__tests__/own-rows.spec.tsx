import {
  startTransition,
  StrictMode,
  Suspense,
  use,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { describe, expect, it, vi } from "vitest";
import {
  AsTable,
  AsTableRoot,
  AsWindowTable,
  useTable,
  useTableState,
  type AsCells,
  type AsRow,
  type AsTableHandle,
  type ColumnDef,
  type UseTableOptions,
} from "../index";
import { input, render, settle } from "./helpers";
import { products } from "./server";

// Rows the app holds itself (`rows` of a table): what is on the page after a commit is the rows of
// that commit.

const column = (path: string, type = "text") =>
  ({ path, label: path, type, sortable: true, filterable: true }) as unknown as ColumnDef;
const COLUMNS = [column("name"), column("price", "number")];
const names = (root: ParentNode) =>
  [...root.querySelectorAll("tbody tr td:first-child")].map(
    (cell) => cell.querySelector("input")?.value ?? cell.textContent,
  );

/** Holds the table of the test. */
function Own({
  children,
  onTable,
  ...options
}: UseTableOptions & { children?: ReactNode; onTable?: (table: AsTableHandle) => void }) {
  const table = useTable(options);
  useEffect(() => {
    onTable?.(table);
  });
  return <AsTableRoot table={table}>{children ?? <AsTable />}</AsTableRoot>;
}

/** Both ways to make a table of rows. */
const WAYS = [
  ["<AsTableRoot rows>", AsTableRoot as typeof Own],
  ["useTable({ rows })", Own],
] as const;

describe.each(WAYS)("%s", (_, Root) => {
  it("has the new rows once they are committed", async () => {
    let set!: (rows: AsRow[]) => void;
    function Page() {
      const [rows, setRows] = useState<AsRow[]>(products(2));
      useEffect(() => {
        set = setRows;
      }, []);
      return (
        <Root rows={rows} columns={COLUMNS}>
          <AsTable />
        </Root>
      );
    }
    const { container } = await render(<Page />);
    expect(names(container)).toEqual(["Product 0", "Product 1"]);
    flushSync(() => set(products(3)));
    expect(names(container)).toEqual(["Product 0", "Product 1", "Product 2"]);
    flushSync(() => set([]));
    expect(names(container)).toEqual([]);
    flushSync(() => set(products(1)));
    expect(names(container)).toEqual(["Product 0"]);
  });

  it("keeps the caret of a controlled input in a cell", async () => {
    function Page() {
      const [rows, setRows] = useState<AsRow[]>(products(2));
      const cells: AsCells = {
        name: ({ row, value }) => (
          <input
            value={String(value)}
            onChange={({ target }) =>
              setRows(rows.map((one) => (one === row ? { ...one, name: target.value } : one)))
            }
          />
        ),
      };
      return (
        <Root rows={rows} columns={COLUMNS}>
          <AsTable cells={cells} />
        </Root>
      );
    }
    const { container } = await render(
      <StrictMode>
        <Page />
      </StrictMode>,
    );
    const field = container.querySelector("input")!;
    field.focus();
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
    // React has not put the text of before back into it, which moves the caret to the end.
    expect(writes).toEqual([]);
    expect(names(container)).toEqual(["ProXduct 0", "Product 1"]);
    await settle();
    expect(writes).toEqual([]);
  });

  it("sorts, searches and turns the pages of new rows at once", async () => {
    let set!: (rows: AsRow[]) => void;
    function Page() {
      const [rows, setRows] = useState<AsRow[]>(products(5));
      useEffect(() => {
        set = setRows;
      }, []);
      return (
        <Root
          rows={rows}
          columns={COLUMNS}
          searchPaths={["name"]}
          defaultSearchTerm="Product"
          defaultSorters={[{ field: "price", direction: "desc" }]}
          defaultPagination={{ page: 2, itemsPerPage: 2 }}
        >
          <AsTable />
        </Root>
      );
    }
    const { container } = await render(<Page />);
    expect(names(container)).toEqual(["Product 2", "Product 1"]);
    flushSync(() =>
      set([...products(5), { name: "Bolt", price: 90 }, { name: "Product X", price: 80 }]),
    );
    expect(names(container)).toEqual(["Product 3", "Product 2"]);
    // Its page is gone.
    flushSync(() => set(products(1)));
    expect(names(container)).toEqual(["Product 0"]);
    await settle();
    expect(names(container)).toEqual(["Product 0"]);
  });

  it("has them in an effect of the page, and a cell never gets a row the page has dropped", async () => {
    let drop!: () => void;
    const seen: string[][] = [];
    function Page() {
      const [rows, setRows] = useState<AsRow[]>(products(3));
      useEffect(() => {
        drop = () => setRows((now) => now.slice(1));
      }, []);
      const notes = Object.fromEntries(rows.map((row) => [row.id as string, { text: row.name }]));
      useEffect(() => void seen.push(names(document)), [rows]);
      return (
        <Root rows={rows} columns={COLUMNS}>
          <AsTable cells={{ name: ({ row }) => String(notes[row.id as string]!.text) }} />
        </Root>
      );
    }
    await render(<Page />);
    flushSync(drop);
    expect(seen.at(-1)).toEqual(["Product 1", "Product 2"]);
  });

  it("a window table has them too", async () => {
    let set!: (rows: AsRow[]) => void;
    function Page() {
      const [rows, setRows] = useState<AsRow[]>(products(40));
      useEffect(() => {
        set = setRows;
      }, []);
      return (
        <Root rows={rows} columns={COLUMNS} blockSize={10}>
          <AsWindowTable rows={5} />
        </Root>
      );
    }
    const { container } = await render(<Page />);
    const first = names(container);
    expect(first[0]).toBe("Product 0");
    flushSync(() => set(products(40).map(({ id }) => ({ id, name: `New ${id}` }))));
    expect(names(container)).toEqual(first.map((_, i) => `New p${i}`));
    flushSync(() => set(products(2)));
    expect(names(container)).toEqual(["Product 0", "Product 1"]);
    await settle();
    expect(names(container)).toEqual(["Product 0", "Product 1"]);
  });

  it("shows nothing of a render that React drops", async () => {
    const never = new Promise<never>(() => {});
    const Wait = ({ wait }: { wait: boolean }) => (wait ? use(never) : null);
    let set!: (state: { rows: AsRow[]; wait: boolean }) => void;
    let other!: (count: number) => void;
    function Count() {
      const [count, setCount] = useState(0);
      useEffect(() => {
        other = setCount;
      }, []);
      const total = useTableState((state) => state.totalCount);
      return <output>{`${count} ${total}`}</output>;
    }
    function Page() {
      const [{ rows, wait }, setState] = useState({ rows: products(2) as AsRow[], wait: false });
      useEffect(() => {
        set = setState;
      }, []);
      return (
        <Suspense>
          <Root rows={rows} columns={COLUMNS}>
            <AsTable />
            <Count />
          </Root>
          <Wait wait={wait} />
        </Suspense>
      );
    }
    const { container } = await render(<Page />);
    startTransition(() => set({ rows: products(5), wait: true }));
    await settle();
    flushSync(() => other(1));
    expect(names(container)).toHaveLength(2);
    expect(container.querySelector("output")!.textContent).toBe("1 2");
    flushSync(() => set({ rows: products(3), wait: false }));
    expect(names(container)).toHaveLength(3);
    expect(container.querySelector("output")!.textContent).toBe("1 3");
  });

  it("reads them below with `useTableState`, and in the children, without another render", async () => {
    let set!: (rows: AsRow[]) => void;
    const seen: string[] = [];
    function Below() {
      const results = useTableState((state) => state.results);
      const total = useTableState((state) => state.totalCount);
      useEffect(() => void seen.push(`${results.length} ${total}`));
      return null;
    }
    function Page() {
      const [rows, setRows] = useState<AsRow[]>(products(2));
      useEffect(() => {
        set = setRows;
      }, []);
      return (
        <Root rows={rows} columns={COLUMNS} limit={3}>
          <Below />
        </Root>
      );
    }
    await render(<Page />);
    seen.length = 0;
    flushSync(() => set(products(4)));
    await settle();
    expect(seen).toEqual(["3 4"]);
  });
});

describe("useTableState in the component that makes the table", () => {
  /** Stops a loop a real browser would not get out of. */
  function counted(limit = 40) {
    let renders = 0;
    return {
      now: () => renders,
      one() {
        if (++renders > limit) throw new Error("It renders again and again.");
      },
    };
  }

  it("ends with `data ?? []`, and has the rows with the data", async () => {
    const renders = counted();
    let set!: (data: AsRow[]) => void;
    const seen: number[] = [];
    function Page() {
      renders.one();
      const [data, setData] = useState<AsRow[]>();
      useEffect(() => {
        set = setData;
      }, []);
      const table = useTable({ rows: data ?? [], columns: COLUMNS });
      const results = useTableState((state) => state.results, table);
      useEffect(() => void seen.push(results.length));
      return (
        <AsTableRoot table={table}>
          <AsTable />
        </AsTableRoot>
      );
    }
    const { container } = await render(
      <StrictMode>
        <Page />
      </StrictMode>,
    );
    seen.length = 0;
    flushSync(() => set(products(2)));
    expect(names(container)).toHaveLength(2);
    const after = renders.now();
    await settle();
    expect(renders.now()).toBe(after);
    expect(new Set(seen)).toEqual(new Set([2]));
  });

  it("ends with rows made anew at every render", async () => {
    const renders = counted();
    let again!: (count: number) => void;
    function Page() {
      renders.one();
      const [count, setCount] = useState(2);
      useEffect(() => {
        again = setCount;
      }, []);
      const rows = products(count).map(({ id, name }) => ({ id, name: `${name}!` }));
      const table = useTable({ rows, columns: COLUMNS });
      const results = useTableState((state) => state.results, table);
      return (
        <AsTableRoot table={table}>
          <AsTable />
          <output>{results.length}</output>
        </AsTableRoot>
      );
    }
    const { container } = await render(<Page />);
    flushSync(() => again(3));
    await settle();
    expect(names(container)).toEqual(["Product 0!", "Product 1!", "Product 2!"]);
    expect(container.querySelector("output")!.textContent).toBe("3");
  });

  it("keeps the handle and `results` for the same rows in another array", async () => {
    let again!: (count: number) => void;
    const tables = new Set<AsTableHandle>();
    const lists = new Set<unknown>();
    const rows = products(2);
    function Page() {
      const [, setCount] = useState(0);
      useEffect(() => {
        again = setCount;
      }, []);
      const table = useTable({ rows: [...rows], columns: COLUMNS });
      const results = useTableState((state) => state.results, table);
      useEffect(() => {
        tables.add(table);
        lists.add(results);
      });
      return <AsTableRoot table={table} />;
    }
    await render(<Page />);
    lists.clear();
    for (const count of [1, 2, 3]) flushSync(() => again(count));
    await settle();
    expect(tables.size).toBe(1);
    expect(lists.size).toBe(1);
  });
});

describe("what the user has done", () => {
  it("keeps the selection by key, and drops the rows that are gone", async () => {
    let set!: (rows: AsRow[]) => void;
    const onSelectedRowsChange = vi.fn();
    function Page() {
      const [rows, setRows] = useState<AsRow[]>(products(3));
      useEffect(() => {
        set = setRows;
      }, []);
      return (
        <AsTableRoot
          rows={rows}
          columns={COLUMNS}
          rowValueFn={(row) => row.id}
          defaultSelectedRows={["p1", "p2"]}
          onSelectedRowsChange={onSelectedRowsChange}
        >
          <AsTable select="multi" />
        </AsTableRoot>
      );
    }
    const { container } = await render(<Page />);
    const selected = () =>
      [...container.querySelectorAll("tbody tr")].map((row) => row.getAttribute("aria-selected"));
    expect(selected()).toEqual(["false", "true", "true"]);
    flushSync(() => set(products(3).toReversed().slice(1)));
    expect(selected()).toEqual(["true", "false"]);
    await settle();
    expect(selected()).toEqual(["true", "false"]);
    expect(onSelectedRowsChange).toHaveBeenLastCalledWith(["p1"]);
  });

  it("keeps an open dialog and its draft", async () => {
    let set!: (rows: AsRow[]) => void;
    let table!: AsTableHandle;
    function Page() {
      const [rows, setRows] = useState<AsRow[]>(products(3));
      useEffect(() => {
        set = setRows;
      }, []);
      return (
        <Own rows={rows} columns={COLUMNS} onTable={(own) => (table = own)}>
          <AsTable />
        </Own>
      );
    }
    const { container } = await render(<Page />);
    table.showConfigDialog();
    await vi.waitFor(() => expect(document.querySelector("[role=dialog]")).not.toBeNull());
    const dialog = document.querySelector("[role=dialog]");
    const search = dialog!.querySelector<HTMLInputElement>(".as-orderable-list-search")!;
    input(search, "pri");
    flushSync(() => set(products(4)));
    await settle();
    expect(names(container)).toHaveLength(4);
    expect(document.querySelector("[role=dialog]")).toBe(dialog);
    expect(search.value).toBe("pri");
  });
});
