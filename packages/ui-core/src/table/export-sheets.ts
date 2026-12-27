import type { ColumnDef } from "@atscript/ui";
import {
  exportParts,
  formatFilterExpr,
  measureRefs,
  type CellTextOptions,
  type ExportValue,
  type ExportValues,
  type GroupingTotal,
  type GroupStep,
  type TableGrouping,
  type TotalEntry,
  type TotalsGroup,
  type XlsxCell,
} from "@atscript/ui-table";
import { defaultTotals } from "@atscript/ui-table/grouping";
import {
  exportCellReader,
  numberCell,
  sheetWidth,
  storedCell,
} from "@atscript/ui-table/typed-sheet";
import type { XlsxColumn } from "@atscript/ui-table/xlsx";
import { createConditionFormat } from "./condition-format";
import { columnsWithRefs, isCurrencyOf, refColumn } from "./export-columns";
import { groupingSourceOf } from "./grouping/rules";
import { createGroupingTexts } from "./grouping/texts";
import type { ReactiveTableState } from "./types";

// What the sheets of an Excel file have, without the writer: the file and its preview are made of
// the same.

type Row = Record<string, unknown>;

/** Of a sheet that also has the totals below the rows, and a note. */
export const MAX_SHEET_ROWS = 1_048_576 - 100;

/** The rows are searched, and the server has no totals for that (`aggregateSearch: false`). */
export const isWithoutTotals = (state: ReactiveTableState): boolean =>
  !!state.searchTerm.value && state.tableDef.value?.totals?.search === false;

export interface SheetsOptions {
  values?: ExportValues;
  textOptions: CellTextOptions;
  /** What the app writes in place of a value; `undefined`: as usual. */
  formatterOf?: (column: ColumnDef, value: ExportValue) => (row: Row) => XlsxCell;
  /** Writes a total. Default: as a number with its currency and unit. */
  writeTotal?: WriteTotal;
}
export type WriteTotal = (
  total: GroupingTotal,
  column: ColumnDef | undefined,
  entry: TotalEntry,
  isStored: boolean,
) => XlsxCell;

