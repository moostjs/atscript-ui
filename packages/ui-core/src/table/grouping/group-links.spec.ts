import type { FilterCondition, TableGroupingInput } from "@atscript/ui-table";
import type { FilterExpr } from "@uniqu/core";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  openSales,
  saleRows,
  settle,
  startSales,
  type Sales,
  type SalesTableOptions,
} from "../../__tests__/sales-helpers";
import type { GroupLink } from "./group-links";
import { groupWayOf, type GroupRowsSetting } from "./group-ways";
import { createTableGroups, type GroupRow } from "./groups";

const rows = saleRows();
let sales: Sales;
const stops: (() => void)[] = [];
beforeAll(async () => {
  sales = await openSales(rows);
});
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  vi.restoreAllMocks();
});

const COUNT = { fn: "count" as const, field: "*" };
const eq = (value: string): FilterCondition[] => [{ type: "eq", value: [value] }];

async function setup(by: TableGroupingInput["by"], opts: SalesTableOptions = {}) {
  const table = await startSales(sales, { ...opts, grouping: { by, totals: [COUNT] } });
  const groups = createTableGroups(table.state, () => ({ pageSize: 100 }));
  stops.push(groups.start(), table.stop);
  await table.load();
  await groups.openAll();
  await settle();
  const last = () =>
    groups.rows.value.filter((row): row is GroupRow => row.kind === "group" && !row.canOpen);
  return { ...table, groups, last };
}

