import { ClientError } from "@atscript/db-client";
import { serializeMetaType } from "@atscript/db/meta";
import type { TAtscriptAnnotatedType, TError } from "@atscript/typescript/utils";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { mockIntlDigits } from "../__tests__/other-intl";
import { AmtCopies, AmtInvoice, AmtPayment, AmtSale } from "../__tests__/fixtures/amounts.as";
import { deserializeServedType } from "../i18n/model-texts";
import { createTableDef } from "../table/create-table-def";
import type { MetaResponse } from "../table/types";
import { extractFieldLiteralOptions } from "../value-help/extract-literals";
import {
  amountErrors,
  fieldAmount,
  isTypedAmount,
  toMainUnit,
  toSmallestUnit,
  typedAmount,
  visitRefAmounts,
} from "./amount";
import { createFormDef } from "./create-form-def";
import { validatorErrorsToMap } from "./error-utils";
import { extractMeasurement, resolveMeasurement } from "./measurement";
import { buildFormDiff } from "./diff";
import { buildFormRebase } from "./rebase";
import type { FormArrayFieldDef, FormDef, FormUnionFieldDef } from "./types";
import { createFieldValidator, getFormValidator } from "./validate";

afterEach(() => vi.restoreAllMocks());

const payment = createFormDef(AmtPayment as TAtscriptAnnotatedType);
const invoice = createFormDef(AmtInvoice as TAtscriptAnnotatedType);
const at = (def: FormDef, path: string) => def.fields.find((f) => f.path === path)!;

describe("the point moves in the text", () => {
  it.each([
    [1999, 2, "19.99"],
    [5, 2, "0.05"],
    [-5, 2, "-0.05"],
    [0, 2, "0.00"],
    [1999, 0, "1999"],
    [1999, 3, "1.999"],
    ["9223372036854775807", 8, "92233720368.54775807"],
    // an average of the database
    [1999.5, 2, "19.995"],
    ["-0.5", 2, "-0.005"],
  ])("stored %s with %i digits is %s", (stored, digits, main) => {
    expect(toMainUnit(stored, digits)).toBe(main);
  });

  it.each([
    ["19.99", 2, "1999"],
    ["19.9", 2, "1990"],
    ["20", 2, "2000"],
    ["-0.05", 2, "-5"],
    ["-0", 2, "0"],
    ["0.10", 1, "1"],
    ["007", 0, "7"],
    ["92233720368.54775807", 8, "9223372036854775807"],
    // a component of the app's own may write a number
    [19.99, 2, "1999"],
  ])("typed %s with %i digits is stored %s", (main, digits, stored) => {
    expect(toSmallestUnit(main, digits)).toBe(stored);
  });

  it("digits past the smallest unit: refused, or cut and never rounded", () => {
    expect(toSmallestUnit("19.999", 2)).toBeUndefined();
    expect(toSmallestUnit("19.999", 2, { cut: true })).toBe("1999");
    expect(toSmallestUnit("19.990", 2)).toBe("1999");
    expect(toSmallestUnit("1.5", 0)).toBeUndefined();
  });

  it("what is no number is none", () => {
    for (const value of ["", "abc", "1e3", null, undefined, Number.NaN, 1e21]) {
      expect(toMainUnit(value, 2), String(value)).toBeUndefined();
      expect(toSmallestUnit(value, 2), String(value)).toBeUndefined();
    }
  });
});

