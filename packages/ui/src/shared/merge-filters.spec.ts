import { describe, it, expect } from "vitest";
import { mergeFilters } from "./merge-filters";
import type { FilterExpr } from "@uniqu/core";

describe("mergeFilters", () => {
  const filterA: FilterExpr = { status: "active" };
  const filterB: FilterExpr = { age: { $gt: 18 } };

  it("returns undefined when both are undefined", () => {
    expect(mergeFilters(undefined, undefined)).toBeUndefined();
  });

  it("returns the first when second is undefined", () => {
    expect(mergeFilters(filterA, undefined)).toEqual(filterA);
  });

  it("returns the second when first is undefined", () => {
    expect(mergeFilters(undefined, filterB)).toEqual(filterB);
  });

  it("returns $and of both when both are present", () => {
    expect(mergeFilters(filterA, filterB)).toEqual({
      $and: [filterA, filterB],
    });
  });

  it("works with complex filter expressions", () => {
    const complex: FilterExpr = { $or: [{ x: 1 }, { y: 2 }] };
    expect(mergeFilters(complex, filterA)).toEqual({
      $and: [complex, filterA],
    });
  });

  // WHY: two clauses on one field are both kept — `@uniqu/url` keeps every clause of a
  // conjunction, so a user filter on a `forceFilters` field ANDs with it (Scenario 11.8).
  it("keeps two clauses on one field as two AND-ed clauses", () => {
    expect(mergeFilters({ status: "cancelled" }, { status: "shipped" })).toEqual({
      $and: [{ status: "cancelled" }, { status: "shipped" }],
    });
    expect(mergeFilters({ age: { $gte: 18 } }, { age: { $lte: 65 } })).toEqual({
      $and: [{ age: { $gte: 18 } }, { age: { $lte: 65 } }],
    });
  });

  it("flattens a nested $and on either side into one", () => {
    const force: FilterExpr = { $and: [{ status: "cancelled" }, { tier: "gold" }] };
    const user: FilterExpr = { status: "shipped" };
    expect(mergeFilters(force, user)).toEqual({
      $and: [{ status: "cancelled" }, { tier: "gold" }, { status: "shipped" }],
    });
  });

  // WHY: flattening a node that held fields next to its `$and` dropped those fields.
  it("keeps the fields next to a flattened $and", () => {
    const scope: FilterExpr = { tenant: "t1", $and: [{ region: "EU" }] } as FilterExpr;
    expect(mergeFilters(scope, { city: "Berlin" })).toEqual({
      $and: [{ region: "EU" }, { tenant: "t1" }, { city: "Berlin" }],
    });
  });

  it("leaves $or/$not children alone", () => {
    const force: FilterExpr = { $or: [{ status: "cancelled" }, { status: "refunded" }] };
    const user: FilterExpr = { status: "shipped" };
    expect(mergeFilters(force, user)).toEqual({
      $and: [{ $or: [{ status: "cancelled" }, { status: "refunded" }] }, { status: "shipped" }],
    });
  });
});
