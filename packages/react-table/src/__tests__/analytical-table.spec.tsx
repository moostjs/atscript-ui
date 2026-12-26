import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AsAnalyticalTable,
  AsNumbers,
  AsTableRoot,
  useTable,
  useTableContext,
  useTableState,
  type AsAnalyticalTableProps,
  type AsGroupingConfigProps,
  type AsGroupRowsDialogProps,
  type AsTableControls,
  type AsTableHandle,
  type UseTableOptions,
} from "../index";
import { button, choose, click, press, render, settle } from "./helpers";
import { saleRows, salesServer } from "./sales";

afterEach(() => vi.restoreAllMocks());

const SUM = { fn: "sum", field: "revenue" } as const;
const COUNT = { fn: "count", field: "*" } as const;
const eq = (value: string) => [{ type: "eq" as const, value: [value] }];
interface Asked {
  controls: Record<string, unknown>;
}
type Api = Awaited<ReturnType<typeof salesServer>>;

interface PageOptions extends AsAnalyticalTableProps {
  table?: UseTableOptions;
  controls?: AsTableControls;
}

async function page(api: Api, { table: options, controls, ...props }: PageOptions = {}) {
  let table!: AsTableHandle;
  function Page() {
    const own = useTable({
      url: api.url,
      clientFactory: api.clientFactory,
      defaultGrouping: { by: ["country", "channel"], totals: [SUM, COUNT] },
      queryRows: false,
      ...options,
    });
    table = own;
    return (
      <AsTableRoot table={own} controls={controls}>
        <AsAnalyticalTable {...props} />
      </AsTableRoot>
    );
  }
  const view = await render(<Page />);
  // The first table loads the rules of a grouping.
  await vi.waitFor(() => expect(table.getState().loadingMetadata).toBe(false));
  await settle();
  return { ...view, table };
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
const menu = () => document.querySelector<HTMLElement>("[role=menu]")!;
const items = () => [...menu().querySelectorAll<HTMLElement>("[role^=menuitem]")];
const item = (text: string) => items().find((one) => one.textContent === text)!;
const dialog = async () => {
  const found = await vi.waitFor(() => {
    const one = document.querySelector<HTMLElement>("[role=dialog]");
    if (!one) throw new Error("There is no dialog.");
    return one;
  });
  await settle();
  return found;
};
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
    expect(note()!.parentElement!.lastElementChild).toBe(note());
    expect(container.querySelector("[role=status]")!.textContent).toBe(text);
    await click(button(container, "Open all"));
    await settle();
    expect(opened()).toBe(120);
    expect(note()).toBeNull();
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

  it("have no rows without a level, only the total", async () => {
    const { container } = await page(await salesServer(), {
      table: { defaultGrouping: { by: [], totals: [COUNT] } },
    });
    expect(rowsOf(container)).toHaveLength(0);
    expect(container.querySelector("tfoot")!.textContent).toBe("Total24");
    expect(container.querySelector(".as-table-empty")).toBeNull();
    expect(container.querySelector(".as-grouping-bar-end")).toBeNull();
  });
});