describe("which fields hold one", () => {
  it.each([
    ["compiled", AmtPayment as TAtscriptAnnotatedType],
    ["served", deserializeServedType(serializeMetaType(AmtPayment))],
  ])("%s: an amount is edited as a decimal, with the digits of the model", (_, type) => {
    const def = createFormDef(type);
    const info = (path: string) => {
      const { prop, type: kind } = at(def, path);
      return [kind, extractMeasurement(prop).minorDigits, extractMeasurement(prop).currencyCode];
    };
    expect(info("fee")).toEqual(["decimal", 2, "EUR"]);
    expect(info("yen")).toEqual(["decimal", 0, "JPY"]);
    expect(info("coins")).toEqual(["decimal", 8, "BTC"]);
    expect(info("miles")).toEqual(["decimal", 0, "MILES"]);
    expect(extractMeasurement(at(def, "price").prop)).toMatchObject({ currencyCode: "EUR" });
    expect(extractMeasurement(at(def, "price").prop).minor).toBeUndefined();
  });

  // WHY: the annotation is at the list or the union, whose items were edited as bare cents.
  it("a list's items and the value of a nullable amount take it from around them", () => {
    const item = (at(payment, "parts") as FormArrayFieldDef).itemField;
    const [value, empty] = (at(payment, "tip") as FormUnionFieldDef).unionVariants;
    for (const field of [item, value!.itemField!]) {
      expect(field.type).toBe("decimal");
      expect(isTypedAmount(field)).toBe(true);
      expect(fieldAmount(field)).toMatchObject({ currencyCode: "EUR", minorDigits: 2 });
    }
    expect(isTypedAmount(empty!.itemField!)).toBe(false);
    expect(isTypedAmount(at(payment, "parts"))).toBe(false);
    // its input is that of the union
    expect(isTypedAmount(at(payment, "tip"))).toBe(true);
  });

  it("a reference to an amount keeps it, in a list and with null too", () => {
    for (const [path, prop] of (AmtCopies as unknown as TAtscriptAnnotatedType).type.kind ===
    "object"
      ? (AmtCopies as any).type.props
      : []) {
      expect(extractMeasurement(prop), path).toMatchObject({ minor: true, minorDigits: 2 });
    }
  });

  it("the choices of a fixed list are named in the main unit, and stay the stored numbers", () => {
    expect(extractFieldLiteralOptions(at(payment, "plan").prop)).toEqual([
      { key: "500", label: "5.00", value: 500 },
      { key: "1000", label: "10.00", value: 1000 },
    ]);
    expect(isTypedAmount(at(payment, "plan"))).toBe(false);
  });

  it("a column has the same reading", () => {
    const meta = {
      primaryKeys: ["id"],
      relations: [],
      searchIndexes: [],
      fields: { fee: { sortable: true, filterable: true }, tip: {}, parts: {}, price: {} },
      type: serializeMetaType(AmtPayment),
    } as unknown as MetaResponse;
    const columns = createTableDef(meta).columns;
    expect(columns.map((c) => [c.path, c.type, c.minor, c.minorDigits, c.currencyCode])).toEqual([
      ["fee", "number", true, 2, "EUR"],
      ["tip", "number", true, 2, "EUR"],
      ["parts", "array", true, 2, "EUR"],
      ["price", "number", undefined, undefined, "EUR"],
    ]);
  });
});

describe("a typed amount as it is stored", () => {
  const typed = (def: FormDef, path: string, text: unknown, digits: number) =>
    typedAmount(at(def, path), text, digits);

  it("a number for an integer, exact text for a long", () => {
    expect(typed(payment, "fee", "19.99", 2)).toBe(1999);
    expect(typed(payment, "coins", "0.00000001", 8)).toBe("1");
    expect(typed(payment, "coins", "92233720368.54775807", 8)).toBe("9223372036854775807");
  });

  // WHY: a number past 2^53 loses its last digits: another amount than the typed one.
  it("one that does not fit stays text, which every rule refuses as too large", () => {
    const fee = typed(payment, "fee", "99999999999999999.99", 2);
    expect(fee).toBe("9999999999999999999");
    const errors = getFormValidator(payment)({
      data: { id: 1, tip: null, fee, coins: typed(payment, "coins", "99999999999999", 8) },
    });
    expect(errors).toEqual({
      fee: "This amount is too large",
      coins: "This amount is too large",
    });
  });
});

describe("digits come from our table", () => {
  const digitsOf = (code: string) =>
    resolveMeasurement({ currencyRefField: "currency", minor: true }, "total", () => code, "en")
      .minorDigits;

  // WHY: Chrome says 0 digits for HUF and IQD, Safari 2 and 3: the same row would differ by 100.
  it("whatever Intl says", () => {
    mockIntlDigits(7);
    expect(["HUF", "IQD", "EUR", "JPY", "KWD"].map(digitsOf)).toEqual([2, 3, 2, 0, 3]);
  });

  it("an unknown or missing currency has none, unless the model says them", () => {
    expect(digitsOf("BTC")).toBeUndefined();
    expect(digitsOf("")).toBeUndefined();
    const info = { currencyRefField: "currency", minor: true, minorDigits: 8 } as const;
    expect(resolveMeasurement(info, "total", () => undefined).minorDigits).toBe(8);
  });
});

