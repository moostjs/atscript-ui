import { str, type ColumnDef, type PeriodUnit, type TotalFn } from "@atscript/ui";
import {
  groupText,
  measureRefs,
  totalKey,
  totalText,
  type CellTextOptions,
  type GroupingField,
  type GroupingTotal,
  type GroupStep,
  type TotalEntry,
  type TotalSortIssue,
  type TotalsGroup,
} from "@atscript/ui-table";
import type { ReactiveTableState } from "../types";

/** One line of a cell: the value in one currency or unit. */
export interface TotalLine {
  key: string;
  /** `€1,234.50`. Empty: the total has nothing for the currency of this line. */
  text: string;
  /** The value as the server gave it, and its currency or unit by field. */
  entry: TotalEntry | undefined;
}

/**
 * A total of one group. The amounts of a group have a line per currency, the same ones in the same
 * order in every cell, and so for units. A total without one, such as the number of rows, has one line.
 */
export interface TotalCell {
  /** {@link TotalInfo.key} */
  key: string;
  lines: TotalLine[];
}

/** A total as its header shows it. */
export interface TotalInfo {
  /** `totalKey`: `sum(revenue)`. */
  key: string;
  total: GroupingTotal;
  /** `undefined` for the number of rows. */
  column: ColumnDef | undefined;
  /** The label of the field, or "Rows". */
  label: string;
  /** The function as it is to be shown: empty for a sum, unless the field has two totals here. */
  fn: string;
  /** The function in any case; empty for the number of rows. */
  fnName: string;
  /** `label` and `fn` as one text. */
  text: string;
}

/** The text codes of their names. */
export const FN_TEXTS: Record<TotalFn, string> = {
  sum: "UI_GROUP_FN_SUM",
  avg: "UI_GROUP_FN_AVG",
  min: "UI_GROUP_FN_MIN",
  max: "UI_GROUP_FN_MAX",
  count: "UI_GROUP_FN_COUNT",
  countDistinct: "UI_GROUP_FN_COUNT_DISTINCT",
};
/** The functions in the order they are offered in. */
export const FN_ORDER = Object.keys(FN_TEXTS) as TotalFn[];
/** In a phrase; a sum is the label alone. */
const FN_PHRASES: Record<Exclude<TotalFn, "sum">, string> = {
  avg: "UI_CHART_TOTAL_AVG",
  min: "UI_CHART_TOTAL_MIN",
  max: "UI_CHART_TOTAL_MAX",
  count: "UI_CHART_TOTAL_COUNT",
  countDistinct: "UI_CHART_TOTAL_COUNT_DISTINCT",
};
const PERIOD_TEXTS: Record<PeriodUnit, string> = {
  hour: "UI_GROUP_PERIOD_HOUR",
  day: "UI_GROUP_PERIOD_DAY",
  week: "UI_GROUP_PERIOD_WEEK",
  month: "UI_GROUP_PERIOD_MONTH",
  quarter: "UI_GROUP_PERIOD_QUARTER",
  year: "UI_GROUP_PERIOD_YEAR",
};

/** The words of groups and totals, in the language and the zone of the table. Reactive. */
export interface GroupingTexts {
  t: (id: string, params?: Record<string, unknown>) => string;
  /** The totals of one place; which others stand there decides whether a function is shown. */
  totals: (totals: readonly GroupingTotal[]) => TotalInfo[];
  label: (field: string) => string;
  /** The label as it reads in a sentence (`field`), and as it is. */
  labels: (field: string) => { field: string; label: string };
  /** A total that stands alone: "Revenue", "Average price", "Rows". */
  phrase: (total: GroupingTotal) => string;
  /** "Different values"; `isShort`: "Different". */
  fn: (fn: TotalFn, isShort?: boolean) => string;
  period: (unit: PeriodUnit) => string;
  /** What to do before the groups can be sorted by a total. */
  sortIssue: (issue: TotalSortIssue | undefined) => string | undefined;
  group: (step: GroupStep) => string;
  /** The groups of a path, one in the other: `Germany / Online`. */
  path: (path: readonly GroupStep[]) => string;
  cells: (group: TotalsGroup, totals: readonly GroupingTotal[]) => TotalCell[];
  /** Loads the dictionary texts of the groups of one level. */
  load: (by: GroupingField, groups: readonly TotalsGroup[]) => void;
}

