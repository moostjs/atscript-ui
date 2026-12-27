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
import { allRowsWayOf, groupWayOf, singleRowsOf, type GroupRowsSetting } from "./group-ways";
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

async function setup(
  by: TableGroupingInput["by"],
  opts: SalesTableOptions = {},
  of: Sales = sales,
) {
  const table = await startSales(of, { ...opts, grouping: { by, totals: [COUNT] } });
  const groups = createTableGroups(table.state, () => ({ pageSize: 100 }));
  stops.push(groups.start(), table.stop);
  await table.load();
  await groups.openAll();
  await settle();
  const last = () =>
    groups.rows.value.filter((row): row is GroupRow => row.kind === "group" && !row.canOpen);
  return { ...table, groups, last };
}

/** The table of a page, which shows the rows of any address. */
async function openPage(of: Sales = sales, query: SalesTableOptions["query"] = {}) {
  const { state, stop, load } = await startSales(of, { grouping: null, query });
  stops.push(stop);
  await load();
  const read = createTableGroups(state, () => ({}));
  const goTo = async (href: string) => {
    state.applyUrlQuery(href.slice(href.indexOf("?") + 1).replace(/#.*$/u, ""));
    await settle();
    return read.filterOf();
  };
  return {
    state,
    goTo,
    idsAt: async (href: string) => idsOf((await goTo(href)).filter ?? ({} as FilterExpr), of),
  };
}
async function rowsAt(href: string, query?: SalesTableOptions["query"]) {
  const { state, goTo } = await openPage(sales, query);
  const { filter, search } = await goTo(href);
  return { ids: await idsOf(filter ?? ({} as FilterExpr)), search, state };
}
const idsOf = async (filter: FilterExpr, of: Sales = sales) =>
  (await of.find(filter)).map((row) => row.id as number).toSorted((a, b) => a - b);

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

  // WHY: a chart reads such texts as months. The groups are by the text itself, also where the page
  // names a period, so an address says each of them.
  it("has exactly its rows, by a month that is a text and a year that is a number", async () => {
    const months = ["2026-11", "2026-10", "", "open", null, "202609"];
    const own = await openSales(
      rows.map((row, i) => ({
        ...row,
        soldMonth: months[i % 6] as string,
        soldYear: 2024 + (i % 4),
      })),
    );
    const { state, groups, last } = await setup(
      [
        { field: "soldMonth", period: "month" },
        { field: "soldYear", period: "year" },
      ],
      {},
      own,
    );
    expect(state.grouping.value!.by).toEqual([{ field: "soldMonth" }, { field: "soldYear" }]);
    const page = await openPage(own);
    let found = 0;
    for (const row of last()) {
      const ids = await idsOf(groups.filterOf(row).filter!, own);
      found += ids.length;
      const link = groups.linkOf(row, { href: "/orders" })!;
      expect([row.pathText, await page.idsAt(link.href)]).toEqual([row.pathText, ids]);
    }
    expect(found).toBe(rows.length);
  });

  // Both change the clock; the second one is half an hour beside the others.
  const zones = {
    "Europe/Amsterdam": ["2026-03-29T01:00:00Z", "2026-10-25T01:00:00Z"],
    "Australia/Adelaide": ["2026-04-04T16:30:00Z", "2026-10-03T16:30:00Z"],
  };
  const units = ["hour", "day", "week", "month", "quarter", "year"] as const;
  const cases = Object.keys(zones).flatMap((zone) => units.map((unit) => [zone, unit] as const));
  it.each(cases)(
    "has exactly its rows in %s, by %s, also where the clock changes",
    async (...of) => {
      const [timeZone, period] = of;
      const HALF_HOUR = 30 * 60_000;
      // A week of half hours around each change, and both ends of a year.
      const times = zones[timeZone as keyof typeof zones].flatMap((change) =>
        Array.from({ length: 96 }, (_, i) => Date.parse(change) + (i - 48) * HALF_HOUR),
      );
      for (let i = -48; i < 48; i++) times.push(Date.UTC(2027, 0, 1) + i * HALF_HOUR);
      // The last moment of an hour, too.
      const at = times.flatMap((time) => [time, time + HALF_HOUR - 1]);
      const own = await openSales(
        at.map((soldAt, i) => ({ ...rows[0]!, id: i + 1, soldAt })),
        units,
      );
      const query = { timeZone };
      const { groups, last } = await setup([{ field: "soldAt", period }], { query }, own);
      const page = await openPage(own, query);
      // More hours than a level loads at once.
      for (let more; (more = groups.rows.value.find((row) => row.kind === "more"));) {
        await groups.loadMore(more);
      }
      let found = 0;
      const without: unknown[] = [];
      for (const row of last()) {
        const ids = await idsOf(groups.filterOf(row).filter!, own);
        found += ids.length;
        const link = groups.linkOf(row, { href: "/orders" });
        if (link) expect([row.text, await page.idsAt(link.href)]).toEqual([row.text, ids]);
        else without.push(row.value);
      }
      expect(found).toBe(at.length);
      // The hour that comes twice has no words, and nothing else has none.
      const twice = {
        "Europe/Amsterdam": "2026-10-25T02:00",
        "Australia/Adelaide": "2026-04-05T02:00",
      };
      expect(without).toEqual(period === "hour" ? [twice[timeZone as keyof typeof twice]] : []);
    },
  );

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
      defaultPrevented: false,
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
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

  it("below it, and from there to the page or into the dialog", () => {
    expect(way("inside").opens).toBe("inside");
    expect(singleRowsOf("inside")).toEqual({ limit: undefined, fields: undefined });
    expect(singleRowsOf({ open: "inside", limit: 3, href: "/x" })).toEqual({ limit: 3 });
    expect(singleRowsOf(undefined)).toBeNull();
    expect(singleRowsOf(null)).toBeNull();
    const all = (setting: GroupRowsSetting, { hasPage = true, hasDialog = true } = {}) =>
      allRowsWayOf(row, {
        setting,
        linkOf: () => (hasPage ? link : undefined),
        hasDialog,
        hasListener: false,
      }).opens;
    expect(all("inside")).toBe("dialog");
    expect(all("inside", { hasDialog: false })).toBeUndefined();
    expect(all({ open: "inside", href: "/x" })).toBe("page");
    expect(all({ open: "inside", href: "/x" }, { hasPage: false })).toBe("dialog");
  });
});
