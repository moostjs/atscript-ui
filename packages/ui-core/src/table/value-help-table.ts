import { computed, shallowRef, watch, type ComputedRef, type Unit } from "../reactivity";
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
import { isWithoutAnswer, learn, shownError } from "../network";
import type { ReactiveTableState } from "./types";
import { createTable, type Table, type TableOptions } from "./create-table";
import type { TableEnv } from "./table-state";

/** The rows a picker table asks for at a time, unless its `limit` says otherwise. */
export const VALUE_HELP_PAGE_SIZE = 100;

/** Options of {@link createValueHelpTable}: the picker's scope and client, and the inner table's. */
export interface ValueHelpTableOptions extends Pick<
  TableOptions,
  "limit" | "selectionPersistence" | "selectedRows"
> {
  /** The picker's scope, read live. Default: the binding's own (`info.filter`, `info.pinned`). */
  scope?: () => Pick<ValueHelpInfo, "filter" | "pinned">;
  /** Default: the factory of the table around the picker (`state.clientFactory`). */
  clientFactory?: ClientFactory;
}

/** What a value-help table takes from the app around it. */
export interface ValueHelpTableEnv extends TableEnv {
  /** The table around the picker. */
  host?: ReactiveTableState;
}

/** The picker table over a binding's dictionary. Reads nothing before the first start. */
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
  opts: ValueHelpTableOptions,
  env: ValueHelpTableEnv,
): ValueHelpTable {
  const { host, texts } = env;
  const {
    scope = () => info,
    clientFactory = host?.clientFactory,
    limit = VALUE_HELP_PAGE_SIZE,
    ...tableOpts
  } = opts;
  let source: ValueHelpSource | undefined;
  const resolved = shallowRef<ResolvedValueHelp | null>(null);
  const table = createTable(
    info.url,
    {
      ...tableOpts,
      limit,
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
    await until(() => state.tableDef.value !== null);
    if (columns.value.length > 0) state.columnNames.value = columns.value.map((c) => c.path);
    return r;
  }

  let searches = 0;
  let searching = false;
  /** The text whose hits are listed. */
  let shownFor: string | undefined;
  /**
   * The first `limit` rows matching `text` into `state.results` (`querying` / `queryError`
   * follow); only the latest search writes them — a superseded one is dropped. A table query
   * already in flight (a dropdown's first page) lands first, so the search wins over it too.
   */
  async function search(text: string): Promise<void> {
    const mine = ++searches;
    if (!source || !(await resolve()) || mine !== searches) return;
    if (state.querying.value && !searching) await until(() => !state.querying.value);
    if (mine !== searches) return;
    searching = true;
    state.querying.value = true;
    let items: Record<string, unknown>[] = [];
    let error: Error | null = null;
    try {
      const search = source.search({
        text: text || undefined,
        mode: "filter",
        limit,
        filter: scope().filter,
      });
      // One that is shared with another picker, or kept for a moment, asks for nothing.
      ({ items } = await learn(search, true));
      shownFor = text;
    } catch (err) {
      // Without a connection the list stays for the text it is for.
      if (isWithoutAnswer(err) && text === shownFor) items = state.results.value;
      else {
        error = shownError(err instanceof Error ? err : new Error(String(err)), texts.t);
        shownFor = undefined;
      }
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

/** Resolves once `ready()` is true. */
function until(ready: () => boolean): Promise<void> {
  if (ready()) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = watch(
      ready,
      () => {
        stop();
        resolve();
      },
      { flush: "sync" },
    );
  });
}
