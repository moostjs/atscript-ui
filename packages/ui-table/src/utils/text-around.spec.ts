import { describe, expect, it } from "vitest";
import { createUiTexts, type UiT } from "@atscript/ui";
import { textAround } from "./text-around";

const plural: UiT = (_id, p) =>
  `${String(p?.count)} von ${String(p?.total)} Spalte${p?.count === 1 ? "" : "n"} sichtbar`;
const reordered: UiT = (_id, p) =>
  `Von ${String(p?.total)} Spalten sind ${String(p?.count)} sichtbar`;

describe("textAround", () => {
  it("words the text with the real value, so a translator can pick a plural form", () => {
    expect(textAround(plural, "UI_TABLE_COLUMNS_VISIBLE", "count", { count: 1, total: 3 })).toEqual(
      ["", "1", " von 3 Spalte sichtbar"],
    );
  });

  it("finds the param where the template puts it, even when the value repeats", () => {
    expect(textAround(reordered, "X", "count", { count: 3, total: 3 })).toEqual([
      "Von 3 Spalten sind ",
      "3",
      " sichtbar",
    ]);
  });

  it("the whole text when the translation leaves the param out", () => {
    expect(textAround(() => "Keine Treffer", "X", "term", { term: "zz" })).toEqual([
      "Keine Treffer",
      "",
      "",
    ]);
  });

  it("finds a number as the text writes it, and gives the translator nothing but numbers", () => {
    const code = "UI_TABLE_COLUMNS_VISIBLE";
    const inLocale = (locale: string) => createUiTexts({ locale: () => locale }).t;
    const of = (t: UiT, count: number, total: number) =>
      textAround(t, code, "count", { count, total });
    expect(of(inLocale("en"), 1082, 1082)).toEqual(["", "1,082", " of 1,082 columns visible"]);
    expect(of(inLocale("de"), 1082, 5)).toEqual(["", "1.082", " of 5 columns visible"]);
    expect(of(inLocale("hi-IN"), 1_082_000, 5)[1]).toBe("10,82,000");
    const seen = new Set<string>();
    const app: UiT = (_id, params) => {
      seen.add(typeof params!.count);
      return `Von ${String(params!.total)} sind ${(params!.count as number).toLocaleString("fr")} da`;
    };
    expect(of(app, 1082, 5)).toEqual(["Von 5 sind ", "1\u202F082", " da"]);
    expect([...seen]).toEqual(["number"]);
  });
});
