import { computed, ref, type ComputedRef, type Ref } from "../reactivity";
import { quoted, type ColumnDef } from "@atscript/ui";
import {
  collectExportRows,
  DEV,
  getCellValue,
  resolveExportValue,
  toCsv,
  withStableOrder,
  type CsvOptions,
  type ExportScalar,
} from "@atscript/ui-table";
import type { ReactiveTableState } from "./types";

/** Per-cell formatter override. Return `undefined` to fall back to the default. */
export type ExportCellFormatter = (
  value: unknown,
  column: ColumnDef,
  row: Record<string, unknown>,
) => ExportScalar | undefined;

export interface ExportRowsOptions {
  /**
   * `'visible'` (default) exports the visible columns in their current display
   * order, minus the client-owned ([display](/tables/display-columns)) ones —
   * nothing on the server backs them, so they would export as an empty column
   * unless a `formatters` entry fills them in. An array of column paths
   * exports exactly those, in that order, display columns included.
   */
  columns?: "visible" | string[];
  /** `'csv'` (default) renders a CSV string; `'rows'` returns scalar arrays. */
  format?: "csv" | "rows";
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
  /** File name for `format: 'csv'`. `.csv` is appended when missing. Default `"export.csv"`. */
  filename?: string;
  /**
   * CSV writer settings — `bom`, `escapeFormulas`, `delimiter`. Ignored by
   * `format: 'rows'`.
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
  | (ExportResultBase & { format: "rows"; rows: ExportScalar[][] });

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

  /**
   * One value resolver per column, built once per run: the formatter lookup
   * happens here instead of per cell (union-option labels are Map-backed in `optionLabel`).
   */
  function resolversFor(
    columns: ColumnDef[],
    opts: ExportRowsOptions,
  ): ((row: Record<string, unknown>) => ExportScalar)[] {
    // the cells' text options: the file reads like the screen
    const textOptions = state.textOptions.value;
    return columns.map((column) => {
      const perColumn = opts.formatters?.[column.path];
      const formatCell = opts.formatCell;
      return (row) => {
        const raw = getCellValue(row, column.path);
        if (perColumn) {
          const out = perColumn(raw, column, row);
          if (out !== undefined) return out;
        }
        if (formatCell) {
          const out = formatCell(raw, column, row);
          if (out !== undefined) return out;
        }
        return resolveExportValue(column, row, textOptions);
      };
    });
  }

  async function exportRows(opts: ExportRowsOptions = {}): Promise<ExportResult> {
    // One handle, one run: a second call would otherwise share `progress` and
    // let the first run's cleanup clear the second run's in-flight flag.
    if (progress.value !== null) {
      throw new Error("[atscript-ui] exportRows() is already running on this handle.");
    }
    const columns = resolveColumns(opts.columns, opts);
    const columnPaths = columns.map((c) => c.path);
    // `buildQuery` drops client-owned columns from `$select` itself, so a
    // display column in the export list costs nothing on the wire.
    const primaryKeys = state.tableDef.value?.primaryKeys ?? [];
    const query = withStableOrder(
      state.buildQuery({ columnPaths, includeActions: false }),
      primaryKeys,
    );
    const resolvers = resolversFor(columns, opts);
    // The paths that are no column, until a row has something for them.
    const known = new Set(state.allColumns.value.map((c) => c.path));
    const missing = new Set(DEV ? columnPaths.filter((path) => !known.has(path)) : []);

    progress.value = { done: 0 };
    try {
      // Rows are formatted inside the pager, so a big export holds one
      // page of raw rows at a time instead of the whole dataset twice.
      const { rows: matrix, total } = await collectExportRows<ExportScalar[]>({
        query,
        primaryKeys,
        pageSize: opts.pageSize,
        concurrency: opts.concurrency,
        maxRows: opts.maxRows,
        signal: opts.signal,
        // a page's codes read their dictionary texts first (one batched read per dictionary)
        fetchPage: async (q, page, size, ...options) => {
          const result = await state.fetchPage(q, page, size, ...options);
          opts.signal?.throwIfAborted();
          await state.loadValueTexts(columns, result.data ?? []);
          // a lower bound is no total: the export goes on until a short page
          return result.more ? { ...result, count: undefined } : result;
        },
        mapRow: (row) => {
          const cells = resolvers.map((resolve) => resolve(row));
          for (const path of missing) {
            if ((cells[columnPaths.indexOf(path)] ?? "") !== "") missing.delete(path);
          }
          return cells;
        },
        onProgress: (done, reported) => {
          progress.value = { done, total: reported };
          opts.onProgress?.(done, reported);
        },
      });

      if (missing.size > 0 && matrix.length > 0) {
        console.warn(
          `[atscript-ui] The export has nothing for ${quoted(missing)}: no column of the table has this path, ` +
            "and the rows come without it. `alwaysSelected` fetches a field that is no column.",
        );
      }

      const header = columns.map((c) => c.label || c.path);
      const base: ExportResultBase = {
        columns: header,
        columnPaths,
        rowCount: matrix.length,
        total,
      };
      if (opts.format === "rows") return { ...base, format: "rows", rows: matrix };
      return {
        ...base,
        format: "csv",
        filename: withCsvSuffix(opts.filename ?? "export.csv"),
        csv: toCsv(header, matrix, opts.csv),
      };
    } finally {
      progress.value = null;
    }
  }

  return { exportRows, exporting, progress };
}

/**
 * Hand a finished CSV export to the browser as a file download. Returns
 * `false` without doing anything when there is no DOM (SSR / a worker), so a
 * server render can call it unguarded.
 */
export function downloadExport(result: ExportResult): boolean {
  if (result.format !== "csv") {
    throw new Error("[atscript-ui] downloadExport() needs a `format: 'csv'` export result.");
  }
  if (typeof document === "undefined" || typeof URL?.createObjectURL !== "function") return false;
  const blob = new Blob([result.csv], { type: "text/csv;charset=utf-8" });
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

function withCsvSuffix(name: string): string {
  return name.toLowerCase().endsWith(".csv") ? name : `${name}.csv`;
}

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
