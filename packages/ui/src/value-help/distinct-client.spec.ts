import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { serializeAnnotatedType } from "@atscript/typescript/utils";
import { Device } from "../__tests__/fixtures/value-help-formats.as";
import { resetDefaultClientFactory, setDefaultClientFactory } from "../client-factory";
import { activateUiTexts, createUiTexts } from "../i18n/ui-texts";
import { getMetaEntry, resetMetaCache } from "../shared/meta-cache";
import { createTableDef } from "../table/create-table-def";
import type { ColumnDef } from "../table/types";
import { createDistinctPager, fetchDistinctValues, isPickerDeclined } from "./distinct-client";
import { invalidateValueHelpCache } from "./value-help-client";

function setup(rows: Record<string, unknown>[] = []) {
  const aggregate = vi.fn().mockResolvedValue(rows);
  const client = { aggregate } as never;
  return {
    aggregate,
    dv: { values: (field: string, opts?: object) => fetchDistinctValues(client, field, opts) },
  };
}

describe("fetchDistinctValues", () => {
  it("groups and selects the field, sorts only when sortable, asks for one extra row", async () => {
    const { aggregate, dv } = setup([{ city: "Berlin" }, { city: "Bonn" }]);
    const res = await dv.values("city", { limit: 1, sortable: true });
    expect(aggregate).toHaveBeenCalledWith({
      controls: { $groupBy: ["city"], $select: ["city"], $sort: { city: 1 }, $limit: 2, $skip: 0 },
    });
    expect(res).toEqual({ items: ["Berlin"], hasMore: true });
  });

  it("omits $sort on a manual-sort table", async () => {
    const { aggregate, dv } = setup([]);
    await dv.values("city", { sortable: false, skip: 100 });
    const controls = aggregate.mock.calls[0][0].controls;
    expect(controls).not.toHaveProperty("$sort");
    expect(controls.$skip).toBe(100);
  });

  it("reads a nested leaf by its path: the grouped row nests it", async () => {
    const { aggregate, dv } = setup([{ price: { amount: 5 } }, { price: { amount: 9 } }]);
    const res = await dv.values("price.amount");
    expect(aggregate.mock.calls[0][0].controls.$groupBy).toEqual(["price.amount"]);
    expect(res.items).toEqual([5, 9]);
  });

  it("drops the null group client-side", async () => {
    const { dv } = setup([{ city: null }, { city: "A" }]);
    expect((await dv.values("city")).items).toEqual(["A"]);
  });

  it("searches strings by case-insensitive escaped prefix", async () => {
    const { aggregate, dv } = setup();
    await dv.values("city", { text: "a.b" });
    expect(aggregate.mock.calls[0][0].filter).toEqual({ city: { $regex: "/^a\\.b/i" } });
  });

  it("searches numbers by equality; non-numeric text sends no request", async () => {
    const { aggregate, dv } = setup([{ n: 7 }]);
    await dv.values("n", { text: "7", valueKind: "number" });
    expect(aggregate.mock.calls[0][0].filter).toEqual({ n: 7 });
    aggregate.mockClear();
    expect(await dv.values("n", { text: "x", valueKind: "number" })).toEqual({
      items: [],
      hasMore: false,
    });
    expect(aggregate).not.toHaveBeenCalled();
  });

  // WHY: a long beyond 2^53 through Number() would match another value (since 0.1.205).
  it("searches a decimal / long by its exact text, never a rounded number", async () => {
    const { aggregate, dv } = setup();
    await dv.values("big", { text: " 9007199254740993 ", valueKind: "long" });
    expect(aggregate.mock.calls[0][0].filter).toEqual({ big: "9007199254740993" });
    await dv.values("price", { text: "12.50", valueKind: "decimal" });
    expect(aggregate.mock.calls[1][0].filter).toEqual({ price: "12.50" });
    aggregate.mockClear();
    // a fraction, or a value beyond the 64-bit range, is no long
    expect((await dv.values("big", { text: "1.5", valueKind: "long" })).items).toEqual([]);
    expect(
      (await dv.values("big", { text: "99999999999999999999", valueKind: "long" })).items,
    ).toEqual([]);
    expect(aggregate).not.toHaveBeenCalled();
  });

  it("ANDs an extra scope with the search", async () => {
    const { aggregate, dv } = setup();
    await dv.values("city", { text: "b", filter: { active: true } as never });
    expect(aggregate.mock.calls[0][0].filter).toEqual({
      $and: [{ active: true }, { city: { $regex: "/^b/i" } }],
    });
  });

  // WHY: the distinct read built its own `$and`; it ANDs with `mergeFilters`, the one AND of
  // every filter the UI sends — a scope on the field itself stays next to the search.
  it("ANDs a scope on the field itself with the search through mergeFilters", async () => {
    const { aggregate, dv } = setup();
    await dv.values("n", { text: "7", valueKind: "number", filter: { n: 5 } as never });
    expect(aggregate.mock.calls[0][0].filter).toEqual({ $and: [{ n: 5 }, { n: 7 }] });
  });

  it("flags 4xx answers as 'no help'", () => {
    expect(isPickerDeclined({ status: 400 })).toBe(true);
    expect(isPickerDeclined({ status: 403 })).toBe(true);
    expect(isPickerDeclined({ status: 500 })).toBe(false);
    expect(isPickerDeclined(new Error("network"))).toBe(false);
  });
});

