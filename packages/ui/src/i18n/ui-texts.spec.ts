import { afterEach, describe, expect, it, vi } from "vitest";
import { AS_UI_MESSAGES } from "../messages";
import {
  activateUiTexts,
  COUNTS,
  createUiTexts,
  getUiTexts,
  olderCodeOf,
  setUiLocale,
  type UiT,
} from "./ui-texts";

/** The active UI texts' `t`, read per call. */
const uiT: UiT = (id, params) => getUiTexts().t(id, params);

function texts(locale: string | undefined, translate?: Parameters<typeof setUiLocale>[1]) {
  let current = locale;
  const t = createUiTexts({ locale: () => current, translate: () => translate });
  return Object.assign(t, { setLocale: (l: string | undefined) => (current = l) });
}

afterEach(() => setUiLocale(undefined));

describe("UI texts — lookup order", () => {
  it("English from AS_UI_MESSAGES, filled in one pass; an unknown id is itself", () => {
    const { t } = texts(undefined);
    expect(t("UI_CANCEL")).toBe("Cancel");
    expect(t("UI_FORM_ADD", { item: "address" })).toBe("Add address");
    // a filled-in value is never filled again; a missing param stays a placeholder
    expect(t("UI_FORM_ADD", { item: "{item}" })).toBe("Add {item}");
    expect(t("UI_FORM_SWITCH_TYPE")).toBe("Switch type — current: {type}");
    expect(t("UI_FILTER_CHIP_IN", { field: "Status", values: ["a", "b"] })).toBe(
      "Status is one of a, b",
    );
    expect(t("Plain literal text")).toBe("Plain literal text");
    expect(t("constructor")).toBe("constructor");
  });

  it("served texts of the current locale win over English, codes and literal texts alike", () => {
    const de = texts("de");
    de.merge("de", { UI_FORM_ADD: "{item} hinzufügen", Active: "Aktiv", ignored: 3 });
    expect(de.t("UI_FORM_ADD", { item: "Adresse" })).toBe("Adresse hinzufügen");
    expect(de.t("Active")).toBe("Aktiv");
    expect(de.t("UI_CANCEL")).toBe("Cancel");
    expect(de.t("ignored")).toBe("ignored");
    de.setLocale("fr");
    expect(de.t("UI_FORM_ADD", { item: "x" })).toBe("Add x");
  });

  it("the app's translator comes first, its text final; undefined falls back", () => {
    const seen: unknown[] = [];
    const de = texts("de", (id, params, locale) => {
      seen.push([id, params, locale]);
      return id === "UI_CANCEL" ? "Abbrechen {x}" : undefined;
    });
    de.merge("de", { UI_SAVE: "Speichern" });
    expect(de.t("UI_CANCEL", { x: 1 })).toBe("Abbrechen {x}");
    expect(de.t("UI_SAVE")).toBe("Speichern");
    expect(de.t("UI_CLOSE")).toBe("Close");
    expect(seen[0]).toEqual(["UI_CANCEL", { x: 1 }, "de"]);
  });

  // An app that translated the count before there was a code for one row.
  it("the count of one row takes the app's text for the count, where it has none for one", () => {
    const one = (app: { t: UiT }) => app.t("UI_FORM_ITEMS_COUNT_ONE", { count: 1 });
    expect(one(texts("de"))).toBe("1 item");

    const served = texts("de");
    served.merge("de", { UI_FORM_ITEMS_COUNT: "{count} Einträge" });
    expect(one(served)).toBe("1 Einträge");
    served.setLocale("fr");
    expect(one(served)).toBe("1 item");
    served.setLocale("de");
    served.merge("de", { UI_FORM_ITEMS_COUNT_ONE: "{count} Eintrag" });
    expect(one(served)).toBe("1 Eintrag");

    const translated = texts("de", (id, params) =>
      id === "UI_FORM_ITEMS_COUNT" ? `${String(params?.count)} Einträge` : id,
    );
    expect(one(translated)).toBe("1 Einträge");
    // the translator has no text for one row, the server has: that is the more exact one
    translated.merge("de", { UI_FORM_ITEMS_COUNT_ONE: "{count} Eintrag" });
    expect(one(translated)).toBe("1 Eintrag");
  });

  it("so does every other text for one, but not a code of the app's own", () => {
    const { t, merge } = texts("de");
    const codes = Object.keys(AS_UI_MESSAGES).filter((code) => code.endsWith("_ONE"));
    expect(codes.length).toBeGreaterThan(5);
    const many = codes.map((code) => olderCodeOf(code)!);
    expect(many.filter((code) => !Object.hasOwn(AS_UI_MESSAGES, code))).toEqual([]);
    expect(olderCodeOf("UI_ACTION_DELETE_ONE")).toBe("UI_ACTION_DELETE_MANY");
    merge("de", { ...Object.fromEntries(many.map((code) => [code, code])), SHOP: "Laden" });
    expect(codes.map((code) => t(code))).toEqual(many);
    expect(t("SHOP_ONE")).toBe("SHOP_ONE");
  });

  // WHY: an app had translated the text for a missing answer that workflows had first, and then read English.
  it("a missing answer takes the older text of workflows where the app has only that one", () => {
    const { t, merge } = texts("de");
    expect(t("UI_OFFLINE_NOT_SENT")).toBe(AS_UI_MESSAGES.UI_OFFLINE_NOT_SENT);
    merge("de", { UI_WF_NETWORK_ERROR: "Netzwerkfehler" });
    expect(t("UI_OFFLINE_NOT_SENT")).toBe("Netzwerkfehler");
    merge("de", { UI_OFFLINE_NOT_SENT: "Der Server hat nicht geantwortet." });
    expect(t("UI_OFFLINE_NOT_SENT")).toBe("Der Server hat nicht geantwortet.");
    expect(t("UI_WF_NETWORK_ERROR")).toBe("Netzwerkfehler");
  });

  it("a throwing translator falls back (logged once)", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { t } = texts("de", () => {
      throw new Error("boom");
    });
    expect(t("UI_CANCEL")).toBe("Cancel");
    expect(t("UI_SAVE")).toBe("Save");
    expect(error).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });
});

