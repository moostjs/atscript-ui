/**
 * Typed forms of filter text — the helpers behind both the filter input (which
 * validates what a user types) and the query encoder (which types what a URL
 * or a preset carried), so a value means the same wherever it came from.
 * Numeric text is typed by `@atscript/ui`'s `coerceNumericText` (the value
 * help's searches type it the same way).
 */
export { coerceNumericText, isNumericText } from "@atscript/ui";

/** `true` / `false` (case-insensitive) as a boolean; `undefined` for anything else. */
export function coerceBoolean(raw: unknown): boolean | undefined {
  if (typeof raw === "boolean") return raw;
  if (typeof raw !== "string") return undefined;
  const lower = raw.trim().toLowerCase();
  if (lower === "true") return true;
  if (lower === "false") return false;
  return undefined;
}
