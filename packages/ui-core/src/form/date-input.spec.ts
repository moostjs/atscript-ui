import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { createDateInput } from "./date-input";
import { TextDateKinds } from "../__tests__/fixtures/text-dates.as";

describe("createDateInput — date kind", () => {
  it("inputType is 'date'", () => {
    const r = createDateInput({ modelValue: () => null, kind: "date", onCommit: () => {} });
    expect(r.inputType).toBe("date");
  });

  it("displayValue formats epoch-ms as YYYY-MM-DD (local TZ)", () => {
    // 2024-01-15 12:00 UTC — local TZ may vary, but the date portion should
    // reflect the local-TZ rendering. Build via Date constructor for parity
    // with the implementation.
    const sample = new Date(2024, 0, 15, 12, 0, 0).getTime();
    const r = createDateInput({ modelValue: () => sample, kind: "date", onCommit: () => {} });
    expect(r.displayValue.value).toBe("2024-01-15");
  });

  // WHY: Chromium fires `change` for every digit of a year being typed (0002, 0020, 0202, 2024);
  // "202-05-05" written back is no value for the input and cleared the date.
  it.each(["0002-05-05", "0020-05-05", "0202-05-05", "2024-05-05"])(
    "a year being typed keeps its value: %s",
    (day) => {
      for (const [kind, raw] of [
        ["date", day],
        ["datetime", `${day}T10:30`],
      ] as const) {
        const live = ref<number | string | null>(new Date(2023, 4, 5, 10, 30).getTime());
        const r = createDateInput({
          modelValue: () => live.value,
          kind,
          onCommit: (v) => (live.value = v),
        });
        r.setFromInput(raw);
        expect(r.displayValue.value).toBe(raw);
        expect(typeof live.value).toBe("number");
      }
    },
  );

  it("blanks for null / undefined / empty", () => {
    const live = ref<number | string | null | undefined>(null);
    const r = createDateInput({ modelValue: () => live.value, kind: "date", onCommit: () => {} });
    expect(r.displayValue.value).toBe("");
    live.value = undefined;
    expect(r.displayValue.value).toBe("");
    live.value = "";
    expect(r.displayValue.value).toBe("");
  });

  // WHY: only a table cell read the epoch (0, an unset numeric timestamp) as no date; a form's
  // date input showed 1970-01-01 (`toDate`'s rule now). The calendar date 1970-01-01 is a day.
  it("blanks for the epoch 0; shows the calendar date 1970-01-01", () => {
    const live = ref<number | string>(0);
    for (const kind of ["date", "datetime", "time"] as const) {
      expect(
        createDateInput({ modelValue: () => live.value, kind, onCommit: () => {} }).displayValue
          .value,
      ).toBe("");
    }
    live.value = "1970-01-01";
    expect(
      createDateInput({ modelValue: () => live.value, kind: "date", onCommit: () => {} })
        .displayValue.value,
    ).toBe("1970-01-01");
  });

  it("setFromInput commits epoch-ms when previous value was numeric", () => {
    const commits: (number | string | null)[] = [];
    const r = createDateInput({
      modelValue: () => 0,
      kind: "date",
      onCommit: (v) => commits.push(v),
    });
    r.setFromInput("2024-06-15");
    expect(typeof commits[0]).toBe("number");
    // local-tz parsing — parsing back yields the same date string
    const back = new Date(commits[0] as number);
    const y = back.getFullYear();
    const m = String(back.getMonth() + 1).padStart(2, "0");
    const d = String(back.getDate()).padStart(2, "0");
    expect(`${y}-${m}-${d}`).toBe("2024-06-15");
  });

  it("setFromInput commits string when previous was string", () => {
    const commits: (number | string | null)[] = [];
    const r = createDateInput({
      modelValue: () => "2020-01-01",
      kind: "date",
      onCommit: (v) => commits.push(v),
    });
    r.setFromInput("2024-06-15");
    expect(commits).toEqual(["2024-06-15"]);
  });

  it("setFromInput commits null on empty input", () => {
    const commits: (number | string | null)[] = [];
    const r = createDateInput({
      modelValue: () => Date.now(),
      kind: "date",
      onCommit: (v) => commits.push(v),
    });
    r.setFromInput("");
    expect(commits).toEqual([null]);
  });
});

describe("createDateInput — datetime kind", () => {
  it("inputType is 'datetime-local'", () => {
    const r = createDateInput({ modelValue: () => null, kind: "datetime", onCommit: () => {} });
    expect(r.inputType).toBe("datetime-local");
  });

  it("displayValue formats local epoch-ms as YYYY-MM-DDTHH:mm", () => {
    const sample = new Date(2024, 5, 1, 9, 30, 0).getTime();
    const r = createDateInput({ modelValue: () => sample, kind: "datetime", onCommit: () => {} });
    expect(r.displayValue.value).toBe("2024-06-01T09:30");
  });
});

describe("createDateInput — time kind", () => {
  it("inputType is 'time'", () => {
    const r = createDateInput({ modelValue: () => null, kind: "time", onCommit: () => {} });
    expect(r.inputType).toBe("time");
  });

  it("passes HH:mm strings through unchanged", () => {
    const r = createDateInput({ modelValue: () => "09:30", kind: "time", onCommit: () => {} });
    expect(r.displayValue.value).toBe("09:30");
  });

  it("truncates HH:mm:ss to HH:mm", () => {
    const r = createDateInput({ modelValue: () => "09:30:45", kind: "time", onCommit: () => {} });
    expect(r.displayValue.value).toBe("09:30");
  });

  it("setFromInput commits the raw HH:mm string", () => {
    const commits: (number | string | null)[] = [];
    const r = createDateInput({
      modelValue: () => null,
      kind: "time",
      onCommit: (v) => commits.push(v),
    });
    r.setFromInput("14:45");
    expect(commits).toEqual(["14:45"]);
    r.setFromInput("");
    expect(commits).toEqual(["14:45", null]);
  });
});

