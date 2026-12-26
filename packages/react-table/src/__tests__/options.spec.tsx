import { memo, StrictMode, useEffect, useState, type ComponentPropsWithoutRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AsFilters,
  AsTable,
  AsTableRoot,
  createDefaultCellTypes,
  useAsTableGrid,
  useAsTableHeader,
  useTable,
  useTableContext,
  useTableSearch,
  useTableUrlQuery,
  type AsGrid,
  type AsHeaderCellView,
  type AsRow,
  type AsTableHandle,
  type AsTableRootProps,
  type UseTableOptions,
} from "../index";
import { useTracked } from "@atscript/react-form/reactivity";
import { coreOf } from "../hooks/table-handle";
import { click, input, press, render, settle } from "./helpers";
import { products, server } from "./server";

afterEach(() => vi.restoreAllMocks());
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function warnings() {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  return () => warn.mock.calls.map(([text]) => String(text));
}

function Search() {
  return <input type="search" {...useTableSearch().inputProps} />;
}

/** Types letter by letter, 10 ms each. */
async function typeSlowly(element: HTMLInputElement, text: string) {
  element.focus();
  for (const letter of text) {
    input(element, element.value + letter);
    await wait(10);
  }
}

describe("an app that stores a value later than it hears of it", () => {
  it("does not undo what is typed meanwhile", async () => {
    const api = server();
    const told: string[] = [];
    function Page() {
      const [text, setText] = useState("");
      return (
        <AsTableRoot
          url={api.url}
          clientFactory={api.clientFactory}
          searchTerm={text}
          onSearchTermChange={(next) => {
            told.push(next);
            setTimeout(() => setText(next), 60);
          }}
        >
          <Search />
          <button type="button" onClick={() => setText("I")} />
          <output>{text}</output>
        </AsTableRoot>
      );
    }
    const { container } = await render(<Page />);
    const search = container.querySelector("input")!;
    await typeSlowly(search, "Item 123");
    expect(search.value).toBe("Item 123");
    await wait(100);
    expect(search.value).toBe("Item 123");
    expect(told.at(-1)).toBe("Item 123");
    expect(container.querySelector("output")!.textContent).toBe("Item 123");
    // A value the app wants counts, also one that was told before.
    await click(container.querySelector("button"));
    expect(search.value).toBe("I");
  });

  it("does not undo what is typed meanwhile when it is a router", async () => {
    const api = server();
    function Page() {
      const [address, setAddress] = useState("");
      const url = useTableUrlQuery({
        search: address,
        replace: (next) => void setTimeout(() => setAddress(next), 60),
      });
      return (
        <AsTableRoot {...url} url={api.url} clientFactory={api.clientFactory}>
          <Search />
          <output>{address}</output>
        </AsTableRoot>
      );
    }
    const { container } = await render(<Page />);
    const search = container.querySelector("input")!;
    await typeSlowly(search, "Item 123");
    await wait(100);
    expect(search.value).toBe("Item 123");
    expect(container.querySelector("output")!.textContent).toContain("Item");
  });

  it("does not undo it either with `urlQuery` in a state of its own", async () => {
    const api = server();
    function Page() {
      const [query, setQuery] = useState("");
      return (
        <AsTableRoot
          url={api.url}
          clientFactory={api.clientFactory}
          urlQuery={query}
          onUrlQueryChange={(next) => void setTimeout(() => setQuery(next), 60)}
        >
          <Search />
        </AsTableRoot>
      );
    }
    const { container } = await render(<Page />);
    const search = container.querySelector("input")!;
    await typeSlowly(search, "Item 123");
    await wait(100);
    expect(search.value).toBe("Item 123");
  });
});

it("a change is taken back with `table.set`, also inside of its `on…Change`", async () => {
  const api = server();
  let table!: AsTableHandle;
  function Page() {
    const own = useTable({
      url: api.url,
      clientFactory: api.clientFactory,
      onSortersChange: (sorters) => {
        if (sorters.some(({ field }) => field === "price")) table.set({ sorters: [] });
      },
    });
    useEffect(() => {
      table = own;
    });
    return <AsTableRoot table={own} />;
  }
  await render(<Page />);
  table.set({ sorters: [{ field: "price", direction: "asc" }] });
  await settle();
  expect(table.getState().sorters).toEqual([]);
  table.set({ sorters: [{ field: "name", direction: "asc" }] });
  await settle();
  expect(table.getState().sorters).toEqual([{ field: "name", direction: "asc" }]);
});

/** What the selection holds for a row. */
function keyOf(table: AsTableHandle) {
  table.clearSelection();
  table.toggleRow({ id: "p1" }, 0, "single");
  return table.getState().selectedRows[0];
}
const linkOf = (table: AsTableHandle) =>
  table.actions.href({ name: "x", label: "X", level: "table", processor: "navigate", value: "/x" });

