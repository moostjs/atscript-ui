import { computed, ref, type ComputedRef, type Ref } from "../reactivity";
import { quoted, type ColumnDef } from "@atscript/ui";
import {
  collectExportRows,
  DEV,
  ExportAbortError,
  getCellValue,
  resolveExportValue,
  toCsv,
  withStableOrder,
  type CsvOptions,
  type ExportScalar,
  type XlsxCell,
} from "@atscript/ui-table";
import { loadExcel } from "./load-excel";
import type { ReactiveTableState } from "./types";

/**
 * Per-cell formatter override. Return `undefined` to fall back to the default. An Excel file can
 * also take a `Date`, or a value with its format: `{ value: 0.25, format: { unit: "kg" } }`; the
 * other formats write the value of these alone, a `Date` as ISO text.
 */
export type ExportCellFormatter = (
  value: unknown,
  column: ColumnDef,
  row: Record<string, unknown>,
) => XlsxCell;

export interface ExportRowsOptions {
  /**
   * `'visible'` (default) exports the visible columns in their current display
   * order, minus the client-owned ([display](/tables/display-columns)) ones —
   * nothing on the server backs them, so they would export as an empty column
   * unless a `formatters` entry fills them in. An array of column paths
   * exports exactly those, in that order, display columns included.
   */
  columns?: "visible" | string[];
  /**
   * `'csv'` (default) renders a CSV string; `'xlsx'` an Excel file with real numbers and dates, whose
   * writer is loaded with the first one; `'rows'` returns scalar arrays.
   */
  format?: "csv" | "xlsx" | "rows";
  /**
   * With `'xlsx'`: the rows (default), the groups of the table's `grouping`, or both, each as a sheet
   * of its own.
   */
  content?: "rows" | "groups" | "both";
  /**
   * With `'xlsx'`: the totals over all rows below them, from the database, a line per currency.
   * The sheet of the groups has them in any case.
   */
  totals?: boolean;
  /**
   * With `'xlsx'`: a sheet that says which filters the user had set, when, and how many rows there
   * are. The app's `forceFilters` are not written.
   */
  filters?: boolean;
  /** With the groups: how many at most. Default 2000. The file says so when there are more. */
  maxGroups?: number;
  /** Rows per request while paging. Default 1000. */
  pageSize?: number;
  /**
   * Requests at the same time. Default 3. The first one goes alone, as it brings the number of rows;
   * an endpoint that does not tell it is asked page after page.
   */
  concurrency?: number;
  /**
   * Cancels the run at once, with all requests on their way (a `queryFn` of the app gets a signal,
   * too); the promise rejects with an `AbortError`.
   */
  signal?: AbortSignal;
  /** Called after each page that has come. `total` is the first page's `count`, when the endpoint reports one. */
  onProgress?: (done: number, total?: number) => void;
  /** Global cell formatter, applied to every column that has no `formatters` entry. */
  formatCell?: ExportCellFormatter;
  /** Per-column formatters keyed by column path. Win over `formatCell`. */
  formatters?: Record<string, ExportCellFormatter>;
  /** Name of the file. `.csv` or `.xlsx` is appended when missing. Default `"export"`. */
  filename?: string;
  /**
   * CSV writer settings — `bom`, `escapeFormulas`, `delimiter`. Ignored by
   * the other formats.
   */
  csv?: CsvOptions;
  /** Hard ceiling on exported rows. */
  maxRows?: number;
}

export interface ExportResultBase {
  /** Header labels, in export order. */
  columns: string[];
  /** Column paths, in export order. */
  columnPaths: string[];
  /** How many data rows the run collected. */
  rowCount: number;
  /** Total the endpoint reported for the query, when it reported one. */
  total?: number;
}

/** A finished export. `format` discriminates the payload. */
export type ExportResult =
  | (ExportResultBase & { format: "csv"; csv: string; filename: string })
  | (ExportResultBase & ExcelExport & { format: "xlsx"; filename: string })
  | (ExportResultBase & { format: "rows"; rows: ExportScalar[][] });

/** What an export to Excel has besides its rows. */
export interface ExcelExport {
  file: Blob;
  /** Texts longer than a cell of Excel can hold (32,767 characters): they end with "…". */
  cutTexts: number;
  /** With the groups: how many the file has, and whether there are more. */
  groupCount?: number;
  hasMoreGroups?: boolean;
}

/** Why an export was refused, for a message to the user. */
export type ExportErrorCode =
  /** More rows than a sheet of Excel holds. */
  | "tooManyRows"
  /** The code that writes Excel files did not load: no connection, or a new version of the app. */
  | "writerNotLoaded";

/** An export that did not take place. A request that failed rejects with its own error. */
export class ExportError extends Error {
  override readonly name = "ExportError";
  constructor(
    readonly code: ExportErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(`[atscript-ui] ${message}`, options);
  }
}

