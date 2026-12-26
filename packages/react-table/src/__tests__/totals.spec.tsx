import { StrictMode, useState, type ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AsAnalyticalTable,
  AsNumbers,
  AsTableRoot,
  useAsGroupsStatus,
  useTable,
  useTableGroups,
  useTableTotals,
  type AsTableHandle,
  type TableGrouping,
  type TotalsRow,
  type UseTableOptions,
} from "../index";
import { button, click, render, settle } from "./helpers";
import { pick } from "./sales-page";
import { salesServer } from "./sales";

afterEach(() => vi.restoreAllMocks());

const SUM = { fn: "sum", field: "revenue" } as const;
const COUNT = { fn: "count", field: "*" } as const;
const eq = (value: string) => [{ type: "eq" as const, value: [value] }];
type Api = Awaited<ReturnType<typeof salesServer>>;

async function page(api: Api, children: ReactNode, options: UseTableOptions = {}) {
  let table!: AsTableHandle;
  function Page() {
    const own = useTable({
      url: api.url,
      clientFactory: api.clientFactory,
      defaultGrouping: { by: ["country"], totals: [SUM, COUNT] },
      queryRows: false,
      ...options,
    });
    table = own;
    return <AsTableRoot table={own}>{children}</AsTableRoot>;
  }
  const view = await render(<Page />);
  // The first table loads the rules of a grouping.
  await vi.waitFor(() => expect(table.getState().loadingMetadata).toBe(false));
  await settle();
  return { ...view, table };
}

const lines = (root: ParentNode) =>
  [...root.querySelectorAll(".as-numbers-item")].map((item) => [
    item.querySelector("dt")!.textContent,
    ...[...item.querySelectorAll(".as-numbers-line")].map((line) => line.textContent),
  ]);
/** A filter being typed waits a moment. */
const typed = async () => {
  await new Promise((resolve) => setTimeout(resolve, 600));
  await settle();
};

describe("AsNumbers", () => {
  it("shows the totals of the grouping, a line per currency", async () => {
    const { container } = await page(await salesServer(), <AsNumbers className="mine" id="top" />);
    expect(lines(container)).toEqual([
      ["Revenue", "€2,464.00", "$212.00"],
      ["Rows", "24"],
    ]);
    const list = container.querySelector("dl")!;
    expect([list.className, list.id, list.getAttribute("aria-busy")]).toEqual([
      "as-numbers as-card mine",
      "top",
      null,
    ]);
  });

  it("says where a number comes, keeps old ones, and asks again after an error", async () => {
    const api = await salesServer();
    api.gate.close();
    const { container, table } = await page(api, <AsNumbers />);
    const list = () => container.querySelector("dl");
    const loading = () => container.querySelectorAll(".as-numbers-line-loading").length;
    expect([loading(), list()!.getAttribute("aria-busy")]).toEqual([2, "true"]);
    expect(list()!.className).toBe("as-numbers as-card");
    api.gate.open();
    await settle();
    expect([loading(), list()!.getAttribute("aria-busy")]).toEqual([0, null]);

    api.gate.close();
    table.setFieldFilter("country", eq("FR"));
    await typed();
    expect([list()!.className, lines(container)[1]]).toEqual([
      "as-numbers as-card as-numbers-busy",
      ["Rows", "24"],
    ]);
    api.gate.open();
    await settle();
    expect([list()!.className, lines(container)[1]]).toEqual(["as-numbers as-card", ["Rows", "8"]]);

    api.gate.fail(new Error("Too slow"));
    table.query();
    await settle();
    expect(list()).toBeNull();
    const alert = container.querySelector(".as-numbers-error.as-card[role=alert]")!;
    expect(alert.textContent).toBe("The totals could not be loaded.Try again");
    expect(alert.querySelector("[title]")!.getAttribute("title")).toBe("Too slow");
    api.gate.fail(null);
    button(alert, "Try again").focus();
    await click(button(alert, "Try again"));
    await settle();
    expect(lines(container)[1]).toEqual(["Rows", "8"]);
    // The button is gone, its focus is not. The list takes none after that.
    expect(document.activeElement).toBe(list());
    list()!.blur();
    expect(list()!.hasAttribute("tabindex")).toBe(false);
  });

  it("keep room for the lines they had, until the user filters by another currency", async () => {
    const { container, table } = await page(await salesServer(), <AsNumbers />);
    const room = () =>
      [...container.querySelectorAll<HTMLElement>("dd")].map((value) =>
        value.style.getPropertyValue("--as-numbers-lines"),
      );
    const width = () => container.querySelector("dd")!.dataset.room;
    const all = lines(container)[0]!.slice(1).join("\n");
    expect([room(), width()]).toEqual([["2", "1"], all]);
    table.setFieldFilter("country", eq("FR"));
    await typed();
    expect(lines(container)[0]).toEqual(["Revenue", "€892.00"]);
    expect([room(), width()]).toEqual([["2", "1"], all]);
    table.setFieldFilter("currency", eq("EUR"));
    await typed();
    expect([room(), width()]).toEqual([["1", "1"], "€892.00"]);
  });

  it("has totals of its own, and shows them as the app does", async () => {
    const { container } = await page(
      await salesServer(),
      <AsNumbers totals={[SUM, { fn: "max", field: "revenue" }]}>
        {({ label, fn, lines: all, loading }) => (
          <b>{`${label} ${fn} ${all.map((line) => line.text).join("+")} ${loading}`}</b>
        )}
      </AsNumbers>,
    );
    const texts = [...container.querySelectorAll("dl > .as-numbers-item > b")];
    expect(texts.map((one) => one.textContent)).toEqual([
      "Revenue Sum €2,464.00+$212.00 false",
      "Revenue Maximum €123.00+$112.00 false",
    ]);
  });
});

