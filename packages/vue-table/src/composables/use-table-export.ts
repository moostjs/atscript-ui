import { createTableExport, type UseTableExportReturn } from "@atscript/ui-core/table";
import { useTableContext, type TableContext } from "./use-table-state";

export {
  downloadExport,
  ExportError,
  type ExcelExport,
  type ExportCellFormatter,
  type ExportErrorCode,
  type ExportProgress,
  type ExportResult,
  type ExportResultBase,
  type ExportRowsOptions,
  type ExportSettings,
  type UseTableExportReturn,
} from "@atscript/ui-core/table";

/**
 * Export the table's data as it is queried right now.
 *
 * The export snapshots the table's own query at call time — the same filters,
 * sorters, search term, force-filters and `$select` projection the on-screen
 * fetch uses (`state.buildQuery()`), through the same fetch path
 * (`state.fetchPage()`, so a custom `queryFn` is honoured) — then pages
 * through every result instead of one page. The primary key(s) are appended
 * to the sort as a tiebreaker so pages never overlap or skip.
 *
 * Values come out of the same column metadata the cells read: union/enum keys
 * become their labels, a code shows with its text (a page's dictionary texts
 * are read before its rows are written), dates become ISO
 * strings, arrays join. Override per column with `formatters`, or globally
 * with `formatCell`.
 *
 * ```ts
 * const { exportRows } = useTableExport()
 * downloadExport(await exportRows({ filename: "orders.csv", csv: { bom: true } }))
 * downloadExport(await exportRows({ filename: "orders", format: "xlsx", totals: true }))
 * ```
 */
export function useTableExport(ctx?: TableContext): UseTableExportReturn {
  return createTableExport((ctx ?? useTableContext()).state);
}
