import { afterEach, describe, expect, it, vi } from "vitest";
import { formatLocaleOf } from "./format-locale";
import { createUiTexts } from "./ui-texts";

afterEach(() => void vi.unstubAllGlobals());

describe("formatLocaleOf", () => {
  it.each([
    ["en", "en-GB", "en-GB", "the country of the user"],
    ["de", "de-CH", "de-CH", ""],
    ["es", "es-419", "es-419", "a part of the world is a region as well"],
    ["en-US", "en-GB", "en-US", "the app names a country"],
    ["en", "de-DE", "en", "another language"],
    ["en", "nl-NL en-GB", "en-GB", "not only the first language"],
    ["en", "en en-AU en-GB", "en-AU", "the first with a country"],
    ["en", "", "en", "a server"],
    ["zh-Hant", "zh-TW", "zh-Hant-TW", "Taiwan writes Hant"],
    ["zh", "zh-TW", "zh", "and zh alone is Hans"],
    ["zh", "zh-SG", "zh-SG", ""],
    ["zh-Hant", "zh-CN zh-HK", "zh-Hant-HK", ""],
    ["sr-Latn", "sr-RS", "sr-Latn", "a script is no country"],
    ["sr-Latn", "sr-RS sr-Latn-RS", "sr-Latn-RS", ""],
    ["sr", "sr-Latn-RS", "sr", ""],
    ["ar-u-nu-latn", "ar-EG", "ar-EG-u-nu-latn", "what else the app says stays"],
    ["en", "en_GB x en-IE", "en-IE", "a tag that is none"],
  ])("%s for a browser in %s: %s %s", (app, browser, expected) => {
    expect(formatLocaleOf(app, browser ? browser.split(" ") : [])).toBe(expected);
  });

  it("without a locale, or with one that Intl does not know: the runtime's", () => {
    for (const app of [undefined, "", "de_DE", "german, please"]) {
      expect(formatLocaleOf(app, ["de-CH"])).toBeUndefined();
    }
  });

  it("asks the browser, and follows it", () => {
    vi.stubGlobal("navigator", { language: "nl-NL", languages: ["nl-NL", "en-GB"] });
    // Node has a `navigator`, too: without a window it is a server.
    expect(formatLocaleOf("en")).toBe("en");
    vi.stubGlobal("window", {});
    expect(formatLocaleOf("en")).toBe("en-GB");
    vi.stubGlobal("navigator", { language: "en-IE", languages: ["en-IE"] });
    expect(formatLocaleOf("en")).toBe("en-IE");
  });

  it("numbers in texts go by it, words and the translator by the app", () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", { languages: ["de-CH"] });
    const asked: unknown[] = [];
    const { t, locale, merge } = createUiTexts({
      locale: () => "de",
      translate: () => (_id, _params, at) => void asked.push(at),
    });
    merge("de", { UI_TABLE_ROWS: "{count} Zeilen" });
    expect(t("UI_TABLE_ROWS", { count: 1082 })).toMatch(/^1['’]082 Zeilen$/);
    expect([locale(), ...asked]).toEqual(["de", "de"]);
  });
});
