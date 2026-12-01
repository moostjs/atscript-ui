import type { TOptionalMode } from "@atscript/ui";

/**
 * Whether an input shows the optional tri-state — the "Not set" placeholder and
 * the unset × (since 0.1.205): an optional field in the `"technical"` mode. An
 * optional field without `optionalMode` is `"business"`: a plain input.
 */
export function isTriState(props: {
  optional?: boolean | undefined;
  optionalMode?: TOptionalMode | undefined;
}): boolean {
  return !!props.optional && props.optionalMode === "technical";
}

/**
 * Match the input shape on commit: `null`/`undefined` model → write the
 * canonical string (first-ever commit); pre-existing string → string;
 * pre-existing number → number (caller opted into float; the precision
 * loss is on them).
 *
 * Shared by `useAsDecimal` and `useAsNumber`. Not exported from the
 * package barrel — internal helper, no public surface.
 */
export function preserveShape(
  original: string | number | null | undefined,
  normalized: string,
): string | number {
  if (original === null || original === undefined) return normalized;
  if (typeof original === "string") return normalized;
  return Number(normalized);
}

/**
 * The one loaded row holding `value` in `field` — `undefined` when none does or
 * when several do (a dictionary whose key has more members than the committed
 * field): the value is then committed without a row, so no fill guesses one.
 */
export function soleRow(
  rows: readonly Record<string, unknown>[],
  field: string,
  value: unknown,
): Record<string, unknown> | undefined {
  let found: Record<string, unknown> | undefined;
  for (const row of rows) {
    if (row[field] !== value) continue;
    if (found) return undefined;
    found = row;
  }
  return found;
}