describe("messages say the main unit", () => {
  const validate = getFormValidator(payment);
  const good = { id: 1, tip: null, fee: 1999 };

  it("a limit of the model, in the language of the form", () => {
    expect(validate({ data: { ...good, fee: 50 }, locale: "en-US" })).toEqual({
      fee: "Expected minimum €1.00, got €0.50",
    });
    expect(validate({ data: { ...good, fee: 50 }, locale: "de-DE" }).fee).toBe(
      "Expected minimum 1,00\u00a0€, got 0,50\u00a0€",
    );
  });

  it("in the country of the user, as in the input beside it", () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", { languages: ["de-CH"] });
    const said = validate({ data: { ...good, fee: 50 }, locale: "de" }).fee;
    vi.unstubAllGlobals();
    expect(said).toBe("Expected minimum EUR\u00a01.00, got EUR\u00a00.50");
    expect(validate({ data: { ...good, fee: 50 }, locale: "de" }).fee).toContain("1,00\u00a0€");
  });

  it("the translator gets the numbers as the user sees them; the app's own text stays", () => {
    const t = (id: string, params?: Record<string, unknown>) =>
      id === "MIN" ? `Mindestens ${String(params!.min)}` : id;
    expect(validate({ data: { ...good, fee: 50, yen: 6000 }, t, locale: "en-US" })).toEqual({
      fee: "Mindestens €1.00",
      yen: "At most 5000 yen",
    });
  });

  it("the size of the column", () => {
    const { small } = validate({ data: { ...good, small: 2147483648 }, locale: "en-US" });
    expect(small).toContain("€21,474,836.47");
  });

  it("with the currency of its row; without one, as it is stored", () => {
    const lines = [{ currency: "KWD", amount: 1.5 }];
    const rows = getFormValidator(invoice)({
      data: { id: 1, currency: "JPY", total: 99, lines },
      locale: "en-US",
    });
    expect(rows.total).toBe("Expected minimum ¥100, got ¥99");
    expect(rows["lines.0.amount"]).toBe(
      "Expected integer, got KWD 0.0015".replace(" 0", "\u00a00"),
    );
    const data = { id: 1, total: 99, lines: [] };
    expect(getFormValidator(invoice)({ data }).total).toBe("Expected minimum 100, got 99");
  });

  it("those of a server, by their code", () => {
    const errors = [
      {
        path: "fee",
        message: "Expected minimum 100, got 50",
        code: "MIN",
        params: { min: 100, actual: 50 },
      },
      { path: "fee", message: "second" },
      {
        path: "id",
        message: "Expected minimum 1, got 0",
        code: "MIN",
        params: { min: 1, actual: 0 },
      },
      { path: "", message: "No" },
    ];
    const data = { ...good, fee: 50 };
    const said = amountErrors(errors, { type: payment.type, data, locale: "en-US" });
    expect(validatorErrorsToMap(said)).toEqual({
      fee: "Expected minimum €1.00, got €0.50",
      id: "Expected minimum 1, got 0",
      __form: "No",
    });
    const t = (id: string) => (id === "MIN" ? "zu wenig" : id);
    expect(amountErrors(errors, { type: payment.type, data, t })[0]!.message).toBe("zu wenig");
  });

  // WHY: with the entries of the client, whose `details` are `unknown[]`, this did not type-check.
  it("the errors of a `ClientError` go in and come out as they are typed", () => {
    const { errors } = new ClientError(400, {
      message: "Refused",
      statusCode: 400,
      errors: [
        {
          path: "fee",
          message: "Low",
          code: "MIN",
          params: { min: 100, actual: 50 },
          details: [1],
        },
      ],
    });
    const said = amountErrors(errors, { type: payment.type, data: { fee: 50 }, locale: "en-US" });
    expectTypeOf(said).toEqualTypeOf<ClientError["errors"]>();
    expect(said).toMatchObject([{ path: "fee", details: [1] }]);
    expect(validatorErrorsToMap(said)).toEqual({ fee: "Expected minimum €1.00, got €0.50" });
    expect(validatorErrorsToMap(errors)).toEqual({ fee: "Low" });
    // the validator's own keep their type too
    expectTypeOf(amountErrors([] as TError[], { type: payment.type, data: {} })).toEqualTypeOf<
      TError[]
    >();
  });

  it("a field on its own says it with `reword`", () => {
    const check = createFieldValidator(at(payment, "fee").prop, {
      reword: (error) => ({ ...error, code: undefined, message: "In euros" }),
    });
    expect(check(50)).toBe("In euros");
    expect(check(500)).toBe(true);
  });
});