describe("useTableTotals", () => {
  const seen: TotalsRow[][] = [];
  function Bars({ limit }: { limit?: number }) {
    const { rows, more } = useTableTotals({
      by: "country",
      totals: [{ fn: "count", field: "*" }],
      sort: { direction: "desc" },
      limit,
    });
    seen.push(rows);
    return (
      <output>
        {rows.map((row) => `${row.text}=${row.cells[0]!.lines[0]!.text}`).join()}
        {more && " more"}
      </output>
    );
  }

  it("asks once for options that say the same, and again for others", async () => {
    const api = await salesServer();
    let set!: (limit: number | undefined) => void;
    function Page() {
      const [limit, setLimit] = useState<number>();
      const [, again] = useState(0);
      set = (next) => {
        setLimit(next);
        again((round) => round + 1);
      };
      return (
        <AsTableRoot
          url={api.url}
          clientFactory={api.clientFactory}
          grouping={{ by: [], totals: [{ fn: "count", field: "*" }] }}
          queryRows={false}
        >
          <Bars limit={limit} />
        </AsTableRoot>
      );
    }
    const { container } = await render(<Page />);
    await settle();
    expect(container.textContent).toBe("FR=8,DE=8,empty=8");
    const { length } = api.aggregate.mock.calls;
    set(undefined);
    await settle();
    expect(api.aggregate).toHaveBeenCalledTimes(length);
    set(2);
    await settle();
    expect(api.aggregate.mock.calls.length).toBeGreaterThan(length);
    expect(container.textContent).toBe("FR=8,DE=8 more");
  });

  it("gives the same rows after a refresh that brings nothing new", async () => {
    const api = await salesServer();
    seen.length = 0;
    const { table } = await page(api, <Bars />);
    const before = seen.at(-1)!;
    expect(before).toHaveLength(3);
    const { length } = api.aggregate.mock.calls;
    table.query({ silent: true });
    await settle();
    expect(api.aggregate.mock.calls.length).toBeGreaterThan(length);
    expect(seen.at(-1)).toBe(before);
  });
});

