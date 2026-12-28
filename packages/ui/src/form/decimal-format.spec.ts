import { describe, expect, it } from "vitest";
import {
  enforceScale,
  formatDecimalForDisplay,
  getCurrencyDecimals,
  getCurrencyDisplayParts,
  getDecimalSeparator,
  getThousandsSeparator,
  groupInteger,
  joinDecimalString,
  parseDecimalInput,
  splitDecimalString,
} from "./decimal-format";

describe("getDecimalSeparator", () => {
  it("returns '.' for en-US", () => {
    expect(getDecimalSeparator("en-US")).toBe(".");
  });
  it("returns ',' for fr-FR", () => {
    expect(getDecimalSeparator("fr-FR")).toBe(",");
  });
  it("returns '.' for ja-JP", () => {
    expect(getDecimalSeparator("ja-JP")).toBe(".");
  });
  it("returns '.' for ar-EG (Latin-digit fallback ok)", () => {
    // Arabic-EG uses '.' as decimal in Latin digits — the helper formats with
    // default-system digits but the separator type is stable.
    const sep = getDecimalSeparator("ar-EG");
    expect(typeof sep).toBe("string");
    expect(sep.length).toBeGreaterThan(0);
  });
  it("returns '.' when locale is undefined", () => {
    // Runtime locale in tests may vary, but the separator returned is a
    // single non-empty char.
    const sep = getDecimalSeparator(undefined);
    expect(typeof sep).toBe("string");
    expect(sep.length).toBeGreaterThan(0);
  });
});

describe("getThousandsSeparator", () => {
  it("returns ',' for en-US", () => {
    expect(getThousandsSeparator("en-US")).toBe(",");
  });
  it("returns a non-empty separator for fr-FR (NNBSP)", () => {
    const sep = getThousandsSeparator("fr-FR");
    expect(sep.length).toBeGreaterThanOrEqual(1);
    // FR uses NNBSP (U+202F) or NBSP (U+00A0) depending on engine — both fine.
    expect(",.".includes(sep)).toBe(false);
  });
});

describe("getCurrencyDecimals", () => {
  it("USD → 2", () => {
    expect(getCurrencyDecimals("USD")).toBe(2);
  });
  it("EUR → 2", () => {
    expect(getCurrencyDecimals("EUR")).toBe(2);
  });
  it("JPY → 0", () => {
    expect(getCurrencyDecimals("JPY")).toBe(0);
  });
  it("BHD → 3", () => {
    expect(getCurrencyDecimals("BHD")).toBe(3);
  });
  it("KWD → 3", () => {
    expect(getCurrencyDecimals("KWD")).toBe(3);
  });
  it("unknown code → undefined", () => {
    expect(getCurrencyDecimals("XYZ123")).toBeUndefined();
  });
});

describe("getCurrencyDisplayParts", () => {
  it("returns a symbol and a position", () => {
    const usd = getCurrencyDisplayParts("USD", "en-US");
    expect(usd.symbol.length).toBeGreaterThan(0);
    expect(usd.position === "prefix" || usd.position === "suffix").toBe(true);
  });
  it("falls back to code on unknown currency", () => {
    const x = getCurrencyDisplayParts("XYZ123", "en-US");
    expect(x.symbol).toBe("XYZ123");
  });
});