describe("amounts whose digits follow a currency", () => {
  const data = {
    value: {
      currency: "EUR",
      total: 1999,
      paid: "5",
      exact: "1",
      shares: [1, 2],
      booked: 7,
      shipping: { currency: "JPY", cost: 3 },
      lines: [{ currency: "KWD", amount: 4 }, { amount: 5 }],
    },
  };
  const found = (opts?: { lists?: boolean }) => {
    const list: unknown[] = [];
    visitRefAmounts(invoice, data, (a) => list.push([a.path, a.value, a.digits]), opts);
    return list;
  };

  // `exact` has digits of its own, `booked` is read-only: the form changes neither.
  it("are found wherever they are, each with the currency next to it", () => {
    expect(found()).toEqual([
      ["total", 1999, 2],
      ["paid", "5", 2],
      ["shares.0", 1, 2],
      ["shares.1", 2, 2],
      ["shipping.cost", 3, 0],
      ["lines.0.amount", 4, 3],
      ["lines.1.amount", 5, undefined],
    ]);
    expect(found({ lists: false })).toHaveLength(3);
  });

  it("a form without any is not walked", () => {
    const visit = vi.fn();
    visitRefAmounts(payment, { value: { fee: 1 } }, visit);
    expect(visit).not.toHaveBeenCalled();
  });
});

describe("changes and conflicts", () => {
  const edit = createFormDef(AmtInvoice as TAtscriptAnnotatedType, { mode: "edit" });
  const row = { id: 1, currency: "EUR", total: 1999, lines: [], version: 3 };
  const wrap = (value: Record<string, unknown>) => ({ value: { ...row, ...value } });
  const rebase = (
    mine: Record<string, unknown>,
    theirs: Record<string, unknown>,
    conflict: "ours" | "theirs" = "ours",
  ) => buildFormRebase(edit, wrap({}), wrap(mine), wrap({ version: 4, ...theirs }), { conflict });

  it("compare the stored numbers, and the version goes along", () => {
    expect(buildFormDiff(edit, wrap({}), wrap({ total: 1999 })).isDirty).toBe(false);
    expect(buildFormDiff(edit, wrap({}), wrap({ total: 2500 })).patch).toEqual({
      total: 2500,
      currency: "EUR",
      $cas: { version: 3 },
    });
  });

  // WHY: 25.00 € of one user and the yen of another made ¥2,500 of it.
  it("my amount stays that amount under their currency, and theirs under mine", () => {
    const mine = rebase({ total: 2500 }, { currency: "JPY", total: 1999 });
    expect(mine.next.value).toMatchObject({ currency: "JPY", total: 25 });
    expect(mine.reapplied.map((c) => [c.path, c.after])).toEqual([["total", 25]]);

    // my euros became yen (1999 -> 19), theirs is another amount in euros
    const theirs = rebase({ currency: "JPY", total: 19 }, { total: 2999 }, "theirs");
    expect(theirs.next.value).toMatchObject({ currency: "JPY", total: 29 });
    expect(theirs.conflicts).toEqual(["total"]);
  });

  it("amounts that come with their currency are as they are", () => {
    expect(rebase({ id: 1 }, { currency: "JPY", total: 19 }).next.value).toMatchObject({
      currency: "JPY",
      total: 19,
    });
    expect(
      rebase({ currency: "KWD", total: 5000 }, { currency: "JPY", total: 19 }).next.value,
    ).toMatchObject({ currency: "KWD", total: 5000 });
  });
});

