import { serializeAnnotatedType } from "@atscript/typescript/utils";
import { deserializeServedType, type UiT } from "@atscript/ui";
import { describe, expect, it } from "vitest";
import { FvCustomer, FvInvoice } from "../__tests__/fixtures/field-values.as.js";
import { factFields, markedFacts, recordFacts } from "./facts";

const row = { status: "open", currency: "EUR", amount: "1234.56", note: null, customerId: 3 };

describe("recordFacts", () => {
  it("names the fields and writes them as a table does", () => {
    const paths = ["status", "amount", "note", "nothing"];
    expect(recordFacts(FvInvoice, paths, row, { locale: "en-GB" })).toEqual([
      { path: "status", label: "Status", text: "To be paid" },
      { path: "amount", label: "Amount", text: "€1,234.56", isNumber: true },
      { path: "note", label: "Note", text: "" },
    ]);
  });

  it("gives the names alone while the record is not there", () => {
    expect(recordFacts(FvInvoice, ["status"], undefined)).toEqual([
      { path: "status", label: "Status", text: undefined },
    ]);
  });

  // WHY: a translated name that equals another source text would be translated twice.
  it("translates the names of a compiled type, not those a server translated", () => {
    const t = ((text: string) => `<${text}>`) as UiT;
    expect(recordFacts(FvInvoice, ["note"], row, { t })[0].label).toBe("<Note>");
    const served = deserializeServedType({ ...serializeAnnotatedType(FvInvoice), $i18n: {} });
    expect(recordFacts(served, ["note"], row, { t })[0].label).toBe("Note");
  });
});

describe("factFields", () => {
  it("adds what the texts take from other fields", () => {
    expect(factFields(FvInvoice, ["amount", "customerId", "address.rent", "nothing"])).toEqual([
      "amount",
      "currency",
      "customerId",
      "customerName",
      "address.rent",
      "address.currency",
    ]);
  });
});

it("markedFacts are the fields with @ui.dict.attr", () => {
  expect(markedFacts(FvCustomer)).toEqual(["city"]);
});