/** Progress of the run in flight: rows collected so far, and the reported total. */
export interface ExportProgress {
  done: number;
  total?: number;
}

export interface UseTableExportReturn {
  /**
   * Run an export against the table's CURRENT query. Rejects when a run is
   * already in flight — one handle runs one export at a time.
   */
  exportRows: (opts?: ExportRowsOptions) => Promise<ExportResult>;
  /** `true` while an `exportRows` call is in flight. */
  exporting: ComputedRef<boolean>;
  /** Progress of the in-flight run, or `null` while idle. */
  progress: Ref<ExportProgress | null>;
}

type Row = Record<string, unknown>;

/**
 * Exports the table's data as it is queried right now: snapshots the table's own query at call
 * time (`state.buildQuery()`), pages through every result over the table's own fetch path
 * (`state.fetchPage()`), and writes the values from the column metadata the cells read.
 */
export function createTableExport(state: ReactiveTableState): UseTableExportReturn {
  const progress = ref<ExportProgress | null>(null);
  const exporting = computed(() => progress.value !== null);

  function resolveColumns(selection: ExportRowsOptions["columns"], opts: ExportRowsOptions) {
    if (selection && selection !== "visible") {
      const byPath = new Map(state.allColumns.value.map((c) => [c.path, c]));
      // A path that is no column is read from the rows as it is, under its own name: they have it
      // when `alwaysSelected` asks for it, or when they are the app's own.
      return selection.map((path) => byPath.get(path) ?? rawColumn(path));
    }
    // A client-owned column has no server field behind it, so the default set
    // leaves it out: it would be an always-empty column. An explicit
    // `formatters` entry means the app can fill it, so it stays.
    const local = state.localColumnPaths.value;
    const visible = state.columns.value;
    if (local.size === 0) return visible;
    return visible.filter((c) => !local.has(c.path) || opts.formatters?.[c.path]);
  }

  /** Loads the rows of `columns`: `mapRow` makes something of each, `onRows` takes a page of it. */
  async function loadRows<T>(
    columns: ColumnDef[],
    opts: ExportRowsOptions,
    use: {
      signal?: AbortSignal;
      mapRow: (row: Row) => T;
      onRows?: (rows: T[]) => Promise<void>;
      /** Of the first page: may refuse the export. */
      onTotal?: (total: number) => void;
    },
  ) {
    const primaryKeys = state.tableDef.value?.primaryKeys ?? [];
    // `buildQuery` drops client-owned columns from `$select` itself, so a
    // display column in the export list costs nothing on the wire.
    const query = withStableOrder(
      state.buildQuery({ columnPaths: columns.map((c) => c.path), includeActions: false }),
      primaryKeys,
    );
    // The app's own paths that are no column, until a row has something for them.
    const known = new Set(state.allColumns.value.map((c) => c.path));
    const missing = new Set(
      DEV
        ? columns.flatMap(({ path }) => (known.has(path) || opts.formatters?.[path] ? [] : [path]))
        : [],
    );
    let rowCount = 0;
    // Rows are formatted inside the pager, so a big export holds a few
    // pages of raw rows at a time instead of the whole dataset twice.
    const { rows, total } = await collectExportRows<T>({
      query,
      primaryKeys,
      pageSize: opts.pageSize,
      concurrency: opts.concurrency,
      maxRows: opts.maxRows,
      signal: use.signal,
      // a page's codes read their dictionary texts first (one batched read per dictionary)
      fetchPage: async (q, page, size, ...options) => {
        const result = await state.fetchPage(q, page, size, ...options);
        // a lower bound is no total: the export goes on until a short page
        const count = result.more ? undefined : result.count;
        if (page === 1 && count !== undefined) use.onTotal?.(count);
        options[0]?.signal.throwIfAborted();
        await state.loadValueTexts(columns, result.data ?? []);
        return { ...result, count };
      },
      mapRow: (row) => {
        for (const path of missing)
          if ((getCellValue(row, path) ?? "") !== "") missing.delete(path);
        return use.mapRow(row);
      },
      onRows: use.onRows,
      onProgress: (done, reported) => {
        rowCount = done;
        progress.value = { done, total: reported };
        opts.onProgress?.(done, reported);
      },
    });

    if (missing.size > 0 && rowCount > 0) {
      console.warn(
        `[atscript-ui] The export has nothing for ${quoted(missing)}: no column of the table has this path, ` +
          "and the rows come without it. `alwaysSelected` fetches a field that is no column.",
      );
    }
    return { rows, rowCount, total };
  }

  /** The app's formatters for a column, built once per run; `undefined`: as usual. */
  function formatterOf(column: ColumnDef, opts: ExportRowsOptions): (row: Row) => XlsxCell {
    const own = opts.formatters?.[column.path];
    const { formatCell } = opts;
    if (!own && !formatCell) return () => undefined;
    return (row) => {
      const raw = getCellValue(row, column.path);
      const out = own?.(raw, column, row);
      return out === undefined ? formatCell?.(raw, column, row) : out;
    };
  }

  async function exportPlain(opts: ExportRowsOptions): Promise<ExportResult> {
    const columns = resolveColumns(opts.columns, opts);
    // the cells' text options: the file reads like the screen
    const textOptions = state.textOptions.value;
    const resolvers = columns.map((column) => {
      const format = formatterOf(column, opts);
      return (row: Row): ExportScalar => {
        const out = format(row);
        return out === undefined ? resolveExportValue(column, row, textOptions) : scalarOf(out);
      };
    });
    const { rows, rowCount, total } = await loadRows(columns, opts, {
      signal: opts.signal,
      mapRow: (row) => resolvers.map((resolve) => resolve(row)),
    });
    const base: ExportResultBase = {
      columns: columns.map((c) => c.label || c.path),
      columnPaths: columns.map((c) => c.path),
      rowCount,
      total,
    };
    if (opts.format === "rows") return { ...base, format: "rows", rows };
    return {
      ...base,
      format: "csv",
      filename: `${fileName(opts.filename)}.csv`,
      csv: toCsv(base.columns, rows, opts.csv),
    };
  }

  async function exportExcel(opts: ExportRowsOptions): Promise<ExportResult> {
    const { startExcel } = await loadExcel();
    const abort = new AbortController();
    const onAbort = () => abort.abort();
    if (opts.signal?.aborted) throw new ExportAbortError();
    opts.signal?.addEventListener("abort", onAbort);
    const { signal } = abort;
    try {
      const { content = "rows" } = opts;
      const name = fileName(opts.filename);
      const excel = startExcel(state, {
        ...opts,
        content,
        name,
        columns: resolveColumns(opts.columns, opts),
        formatterOf: (column) => formatterOf(column, opts),
        signal,
        onGroups: (done) => {
          if (content !== "groups") return;
          progress.value = { done };
          opts.onProgress?.(done);
        },
      });
      // Whichever fails first ends the others.
      const [loaded] = await Promise.all([
        content === "groups"
          ? undefined
          : loadRows(excel.columns, opts, {
              signal,
              mapRow: excel.row,
              onRows: excel.addRows,
              onTotal: excel.checkTotal,
            }),
        excel.loaded,
      ]);
      const file = await excel.finish(loaded);
      return { ...file, format: "xlsx", filename: `${name}.xlsx` };
    } catch (error) {
      throw opts.signal?.aborted ? new ExportAbortError() : error;
    } finally {
      opts.signal?.removeEventListener("abort", onAbort);
      abort.abort();
    }
  }

  async function exportRows(opts: ExportRowsOptions = {}): Promise<ExportResult> {
    // One handle, one run: a second call would otherwise share `progress` and
    // let the first run's cleanup clear the second run's in-flight flag.
    if (progress.value !== null) {
      throw new Error("[atscript-ui] exportRows() is already running on this handle.");
    }
    if (opts.format !== "xlsx" && opts.content && opts.content !== "rows") {
      throw new Error('[atscript-ui] exportRows() writes groups only with `format: "xlsx"`.');
    }
    progress.value = { done: 0 };
    try {
      return await (opts.format === "xlsx" ? exportExcel(opts) : exportPlain(opts));
    } finally {
      progress.value = null;
    }
  }

  return { exportRows, exporting, progress };
}

