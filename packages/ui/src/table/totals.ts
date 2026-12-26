import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import {
  DB_COLUMN_DIMENSION,
  DB_COLUMN_MEASURE,
  DB_ENCRYPTED,
  UI_TABLE_PERIOD,
  UI_TABLE_TOTAL,
} from "../shared/annotation-keys";
import { getFieldMeta } from "../shared/field-resolver";
import type { PeriodUnit, TableTotalsSupport, TotalFn } from "./totals-types";
import type { ColumnDef, ColumnValueKind, FieldMeta, MetaResponse } from "./types";
import { NUMERIC_VALUE_KINDS } from "./value-kind";

/**
 * Every {@link TotalFn}, in the order a choice lists them.
 *
 * @internal Shared with `@atscript/ui-table`.
 */
export const TOTAL_FNS: readonly TotalFn[] = ["sum", "avg", "min", "max", "count", "countDistinct"];

/**
 * Every {@link PeriodUnit}, the shortest first.
 *
 * @internal Shared with `@atscript/ui-table`.
 */
export const PERIOD_UNITS: readonly PeriodUnit[] = [
  "hour",
  "day",
  "week",
  "month",
  "quarter",
  "year",
];

/**
 * What a table can offer of the functions and periods the server lists; `first` and `last` are no
 * totals, only a mark. `undefined` when `/meta` lists no functions at all.
 */
export function totalsSupportOf(meta: MetaResponse): TableTotalsSupport | undefined {
  const { aggregateFns, bucketUnits, aggregateSearch } = meta;
  if (!aggregateFns) return undefined;
  return {
    fns: TOTAL_FNS.filter((fn) => aggregateFns.includes(fn)),
    periods: PERIOD_UNITS.filter((unit) => bucketUnits?.includes(unit)),
    ...(["first", "last"].every((fn) => aggregateFns.includes(fn)) && { firstLast: true }),
    ...(aggregateSearch === false && { search: false as const }),
  };
}

/** The first of `wanted` that is offered, else the first offered one. */
function firstOffered<T>(offered: readonly T[], ...wanted: (T | undefined)[]): T | undefined {
  return wanted.find((one) => one !== undefined && offered.includes(one)) ?? offered[0];
}

/**
 * What the marks of a field (`@db.column.dimension`, `@db.column.measure`) make of its column, as
 * far as the server allows it. A field without a mark gets nothing: on a table without marks the
 * server calls almost every field `groupable`, ids included.
 */
export function columnTotalsOf(
  prop: TAtscriptAnnotatedType,
  fieldMeta: FieldMeta,
  valueKind: ColumnValueKind | undefined,
  support: TableTotalsSupport | undefined,
): Pick<ColumnDef, "dimension" | "measure" | "period" | "total"> {
  const out: ReturnType<typeof columnTotalsOf> = {};
  const fns = support?.fns ?? [];
  const wanted = getFieldMeta(prop, UI_TABLE_TOTAL) as TotalFn | undefined;

  if (getFieldMeta(prop, DB_COLUMN_DIMENSION) !== undefined) {
    const period = fieldMeta.bucketable
      ? firstOffered(
          support?.periods ?? [],
          getFieldMeta(prop, UI_TABLE_PERIOD) as PeriodUnit | undefined,
          "month",
        )
      : undefined;
    if (fieldMeta.groupable || period) {
      out.dimension = true;
      if (period) out.period = period;
      if (wanted === "countDistinct" && fns.includes(wanted)) out.total = wanted;
    }
  }

  if (
    getFieldMeta(prop, DB_COLUMN_MEASURE) !== undefined &&
    // no database calculates with these, and `/meta` has no flag for it
    getFieldMeta(prop, DB_ENCRYPTED) === undefined &&
    !fieldMeta.hostComputed
  ) {
    const numeric = valueKind !== undefined && NUMERIC_VALUE_KINDS.has(valueKind);
    const fitting = numeric ? fns : fns.filter((fn) => fn !== "sum" && fn !== "avg");
    const total = firstOffered(fitting, wanted, "sum");
    if (total) {
      out.measure = true;
      out.total = total;
    }
  }
  return out;
}
