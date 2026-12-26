import { describe, expect, it } from "vitest";
import { FvInvoice } from "../__tests__/fixtures/field-values.as.js";
import { readSheets } from "../__tests__/xlsx-reader";
import type { CellTextOptions } from "../cells/cell-text";
import { typedSheet } from "./typed-sheet";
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
async function sheetOf(paths: string[], rows: object[] = [invoice], options?: CellTextOptions) {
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

  it("translates the labels and the words with `t`, and names a path that is none", async () => {
    const t = ((text: string) => (text === "UI_YES" ? "Ja" : `*${text}`)) as CellTextOptions["t"];
    const { head, lines } = await sheetOf(["isSent"], [invoice], { t });
    expect([String(head[0]).startsWith("*"), lines[0]]).toEqual([true, ["Ja"]]);
    expect(() => typedSheet(FvInvoice, ["nope"])).toThrow('has no field "nope"');
  });
});
