import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { serializeMetaType } from "@atscript/db/meta";
import { describe, expect, it } from "vitest";

import { Sale } from "../__tests__/fixtures/totals.as";
import { UI_TABLE_PERIOD, UI_TABLE_TOTAL } from "../shared/annotation-keys";
import { createTableDef } from "./create-table-def";
import type { MetaResponse } from "./types";

const readable = { sortable: true, filterable: true };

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