describe("a table with totals of hooks alone", () => {
  function Own() {
    const groups = useTableGroups();
    const { kind, clearFilters } = useAsGroupsStatus(groups);
    if (kind === "empty") return <button onClick={clearFilters}>Show all</button>;
    return groups.rows.map((row) =>
      row.kind === "group" ? (
        <button key={row.key} onClick={() => groups.toggle(row)}>
          {`${row.level} ${row.text} ${row.cells.map((cell) => cell.lines[0]!.text).join(" ")}`}
        </button>
      ) : null,
    );
  }
  const shown = (root: ParentNode) =>
    [...root.querySelectorAll("button")].map((one) => one.textContent);

  it("opens groups, sorts, and says that nothing matches", async () => {
    const { container, table } = await page(await salesServer(), <Own />, {
      defaultGrouping: { by: ["country", "channel"], totals: [COUNT] },
    });
    expect(shown(container)).toEqual(["0 empty 8", "0 DE 8", "0 FR 8"]);
    await click(button(container, "0 DE 8"));
    await settle();
    expect(shown(container)).toEqual([
      "0 empty 8",
      "0 DE 8",
      "1 Store 4",
      "1 Web shop 4",
      "0 FR 8",
    ]);
    table.set({ filters: { country: eq("XX") } });
    await typed();
    expect(shown(container)).toEqual(["Show all"]);
    await click(button(container, "Show all"));
    await typed();
    expect(shown(container)).toHaveLength(5);
  });
});

describe("the requests", () => {
  const all = (
    <>
      <AsNumbers />
      <AsAnalyticalTable />
    </>
  );
  const root = (api: Api, options: UseTableOptions = {}) => (
    <AsTableRoot
      url={api.url}
      clientFactory={api.clientFactory}
      defaultGrouping={{ by: ["country"], totals: [SUM, COUNT] }}
      queryRows={false}
      {...options}
    >
      {all}
    </AsTableRoot>
  );

  it("go out once, in StrictMode too, and never for the single rows", async () => {
    const counts = [];
    for (const isStrict of [false, true]) {
      const api = await salesServer();
      const page = root(api);
      const { container, unmount } = await render(
        isStrict ? <StrictMode>{page}</StrictMode> : page,
      );
      await settle();
      expect(container.querySelectorAll("tbody tr")).toHaveLength(3);
      expect(api.pages).not.toHaveBeenCalled();
      counts.push(api.aggregate.mock.calls.length);
      unmount();
    }
    // The numbers and the line of the table are one; the groups, and their amounts by currency.
    expect(counts).toEqual([4, 4]);
  });

  it("are held back by `blockQuery`, with the rows: nothing loads or is missing, then each goes once", async () => {
    const api = await salesServer();
    const { container, rerender } = await render(
      root(api, { blockQuery: true, queryRows: undefined }),
    );
    await settle();
    const asked = () => [api.aggregate, api.pages].map((one) => one.mock.calls.length);
    expect(asked()).toEqual([0, 0]);
    expect(
      container.querySelectorAll("tbody tr, tfoot, [aria-busy], .as-table-empty, .as-numbers-line"),
    ).toHaveLength(0);
    await rerender(root(api, { blockQuery: false, queryRows: undefined }));
    await settle();
    expect(container.querySelectorAll("tbody tr")).toHaveLength(3);
    expect(asked()).toEqual([4, 1]);
  });

  it("are none without a grouping, or when it is taken away", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const api = await salesServer();
    const { container, table } = await page(api, all, { defaultGrouping: undefined });
    expect(api.aggregate).not.toHaveBeenCalled();
    expect(
      container.querySelectorAll("tbody tr, .as-numbers-item, tfoot, .as-table-empty"),
    ).toHaveLength(0);
    expect(table.getState()).toMatchObject({ grouping: null, dimensions: [], measures: [] });
    table.set({ grouping: { by: [{ field: "country" }], totals: [COUNT] } });
    await settle();
    expect(container.querySelectorAll("tbody tr")).toHaveLength(3);
    table.set({ grouping: null });
    await settle();
    expect(container.querySelectorAll("tbody tr, .as-numbers-item, tfoot")).toHaveLength(0);
  });

  it("wait for the browser, which takes over the page of a server", async () => {
    const errors = vi.spyOn(console, "error");
    const api = await salesServer();
    const container = document.body.appendChild(document.createElement("div"));
    container.innerHTML = renderToString(root(api));
    expect(container.querySelectorAll("tbody .as-window-skeleton-row")).toHaveLength(5);
    await settle();
    expect([api.meta, api.aggregate, api.pages].map((one) => one.mock.calls.length)).toEqual([
      0, 0, 0,
    ]);
    const recovered: unknown[] = [];
    const page = hydrateRoot(container, root(api), {
      onRecoverableError: (error) => recovered.push(error),
    });
    await settle();
    await settle();
    expect(container.querySelectorAll("tbody tr[style*=level]")).toHaveLength(3);
    expect(recovered).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
    page.unmount();
  });

  it("go out again for a table that comes back, and are cancelled with one that goes", async () => {
    const api = await salesServer();
    const view = await render(root(api));
    await settle();
    const { length } = api.aggregate.mock.calls;
    await view.rerender(null);
    await view.rerender(root(api));
    await settle();
    expect(view.container.querySelectorAll("tbody tr")).toHaveLength(3);
    expect(api.aggregate).toHaveBeenCalledTimes(2 * length);

    api.gate.close();
    await view.rerender(root(api, { limit: 7 }));
    await view.rerender(null);
    await view.rerender(root(api));
    await view.rerender(null);
    await settle();
    const signals = api.aggregate.mock.calls
      .slice(2 * length)
      .map(([, options]) => options!.signal);
    expect(signals.length).toBeGreaterThan(0);
    expect(signals.every((signal) => signal.aborted)).toBe(true);
    api.gate.open();
  });
});

