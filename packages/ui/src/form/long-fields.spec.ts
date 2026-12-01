import { serializeAnnotatedType } from "@atscript/typescript/utils";
import { describe, expect, it } from "vitest";
import { LedgerEntry } from "../__tests__/fixtures/long-fields.as";
import { createTableDef } from "../table/create-table-def";
import type { MetaResponse } from "../table/types";
import { createFormDef } from "./create-form-def";
import { formatDecimalForDisplay } from "./decimal-format";
import { buildFormDiff } from "./diff";
import { emptiedValue } from "./optional-mode";
import { createFormData } from "./path-utils";
import { getFormValidator } from "./validate";

// `long` (atscript 0.2.31) is a 64-bit integer held as exact text. Beyond 2^53
// (9007199254740992) a JS number cannot hold it: every path keeps the text.
const BIG = "9223372036854775807";
const ODD = "9007199254740993"; // 2^53 + 1 — `Number(ODD)` is 9007199254740992

describe("long fields in a form", () => {
  const def = createFormDef(LedgerEntry);
  const field = (path: string) => def.fields.find((f) => f.path === path)!;

  // WHY: the number inputs commit JS numbers; a long renders the text input.
  it("renders as a text input (a unit too)", () => {
    expect(field("seq").type).toBe("text");
    expect(field("amount").type).toBe("text");
    expect(field("count").type).toBe("text");
  });

  // WHY: a static default must not go through JSON.parse (it rounds a long, drops a decimal's zeros).
  it("keeps a static default's text exactly — long beyond 2^53 and a decimal's trailing zero", () => {
    expect(createFormData(LedgerEntry).value).toMatchObject({ seq: ODD, rate: "12.50" });
  });

  // WHY: "" is no long — an emptied long is null on an edit form, unset on a create form.
  it("empties to null (edit) / undefined (create), never an empty string", () => {
    expect(emptiedValue(field("amount"), { mode: "business", edit: true })).toBeNull();
    expect(emptiedValue(field("amount"), { mode: "business", edit: false })).toBeUndefined();
    expect(emptiedValue(field("seq"), { mode: "business", edit: true })).toBeNull();
  });

  // WHY: the form validator checks canonical integer text (the server's strict long input).
  it("validates integer text: beyond 2^53 passes; a fraction, a number or an empty string fails", () => {
    const validate = getFormValidator(def);
    const base = { id: "1", seq: BIG, title: "t" };
    expect(validate({ data: base })).toEqual({});
    expect(validate({ data: { ...base, amount: null } })).toEqual({});
    for (const amount of ["1.5", "", 12, "007"]) {
      expect(Object.keys(validate({ data: { ...base, amount } })), String(amount)).toEqual([
        "amount",
      ]);
    }
  });

  // WHY: create + edit round trip — the patch carries the exact text, an emptied long clears to null.
  it("round-trips through the patch as text", () => {
    const edit = createFormDef(LedgerEntry, { mode: "edit" });
    const before = { id: BIG, seq: ODD, amount: BIG, title: "t" };
    const r = buildFormDiff(
      edit,
      { value: before },
      { value: { ...before, seq: "9007199254740995", amount: null } },
    );
    expect(r.patch).toEqual({ seq: "9007199254740995", amount: null });
  });
});

describe("long columns in a table", () => {
  const meta: MetaResponse = {
    searchable: false,
    vectorSearchable: false,
    searchIndexes: [],
    primaryKeys: ["id"],
    preferredId: [],
    crud: {},
    actions: [],
    relations: [],
    fields: Object.fromEntries(
      ["id", "seq", "amount", "rate", "count", "title"].map((k) => [
        k,
        { sortable: true, filterable: true },
      ]),
    ),
    type: serializeAnnotatedType(LedgerEntry),
  };
  const columns = createTableDef(meta).columns;
  const col = (path: string) => columns.find((c) => c.path === path)!;

  // WHY: a long is a numeric column (number display, number filter) that keeps its text kind.
  it("is a number column of value kind long", () => {
    expect([col("amount").type, col("amount").valueKind]).toEqual(["number", "long"]);
    expect([col("rate").type, col("rate").valueKind]).toEqual(["number", "decimal"]);
  });
});

describe("exact numeric display", () => {
  // WHY: currency amounts are painted by Intl from the text — through a JS number, 17 digits round.
  it("formats a currency amount from its text, exactly", () => {
    expect(
      formatDecimalForDisplay({
        value: "12345678901234567.89",
        currency: "USD",
        scale: 2,
        locale: "en-US",
      }),
    ).toBe("$12,345,678,901,234,567.89");
    expect(formatDecimalForDisplay({ value: BIG, locale: "en-US" })).toBe(BIG);
  });
});
