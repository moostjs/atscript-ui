import { getNumberFormat, type ColumnDef } from "@atscript/ui";
import {
  DEV,
  exportValuesOf,
  groupKey,
  loadTotals,
  type ExportValue,
  type ExportValues,
  type GroupingField,
  type GroupingTotal,
  type GroupStep,
  type TotalsGroup,
  type XlsxCell,
} from "@atscript/ui-table";
import { createXlsx, type XlsxSheet } from "@atscript/ui-table/xlsx";
import type { AggregateQuery } from "@uniqu/core";
import { ofServer } from "../network";
import { createFilterLines, createSheets, filterHeader, isWithoutTotals } from "./export-sheets";
import type { ExportTexts } from "./export-texts";
import { createLane, requestShareOf } from "./grouping/request-share";
import {
  ExportError,
  MAX_SHEET_ROWS,
  type ExcelExport,
  type ExportResultBase,
} from "./table-export";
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
  /** Requests for groups and totals at the same time. */
  concurrency?: number;
  columns: ColumnDef[];
  values?: ExportValues;
  /** What the app writes in place of a value; `undefined`: as usual. */
  formatterOf: (column: ColumnDef, value: ExportValue) => (row: Row) => XlsxCell;
  signal: AbortSignal;
  texts: ExportTexts;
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

export function startExcel(state: ReactiveTableState, opts: ExcelOptions): Excel {
  const { content, signal } = opts;
  const { grouped } = state;
  const def = state.tableDef.value;
  const hasRows = content !== "groups";
  /** The server would refuse them: the rows alone are written, and the file says so. */
  const isSearched = isWithoutTotals(state);
  if (isSearched && !hasRows) {
    throw new ExportError(
      "noTotals",
      "The server has no totals while the rows are searched, so there are no groups to export.",
    );
  }
  const grouping = state.grouping.value;
  // The user may have taken all levels away: then there are the totals alone.
  const isUngrouped = hasRows && grouping?.by.length === 0;
  const hasGroups = content !== "rows" && !isSearched && !isUngrouped;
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
  const t = (id: string, params?: Record<string, unknown>) => textOptions.t!(id, params);
  const filterLines = opts.filters ? createFilterLines(state) : undefined;
  const now = new Date();
  const count = (value: number) => getNumberFormat(locale, {}).format(value);

  const share = requestShareOf(state);
  /** Never answered by a request that another part of the page has sent before. */
  const epoch = `export ${++runs}`;
  const lane = createLane(opts.concurrency);
  const ask = async (query: AggregateQuery) =>
    ofServer(await share.ask(query, { epoch, signal, silent: true, lane, isReported: false }));
  const totalsOf = (totals: readonly GroupingTotal[]) =>
    loadTotals(def!, { scope, totals, clock }, ask);

  const book = createXlsx({ timeZone: textOptions.timeZone });

  // ── The rows ────────────────────────────────────────────────

  const sheets = createSheets(state, {
    values: opts.values,
    textOptions,
    formatterOf: opts.formatterOf,
  });
  const rowsPart = sheets.rows(opts.columns);
  const { columns, parts } = rowsPart;
  const rowsSheet = hasRows
    ? book.sheet(
        opts.name,
        parts.map(({ label, width }) => ({ label, width })),
      )
    : undefined;

  const columnOf = (path: string) => state.allColumns.value.find((column) => column.path === path);

  // ── What comes from the database besides them ───────────────

  const rowTotals = hasRows && opts.totals && !isSearched ? totalsBelow() : [];
  function totalsBelow(): GroupingTotal[] {
    const totals = rowsPart.totals();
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
  const filtersLoad = filterLines?.load(opts.texts);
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
      for (let i = 0; i < parents.length; i += lane.size) {
        if (tree.count >= max) {
          tree.hasMore = true;
          break;
        }
        const part = parents.slice(i, i + lane.size);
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
    const column = columnOf(field);
    if (!column?.valueHelpInfo || period) return;
    if (exportValuesOf(opts.values, field).every((value) => value === "raw")) return;
    // A group has no other field of a row, so the dictionary alone has the label of its code.
    const values = nodes.map(({ path }) => ({ value: path.at(-1)!.value }));
    await opts.texts.load([{ ...column, path: "value", valueLabel: undefined }], values, field);
  }

  // ── Writing ─────────────────────────────────────────────────

  async function writeRowTotals(sheet: XlsxSheet): Promise<void> {
    const group = (await rowTotalsLoad)?.groups[0];
    if (!group) return;
    // Apart from the rows, so that sorting and filtering leave them where they are.
    await sheet.add([[]]);
    await sheet.add(rowsPart.totalLines(group, rowTotals), { bold: true });
  }

  async function writeGroups(): Promise<string[]> {
    const tree = (await groupsLoad)!;
    const part = sheets.groups(grouping!);
    const sheet = book.sheet(t("UI_TABLE_GROUPS"), part.header, {
      // Sorting would tear the groups from those they stand in.
      filter: false,
      levels: Math.max(0, grouping!.by.length - 1),
    });
    const visit = async (nodes: readonly GroupNode[]): Promise<void> => {
      for (const { group, children } of nodes) {
        await sheet.add(part.group(group), { level: group.path.length - 1 });
        await visit(children);
      }
    };
    await visit(tree.top);
    if (tree.line) await sheet.add(part.total(tree.line), { bold: true });
    if (tree.hasMore) {
      await sheet.add([[], [t("UI_EXPORT_GROUPS_CUT", { count: count(tree.count) })]]);
    }
    return part.header.map(({ label }) => label);
  }

  return {
    columns,
    row: (row) => parts.map((part) => part.cell(row)),
    addRows: (rows) => rowsSheet!.add(rows),
    checkTotal(total) {
      if (Math.min(total, opts.maxRows ?? Infinity) <= MAX_SHEET_ROWS) return;
      throw new ExportError(
        "tooManyRows",
        `An Excel file takes ${MAX_SHEET_ROWS} rows, and there are ${total}. Filter the table, or set \`maxRows\`.`,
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
        if (isSearched && (opts.totals || content === "both")) {
          await rowsSheet.add([[], [t("UI_GROUP_NO_SEARCH")]]);
        }
      }
      const tree = await groupsLoad;
      const groupColumns = tree && (await writeGroups());
      if (filterLines) {
        const sheet = book.sheet(t("UI_TABLE_FILTERS"), filterHeader(t), { filter: false });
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
              columns: parts.map(({ label }) => label),
              columnPaths: parts.map(({ column }) => column.path),
            }
          : { columns: groupColumns, columnPaths: [] }),
        rowCount,
        total,
        file,
        cutTexts: book.cutTexts,
        missingTexts: opts.texts.missing(),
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
