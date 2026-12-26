import { toWireSnapshot, type PresetSnapshot } from "@atscript/ui-table";
import { describe, expect, it } from "vite-plus/test";

import { setup } from "./helpers";

const FULL: PresetSnapshot = {
  grouping: {
    by: [{ field: "address.country" }, { field: "soldAt", period: "month" }],
    totals: [
      { fn: "sum", field: "revenue" },
      { fn: "countDistinct", field: "customerId" },
      { fn: "count", field: "*" },
    ],
    sort: { total: { fn: "sum", field: "revenue" }, direction: "desc" },
  },
};

/** Saves a view with this content as the table does. */
async function save(content: unknown) {
  const { table, ctrl } = await setup();
  const data = { label: "Totals", content };
  const row = await ctrl.callOnWrite("insert", {
    type: "preset",
    app: "demo",
    tableKey: "t",
    data,
  });
  await table.insertOne(row as never);
  return (await table.findOne({ filter: {} } as never)) as unknown as {
    aspects: string[];
    data: { content: unknown };
  };
}

describe("the grouping of a saved view", () => {
  it.each<[string, PresetSnapshot]>([
    ["in full", FULL],
    ["empty", { grouping: { by: [], totals: [] } }],
    ["the short form of an app", { grouping: { by: ["country"], sort: { direction: "desc" } } }],
  ])("%s is stored as it is, and is an aspect of the view", async (_, snapshot) => {
    const wire = toWireSnapshot({ sorters: [], ...snapshot });
    const row = await save(wire);
    expect(row.data.content).toEqual(wire);
    expect(row.aspects).toEqual(["sorters", "grouping"]);
  });

  const total = { fn: "sum", field: "revenue" };
  it.each([
    ["an unknown function", { by: [], totals: [{ fn: "median", field: "x" }] }],
    ["an unknown period", { by: [{ field: "soldAt", period: "decade" }], totals: [] }],
    ["a field name of 257 characters", { by: [{ field: "x".repeat(257) }], totals: [] }],
    ["an empty field name", { by: [], totals: [{ fn: "sum", field: "" }] }],
    ["an unknown direction", { by: [], totals: [total], sort: { total, direction: "up" } }],
    ["an unknown key", { by: [], totals: [], extra: 1 }],
    ["17 levels", { by: Array.from({ length: 17 }, () => ({ field: "x" })), totals: [] }],
    ["no levels", { totals: [] }],
  ])("%s is refused", async (_, grouping) => {
    await expect(save({ grouping })).rejects.toThrow();
  });
});