describe("UI texts — numbers", () => {
  const placeholders = Object.entries(AS_UI_MESSAGES).flatMap(([code, text]) =>
    [...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => ({ code, name: name! })),
  );
  /** What `{total}` is in a chart and a tile: a sum with its currency, or the name of one. */
  const isSum = (code: string) => /^UI_(CHART|KPI)_/.test(code);
  const counts = placeholders.filter(
    ({ code, name }) => COUNTS.has(name) && !(name === "total" && isSum(code)),
  );

  it("a new placeholder is in COUNTS if it says how many, else here", () => {
    const texts = `action change columns condition currency date field fields filter from group item
      label name period query question reason record rows term time to type value values`;
    // Plain, should a caller give a number: a year, a place in a list, a countdown.
    const plainNumbers = "n quarter seconds year";
    const known = new Set([...COUNTS, ...texts.split(/\s+/), ...plainNumbers.split(" ")]);
    expect(placeholders.filter(({ name }) => !known.has(name))).toEqual([]);
  });

  it.each(counts)("$code: the app gets {$name} as a number, our text writes it", (one) => {
    const { code, name } = one;
    const names = placeholders.filter((other) => other.code === code).map((other) => other.name);
    const params = Object.fromEntries(names.map((other) => [other, "?"]));
    const seen: unknown[] = [];
    const app = texts("de", (id, given) => {
      if (id === code) seen.push(given?.[name]);
      return undefined;
    });
    expect(app.t(code, { ...params, [name]: 1082 })).toContain("1.082");
    expect(seen).toEqual([1082]);
    expect(app.t(code, { ...params, [name]: "100+" })).toContain("100+");
    app.merge("de", { [code]: `<{${name}}>` });
    expect(app.t(code, { [name]: 1082 })).toBe("<1.082>");
    expect(app.t(code, { [name]: 1082 }, "en-IN")).toBe("<1,082>");
    expect(app.t(code, { [name]: 1_082_000 }, "en-IN")).toBe("<10,82,000>");
  });

  it("a year, an id and a place stay plain, and so do the numbers of an app's own text", () => {
    const { t } = texts("en");
    expect(t("UI_GROUP_QUARTER", { quarter: 1, year: 2026 })).toBe("Q1 2026");
    expect(t("UI_FILTER_CHIP", { field: "ID", condition: "is", value: 48210 })).toBe("ID is 48210");
    expect(t("UI_FILTER_CHIP_BETWEEN", { field: "Year", from: 1999, to: 2026 })).toBe(
      "Year: 1999 – 2026",
    );
    expect(t("Not before {max}", { max: 2030 })).toBe("Not before 2030");
    const served = texts("en");
    served.merge("en", { MAX: "At most {max}" });
    expect(served.t("MAX", { max: 2030 })).toBe("At most 2030");
  });

  it("a locale that Intl does not know breaks no text", () => {
    expect(texts("de_DE").t("UI_TABLE_ROWS", { count: 5 })).toBe("5 rows");
  });

  it("no English text says rows of one", () => {
    const withOne = new Set(Object.keys(AS_UI_MESSAGES).flatMap((code) => olderCodeOf(code) ?? []));
    const nouns = /\{(count|shown|limit)\}( more| of \{total\})? \w+s\b/;
    const alone = Object.entries(AS_UI_MESSAGES)
      .filter(([code, text]) => nouns.test(text) && !withOne.has(code) && !olderCodeOf(code))
      .map(([code]) => code);
    // One of eight columns; the others are never one.
    expect(alone).toEqual([
      "UI_TABLE_COLUMNS_VISIBLE",
      "UI_GROUP_OPEN_ALL_STOPPED",
      "UI_FILTER_VALUES_COUNT",
      "UI_FILTER_PASTE_TOO_MANY",
      "UI_FILTER_CHIP_COUNT",
      "UI_FILTER_DAYS_AGO",
      "UI_FILTER_WEEKS_AGO",
      "UI_FILTER_MONTHS_AGO",
      "UI_FILTER_YEARS_AGO",
      "UI_PRESET_CHANGES_FAILED",
    ]);
  });
});

