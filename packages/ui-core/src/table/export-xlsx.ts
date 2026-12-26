import { getNumberFormat, type ColumnDef } from "@atscript/ui";
import {
  DEV,
  formatFilterExpr,
  groupKey,
  loadTotals,
  type GroupingField,
  type GroupingTotal,
  type GroupStep,
  type TotalEntry,
  type TotalsGroup,
  type XlsxCell,
} from "@atscript/ui-table";
import { defaultTotals, measureRefs } from "@atscript/ui-table/grouping";
import { exportCell, numberCell, sheetWidth, withRefs } from "@atscript/ui-table/typed-sheet";
import {
  createXlsx,
  XLSX_MAX_ROWS,
  type XlsxColumn,
  type XlsxSheet,
} from "@atscript/ui-table/xlsx";
import type { AggregateQuery } from "@uniqu/core";
import { createConditionFormat } from "./condition-format";
import { requestShareOf } from "./grouping/request-share";
import { groupingSourceOf } from "./grouping/rules";
import { createGroupingTexts, type TotalInfo } from "./grouping/texts";
import { ExportError, type ExcelExport, type ExportResultBase } from "./table-export";
import type { ReactiveTableState } from "./types";

// The export to Excel. `createTableExport` imports it with the first one, and the writer with it.

type Row = Record<string, unknown>;

export interface ExcelOptions {
  /** Of the file, and of the sheet with the rows. */
  name: string;
  content: "rows" | "groups" | "both";
  totals?: boolean;
  filters?: boolean;
  maxGroups?: number;
  maxRows?: number;
  columns: ColumnDef[];
  /** What the app writes in place of a value; `undefined`: as usual. */
  formatterOf: (column: ColumnDef) => (row: Row) => XlsxCell;
  signal: AbortSignal;
  onGroups: (done: number) => void;
}

/** The file of one export while it is made. */
export interface Excel {
  /** Those of the rows, with the currencies and units beside the amounts. */
  columns: ColumnDef[];
  row: (row: Row) => XlsxCell[];
  addRows: (rows: XlsxCell[][]) => Promise<void>;
  /** Refuses more rows than a sheet holds. */
  checkTotal: (total: number) => void;
  /** The groups and the totals are there. */
  loaded: Promise<unknown>;
  finish: (rows?: { rowCount: number; total?: number }) => Promise<ExportResultBase & ExcelExport>;
}

const MAX_GROUPS = 2000;
/** What the server answers at once: the groups of a request stand in the address of the next one. */
const GROUPS_AT_ONCE = 100;
/** Groups whose own groups are asked for side by side. */
const LEVELS_AT_ONCE = 6;
/** Room below the rows for the totals and a note. */
const ROOM = 100;

