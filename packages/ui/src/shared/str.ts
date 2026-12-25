/** Converts a dot-path to a human-readable label: `firstName` → `First Name`, `open_orders` → `Open orders`. */
export function humanizePath(path: string): string {
  const last = path.slice(path.lastIndexOf(".") + 1);
  return last
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/(?<=[^_-])[_-]+(?=[^_-])/g, " ")
    .replace(/^./, (s) => s.toUpperCase());
}

/** Escape special regex characters in user input for safe embedding in a `$regex` filter. */
export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Safely convert an unknown value to a string without triggering no-base-to-string lint errors. */
export function str(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "bigint" || typeof value === "boolean") {
    return `${value}`;
  }
  return JSON.stringify(value) ?? "";
}

/**
 * `"a", "b"`: names in a message for developers, each once.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export const quoted = (names: Iterable<string>): string =>
  [...new Set(names)].map((name) => `"${name}"`).join(", ");
