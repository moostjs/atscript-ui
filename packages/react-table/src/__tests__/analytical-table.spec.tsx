import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AsAnalyticalTable,
  AsKpis,
  AsTable,
  AsTableRoot,
  useAsGroupRowsTable,
  useTable,
  useTableContext,
  useTableState,
  type AsGroupRowsDialogProps,
  type AsTableHandle,
  type GroupRowsPage,
  type UseTableOptions,
} from "../index";
import { button, click, press, render, settle } from "./helpers";
import { saleRows, salesServer } from "./sales";
import {
  all,
  COUNT,
  dialog,
  entries,
  item,
  items,
  menu,
  page,
  panel,
  pick,
  SUM,
  textOf,
} from "./sales-page";

afterEach(() => vi.restoreAllMocks());

const eq = (value: string) => [{ type: "eq" as const, value: [value] }];
interface Asked {
  controls: Record<string, unknown>;
}

/** A filter being typed waits a moment. */
const typed = async () => {
  await new Promise((resolve) => setTimeout(resolve, 600));
  await settle();
};

const rowsOf = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>("tbody > tr")];
/** A line per row: how deep, the name, the numbers. */
const shown = (root: ParentNode) =>
  rowsOf(root).map((row) => {
    const [first, ...cells] = row.children;
    const numbers = cells.map((cell) =>
      [...cell.children].map((line) => line.textContent || "_").join("+"),
    );
    return [row.style.getPropertyValue("--as-group-level"), first!.textContent, ...numbers].join(
      " ",
    );
  });
const group = (root: ParentNode, text: string) =>
  [...root.querySelectorAll<HTMLElement>("tbody th button")].find((one) =>
    one.textContent!.includes(text),
  )!;
const chips = (root: ParentNode) =>
  [...root.querySelectorAll(".as-grouping-chip-btn")].map((chip) => chip.textContent);

describe("the groups", () => {
  it("open level by level, and say so", async () => {
    const { container } = await page(await salesServer());
    expect(shown(container)).toEqual([
      "0 empty €900.00 8",
      "0 DE €672.00+$212.00 8",
      "0 FR €892.00 8",
    ]);
    const status = container.querySelector("[role=status]")!;
    expect(status.textContent).toBe("");
    const germany = group(container, "DE");
    expect(germany.getAttribute("aria-expanded")).toBe("false");
    await click(germany);
    await settle();
    expect(shown(container).slice(1, 4)).toEqual([
      "0 DE €672.00+$212.00 8",
      "1 DE / Store, show rows €448.00 4",
      "1 DE / Web shop, show rows €224.00+$212.00 4",
    ]);
    expect(germany.getAttribute("aria-expanded")).toBe("true");
    expect(status.textContent).toBe("DE: 2 groups");
    expect(rowsOf(container).map((row) => row.className)).toEqual([
      "as-analytical-table-row-top",
      "as-analytical-table-row-top",
      "",
      "",
      "as-analytical-table-row-top",
    ]);
    expect(container.querySelector("tfoot")!.textContent).toBe("Total€2,464.00$212.0024");
    await click(button(container, "Open all"));
    await settle();
    expect(rowsOf(container)).toHaveLength(9);
    await click(button(container, "Close all"));
    expect(rowsOf(container)).toHaveLength(3);
  });

  it("open all at once, up to a limit, and say how to go on", async () => {
    const rows = Array.from({ length: 60 }, (_, i) => ({
      ...saleRows()[0]!,
      id: i + 1,
      country: `C${i}`,
    }));
    const { container } = await page(await salesServer(rows), {
      pageSize: 100,
      table: { defaultGrouping: { by: ["country", "channel", "soldAt"], totals: [COUNT] } },
    });
    const note = () => container.querySelector(".as-grouping-bar-note");
    const opened = () => container.querySelectorAll("tbody [aria-expanded=true]").length;
    expect(note()).toBeNull();
    await click(button(container, "Open all"));
    await settle();
    expect(opened()).toBe(100);
    const text = "Opened the first 100 groups. Press Open all again for more.";
    expect(note()!.textContent).toBe(text);
    expect(note()!.getAttribute("aria-hidden")).toBe("true");
    expect(note()!.previousElementSibling!.className).toBe("as-grouping-bar-phone");
    expect(container.querySelector("[role=status]")!.textContent).toBe(text);
    await click(button(container, "Open all"));
    await settle();
    expect(opened()).toBe(120);
    expect(note()).toBeNull();
  });

  it("open all at a server that is busy: the bar and the screen reader say so while it waits", async () => {
    const api = await salesServer();
    const { container } = await page(api, {
      table: { defaultGrouping: { by: ["country", "channel"], totals: [COUNT] } },
    });
    api.gate.fail(
      Object.assign(new Error("Busy"), { status: 429, errors: [{ params: { retryAfter: 3 } }] }),
    );
    await click(button(container, "Open all"));
    const note = () => container.querySelector(".as-grouping-bar-note");
    const said = () => container.querySelector("[role=status]")!.textContent;
    expect(note()).toBeNull();
    await vi.waitFor(() => expect(note()).not.toBeNull(), 2500);
    expect([note()!.textContent, said()]).toEqual(Array(2).fill("The server is busy, waiting…"));
    api.gate.fail(null);
    await vi.waitFor(() => expect(note()).toBeNull(), 2500);
    expect(said()).toBe("");
    expect(container.querySelector("[role=alert]")).toBeNull();
  });

  it("show that a level is on its way without another row", async () => {
    const api = await salesServer();
    const { container } = await page(api);
    api.gate.close();
    await click(group(container, "DE"));
    const germany = group(container, "DE");
    expect(rowsOf(container)).toHaveLength(3);
    expect([germany.getAttribute("aria-expanded"), germany.getAttribute("aria-busy")]).toEqual([
      "true",
      "true",
    ]);
    expect(germany.querySelector(".i-as-loading")).not.toBeNull();
    api.gate.open();
    await settle();
    expect(rowsOf(container)).toHaveLength(5);
    expect(germany.getAttribute("aria-busy")).toBeNull();
  });

  it("render alone: opening one renders none of the others", async () => {
    const renderGroup = vi.fn(({ text }: { text: string }) => text);
    const { container, table } = await page(await salesServer(), { renderGroup });
    renderGroup.mockClear();
    await click(group(container, "DE"));
    await settle();
    expect(new Set(renderGroup.mock.calls.map(([state]) => state.text))).toEqual(
      new Set(["DE", "Store", "Web shop"]),
    );
    renderGroup.mockClear();
    table.query({ silent: true });
    await settle();
    expect(renderGroup).not.toHaveBeenCalled();
  });

  it("are offered without a level, above the total", async () => {
    const { container } = await page(await salesServer(), {
      table: { defaultGrouping: { by: [], totals: [COUNT] } },
    });
    expect(rowsOf(container)).toHaveLength(1);
    expect(rowsOf(container)[0]!.textContent).toContain("Choose what to split the totals by.");
    expect(container.querySelector("tfoot")!.textContent).toBe("Total24");
    expect(container.querySelector(".as-table-empty")).toBeNull();
    expect(container.querySelector("[aria-label='Open all']")).toBeNull();
  });
});

