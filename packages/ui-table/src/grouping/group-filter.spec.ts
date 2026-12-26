import { describe, expect, it } from "vitest";
import { groupFilter, groupKey, groupsFilter } from "./group-filter";

// Against a real database: `totals-db.spec.ts` in `ui-core`.

const berlin = { timeZone: "Europe/Berlin" };
const at = (iso: string) => Date.parse(iso);

describe("groupFilter", () => {
  it("values keep their type, an empty group is empty", () => {
    const path = [
      { field: "paid", value: false },
      { field: "rate", value: "9.50" },
      { field: "address.city", value: null },
    ];
    expect(groupFilter(path)).toEqual({
      $and: [{ paid: false }, { rate: "9.50" }, { "address.city": { $exists: false } }],
    });
    expect(groupFilter([])).toBeUndefined();
  });

  it("a week by the first day of the table; an hour that comes twice is both", () => {
    const week = { field: "at", period: "week" as const, value: "2026-03-29" };
    expect(groupFilter([week], { ...berlin, weekStart: 7 })).toEqual({
      at: { $gte: at("2026-03-29T00:00:00+01:00"), $lt: at("2026-04-05T00:00:00+02:00") },
    });
    const hour = { field: "at", period: "hour" as const, value: "2026-10-25T02:00" };
    expect(groupFilter([hour], berlin)).toEqual({
      at: { $gte: at("2026-10-25T00:00:00Z"), $lt: at("2026-10-25T02:00:00Z") },
    });
  });

  it("periods that follow each other are one range", () => {
    const by = { field: "at", period: "month" as const };
    const values = ["2026-04-01", "2026-01-01", "2026-02-01", null];
    expect(groupsFilter(by, values, berlin)).toMatchObject({
      $or: [
        { at: { $gte: at("2025-12-31T23:00:00Z"), $lt: at("2026-02-28T23:00:00Z") } },
        { at: { $gte: at("2026-03-31T22:00:00Z"), $lt: at("2026-04-30T22:00:00Z") } },
        { $or: [{ at: { $exists: false } }, {}, {}] },
      ],
    });
  });

  it("the key of a path tells values of another type apart", () => {
    const key = (value: unknown) => groupKey([{ field: "a", value }]);
    expect(key(1)).not.toBe(key("1"));
    expect(key(null)).toBe(key(undefined));
    expect(key(null)).not.toBe(key("null"));
  });
});
