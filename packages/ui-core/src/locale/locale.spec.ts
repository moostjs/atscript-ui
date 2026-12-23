import { getUiTexts, setUiLocale, type UiT } from "@atscript/ui";
import { afterEach, describe, expect, it } from "vitest";
import { nextTick, ref } from "vue";
import { createAppTexts, createUiLocaleKey, getAsServedTexts } from "../locale";

afterEach(() => setUiLocale(undefined));

describe("createAppTexts", () => {
  it("only a started app's texts are what code outside components reads", () => {
    const before = getUiTexts();
    const app = createAppTexts({ locale: () => "de" });
    expect(getUiTexts()).toBe(before);

    for (let run = 0; run < 2; run++) {
      const stop = app.start();
      expect(getUiTexts()).toBe(app.texts);
      stop();
      expect(getUiTexts()).toBe(before);
    }
  });
});

describe("createAppTexts, its revision", () => {
  it("is another one after a switch of the locale and after served texts", () => {
    const locale = ref("en");
    const { texts, revision } = createAppTexts({ locale: () => locale.value });
    const first = revision.value;
    texts.t("UI_CANCEL");
    expect(revision.value).toBe(first);
    locale.value = "de";
    const second = revision.value;
    expect(second).not.toBe(first);
    texts.merge("de", { UI_CANCEL: "Abbrechen" });
    expect(revision.value).not.toBe(second);
    expect(texts.t("UI_CANCEL")).toBe("Abbrechen");
  });
});

describe("createAppTexts, on a server", () => {
  it.each(["UI_FORM_ITEMS_COUNT", "UI_FORM_ITEMS_COUNT_ONE"])(
    "the browser shows the count of one row as the server rendered it, with %s served",
    (served) => {
      const one = (texts: { t: UiT }) => texts.t("UI_FORM_ITEMS_COUNT_ONE", { count: 1 });
      const render = (early: boolean) => {
        const ssrContext = {};
        const { texts } = createAppTexts({ locale: () => "de", ssrContext });
        const serve = () => texts.merge("de", { [served]: "{count} von hier" });
        if (early) serve();
        const shown = one(texts);
        if (!early) serve();
        expect(one(texts)).toBe(shown);
        const browser = createAppTexts({
          locale: () => "de",
          served: getAsServedTexts(ssrContext),
        });
        expect(one(browser.texts)).toBe(shown);
        return shown;
      };
      expect(render(true)).toBe("1 von hier");
      expect(render(false)).toBe("1 item");
    },
  );
});

describe("createUiLocaleKey", () => {
  it("follows the texts' locale and `setUiLocale` while started, and catches up on a start", async () => {
    const locale = ref("en");
    const provided = createUiLocaleKey({ locale: () => locale.value });
    const global = createUiLocaleKey(getUiTexts());
    const switchTo = async (to: string) => {
      locale.value = to;
      setUiLocale(to);
      await nextTick();
      return [provided.key.value, global.key.value];
    };
    expect(await switchTo("de")).toEqual(["en", undefined]);

    const stops = [provided.start(), global.start()];
    expect([provided.key.value, global.key.value]).toEqual(["de", "de"]);
    expect(await switchTo("fr")).toEqual(["fr", "fr"]);

    for (const stop of stops) stop();
    expect(await switchTo("ja")).toEqual(["fr", "fr"]);
  });
});
