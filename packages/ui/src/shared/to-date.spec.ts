import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { toDate } from "./to-date";

describe("toDate", () => {
  it("reads a Date, epoch ms and a text with a time as an instant", () => {
    const at = Date.UTC(2026, 2, 5, 23, 30);
    expect(toDate(new Date(at))).toEqual({ date: new Date(at), dateOnly: false });
    expect(toDate(at)).toEqual({ date: new Date(at), dateOnly: false });
    expect(toDate("2026-03-05T23:30:00.000Z")).toEqual({ date: new Date(at), dateOnly: false });
  });

  // WHY: only a table cell read the epoch (`0`, an unset numeric timestamp) as no date — a form's
  // date input showed it as 1 January 1970 — and the cell also blanked the calendar date
  // `1970-01-01`, a real day. The epoch instant is no date in both; the day is one.
  it("the epoch instant is no date; the calendar date 1970-01-01 is one", () => {
    for (const v of [0, new Date(0), "1970-01-01T00:00:00.000Z"]) expect(toDate(v)).toBeUndefined();
    expect(toDate("1970-01-01")).toEqual({ date: new Date(0), dateOnly: true });
    expect(toDate(1)?.date.getTime()).toBe(1);
  });

  // WHY: `Date.UTC` rolled an impossible day over into another valid one (`2026-13-01` read as
  // 2027-01-01, `31/12/2026` as a day of 2028) and read a year below 100 as 19xx.
  it("an impossible date-only day is no date; a year below 100 is that year", () => {
    for (const v of [
      "2026-13-01",
      "2026-00-10",
      "2026-02-30",
      "2026-04-31",
      "31/12/2026",
      "00/00/2026",
      "02/30/2026",
      "32-01-2026",
      "29-02-2026",
      "31 February 2026",
    ]) {
      expect(toDate(v), v).toBeUndefined();
    }
    const day = (v: string) => {
      const read = toDate(v);
      const d = read?.date;
      return d && read.dateOnly ? [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()] : read;
    };
    expect(day("2028-02-29")).toEqual([2028, 2, 29]);
    expect(day("0050-01-01")).toEqual([50, 1, 1]);
    expect(day("01/02/0099")).toEqual([99, 1, 2]);
    expect(day("5 October 0050")).toEqual([50, 10, 5]);
  });

  it("empty, invalid and non-date values are no date", () => {
    for (const v of [null, undefined, "", "junk", Number.NaN, new Date(Number.NaN), {}, true]) {
      expect(toDate(v)).toBeUndefined();
    }
    expect(toDate("5 Foo 2026")).toBeUndefined();
  });
});

// WHY: `YYYY-MM-DD` read as UTC midnight was shown on a clock west of UTC as the day before;
// `DD-MM-YYYY` was read month first. A calendar date is the same day in every zone.
describe.each(["America/New_York", "Asia/Tokyo"])("toDate — date-only text, TZ=%s", (zone) => {
  beforeAll(() => vi.stubEnv("TZ", zone));
  afterAll(() => vi.unstubAllEnvs());

  it("each `string.date` shape is midnight UTC of its day, marked date-only", () => {
    const day = new Date(Date.UTC(2026, 9, 5));
    for (const v of ["2026-10-05", "10/05/2026", "05-10-2026", "5 October 2026"]) {
      expect(toDate(v)).toEqual({ date: day, dateOnly: true });
    }
    // a text with a time is not date-only
    expect(toDate("2026-10-05T14:30")?.dateOnly).toBe(false);
  });
});
