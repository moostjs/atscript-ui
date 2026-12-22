import { computed, onScopeDispose, shallowRef, type ComputedRef } from "vue";
import type { Unit } from "@atscript/ui-core/reactivity";
import { until } from "@vueuse/core";
import {
  valueHelpColumns,
  valueHelpSelect,
  valueHelpSource,
  type ClientFactory,
  type ColumnDef,
  type ResolvedValueHelp,
  type ValueHelpInfo,
  type ValueHelpSource,
} from "@atscript/ui";
import type { ReactiveTableState } from "../types";
import { createTable, provideTable, type Table, type UseTableOptions } from "./use-table";
import { useTableContextOptional, useTableEnv, type TableEnv } from "./use-table-state";

/** Options of {@link useValueHelpTable}: the picker's scope and client, and the inner table's. */
export interface UseValueHelpTableOptions extends Pick<
  UseTableOptions,
  "limit" | "provideContext" | "selectionPersistence" | "selectedRows"
> {
  /** The picker's scope, read live. Default: the binding's own (`info.filter`, `info.pinned`). */
  scope?: () => Pick<ValueHelpInfo, "filter" | "pinned">;
  /** Default: the factory of the table around the picker (`state.clientFactory`). */
  clientFactory?: ClientFactory;
}

/**
 * The picker table over a binding's dictionary — the one the
 * stock filter field's dropdown, the filter dialog's value-help tab and a form
 * field's picker dialog list: an inner `useTable` over `info.url` whose row
 * value is the binding's `targetField`, scoped by `opts.scope().filter` (AND'd
 * into every query), selecting what every value-help read selects
 * (`valueHelpSelect`) and reading through the binding's `valueHelpSource`, so
 * its pages fill the texts of the dictionary's codes. `columns` — what it
 * lists (`valueHelpColumns`: `@ui.valueHelp.column`, else the dictionary's
 * fields minus the ones the scope pins).
 *
 * It does not query by itself: `open()` resolves the binding, waits for the
 * inner table's definition and clamps its columns to `columns`; then call
 * `state.query()`. A dropdown calls `search(text)` instead: the first
 * `opts.limit` rows matching `text` (the value-help search, in the scope)
 * into `state.results` — the latest search wins. A 4xx from the dictionary
 * declines its picker in the table around (`state.valuePickers.decline`):
 * `open()` / `resolve()` give `null`. Reads nothing during a server render
 * (`source` is `undefined`).
 */
export function useValueHelpTable(info: ValueHelpInfo, opts: UseValueHelpTableOptions = {}) {
  const picker = createValueHelpTable(info, opts, {
    ...useTableEnv(),
    // read before the inner table provides its own context
    host: useTableContextOptional()?.state,
  });
  onScopeDispose(picker.start());
  const { table, columns, resolve, open, search } = picker;
  provideTable(table.state, table.client(), {
    provideContext: opts.provideContext,
    locale: table.locale,
  });
  return { state: table.state, source: picker.source(), columns, resolve, open, search };
}

/** The table behind {@link useValueHelpTable}. */
export interface ValueHelpTable extends Unit {
  table: Table;
  /** The dictionary, from the first start on; `undefined` on a server. */
  source: () => ValueHelpSource | undefined;
  columns: ComputedRef<ColumnDef[]>;
  resolve: () => Promise<ResolvedValueHelp | null>;
  open: () => Promise<ResolvedValueHelp | null>;
  search: (text: string) => Promise<void>;
}

export function createValueHelpTable(
  info: ValueHelpInfo,
  opts: UseValueHelpTableOptions,
  /** `host`: the table around the picker. */
  env: TableEnv & { host?: ReactiveTableState },
): ValueHelpTable {
  const { host, texts } = env;
  const { scope = () => info, clientFactory = host?.clientFactory, ...tableOpts } = opts;
  let source: ValueHelpSource | undefined;
  const resolved = shallowRef<ResolvedValueHelp | null>(null);
  const table = createTable(
    info.url,
    {
      ...tableOpts,
      // the first query goes out with the columns clamped (`open`), not with every column
      queryOnMount: false,
      rowValueFn: (row) => row[info.targetField],
      clientFactory,
      // its rows fill the texts of the dictionary's codes too
      queryFn: (query, page, size) => source!.pages(query, page, size),
      // the scope (host references apply in forms only), AND'd into every query
      forceFilters: () => scope().filter,
      alwaysSelected: () =>
        resolved.value ? valueHelpSelect(resolved.value, info, "filter") : [info.targetField],
    },
    env,
  );
  const { state } = table;
  const columns = computed<ColumnDef[]>(() =>
    resolved.value
      ? valueHelpColumns(
          resolved.value,
          { columns: info.columns, pinned: scope().pinned },
          state.allColumns.value,
        )
      : [],
  );

  /** The binding resolved, once; `null` when it cannot be read — a 4xx declines the picker. */
  async function resolve(): Promise<ResolvedValueHelp | null> {
    if (resolved.value) return resolved.value;
    if (!source) return null;
    try {
      return (resolved.value = await source.resolve());
    } catch (err) {
      host?.valuePickers.decline(info, err);
      return null;
    }
  }

  /** Ready to query: resolved, the inner table's definition loaded, its columns clamped. */
  async function open(): Promise<ResolvedValueHelp | null> {
    const r = await resolve();
    if (!r) return null;
    await until(() => state.tableDef.value).toBeTruthy();
    if (columns.value.length > 0) state.columnNames.value = columns.value.map((c) => c.path);
    return r;
  }

  let searches = 0;
  let searching = false;
  /**
   * The first `opts.limit` rows matching `text` into `state.results` (`querying` / `queryError`
   * follow); only the latest search writes them — a superseded one is dropped. A table query
   * already in flight (a dropdown's first page) lands first, so the search wins over it too.
   */
  async function search(text: string): Promise<void> {
    const mine = ++searches;
    if (!source || !(await resolve()) || mine !== searches) return;
    if (state.querying.value && !searching) await until(state.querying).toBe(false);
    if (mine !== searches) return;
    searching = true;
    state.querying.value = true;
    let items: Record<string, unknown>[] = [];
    let error: Error | null = null;
    try {
      ({ items } = await source.search({
        text: text || undefined,
        mode: "filter",
        limit: tableOpts.limit,
        filter: scope().filter,
      }));
    } catch (err) {
      error = err instanceof Error ? err : new Error(String(err));
    }
    if (mine !== searches) return;
    searching = false;
    state.results.value = items;
    state.queryError.value = error;
    state.querying.value = false;
  }

  function start(): () => void {
    // A server render reads nothing.
    if (typeof window !== "undefined") source ??= valueHelpSource(info, { texts, clientFactory });
    return table.start();
  }

  return { table, source: () => source, columns, resolve, open, search, start };
}
