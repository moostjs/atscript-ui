import { describe, expect, it } from "vitest";
import { mockColumn } from "../__tests__/helpers";
import type { FilterCondition, FilterConditionType } from "../filters/filter-types";
import { rangesOfConditions } from "./chart-filter";
import {
  comparePeriods,
  dayText,
  lastMonths,
  monthText,
  periodText,
  type PeriodCompare,
} from "./period-before";

const column = mockColumn("soldAt", { filterable: true, type: "datetime", valueKind: "timestamp" });
const is = (type: FilterConditionType, ...value: FilterCondition["value"]): FilterCondition => ({
  type,
  value,
});
const eq = (value: string) => [is("eq", value)];

const ZONES = { berlin: "Europe/Berlin", west: "America/Los_Angeles", cairo: "Africa/Cairo" };
type Zone = keyof typeof ZONES;

/** The clock on the wall of the zone, with its distance from UTC where the hour comes twice. */
function wall(time: number, timeZone: string): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    dateStyle: "short",
    timeStyle: "short",
  }).format(time);
}

interface Case {
  now: string;
  compare?: PeriodCompare;
  zone?: Zone;
}

/** What is compared, as `from … until` (the end is the first moment that is not in it). */
function compared(conditions: FilterCondition[], { now, compare = "year", zone = "berlin" }: Case) {
  const timeZone = ZONES[zone];
  const clock = { timeZone, weekStart: 1, now: Date.parse(now) };
  const out = comparePeriods(rangesOfConditions(column, conditions, clock), compare, clock);
  const say = (range = out.now) =>
    range && `${wall(range.start, timeZone)} … ${wall(range.end, timeZone)}`;
  return { ...out, said: [say(), out.before && say(out.before)] };
}

/** 9 October 2026, 14:40 and a half minute in Berlin. */
const NOW = "2026-10-09T12:40:30Z";

describe("the same days one year earlier", () => {
  const cases: [string, FilterCondition[], string, string][] = [
    [
      "a running year",
      eq("year"),
      "2026-01-01 00:00 … 2026-10-09 14:40",
      "2025-01-01 00:00 … 2025-10-09 14:40",
    ],
    [
      "a month that is over",
      eq("2026-03"),
      "2026-03-01 00:00 … 2026-04-01 00:00",
      "2025-03-01 00:00 … 2025-04-01 00:00",
    ],
    [
      "today",
      eq("today"),
      "2026-10-09 00:00 … 2026-10-09 14:40",
      "2025-10-09 00:00 … 2025-10-09 14:40",
    ],
    [
      "the last 30 days",
      [is("bw", "today-29", "today")],
      "2026-09-10 00:00 … 2026-10-09 14:40",
      "2025-09-10 00:00 … 2025-10-09 14:40",
    ],
    [
      "an open end",
      [is("gte", "2026-05-01")],
      "2026-05-01 00:00 … 2026-10-09 14:40",
      "2025-05-01 00:00 … 2025-10-09 14:40",
    ],
    [
      "hours of a day",
      [is("bw", "2026-10-05T10:00", "2026-10-05T13:59")],
      "2026-10-05 10:00 … 2026-10-05 14:00",
      "2025-10-05 10:00 … 2025-10-05 14:00",
    ],
  ];
  it.each(cases)("%s", (_, conditions, now, before) => {
    expect(compared(conditions, { now: NOW }).said).toEqual([now, before]);
  });

  it("29 February is the 28th: all of it, but at the same time for that day alone", () => {
    const now = "2028-02-29T09:00:00Z";
    expect(compared(eq("year"), { now }).said[1]).toBe("2027-01-01 00:00 … 2027-03-01 00:00");
    expect(compared(eq("today"), { now }).said[1]).toBe("2027-02-28 00:00 … 2027-02-28 10:00");
    // The 28th of a leap year is no last day: the 28th again.
    const day = [is("bw", "2028-02-20", "2028-02-28")];
    expect(compared(day, { now }).said[1]).toBe("2027-02-20 00:00 … 2027-03-01 00:00");
    expect(compared(eq("2028-02-29"), { now: "2028-06-01T10:00:00Z" }).said[1]).toBe(
      "2027-02-28 00:00 … 2027-03-01 00:00",
    );
  });

  it("a whole February has all of its days in a leap year", () => {
    const now = "2029-06-01T10:00:00Z";
    expect(compared(eq("2029-02"), { now }).said[1]).toBe("2028-02-01 00:00 … 2028-03-01 00:00");
    // Days that are no whole month are the same days.
    const days = [is("bw", "2029-02-15", "2029-02-28")];
    expect(compared(days, { now }).said[1]).toBe("2028-02-15 00:00 … 2028-02-29 00:00");
  });
});