export function startExcel(state: ReactiveTableState, opts: ExcelOptions): Excel {
  const { content, signal } = opts;
  const { grouped } = state;
  const hasRows = content !== "groups";
  const hasGroups = content !== "rows";
  const def = state.tableDef.value;
  const grouping = state.grouping.value;
  if (hasGroups && (!def || !grouping)) {
    throw new Error(
      "[atscript-ui] An export of the groups needs a table with a `grouping`, whose server totals the rows.",
    );
  }

  // As it all is now, also when the user changes the table meanwhile.
  const textOptions = state.textOptions.value;
  const { locale } = textOptions;
  const scope = grouped.scope();
  const clock = grouped.clock.value;
  const texts = createGroupingTexts(state);
  const { t } = texts;
  const filterLines = opts.filters ? createFilterLines(state) : undefined;
  const now = new Date();
  const count = (value: number) => getNumberFormat(locale, {}).format(value);

  const share = requestShareOf(state);
  /** Never answered by a request that another part of the page has sent before. */
  const epoch = `export ${++runs}`;
  const ask = (query: AggregateQuery) =>
    share.ask(query, { epoch, signal, silent: true, isInner: true, isReported: false });
  const totalsOf = (totals: readonly GroupingTotal[]) =>
    loadTotals(def!, { scope, totals, clock }, ask);

  const book = createXlsx({ timeZone: textOptions.timeZone });

  // ── The rows ────────────────────────────────────────────────

  const known = new Map(state.allColumns.value.map((column) => [column.path, column]));
  const refColumn = (path: string, isCurrency: boolean): ColumnDef => {
    const label = t(isCurrency ? "UI_EXPORT_CURRENCY" : "UI_EXPORT_UNIT");
    return known.get(path) ?? { ...TEXT_COLUMN, path, label };
  };
  const columns = withRefs(opts.columns, {
    path: ({ path }) => path,
    refs: measureRefs,
    create: (path, column) => refColumn(path, isCurrencyOf(column, path)),
  });
  const cells = columns.map((column) => {
    const format = opts.formatterOf(column);
    return (row: Row): XlsxCell => {
      const own = format(row);
      return own === undefined ? exportCell(column, row, textOptions) : own;
    };
  });
  const rowsSheet = hasRows
    ? book.sheet(
        opts.name,
        columns.map((column) => ({
          label: column.label || column.path,
          width: sheetWidth(column, state.columnWidths.value[column.path]?.w),
        })),
      )
    : undefined;

  // ── What comes from the database besides them ───────────────

  const rowTotals = hasRows && opts.totals ? totalsBelow() : [];
  function totalsBelow(): GroupingTotal[] {
    const paths = new Set(columns.map(({ path }) => path));
    const totals =
      def && grouped.hasServer
        ? defaultTotals(groupingSourceOf(def)).filter(({ field }) => paths.has(field))
        : [];
    if (DEV && totals.length === 0) {
      console.warn(
        "[atscript-ui] The export has no totals: none of its columns has `@db.column.measure`, or " +
          "the rows do not come from a server that can total them.",
      );
    }
    return totals;
  }
  const rowTotalsLoad = rowTotals.length > 0 ? totalsOf(rowTotals) : undefined;
  const groupsLoad = hasGroups ? loadGroups() : undefined;
  const filtersLoad = filterLines?.load();
  const loaded = Promise.all([rowTotalsLoad, groupsLoad, filtersLoad]);
  // Told by whoever waits for it.
  loaded.catch(() => {});

  /** Level by level: when there are too many, those at the top are complete. */
  async function loadGroups(): Promise<GroupTree> {
    const { by, totals, sort } = grouping!;
    const line = totals.length > 0 ? await totalsOf(totals) : undefined;
    const max = Math.max(1, opts.maxGroups ?? MAX_GROUPS);
    const tree: GroupTree = { line: line?.groups[0], top: [], count: 0, hasMore: false };

    /** The groups in one group, `limit` at most. */
    async function level(parent: readonly GroupStep[], field: GroupingField, limit: number) {
      let settled: readonly string[] | undefined = line?.settled;
      const found = new Map<string, TotalsGroup>();
      let skip = 0;
      let more = true;
      while (more && found.size < limit) {
        const page = await loadTotals(
          def!,
          { scope, parent, by: field, totals, sort, limit: GROUPS_AT_ONCE, skip, clock, settled },
          ask,
        );
        if (page.isUnsettled) {
          // A currency came in since: the pages so far were cut by another order.
          settled = undefined;
          if (skip > 0) {
            found.clear();
            skip = 0;
            continue;
          }
        }
        skip += page.groups.length;
        for (const group of page.groups) {
          const key = groupKey(group.path);
          if (!found.has(key)) found.set(key, group);
        }
        more = page.more && page.groups.length > 0;
      }
      return { groups: [...found.values()], more };
    }

    let parents: { path: readonly GroupStep[]; children: GroupNode[] }[] = [
      { path: [], children: tree.top },
    ];
    for (const field of by) {
      const next: GroupNode[] = [];
      for (let i = 0; i < parents.length; i += LEVELS_AT_ONCE) {
        if (tree.count >= max) {
          tree.hasMore = true;
          break;
        }
        const part = parents.slice(i, i + LEVELS_AT_ONCE);
        const room = max - tree.count;
        const answers = await Promise.all(part.map(({ path }) => level(path, field, room)));
        for (const [k, { groups, more }] of answers.entries()) {
          const taken = groups.slice(0, max - tree.count);
          tree.hasMore ||= more || taken.length < groups.length;
          tree.count += taken.length;
          const nodes = taken.map((group): GroupNode => ({
            group,
            path: group.path,
            children: [],
          }));
          part[k]!.children.push(...nodes);
          next.push(...nodes);
        }
        opts.onGroups(tree.count);
      }
      await loadTexts(field, next);
      parents = next;
    }
    return tree;
  }

  async function loadTexts({ field, period }: GroupingField, nodes: GroupNode[]): Promise<void> {
    const column = known.get(field);
    if (!column?.valueHelpInfo || period) return;
    // A group has no other field of a row, so the dictionary alone has the label of its code.
    const values = nodes.map(({ path }) => ({ value: path.at(-1)!.value }));
    await state.loadValueTexts([{ ...column, path: "value", valueLabel: undefined }], values);
  }

  // ── Writing ─────────────────────────────────────────────────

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
      line.set(key, totalCell(total, known.get(total.field), entry, locale));
      for (const [path, value] of refs) line.set(path, refCell(value));
    }
    if (common.size === 0 && lines.size > 1) lines.delete("[]");
    return [...lines.values()];
  }

  async function writeRowTotals(sheet: XlsxSheet): Promise<void> {
    const group = (await rowTotalsLoad)?.groups[0];
    if (!group) return;
    const paths = new Set([
      ...rowTotals.map(({ field }) => field),
      ...columns.flatMap(measureRefs),
    ]);
    const labelAt = columns.findIndex(({ path }) => !paths.has(path));
    // A sum and an average are no line together: each function has its own.
    const fns = [...new Set(rowTotals.map(({ fn }) => fn))];
    // Apart from the rows, so that sorting and filtering leave them where they are.
    await sheet.add([[]]);
    for (const fn of fns) {
      const totals = rowTotals.filter((total) => total.fn === fn);
      const label = fn === "sum" ? t("UI_GROUP_TOTAL") : texts.totals(totals)[0]!.fnName;
      const byField = new Map(
        totals.map((total, i) => [total.field, texts.totals(totals)[i]!.key]),
      );
      const lines = linesOf(group, totals).map((line) =>
        columns.map(({ path }, i): XlsxCell => {
          if (i === labelAt) return label;
          return line.get(byField.get(path) ?? path);
        }),
      );
      await sheet.add(lines, { bold: true });
    }
  }

  async function writeGroups(): Promise<string[]> {
    const { by, totals } = grouping!;
    const tree = (await groupsLoad)!;
    const infos = texts.totals(totals);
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
      ...by.map(({ field, period }) => ({
        label: period ? `${texts.label(field)} (${texts.period(period)})` : texts.label(field),
        width: sheetWidth(known.get(field)!),
      })),
      ...refPaths.map((path) => ({ label: refColumn(path, refs.get(path)!).label })),
      ...infos.map(({ text, column }) => ({
        label: text,
        ...(column && { width: sheetWidth({ ...column, label: text }) }),
      })),
    ];
    const sheet = book.sheet(t("UI_TABLE_GROUPS"), header, {
      // Sorting would tear the groups from those they stand in.
      filter: false,
      levels: by.length - 1,
    });
    const names = (path: readonly GroupStep[]) => by.map((_, i) => path[i] && groupCell(path[i]));
    const write = async (group: TotalsGroup, first: readonly XlsxCell[], style: object) => {
      const lines = linesOf(group, totals).map((line) => [
        ...first,
        ...refPaths.map((path) => line.get(path)),
        ...infos.map(({ key }: TotalInfo) => line.get(key)),
      ]);
      await sheet.add(lines, style);
    };
    const visit = async (nodes: readonly GroupNode[]): Promise<void> => {
      for (const { group, path, children } of nodes) {
        // Each line has the names of the groups it stands in, so that it can be read alone.
        await write(group, names(path), { level: path.length - 1 });
        await visit(children);
      }
    };
    await visit(tree.top);
    if (tree.line) {
      const first = by.map((_, i): XlsxCell => (i === 0 ? t("UI_GROUP_TOTAL") : null));
      await write(tree.line, first, { bold: true });
    }
    if (tree.hasMore) {
      await sheet.add([[], [t("UI_EXPORT_GROUPS_CUT", { count: count(tree.count) })]]);
    }
    return header.map(({ label }) => label);
  }

  function groupCell(step: GroupStep): XlsxCell {
    const column = known.get(step.field);
    if (step.value === null || step.value === undefined || step.value === "")
      return texts.group(step);
    if (step.period === "day" && typeof step.value === "string")
      return { value: step.value, format: { date: "day" } };
    if (step.period || !column) return texts.group(step);
    return exportCell(
      { ...column, path: "value", valueLabel: undefined },
      { value: step.value },
      textOptions,
    );
  }

  return {
    columns,
    row: (row) => cells.map((cell) => cell(row)),
    addRows: (rows) => rowsSheet!.add(rows),
    checkTotal(total) {
      if (Math.min(total, opts.maxRows ?? Infinity) <= XLSX_MAX_ROWS - ROOM) return;
      throw new ExportError(
        "tooManyRows",
        `A sheet of Excel holds ${XLSX_MAX_ROWS} rows, and there are ${total}. Filter the table, or set \`maxRows\`.`,
      );
    },
    loaded,
    async finish(rows) {
      const { rowCount = 0, total } = rows ?? {};
      // Fewer than there were is no cut: some may have been deleted meanwhile.
      const isCut = rowCount === opts.maxRows && (total === undefined || total > rowCount);
      const cut = t("UI_EXPORT_ROWS_CUT", { count: count(rowCount) });
      if (rowsSheet) {
        rowsSheet.endData();
        await writeRowTotals(rowsSheet);
        if (isCut) await rowsSheet.add([[], [cut]]);
      }
      const tree = await groupsLoad;
      const groupColumns = tree && (await writeGroups());
      if (filterLines) {
        const sheet = book.sheet(
          t("UI_TABLE_FILTERS"),
          [
            { label: t("UI_FILTER_TITLE"), width: 24 },
            { label: t("UI_TABLE_VALUE"), width: 60 },
          ],
          { filter: false },
        );
        await sheet.add([
          [t("UI_EXPORT_DATE"), now],
          ...(rows ? [[t("UI_GROUP_ROW_COUNT"), total ?? rowCount]] : []),
          ...filterLines.write(),
          ...(rows && isCut ? [[], [cut]] : []),
        ]);
      }
      const file = await book.finish();
      return {
        ...(rowsSheet || !groupColumns
          ? {
              columns: columns.map((column) => column.label || column.path),
              columnPaths: columns.map(({ path }) => path),
            }
          : { columns: groupColumns, columnPaths: [] }),
        rowCount,
        total,
        file,
        cutTexts: book.cutTexts,
        ...(tree && { groupCount: tree.count, hasMoreGroups: tree.hasMore }),
      };
    },
  };
}

let runs = 0;

interface GroupNode {
  group: TotalsGroup;
  path: readonly GroupStep[];
  children: GroupNode[];
}
interface GroupTree {
  /** The totals over all rows. */
  line: TotalsGroup | undefined;
  top: GroupNode[];
  count: number;
  hasMore: boolean;
}

/** For a currency or a unit that is no column of the table. */
const TEXT_COLUMN = {
  type: "text",
  sortable: false,
  filterable: false,
  nullable: true,
  order: 0,
} satisfies Omit<ColumnDef, "path" | "label">;

/** Whether the field at `path`, one of `measureRefs(column)`, holds the currency; else the unit. */
const isCurrencyOf = (column: ColumnDef, path: string): boolean =>
  column.currencyRefField !== undefined && measureRefs(column)[0] === path;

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
  if (!column || fn === "count" || fn === "countDistinct") {
    return { value: Number(value), format: { digits: 0 } };
  }
  // An average has digits without an end, which would make a text of an exact number.
  const number = fn === "avg" ? Number(value) : value;
  return numberCell(column, number, (path) => refs?.[path], locale);
}

/** The user's filters in words, as the chips have them. */
function createFilterLines(state: ReactiveTableState) {
  const words = createConditionFormat(state);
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