export function createSheets(state: ReactiveTableState, opts: SheetsOptions) {
  const { textOptions, values } = opts;
  const { locale } = textOptions;
  const texts = createGroupingTexts(state);
  const { t } = texts;
  const known = new Map(state.allColumns.value.map((column) => [column.path, column]));
  const partsOf = (column: ColumnDef) => exportParts(column, values, t);
  const write: WriteTotal =
    opts.writeTotal ??
    ((total, column, entry, isStored) =>
      isStored ? storedTotal(total, column, entry) : totalCell(total, column, entry, locale));

  /**
   * A line for each currency or unit where a group has several, the values by their column's key.
   * What is not divided by them, such as the number of rows, stands in a line before: beside one
   * currency it would be read as a part of it.
   */
  function linesOf(group: TotalsGroup, totals: readonly GroupingTotal[]): Map<string, XlsxCell>[] {
    const entries = texts
      .cells(group, totals)
      .flatMap(({ key, lines }, i) =>
        lines.flatMap(({ entry }) => (entry ? [{ key, entry, total: totals[i]! }] : [])),
      );
    const seen = new Map<string, Set<unknown>>();
    for (const { entry } of entries) {
      for (const [path, value] of Object.entries(entry.refs ?? {})) {
        seen.set(path, (seen.get(path) ?? new Set()).add(value ?? null));
      }
    }
    const common = new Map<string, XlsxCell>();
    const lines = new Map<string, Map<string, XlsxCell>>([["[]", common]]);
    for (const { key, entry, total } of entries) {
      const refs = Object.entries(entry.refs ?? {});
      const own = JSON.stringify(refs.filter(([path]) => seen.get(path)!.size > 1));
      const line = lines.get(own) ?? new Map<string, XlsxCell>();
      lines.set(own, line);
      const column = known.get(total.field);
      line.set(key, write(total, column, entry, false));
      line.set(storedKey(key), write(total, column, entry, true));
      for (const [path, value] of refs) line.set(path, refCell(value));
    }
    if (common.size === 0 && lines.size > 1) lines.delete("[]");
    return [...lines.values()];
  }

  function groupCell(value: ExportValue, column: ColumnDef): (step: GroupStep) => XlsxCell {
    // A group has no other field of a row.
    const alone = { ...column, path: "value", valueLabel: undefined };
    const read = exportCellReader(alone, textOptions, value);
    return (step) => {
      if (step.value === null || step.value === undefined || step.value === "")
        return texts.group(step);
      if (step.period === "day" && typeof step.value === "string")
        return { value: step.value, format: { date: "day" } };
      return step.period ? texts.group(step) : read({ value: step.value });
    };
  }

  /** The sheet with the rows: `asked` are its columns. */
  function rows(asked: readonly ColumnDef[]) {
    const columns = columnsWithRefs(state, asked);
    /** One for each column, or two. */
    const parts = columns.flatMap((column) =>
      partsOf(column).map(({ value, label }) => {
        const format = opts.formatterOf?.(column, value);
        const read = exportCellReader(column, textOptions, value);
        return {
          column,
          value,
          label,
          width: sheetWidth(column, state.columnWidths.value[column.path]?.w),
          cell(row: Row): XlsxCell {
            const own = format?.(row);
            return own === undefined ? read(row) : own;
          },
        };
      }),
    );

    /** The totals that the columns have by themselves; none where no server can total. */
    function totals(): GroupingTotal[] {
      const def = state.tableDef.value;
      if (!def || !state.grouped.hasServer) return [];
      const paths = new Set(columns.map(({ path }) => path));
      return defaultTotals(groupingSourceOf(def)).filter(({ field }) => paths.has(field));
    }

    /** The lines with `asked`, the totals over all rows, which `group` has. */
    function totalLines(group: TotalsGroup, asked: readonly GroupingTotal[]): XlsxCell[][] {
      const paths = new Set([
        ...asked.map(({ field }) => field),
        ...columns.flatMap((column) => measureRefs(column)),
      ]);
      const labelAt = parts.findIndex(({ column }) => !paths.has(column.path));
      // A sum and an average are no line together: each function has its own.
      const fns = [...new Set(asked.map(({ fn }) => fn))];
      return fns.flatMap((fn) => {
        const some = asked.filter((total) => total.fn === fn);
        const infos = texts.totals(some);
        const label = fn === "sum" ? t("UI_GROUP_TOTAL") : infos[0]!.fnName;
        const byField = new Map(some.map((total, i) => [total.field, infos[i]!.key]));
        return linesOf(group, some).map((line) =>
          parts.map(({ column: { path }, value }, i): XlsxCell => {
            if (i === labelAt) return label;
            const key = byField.get(path);
            return line.get(key === undefined ? path : keyOf(key, value));
          }),
        );
      });
    }

    return { columns, parts, totals, totalLines };
  }

  /** The sheet with the groups. */
  function groups({ by, totals }: Pick<TableGrouping, "by" | "totals">) {
    // A number of rows or of different values is no stored value.
    const infos = texts.totals(totals).flatMap(({ key, total, column, text }) =>
      column && !COUNTS.has(total.fn)
        ? partsOf({ ...column, label: text }).map(({ value, label }) => ({
            key: keyOf(key, value),
            column,
            label,
          }))
        : [{ key, column, label: text }],
    );
    const names = by.flatMap(({ field, period }, level) => {
      const column = known.get(field)!;
      const width = sheetWidth(column);
      if (period) {
        const label = `${texts.label(field)} (${texts.period(period)})`;
        return [{ label, width, level, cell: groupCell("cell", column) }];
      }
      return partsOf(column).map(({ value, label }) => ({
        label,
        width,
        level,
        cell: groupCell(value, column),
      }));
    });
    const levels = new Set(by.flatMap(({ field, period }) => (period ? [] : [field])));
    // A currency that is a level itself stands there already.
    const refs = new Map<string, boolean>();
    for (const { column } of infos) {
      for (const path of column ? measureRefs(column) : []) {
        if (!levels.has(path)) refs.set(path, isCurrencyOf(column!, path));
      }
    }
    const refPaths = [...refs.keys()];
    const header: XlsxColumn[] = [
      ...names.map(({ label, width }) => ({ label, width })),
      ...refPaths.map((path) => ({ label: refColumn(state, path, refs.get(path)!).label })),
      ...infos.map(({ label, column }) => ({
        label,
        ...(column && { width: sheetWidth({ ...column, label }) }),
      })),
    ];
    const lines = (group: TotalsGroup, first: readonly XlsxCell[]): XlsxCell[][] =>
      linesOf(group, totals).map((line) => [
        ...first,
        ...refPaths.map((path) => line.get(path)),
        ...infos.map(({ key }) => line.get(key)),
      ]);
    return {
      header,
      /** Each line has the names of the groups it stands in, so that it can be read alone. */
      group: (group: TotalsGroup) =>
        lines(
          group,
          names.map(({ level, cell }) => group.path[level] && cell(group.path[level])),
        ),
      total: (group: TotalsGroup) =>
        lines(
          group,
          names.map((_, i) => (i === 0 ? t("UI_GROUP_TOTAL") : null)),
        ),
    };
  }

  return { rows, groups };
}