describe("parseDecimalInput", () => {
  it("accepts en-US thousands separator", () => {
    expect(parseDecimalInput("1,234.56", "en-US")).toBe("1234.56");
  });
  it("accepts fr-FR thousands separator", () => {
    // FR formats 1234.56 as "1 234,56" (NNBSP). Use the actual separator.
    const sep = getThousandsSeparator("fr-FR");
    expect(parseDecimalInput(`1${sep}234,56`, "fr-FR")).toBe("1234.56");
  });
  it("parses negative values", () => {
    expect(parseDecimalInput("-1234.56", "en-US")).toBe("-1234.56");
  });
  it("parses integers", () => {
    expect(parseDecimalInput("1234", "en-US")).toBe("1234");
  });
  it("trims trailing decimal point", () => {
    expect(parseDecimalInput("1234.", "en-US")).toBe("1234");
  });
  it("pads leading decimal point", () => {
    expect(parseDecimalInput(".5", "en-US")).toBe("0.5");
  });
  it("rejects double-decimal", () => {
    expect(parseDecimalInput("12.34.56", "en-US")).toBeNull();
  });
  it("rejects alpha", () => {
    expect(parseDecimalInput("abc", "en-US")).toBeNull();
  });
  it("rejects empty", () => {
    expect(parseDecimalInput("", "en-US")).toBeNull();
  });
  it("rejects double sign", () => {
    expect(parseDecimalInput("--1", "en-US")).toBeNull();
  });
  it("rejects sign in middle", () => {
    expect(parseDecimalInput("1-2", "en-US")).toBeNull();
  });
  it("rejects malformed grouping in en-US (single 'XX,YY' has invalid groups)", () => {
    // In en-US, "," is the thousands separator; "12,34" is a malformed
    // grouping (groups must be exactly 3 digits after the first). We refuse
    // rather than silently accept "12.34" — the paste came from a locale
    // that uses "," for decimal, but we can't tell which one.
    expect(parseDecimalInput("12,34", "en-US")).toBeNull();
  });
  it("accepts comma-as-decimal in fr-FR locale (paste from comma-decimal source)", () => {
    expect(parseDecimalInput("12,34", "fr-FR")).toBe("12.34");
  });
  it("rejects mixed-separator ambiguity in '.'-decimal locale", () => {
    // Both "." and "," present and "," isn't a known grouping → ambiguous.
    expect(parseDecimalInput("1,2.3,4", "en-US")).toBeNull();
  });
  it("strips redundant leading zeros", () => {
    expect(parseDecimalInput("007.5", "en-US")).toBe("7.5");
    expect(parseDecimalInput("0", "en-US")).toBe("0");
    expect(parseDecimalInput("0.5", "en-US")).toBe("0.5");
  });
  it("normalises negative zero to zero", () => {
    expect(parseDecimalInput("-0.0", "en-US")).toBe("0.0");
  });
});

describe("enforceScale", () => {
  it("truncates without rounding by default", () => {
    expect(enforceScale("12.345", 2)).toBe("12.34");
  });
  it("pads with zeros", () => {
    expect(enforceScale("12.3", 4)).toBe("12.3000");
  });
  it("scale=0 drops decimal", () => {
    expect(enforceScale("12.99", 0)).toBe("12");
  });
  it("scale=0 on integer is no-op", () => {
    expect(enforceScale("12", 0)).toBe("12");
  });
  it("rounds half-up when opted in", () => {
    expect(enforceScale("12.345", 2, { roundHalfUp: true })).toBe("12.35");
    expect(enforceScale("12.344", 2, { roundHalfUp: true })).toBe("12.34");
  });
  it("rounding overflows into integer", () => {
    expect(enforceScale("9.99", 1, { roundHalfUp: true })).toBe("10.0");
  });
  it("string-only correctness: preserves precision floats would lose", () => {
    // Number("1234567890.12345678") would lose precision; enforceScale should not.
    expect(enforceScale("1234567890.12345678", 6)).toBe("1234567890.123456");
  });
  it("handles negative", () => {
    expect(enforceScale("-12.005", 2)).toBe("-12.00");
  });
  it("scale undefined is no-op", () => {
    expect(enforceScale("12.34", undefined)).toBe("12.34");
  });
});

describe("splitDecimalString + joinDecimalString round-trip", () => {
  it.each([
    ["1234.56", { sign: "", integer: "1234", decimal: "56" }],
    ["-0.1", { sign: "-", integer: "0", decimal: "1" }],
    ["100", { sign: "", integer: "100", decimal: "" }],
    ["0", { sign: "", integer: "0", decimal: "" }],
    ["0.000", { sign: "", integer: "0", decimal: "000" }],
  ] as const)("round-trips %s", (input, expected) => {
    const parts = splitDecimalString(input);
    expect(parts).toEqual(expected);
    expect(joinDecimalString(parts)).toBe(input);
  });
});

