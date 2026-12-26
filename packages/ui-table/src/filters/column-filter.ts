import { NUMERIC_VALUE_KINDS, optionValue, type ColumnDef, type UiT } from "@atscript/ui";
import {
  conditionsForType,
  isTemporalKind,
  PATTERN_CONDITIONS,
  resolveFilterKind,
  type ColumnFilterType,
  type FilterableColumn,
} from "./filter-conditions-map";
import type { FilterConditionType } from "./filter-types";
import { coerceAmount, isAmountLocked } from "./amount-filter";
import { isOneDay, parseTemporal, temporalShortcuts, type TemporalShortcut } from "./temporal";
import { coerceBoolean, coerceNumericText } from "./value-coerce";

/**
 * How a column's filter values are typed before they reach the server. The
 * temporal encodings turn a calendar period into epoch ms (`epoch`), an ISO
 * instant string (`iso`) or a `YYYY-MM-DD` string (`date`); `dateText` is
 * `date` for a plain string column of unknown format, which a time of day is
 * never cut for. The others type one scalar.
 */
export type ValueEncoding =
  | "epoch"
  | "iso"
  | "date"
  | "dateText"
  | "boolean"
  | "number"
  | "integer"
  | "decimal"
  | "long";

/** Everything a filter UI or the query builder needs to know about one column. */
export interface ColumnFilter {
  /** The filter kind — what the filter input looks like. */
  kind: ColumnFilterType;
  /** The conditions the column offers (empty: it takes no filter). */
  conditions: readonly FilterConditionType[];
  /** The condition a fresh filter starts with. */
  defaultCondition: FilterConditionType;
  /** How the column's values are typed at query time; `undefined`: as they are. */
  encoding: ValueEncoding | undefined;
  /**
   * The conditions sent with the day itself (`$eq` / `$ne`) in place of its bounds: `eq` and `ne`
   * of a column of days whose server takes no ranges. They take one day, no month.
   */
  dayItself: readonly FilterConditionType[];
  /**
   * The typed model value of typed-in text, or `undefined` when it is not a
   * value for this column (nothing should be sent). An empty string stays `""`
   * for a number (an unfilled box). The operand of a pattern condition (`contains`, …) is a text.
   */
  coerce: (raw: string, condition?: FilterConditionType) => string | number | boolean | undefined;
  /**
   * The column holds amounts in the smallest unit (`@db.amount.minor.ref`) whose digits are not
   * known: its rows may be in any currency. It takes only "is empty" and "is not empty" until the
   * table is filtered by one currency.
   */
  locked: boolean;
}

const EXISTENCE_CONDITIONS: readonly FilterConditionType[] = ["null", "notNull"];
const NO_CONDITIONS: readonly FilterConditionType[] = [];

/** Default condition when no operator symbol is typed. @internal */
export function defaultConditionOf(kind: ColumnFilterType): FilterConditionType {
  return kind === "text" || kind === "enum" || kind === "ref" ? "contains" : "eq";
}

/** A bare run of digits this long is an epoch-millisecond value, not a year. */
const EPOCH_DIGITS = /^-?\d{10,}$/;

/** The Uniquery operators each condition is sent as — what the server must accept. */
const OPS: Record<FilterConditionType, readonly string[]> = {
  eq: ["$eq"],
  ne: ["$ne"],
  gt: ["$gt"],
  gte: ["$gte"],
  lt: ["$lt"],
  lte: ["$lte"],
  bw: ["$gte", "$lte"],
  contains: ["$regex"],
  starts: ["$regex"],
  ends: ["$regex"],
  regex: ["$regex"],
  null: ["$exists"],
  notNull: ["$exists"],
};

/** The same for a date filter, which compares against period bounds (`[start, end)`). */
const TEMPORAL_OPS: Partial<Record<FilterConditionType, readonly string[]>> = {
  eq: ["$gte", "$lt"],
  ne: ["$gte", "$lt"],
  gt: ["$gte"],
  gte: ["$gte"],
  lt: ["$lt"],
  lte: ["$lt"],
  bw: ["$gte", "$lt"],
};

function encodingOf(
  kind: ColumnFilterType,
  valueKind: ColumnDef["valueKind"],
): ValueEncoding | undefined {
  if (isTemporalKind(kind)) {
    switch (valueKind) {
      case "timestamp":
      case "number":
      case "integer":
        return "epoch";
      case "isoDate":
        return "iso";
      case "date":
        return "date";
      case "string":
        return "dateText";
      default:
        return undefined;
    }
  }
  switch (valueKind) {
    case "boolean":
      return "boolean";
    case "number":
    case "decimal":
    case "long":
      return valueKind;
    case "integer":
    case "timestamp":
      return "integer";
    default:
      return undefined;
  }
}

