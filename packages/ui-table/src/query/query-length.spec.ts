import { describe, expect, it } from "vitest";
import type { FieldFilters, FilterCondition } from "../filters/filter-types";
import { encodedLength, MAX_URL_LENGTH, queryLength, urlQueryThatFits } from "./query-length";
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
