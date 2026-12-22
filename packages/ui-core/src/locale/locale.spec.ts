import { getUiTexts, setUiLocale } from "@atscript/ui";
import { afterEach, describe, expect, it } from "vitest";
import { nextTick, ref } from "vue";
import { createAppTexts, createUiLocaleKey } from "../locale";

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