const takesAll = (reported: readonly string[], ops: readonly string[] | undefined): boolean =>
  !!ops?.every((op) => reported.includes(op));

/** See {@link ColumnFilter.dayItself}. Where ranges work they stay: they also find a longer text. */
function dayItselfOf(
  { filterOps }: FilterColumnInput,
  encoding: ValueEncoding | undefined,
): readonly FilterConditionType[] {
  if (encoding !== "date" || !filterOps) return NO_CONDITIONS;
  return (["eq", "ne"] as const).filter(
    (c) => !takesAll(filterOps, TEMPORAL_OPS[c]) && takesAll(filterOps, OPS[c]),
  );
}

function conditionsOf(
  column: FilterColumnInput,
  kind: ColumnFilterType,
  dayItself: readonly FilterConditionType[],
) {
  if (column.filterable) {
    let offered = conditionsForType(kind, column.nullable, column.valueKind);
    if (column.format?.noPatterns) offered = offered.filter((c) => !PATTERN_CONDITIONS.has(c));
    const reported = column.filterOps;
    // The server's own list of accepted operators wins when it reports one;
    // the storage-kind rules above are the fallback.
    if (!reported) return offered;
    const ops = isTemporalKind(kind) ? TEMPORAL_OPS : {};
    return offered.filter((c) => dayItself.includes(c) || takesAll(reported, ops[c] ?? OPS[c]));
  }
  // Existence-only (a JSON-stored column): whether a value is present, never what it is.
  if (column.nullable && column.filterOps?.includes("$exists")) return EXISTENCE_CONDITIONS;
  return NO_CONDITIONS;
}

/** The input coercer for a filter kind over a storage kind. @internal */
export function coercerOf(
  kind: ColumnFilterType,
  valueKind: ColumnDef["valueKind"],
  format?: ColumnDef["format"],
): ColumnFilter["coerce"] {
  switch (kind) {
    case "number":
      return (raw) => (raw === "" ? "" : coerceNumericText(raw, valueKind));
    case "boolean":
      return coerceBoolean;
    case "date":
    case "datetime":
      // A temporal value must be one the grammar knows; a long digit run is epoch ms.
      return (raw) => (EPOCH_DIGITS.test(raw) ? Number(raw) : parseTemporal(raw) ? raw : undefined);
    default:
      // A reference or a literal keeps its kind for the dropdown; its values are the storage's.
      if (valueKind === "boolean") return coerceBoolean;
      return valueKind && NUMERIC_VALUE_KINDS.has(valueKind)
        ? coercerOf("number", valueKind)
        : (raw) => (format ? format.read(raw) : raw);
  }
}

type OptionMatcher = (raw: string) => string | number | boolean | undefined;

const matchers = new WeakMap<object, OptionMatcher>();

/**
 * Matches text to the typed value of the option (`column.options`: a literal union or a
 * boolean) whose label or key it is (trimmed), so `Active` stands for `true`: an exact
 * match first (`'A' | 'a'` keeps both apart), then a case-insensitive one; labels before
 * keys, so a label that reads like another option's key names its own option.
 * `undefined` when the column has no options. Built once per options list.
 *
 * @internal Shared with `parseColumnFilterInput`.
 */
export function optionMatcher(options: ColumnDef["options"]): OptionMatcher | undefined {
  if (!options?.length) return undefined;
  let match = matchers.get(options);
  if (match) return match;
  const exact = new Map<string, string | number | boolean>();
  const folded = new Map<string, string | number | boolean>();
  const add = (text: string, value: string | number | boolean) => {
    if (!exact.has(text)) exact.set(text, value);
    const lower = text.toLowerCase();
    if (!folded.has(lower)) folded.set(lower, value);
  };
  for (const o of options) add(o.label.trim(), optionValue(o));
  for (const o of options) add(o.key, optionValue(o));
  match = (raw) => {
    const text = raw.trim();
    return exact.get(text) ?? folded.get(text.toLowerCase());
  };
  matchers.set(options, match);
  return match;
}

/**
 * The `ColumnDef` fields the resolver reads; only `type` and `valueKind` are needed for the
 * kind and encoding (`options` lets typed text name an option by its label).
 */
export type FilterColumnInput = Pick<FilterableColumn, "type" | "valueKind"> &
  Partial<FilterableColumn> &
  Partial<
    Pick<
      ColumnDef,
      "options" | "minor" | "minorDigits" | "currencyCode" | "currencyRefField" | "valueHelpInfo"
    >
  >;

const cache = new WeakMap<object, ColumnFilter>();

