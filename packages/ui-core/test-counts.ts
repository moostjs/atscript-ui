import { setUiLocale, type UiTranslate } from "@atscript/ui";
import { AS_UI_MESSAGES } from "@atscript/ui/messages";
import { afterEach, beforeEach, expect } from "vitest";

/**
 * Of every package whose texts say how many: a caller gives the number itself, `{ count: 1082 }`,
 * for the word forms of an app's translator, and the text writes "1,082". A test that shows a text
 * with a number made ready by its caller fails here. The placeholders are `COUNTS` of `@atscript/ui`.
 */
const COUNT = /\{(count|shown|max|limit|total)\}/g;
/** Where `{total}` is a sum with its currency, or the name of one. */
const SUMS = /^UI_(CHART|KPI)_/;
/** More than the server tells: "100+". */
const OPEN = /^\d+\+$/;

const found = new Set<string>();

const check: UiTranslate = (id, params) => {
  const text = AS_UI_MESSAGES[id as keyof typeof AS_UI_MESSAGES] ?? "";
  for (const [, name] of text.matchAll(COUNT)) {
    const value = params?.[name!];
    if (typeof value === "number" || (name === "total" && SUMS.test(id))) continue;
    if (!OPEN.test(String(value))) found.add(`${id}: ${name} is ${JSON.stringify(value)}`);
  }
  return undefined;
};

beforeEach(() => setUiLocale(undefined, check));
afterEach(() => {
  const all = [...found];
  found.clear();
  expect(all).toEqual([]);
});
