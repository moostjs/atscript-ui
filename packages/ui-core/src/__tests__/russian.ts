import type { UiTranslate } from "@atscript/ui";

const ROWS: Record<string, string> = { one: "строка", few: "строки", many: "строк" };
const rules = new Intl.PluralRules("ru");

/** An app's own word forms, as a library for translations has them: they need the number. */
export const russian: UiTranslate = (id, params) => {
  if (id !== "UI_EXPORT_ROWS") return undefined;
  const { count } = params as { count: number };
  if (typeof count !== "number") throw new TypeError("The count is no number.");
  return `${count.toLocaleString("ru")} ${ROWS[rules.select(count)]}`;
};

export const RUSSIAN_ROWS: [count: number, text: string][] = [
  [1, "1 строка"],
  [2, "2 строки"],
  [5, "5 строк"],
  [21, "21 строка"],
  [1082, "1\u00A0082 строки"],
];