describe("UI texts — served dicts per locale", () => {
  it("an answer for a previous locale merges into that locale, never the current one", () => {
    const app = texts("de");
    // request sent while the locale was "de"; the user switched to "fr" before it answered
    app.setLocale("fr");
    app.merge("de", { UI_CANCEL: "Abbrechen" });
    expect(app.t("UI_CANCEL")).toBe("Cancel");
    app.setLocale("de");
    expect(app.t("UI_CANCEL")).toBe("Abbrechen");
  });

  it("merges add to a locale's dict and replace the holder only on change", () => {
    const dicts = { value: {} as Record<string, Record<string, string>> };
    const app = createUiTexts({ locale: () => "de", dicts });
    app.merge("de", { UI_CANCEL: "Abbrechen" });
    const first = dicts.value;
    app.merge("de", { UI_SAVE: "Speichern" });
    expect(dicts.value).not.toBe(first);
    expect(app.t("UI_CANCEL")).toBe("Abbrechen");
    expect(app.t("UI_SAVE")).toBe("Speichern");
    const second = dicts.value;
    app.merge("de", { UI_SAVE: "Speichern" });
    app.merge("de", undefined);
    app.merge("de", "nope");
    expect(dicts.value).toBe(second);
  });

  it("no locale is its own dict", () => {
    const app = texts(undefined);
    app.merge(undefined, { UI_CANCEL: "Abbrechen" });
    expect(app.t("UI_CANCEL")).toBe("Abbrechen");
    app.setLocale("en");
    expect(app.t("UI_CANCEL")).toBe("Cancel");
  });
});

describe("UI texts — the global source", () => {
  it("setUiLocale sets the locale and translator uiT reads", () => {
    expect(uiT("UI_YES")).toBe("Yes");
    setUiLocale("de", (id, _p, locale) => (id === "UI_YES" && locale === "de" ? "Ja" : undefined));
    expect(uiT("UI_YES")).toBe("Ja");
    expect(getUiTexts().locale()).toBe("de");
    setUiLocale(undefined);
    expect(uiT("UI_YES")).toBe("Yes");
  });

  it("an activated source replaces the global one until undone", () => {
    const app = texts("de", (id) => (id === "UI_NO" ? "Nein" : undefined));
    const undo = activateUiTexts(app);
    expect(uiT("UI_NO")).toBe("Nein");
    expect(getUiTexts()).toBe(app);
    undo();
    expect(uiT("UI_NO")).toBe("No");
  });

  it("every catalog entry is a string", () => {
    for (const [code, text] of Object.entries(AS_UI_MESSAGES)) {
      expect(code).toMatch(/^UI_[A-Z0-9_]+$/);
      expect(typeof text).toBe("string");
    }
    expect(Object.isFrozen(AS_UI_MESSAGES)).toBe(true);
  });
});

describe("UI texts — round 2", () => {
  it("a translator answering a missing key with the key itself counts as untranslated", () => {
    // i18next / vue-i18n return the key for a key they don't have
    const app = texts("de", (id) => (id === "UI_SAVE" ? "Speichern" : id));
    app.merge("de", { UI_CLOSE: "Schließen" });
    expect(app.t("UI_SAVE")).toBe("Speichern");
    expect(app.t("UI_CANCEL")).toBe("Cancel");
    expect(app.t("UI_CLOSE")).toBe("Schließen");
  });

  it("activations stack: undoing one gives the most recent remaining one back", () => {
    const a = texts("de", (id) => (id === "UI_YES" ? "Ja" : undefined));
    const b = texts("fr", (id) => (id === "UI_YES" ? "Oui" : undefined));
    const undoA = activateUiTexts(a);
    const undoB = activateUiTexts(b);
    expect(uiT("UI_YES")).toBe("Oui");
    undoB();
    expect(uiT("UI_YES")).toBe("Ja");
    undoB(); // idempotent
    expect(getUiTexts()).toBe(a);
    const undoB2 = activateUiTexts(b);
    undoA(); // out of order
    expect(uiT("UI_YES")).toBe("Oui");
    undoB2();
    expect(uiT("UI_YES")).toBe("Yes");
  });
});