/** What a format without cells of its own writes for one. */
function scalarOf(cell: XlsxCell): ExportScalar {
  const value =
    typeof cell === "object" && cell !== null && !(cell instanceof Date) ? cell.value : cell;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  return value ?? null;
}

/**
 * Hand a finished CSV or Excel export to the browser as a file download. Returns
 * `false` without doing anything when there is no DOM (SSR / a worker), so a
 * server render can call it unguarded.
 */
export function downloadExport(result: ExportResult): boolean {
  if (result.format === "rows") {
    throw new Error(
      "[atscript-ui] downloadExport() needs a file: an export with `format: 'csv'` or `'xlsx'`.",
    );
  }
  if (typeof document === "undefined" || typeof URL?.createObjectURL !== "function") return false;
  const blob =
    result.format === "xlsx"
      ? result.file
      : new Blob([result.csv], { type: "text/csv;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = result.filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(href);
  return true;
}

/** Without the suffix of a table's file, which its format decides. */
const fileName = (name = "export"): string => name.replace(/\.(?:csv|xlsx)$/i, "") || "export";

/** Minimal column for an export path that is not one of the table's columns. */
function rawColumn(path: string): ColumnDef {
  return {
    path,
    label: path,
    type: "text",
    sortable: false,
    filterable: false,
    nullable: true,
    order: 0,
  };
}