// WHY: a date-only value (`2026-10-05`) was read as UTC midnight and shown on the local clock —
// west of UTC the input showed the day before, and a picked day stored as epoch ms came back
// as the day before. A calendar date is the same day in every zone.
describe.each(["America/New_York", "Asia/Tokyo"])(
  "createDateInput — date-only values, TZ=%s",
  (zone) => {
    beforeAll(() => vi.stubEnv("TZ", zone));
    afterAll(() => vi.unstubAllEnvs());

    const display = (v: unknown, kind: "date" | "datetime" = "date") =>
      createDateInput({ modelValue: () => v as never, kind, onCommit: () => {} }).displayValue
        .value;

    it("shows the calendar day of each `string.date` shape", () => {
      for (const v of ["2026-10-05", "10/05/2026", "05-10-2026", "5 October 2026"]) {
        expect(display(v)).toBe("2026-10-05");
      }
      expect(display("2026-10-05", "datetime")).toBe("2026-10-05T00:00");
    });

    it("a picked day round-trips through text and epoch storage", () => {
      for (const previous of ["2020-01-01", 1]) {
        const commits: (number | string | null)[] = [];
        createDateInput({
          modelValue: () => previous,
          kind: "date",
          onCommit: (v) => commits.push(v),
        }).setFromInput("2026-10-05");
        expect(typeof commits[0]).toBe(typeof previous);
        expect(display(commits[0])).toBe("2026-10-05");
      }
    });

    it("a value with a time is shown on the local clock", () => {
      const day = zone === "Asia/Tokyo" ? "2026-10-06" : "2026-10-05";
      expect(display(Date.UTC(2026, 9, 5, 23, 30))).toBe(day);
      expect(display("2026-10-05T23:30:00Z")).toBe(day);
    });
  },
);

// WHY: the commit format followed the input, not the stored type — a `string.isoDate` under a
// date input committed `YYYY-MM-DD` and a datetime input's zone-less text, both refused by its
// pattern; an unset `string.date | null` committed epoch milliseconds into a text field.
describe.each(["America/New_York", "Asia/Tokyo"])(
  "createDateInput — text storage commits its stored type's format (since 0.1.211), TZ=%s",
  (zone) => {
    beforeAll(() => vi.stubEnv("TZ", zone));
    afterAll(() => vi.unstubAllEnvs());

    const commit = (field: keyof TextDateKinds, kind: "date" | "datetime", raw: string) => {
      const prop = TextDateKinds.type.props.get(field)!;
      const commits: unknown[] = [];
      createDateInput({
        modelValue: () => undefined,
        kind,
        prop,
        onCommit: (v) => commits.push(v),
      }).setFromInput(raw);
      expect(prop.validator().validate(commits[0], true)).toBe(true);
      return commits[0];
    };

    it("a string.isoDate commits an ISO instant under any input, a T | null of one too", () => {
      expect(commit("dayOfIso", "date", "2026-12-04")).toBe(new Date(2026, 11, 4).toISOString());
      const at = new Date(2026, 11, 4, 9, 30).toISOString();
      expect(commit("nullableIso", "datetime", "2026-12-04T09:30")).toBe(at);
    });

    it("a string.date or string.day commits the day under any input, a T | null of one too", () => {
      // near midnight: the local day, never the UTC one
      for (const field of ["momentOfDay", "momentOfRealDay"] as const) {
        expect(commit(field, "datetime", "2026-12-04T00:30")).toBe("2026-12-04");
        expect(commit(field, "datetime", "2026-12-04T23:30")).toBe("2026-12-04");
      }
      expect(commit("nullableDay", "date", "2026-12-04")).toBe("2026-12-04");
      expect(commit("nullableRealDay", "date", "2026-12-04")).toBe("2026-12-04");
    });

    it("a plain string keeps the input's own text", () => {
      expect(commit("plain", "datetime", "2026-12-04T09:30")).toBe("2026-12-04T09:30");
    });
  },
);

// Apia went over the date line at the end of 29 December 2011: its clock has no 30th.
describe.each(["Pacific/Auckland", "America/Los_Angeles", "UTC", "Pacific/Apia"])(
  "createDateInput — a string.day is the same day, TZ=%s",
  (zone) => {
    beforeAll(() => vi.stubEnv("TZ", zone));
    afterAll(() => vi.unstubAllEnvs());

    it.each([
      "2026-04-04",
      "2026-04-05",
      "2026-04-06",
      "2026-09-26",
      "2026-09-27",
      "2026-09-28",
      "2026-03-07",
      "2026-03-08",
      "2026-03-09",
      "2026-10-31",
      "2026-11-01",
      "2026-11-02",
      "2026-01-01",
      "2026-12-31",
      "2028-02-29",
      "2011-12-30",
      "0026-12-31",
    ])("%s", (day) => {
      const live = ref<number | string | null | undefined>(undefined);
      const input = createDateInput({
        modelValue: () => live.value,
        kind: "date",
        prop: TextDateKinds.type.props.get("nullableRealDay")!,
        onCommit: (value) => (live.value = value),
      });
      input.setFromInput(day);
      expect([live.value, input.displayValue.value]).toEqual([day, day]);
    });
  },
);
