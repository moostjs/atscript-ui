import { describe, expect, it } from "vitest";
import {
  stateToUrlQueryString,
  urlQueryConsumesKey,
  urlQueryStringToState,
  type UrlQuerySync,
} from "../query/url-query";
import {
  mergeUrlQueryRecord,
  stateToUrlQueryRecord,
  urlQueryRecordToString,
} from "../query/url-query-record";
import { applyGroupingUrl, readGroupingUrl } from "./grouping-url";
import type { TableGrouping } from "./types";

const grouping: TableGrouping = {
  by: [{ field: "address.country" }, { field: "soldAt", period: "month" }],
  totals: [
    { fn: "sum", field: "order.revenue" },
    { fn: "countDistinct", field: "customerId" },
    { fn: "count", field: "*" },
  ],
  sort: { total: { fn: "sum", field: "order.revenue" }, direction: "desc" },
};
const GROUPS =
  "$group=address.country,soldAt:month&$totals=sum(order.revenue),countDistinct(customerId),count(*)";

const state = (g?: TableGrouping) => ({
  filters: { status: [{ type: "eq" as const, value: ["open"] }] },
  sorters: [{ field: "due", direction: "asc" as const }],
  grouping: g,
});
const write = (g?: TableGrouping, sync?: UrlQuerySync) =>
  stateToUrlQueryString(state(g), { defaultItemsPerPage: 20, sync });
const read = (url: string, sync?: UrlQuerySync) =>
  urlQueryStringToState(url, { readGrouping: readGroupingUrl, sync });

describe("the grouping in the address", () => {
  it("is written only on a table with one, also when it is empty", () => {
    expect(write()).toBe("status=open&$sort=due&$snapshot");
    expect(write(grouping)).toBe(
      `status=open&$sort=due&${GROUPS}&$groupSort=-sum(order.revenue)&$snapshot`,
    );
    expect(write({ by: [], totals: [] })).toBe("status=open&$sort=due&$group=&$totals=&$snapshot");
    expect(write(grouping, { grouping: false })).toBe("status=open&$sort=due&$snapshot");
  });

  it.each([
    ["a sort by a total", grouping],
    ["a sort by the group", { ...grouping, sort: { direction: "desc" as const } }],
    ["nothing", { by: [], totals: [] }],
    ["odd names", { by: [{ field: "größe" }], totals: [] }],
  ])("comes back, also through a router: %s", (_, g) => {
    const wanted = { sort: null, ...g };
    expect(read(write(g))).toMatchObject({ grouping: wanted, snapshot: true });
    const record = stateToUrlQueryRecord(state(g), { defaultItemsPerPage: 20 }, { prefix: "t" });
    const back = read(urlQueryRecordToString(record, { prefix: "t" }));
    expect(back.grouping).toEqual(wanted);
    expect(back.unsupported).toBeUndefined();
  });

  it("missing keys change nothing, also with `$snapshot`", () => {
    expect(read("status=open&$snapshot").grouping).toBeUndefined();
    const only = (url: string) => applyGroupingUrl(grouping, read(url).grouping!);
    expect(only("$group=city")).toEqual({ ...grouping, by: [{ field: "city" }] });
    expect(only("$groupSort=group")).toEqual({ ...grouping, sort: { direction: "asc" } });
    // Written by a table: no sort means there was none, so that "Back" takes it away.
    expect(only("$group=city&$totals=count(*)")).toStrictEqual({
      by: [{ field: "city" }],
      totals: [{ fn: "count", field: "*" }],
    });
  });

  it("is not read without a reader, nor when it does not sync", () => {
    expect(urlQueryStringToState(GROUPS).grouping).toBeUndefined();
    expect(read(GROUPS, { grouping: false }).grouping).toBeUndefined();
  });

  it("broken values are reported and the rest applies", () => {
    const {
      grouping: g,
      unsupported,
      sorters,
    } = read(
      "$group=country,soldAt:decade,a:b:c&$totals=sum(x),median(x),sum(*),constructor(x),sum&$groupSort=-&$sort=due",
    );
    expect(g).toEqual({ by: [{ field: "country" }], totals: [{ fn: "sum", field: "x" }] });
    expect(unsupported!.map((u) => [u.reason, u.raw])).toEqual(
      [
        "$group=soldAt:decade",
        "$group=a:b:c",
        "$totals=median(x)",
        "$totals=sum(*)",
        "$totals=constructor(x)",
        "$totals=sum",
        "$groupSort=-",
      ].map((raw) => ["syntax", raw]),
    );
    expect(sorters).toHaveLength(1);
    // Nothing of it can be read: as if it were missing.
    expect(read("$group=(((&$totals=%").grouping).toBeUndefined();
    expect(read("$group=(((&$totals=%").unsupported).not.toHaveLength(0);
  });

  it("the keys belong to the table", () => {
    for (const key of ["$group", "$totals", "$groupSort"]) {
      expect(urlQueryConsumesKey(key)).toBe(true);
    }
    const { query } = mergeUrlQueryRecord(
      { page: "2", $group: "a", $groupSort: "group" },
      "$group=b",
    );
    expect(query).toEqual({ page: "2", $group: "b" });
  });
});
