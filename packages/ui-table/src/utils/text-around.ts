import type { UiT, UiTextParams } from "@atscript/ui";

const MARK = "\u0000";
/** In place of a number: longer than any other in the text. */
const MARK_NUMBER = 987_654_321;
/** A number as any locale writes it: `1,082`, `1 082`, `1'082`, `10,82,000`. */
const NUMBER = /\p{Nd}+(?:[.,'’٬\s]\p{Nd}{2,3}(?!\p{Nd}))*/gu;

/**
 * A UI text with one param rendered as markup (a count in a badge, a search
 * term in a code span): `[before, value, after]`. The text is worded with the
 * real value (a translator can pick a plural form); the param is located
 * where the text template puts it, else at the value's first occurrence. A
 * number is written by the text, so it is looked for as it reads there.
 * `value` is `""` when the translation leaves it out.
 */
export function textAround(
  t: UiT,
  code: string,
  name: string,
  params: UiTextParams,
): [before: string, value: string, after: string] {
  const text = t(code, params);
  const value = params[name];
  if (typeof value === "number") {
    const marked = t(code, { ...params, [name]: MARK_NUMBER });
    return aroundNumber(text, marked);
  }
  const shown = String(value as string);
  const at = t(code, { ...params, [name]: MARK }).indexOf(MARK);
  const start = at >= 0 && text.startsWith(shown, at) ? at : text.indexOf(shown);
  return start < 0
    ? [text, "", ""]
    : [text.slice(0, start), shown, text.slice(start + shown.length)];
}

/** Around the number of `text` that stands where the longest one does in `marked`. */
function aroundNumber(text: string, marked: string): [string, string, string] {
  const lengths = [...marked.matchAll(NUMBER)].map(([one]) => one.length);
  const found = [...text.matchAll(NUMBER)][lengths.indexOf(Math.max(...lengths))];
  if (!found) return [text, "", ""];
  const [shown] = found;
  return [text.slice(0, found.index), shown, text.slice(found.index + shown.length)];
}