describe("the header", () => {
  const sorts = (root: ParentNode) =>
    [...root.querySelectorAll("thead th")].map((th) => th.getAttribute("aria-sort"));

  it("sorts by a total, the largest first, and by the group", async () => {
    const { container } = await page(await salesServer());
    expect(sorts(container)).toEqual(["ascending", null, null]);
    await click(button(container, "Rows"));
    await settle();
    expect(sorts(container)).toEqual([null, null, "descending"]);
    await click(button(container, "Rows"));
    await settle();
    expect(sorts(container)).toEqual([null, null, "ascending"]);
    await click(button(container, "Group"));
    await settle();
    expect(sorts(container)).toEqual(["ascending", null, null]);
  });

  it("says why it cannot sort by amounts in several currencies, and sorts once it can", async () => {
    const { container, table } = await page(await salesServer());
    const revenue = container.querySelectorAll<HTMLElement>("thead button")[1]!;
    const why = "Revenue, Filter by one currency first";
    expect(revenue.getAttribute("aria-label")).toBe(why);
    expect(revenue.getAttribute("title")).toBe(why);
    expect(revenue.getAttribute("aria-disabled")).toBe("true");
    await click(revenue);
    expect(menu().className).toBe("as-row-actions-menu");
    expect(menu().textContent).toBe("Sort by RevenueFilter by one currency first");
    await click(items()[0]);
    expect(sorts(container)).toEqual(["ascending", null, null]);
    press(menu(), "Escape");
    await settle();

    revenue.focus();
    table.setFieldFilter("currency", eq("EUR"));
    await typed();
    const now = container.querySelectorAll<HTMLElement>("thead button")[1]!;
    expect(now).toBe(revenue);
    expect(document.activeElement).toBe(revenue);
    for (const name of ["aria-disabled", "aria-label", "title", "aria-haspopup"]) {
      expect(now.getAttribute(name)).toBeNull();
    }
    await click(now);
    await settle();
    expect(sorts(container)).toEqual([null, "descending", null]);
    expect(shown(container)[0]).toBe("0 empty €900.00 8");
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

  it("says why there is no table at all, which no button helps", async () => {
    const api = await salesServer();
    api.meta.mockRejectedValue(new Error("No such table"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { container } = await page(api);
    expect(container.querySelector(".as-table-error")!.textContent).toContain("No such table");
    expect(container.querySelector(".as-table-error button")).toBeNull();
    expect(container.querySelector(".as-window-skeleton-row")).toBeNull();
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

  it("says nothing where neither groups nor totals are chosen", async () => {
    const { container } = await page(await salesServer(), {
      table: { defaultGrouping: { by: [], totals: [] } },
    });
    expect(container.querySelector("tfoot, tbody tr, .as-table-empty")).toBeNull();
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
    const groups = [...container.querySelectorAll<HTMLElement>("[aria-haspopup=dialog]")];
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
  it("changes the period of a level and its place, and keeps the focus on its button", async () => {
    const { container, table } = await page(await salesServer(), {
      table: { defaultGrouping: { by: ["country", "soldAt"], totals: [COUNT] } },
    });
    expect(chips(container)).toEqual(["Country", "Sold atMonth"]);
    const chip = container.querySelectorAll<HTMLElement>(".as-grouping-chip-btn")[1]!;
    chip.focus();
    await click(chip);
    expect(menu().className).toBe("as-grouping-menu");
    expect(items().map((one) => [one.textContent, one.getAttribute("aria-checked")])).toEqual([
      ["Day", "false"],
      ["Month", "true"],
      ["Year", "false"],
      ["One level up", null],
    ]);
    await click(item("Year"));
    await settle();
    expect(chips(container)).toEqual(["Country", "Sold atYear"]);
    expect(document.activeElement).toBe(chip);
    await click(chip);
    await click(item("One level up"));
    await settle();
    expect(chips(container)).toEqual(["Sold atYear", "Country"]);
    expect(document.activeElement).toBe(chip);
    expect(table.getState().grouping!.by).toEqual([
      { field: "soldAt", period: "year" },
      { field: "country" },
    ]);
  });

  it("takes levels away and adds them, and has the focus in the right place", async () => {
    const { container } = await page(await salesServer(), {
      table: { defaultGrouping: { by: ["country", "channel", "currency"], totals: [COUNT] } },
    });
    const focused = () => document.activeElement!;
    const remove = async (label: string) => {
      const cross = button(container, `Remove ${label}`);
      cross.focus();
      await click(cross);
    };
    await remove("Country");
    expect(focused().textContent).toBe("Channel");
    await remove("Currency");
    // A single chip without a menu has only the button that removes it.
    expect(chips(container)).toEqual(["Channel"]);
    expect(container.querySelector(".as-grouping-chip-btn")!.tagName).toBe("SPAN");
    expect(focused()).toBe(button(container, "Remove Channel"));
    await remove("Channel");
    const add = button(container, "Add group");
    expect(focused()).toBe(add);
    await click(add);
    expect(items().map((one) => one.textContent)).toEqual([
      "Country",
      "Channel",
      "Sold at",
      "Currency",
    ]);
    await click(item("Sold at"));
    await settle();
    expect(chips(container)).toEqual(["Sold atMonth"]);
  });

  it("chooses the totals in a menu that stays open", async () => {
    const { container, table } = await page(await salesServer());
    const totals = container.querySelector<HTMLElement>(".as-grouping-bar > .as-grouping-btn")!;
    expect(totals.textContent).toBe("Totals2");
    await click(totals);
    const checks = () => items().map((one) => [one.textContent, one.getAttribute("aria-checked")]);
    expect(checks().slice(0, 3)).toEqual([
      ["Revenue", "true"],
      ["Rows", "true"],
      ["Score", null],
    ]);
    expect(checks().at(-2)).toEqual(["Revenue again", null]);
    await click(item("Score"));
    await click(item("Revenue"));
    await settle();
    expect(table.getState().grouping!.totals).toEqual([COUNT, { fn: "avg", field: "score" }]);
    expect(container.querySelectorAll("thead th")).toHaveLength(3);
    await click(item("Table Settings"));
    const settings = await dialog();
    expect(settings.querySelector("[role=tab][aria-selected=true]")!.textContent).toBe("Groups 2");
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

describe("the settings", () => {
  const settingsOf = async (table: AsTableHandle) => {
    table.showConfigDialog("groups");
    const settings = await dialog();
    await vi.waitFor(() => expect(settings.querySelector("ol li")).not.toBeNull());
    await settle();
    return settings;
  };
  it("have the levels and the totals, and write them with Apply alone", async () => {
    const { table } = await page(await salesServer(), {
      table: { defaultGrouping: { by: ["country", "soldAt"], totals: [COUNT] } },
    });
    const settings = await settingsOf(table);
    const tabs = [...settings.querySelectorAll("[role=tab]")].map((tab) => tab.textContent);
    expect(tabs).toEqual(["Groups 2", "Filters 0"]);
    expect(settings.querySelector(".as-config-tab-summary")).toBeNull();
    const rows = (list: string) =>
      [...settings.querySelectorAll(`ol[aria-label="${list}"] li > span`)].map(
        (one) => one.textContent,
      );
    expect(rows("Group by")).toEqual(["Country", "Sold at"]);
    await choose(settings.querySelector("select")!, "day");
    await click(button(settings, "Channel"));
    await click(button(settings, "Remove Country"));
    await click(button(settings, "Revenue"));
    expect(rows("Totals")).toEqual(["Rows", "Revenue"]);
    expect(table.getState().grouping!.by).toHaveLength(2);
    await click(button(settings, "Apply"));
    expect(table.getState().grouping).toEqual({
      by: [{ field: "soldAt", period: "day" }, { field: "channel" }],
      totals: [COUNT, SUM],
    });
  });

  it("go to a tab by its number, in the order of the tabs there are", async () => {
    const { table } = await page(await salesServer());
    table.showConfigDialog("filters");
    const settings = await dialog();
    press(settings, "1", { ctrlKey: true });
    await settle();
    const active = () => settings.querySelector("[role=tab][aria-selected=true]")!.textContent;
    expect(active()).toBe("Groups 2");
    press(settings, "2", { ctrlKey: true });
    await settle();
    expect(active()).toMatch(/^Filters/);
  });

  it("have a tab of the app in its place, and none in a table without a grouping", async () => {
    function Own({ value, onChange }: AsGroupingConfigProps): ReactNode {
      return (
        <button type="button" id="less" onClick={() => onChange({ ...value, by: [] })}>
          {value.by.length}
        </button>
      );
    }
    const api = await salesServer();
    const { table, unmount } = await page(api, { controls: { groupingConfig: Own } });
    table.showConfigDialog("groups");
    const settings = await dialog();
    expect(settings.querySelector("#less")!.textContent).toBe("2");
    await click(settings.querySelector("#less"));
    await click(button(settings, "Apply"));
    expect(table.getState().grouping!.by).toEqual([]);
    unmount();

    vi.spyOn(console, "warn").mockImplementation(() => {});
    const plain = await page(api, { table: { defaultGrouping: undefined, queryRows: true } });
    plain.table.showConfigDialog("columns");
    expect((await dialog()).querySelectorAll("[role=tab]")).toHaveLength(3);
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
        <AsNumbers />
        <AsAnalyticalTable />
      </AsTableRoot>,
    );
    await vi.waitFor(() =>
      expect(container.textContent).toBe("There are no totals to show for you here."),
    );
    expect(container.querySelector("table, dl, button")).toBeNull();
  });

  it("one who has taken all away keeps the bar", async () => {
    const api = await salesServer();
    const { container } = await page(api, { table: { defaultGrouping: { by: [], totals: [] } } });
    expect(container.querySelector(".as-grouping-bar")).not.toBeNull();
    expect(container.querySelector("table")).not.toBeNull();
  });
});
