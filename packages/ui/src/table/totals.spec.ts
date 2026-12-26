import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { metaSerializeOptions, serializeMetaType } from "@atscript/db/meta";
import { describe, expect, it } from "vitest";

import { Sale, Visit } from "../__tests__/fixtures/totals.as";
import { UI_TABLE_PERIOD, UI_TABLE_TOTAL } from "../shared/annotation-keys";
import { createTableDef } from "./create-table-def";
import type { ColumnDef, FieldMeta, MetaResponse } from "./types";

const readable = { sortable: true, filterable: true };

/**
 * A type as `/meta` serves it, with the marks of dimensions and measures.
 * `serializeMetaType(type)` does the same once `@atscript/db` keeps the two keys: remove this then.
 */
function serveMarked(type: unknown) {
  const options = metaSerializeOptions();
  return serializeMetaType(type as TAtscriptAnnotatedType, {
    ...options,
    processAnnotation: (a) =>
      a.key === "db.column.dimension" || a.key === "db.column.measure"
        ? { key: a.key, value: a.value }
        : options.processAnnotation!(a),
  });
}

function defOf(server: Partial<MetaResponse>) {
  return createTableDef({
    searchable: false,
    vectorSearchable: false,
    searchIndexes: [],
    primaryKeys: ["id"],
    preferredId: ["id"],
    crud: {},
    actions: [],
    relations: [],
    fields: { id: readable, soldAt: readable, price: readable, "customer.email": readable },
    type: serializeMetaType(Sale as unknown as TAtscriptAnnotatedType),
    ...server,
  });
}

describe("createTableDef: what the database can do with groups", () => {
  it("lists the functions and periods of the server that a table offers", () => {
    const def = defOf({
      aggregateFns: ["count", "first", "last", "sum", "avg", "min", "max", "countDistinct"],
      bucketUnits: ["year", "quarter", "month", "week", "day", "hour"],
    });
    expect(def.totals).toEqual({
      fns: ["sum", "avg", "min", "max", "count", "countDistinct"],
      periods: ["hour", "day", "week", "month", "quarter", "year"],
    });
  });

  it("leaves out what the database lacks", () => {
    expect(defOf({ aggregateFns: ["sum", "count"], bucketUnits: ["year", "day"] }).totals).toEqual({
      fns: ["sum", "count"],
      periods: ["day", "year"],
    });
    // no calendar periods: the server omits the key
    expect(defOf({ aggregateFns: ["sum"] }).totals).toEqual({ fns: ["sum"], periods: [] });
  });

  it("is missing when the server says nothing about totals", () => {
    expect("totals" in defOf({})).toBe(false);
  });
});

describe("@ui.table.total and @ui.table.period", () => {
  it("reach the client with the type of /meta, nested fields included", () => {
    const { flatMap } = defOf({});
    const at = (path: string, key: string) => flatMap.get(path)!.metadata.get(key as never);
    expect(at("soldAt", UI_TABLE_PERIOD)).toBe("quarter");
    expect(at("price", UI_TABLE_TOTAL)).toBe("avg");
    expect(at("customer.email", UI_TABLE_TOTAL)).toBe("countDistinct");
    expect(at("revenue", UI_TABLE_TOTAL)).toBeUndefined();
  });
});

describe("createTableDef: dimensions and measures", () => {
  const all = {
    aggregateFns: ["sum", "avg", "min", "max", "count", "countDistinct"],
    bucketUnits: ["hour", "day", "week", "month", "quarter", "year"],
  };
  const group: FieldMeta = { ...readable, groupable: true };
  const time: FieldMeta = { ...group, bucketable: true };
  const fields: MetaResponse["fields"] = {
    id: readable,
    country: group,
    soldAt: time,
    revenue: readable,
    price: { ...readable, numeric: true },
    shippedAt: readable,
    margin: { sortable: false, filterable: false },
    batch: group,
    note: readable,
    "customer.email": group,
    "customer.age": { ...readable, numeric: true },
  };

  /** What the columns say about totals, by path; a column that says nothing is left out. */
  function marksOf(server: Partial<MetaResponse>) {
    const def = defOf({ type: serveMarked(Sale), fields, ...all, ...server });
    const out: Record<string, Partial<ColumnDef>> = {};
    for (const column of def.columns) {
      const said = (["dimension", "measure", "period", "total"] as const).filter(
        (key) => key in column,
      );
      if (said.length) out[column.path] = Object.fromEntries(said.map((k) => [k, column[k]]));
    }
    return out;
  }

  it("fills the marked fields: annotations first, else month and sum, nested ones too", () => {
    expect(marksOf({})).toEqual({
      country: { dimension: true },
      soldAt: { dimension: true, period: "quarter" },
      revenue: { measure: true, total: "sum" },
      price: { measure: true, total: "avg" },
      // a timestamp has no sum
      shippedAt: { measure: true, total: "min" },
      "customer.email": { dimension: true, total: "countDistinct" },
      "customer.age": { measure: true, total: "max" },
    });
  });

  it("fills nothing on a table without marks, whatever is groupable", () => {
    const visit = { id: group, page: group, seconds: group, at: time };
    expect(marksOf({ type: serveMarked(Visit), fields: visit })).toEqual({});
  });

  it("fills nothing when the server does not send the marks", () => {
    const { processAnnotation, ...options } = metaSerializeOptions();
    const type = serializeMetaType(Sale as unknown as TAtscriptAnnotatedType, {
      ...options,
      processAnnotation: (a) =>
        a.key.startsWith("db.column.") ? undefined : processAnnotation!(a),
    });
    expect(marksOf({ type })).toEqual({});
  });

  it("leaves out what the caller may not read or group by", () => {
    const { country: _hidden, "customer.age": _too, ...seen } = fields;
    const marks = marksOf({
      fields: { ...seen, price: { ...readable, writeOnly: true }, "customer.email": readable },
    });
    expect(Object.keys(marks)).toEqual(["soldAt", "revenue", "shippedAt"]);
  });

  it("falls back to a function that the database has and the field can take", () => {
    const totals = (aggregateFns: string[]) =>
      Object.fromEntries(
        Object.entries(marksOf({ aggregateFns })).map(([path, { total }]) => [path, total]),
      );
    expect(totals(["sum"])).toEqual({
      country: undefined,
      soldAt: undefined,
      revenue: "sum",
      price: "sum",
      "customer.email": undefined,
      "customer.age": "sum",
    });
    expect(totals(["max", "count"])).toMatchObject({ revenue: "max", price: "max" });
    expect(Object.keys(totals([]))).toEqual(["country", "soldAt", "customer.email"]);
  });

  it("falls back to a period that the database has", () => {
    expect(marksOf({ bucketUnits: ["day", "month"] }).soldAt).toEqual({
      dimension: true,
      period: "month",
    });
    expect(marksOf({ bucketUnits: ["day", "year"] }).soldAt?.period).toBe("day");
  });

  it("a timestamp without calendar periods has no period, and is a dimension only when groupable", () => {
    const soldAt = (entry: FieldMeta, server: Partial<MetaResponse> = {}) =>
      marksOf({ fields: { ...fields, soldAt: entry }, ...server }).soldAt;
    expect(soldAt(group)).toEqual({ dimension: true });
    expect(soldAt({ ...readable, bucketable: true })).toEqual({
      dimension: true,
      period: "quarter",
    });
    expect(soldAt(time, { bucketUnits: undefined })).toEqual({ dimension: true });
    expect(soldAt({ ...readable, bucketable: true }, { bucketUnits: undefined })).toBeUndefined();
    expect(soldAt(readable)).toBeUndefined();
  });
});