describe("the period before", () => {
  const cases: [string, FilterCondition[], string][] = [
    [
      "a running month: the same days of the last one",
      eq("month"),
      "2026-09-01 00:00 … 2026-09-09 14:40",
    ],
    ["a month that is over", eq("month-1"), "2026-08-01 00:00 … 2026-09-01 00:00"],
    ["a running year", eq("year"), "2025-01-01 00:00 … 2025-10-09 14:40"],
    [
      "a quarter goes back by three months",
      [is("bw", "2026-04-01", "2026-06-30")],
      "2026-01-01 00:00 … 2026-04-01 00:00",
    ],
    ["today: yesterday until now", eq("today"), "2026-10-08 00:00 … 2026-10-08 14:40"],
    ["the last 30 days", [is("bw", "today-29", "today")], "2026-08-11 00:00 … 2026-09-09 14:40"],
    ["a running week", eq("week"), "2026-09-28 00:00 … 2026-10-02 14:40"],
    [
      "days that are no whole month",
      [is("bw", "2026-03-01", "2026-03-30")],
      "2026-01-30 00:00 … 2026-03-01 00:00",
    ],
    // 162 days with today.
    [
      "an open end: by the days until now",
      [is("gte", "2026-05-01")],
      "2025-11-20 00:00 … 2026-04-30 14:40",
    ],
    [
      "hours: those of the day before",
      [is("bw", "2026-10-05T10:00", "2026-10-05T13:59")],
      "2026-10-04 10:00 … 2026-10-04 14:00",
    ],
    [
      "hours of two days",
      [is("bw", "2026-10-05T22:00", "2026-10-07T21:59")],
      "2026-10-03 22:00 … 2026-10-05 22:00",
    ],
  ];
  it.each(cases)("%s", (_, conditions, before) => {
    expect(compared(conditions, { now: NOW, compare: "before" }).said[1]).toBe(before);
  });

  it("days that the month before does not have: all of it", () => {
    const at = (now: string) => compared(eq("month"), { now, compare: "before" }).said[1];
    expect(at("2026-03-28T09:00:00Z")).toBe("2026-02-01 00:00 … 2026-02-28 10:00");
    expect(at("2026-03-29T09:00:00Z")).toBe("2026-02-01 00:00 … 2026-03-01 00:00");
    expect(at("2026-03-31T09:00:00Z")).toBe("2026-02-01 00:00 … 2026-03-01 00:00");
  });
});

describe("a change of the clock", () => {
  const HOUR = 3_600_000;
  const length = (range?: { start: number; end: number }) => (range!.end - range!.start) / HOUR;

  it("Berlin, the change is in one of the two periods: the same hours on the wall", () => {
    // Summer time began on 29 March 2026 and 30 March 2025, and ended on 25 and 26 October.
    const spring = compared(eq("today"), { now: "2026-03-29T10:00:00Z" });
    expect(spring.said).toEqual([
      "2026-03-29 00:00 … 2026-03-29 12:00",
      "2025-03-29 00:00 … 2025-03-29 12:00",
    ]);
    expect([length(spring.now), length(spring.before)]).toEqual([11, 12]);
    const autumn = compared(eq("today"), { now: "2026-10-26T11:00:00Z", compare: "before" });
    expect(autumn.said[1]).toBe("2026-10-25 00:00 … 2026-10-25 12:00");
    expect([length(autumn.now), length(autumn.before)]).toEqual([12, 13]);
    // The month before the change is in winter, its end in summer time.
    expect(compared(eq("month"), { now: "2026-04-05T10:00:00Z", compare: "before" }).said[1]).toBe(
      "2026-03-01 00:00 … 2026-03-05 12:00",
    );
  });

  it("Berlin, a time that a day does not have, or twice", () => {
    // 2:30 on 30 March 2026; a year before the clock went from 2:00 to 3:00.
    const missing = compared(eq("today"), { now: "2026-03-30T00:30:00Z" });
    expect(missing.said[1]).toBe("2025-03-30 00:00 … 2025-03-30 03:30");
    expect(length(missing.before)).toBe(2.5);
    // The second 2:30 of 25 October 2026.
    const twice = compared(eq("today"), { now: "2026-10-25T01:30:00Z" });
    expect(twice.said).toEqual([
      "2026-10-25 00:00 … 2026-10-25 02:30",
      "2025-10-25 00:00 … 2025-10-25 02:30",
    ]);
    expect(length(twice.now)).toBe(3.5);
  });

  it("west of UTC: the days of the table, not those of UTC", () => {
    // Still 9 October there; the clock went to summer time on 8 March 2026 and 9 March 2025.
    const now = "2026-10-10T04:40:00Z";
    const zone = "west";
    expect(compared(eq("month"), { now, zone }).said).toEqual([
      "2026-10-01 00:00 … 2026-10-09 21:40",
      "2025-10-01 00:00 … 2025-10-09 21:40",
    ]);
    const march = [is("bw", "2026-03-08", "2026-03-08")];
    const before = compared(march, { now, zone, compare: "before" });
    expect(before.said[1]).toBe("2026-03-07 00:00 … 2026-03-08 00:00");
    expect([length(before.now), length(before.before)]).toEqual([23, 24]);
  });

  it("a day that begins at one o'clock is a whole day", () => {
    // In Cairo the 24th of April 2026 and the 25th of April 2025 had no 0:00.
    const now = "2026-10-09T12:40:00Z";
    const day = compared(eq("2026-04-23"), { now, zone: "cairo" });
    expect(day.said).toEqual([
      "2026-04-23 00:00 … 2026-04-24 01:00",
      "2025-04-23 00:00 … 2025-04-24 00:00",
    ]);
  });
});

