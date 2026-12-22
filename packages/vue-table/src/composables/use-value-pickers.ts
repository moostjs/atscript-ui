import { ref, shallowRef } from "vue";
import type { PageResult } from "@atscript/db-client";
import { optionValue, type ColumnDef, type UiT } from "@atscript/ui";
import type { ReactiveTableState } from "../types";
import { useTableContext } from "./use-table-state";

type Row = Record<string, unknown>;

/** The single "Value" column of an options or distinct-values picker table (rows carry `__value` / `__label`). */
export function valueColumn(sortable: boolean, t: UiT): ColumnDef {
  return {
    path: "__label",
    label: t("UI_TABLE_VALUE"),
    type: "text",
    sortable,
    filterable: false,
    nullable: false,
    order: 0,
  };
}

/**
 * The rows of an options picker table, one per option of `column`: `__value`
 * — the typed literal (`true`, `3`) the server's filter accepts — `__label`
 * and `__key`. The inline dropdown and the dialog list the same rows.
 */
export function optionRows(column: Pick<ColumnDef, "options">): Row[] {
  return (column.options ?? []).map((opt) => ({
    __key: opt.key,
    __label: opt.label,
    __value: optionValue(opt),
  }));
}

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

export function createDistinctPicker(
  column: ColumnDef,
  state: Pick<ReactiveTableState, "valuePickers">,
  opts: { limit?: number } = {},
) {
  const { limit = 100 } = opts;
  const results = shallowRef<Row[]>([]);
  const more = ref(false);
  const querying = ref(false);
  const queryError = shallowRef<Error | null>(null);
  let searches = 0;

  async function search(text: string): Promise<void> {
    const mine = ++searches;
    querying.value = true;
    let page: PageResult<Row> | undefined;
    let error: Error | null = null;
    try {
      page = await state.valuePickers.distinctPager(column)(text, 1, limit);
    } catch (err) {
      error = err instanceof Error ? err : new Error(String(err));
    }
    if (mine !== searches) return;
    results.value = page?.data ?? [];
    more.value = !!page && page.count > limit;
    queryError.value = error;
    querying.value = false;
  }

  return { results, more, querying, queryError, search };
}