describe("the grouping of the app", () => {
  it("may be short, is told whole, and another one is taken over", async () => {
    const api = await salesServer();
    const onGroupingChange = vi.fn<(next: TableGrouping) => void>();
    let set!: (by: string[]) => void;
    let table!: AsTableHandle;
    function Page() {
      const [by, setBy] = useState(["country"]);
      set = setBy;
      table = useTable({
        url: api.url,
        clientFactory: api.clientFactory,
        grouping: { by, totals: [COUNT] },
        onGroupingChange,
        queryRows: false,
      });
      return <AsTableRoot table={table}>{all}</AsTableRoot>;
    }
    const all = <AsAnalyticalTable bar={false} />;
    const { container } = await render(<Page />);
    await settle();
    expect(onGroupingChange).not.toHaveBeenCalled();
    await click(button(container, "Rows"));
    await pick("Largest first");
    const sort = { total: COUNT, direction: "desc" as const };
    const whole = { by: [{ field: "country" }], totals: [COUNT], sort };
    expect(onGroupingChange.mock.calls).toEqual([[whole]]);
    // The app has ignored it: it stays.
    expect(table.getState().grouping).toEqual(whole);
    set(["channel"]);
    await settle();
    await settle();
    expect(table.getState().grouping).toEqual({ by: [{ field: "channel" }], totals: [COUNT] });
    expect(container.querySelector("tbody")!.textContent).toContain("Web shop");
  });

  it("is in the address", async () => {
    const onUrlQueryChange = vi.fn();
    const { container } = await page(await salesServer(), <AsAnalyticalTable />, {
      urlQuery: "$group=channel&$totals=count(*)",
      onUrlQueryChange,
    });
    expect(container.querySelectorAll("tbody tr")).toHaveLength(2);
    await click(button(container, "Rows"));
    await pick("Largest first");
    const query = new URLSearchParams(onUrlQueryChange.mock.calls.at(-1)![0] as string);
    expect(Object.fromEntries(query)).toMatchObject({
      $group: "channel",
      $totals: "count(*)",
      $groupSort: "-count(*)",
    });
  });
});