describe("the header", () => {
  const sorts = (root: ParentNode) =>
    [...root.querySelectorAll("thead th")].map((th) => th.getAttribute("aria-sort"));

  const head = (root: ParentNode, at: number) => root.querySelectorAll("thead th")[at]!;
  const headTexts = (root: ParentNode) => all(root, "thead th").map(textOf);
  const openMenu = (root: ParentNode, at: number) => click(head(root, at).querySelector("button"));

  it("turned round, the groups move and render nothing", async () => {
    const renderGroup = vi.fn(({ text }: { text: string }) => text);
    const { container } = await page(await salesServer(), {
      renderGroup,
      table: { defaultGrouping: { by: ["channel"], totals: [COUNT] } },
    });
    const names = () => rowsOf(container).map((row) => textOf(row.querySelector("th")!));
    const before = names();
    await openMenu(container, 0);
    renderGroup.mockClear();
    await pick("Last to first");
    await settle();
    expect(names()).toEqual(before.toReversed());
    expect(renderGroup).not.toHaveBeenCalled();
  });

  it("sorts by a total or by the group", async () => {
    const { container } = await page(await salesServer());
    expect(sorts(container)).toEqual(["ascending", null, null]);
    await openMenu(container, 2);
    expect(menu().getAttribute("aria-label")).toBe("Rows");
    expect(menu().hasAttribute("aria-labelledby")).toBe(false);
    await pick("Largest first");
    expect(sorts(container)).toEqual([null, null, "descending"]);
    expect(head(container, 2).querySelector(".i-as-arrow-down")).not.toBeNull();
    expect(document.activeElement).toBe(head(container, 2).querySelector("button"));
    await openMenu(container, 2);
    await pick("Smallest first");
    expect(sorts(container)).toEqual([null, null, "ascending"]);
    await openMenu(container, 0);
    expect(entries()).toEqual(["First to last", "Last to first", "Open all", "Close all"]);
    await pick("Last to first");
    expect(sorts(container)).toEqual(["descending", null, null]);
    await openMenu(container, 0);
    await pick("Open all");
    await vi.waitFor(() => expect(rowsOf(container).length).toBeGreaterThan(3));
    await openMenu(container, 0);
    await pick("Close all");
    expect(rowsOf(container)).toHaveLength(3);
  });

  it("says why it cannot sort by amounts in several currencies, and sorts once it can", async () => {
    const { container, table } = await page(await salesServer());
    await openMenu(container, 1);
    expect(entries().slice(0, 2)).toEqual([
      "-Largest firstFilter by one currency first",
      "-Smallest first",
    ]);
    const [first, second] = items();
    expect(second!.getAttribute("aria-describedby")).toBe(first!.querySelector("[id]")!.id);
    await click(first);
    expect(sorts(container)).toEqual(["ascending", null, null]);
    expect(menu()).not.toBeNull();
    table.setFieldFilter("currency", eq("EUR"));
    await typed();
    expect(items()[0]!.getAttribute("aria-disabled")).toBeNull();
    await pick("Largest first");
    expect(sorts(container)).toEqual([null, "descending", null]);
    expect(shown(container)[0]).toBe("0 empty €900.00 8");
  });

  it("changes the function of a total, adds another one, moves it and takes it away", async () => {
    const { container, table } = await page(await salesServer());
    const revenue = head(container, 1);
    await openMenu(container, 1);
    expect(textOf(menu().querySelector(".as-grouping-menu-title")!)).toBe("Revenue Sum");
    expect(entries().slice(2)).toEqual([
      "*Sum",
      "Average",
      "Minimum",
      "Maximum",
      "Count",
      "Different values",
      "Another column",
      "-Move left",
      "Move right",
      "Remove",
    ]);
    await pick("Maximum");
    expect(headTexts(container)).toEqual(["Group", "Revenue Maximum", "Rows"]);
    // The same element: it keeps the focus.
    expect(head(container, 1)).toBe(revenue);

    await openMenu(container, 1);
    await pick("Another column");
    expect(headTexts(container)).toHaveLength(4);
    expect(document.querySelectorAll("[role=menu]")).toHaveLength(1);
    expect(entries().filter((text) => text.includes("has a column"))).toEqual([
      "-Maximumhas a column",
    ]);
    const added = headTexts(container)[2]!;
    await click(item("Move right"));
    // It stays open for the next step.
    expect(menu()).not.toBeNull();
    expect(headTexts(container)).toEqual(["Group", "Revenue Maximum", "Rows", added]);
    await pick("Remove");
    expect(table.getState().grouping!.totals).toHaveLength(2);
    expect(document.activeElement).toBe(head(container, 2).querySelector("button"));
    expect(all(container, "[role=status]").at(-1)!.textContent).toBe(`${added} removed`);

    // The number of rows has one function.
    await openMenu(container, 2);
    expect(entries().slice(2)).toEqual(["Move left", "-Move right", "Remove"]);
  });

  it("offers the usual totals without any, and levels without groups", async () => {
    const { container, table } = await page(await salesServer(), {
      table: { defaultGrouping: { by: ["country"], totals: [] } },
    });
    expect(headTexts(container)).toEqual(["Group", "Show the usual totals"]);
    expect(rowsOf(container)[0]!.querySelectorAll("td")).toHaveLength(1);
    await click(button(container, "Show the usual totals"));
    expect(table.getState().grouping!.totals.length).toBeGreaterThan(0);
    expect(document.activeElement!.closest("th")).toBe(head(container, 1));

    table.set({ grouping: { by: [], totals: [COUNT] } });
    await settle();
    // Nothing to sort: the header of the groups is a text.
    expect(head(container, 0).querySelector("button")).toBeNull();
    const note = container.querySelector("tbody .as-analytical-table-note")!;
    expect(note.textContent).toContain("Choose what to split the totals by.");
    const offers = all(note, "button");
    expect(offers).toHaveLength(3);
    await click(offers[0]);
    expect(table.getState().grouping!.by).toHaveLength(1);
    expect(document.activeElement).toBe(head(container, 0).querySelector("button"));
  });
});

