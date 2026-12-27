import { parseUrl } from "@uniqu/url";
import { describe, expect, it } from "vitest";
import {
  stateToUrlQueryString,
  urlQueryConsumesKey,
  urlQueryStringToState,
  type UrlQuerySync,
} from "../query/url-query";
import {
  mergeUrlQueryRecord,
  tableUrlPart,
  urlQueryRecordToString,
} from "../query/url-query-record";
import { chartsToUrl, readChartsUrl } from "./charts-url";
import type { TableCharts } from "./types";

const ALL: TableCharts = {
  main: { by: "country" },
  second: { by: "soldAt:quarter", total: "sum(quantity)" },
  third: { total: "avg(address.price)" },
  "4 & more": { by: "address.city", total: "count(*)" },
};
const URL =
  "$chart.4%20%26%20more=address.city/count(*)&$chart.main=country" +
  "&$chart.second=soldAt:quarter/quantity&$chart.third=/avg(address.price)";

describe("what is chosen in charts, in the address", () => {
  it("is short, and comes back as it was", () => {
    expect(chartsToUrl(ALL)).toBe(URL);
    expect(readChartsUrl(parseUrl(URL).controls)).toEqual(ALL);
    expect(chartsToUrl({})).toBe("");
  });

  it("broken ones say nothing", () => {
    const { controls } = parseUrl("$chart.a=&$chart.b=/&$chart.c&$chart=country&$chartx.d=country");
    expect(readChartsUrl(controls)).toBeUndefined();
  });

  const write = (charts: TableCharts, sync?: UrlQuerySync) =>
    stateToUrlQueryString({ filters: {}, sorters: [], charts }, { defaultItemsPerPage: 25, sync });

  it("is part of the address of the table, unless the app says no", () => {
    expect(write({})).toBe("$snapshot");
    expect(write(ALL)).toBe(`${URL}&$snapshot`);
    expect(urlQueryStringToState(write(ALL)).charts).toEqual(ALL);
    const sync = { charts: false };
    expect(write(ALL, sync)).toBe("$snapshot");
    expect(urlQueryStringToState(write(ALL), { sync })).not.toHaveProperty("charts");
  });

  it("its keys are the table's, with a prefix too, and through the query of a router", () => {
    expect(["$chart.main", "$chart.", "$chart", "$charts"].map(urlQueryConsumesKey)).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect(tableUrlPart(`utm=1&${write({ main: { by: "country" } })}`, () => false)).toBe(
      "$chart.main=country&$snapshot",
    );
    for (const prefix of [undefined, "t1"]) {
      const { query } = mergeUrlQueryRecord({ page: "2" }, write(ALL), {
        prefix,
        isOwn: () => false,
      });
      const read = urlQueryStringToState(urlQueryRecordToString(query, { prefix }));
      expect(read.charts).toEqual(ALL);
    }
  });
});