/** The rows the table of the page with this address shows. */
async function rowsAt(href: string, query: SalesTableOptions["query"] = {}) {
  const page = await startSales(sales, { grouping: null, query });
  stops.push(page.stop);
  await page.load();
  page.state.applyUrlQuery(href.slice(href.indexOf("?") + 1).replace(/#.*$/u, ""));
  await settle();
  const { filter, search } = createTableGroups(page.state, () => ({})).filterOf();
  const ids = (await sales.find(filter ?? ({} as FilterExpr))).map((row) => row.id as number);
  return { ids: ids.toSorted((a, b) => a - b), search, state: page.state };
}
const idsOf = async (filter: FilterExpr) =>
  (await sales.find(filter)).map((row) => row.id as number).toSorted((a, b) => a - b);

describe("the page of a group", () => {
  const ways: [string, TableGroupingInput["by"], string[]][] = [
    ["texts", ["country", "channel"], []],
    ["a text in a structure", ["address.city"], []],
    ["numbers and yes or no", ["customerId", "isPaid"], []],
    ["decimals", ["rate"], []],
    ["months", [{ field: "soldAt", period: "month" }], ["empty"]],
    [
      "years and days",
      [
        { field: "soldAt", period: "year" },
        { field: "soldAt", period: "day" },
      ],
      ["empty"],
    ],
  ];
  it.each(ways)("has exactly its rows, by %s", async (_, by, without) => {
    const { groups, last } = await setup(by);
    expect(last().length).toBeGreaterThan(1);
    const missing: string[] = [];
    for (const row of last()) {
      const link = groups.linkOf(row, { href: "/orders" });
      const own = await idsOf(groups.filterOf(row).filter!);
      if (link) expect([row.pathText, (await rowsAt(link.href)).ids]).toEqual([row.pathText, own]);
      else missing.push(row.path.at(-1)!.value === null ? "empty" : row.pathText);
    }
    // The rows without a time also are those that have none a period can be made of.
    expect([...new Set(missing)]).toEqual(without);
  });

  it("says the filters, the search and the order of the rows, and what of a period they leave", async () => {
    const { state, groups, last } = await setup([{ field: "soldAt", period: "month" }]);
    state.filters.value = {
      channel: eq("web"),
      soldAt: [{ type: "gte", value: ["2026-10-31"] }],
    };
    state.sorters.value = [{ field: "score", direction: "desc" }];
    state.query();
    await settle();
    await groups.openAll();
    const october = last().find((row) => row.value === "2026-10-01")!;
    state.searchTerm.value = "a&b=ü";
    const {
      ids,
      search,
      state: page,
    } = await rowsAt(groups.linkOf(october, { href: "/orders" })!.href);
    expect(ids).toEqual(await idsOf(groups.filterOf(october).filter!));
    expect(ids.length).toBeGreaterThan(0);
    expect(search).toBe("a&b=ü");
    expect(page.sorters.value).toEqual([{ field: "score", direction: "desc" }]);
    expect(Object.keys(page.filters.value).toSorted()).toEqual(["channel", "soldAt"]);
  });

  it("none for a fixed filter by the empty text alone: read back it would find all rows", async () => {
    const target = { href: "/orders", forceFilters: true };
    const alone = await setup(["channel"], { query: { forceFilters: { country: "" } } });
    expect(alone.groups.linkOf(alone.last()[0]!, target)).toBeUndefined();

    const forceFilters = { $or: [{ country: "" }, { score: { $gt: 14 } }] };
    const { groups, last } = await setup(["channel"], { query: { forceFilters } });
    const [row] = last();
    const { ids } = await rowsAt(groups.linkOf(row!, target)!.href);
    expect(ids).toEqual(await idsOf(groups.filterOf(row).filter!));
  });

  it("none where the address would be too long", async () => {
    const { state, groups, last } = await setup(["country"]);
    const [row] = last();
    expect(groups.linkOf(row!, { href: "/orders" })).toBeDefined();
    const names = Array.from({ length: 900 }, (_, i) => `customer ${i}`);
    state.filters.value = { branch: names.map((name) => ({ type: "eq", value: [name] })) };
    expect(groups.linkOf(row!, { href: "/orders" })).toBeUndefined();
  });
});

describe("the fixed filter of the page", () => {
  const forceFilters = { score: { $gt: 8 } };

  it("stays out of the address, and a warning says so once", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { groups, last } = await setup(["country"], { query: { forceFilters } });
    const links = last().map((row) => groups.linkOf(row, { href: "/orders" })!.href);
    expect(links.join()).not.toContain("score");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toContain("forceFilters");
    // The page with the same one has the same rows.
    const row = last().find((one) => one.value === "DE")!;
    const { ids } = await rowsAt(groups.linkOf(row, { href: "/orders" })!.href, { forceFilters });
    expect(ids).toEqual(await idsOf(groups.filterOf(row).filter!));
  });

  it("is in it where the page asks for that, and a choice needs no warning", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { groups, last } = await setup(["country"], { query: { forceFilters } });
    const row = last().find((one) => one.value === "DE")!;
    const { href } = groups.linkOf(row, { href: "/orders", forceFilters: true })!;
    expect((await rowsAt(href)).ids).toEqual(await idsOf(groups.filterOf(row).filter!));
    groups.linkOf(row, { href: "/orders", forceFilters: false });
    groups.linkOf(row, { href: ({ query }) => `/orders?${query}` });
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("the address", () => {
  it("joins a query and a hash of the page; a function makes all of it", async () => {
    const { groups, last } = await setup(["country"]);
    const row = last().find((one) => one.value === "DE")!;
    const hrefOf = (href: Parameters<typeof groups.linkOf>[1]["href"]) =>
      groups.linkOf(row, { href })?.href;
    expect(hrefOf("/orders")).toMatch(/^\/orders\?country=DE&/);
    expect(hrefOf("/orders?tab=2#rows")).toMatch(/^\/orders\?tab=2&country=DE&.*#rows$/);
    const page = vi.fn(({ row, query }) => `/o/${row.value}?${query}`);
    expect(hrefOf(page)).toMatch(/^\/o\/DE\?country=DE&/);
    expect(page.mock.calls[0]![0]).toMatchObject({ row: { text: "DE" }, state: { filters: {} } });
    expect(hrefOf(() => undefined)).toBeUndefined();
    expect(hrefOf(() => "javascript:alert(1)")).toBeUndefined();
  });

  it("a plain click is the app's, any other the browser's", async () => {
    const navigate = vi.fn();
    const { groups, last, state } = await setup(["country"], {});
    const link = groups.linkOf(last()[0]!, { href: "/orders" })!;
    vi.spyOn(state.grouped, "goTo").mockImplementation(navigate);
    const click = (over: Partial<MouseEvent> = {}) => ({
      ...{ defaultPrevented: false, button: 0 },
      ...{ metaKey: false, ctrlKey: false, shiftKey: false, altKey: false },
      preventDefault: vi.fn(),
      ...over,
    });
    for (const other of [
      click({ metaKey: true }),
      click({ ctrlKey: true }),
      click({ button: 1 }),
      click({ defaultPrevented: true }),
    ]) {
      expect(link.follow(other)).toBe(false);
      expect(other.preventDefault).not.toHaveBeenCalled();
    }
    expect(navigate).not.toHaveBeenCalled();
    const plain = click();
    expect(link.follow(plain)).toBe(true);
    expect(plain.preventDefault).toHaveBeenCalled();
    link.go();
    expect(navigate.mock.calls).toEqual([[link.href], [link.href]]);
  });
});

describe("where a group leads", () => {
  const row = {} as GroupRow;
  const link = { href: "/x" } as GroupLink;
  const way = (
    setting: GroupRowsSetting | undefined,
    { hasPage = true, hasDialog = true, hasListener = false } = {},
  ) =>
    groupWayOf(row, {
      setting,
      linkOf: () => (hasPage ? link : undefined),
      hasDialog,
      hasListener,
    });

  it("into the dialog, with a link only where it is asked for", () => {
    expect(way(undefined)).toEqual({ opens: "dialog", link: undefined });
    expect(way("dialog")).toEqual({ opens: "dialog", link: undefined });
    expect(way({ open: "dialog", href: "/x" })).toEqual({ opens: "dialog", link });
  });

  it("to the page, or into the dialog where no address says this group", () => {
    const page = { open: "page", href: "/x" } as const;
    expect(way(page)).toEqual({ opens: "page", link });
    expect(way(page, { hasPage: false })).toEqual({ opens: "dialog", link: undefined });
    expect(way(page, { hasPage: false, hasDialog: false }).opens).toBeUndefined();
  });

  it("only to the app, or nowhere", () => {
    expect(way(null).opens).toBeUndefined();
    expect(way(null, { hasListener: true }).opens).toBe("app");
    expect(way("dialog", { hasDialog: false, hasListener: true }).opens).toBe("app");
  });
});
