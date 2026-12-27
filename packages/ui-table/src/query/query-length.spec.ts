import { parseUrl } from "@uniqu/url";
import { buildUrl } from "@uniqu/url/builder";
import { describe, expect, it } from "vitest";
import type { FieldFilters, FilterCondition } from "../filters/filter-types";
import {
  encodedLength,
  fitsBody,
  MAX_URL_LENGTH,
  queryLength,
  urlQueryThatFits,
} from "./query-length";
import { stateToUrlQueryString } from "./url-query";

const DEFAULTS = { defaultItemsPerPage: 50 };
const ids = (count: number, from = 0): FilterCondition[] =>
  Array.from({ length: count }, (_, i) => ({ type: "eq", value: [`id-${from + i + 10_000}`] }));
const status: FilterCondition[] = [{ type: "eq", value: ["active"] }];
const fit = (filters: FieldFilters) =>
  urlQueryThatFits({ filters, sorters: [{ field: "id", direction: "asc" }] }, DEFAULTS);

describe("the length of an address", () => {
  it("counts it as the browser sends it", () => {
    expect(encodedLength("a=1")).toBe(3);
    expect(encodedLength("a='é'")).toBe("a=%27%C3%A9%27".length);
    expect(queryLength({ filter: { a: "x" }, controls: { $limit: 5 } })).toBe(
      "a=x&$limit=5".length,
    );
  });
});

describe("fitsBody", () => {
  const day = (i: number) => ({ at: { $gte: i, $lt: i + 1 } });
  const list = (count: number) => Array.from({ length: count }, (_, i) => i);
  const fits = (filter: unknown, controls = {}) =>
    fitsBody({ filter, controls } as Parameters<typeof fitsBody>[0]);

  it("takes 5,000 conditions: a list is one, a day too, all but a day two", () => {
    expect(fits({ id: { $in: list(20_000) } })).toBe(true);
    expect(fits({ $or: list(5_000).map(day) })).toBe(true);
    expect(fits({ $or: list(5_001).map(day) })).toBe(false);
    const allBut = (i: number) => ({ $or: [{ at: { $lt: i } }, { at: { $gte: i + 1 } }] });
    expect(fits({ $and: list(2_500).map(allBut) })).toBe(true);
    expect(fits({ $and: list(2_501).map(allBut) })).toBe(false);
  });

  it("takes 30,000 values, those of the controls among them", () => {
    expect(fits({ id: { $in: list(30_000) } })).toBe(true);
    expect(fits({ id: { $in: list(30_000) } }, { $limit: 50 })).toBe(false);
    expect(fits(undefined, { $sort: undefined, $limit: 50 })).toBe(true);
  });

  // WHY: it counts the query as the table has it, the server the one it has read.
  it("comes to the same for the query that the server reads", () => {
    // The field of a sorter counts too.
    const query = {
      filter: { $and: [{ $or: list(4_999).map(day) }, { status: { $nin: ["a", "b"] } }] },
      controls: { $select: ["id", "at"], $sort: { at: -1 as const }, $limit: 50 },
    };
    const read = parseUrl(buildUrl(query)) as Parameters<typeof fitsBody>[0];
    expect([fitsBody(query), fitsBody(read)]).toEqual([false, false]);
    query.filter.$and[0]!.$or!.pop();
    expect([fitsBody(query), fitsBody(parseUrl(buildUrl(query)) as typeof read)]).toEqual([
      true,
      true,
    ]);
  });
});

describe("urlQueryThatFits", () => {
  it("leaves nothing out of a short one", () => {
    const { url, leftOut } = fit({ status, id: ids(20) });
    expect(leftOut).toEqual({});
    expect(url).toBe(
      stateToUrlQueryString(
        { filters: { status, id: ids(20) }, sorters: [{ field: "id", direction: "asc" }] },
        DEFAULTS,
      ),
    );
  });

  it("leaves out the longest filter as a whole, and keeps the rest of the state", () => {
    const id = ids(900);
    const { url, leftOut } = fit({ id, status });
    expect(leftOut).toEqual({ id });
    expect(url).toBe("status=active&$sort=id&$snapshot");
  });

  it("leaves out another one only when that is not enough", () => {
    const [a, b, c] = [ids(500), ids(520), ids(300)];
    const { url, leftOut } = fit({ a, b, c, status });
    expect(Object.keys(leftOut)).toEqual(["b", "a"]);
    expect(encodedLength(url)).toBeLessThanOrEqual(MAX_URL_LENGTH);
    expect(url).toContain("status=active");
    expect(url).toContain("id-10299");
  });

  it("counts letters that an address writes longer", () => {
    const names: FilterCondition[] = Array.from({ length: 200 }, (_, i) => ({
      type: "eq",
      value: [`Łódź ${i}`],
    }));
    expect(Object.keys(fit({ names }).leftOut)).toEqual(["names"]);
  });
});