// WHY: 25.00 € went out as `{ total: 2500 }`, which are 2500 yen when somebody else has stored
// another currency meanwhile. So are 25.00 of a `decimal`, and 5 kg were 5 g.
describe("the patch of a changed number has its currency or unit", () => {
  AmtSale.type.props
    .get("pickedCurrency")!
    .metadata.set("ui.form.fn.readonly" as never, "() => true" as never);
  type Row = Record<string, unknown>;
  type Options = Parameters<typeof createFormDef>[1];
  const loaded: Row = {
    id: 1,
    currency: "EUR",
    total: 1999,
    paid: "500",
    shares: [100],
    fee: 5,
    account: "USD",
    booked: 1,
    hiddenCurrency: "GBP",
    hidden: 1,
    shownCurrency: "CHF",
    shown: 1,
    firstCurrency: "SEK",
    first: 1,
    pickedCurrency: "NOK",
    picked: 1,
    price: "1.50",
    unit: "kg",
    weight: 1,
    volume: "1.5",
    tare: 1,
    whole: { currency: "EUR", cost: 1, note: "a" },
    merged: { currency: "JPY", cost: 1, note: "a" },
    lines: [
      { id: 1, currency: "EUR", amount: 1, note: "a" },
      { id: 2, currency: "JPY", amount: 2, price: "2", unit: "g", weight: 2, note: "b" },
    ],
    refunds: [
      { id: 1, currency: "EUR", amount: 1 },
      { id: 2, currency: "JPY", amount: 2 },
    ],
  };
  const diff = (edited: Row, options: Options = {}, row = loaded) => {
    const def = createFormDef(AmtSale as TAtscriptAnnotatedType, { mode: "edit", ...options });
    return buildFormDiff(def, { value: row }, { value: { ...structuredClone(row), ...edited } });
  };
  const patchOf = (...args: Parameters<typeof diff>) => diff(...args).patch;

  it("alone: the form counts one change, and an unchanged form has no patch", () => {
    const { changes, patch } = diff({ total: 2500 });
    expect(changes.map((change) => change.path)).toEqual(["total"]);
    expect(patch).toEqual({ total: 2500, currency: "EUR" });
    expect(diff({})).toMatchObject({ changes: [], isDirty: false, patch: {} });
  });

  it.each<[string, Row, Row]>([
    ["a `long`", { paid: "501" }, { paid: "501", currency: "EUR" }],
    ["a `decimal`", { price: "2.50" }, { price: "2.50", currency: "EUR" }],
    ["a number with a unit", { weight: 5 }, { weight: 5, unit: "kg" }],
    ["a `decimal` with a unit", { volume: "2" }, { volume: "2", unit: "kg" }],
    ["a unit that changed too", { weight: 5, unit: "g" }, { weight: 5, unit: "g" }],
    ["a reference to a table of currencies", { booked: 2 }, { booked: 2, account: "USD" }],
    ["one the form hides", { hidden: 2 }, { hidden: 2, hiddenCurrency: "GBP" }],
    ["one the form only shows", { shown: 2 }, { shown: 2, shownCurrency: "CHF" }],
    ["one that changed too", { total: 25, currency: "JPY" }, { total: 25, currency: "JPY" }],
    [
      "that of its object, sent in part",
      { merged: { currency: "JPY", cost: 2, note: "a" } },
      { merged: { cost: 2, currency: "JPY" } },
    ],
    [
      "that of its object, sent whole",
      { whole: { currency: "EUR", cost: 2, note: "a" } },
      { whole: { currency: "EUR", cost: 2, note: "a" } },
    ],
  ])("%s", (_, edited, patch) => {
    expect(patchOf(edited)).toEqual(patch);
  });

  it("a list of amounts", () => {
    expect(patchOf({ shares: [100, 200] })).toMatchObject({ currency: "EUR" });
  });

  it("rows sent one by one: that of the row", () => {
    const [first, second] = loaded.lines as Row[];
    expect(patchOf({ lines: [first, { ...second, amount: 3 }] })).toEqual({
      lines: { $update: [{ id: 2, amount: 3, currency: "JPY" }] },
    });
    expect(patchOf({ lines: [first, { ...second, price: "3" }] })).toEqual({
      lines: { $update: [{ id: 2, price: "3", currency: "JPY" }] },
    });
    expect(patchOf({ lines: [first, { ...second, weight: 3 }] })).toEqual({
      lines: { $update: [{ id: 2, weight: 3, unit: "g" }] },
    });
    expect(patchOf({ lines: [first, { ...second, note: "c" }] })).toEqual({
      lines: { $update: [{ id: 2, note: "c" }] },
    });
    const [one, two] = loaded.refunds as Row[];
    expect(patchOf({ refunds: [one, { ...two, amount: 3 }] })).toEqual({
      refunds: { $update: [{ id: 2, amount: 3, currency: "JPY" }] },
    });
  });

  it.each<[string, Row, Options?, Row?]>([
    ["an amount that was emptied", { total: null }],
    ["a fixed currency", { fee: 6 }],
    ["a `decimal` that was emptied", { price: null }],
    ["a fixed unit", { tare: 2 }],
    ["a unit that was emptied", { weight: 5, unit: null }],
    ["a currency only an insert sets", { first: 2 }],
    [
      "one the server does not take",
      { total: 2500 },
      { metaFields: { currency: { readOnly: true } } },
    ],
    [
      "one the server does not take but the form fills",
      { picked: 2 },
      { metaFields: { pickedCurrency: { readOnly: true } } },
    ],
    ["one that was not loaded", { total: 2500 }, {}, { id: 1, total: 1999 }],
  ])("not beside %s", (_, edited, options, row) => {
    expect(patchOf(edited, options, row)).toEqual(edited);
  });
});
