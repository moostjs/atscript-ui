import { serializeMetaType } from "@atscript/db/meta";
import {
  deserializeAnnotatedType,
  serializeAnnotatedType,
  translateServed,
  type TSerializedAnnotatedType,
} from "@atscript/typescript/utils";
import {
  createTableDef,
  deserializeServedType,
  setUiLocale,
  type MetaResponse,
  type UiT,
} from "@atscript/ui";
import { AS_UI_MESSAGES } from "@atscript/ui/messages";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FvCategory, FvCustomer, FvInvoice } from "../__tests__/fixtures/field-values.as.js";
import { formatCellText, type CellTextOptions } from "./cell-text";
import { formatFieldValue } from "./field-value";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 26, 12);

const row = {
  id: 7,
  status: "open",
  isSent: true,
  isPaid: false,
  currency: "EUR",
  amount: "1234.56",
  fee: 1999,
  tip: 250,
  parts: [100, 2550],
  unit: "kg",
  weight: 1250,
  vat: 21,
  rate: 1.5,
  dueOn: "2026-10-05",
  paidOn: "2026-09-27",
  sentAt: Date.UTC(2026, 9, 5, 22, 30),
  createdAt: "2026-10-05T22:30:00.000Z",
  seenAt: NOW - 3 * DAY,
  tags: ["new", "vip"],
  channels: ["mail", "post"],
  customerId: 3,
  customerName: "Acme",
  priority: "high",
  note: "Call first",
  internal: "for us",
  secret: "hunter2",
  address: { country: "NL", city: "Utrecht", currency: "GBP", rent: "900" },
  lines: [
    { currency: "JPY", amount: 500, kind: "h", discounts: [{ code: "X1" }] },
    { currency: "USD", amount: 1250, kind: "pc" },
  ],
  extras: [{ label: "Gift" }],
  customer: { id: 3, name: "Acme", invoices: [{ id: 8, status: "draft" }] },
  version: 0,
};

const nl: CellTextOptions = { locale: "nl-NL", timeZone: "Europe/Amsterdam" };
const at = (changes: object) => ({ ...row, ...changes });

/** `Intl` separates with several kinds of spaces. */
const plain = (text: string) => text.replace(/\s/g, " ");
const text = (path: string, options: CellTextOptions = nl, of: object = row) =>
  plain(formatFieldValue(FvInvoice, path, of, options));

const words =
  (dict: Record<string, string>): UiT =>
  (id) =>
    dict[id] ?? AS_UI_MESSAGES[id as keyof typeof AS_UI_MESSAGES] ?? id;
const de = words({ "To be paid": "Offen", Paid: "Bezahlt", "Not paid": "Offen", UI_YES: "Ja" });
const fr = words({
  "To be paid": "À payer",
  Paid: "Payée",
  "Not paid": "Non payée",
  UI_YES: "Oui",
});

/** The text of the same field in a table over a server that translates with `t`. */
function tableText(path: string, options: CellTextOptions = nl, of: object = row): string {
  const { t } = options;
  const source = serializeMetaType(FvInvoice);
  const type = t
    ? ({ ...translateServed(source, t).value, $i18n: {} } as TSerializedAnnotatedType)
    : source;
  const meta: MetaResponse = {
    searchable: false,
    vectorSearchable: false,
    searchIndexes: [],
    primaryKeys: ["id"],
    preferredId: ["id"],
    crud: {},
    actions: [],
    relations: [],
    fields: { [path]: { sortable: true, filterable: true } },
    type,
  };
  const column = createTableDef(meta, undefined, t).columns.find((c) => c.path === path);
  if (!column) throw new Error(`The table has no column ${path}`);
  return plain(formatCellText(column, of as Record<string, unknown>, options));
}

afterEach(() => {
  vi.useRealTimers();
  setUiLocale(undefined);
});

