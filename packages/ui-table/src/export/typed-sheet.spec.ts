import { describe, expect, it } from "vitest";
import { FvInvoice } from "../__tests__/fixtures/field-values.as.js";
import { mockColumn } from "../__tests__/helpers";
import { readSheets } from "../__tests__/xlsx-reader";
import type { CellTextOptions } from "../cells/cell-text";
import { sheetWidth, typedSheet, type TypedSheetOptions } from "./typed-sheet";
import { createXlsx } from "./xlsx";

const invoice = {
  id: 7,
  status: "open",
  isSent: true,
  currency: "EUR",
  amount: "1234.56",
  fee: 1999,
  unit: "kg",
  weight: 1250,
  dueOn: "2026-10-05",
  sentAt: Date.UTC(2026, 9, 5, 22, 30),
  tags: ["new", "vip"],
  customerId: 3,
  customerName: "Acme",
  note: "=1+1",
  address: { currency: "GBP", rent: "900" },
  lines: [
    { currency: "JPY", amount: 500 },
    { currency: "USD", amount: 1250 },
  ],
};

/** The rows of `paths` as an Excel file has them. */
async function sheetOf(paths: string[], rows: object[] = [invoice], options?: TypedSheetOptions) {
  const { columns, row } = typedSheet(FvInvoice, paths, { locale: "en-US", ...options });
  const book = createXlsx({ timeZone: "Europe/Berlin" });
  await book.sheet("Invoices", columns).add(rows.map(row));
  const [head, ...lines] = (await readSheets(await book.finish())).get("Invoices")!;
  return { head: head!.cells, lines: lines.map(({ cells }) => cells) };
}

describe("typedSheet", () => {
  it("writes numbers and dates of a type, and in words what a table shows in words", async () => {
    const { lines } = await sheetOf(["id", "status", "isSent", "dueOn", "sentAt", "tags", "note"]);
    const [[id, status, isSent, dueOn, sentAt, tags, note]] = lines as [unknown[]];
    expect([id, isSent, dueOn, sentAt]).toEqual([7, "Yes", "46300|#14", "46301.020833333|#22"]);
    expect(status).toBe("To be paid");
    expect(String(tags)).toContain(", ");
    expect(note).toBe("=1+1");
  });

  it("puts the currency and the unit beside an amount, once, also within an object and a list", async () => {
    const { head, lines } = await sheetOf([
      "amount",
      "fee",
      "weight",
      "address.rent",
      "lines.1.amount",
    ]);
    expect(head).toHaveLength(9);
    expect(lines[0]).toEqual([
      "1234.56|[$EUR] #,##0.00",
      "EUR",
      "19.99|[$EUR] #,##0.00",
      expect.stringMatching(/^1250\|.*kg"$/),
      "kg",
      "900|[$GBP] #,##0.00",
      "GBP",
      "12.50|[$USD] #,##0.00",
      "USD",
    ]);
    expect((await sheetOf(["currency", "amount"])).head).toHaveLength(2);
  });

  it("leaves a cell empty where the row has nothing", async () => {
    const { lines } = await sheetOf(["id", "amount", "lines.4.amount", "tags.0"], [{ id: 1 }]);
    expect(lines).toEqual([[1]]);
  });

  it("writes a value as `values` says, two of them as two columns", async () => {
    const two = await sheetOf(["customerId", "status", "lines.1.amount"], undefined, {
      values: { customerId: ["raw", "label"], status: "raw", "lines.1.amount": "raw" },
    });
    expect(two.head.slice(0, 2)).toEqual(["Customer Id", "Customer"]);
    expect(two.lines).toEqual([[3, "Acme", "open", 1250, "USD"]]);
    const paths = ["customerId", "status", "fee", "amount", "isSent", "dueOn"];
    const raw = await sheetOf(paths, undefined, { values: "raw" });
    // The currency stays beside the amounts.
    expect(raw.lines).toEqual([[3, "open", 1999, "EUR", 1234.56, true, "46300|#14"]]);
  });

  it("translates the labels and the words with `t`, and names a path that is none", async () => {
    const t = ((text: string) => (text === "UI_YES" ? "Ja" : `*${text}`)) as CellTextOptions["t"];
    const { head, lines } = await sheetOf(["isSent"], [invoice], { t });
    expect([String(head[0]).startsWith("*"), lines[0]]).toEqual([true, ["Ja"]]);
    expect(() => typedSheet(FvInvoice, ["nope"])).toThrow('has no field "nope"');
  });
});

describe("sheetWidth", () => {
  const note = mockColumn("note", { type: "text" });

  it.each([
    ["200px", 25],
    ["18.5em", 30],
    ["12.3rem", 20],
    ["20ch", 20],
    ["6em", 12],
    ["900px", 60],
  ])("a column of %s has %i characters", (width, chars) => {
    expect(sheetWidth(note, width)).toBe(chars);
  });

  it("without a table takes the default of the column", () => {
    expect(sheetWidth(note)).toBe(25);
    expect(sheetWidth(mockColumn("sum", { type: "number", currencyCode: "EUR" }))).toBe(20);
    expect(sheetWidth(mockColumn("at", { type: "datetime", width: "6em" }))).toBe(17);
  });
});