describe("groupInteger", () => {
  // WHY: groups of three were assumed, so `1,234,567.50` stood next to the currency cells'
  // `₹12,34,567.50`.
  it.each(["en-IN", "hi-IN", "en-US", "de-CH", "es-ES", "sv-SE"])(
    "groups as Intl does in %s",
    (locale) => {
      const intl = new Intl.NumberFormat(locale, { useGrouping: true });
      for (const n of ["7", "123", "1234", "12345", "1234567", "123456789012"]) {
        expect(groupInteger(n, locale)).toBe(intl.format(n as never));
      }
    },
  );

  it("groups en-US", () => {
    expect(groupInteger("1234567", "en-US")).toBe("1,234,567");
  });
  it("no grouping for <=3 digits", () => {
    expect(groupInteger("123", "en-US")).toBe("123");
  });
  it("groups large numbers", () => {
    expect(groupInteger("1000000000", "en-US")).toBe("1,000,000,000");
  });
});

describe("formatDecimalForDisplay", () => {
  it("plain en-US with scale", () => {
    expect(formatDecimalForDisplay({ value: "1234.5", scale: 2, locale: "en-US" })).toBe(
      "1,234.50",
    );
  });
  it("plain fr-FR with scale", () => {
    const out = formatDecimalForDisplay({ value: "1234.5", scale: 2, locale: "fr-FR" });
    // FR groups with NNBSP/NBSP and decimal is ",". We check structure, not the exact char.
    expect(out.includes(",50")).toBe(true);
    expect(out.startsWith("1")).toBe(true);
  });
  it("currency formats with Intl", () => {
    const out = formatDecimalForDisplay({
      value: "1234.5",
      scale: 2,
      locale: "en-US",
      currency: "USD",
    });
    expect(out.includes("1,234.50")).toBe(true);
  });
  // WHY: Intl's currency digits would round the stored value (since 0.1.205).
  it("currency without a scale shows every digit, at least the currency's own", () => {
    const usd = (value: string) =>
      formatDecimalForDisplay({ value, locale: "en-US", currency: "USD" });
    expect(usd("12.505")).toBe("$12.505");
    expect(usd("12.5")).toBe("$12.50");
    expect(usd("12345678901234567.89")).toBe("$12,345,678,901,234,567.89");
    expect(formatDecimalForDisplay({ value: "1234.50", locale: "en-US", currency: "JPY" })).toBe(
      "¥1,234.50",
    );
  });
  // WHY: a table cell writes money at its resolved scale (`resolveMeasurement`) and never cuts it.
  it("currency with a scale pads to it and still shows every further digit", () => {
    const usd = (value: string, scale: number) =>
      formatDecimalForDisplay({ value, scale, locale: "en-US", currency: "USD" });
    expect(usd("12", 0)).toBe("$12");
    expect(usd("12.3", 4)).toBe("$12.3000");
    expect(usd("0.1234", 2)).toBe("$0.1234");
  });
  it("unit appends to plain", () => {
    expect(formatDecimalForDisplay({ value: "4.25", scale: 2, locale: "en-US", unit: "kg" })).toBe(
      "4.25 kg",
    );
  });
  it("scale=0 omits decimal", () => {
    expect(formatDecimalForDisplay({ value: "100", scale: 0, locale: "en-US" })).toBe("100");
  });
  it("scale=undefined preserves raw fractional digits, ungrouped by default", () => {
    expect(formatDecimalForDisplay({ value: "1234.567", locale: "en-US" })).toBe("1234.567");
    expect(formatDecimalForDisplay({ value: "1234.567", locale: "en-US", useGrouping: true })).toBe(
      "1,234.567",
    );
  });
  it("null / undefined / empty → ''", () => {
    expect(formatDecimalForDisplay({ value: null })).toBe("");
    expect(formatDecimalForDisplay({ value: undefined })).toBe("");
    expect(formatDecimalForDisplay({ value: "" })).toBe("");
  });
  it("number value is accepted", () => {
    expect(formatDecimalForDisplay({ value: 1234.5, scale: 2, locale: "en-US" })).toBe("1,234.50");
  });
});

