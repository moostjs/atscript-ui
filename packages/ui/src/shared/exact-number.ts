import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";

/**
 * Whether `prop` holds an exact number as text — a `decimal`, or a `long`
 * (64-bit integer): its value is a numeric string end to end,
 * never a JS number, which would round it.
 */
export function isExactNumberText(prop: TAtscriptAnnotatedType | undefined): boolean {
  const t = prop?.type;
  return t?.kind === "" && (t.designType === "decimal" || t.designType === "long");
}

/**
 * Whether `prop` holds a number of any kind — a `number` or an {@link isExactNumberText | exact}
 * one — and not one given number (a literal).
 */
export function isNumberValue(prop: TAtscriptAnnotatedType): boolean {
  const t = prop.type;
  if (t.kind !== "" || t.value !== undefined) return false;
  return t.designType === "number" || isExactNumberText(prop);
}
