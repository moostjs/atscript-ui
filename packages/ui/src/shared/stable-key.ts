/**
 * A stable string for any JSON-like value: object keys sorted at every depth,
 * `RegExp` and `Date` values spelled out (plain `JSON.stringify` would
 * collapse every regex to `{}`). Structurally equal values produce the same
 * string whatever their key order, so a change of it means a real change.
 * Reading it traverses reactive objects, so it also tracks in-place edits.
 *
 * @internal Shared with `@atscript/ui-table` and `@atscript/vue-table`.
 */
export function stableValueKey(value: unknown): string {
  return JSON.stringify(value, function (key, val: unknown) {
    // `this[key]` is the raw value — `Date#toJSON` has already run on `val`.
    const raw = (this as Record<string, unknown>)[key];
    if (raw instanceof RegExp) return { $re: raw.source, flags: raw.flags };
    if (raw instanceof Date) return { $date: raw.toISOString() };
    if (val && typeof val === "object" && !Array.isArray(val)) {
      const sorted: Record<string, unknown> = {};
      for (const k of Object.keys(val).toSorted()) sorted[k] = (val as Record<string, unknown>)[k];
      return sorted;
    }
    return val;
  });
}
