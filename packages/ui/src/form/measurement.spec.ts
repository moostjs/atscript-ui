import { defineAnnotatedType } from "@atscript/typescript/utils";
import { describe, expect, it } from "vitest";
import { getByPath } from "./path-utils";
import {
  DB_AMOUNT_CURRENCY,
  DB_AMOUNT_CURRENCY_REF,
  DB_COLUMN_PRECISION,
  DB_UNIT,
  DB_UNIT_REF,
} from "../shared/annotation-keys";
import { numberAdornment } from "./field-type";
import { extractMeasurement, resolveMeasurement } from "./measurement";

describe("extractMeasurement", () => {
  it("returns an empty record when no annotations are present", () => {
    const prop = defineAnnotatedType().designType("number").$type;
    expect(extractMeasurement(prop)).toEqual({
      currencyCode: undefined,
      currencyRefField: undefined,
      unitCode: undefined,
      unitRefField: undefined,
      precisionScale: undefined,
    });
  });

  it("reads `@db.amount.currency` literal onto currencyCode", () => {
    const prop = defineAnnotatedType()
      .designType("number")
      .annotate(DB_AMOUNT_CURRENCY as keyof AtscriptMetadata, "USD" as never).$type;
    expect(extractMeasurement(prop).currencyCode).toBe("USD");
  });

  it("reads `@db.amount.currency.ref` onto currencyRefField", () => {
    const prop = defineAnnotatedType()
      .designType("number")
      .annotate(DB_AMOUNT_CURRENCY_REF as keyof AtscriptMetadata, "currency" as never).$type;
    expect(extractMeasurement(prop).currencyRefField).toBe("currency");
  });

  it("reads `@db.unit` literal onto unitCode", () => {
    const prop = defineAnnotatedType()
      .designType("number")
      .annotate(DB_UNIT as keyof AtscriptMetadata, "kg" as never).$type;
    expect(extractMeasurement(prop).unitCode).toBe("kg");
  });

  it("reads `@db.unit.ref` onto unitRefField", () => {
    const prop = defineAnnotatedType()
      .designType("number")
      .annotate(DB_UNIT_REF as keyof AtscriptMetadata, "unit" as never).$type;
    expect(extractMeasurement(prop).unitRefField).toBe("unit");
  });

  it("reads scale from `@db.column.precision precision, scale`", () => {
    const prop = defineAnnotatedType()
      .designType("number")
      .annotate(
        DB_COLUMN_PRECISION as keyof AtscriptMetadata,
        { precision: 10, scale: 2 } as never,
      ).$type;
    expect(extractMeasurement(prop).precisionScale).toBe(2);
  });
});

describe("resolveMeasurement", () => {
  const row = { currency: "EUR", unit: "lb", price: { amount: "10", currency: "USD", unit: "" } };
  const read = (path: string) => getByPath({ value: row }, path);

  it("a literal wins; a `.ref` is the sibling next to the number, a non-empty string", () => {
    expect(
      resolveMeasurement({ currencyCode: "JPY", currencyRefField: "currency" }, "x", read),
    ).toMatchObject({ currency: "JPY" });
    expect(resolveMeasurement({ currencyRefField: "currency" }, "amount", read).currency).toBe(
      "EUR",
    );
    // WHY: the table read `row.currency` for `price.amount`
    expect(
      resolveMeasurement({ currencyRefField: "currency" }, "price.amount", read).currency,
    ).toBe("USD");
    expect(resolveMeasurement({ unitRefField: "unit" }, "price.amount", read).unit).toBeUndefined();
    expect(resolveMeasurement({ unitRefField: "unit" }, "amount", read).unit).toBe("lb");
  });

  // WHY: the form capped the currency's digits at the storage scale, the table did not.
  it("scale: the currency's digits, never more than the declared storage scale", () => {
    const scale = (info: Parameters<typeof resolveMeasurement>[0]) =>
      resolveMeasurement(info, "x", read, "en").scale;
    expect(scale({ currencyCode: "USD", precisionScale: 0 })).toBe(0);
    expect(scale({ currencyCode: "USD", precisionScale: 4 })).toBe(2);
    expect(scale({ currencyCode: "KWD", precisionScale: 2 })).toBe(2);
    expect(scale({ currencyCode: "JPY", precisionScale: 2 })).toBe(0);
    expect(scale({ currencyCode: "USD" })).toBe(2);
    expect(scale({ precisionScale: 3, unitCode: "kg" })).toBe(3);
    expect(scale({})).toBeUndefined();
    // an empty ref is no currency: the storage scale alone
    expect(scale({ currencyRefField: "nothing", precisionScale: 1 })).toBe(1);
  });
});

describe("numberAdornment", () => {
  const prop = (key?: string) => {
    const h = defineAnnotatedType().designType("number");
    if (key) h.annotate(key as keyof AtscriptMetadata, "x" as never);
    return h.$type;
  };

  it("money, another adornment, or none", () => {
    for (const key of ["db.amount.currency", "db.amount.currency.ref"]) {
      expect(numberAdornment(prop(key)), key).toBe("currency");
    }
    for (const key of [
      "db.unit",
      "db.unit.ref",
      "ui.form.prefix",
      "ui.form.prefix.ref",
      "ui.form.prefix.icon",
      "ui.form.suffix",
      "ui.form.suffix.ref",
      "ui.form.suffix.icon",
    ]) {
      expect(numberAdornment(prop(key)), key).toBe("other");
    }
    expect(numberAdornment(prop("db.column.precision"))).toBeUndefined();
    expect(numberAdornment(prop())).toBeUndefined();
  });
});
