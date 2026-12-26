import type { FilterCondition, FilterConditionType } from "./filter-types";
import { conditionsForType, type ColumnFilterType } from "./filter-conditions-map";
import {
  coercerOf,
  columnFilter,
  defaultConditionOf,
  optionMatcher,
  type ColumnFilter,
  type FilterColumnInput,
} from "./column-filter";

/** Default condition type when no symbol matches the input. */
export function defaultCondition(columnType: ColumnFilterType): FilterConditionType {
  return defaultConditionOf(columnType);
}

/** Prefix operators in match order (longest first). */
const PREFIX_OPS: ReadonlyArray<readonly [string, FilterConditionType]> = [
  ["!=", "ne"],
  [">=", "gte"],
  ["<=", "lte"],
  [">", "gt"],
  ["<", "lt"],
  ["=", "eq"],
];

/**
 * Parse a user-typed filter input string into a FilterCondition.
 *
 * Supports operator symbols:
 *   *text*    → contains
 *   text*     → starts with
 *   *text     → ends with
 *   =value    → eq (explicit)
 *   !=value   → ne
 *   >=value   → gte
 *   >value    → gt
 *   <=value   → lte
 *   <value    → lt
 *   lo...hi   → bw (between)
 *   <empty>   → null
 *   !<empty>  → notNull
 *   /pattern/ → regex
 *
 * When no symbol matches, the default depends on columnType:
 *   text/enum/ref → contains
 *   number/date/boolean → eq
 *
 * Returns undefined for empty/invalid input or if the parsed operator
 * is not available for the column type. To honour what a specific column
 * offers (an existence-only column takes only `<empty>` / `!<empty>`), use
 * {@link parseColumnFilterInput}.
 */
export function parseFilterInput(
  text: string,
  columnType: ColumnFilterType,
  nullable = true,
): FilterCondition | undefined {
  return parseInput(
    text,
    coercerOf(columnType, undefined),
    defaultConditionOf(columnType),
    conditionsForType(columnType, nullable),
  );
}

/**
 * {@link parseFilterInput} for a column: the type comes from the column
 * (`columnFilterKind`) and the accepted operators are
 * `columnFilterConditions` — the ones the column's filter UI offers. The
 * values are checked against the column's storage (`valueKind`): a date column
 * takes the temporal grammar, a boolean column `true` / `false`, an integer
 * column integers, a column with a format (`format`: a UUID, an IP address) whole values of it;
 * anything else returns `undefined`, so no request is sent.
 * Plain text is an exact value (`NL` as `=NL`) where the column offers no
 * `contains`.
 * On a column with `options` (a literal union or a boolean), text that is an
 * option's label or key (case-insensitive) is that option's value: `Active` →
 * `eq true`, `!=Active` → `ne true`.
 */
export function parseColumnFilterInput(
  text: string,
  column: FilterColumnInput,
): FilterCondition | undefined {
  const spec = columnFilter(column);
  // The kind's own default, or `eq` on a column that takes only exact values — unless it
  // lists its values (`options`). Never another operator the column happens to offer.
  let fallback = defaultConditionOf(spec.kind);
  if (!spec.conditions.includes(fallback) && !column.options?.length) fallback = "eq";
  return parseInput(text, spec.coerce, fallback, spec.conditions, optionMatcher(column.options));
}

function parseInput(
  text: string,
  coerce: ColumnFilter["coerce"],
  fallback: FilterConditionType,
  available: readonly FilterConditionType[],
  matchOption?: (raw: string) => string | number | boolean | undefined,
): FilterCondition | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return undefined;

  // 0. An option named by its label or key (`Active`) is that value, exactly.
  const option = matchOption?.(trimmed);
  if (option !== undefined && available.includes("eq")) return { type: "eq", value: [option] };

  // Wildcard and regex operands are text: they are not typed like the column.
  const build = (
    type: FilterConditionType,
    value: (string | number | boolean | undefined)[],
  ): FilterCondition | undefined => {
    if (!available.includes(type)) return undefined;
    if (value.includes(undefined)) return undefined;
    return { type, value: value as (string | number | boolean)[] };
  };

  const lower = trimmed.toLowerCase();

  // 1. Null literals (case-insensitive, exact match)
  if (lower === "!<empty>") return build("notNull", []);
  if (lower === "<empty>") return build("null", []);

  // 2. Regex: /pattern/
  if (trimmed.length >= 3 && trimmed[0] === "/" && trimmed[trimmed.length - 1] === "/") {
    const pattern = trimmed.slice(1, -1);
    if (pattern === "") return undefined;
    return build("regex", [pattern]);
  }

  // 3. Between: lo...hi (split on first "...")
  const bwIdx = trimmed.indexOf("...");
  if (bwIdx > 0 && bwIdx + 3 < trimmed.length) {
    const lo = trimmed.slice(0, bwIdx).trim();
    const hi = trimmed.slice(bwIdx + 3).trim();
    if (lo !== "" && hi !== "") return build("bw", [coerce(lo), coerce(hi)]);
  }

  // 4. Prefix operators (longest first)
  for (const [sym, op] of PREFIX_OPS) {
    if (trimmed.startsWith(sym) && trimmed.length > sym.length) {
      const val = trimmed.slice(sym.length).trim();
      if (val !== "") return build(op, [coerce(val, op)]);
    }
  }

  // 5. Wildcards: *text*, text*, *text
  if (trimmed.length >= 3 && trimmed[0] === "*" && trimmed[trimmed.length - 1] === "*") {
    const inner = trimmed.slice(1, -1);
    if (inner !== "") return build("contains", [inner]);
  }
  if (trimmed.length >= 2 && trimmed[trimmed.length - 1] === "*" && trimmed[0] !== "*") {
    const inner = trimmed.slice(0, -1);
    if (inner !== "") return build("starts", [inner]);
  }
  if (trimmed.length >= 2 && trimmed[0] === "*" && trimmed[trimmed.length - 1] !== "*") {
    const inner = trimmed.slice(1);
    if (inner !== "") return build("ends", [inner]);
  }

  // 6. Default: no symbol matched
  return build(fallback, [coerce(trimmed, fallback)]);
}

/**
 * Format a FilterCondition for chip/token display using operator symbols.
 *
 * Round-trips with parseFilterInput:
 *   formatFilterCondition(parseFilterInput(text, type)) ≈ text
 */
export function formatFilterCondition(condition: FilterCondition): string {
  const { type, value } = condition;
  const v0 = value[0] != null ? String(value[0]) : "";

  switch (type) {
    case "eq":
      return v0;
    case "ne":
      return `!=${v0}`;
    case "gt":
      return `>${v0}`;
    case "gte":
      return `>=${v0}`;
    case "lt":
      return `<${v0}`;
    case "lte":
      return `<=${v0}`;
    case "contains":
      return `*${v0}*`;
    case "starts":
      return `${v0}*`;
    case "ends":
      return `*${v0}`;
    case "bw": {
      const v1 = value[1] != null ? String(value[1]) : "";
      return `${v0}...${v1}`;
    }
    case "null":
      return "<empty>";
    case "notNull":
      return "!<empty>";
    case "regex":
      return `/${v0}/`;
    default:
      return v0;
  }
}