describe("more groups", () => {
  it("come below the others, and the first new one has the focus", async () => {
    const api = await salesServer();
    const { container } = await page(api, { pageSize: 1 });
    const more = () => container.querySelector<HTMLElement>(".as-analytical-table-note-btn")!;
    expect(shown(container)).toHaveLength(2);
    expect(more().getAttribute("aria-label")).toBeNull();
    api.gate.close();
    more().focus();
    await click(more());
    expect(more().getAttribute("aria-busy")).toBe("true");
    api.gate.open();
    await settle();
    expect(rowsOf(container)).toHaveLength(3);
    expect(document.activeElement).toBe(group(container, "DE"));
    // The last page has no such button any more.
    more().focus();
    await click(more());
    await settle();
    expect(document.activeElement).toBe(group(container, "FR"));

    await click(group(container, "DE"));
    await settle();
    expect(button(container, "More groups in DE").textContent).toBe("More groups");
  });

  it("leave the focus where the user has put it meanwhile", async () => {
    const api = await salesServer();
    const { container } = await page(api, { pageSize: 1 });
    api.gate.close();
    const more = container.querySelector<HTMLElement>(".as-analytical-table-note-btn")!;
    more.focus();
    await click(more);
    const all = button(container, "Open all");
    all.focus();
    api.gate.open();
    await settle();
    expect(rowsOf(container)).toHaveLength(3);
    expect(document.activeElement).toBe(all);
  });
});