it("`queryFn`, `rowValueFn` and `resolveHref` are those of the last render", async () => {
  const api = server();
  let table!: AsTableHandle;
  const asked: string[] = [];
  function Page({ tenant }: { tenant: string }) {
    const own = useTable({
      url: api.url,
      clientFactory: api.clientFactory,
      queryFn: async () => {
        asked.push(tenant);
        return { data: products(3), count: 3, page: 1, itemsPerPage: 50, pages: 1 };
      },
      rowValueFn: (row: AsRow) => `${tenant}/${String(row.id)}`,
      resolveHref: (href) => `/${tenant}${href}`,
    });
    useEffect(() => {
      table = own;
    });
    return <AsTableRoot table={own} />;
  }
  const { rerender } = await render(<Page tenant="a" />);
  await rerender(<Page tenant="b" />);
  table.query();
  await settle();
  expect(asked).toEqual(["a", "b"]);
  expect([keyOf(table), linkOf(table)]).toEqual(["b/p1", "/b/x"]);
});

describe("in development the console says", () => {
  const page = (props: AsTableRootProps) => <AsTableRoot {...props} />;

  it("which options do nothing in a table with `rows`, also `preset` without an app's name", async () => {
    const said = warnings();
    await render(
      page({
        rows: products(1),
        columns: [],
        url: "/x",
        preset: { url: "/p", tableKey: "x" },
        queryFn: async () => ({ data: [], count: 0, page: 1, itemsPerPage: 1, pages: 0 }),
        onUrlQueryChange: () => {},
        forceSorters: [{ field: "id", direction: "asc" }],
        alwaysSelected: ["id"],
        weekStart: 1,
        blockQuery: true,
        queryRows: false,
        refreshOnAction: false,
        ignoreSortersWhenSearched: true,
        filters: {},
      }),
    );
    expect(said()).toEqual(
      [
        "url",
        "preset",
        "queryFn",
        "onUrlQueryChange",
        "forceSorters",
        "alwaysSelected",
        "weekStart",
        "blockQuery",
        "queryRows",
        "refreshOnAction",
        "ignoreSortersWhenSearched",
        "filters",
      ].map((name) => `[atscript-ui] \`${name}\` does nothing in a table with \`rows\`.`),
    );
  });

  it("the same of a filter that comes later, once", async () => {
    const said = warnings();
    const own = { rows: products(1), columns: [] };
    const view = await render(page(own));
    expect(said()).toEqual([]);
    for (const id of [1, 2]) await view.rerender(page({ ...own, forceFilters: { id } }));
    expect(said()).toEqual(["[atscript-ui] `forceFilters` does nothing in a table with `rows`."]);
  });

  it("that `urlQuery` needs `onUrlQueryChange`", async () => {
    const { url, clientFactory } = server();
    const said = warnings();
    await render(page({ url, clientFactory, urlQuery: "name=x" }));
    expect(said()).toEqual(["[atscript-ui] `urlQuery` does nothing without `onUrlQueryChange`."]);
  });

  it("that `limit` is read once", async () => {
    const { url, clientFactory } = server();
    const options: UseTableOptions = { url, clientFactory, limit: 5 };
    const said = warnings();
    const { rerender } = await render(page(options));
    await rerender(page({ ...options }));
    expect(said()).toEqual([]);
    await rerender(page({ ...options, limit: 10 }));
    expect(said()).toHaveLength(1);
    expect(said()[0]).toContain("`limit` changed after the table was made");
  });

  it("which other options are read once, and nothing of arrays with the same content", async () => {
    const said = warnings();
    const first: UseTableOptions = {
      rows: products(1),
      columns: [],
      searchPaths: ["name"],
      localSort: true,
      blockSize: 10,
      dragReleaseDebounceMs: 5,
      queryOnMount: true,
      selectionPersistence: "trim",
    };
    const { rerender } = await render(page(first));
    await rerender(page({ ...first, searchPaths: ["name"] }));
    expect(said()).toEqual([]);
    await rerender(
      page({
        ...first,
        searchPaths: ["status"],
        localSort: false,
        blockSize: 20,
        dragReleaseDebounceMs: 6,
        queryOnMount: false,
        selectionPersistence: "persist",
      }),
    );
    expect(new Set(said().map((text) => /`(\w+)` changed/.exec(text)?.[1]))).toEqual(
      new Set([
        "blockSize",
        "dragReleaseDebounceMs",
        "localSort",
        "queryOnMount",
        "searchPaths",
        "selectionPersistence",
      ]),
    );
  });

  it("which function came or went after the table was made, and what the table does then", async () => {
    const { url, clientFactory } = server();
    const said = warnings();
    let table!: AsTableHandle;
    function Page(props: Pick<UseTableOptions, "resolveHref" | "rowValueFn">) {
      const own = useTable({ url, clientFactory, ...props });
      useEffect(() => {
        table = own;
      });
      return <AsTableRoot table={own} />;
    }
    const { rerender } = await render(<Page resolveHref={(to) => `/a${to}`} />);
    await rerender(<Page resolveHref={(to) => `/b${to}`} />);
    expect(said()).toEqual([]);
    await rerender(<Page rowValueFn={(row) => row.id} />);
    expect([keyOf(table), linkOf(table)]).toEqual([{ id: "p1" }, "/a/x"]);
    expect(said()).toEqual([
      expect.stringContaining("`rowValueFn` came after the table was made without one"),
      expect.stringContaining("`resolveHref` is gone, and the table goes on with its first one"),
    ]);
  });

  it("which key of `cells` and `headers` is no column", async () => {
    const { url, clientFactory } = server();
    const said = warnings();
    const cells = { name: () => "n", pirce: () => "p" };
    const table = (key: number) => (
      <AsTableRoot url={url} clientFactory={clientFactory} types={createDefaultCellTypes()}>
        <output>{key}</output>
        <AsTable cells={cells} headers={{ statsu: () => "s" }} />
      </AsTableRoot>
    );
    const { rerender } = await render(table(1));
    await rerender(table(2));
    expect(said().map((text) => /`(\w+)` has "(\w+)"/.exec(text)?.slice(1))).toEqual([
      ["headers", "statsu"],
      ["cells", "pirce"],
    ]);
  });
});