describe("nothing to compare with", () => {
  const why = (conditions: FilterCondition[], compare: PeriodCompare = "year") => {
    const { now, before, why } = compared(conditions, { now: NOW, compare });
    return [why, !!now, !!before];
  };
  it("says why", () => {
    expect(why([])).toEqual(["all", false, false]);
    expect(why([is("lte", "2026-05-01")])).toEqual(["open", false, false]);
    expect(why([...eq("2026-01"), ...eq("2026-03")])).toEqual(["several", false, false]);
    expect(why([is("null")])).toEqual(["unclear", false, false]);
    expect(why(eq("2026-12"))).toEqual(["ahead", true, false]);
    expect(why([is("gte", "2027-01-01")])).toEqual(["ahead", false, false]);
  });
  it("months that follow each other are one period", () => {
    const { said } = compared([...eq("2026-01"), ...eq("2026-02")], { now: NOW });
    expect(said[1]).toBe("2025-01-01 00:00 … 2025-03-01 00:00");
  });
  it("`false` asks for none, and a running period ends now as well", () => {
    expect(why([], false)).toEqual(["all", false, false]);
    const { now, isRunning, before, said } = compared(eq("year"), { now: NOW, compare: false });
    expect([!!now, isRunning, before]).toEqual([true, true, undefined]);
    expect(said[0]).toBe("2026-01-01 00:00 … 2026-10-09 14:40");
  });
});

describe("a period in words", () => {
  const text = (
    conditions: FilterCondition[],
    compare: PeriodCompare = "year",
    locale = "en-GB",
  ) => {
    const clock = { timeZone: ZONES.berlin, weekStart: 1 };
    const { now, before, isRunning } = compared(conditions, { now: NOW, compare });
    return [now!, before!].map((range) =>
      // The runtimes differ in the space around the dash, and in "Sep".
      periodText(range, clock, locale, isRunning).replace(/\s/gu, " ").replace("Sept", "Sep"),
    );
  };
  it("as short as it can be", () => {
    expect(text([is("bw", "2025-01-01", "2025-12-31")])).toEqual(["2025", "2024"]);
    expect(text(eq("2026-03"))).toEqual(["March 2026", "March 2025"]);
    expect(text([is("bw", "2026-01-01", "2026-03-31")])).toEqual([
      "Jan – Mar 2026",
      "Jan – Mar 2025",
    ]);
    expect(text(eq("year"))).toEqual(["1 Jan – 9 Oct 2026", "1 Jan – 9 Oct 2025"]);
    expect(text(eq("today"), "before")).toEqual(["9 Oct 2026", "8 Oct 2026"]);
    expect(text(eq("month"), "before", "de")).toEqual(["1.–9. Okt. 2026", "1.–9. Sep. 2026"]);
  });
  it("with its hours only when a user chose them", () => {
    const [now, before] = text([is("bw", "2026-10-05T10:00", "2026-10-05T13:59")], "before");
    expect(now).toMatch(/^5 Oct 2026,? 10:00 ?– ?14:00$/);
    expect(before).toMatch(/^4 Oct 2026,? 10:00 ?– ?14:00$/);
    expect(periodText({ start: -Infinity, end: 0 }, {})).toBe("");
  });
});

describe("the months of the line", () => {
  const months = (conditions: FilterCondition[], now = NOW, zone: Zone = "berlin") => {
    const clock = { timeZone: ZONES[zone], weekStart: 1, now: Date.parse(now) };
    const { labels, range } = lastMonths(12, clock, compared(conditions, { now, zone }).now)!;
    expect(labels).toHaveLength(12);
    const ends = [range.start, range.end].map((time) => wall(time, clock.timeZone));
    return [labels[0], labels.at(-1), ...ends];
  };
  const LAST = ["2025-10-01", "2026-09-01", "2025-10-01 00:00", "2026-10-01 00:00"];

  it("the last ones that are over, also for a running or a coming period", () => {
    for (const filter of [eq("year"), eq("month"), eq("2026-12"), [], eq("month-1")]) {
      expect(months(filter)).toEqual(LAST);
    }
  });
  it("until the last month of a period that ended before", () => {
    const march = ["2025-04-01", "2026-03-01", "2025-04-01 00:00", "2026-04-01 00:00"];
    expect(months(eq("2026-03"))).toEqual(march);
    expect(months([is("bw", "2026-02-10", "2026-03-15")])).toEqual(march);
  });
  it("by the clock of the table", () => {
    // Still September in Los Angeles.
    expect(months([], "2026-10-01T05:00:00Z", "west").slice(0, 2)).toEqual([
      "2025-09-01",
      "2026-08-01",
    ]);
  });
  it("in words", () => {
    expect(monthText("2025-10-01", "en-GB")).toBe("Oct 2025");
    expect(dayText(Date.parse("2026-10-09T22:30:00Z"), { timeZone: ZONES.berlin }, "en-GB")).toBe(
      "10 Oct 2026",
    );
  });
});