/**
 * The filter capabilities of a column, derived once per `ColumnDef` object:
 * its kind, offered conditions, default condition, input coercion and value
 * encoding. Every filter UI and the query builder read this instead of
 * re-deriving them from `type` / `valueKind` / `filterOps`.
 *
 * The kind follows the display type, but the storage kind (`valueKind`)
 * decides what the server accepts: `timestamp` → `datetime` (`date` when
 * displayed as a date, `number` when displayed as a plain number — an opt-out
 * to raw ms), `isoDate` → `datetime`, `date` → `date`; a text kind over a
 * numeric or boolean `valueKind` becomes `number` / `boolean`. `enum` and
 * `ref` keep their kind — they have a dropdown.
 *
 * An amount in the smallest unit (`minor`) is typed in the main one, with the
 * digits of the column (`minorDigits`), and is `locked` without them.
 *
 * The column is treated as immutable.
 *
 * @internal Use `columnFilterKind` / `columnFilterConditions` / `columnDefaultCondition`.
 */
export function columnFilter(column: FilterColumnInput): ColumnFilter {
  let spec = cache.get(column);
  if (!spec) {
    const kind = resolveFilterKind(column);
    const locked = isAmountLocked(column);
    const encoding = encodingOf(kind, column.valueKind);
    const dayItself = dayItselfOf(column, encoding);
    const offered = conditionsOf(column, kind, dayItself);
    const conditions = locked ? offered.filter((c) => EXISTENCE_CONDITIONS.includes(c)) : offered;
    const base = defaultConditionOf(kind);
    const coerce = column.minor
      ? (raw: string) => coerceAmount(raw, column)
      : coercerOf(kind, column.valueKind, column.format);
    const matchOption = optionMatcher(column.options);
    spec = {
      kind,
      conditions,
      // The type's own default when the column offers it, else the first it does offer.
      defaultCondition: conditions.length === 0 || conditions.includes(base) ? base : conditions[0],
      encoding,
      dayItself,
      coerce: (raw, condition) => {
        if (condition && PATTERN_CONDITIONS.has(condition)) return raw;
        // An option's label (`Active`) is its value (`true`); other text is typed as the column's.
        const value = matchOption?.(raw) ?? coerce(raw);
        return condition && dayItself.includes(condition) && !isOneDay(value) ? undefined : value;
      },
      locked: locked && offered.length > 0,
    };
    cache.set(column, spec);
  }
  return spec;
}

/**
 * The filter kind of a column — what its filter input and conditions follow.
 * Every filter UI reads this rather than {@link columnFilterType}(`column.type`),
 * because the storage kind (`valueKind`) decides what the server accepts.
 */
export function columnFilterKind(column: FilterColumnInput): ColumnFilterType {
  return columnFilter(column).kind;
}

/**
 * Filter conditions a column offers — the one answer every filter UI (column
 * menu, filter dialog, filter bar, config dialog) reads.
 *
 * - Value-filterable (`filterable: true`) → the conditions of its kind, minus
 *   what its storage or the server's reported `filterOps` cannot take.
 * - Existence-only (`filterable: false`, `filterOps` includes `$exists` — a
 *   JSON-stored column) → `null` / `notNull`: whether a value is present,
 *   never what it is.
 * - Otherwise → `[]`: the column takes no filter.
 *
 * `null` / `notNull` are dropped for non-nullable columns, so an existence-only
 * column that is never empty offers nothing.
 */
export function columnFilterConditions(column: FilterableColumn): readonly FilterConditionType[] {
  return columnFilter(column).conditions;
}

/**
 * The condition a column's filter input starts with: its type's default when
 * the column offers it, otherwise the first condition it does offer (`null`
 * on an existence-only column).
 */
export function columnDefaultCondition(column: FilterableColumn): FilterConditionType {
  return columnFilter(column).defaultCondition;
}

/**
 * The {@link temporalShortcuts} a column takes: all of them on a date or date-time column, on one
 * whose server takes no ranges those of a single day ("Today"); none on any other column.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function columnTemporalShortcuts(column: FilterableColumn, t?: UiT): TemporalShortcut[] {
  const { kind, conditions, coerce } = columnFilter(column);
  if (!isTemporalKind(kind)) return [];
  return temporalShortcuts(t).filter((shortcut) =>
    shortcut.conditions.every(
      ({ type, value }) =>
        conditions.includes(type) && value.every((v) => coerce(String(v), type) !== undefined),
    ),
  );
}

/**
 * Whether a column takes any filter at all — value comparisons or the
 * existence-only `null` / `notNull` pair. Use it (not
 * `column.filterable`, which is value comparison only) to decide whether to
 * show a column in a filter UI.
 */
export function isColumnFilterable(column: FilterableColumn): boolean {
  const { conditions, locked } = columnFilter(column);
  return conditions.length > 0 || locked;
}
