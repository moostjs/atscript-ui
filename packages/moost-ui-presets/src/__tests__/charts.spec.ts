import { toWireSnapshot } from "@atscript/ui-table";
import { describe, expect, it } from "vite-plus/test";

import { setup } from "./helpers";

/** Saves a view with this content as the table does. */
async function save(content: unknown) {
  const { table, ctrl } = await setup();
  const data = { label: "Channels", content };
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

describe("what is chosen in charts, in a saved view", () => {
  it.each([
    ["none", {}],
    [
      "some",
      {
        main: { by: "soldAt:quarter", total: "avg(price)" },
        second: { by: "country" },
        third: { total: "count(*)" },
      },
    ],
  ])("%s is stored as it is, and is an aspect of the view", async (_, charts) => {
    const wire = toWireSnapshot({ sorters: [], charts });
    const row = await save(wire);
    expect(row.data.content).toEqual(wire);
    expect(row.aspects).toEqual(["sorters", "charts"]);
  });

  it.each([
    ["without a name", { by: "country" }],
    ["with an empty field", { name: "main", by: "" }],
    ["with a field of 300 characters", { name: "main", by: "x".repeat(300) }],
    ["with an unknown key", { name: "main", type: "pie" }],
  ])("one %s is refused", async (_, chart) => {
    await expect(save({ charts: [chart] })).rejects.toThrow();
  });
});