const COUNTS: ReadonlySet<GroupingTotal["fn"]> = new Set(["count", "countDistinct"]);
/** Of a total in a line; its stored value has a key of its own. */
const keyOf = (key: string, value: ExportValue): string => (value === "raw" ? storedKey(key) : key);
const storedKey = (key: string): string => `stored ${key}`;

const refCell = (value: unknown): XlsxCell =>
  typeof value === "string" || typeof value === "number" ? value : null;

/** A total as a number with the currency and unit of its line. */
function totalCell(
  { fn }: GroupingTotal,
  column: ColumnDef | undefined,
  { value, refs }: TotalEntry,
  locale: string | undefined,
): XlsxCell {
  if (value === null || value === undefined) return null;
  if (!column || COUNTS.has(fn)) {
    return { value: Number(value), format: { digits: 0 } };
  }
  // An average has digits without an end, which would make a text of an exact number.
  const number = fn === "avg" ? Number(value) : value;
  return numberCell(column, number, (path) => refs?.[path], locale);
}

/** The same as the database has it: an amount in cents as these. */
function storedTotal(
  total: GroupingTotal,
  column: ColumnDef | undefined,
  entry: TotalEntry,
): XlsxCell {
  const { value } = entry;
  if (value === null || value === undefined) return null;
  if (!column || COUNTS.has(total.fn)) return totalCell(total, column, entry, undefined);
  return storedCell(column, total.fn === "avg" ? Number(value) : value);
}

/** The user's filters in words, as the chips have them. */
export function createFilterLines(state: ReactiveTableState, opts?: { draft?: boolean }) {
  const words = createConditionFormat(state, opts);
  const { t } = state.textOptions.value;
  const search = state.searchTerm.value;
  const residual = state.residualFilters.value;
  const filters = Object.entries(state.filters.value).flatMap(([path, conditions]) => {
    const column = state.allColumns.value.find((one) => one.path === path);
    return column && conditions.length > 0 ? [{ column, conditions }] : [];
  });
  return {
    /** The dictionary texts of the codes among them. */
    async load(): Promise<void> {
      await Promise.all(
        filters.map(({ column, conditions }) =>
          state.loadValueTexts(
            [{ ...column, path: "value", valueLabel: undefined }],
            conditions.map(({ value }) => ({ value })),
          ),
        ),
      );
    },
    write: (): XlsxCell[][] => [
      ...(search ? [[t!("UI_EXPORT_SEARCH"), search]] : []),
      ...filters.flatMap(({ column, conditions }) =>
        conditions.map((one) => [column.label || column.path, words.formatCondition(column, one)]),
      ),
      ...residual.map((expr) => [
        t!("UI_FILTER_CUSTOM"),
        formatFilterExpr(
          expr,
          (path) => words.labelOf(path),
          (path, value) => words.formatValue(path, value),
          t,
        ),
      ]),
    ],
  };
}

/** The sheet with the filters, but for the lines it begins with. */
export const filterHeader = (t: (id: string) => string): XlsxColumn[] => [
  { label: t("UI_FILTER_TITLE"), width: 24 },
  { label: t("UI_TABLE_VALUE"), width: 60 },
];
