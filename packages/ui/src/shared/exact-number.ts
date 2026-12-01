import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";

/**
 * Whether `prop` holds an exact number as text — a `decimal`, or a `long`
 * (64-bit integer; since 0.1.205): its value is a numeric string end to end,
 * never a JS number, which would round it.
 */
export function isExactNumberText(prop: TAtscriptAnnotatedType | undefined): boolean {
  const t = prop?.type;
  return t?.kind === "" && (t.designType === "decimal" || t.designType === "long");
}