describe("what could not be loaded", () => {
  it("is told below its group, which has the focus when it is asked for again", async () => {
    const api = await salesServer();
    const { container } = await page(api);
    api.gate.fail(new Error("Too slow"));
    await click(group(container, "DE"));
    await settle();
    const note = container.querySelector("tbody [role=alert]")!;
    expect(note.textContent).toBe("These groups could not be loaded.Try again");
    expect(note.querySelector("[title]")!.getAttribute("title")).toBe("Too slow");
    expect(note.closest("tr")!.previousElementSibling).toBe(group(container, "DE").closest("tr"));
    expect(container.querySelectorAll(".as-table-error")).toHaveLength(0);
    api.gate.fail(null);
    api.gate.close();
    const again = button(note, "Try again");
    again.focus();
    await click(again);
    expect(document.activeElement).toBe(group(container, "DE"));
    api.gate.open();
    await settle();
    expect(rowsOf(container)).toHaveLength(5);
    expect(document.activeElement).toBe(group(container, "DE"));
  });

  it("stands in place of the table when it is the first level", async () => {
    const api = await salesServer();
    api.gate.fail(new Error("Too slow"));
    const { container } = await page(api);
    expect(rowsOf(container)).toHaveLength(0);
    expect(container.querySelector("tfoot")).toBeNull();
    expect(container.querySelector(".as-table-error")!.textContent).toContain("Too slow");
    api.gate.fail(null);
    const retry = button(container, "Retry");
    retry.focus();
    api.gate.close();
    await click(retry);
    expect(container.querySelector(".as-table-query-overlay")).not.toBeNull();
    expect(container.querySelector("tfoot, .as-window-skeleton-row")).toBeNull();
    api.gate.open();
    await settle();
    expect(rowsOf(container)).toHaveLength(3);
    expect(document.activeElement).toBe(group(container, "empty"));
  });

  it.each(["the table", "each level"])(
    "is asked for again with 100 open groups, without a warning of a loop: %s",
    async (what) => {
      const logged = vi.spyOn(console, "error").mockImplementation(() => {});
      const rows = Array.from({ length: 100 }, (_, i) => ({
        ...saleRows()[0]!,
        id: i + 1,
        country: `C${i}`,
      }));
      const api = await salesServer(rows);
      const { container, table } = await page(api, {
        pageSize: 100,
        table: { defaultGrouping: { by: ["country", "channel"], totals: [COUNT] } },
      });
      if (what === "each level") api.gate.fail(new Error("Too slow"));
      await click(button(container, "Open all"));
      await typed();
      if (what === "the table") {
        expect(rowsOf(container)).toHaveLength(200);
        api.gate.fail(new Error("Too slow"));
        table.query();
        await typed();
        api.gate.fail(null);
        await click(button(container, "Retry"));
      } else {
        expect(container.querySelectorAll("tbody [role=alert]")).toHaveLength(100);
        api.gate.fail(null);
        table.query();
      }
      await typed();
      await typed();
      expect(rowsOf(container)).toHaveLength(200);
      expect(container.querySelector("[role=alert]")).toBeNull();
      expect(logged).not.toHaveBeenCalled();
    },
  );

  it("says why there is no table at all, and asks for it again", async () => {
    const api = await salesServer();
    const read = api.meta.getMockImplementation()!;
    api.meta.mockRejectedValue(new Error("No such table"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { container } = await page(api);
    expect(container.querySelector(".as-table-error")!.textContent).toContain("No such table");
    expect(container.querySelector(".as-window-skeleton-row")).toBeNull();
    api.meta.mockImplementation(read);
    await click(container.querySelector<HTMLElement>(".as-table-error button")!);
    await vi.waitFor(() => expect(container.querySelector(".as-table-error")).toBeNull());
    await vi.waitFor(() => expect(rowsOf(container).length).toBeGreaterThan(1));
  });
});

describe("while numbers come", () => {
  it("the first time there are rows without any, then the old ones stay", async () => {
    const api = await salesServer();
    api.gate.close();
    const { container, table } = await page(api);
    const skeleton = rowsOf(container);
    expect(skeleton.map((row) => row.className)).toEqual(Array(5).fill("as-window-skeleton-row"));
    expect(skeleton[0]!.children).toHaveLength(3);
    const isBusy = () => [
      container.querySelector("table")!.getAttribute("aria-busy"),
      !!container.querySelector(".as-table-query-overlay"),
      !!container.querySelector("tfoot"),
    ];
    expect(isBusy()).toEqual(["true", false, false]);
    api.gate.open();
    await settle();
    expect(isBusy()).toEqual([null, false, true]);

    api.gate.close();
    table.setFieldFilter("country", eq("FR"));
    await typed();
    expect(shown(container)).toHaveLength(3);
    expect(isBusy()).toEqual(["true", true, true]);
    api.gate.open();
    await settle();
    expect(shown(container)).toEqual(["0 FR €892.00 8"]);
    expect(isBusy()).toEqual([null, false, true]);
  });

  it("the totals come before the groups: they are not old, and stand below the empty rows", async () => {
    const api = await salesServer();
    const answer = api.aggregate.getMockImplementation()!;
    let go = () => {};
    const isOpen = new Promise<void>((resolve) => (go = resolve));
    api.aggregate.mockImplementation(async (query, options) => {
      if (JSON.stringify(query.controls).includes("country")) await isOpen;
      return answer(query, options);
    });
    const { container } = await page(api);
    expect(container.querySelectorAll("tbody .as-window-skeleton-row")).toHaveLength(5);
    expect(container.querySelector("tfoot")).not.toBeNull();
    expect(container.querySelector(".as-table-query-overlay")).toBeNull();
    go();
    await settle();
    expect(shown(container)).toHaveLength(3);
  });

  it("has no line of totals where neither groups nor totals are chosen", async () => {
    const { container } = await page(await salesServer(), {
      table: { defaultGrouping: { by: [], totals: [] } },
    });
    expect(container.querySelector("tfoot, .as-table-empty")).toBeNull();
  });

  it("says that nothing matches, and takes the filters away", async () => {
    const { container } = await page(await salesServer(), {
      table: { defaultFilters: { country: eq("XX") } },
    });
    expect(container.querySelector("tfoot")).toBeNull();
    await click(button(container, "Clear filters"));
    await typed();
    expect(rowsOf(container)).toHaveLength(3);
  });

  it("shows what the app says in its place", async () => {
    const { container } = await page(await salesServer(), {
      table: { defaultFilters: { country: eq("XX") } },
      renderEmpty: ({ hasActiveFilters }) => `Nothing ${hasActiveFilters}`,
    });
    expect(container.querySelector(".as-table-empty")!.textContent).toBe("Nothing true");
  });
});

describe("the rows of a group", () => {
  it("are those it counts, in a table of their own", async () => {
    const api = await salesServer();
    const { container, table } = await page(api, {
      table: {
        forceFilters: { score: { $lt: 4 } },
        defaultFilters: { currency: eq("EUR") },
        defaultSearchTerm: "sale",
        defaultColumnNames: ["id", "revenue"],
        defaultColumnWidths: { id: { w: "123px", d: "96px" } },
        defaultSorters: [{ field: "revenue", direction: "desc" }],
        forceSorters: [{ field: "id", direction: "asc" }],
        defaultGrouping: { by: ["country", { field: "soldAt", period: "month" }], totals: [COUNT] },
        timeZone: "Europe/Berlin",
      },
    });
    await click(group(container, "empty"));
    await settle();
    const groups = [...container.querySelectorAll<HTMLElement>("tbody [aria-haspopup=dialog]")];
    expect(groups.length).toBeGreaterThan(1);
    for (const one of groups) {
      const count = one.closest("tr")!.lastElementChild!.textContent;
      one.focus();
      await click(one);
      const rows = await dialog();
      const name = one.textContent!.replace(", show rows", "");
      expect(rows.querySelector("h2")!.textContent).toBe(name);
      const text = count === "1" ? "1 row" : `${count} rows`;
      expect(rows.querySelector(".as-group-rows-dialog-sub")!.textContent).toBe(text);
      // As high as its rows from the start.
      expect(rows.className).toContain("as-group-rows-dialog-fits");
      const [query] = api.pages.mock.calls.at(-1)! as unknown as [Asked];
      expect(query.controls).toMatchObject({ $search: "sale", $sort: { id: 1, revenue: -1 } });
      const heads = [...rows.querySelectorAll("th[data-column-path]")];
      expect(heads.map((th) => th.getAttribute("data-column-path"))).toEqual(["id", "revenue"]);
      expect(rows.innerHTML).toContain("width: 123px");
      press(rows, "Escape");
      await settle();
      expect(document.querySelector("[role=dialog]")).toBeNull();
      expect(document.activeElement).toBe(one);
    }
    // The table with the groups is as it was, and the definition is the one it has.
    expect(api.meta).toHaveBeenCalledTimes(1);
    expect(table.getState().results).toEqual([]);
  });

  it("are looked for in the search index of the table", async () => {
    const api = await salesServer();
    const { useAsGroupRowsTable } = await import("../index");
    const Rows = () => (
      <AsTableRoot table={useAsGroupRowsTable({ search: "bolt", index: "names" })} />
    );
    await render(
      <AsTableRoot
        url={api.url}
        clientFactory={api.clientFactory}
        defaultGrouping={{}}
        queryRows={false}
      >
        {(state) => state.tableDef && <Rows />}
      </AsTableRoot>,
    );
    await settle();
    const [query] = api.pages.mock.calls.at(-1)! as unknown as [Asked];
    expect(query.controls["$search:names"]).toBe("bolt");
    expect(query.controls).not.toHaveProperty("$search");
  });

  it("have the main action, `rowActions` and `onAction` of the table with the groups", async () => {
    const api = await salesServer();
    const read = api.meta.getMockImplementation()!;
    const ship = { name: "ship", label: "Ship", level: "row", processor: "backend", value: "ship" };
    api.meta.mockImplementation(
      async () => ({ ...(await read()), actions: [{ ...ship, default: true }] }) as never,
    );
    const run = vi.fn(async () => ({ ok: true }));
    const clientFactory = ((url: string) =>
      Object.assign(api.clientFactory(url), { action: run })) as typeof api.clientFactory;
    const onMainAction = vi.fn();
    const onAction = vi.fn();
    const Rows = () => (
      <AsTableRoot table={useAsGroupRowsTable({ filter: { country: "DE" } })}>
        <AsTable />
      </AsTableRoot>
    );
    let change!: (props: UseTableOptions) => void;
    function Page() {
      const [props, setProps] = useState<UseTableOptions>({
        onMainAction,
        rowActions: { exclude: ["ship"] },
      });
      change = setProps;
      const table = useTable({
        url: api.url,
        clientFactory,
        defaultGrouping: { by: ["country"], totals: [COUNT] },
        queryRows: false,
        onAction,
        ...props,
      });
      return (
        <AsTableRoot table={table}>
          <AsAnalyticalTable />
          <Rows />
        </AsTableRoot>
      );
    }
    const { container } = await render(<Page />);
    await vi.waitFor(() => expect(container.querySelector("tr[aria-rowindex='2']")).not.toBeNull());
    await settle();
    const doubleClick = async () => {
      const row = container.querySelector("tr[aria-rowindex='2']")!;
      await act(async () => row.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));
      await settle();
    };
    await doubleClick();
    expect(onMainAction).toHaveBeenCalledTimes(1);
    expect(onMainAction.mock.calls[0]!.slice(0, 2)).toEqual([
      expect.objectContaining({ country: "DE" }),
      0,
    ]);
    await act(async () => change({ rowActions: { exclude: ["ship"] } }));
    await doubleClick();
    expect(run).not.toHaveBeenCalled();
    await act(async () => change({}));
    const grouped = api.aggregate.mock.calls.length;
    await doubleClick();
    expect(run).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledTimes(1);
    // The groups and the line of totals, again.
    expect(api.aggregate).toHaveBeenCalledTimes(grouped + 2);
    // One tap of a finger is enough.
    const cell = container.querySelector("tr[aria-rowindex='2'] td")!;
    const tap = new PointerEvent("click", { bubbles: true, detail: 1, pointerType: "touch" });
    await act(async () => cell.dispatchEvent(tap));
    await settle();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("share the columns, their widths and the sorters, and the groups ask for nothing", async () => {
    const api = await salesServer();
    const { useAsGroupRowsTable } = await import("../index");
    let rows!: AsTableHandle;
    let outer!: AsTableHandle;
    function Rows() {
      rows = useAsGroupRowsTable({ filter: { country: "DE" } });
      return <AsTableRoot table={rows} />;
    }
    function Page() {
      outer = useTableContext();
      return (
        <>
          <AsAnalyticalTable />
          {useTableState((state) => state.tableDef) && <Rows />}
        </>
      );
    }
    await render(
      <AsTableRoot
        url={api.url}
        clientFactory={api.clientFactory}
        defaultGrouping={{ by: ["country"], totals: [COUNT] }}
        queryRows={false}
      >
        <Page />
      </AsTableRoot>,
    );
    await settle();
    const grouped = api.aggregate.mock.calls.length;
    const sorters = [{ field: "revenue", direction: "desc" as const }];
    rows.set({ columnNames: ["revenue", "id"], sorters });
    rows.setColumnWidth("id", "123px");
    await settle();
    const { columnNames, columnWidths, sorters: sorted } = outer.getState();
    expect([columnNames, sorted, columnWidths.id!.w]).toEqual([
      ["revenue", "id"],
      sorters,
      "123px",
    ]);
    expect(rows.getState().columnNames).toEqual(["revenue", "id"]);
    expect(api.aggregate).toHaveBeenCalledTimes(grouped);
  });

  it("have a button for their columns and sorters, which gets the focus back", async () => {
    const api = await salesServer();
    const { container, unmount } = await page(api);
    await click(group(container, "empty"));
    await settle();
    const web = container.querySelector<HTMLElement>("tbody [aria-haspopup=dialog]")!;
    await click(web);
    const rows = await dialog();
    const settings = button(rows, "Columns and sorters");
    await click(settings);
    const tabs = await vi.waitFor(() => {
      const found = all(document, "[role=tab]");
      expect(found).toHaveLength(2);
      return found.map((tab) => textOf(tab).replace(/ \d+$/, ""));
    });
    expect(tabs).toEqual(["Columns", "Sorters"]);
    expect(all(document, "[role=dialog]")).toHaveLength(2);
    press(document.activeElement!, "Escape");
    await vi.waitFor(() => expect(all(document, "[role=dialog]")).toEqual([rows]));
    await settle();
    expect(document.activeElement).toBe(settings);
    unmount();

    const other = await page(api, { controls: { configDialog: null } });
    await click(group(other.container, "empty"));
    await settle();
    await click(other.container.querySelector("tbody [aria-haspopup=dialog]"));
    expect((await dialog()).querySelector("[aria-label='Columns and sorters']")).toBeNull();
  });

  it("go to the app too, or to it alone", async () => {
    const onOpenRows = vi.fn();
    const api = await salesServer();
    const by = { table: { defaultGrouping: { by: ["country"], totals: [COUNT] } } };
    const { container, unmount } = await page(api, { ...by, onOpenRows });
    await click(group(container, "FR"));
    await dialog();
    expect(onOpenRows).toHaveBeenCalledWith(expect.objectContaining({ text: "FR" }), {
      filter: { country: "FR" },
    });
    unmount();

    const noDialog = { controls: { groupRowsDialog: null } };
    const other = await page(api, { ...by, ...noDialog, onOpenRows });
    const france = group(other.container, "FR");
    expect(france.getAttribute("aria-haspopup")).toBeNull();
    await click(france);
    expect(onOpenRows).toHaveBeenCalledTimes(2);
    expect(document.querySelector("[role=dialog]")).toBeNull();
    other.unmount();

    const { container: plain } = await page(api, { ...by, ...noDialog });
    expect(plain.querySelector("tbody button")).toBeNull();
    const label = plain.querySelector("tbody .as-analytical-table-group-label")!;
    expect(label.textContent).toBe("empty");
    expect(label.firstElementChild!.className).toBe("as-analytical-table-toggle");
  });

  it("are shown by a dialog of the app, closed while it goes away", async () => {
    const seen: string[] = [];
    function Rows({ open, onOpenChange, row, filter }: AsGroupRowsDialogProps) {
      seen.push(`${open} ${row.pathText} ${JSON.stringify(filter)}`);
      return <button id="own" type="button" onClick={() => onOpenChange(false)} />;
    }
    const { container } = await page(await salesServer(), {
      table: { defaultGrouping: { by: ["country"], totals: [COUNT] } },
      controls: { groupRowsDialog: Rows },
    });
    expect(document.getElementById("own")).toBeNull();
    await click(group(container, "FR"));
    await click(document.getElementById("own"));
    expect(seen).toEqual(["true", "false"].map((open) => `${open} FR {"filter":{"country":"FR"}}`));
  });
});

describe("a page with the rows of a group", () => {
  const table = { defaultGrouping: { by: ["country"], totals: [COUNT] } };
  const toPage = { open: "page", href: "/orders" } as const;
  async function api() {
    const server = await salesServer();
    const navigate = vi.fn();
    const clientFactory = (url: string) =>
      Object.assign(server.clientFactory(url), { action: vi.fn(), _navigate: navigate });
    return { ...server, clientFactory: clientFactory as typeof server.clientFactory, navigate };
  }
  const link = (root: ParentNode, name: string) =>
    [...root.querySelectorAll<HTMLAnchorElement>("a[href]")].find((a) =>
      textOf(a).startsWith(name),
    )!;

  it("is a link: a click is the app's, with a key the browser's; the filters are in it", async () => {
    const server = await api();
    const onOpenRows = vi.fn();
    const { container, table: own } = await page(server, { table, groupRows: toPage, onOpenRows });
    const germany = () => link(container, "DE");
    expect(germany().getAttribute("href")).toMatch(/^\/orders\?country=DE&/);
    expect(germany().getAttribute("aria-haspopup")).toBeNull();
    expect(germany().querySelector(".i-as-arrow-right")).not.toBeNull();
    expect(container.querySelector("tbody button")).toBeNull();
    await act(async () => own.setFieldFilter("score", [{ type: "gte", value: [0] }]));
    expect(germany().getAttribute("href")).toContain("score>=0");
    // No number is another one, and no request is needed for it.
    await act(async () => own.set({ sorters: [{ field: "score", direction: "desc" }] }));
    expect(germany().getAttribute("href")).toContain("$sort=-score");

    // The browser would open it.
    const stay = (event: Event) => event.preventDefault();
    window.addEventListener("click", stay);
    const withKey = new MouseEvent("click", { bubbles: true, cancelable: true, metaKey: true });
    await act(async () => germany().dispatchEvent(withKey));
    window.removeEventListener("click", stay);
    expect(server.navigate).not.toHaveBeenCalled();
    expect(onOpenRows).not.toHaveBeenCalled();
    await click(germany());
    expect(server.navigate.mock.calls).toEqual([[germany().getAttribute("href")]]);
    expect(onOpenRows).toHaveBeenCalledTimes(1);
    expect(document.querySelector("[role=dialog]")).toBeNull();
  });

  it("the dialog in place of a link that would show other rows, and with the link", async () => {
    const server = await api();
    // A function that knows no page for this group.
    const href = ({ row, query }: GroupRowsPage) =>
      row.value === "FR" ? undefined : `/orders?${query}`;
    const { container, unmount } = await page(server, { table, groupRows: { open: "page", href } });
    expect(link(container, "DE")).toBeDefined();
    const france = group(container, "FR");
    expect(france.getAttribute("aria-haspopup")).toBe("dialog");
    await click(france);
    expect((await dialog()).querySelector("a.as-group-rows-dialog-link")).toBeNull();
    unmount();

    const other = await page(server, { table, groupRows: { ...toPage, open: "dialog" } });
    await click(group(other.container, "DE"));
    const own = (await dialog()).querySelector<HTMLAnchorElement>("a.as-group-rows-dialog-link")!;
    expect(textOf(own)).toBe("Open as a page");
    await click(own);
    expect(server.navigate.mock.calls).toEqual([[expect.stringMatching(/^\/orders\?country=DE&/)]]);
  });

  it("`renderRows` has the address, and its `open()` goes there; `null` opens nothing", async () => {
    const server = await api();
    const { container, unmount } = await page(server, {
      table,
      groupRows: { open: "page", href: ({ row }) => `/own/${String(row.value)}` },
      renderRows: ({ text, href, open }) => (
        <button type="button" onClick={open}>
          {text + href}
        </button>
      ),
    });
    await click(group(container, "DE/own/DE"));
    expect(server.navigate.mock.calls).toEqual([["/own/DE"]]);
    unmount();

    const none = await page(server, { table, groupRows: null });
    expect(none.container.querySelector("tbody button, tbody a")).toBeNull();
  });
});

describe("the rows of a group below it", () => {
  const byCountry = { defaultGrouping: { by: ["country"], totals: [SUM, COUNT] } };
  const singles = (root: ParentNode) => all(root, "tr.as-group-row-line th");
  const facts = (row: ParentNode) => all(row, ".as-group-row-fact").map(textOf);
  const doubleClick = (target: Element) =>
    act(async () => target.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));

  it("the first five, each number under its total; the rest in the dialog, which gives the focus back", async () => {
    const onOpenRows = vi.fn();
    const { container } = await page(await salesServer(), {
      table: byCountry,
      groupRows: "inside",
      onOpenRows,
    });
    const germany = group(container, "DE");
    expect(germany.getAttribute("aria-expanded")).toBe("false");
    await click(germany);
    await settle();
    expect(germany.getAttribute("aria-expanded")).toBe("true");
    expect(container.querySelector("[role=status]")!.textContent).toBe("DE: 5 of 8 rows");
    expect(singles(container)).toHaveLength(5);
    expect(facts(singles(container)[0]!)[0]).toMatch(/^Id: \d+$/);
    // The labels are written once, and not read twice.
    const labels = all(container, ".as-group-row-labels");
    expect(labels.map((one) => one.getAttribute("aria-hidden"))).toEqual(["true"]);
    const [sum, count] = all(container.querySelector("tr.as-group-row-line")!, "td").map(textOf);
    expect([sum, count]).toEqual([expect.stringMatching(/^[€$][\d.]+$/), ""]);
    expect(container.querySelector(".as-group-row a, .as-group-row button")).toBeNull();
    expect(onOpenRows).not.toHaveBeenCalled();

    const rest = button(container, "All 8 rows, DE");
    rest.focus();
    await click(rest);
    expect(onOpenRows).toHaveBeenCalledTimes(1);
    expect(textOf((await dialog()).querySelector("p")!)).toBe("8 rows");
    press(document.activeElement!, "Escape");
    await vi.waitFor(() => expect(document.querySelector("[role=dialog]")).toBeNull());
    await settle();
    expect(document.activeElement).toBe(rest);
    await click(germany);
    expect(singles(container)).toHaveLength(0);
  });

  it("'All rows' is a link to the page with `href`, and a text where nothing opens them", async () => {
    const controls = { groupRowsDialog: null };
    const { container, unmount } = await page(await salesServer(), {
      table: byCountry,
      controls,
      groupRows: { open: "inside", href: "/orders", limit: 2, fields: ["channel"] },
    });
    await click(group(container, "FR"));
    await settle();
    expect(singles(container).map(facts)).toEqual([
      [expect.stringMatching(/^Channel: /)],
      [expect.stringMatching(/^Channel: /)],
    ]);
    const link = container.querySelector("a.as-analytical-table-note-btn")!;
    expect(textOf(link)).toBe("All 8 rows, FR");
    expect(link.getAttribute("href")).toMatch(/^\/orders\?country=FR&/);
    unmount();

    const plain = await page(await salesServer(), {
      table: byCountry,
      controls,
      groupRows: "inside",
    });
    await click(group(plain.container, "FR"));
    await settle();
    expect(plain.container.querySelector("a.as-analytical-table-note-btn")).toBeNull();
    expect(plain.container.querySelector("tbody")!.textContent).toContain("The first 5 of 8 rows");
  });

  it("the first text opens a row, and so does a double click", async () => {
    const onMainAction = vi.fn();
    const { container } = await page(await salesServer(), {
      table: { ...byCountry, onMainAction },
      groupRows: "inside",
    });
    await click(group(container, "DE"));
    await settle();
    const name = container.querySelector<HTMLElement>(".as-group-row button")!;
    await click(name);
    await doubleClick(name);
    expect(onMainAction).toHaveBeenCalledTimes(1);
    expect(onMainAction.mock.calls[0]!.slice(0, 2)).toEqual([
      expect.objectContaining({ country: "DE" }),
      0,
    ]);
    await doubleClick(all(container, "tr.as-group-row-line td")[2]!);
    expect(onMainAction.mock.calls[1]![1]).toBe(1);
  });

  it("rows that could not be loaded: a line says so, and asks again; an open one renders no other", async () => {
    const api = await salesServer();
    const renderTotal = vi.fn(({ text }: { text: string }) => text);
    const { container } = await page(api, { table: byCountry, groupRows: "inside", renderTotal });
    const read = api.pages.getMockImplementation()!;
    api.pages.mockRejectedValueOnce(new Error("down"));
    await click(group(container, "DE"));
    await settle();
    expect(textOf(container.querySelector("[role=alert]")!)).toContain(
      "These rows could not be loaded.",
    );
    api.pages.mockImplementation(read);
    await click(button(container, "Try again"));
    await settle();
    expect(singles(container)).toHaveLength(5);
    expect(document.activeElement).toBe(group(container, "DE"));
    const rendered = renderTotal.mock.calls.length;
    await click(group(container, "FR"));
    await settle();
    expect(singles(container)).toHaveLength(10);
    // The cells of the group that opens alone, once it loads and once it is there.
    expect(renderTotal.mock.calls.length - rendered).toBeLessThanOrEqual(6);
  });

  it("`renderRows` has the name, and its `open()` opens them there", async () => {
    const { container } = await page(await salesServer(), {
      table: byCountry,
      groupRows: "inside",
      renderRows: ({ text, open }) => (
        <button type="button" onClick={open}>
          {`my ${text}`}
        </button>
      ),
    });
    await click(group(container, "my DE"));
    await settle();
    expect(singles(container)).toHaveLength(5);
  });
});

it("the app renders names, numbers and what opens the rows", async () => {
  const onOpenRows = vi.fn();
  const { container, table } = await page(await salesServer(), {
    label: "Sales",
    className: "mine",
    onOpenRows,
    controls: { groupRowsDialog: null },
    renderGroup: ({ row, text }) => <b>{`${text}!${row.level}`}</b>,
    renderTotal: ({ row, total, column, entry, text }) => (
      <i>{[row?.text ?? "all", total.fn, column?.path, entry?.refs?.currency, text].join(" ")}</i>
    ),
    renderRows: ({ text, filter, open }) => (
      <a href="#rows" title={JSON.stringify(filter)} onClick={open}>
        {text}
      </a>
    ),
  });
  expect(container.querySelector("table")!.getAttribute("aria-label")).toBe("Sales");
  expect(container.firstElementChild!.className).toBe("as-analytical-table-wrap mine");
  await click(group(container, "DE!0"));
  await settle();
  const texts = [...container.querySelectorAll("tbody i")].map((one) => one.textContent);
  expect(texts).toContain("DE sum revenue USD $212.00");
  expect(texts).toContain("DE count   8");
  expect(container.querySelector("tfoot")!.textContent).toContain("all sum revenue EUR €2,464.00");
  const links = () => [...container.querySelectorAll<HTMLElement>("tbody a")];
  expect(links().map((link) => link.textContent)).toEqual(["Store", "Web shop"]);
  await click(links()[0]);
  expect(onOpenRows).toHaveBeenCalledTimes(1);
  // The filter in the link is that of now, also when no number of the row changes.
  table.setFieldFilter("score", [{ type: "gte", value: [0] }]);
  await typed();
  expect(links()[0]!.title).toContain("score");
});

describe("the bar", () => {
  const wide = (root: ParentNode) => root.querySelector<HTMLElement>(".as-grouping-bar-wide")!;
  const focused = () => document.activeElement!;

  it("changes the period of a level and its place, and keeps the focus on its button", async () => {
    const { container, table } = await page(await salesServer(), {
      table: { defaultGrouping: { by: ["country", "soldAt"], totals: [COUNT] } },
    });
    expect(chips(container)).toEqual(["Country", "Sold atMonth"]);
    expect(all(container, ".as-grouping-chip-into")).toHaveLength(1);
    const chip = all(container, ".as-grouping-chip-btn")[1]!;
    await click(chip);
    expect(entries()).toEqual(["Day", "*Month", "Year", "One level up", "Remove"]);
    await pick("Year");
    expect(chips(container)).toEqual(["Country", "Sold atYear"]);
    expect(focused()).toBe(chip);
    await click(chip);
    await pick("One level up");
    expect(chips(container)).toEqual(["Sold atYear", "Country"]);
    expect(focused()).toBe(chip);
    expect(table.getState().grouping!.by).toEqual([
      { field: "soldAt", period: "year" },
      { field: "country" },
    ]);
  });

  it("adds levels and takes them away, and has the focus in the right place", async () => {
    const { container } = await page(await salesServer());
    const add = button(wide(container), "Add group");
    await click(add);
    expect(focused()).toBe(panel());
    expect(panel().getAttribute("aria-label")).toBe("Add group");
    expect(add.getAttribute("aria-controls")).toBe(panel().id);
    await click(button(panel(), "Currency"));
    await vi.waitFor(() => expect(panel()).toBeNull());
    expect(chips(container)).toEqual(["Country", "Channel", "Currency"]);
    expect(focused()).toBe(add);

    await click(button(wide(container), "Remove Country"));
    expect(focused().textContent).toBe("Channel");
    await click(all(container, ".as-grouping-chip-btn")[1]);
    expect(entries()).toEqual(["One level up", "Remove"]);
    await pick("Remove");
    expect(focused().textContent).toBe("Channel");
    await click(button(wide(container), "Remove Channel"));
    expect(focused().textContent).toBe("Add a group");
    expect(wide(container).querySelector("[aria-label='Open all']")).toBeNull();
  });

  it("changes the totals in a panel, which works at once and stays open", async () => {
    const { container, table } = await page(await salesServer(), {
      table: { defaultGrouping: { by: ["country"], totals: [COUNT] } },
    });
    await click(button(wide(container), "Totals1"));
    await click(button(panel(), "Revenue"));
    expect(table.getState().grouping!.totals).toEqual([COUNT, SUM]);
    expect(all(container, "thead th").map(textOf)).toEqual(["Group", "Rows", "Revenue"]);
    // A menu of a row lies above the panel, which stays.
    const word = all(panel(), ".as-stepper-word")[1]!;
    await click(word);
    item("Average")!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    await pick("Average");
    expect(panel()).not.toBeNull();
    expect(focused()).toBe(word);
    await click(button(panel(), "Remove Rows"));
    expect(focused()).toBe(button(panel(), "Remove Revenue Average"));
    await click(button(panel(), "Remove Revenue Average"));
    expect(panel().querySelector(".as-chosen-list-empty")!.textContent).toContain(
      "Choose what to add up.",
    );
    expect(button(wide(container), "Add totals")).toBeDefined();
  });

  it("is on a phone the path, the totals and the settings", async () => {
    const { container, table } = await page(await salesServer(), {
      table: { defaultGrouping: { by: ["country", "soldAt"], totals: [COUNT] } },
    });
    const phone = container.querySelector<HTMLElement>(".as-grouping-bar-phone")!;
    expect(all(phone, "button").map(textOf)).toEqual(["Country › Month", "Totals1", ""]);
    await click(button(phone, "Group by: Country › Month"));
    expect(all(panel(), ".as-chosen-list-item")).toHaveLength(2);
    await click(button(panel(), "Remove Country"));
    expect(textOf(phone.querySelector("button")!)).toBe("Month");
    await click(button(phone, "Table Settings"));
    expect(table.getState().configDialogOpen).toBe(true);
    expect(table.getState().configTab).toBe("groups");
  });

  it("has no button for settings where the app has none", async () => {
    const { container } = await page(await salesServer(), { controls: { configDialog: null } });
    expect(container.querySelector("[aria-label='Table Settings']")).toBeNull();
  });

  it("moves a chip by the mouse", async () => {
    const { container } = await page(await salesServer());
    const all = () => [...container.querySelectorAll<HTMLElement>(".as-grouping-chip")];
    const send = async (type: string, on: EventTarget, clientX: number) => {
      const init = { clientX, pointerId: 1, isPrimary: true, pointerType: "mouse" };
      on.dispatchEvent(new PointerEvent(type, { ...init, bubbles: true, cancelable: true }));
      await settle();
    };
    const [country, channel] = all();
    country!.getBoundingClientRect = () => new DOMRect(0, 0, 100, 20);
    channel!.getBoundingClientRect = () => new DOMRect(100, 0, 100, 20);
    await send("pointerdown", country!, 10);
    await send("pointermove", window, 180);
    expect(country!.className).toContain("as-th-dragging");
    expect(channel!.className).toContain("as-th-drop-indicator-after");
    await send("pointerup", window, 180);
    expect(chips(container)).toEqual(["Channel", "Country"]);
    expect(
      all().some((chip) => /drag|drop/.test(chip.className.replace("as-th-reorderable", ""))),
    ).toBe(false);
  });

  it("is left out", async () => {
    const { container } = await page(await salesServer(), { bar: false });
    expect(container.querySelector(".as-grouping-bar")).toBeNull();
  });
});

describe("a user who may see nothing to group by or to total", () => {
  it("reads so, and has no bar, no header and no numbers", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const api = await salesServer();
    const meta = JSON.stringify(await api.meta());
    api.meta.mockResolvedValue(
      JSON.parse(meta.replaceAll(/"db\.column\.(dimension|measure)":true/gu, '"x":true')),
    );
    const { container } = await render(
      <AsTableRoot
        url={api.url}
        clientFactory={api.clientFactory}
        defaultGrouping={{ by: ["country"], totals: [SUM, COUNT] }}
        queryRows={false}
      >
        <AsKpis tiles={[{ total: SUM }, { total: COUNT }]} compare={false} />
        <AsAnalyticalTable />
      </AsTableRoot>,
    );
    await vi.waitFor(() =>
      expect(container.textContent).toBe("There are no totals to show for you here."),
    );
    expect(container.querySelector("table, .as-kpis, button")).toBeNull();
  });

  it("one who has taken all away keeps the bar", async () => {
    const api = await salesServer();
    const { container } = await page(api, { table: { defaultGrouping: { by: [], totals: [] } } });
    expect(container.querySelector(".as-grouping-bar")).not.toBeNull();
    expect(container.querySelector("table")).not.toBeNull();
  });
});