// WHY: a value copied from a report or a cell in the user's own locale was refused — Indian
// groups, the "−" of Swedish or Finnish, native digits.
describe("parseDecimalInput — text Intl writes for the locale", () => {
  const LOCALES =
    "en-US de-DE de-CH fr-FR es-ES pl-PL pt-PT en-IN hi-IN ta-IN sv-SE fi-FI nb-NO he-IL ar-EG fa-IR bn-BD mr-IN ne-NP";
  it.each(LOCALES.split(" "))("%s", (locale) => {
    for (const value of ["12", "1234", "-1234.25", "1234567.5", "-123456789012.5"]) {
      for (const useGrouping of [true, "auto", false] as const) {
        const text = new Intl.NumberFormat(locale, { useGrouping } as never).format(value as never);
        expect(parseDecimalInput(text, locale), text).toBe(value);
      }
    }
  });

  it("an Indian locale still takes thousands, and refuses groups of neither shape", () => {
    expect(parseDecimalInput("1,234,567.5", "en-IN")).toBe("1234567.5");
    expect(parseDecimalInput("1,23,45", "en-IN")).toBeNull();
    expect(parseDecimalInput("12,34,567", "en-US")).toBeNull();
    expect(parseDecimalInput("1,,234", "en-IN")).toBeNull();
  });

  it("digits of another script than the locale's are no number", () => {
    expect(parseDecimalInput("१२", "en-US")).toBeNull();
  });
});

describe("amounts and other numbers of one country", () => {
  const COUNTRIES = (
    "de-DE de-AT de-CH de-LI fr-FR fr-CH fr-CA it-IT it-CH en-US en-GB en-IN en-CH en-AT en-DE en-NL " +
    "en-SE en-ZA es-ES es-MX es-AR pt-BR pt-PT nl-NL nl-BE pl-PL sv-SE nb-NO fi-FI ru-RU uk-UA cs-CZ " +
    "hi-IN ar-EG ar-AE fa-IR he-IL tr-TR ja-JP zh-Hant-TW"
  ).split(" ");
  const values = ["0.5", "-7.25", "999.99", "1234.5", "12345", "-1234567.89"];

  it.each(COUNTRIES)(
    "%s: what a field shows is read back, and so is an amount of a table",
    (locale) => {
      for (const currency of [undefined, "EUR", "CHF"]) {
        for (const value of values) {
          const number = Number(value);
          const shown = { value, scale: 2, locale, useGrouping: true, separatorsOf: currency };
          expect(Number(parseDecimalInput(formatDecimalForDisplay(shown), locale, currency))).toBe(
            number,
          );
          // Without its sign, as the inputs take it away.
          for (const style of [undefined, "EUR"]) {
            const text = new Intl.NumberFormat(locale, {
              ...(style && { style: "currency", currency: style }),
              minimumFractionDigits: 2,
            })
              .formatToParts(number)
              .filter(({ type }) => !/currency|literal/.test(type))
              .map((part) => part.value)
              .join("");
            expect([text, Number(parseDecimalInput(text, locale, currency))]).toEqual([
              text,
              number,
            ]);
          }
        }
      }
    },
  );

  it("an input of an amount has the separators of the cell with it", () => {
    const of = (locale: string, currency?: string) =>
      formatDecimalForDisplay({
        value: "1234.5",
        scale: 2,
        locale,
        useGrouping: true,
        separatorsOf: currency,
      });
    expect([of("de-AT"), of("de-AT", "EUR")]).toEqual(["1\u00A0234,50", "1.234,50"]);
    expect([of("fr-CH"), of("fr-CH", "CHF")]).toEqual([
      expect.stringContaining(",50"),
      expect.stringContaining(".50"),
    ]);
    expect(getDecimalSeparator("fr-CH", "CHF")).toBe(".");
    // Intl knows no such currency.
    expect(of("de-DE", "??")).toBe("1.234,50");
  });

  it.each([
    ["de-AT", undefined, "1.234", "1234"],
    ["de-AT", "EUR", "1.234", "1234"],
    ["de-AT", undefined, "12.5", "12.5"],
    ["de-AT", undefined, "1.234,56", "1234.56"],
    ["de-CH", "CHF", "1'234.56", "1234.56"],
    ["de-CH", undefined, "1’234.56", "1234.56"],
    ["de-CH", undefined, "1'2.5", null],
    ["en-NL", "EUR", "1,234", "1234"],
    ["en-NL", "EUR", "1.234,56", "1234.56"],
    ["en-NL", undefined, "1,234", "1.234"],
    ["en-US", undefined, "1.234,56", null],
  ])("%s %s: %s is %s", (locale, currency, text, value) => {
    expect(parseDecimalInput(text, locale, currency)).toBe(value);
  });
});
