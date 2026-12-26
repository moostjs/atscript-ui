import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "@atscript/core";
import type { AtscriptDoc } from "@atscript/core";
import { tsPlugin } from "@atscript/typescript";
import { dbPlugin } from "@atscript/db/plugin";
import { describe, expect, it } from "vitest";

import uiPlugin from "../plugin";

async function compile(body: string): Promise<{ doc: AtscriptDoc; messages: string[] }> {
  const rootDir = mkdtempSync(join(tmpdir(), "ui-totals-"));
  writeFileSync(join(rootDir, "t.as"), body);
  const repo = await build({
    rootDir,
    entries: ["t.as"],
    plugins: [tsPlugin(), dbPlugin(), uiPlugin()],
  });
  const doc = repo.getDoc(`file://${join(rootDir, "t.as")}`)!;
  return { doc, messages: doc.getDiagMessages().map((m) => m.message) };
}

/** The messages of a table with these fields. */
const table = async (fields: string, more = "") =>
  (
    await compile(`
export type Stamp = number.timestamp
@db.table 'sales'
export interface Sale {
    @meta.id
    id: number
${fields}
}
${more}`)
  ).messages;

const NO_MEASURE = "@ui.table.total requires a measure (add @db.column.measure)";
const NO_DIMENSION = "@ui.table.period requires a dimension (add @db.column.dimension)";

describe("@ui.table.total diagnostics", () => {
  it("accepts every function on a numeric measure, countDistinct on a dimension too", async () => {
    const fields = ["sum", "avg", "min", "max", "count", "countDistinct"].flatMap((fn) =>
      ["number", "decimal", "long", "number.int | null"].map(
        (type, i) => `    @db.column.measure\n    @ui.table.total '${fn}'\n    ${fn}${i}: ${type}`,
      ),
    );
    fields.push("    @db.column.dimension\n    @ui.table.total 'countDistinct'\n    city: string");
    expect(await table(fields.join("\n"))).toEqual([]);
  });

  it("refuses an unknown function", async () => {
    expect(
      await table(`
    @db.column.measure
    @ui.table.total 'median'
    price: number`),
    ).toEqual([
      '@ui.table.total at argument #1 ("fn") must be one of [sum, avg, min, max, count, countDistinct]',
    ]);
  });

  it("sum and avg need a number: no timestamp, no text", async () => {
    expect(
      await table(`
    @db.column.measure
    @ui.table.total 'sum'
    at: Stamp
    @db.column.measure
    @ui.table.total 'max'
    last: Stamp`),
    ).toEqual(["@ui.table.total 'sum' requires a number, decimal or long field, got timestamp"]);
    expect(
      await table(`
    @ui.table.total 'avg'
    name: string`),
    ).toEqual([
      "@ui.table.total 'avg' requires a number, decimal or long field, got string",
      NO_MEASURE,
    ]);
  });

  it("needs a measure; countDistinct a measure or a dimension", async () => {
    expect(
      await table(`
    @ui.table.total 'sum'
    plain: number
    @db.column.dimension
    @ui.table.total 'count'
    city: string
    @ui.table.total 'countDistinct'
    street: string`),
    ).toEqual([
      NO_MEASURE,
      NO_MEASURE,
      "@ui.table.total 'countDistinct' requires a measure or a dimension (add @db.column.measure or @db.column.dimension)",
    ]);
  });

  it("reads the mark of a nested field", async () => {
    expect(
      await table(`
    item: {
        @db.column.measure
        @ui.table.total 'avg'
        price: number
        @ui.table.total 'avg'
        weight: number
    }`),
    ).toEqual([NO_MEASURE]);
  });

  it("in an annotate block: the mark of the field or of the block", async () => {
    expect(
      await table(
        `
    @db.column.measure
    price: number
    weight: number
    height: number
    item: {
        @db.column.measure
        price: number
        weight: number
        height: number
    }`,
        `
annotate Sale {
    @ui.table.total 'avg'
    price
    @db.column.measure
    @ui.table.total 'avg'
    weight
    @ui.table.total 'avg'
    height
    @ui.table.total 'avg'
    item.price
    @db.column.measure
    @ui.table.total 'avg'
    item.weight
    @ui.table.total 'avg'
    item.height
}`,
      ),
    ).toEqual([NO_MEASURE, NO_MEASURE]);
  });
});

describe("@ui.table.period diagnostics", () => {
  it("accepts every period on a timestamp that is a dimension", async () => {
    const units = ["hour", "day", "week", "month", "quarter", "year"];
    const types = [
      "number.timestamp",
      "number.timestamp.created",
      "number.timestamp.updated",
      "Stamp",
      "Stamp | null",
      "number.timestamp",
    ];
    const fields = units.map(
      (unit, i) =>
        `    @db.column.dimension\n    @ui.table.period '${unit}'\n    ${unit}: ${types[i]}`,
    );
    expect(await table(fields.join("\n"))).toEqual([]);
  });

  it("refuses an unknown period", async () => {
    expect(
      await table(`
    @db.column.dimension
    @ui.table.period 'decade'
    at: number.timestamp`),
    ).toEqual([
      '@ui.table.period at argument #1 ("unit") must be one of [hour, day, week, month, quarter, year]',
    ]);
  });

  it("refuses a field that is no timestamp", async () => {
    expect(
      await table(`
    @db.column.dimension
    @ui.table.period 'month'
    date: string.date
    @db.column.dimension
    @ui.table.period 'month'
    day: string.day
    @db.column.dimension
    @ui.table.period 'year'
    year: number`),
    ).toEqual([
      "@ui.table.period requires a number.timestamp field, got string",
      "@ui.table.period requires a number.timestamp field, got string",
      "@ui.table.period requires a number.timestamp field, got number",
    ]);
  });

  it("needs a dimension, on a nested field and in an annotate block too", async () => {
    expect(
      await table(
        `
    @ui.table.period 'month'
    at: number.timestamp
    paidAt: number.timestamp
    @db.column.dimension
    sentAt: number.timestamp
    item: {
        @ui.table.period 'month'
        madeAt: number.timestamp
    }`,
        `
annotate Sale {
    @ui.table.period 'day'
    paidAt
    @ui.table.period 'day'
    sentAt
}`,
      ),
    ).toEqual([NO_DIMENSION, NO_DIMENSION, NO_DIMENSION]);
  });
});

it("both are documented and stay with the table that declares them", async () => {
  const { doc } = await compile("export interface X { a: string }");
  for (const name of ["ui.table.total", "ui.table.period"]) {
    const spec = doc.resolveAnnotation(name)!;
    expect(spec.config.description, name).toContain("@db.column.");
    expect(spec.config, name).toMatchObject({ nodeType: ["prop"], passedWhenReferred: false });
    expect(spec.arguments[0]!.description, name).toBeTruthy();
  }
});
