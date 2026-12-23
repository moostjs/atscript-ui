import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";

/** What makes the server treat a `number` column as an integer (as the db layer does), beside the `int` tag. */
const INTEGER_META = [
  "expect.int",
  "db.default.increment",
  "db.default.now",
  "db.agg.count",
  "db.agg.countDistinct",
] as const;

/** Whether `prop`, a `number`, holds whole numbers only. */
export function isIntegerNumber(prop: TAtscriptAnnotatedType): boolean {
  const t = prop.type;
  return (
    (t.kind === "" && t.tags?.has("int")) || INTEGER_META.some((k) => prop.metadata.has(k as never))
  );
}