describe("formatFieldValue", () => {
  it.each<[string, string, object?]>([
    ["status", "To be paid"],
    ["status", "void", at({ status: "void" })],
    ["isSent", "Yes"],
    ["isPaid", "Not paid"],
    ["amount", "€ 1.234,56"],
    ["amount", "€ -1.234,56", at({ amount: "-1234.56" })],
    ["amount", "$ 1.234,56", at({ currency: "USD" })],
    ["fee", "€ 19,99"],
    ["fee", "€ -19,99", at({ fee: -1999 })],
    ["fee", "¥ 1.999", at({ currency: "JPY" })],
    ["fee", "1999", at({ currency: undefined })],
    ["tip", "€ 2,50"],
    ["tip", "", at({ tip: null })],
    ["parts", "€ 1,00, € 25,50"],
    ["weight", "1.250 kg"],
    ["vat", "21,0 %"],
    ["rate", "1,500"],
    ["dueOn", "05 okt 2026"],
    ["paidOn", "27 sep 2026"],
    ["paidOn", "", at({ paidOn: undefined })],
    ["sentAt", "06 okt 2026, 00:30"],
    ["createdAt", "06 okt 2026, 00:30"],
    ["seenAt", "3 dagen geleden"],
    ["seenAt", "", at({ seenAt: null })],
    ["tags", "new, vip"],
    ["tags", "", at({ tags: [] })],
    ["channels", "mail, By post"],
    ["customerId", "Acme (3)"],
    ["customerId", "3", at({ customerName: undefined })],
    ["priority", "high"],
    ["priority", "", at({ priority: null })],
    ["note", "", at({ note: undefined })],
    ["secret", "hunter2"],
    ["address.country", "Netherlands"],
    ["address.city", "Utrecht"],
    ["address.rent", "£ 900,00"],
    ["address.city", "", at({ address: undefined })],
  ])("%s: %s, as in a table", (path, expected, of) => {
    vi.useFakeTimers({ now: NOW });
    expect(text(path, nl, of)).toBe(expected);
    expect(tableText(path, nl, of)).toBe(expected);
  });

  it("writes a moment in the zone, a day the same in each", () => {
    const tokyo = { locale: "en-US", timeZone: "Asia/Tokyo" };
    expect(text("sentAt", tokyo)).toBe("Oct 06, 2026, 07:30 AM");
    expect(text("dueOn", tokyo)).toBe("Oct 05, 2026");
    expect(text("dueOn", { locale: "en-US", timeZone: "America/New_York" })).toBe("Oct 05, 2026");
  });

  it.each(["Pacific/Auckland", "America/Los_Angeles", "UTC"])(
    "a string.day is the same in %s, on the day a clock changes too",
    (zone) => {
      vi.stubEnv("TZ", zone);
      for (const day of [27, 28].map((d) => `2026-09-${d}`)) {
        const row = at({ paidOn: day });
        const expected = `Sep ${day.slice(8)}, 2026`;
        expect(text("paidOn", { locale: "en-US" }, row)).toBe(expected);
        expect(text("paidOn", { locale: "en-US", timeZone: zone }, row)).toBe(expected);
      }
      vi.unstubAllEnvs();
    },
  );

  it("writes a field that no table shows", () => {
    expect(text("internal")).toBe("for us");
    expect(text("version")).toBe("0");
    // An action has no value.
    expect(text("resend")).toBe("");
  });

  it("two languages in turn, each time their own words", () => {
    for (const [t, open, unpaid, yes] of [
      [de, "Offen", "Offen", "Ja"],
      [fr, "À payer", "Non payée", "Oui"],
      [undefined, "To be paid", "Not paid", "Yes"],
      [de, "Offen", "Offen", "Ja"],
    ] as const) {
      const options = { ...nl, t };
      expect(["status", "isPaid", "isSent"].map((path) => text(path, options))).toEqual([
        open,
        unpaid,
        yes,
      ]);
      expect(tableText("status", options)).toBe(open);
      expect(tableText("isPaid", options)).toBe(unpaid);
      expect(tableText("isSent", options)).toBe(yes);
    }
  });

  // WHY: Moost's `useTranslate()` and the like are one function that reads the language of the request.
  it("one `t` that changes its language gives the words of now", () => {
    let current = de;
    const t: UiT = (id) => current(id);
    expect(text("status", { t })).toBe("Offen");
    current = fr;
    expect(text("status", { t })).toBe("À payer");
  });

  it("without `t` the texts are those of the app", () => {
    expect(text("status")).toBe("To be paid");
    setUiLocale("de", (id) => de(id));
    expect(text("status")).toBe("Offen");
    expect(text("isSent")).toBe("Ja");
  });

  it("does not translate a type again that a server translated", () => {
    const source = serializeAnnotatedType(FvInvoice);
    const served = deserializeServedType({
      ...(translateServed(source, () => "Paid").value as TSerializedAnnotatedType),
      $i18n: {},
    });
    expect(formatFieldValue(served, "status", row, { t: de })).toBe("Paid");
    expect(formatFieldValue(deserializeAnnotatedType(source), "status", row, { t: de })).toBe(
      "Offen",
    );
  });

  it("takes the text of a code from `valueText`, the row's own first", () => {
    const valueText = vi.fn(() => ({ text: "Dictionary", arrangement: "text" as const }));
    expect(text("customerId", { valueText })).toBe("Acme (3)");
    expect(formatFieldValue(FvInvoice, "note", { note: "a" }, { valueText })).toBe("Dictionary");
    expect(valueText).toHaveBeenCalledTimes(1);
  });

  it("a path into a list, the currency from the same item", () => {
    expect(text("lines.0.amount")).toBe("¥ 500");
    expect(text("lines.1.amount")).toBe("$ 12,50");
    expect(text("lines.0.kind")).toBe("Hours");
    expect(text("lines.0.discounts.0.code")).toBe("X1");
    expect(text("lines.0.kind", { t: words({ Hours: "Stunden" }) })).toBe("Stunden");
    expect(text("extras.0.label")).toBe("Gift");
    expect(text("lines.5.amount")).toBe("");
    expect(text("extras.0.label", nl, at({ extras: null }))).toBe("");
  });

  it("one item of a list, as the list writes it", () => {
    expect(text("tags.1")).toBe("vip");
    expect(text("channels.1")).toBe("By post");
    expect(text("parts.1")).toBe("€ 25,50");
    expect(text("tags.9")).toBe("");
    expect(text("tags.0", nl, at({ tags: undefined }))).toBe("");
  });

  it("a path into related rows and into a type within itself", () => {
    expect(text("customer.name")).toBe("Acme");
    expect(text("customer.invoices.0.status")).toBe("Draft");
    const tree = {
      name: "a",
      parent: { name: "b", parent: { name: "c" } },
      children: [row.address],
    };
    expect(formatFieldValue(FvCategory, "parent.parent.name", tree)).toBe("c");
    expect(formatFieldValue(FvCategory, "parent.parent.parent.name", tree)).toBe("");
    expect(formatFieldValue(FvCategory, "children.0.children.2.name", tree)).toBe("");
  });

  it.each([
    "amout",
    "",
    "address.zip",
    "lines.amount",
    "lines.0.amout",
    "lines.x.amount",
    "status.length",
    "tags.length",
    "customer.invoices.status",
    "customer.nope",
  ])('the path "%s" is no field: an error with the type and the path', (path) => {
    expect(() => text(path)).toThrow(
      `[atscript-ui] formatFieldValue: the type "FvInvoice" has no field "${path}".`,
    );
  });

  it("a type of its own keeps its fields apart", () => {
    expect(() => formatFieldValue(FvCustomer, "status", row)).toThrow("FvCustomer");
    expect(formatFieldValue(FvCustomer, "name", row.customer)).toBe("Acme");
  });
});