it("a memoized header of an app's own hears that columns cannot be moved any more", async () => {
  const { url, clientFactory } = server();
  const Cell = memo(function Cell({ grid, view }: { grid: AsGrid; view: AsHeaderCellView }) {
    const props: ComponentPropsWithoutRef<"th"> = grid.getHeaderProps(view);
    return <th {...props}>{view.column.label}</th>;
  });
  function Own({ reorderable }: { reorderable: boolean }) {
    const grid = useAsTableGrid({ reorderable });
    const { cells } = useAsTableHeader(grid);
    return (
      <table>
        <thead>
          <tr>
            {cells.map((view) => (
              <Cell key={view.column.path} grid={grid} view={view} />
            ))}
          </tr>
        </thead>
      </table>
    );
  }
  const page = (reorderable: boolean) => (
    <AsTableRoot url={url} clientFactory={clientFactory}>
      <Own reorderable={reorderable} />
    </AsTableRoot>
  );
  const { container, rerender } = await render(page(true));
  const movable = () =>
    [...container.querySelectorAll("th")].map((th) => th.getAttribute("draggable"));
  expect(movable()).toEqual(Array(4).fill("true"));
  await rerender(page(false));
  expect(movable()).toEqual(Array(4).fill(null));
});

it("the popover with the other filter fields has the name of its button", async () => {
  const { url, clientFactory } = server();
  const { container } = await render(
    <AsTableRoot url={url} clientFactory={clientFactory} defaultFilterFields={["name", "price"]}>
      <AsFilters maxVisible={1} />
    </AsTableRoot>,
  );
  const button = container.querySelector(".as-filters-overflow-trigger")!;
  await click(button);
  const popover = document.querySelector("[role=dialog]")!;
  expect(popover.getAttribute("aria-label")).toBe(button.getAttribute("aria-label"));
});

it("Escape in that popover closes a filter dialog that is on its way, and not the popover", async () => {
  const { url, clientFactory } = server();
  const { container } = await render(
    <AsTableRoot url={url} clientFactory={clientFactory} defaultFilterFields={["name", "price"]}>
      <AsFilters maxVisible={1} />
    </AsTableRoot>,
  );
  await click(container.querySelector(".as-filters-overflow-trigger"));
  const field = document.querySelector<HTMLInputElement>(".as-filters-overflow input")!;
  field.focus();
  press(field, "F4");
  press(field, "Escape");
  await wait(50);
  const open = [...document.querySelectorAll("[role=dialog]")].map((dialog) => dialog.className);
  expect(open).toEqual(["as-filters-overflow"]);
});

it("a table that is mounted again asks for its first page once, in StrictMode too", async () => {
  const api = server();
  let setShown!: (shown: boolean) => void;
  function State() {
    const { state } = coreOf(useTableContext());
    return useTracked(() => String(state.includeActions.value));
  }
  function Page() {
    const [shown, set] = useState(true);
    useEffect(() => {
      setShown = set;
    }, []);
    if (!shown) return null;
    return (
      <AsTableRoot
        url={api.url}
        clientFactory={api.clientFactory}
        rowActions={{ extra: [{ name: "open", label: "Open", href: () => "#" }] }}
      >
        <State />
        <AsTable rowActionsColumn="last" />
      </AsTableRoot>
    );
  }
  await render(
    <StrictMode>
      <Page />
    </StrictMode>,
  );
  expect(api.pages).toHaveBeenCalledTimes(1);
  setShown(false);
  await settle();
  setShown(true);
  await vi.waitFor(() => expect(api.pages).toHaveBeenCalledTimes(2));
  await wait(50);
  await settle();
  expect(api.pages).toHaveBeenCalledTimes(2);
  expect(api.meta).toHaveBeenCalledTimes(1);
});