function column(over: Partial<ColumnDef> = {}): Parameters<typeof createDistinctPager>[0] {
  return {
    sortable: true,
    valueKind: "string",
    distinct: { url: "/customers", field: "city" },
    ...over,
  };
}

describe("createDistinctPager", () => {
  const META = {
    type: { $v: 2, metadata: {}, type: { kind: "object", props: {}, propsPatterns: [], tags: [] } },
  };

  function fakeClient(aggregate: (q: unknown) => Promise<unknown>) {
    return {
      meta: () => Promise.resolve(META),
      aggregate: vi.fn(aggregate),
      invalidateMeta: () => {},
    };
  }

  /** A pager over a client answering `rows`, and its `aggregate` spy. */
  function pager(col = column(), rows: Record<string, unknown>[] = [{ city: "A" }]) {
    const client = fakeClient(async () => rows);
    setDefaultClientFactory(() => client as never);
    return { fetch: createDistinctPager(col), aggregate: client.aggregate };
  }

  // The meta cache keeps entries in the browser only — these tests run in node.
  beforeEach(() => vi.stubGlobal("window", {}));
  afterEach(() => {
    resetMetaCache();
    resetDefaultClientFactory();
    vi.unstubAllGlobals();
  });

  it("asks through the entry of the app's locale, not of the last mounted app", async () => {
    const calls: unknown[][] = [];
    const client = fakeClient(async () => [{ city: "A" }]);
    setDefaultClientFactory((...args) => {
      calls.push(args);
      return client as never;
    });
    // a second app on the page, in English, activated after ours
    const undo = activateUiTexts(createUiTexts({ locale: () => "en" }));
    try {
      const fetch = createDistinctPager(column(), { texts: createUiTexts({ locale: () => "de" }) });
      await fetch("x", 1, 10);
      expect(calls).toEqual([["/customers", { locale: "de" }]]);
    } finally {
      undo();
    }
  });

  // Why: after a locale switch the pager asked through an entry built by the DEFAULT factory —
  // dropping the table's `clientFactory`. The same locale stays on the table's entry.
  it("follows a locale switch through the given factory; the same locale reuses the table's entry", async () => {
    const fallback = vi.fn(() => {
      throw new Error("the default factory must not be used");
    });
    setDefaultClientFactory(fallback as never);
    const created: unknown[] = [];
    const tableFactory = vi.fn((url: string, opts?: { locale?: string }) => {
      created.push([url, opts]);
      return fakeClient(async () => [{ city: opts?.locale ?? "-" }]);
    });
    let locale = "de";
    const texts = createUiTexts({ locale: () => locale });
    // the table's own entry, as `useTable` creates it
    getMetaEntry("/customers", tableFactory as never, { texts });
    const fetch = createDistinctPager(column(), { texts, clientFactory: tableFactory as never });

    expect((await fetch("x", 1, 10)).data[0]!.__value).toBe("de");
    expect(created).toEqual([["/customers", { locale: "de" }]]);

    locale = "en";
    expect((await fetch("x", 1, 10)).data[0]!.__value).toBe("en");
    expect(created).toEqual([
      ["/customers", { locale: "de" }],
      ["/customers", { locale: "en" }],
    ]);
    expect(fallback).not.toHaveBeenCalled();
  });

  it("pages a sortable column (ordered, so stable)", async () => {
    const { fetch, aggregate } = pager();
    await fetch("", 2, 10);
    const controls = aggregate.mock.calls[0]![0] as { controls: Record<string, unknown> };
    expect(controls.controls.$sort).toEqual({ city: 1 });
    expect(controls.controls.$skip).toBe(10);
  });

  // WHY: the empty group was dropped after `$limit`, so page 1 held 99 values while page 2 started at
  // the 100th row — the scrolled picker showed a value slot that never filled.
  it("a nullable column: the query leaves the empty group out, so pages join without a gap", async () => {
    const values = [
      null,
      ...Array.from({ length: 25 }, (_, i) => `v${String(i).padStart(2, "0")}`),
    ];
    const client = fakeClient(async (q) => {
      const { filter, controls } = q as {
        filter?: { city?: { $exists?: boolean } };
        controls: { $skip: number; $limit: number };
      };
      const rows = filter?.city?.$exists ? values.filter((v) => v !== null) : values;
      return rows.slice(controls.$skip, controls.$skip + controls.$limit).map((city) => ({ city }));
    });
    setDefaultClientFactory(() => client as never);
    const fetch = createDistinctPager(column({ nullable: true }));
    const pages = [await fetch("", 1, 10), await fetch("", 2, 10), await fetch("", 3, 10)];
    expect(pages.map((p) => p.data.length)).toEqual([10, 10, 5]);
    expect(pages.map((p) => p.count)).toEqual([11, 21, 25]);
    expect(pages.flatMap((p) => p.data.map((r) => r.__value))).toEqual(values.slice(1));
  });

  it("sends no emptiness condition for a column that has none, or does not take it", async () => {
    for (const over of [{ nullable: false }, { nullable: true, filterOps: ["$eq", "$in"] }]) {
      const { fetch, aggregate } = pager(column(over as Partial<ColumnDef>));
      await fetch("", 1, 10);
      expect(aggregate.mock.calls[0]![0]).not.toHaveProperty("filter");
      resetMetaCache();
    }
  });

  // WHY: the search sent `$regex` whatever the server takes: it refused it, and the picker was gone.
  describe("a search the server takes, by the `filterOps` of the column", () => {
    const OWNER = "5a1ad000-0000-4000-8000-000000000001";
    const EXACT = ["$eq", "$ne", "$exists"];

    /** The filter `text` is searched with in the column; `undefined`: nothing was asked. */
    async function searched(field: string, text: string, ops?: string[]) {
      const served = { sortable: true, filterable: true, groupable: true };
      const table = createTableDef({
        type: serializeAnnotatedType(Device),
        fields: { [field]: { ...served, ...(ops && { filterOps: ops }) } },
        primaryKeys: [],
      } as never);
      const { fetch, aggregate } = pager(table.columns[0], []);
      expect(await fetch(text, 1, 10)).toMatchObject({ data: [], count: 0 });
      resetMetaCache();
      return (aggregate.mock.calls[0]?.[0] as { filter: unknown } | undefined)?.filter;
    }

    it.each(["owner", "seen", "built", "city"] as const)(
      "`%s`: by the beginning",
      async (field) => {
        expect(await searched(field, "20")).toEqual({ [field]: { $regex: "/^20/i" } });
      },
    );

    it("without `$regex` by the whole value; a text that is none asks nothing", async () => {
      expect(await searched("city", " Bonn ", EXACT)).toEqual({ city: "Bonn" });
      expect(await searched("owner", OWNER, EXACT)).toEqual({ owner: OWNER });
      expect(await searched("owner", "5a1a", EXACT)).toBeUndefined();
      for (const field of ["seen", "built"] as const) {
        expect(await searched(field, "2026-02-28", EXACT)).toEqual({ [field]: "2026-02-28" });
        expect(await searched(field, "2026-02-30", EXACT)).toBeUndefined();
      }
    });

    it("a number by its value; a column that compares nothing asks nothing", async () => {
      expect(await searched("seats", "4", EXACT)).toEqual({ seats: 4 });
      expect(await searched("seats", "4", ["$exists"])).toBeUndefined();
      expect(await searched("city", "Bonn", ["$exists"])).toBeUndefined();
    });
  });

  it("counts one past the loaded values while more follow", async () => {
    const rows = Array.from({ length: 11 }, (_, i) => ({ city: `c${i}` }));
    const { fetch } = pager(column(), rows);
    const page = await fetch("", 1, 10);
    expect(page.data).toHaveLength(10);
    expect(page.data[0]).toEqual({ __value: "c0", __label: "c0" });
    expect(page.count).toBe(11);
  });

  it("applies the scope, and re-asks when it changes", async () => {
    const client = fakeClient(async () => [{ city: "A" }]);
    setDefaultClientFactory(() => client as never);
    let scope: Record<string, unknown> | undefined = { region: "EU" };
    const fetch = createDistinctPager(column(), { scope: () => scope as never });

    await fetch("", 1, 100);
    expect((client.aggregate.mock.calls[0]![0] as { filter: unknown }).filter).toEqual({
      region: "EU",
    });

    await fetch("be", 1, 100);
    expect((client.aggregate.mock.calls[1]![0] as { filter: unknown }).filter).toEqual({
      $and: [{ region: "EU" }, { city: { $regex: "/^be/i" } }],
    });

    // an equal scope (another object): the unsearched first page is reused; another scope is another page
    scope = { region: "EU" };
    await fetch("", 1, 100);
    expect(client.aggregate).toHaveBeenCalledTimes(2);
    scope = { region: "US" };
    await fetch("", 1, 100);
    expect(client.aggregate).toHaveBeenCalledTimes(3);
    expect((client.aggregate.mock.calls[2]![0] as { filter: unknown }).filter).toEqual({
      region: "US",
    });
  });

  it("does not page a non-sortable column: one page, no more", async () => {
    const rows = Array.from({ length: 11 }, (_, i) => ({ city: `c${i}` }));
    const { fetch, aggregate } = pager(column({ sortable: false }), rows);
    const first = await fetch("", 1, 10);
    expect(first.data).toHaveLength(10);
    expect(first.count).toBe(10);
    expect((await fetch("", 2, 10)).data).toEqual([]);
    expect(aggregate).toHaveBeenCalledTimes(1);
  });

  it("reuses the unsearched first page, but not a searched one", async () => {
    const { fetch, aggregate } = pager();
    await fetch("", 1, 100);
    await fetch("", 1, 100);
    expect(aggregate).toHaveBeenCalledTimes(1);
    await fetch("be", 1, 100);
    await fetch("be", 1, 100);
    expect(aggregate).toHaveBeenCalledTimes(3);
  });

  // WHY: the first page outlived a data change — a table action or delete runs
  // `invalidateValueHelpCache`, and the next open listed the old values for up to 30 s.
  it("reads the first page again once the data drops (invalidateValueHelpCache)", async () => {
    const { fetch, aggregate } = pager();
    await fetch("", 1, 100);
    invalidateValueHelpCache();
    await fetch("", 1, 100);
    await fetch("", 1, 100);
    expect(aggregate).toHaveBeenCalledTimes(2);
    // a drop of this table's client alone
    invalidateValueHelpCache(getMetaEntry("/customers").client);
    await fetch("", 1, 100);
    expect(aggregate).toHaveBeenCalledTimes(3);
  });

  it("does not keep a failed first page", async () => {
    let fail = true;
    const client = fakeClient(async () => {
      if (fail) throw Object.assign(new Error("boom"), { status: 500 });
      return [{ city: "A" }];
    });
    setDefaultClientFactory(() => client as never);
    const fetch = createDistinctPager(column());
    await expect(fetch("", 1, 100)).rejects.toThrow("boom");
    fail = false;
    expect((await fetch("", 1, 100)).data).toHaveLength(1);
  });
});