export function createGroupingTexts(state: ReactiveTableState): GroupingTexts {
  const columnOf = (path: string) => state.tableDef.value?.columns.find((c) => c.path === path);
  const t = (id: string, params?: Record<string, unknown>) =>
    state.textOptions.value.t!(id, params);
  const label = (field: string) => columnOf(field)?.label || field;
  const fnText = (fn: TotalFn, isShort = false) =>
    t(isShort && fn === "countDistinct" ? "UI_GROUP_FN_COUNT_DISTINCT_SHORT" : FN_TEXTS[fn]);
  const group = (step: GroupStep) => groupText(step, columnOf(step.field), state.textOptions.value);
  /** Of a group, while neither its totals nor the language change. */
  const written = new WeakMap<
    TotalsGroup,
    { options: CellTextOptions; totals: readonly GroupingTotal[]; cells: TotalCell[] }
  >();

  const labels = (field: string) => {
    const text = label(field);
    return { field: inSentence(text, field, state.textOptions.value.locale), label: text };
  };

  return {
    t,
    label,
    labels,
    phrase({ fn, field }) {
      if (field === "*") return t("UI_GROUP_ROW_COUNT");
      return fn === "sum" ? label(field) : t(FN_PHRASES[fn], labels(field));
    },
    fn: fnText,
    group,
    path: (path) => path.map(group).join(" / "),
    period: (unit) => t(PERIOD_TEXTS[unit]),
    sortIssue: (issue) =>
      issue && t(issue === "currencies" ? "UI_FILTER_ONE_CURRENCY" : "UI_GROUP_ONE_UNIT"),
    totals(totals) {
      const uses = new Map<string, number>();
      for (const { field } of totals) uses.set(field, (uses.get(field) ?? 0) + 1);
      return totals.map((total) => {
        const key = totalKey(total);
        if (total.field === "*") {
          const text = t("UI_GROUP_ROW_COUNT");
          return { key, total, column: undefined, label: text, fn: "", fnName: "", text };
        }
        const name = label(total.field);
        const fnName = fnText(total.fn);
        const fn = total.fn !== "sum" || uses.get(total.field)! > 1 ? fnName : "";
        const text = fn ? `${name} ${fn}` : name;
        return { key, total, column: columnOf(total.field), label: name, fn, fnName, text };
      });
    },
    cells(of, totals) {
      const options = state.textOptions.value;
      const before = written.get(of);
      if (before && before.options === options && before.totals === totals) return before.cells;
      const cells = cellsOf(of, totals, columnOf, options);
      written.set(of, { options, totals, cells });
      return cells;
    },
    load({ field, period: unit }, groups) {
      const column = columnOf(field);
      if (!column?.valueHelpInfo || unit) return;
      // A group has no other field of a row, so the text comes from the dictionary, also with a
      // `@ui.valueLabel`.
      const values = groups.map((of) => ({ value: of.path.at(-1)!.value }));
      void state.loadValueTexts([{ ...column, path: "value", valueLabel: undefined }], values);
    },
  };
}

/** The total an app names: a field alone takes its own. */
export function totalOf(
  { grouped }: ReactiveTableState,
  total: string | GroupingTotal,
): GroupingTotal {
  if (typeof total !== "string") return total;
  const { defaults, all } = grouped.offered.value;
  const isIts = ({ field }: GroupingTotal) => field === total;
  return defaults.find(isIts) ?? all.find(isIts) ?? { fn: "sum", field: total };
}

/**
 * A label in the middle of an English sentence: `Sold at` is `sold at`. The name of the field has to
 * show that its first word is no name and no abbreviation; `VAT code`, `iPhone model` and labels in
 * another language stay as they are.
 */
export function inSentence(label: string, path: string, locale?: string): string {
  const [first = ""] = label.split(" ");
  const words = path
    .replace(/([\p{Ll}\d])(\p{Lu})/gu, "$1 $2")
    .toLowerCase()
    .split(/[^\p{L}\d]+/u);
  const isPlain = /^\p{Lu}\p{Ll}+$/u.test(first) && words.includes(first.toLowerCase());
  const isEnglish = locale === undefined || /^en\b/i.test(locale);
  return isPlain && isEnglish ? label[0]!.toLowerCase() + label.slice(1) : label;
}

const refsKey = (refs: Record<string, unknown> = {}): string =>
  Object.values(refs)
    .map((value) => str(value ?? ""))
    .join("\0");

function cellsOf(
  { totals: values }: TotalsGroup,
  totals: readonly GroupingTotal[],
  columnOf: (path: string) => ColumnDef | undefined,
  options: CellTextOptions,
): TotalCell[] {
  /** The lines of the amounts, and those of the numbers with a unit alone. */
  const lines = { currency: new Set<string>(), unit: new Set<string>() };
  const all = totals.map((total) => {
    const column = columnOf(total.field);
    const kind = column?.currencyRefField ? ("currency" as const) : ("unit" as const);
    const entries = values[totalKey(total)] ?? [];
    const hasRefs = column !== undefined && measureRefs(column).length > 0;
    if (hasRefs) for (const { refs } of entries) lines[kind].add(refsKey(refs));
    return { total, column, kind, entries, hasRefs };
  });
  const order = { currency: [...lines.currency].toSorted(), unit: [...lines.unit].toSorted() };
  const count = Math.max(1, order.currency.length, order.unit.length);

  return all.map(({ total, column, kind, entries, hasRefs }) => {
    const byRefs = new Map(entries.map((entry) => [hasRefs ? refsKey(entry.refs) : "", entry]));
    const keys = order[kind];
    return {
      key: totalKey(total),
      lines: Array.from({ length: hasRefs ? count : 1 }, (_, i) => {
        const entry = hasRefs
          ? i < keys.length
            ? byRefs.get(keys[i]!)
            : undefined
          : byRefs.get("");
        const text = entry ? totalText(total, column, entry, options) : "";
        return { key: String(i), text, entry };
      }),
    };
  });
}
