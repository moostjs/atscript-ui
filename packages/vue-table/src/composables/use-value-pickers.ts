import type { ColumnDef } from "@atscript/ui";
import { createDistinctPicker } from "@atscript/ui-core/table";
import { useTableContext } from "./use-table-state";

/**
 * A dropdown over the distinct values of `column` (`@ui.valueHelp.distinct`)
 * in the table around it — the stock filter field's, for a
 * custom one. `search(text)` puts the first `opts.limit` (default 100) values
 * matching `text` into `results` — `__value` / `__label` rows — with
 * `querying` and `queryError` following it; the latest search wins. `more`:
 * more values follow (the filter dialog pages them). It reads through
 * `state.valuePickers.distinctPager(column)`, whose unsearched first page —
 * the one the filter dialog lists — is reused (30 s per scope, until the data
 * drops), so a dropdown searches on every open.
 */
export function useDistinctPicker(column: ColumnDef, opts: { limit?: number } = {}) {
  return createDistinctPicker(column, useTableContext().state, opts);
}
