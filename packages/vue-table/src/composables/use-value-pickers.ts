import { computed, ref, shallowReactive, shallowRef, toValue, watch } from "vue";
import type { ComputedRef, MaybeRefOrGetter, ShallowRef } from "vue";
import { until } from "@vueuse/core";
import type { FilterExpr } from "@uniqu/core";
import type {
  ColumnDef,
  ResolvedValueHelp,
  TableDef,
  UiT,
  ValueHelpInfo,
  ValueHelpSourceOptions,
} from "@atscript/ui";
import { stableValueKey } from "@atscript/ui-table";
import {
  VALUE_HELP_OPTIONS_CAP,
  fetchDistinctValues,
  getMetaEntry,
  isPickerDeclined,
  listsDictionary,
  valueHelpColumns,
  valueHelpDropdown,
  valueHelpKey,
  valueHelpSelect,
  valueHelpSource,
} from "@atscript/ui";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useTable, type UseTableOptions } from "./use-table";

type Row = Record<string, unknown>;

/**
 * What a picker needs of the table state: the loaded definition its caches hang
 * on, and the table's forced scope — a distinct picker offers only the values
 * the table itself can show.
 */
type PickerHost =
  | {
      tableDef: ShallowRef<TableDef | null>;
      forceFilters?: { value: FilterExpr | undefined };
      clientFactory?: ValueHelpSourceOptions["clientFactory"];
    }
  | undefined;

/** One page of distinct values as picker rows (`__value` / `__label`), `count` sized for a window. */
export interface DistinctPage {
  data: Row[];
  count: number;
  page: number;
  itemsPerPage: number;
  pages: number;
}

/** The single "Value" column of an enum or distinct-values picker table (rows carry `__value` / `__label`). */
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

/** How long an unsearched first page is reused (the inline field and the dialog share it). */
const PAGE1_TTL_MS = 30_000;

interface PickerStore {
  /** Dictionary pickers the server declined (4xx); reactive, so a field switches to free text. */
  declined: Set<string>;
  /** First page of each field's distinct values, by `url`, `field`, `size`. */
  page1: Map<string, { at: number; result: Promise<{ items: unknown[]; hasMore: boolean }> }>;
}

const createStore = (): PickerStore => ({ declined: shallowReactive(new Set()), page1: new Map() });

// Keyed by the loaded table definition: a table reload builds a new one, which
// drops what the picker learned (declines, cached pages) with it.
const stores = new WeakMap<TableDef, PickerStore>();

function storeOf(host: PickerHost): PickerStore {
  const def = host?.tableDef.value;
  if (!def) return createStore();
  let store = stores.get(def);
  if (!store) {
    store = createStore();
    stores.set(def, store);
  }
  return store;
}

/**
 * Whether `column` offers a value picker: literal options, the distinct values of
 * its own table, or a dictionary the server has not declined for this table —
 * and only on a column the server filters by value with the operator a picker
 * emits (`$eq`; several picks are an `$or` of them): an existence-only
 * (JSON-stored) column takes the empty / not-empty input instead.
 */
export function hasValuePicker(host: PickerHost, column: ColumnDef): boolean {
  if (!column.filterable) return false;
  const ops = column.filterOps;
  if (ops && !ops.includes("$eq")) return false;
  if (column.options?.length || column.distinct) return true;
  const info = column.valueHelpInfo;
  return !!info && !storeOf(host).declined.has(valueHelpKey(info));
}

/**
 * The dictionary answered 4xx (not readable for this caller): this table stops
 * offering that picker and the column takes free text. Anything else is no verdict.
 */
export function declineIfRejected(host: PickerHost, info: ValueHelpInfo, err: unknown): void {
  if (isPickerDeclined(err)) storeOf(host).declined.add(valueHelpKey(info));
}

/**
 * Pager over the distinct values of `column.distinct`: `fetch(searchTerm, page, size)`
 * asks the table's controller via `$groupBy`. Values are ordered (and so paged) only
 * on a sortable column; otherwise the first `size` values are the whole list — search
 * narrows it. A 4xx rejects: the picker shows the error. An unsearched first page is
 * reused for a short while, so reopening a picker (or its dialog) does not re-ask.
 * `opts.texts` — the app's UI texts (`useAsTexts()`): each request is asked in
 * their current locale, through that locale's `/meta` entry — the table's own
 * entry while the locale is the one the table mounted in. `opts.clientFactory`
 * — the table's (`TableContext.clientFactory`), so an entry this creates (after
 * a locale switch) is built the way the table's is.
 */
export function createDistinctPager(
  host: PickerHost,
  column: ColumnDef,
  opts?: ValueHelpSourceOptions,
) {
  const { url, field } = column.distinct!;
  const paged = column.sortable;

  return async function fetch(
    searchTerm: string,
    page: number,
    size: number,
  ): Promise<DistinctPage> {
    const text = searchTerm.trim();
    const skip = paged ? (page - 1) * size : 0;
    const empty = !paged && page > 1;
    // The table's forced scope narrows the values like it narrows the rows.
    const scope = host?.forceFilters?.value;
    const load = () =>
      fetchDistinctValues(
        getMetaEntry(url, opts?.clientFactory, { texts: opts?.texts }).client,
        field,
        {
          text,
          limit: size,
          skip,
          sortable: paged,
          valueKind: column.valueKind,
          filter: scope,
        },
      );

    let result: { items: unknown[]; hasMore: boolean };
    if (empty) {
      result = { items: [], hasMore: false };
    } else if (text || page > 1) {
      result = await load();
    } else {
      const store = storeOf(host);
      const key = `${url}\0${field}\0${size}\0${scope ? stableValueKey(scope) : ""}`;
      let hit = store.page1.get(key);
      if (!hit || Date.now() - hit.at > PAGE1_TTL_MS) {
        const pending = load();
        hit = { at: Date.now(), result: pending };
        store.page1.set(key, hit);
        pending.catch(() => store.page1.delete(key)); // a failure is not cached
      }
      result = await hit.result;
    }

    const hasMore = paged && result.hasMore;
    const count = skip + result.items.length + (hasMore ? 1 : 0);
    return {
      data: result.items.map((v) => ({ __value: v, __label: String(v) })),
      count,
      page,
      itemsPerPage: size,
      pages: Math.max(1, Math.ceil(count / size)),
    };
  };
}

/**
 * Reactive state of an inline distinct-values dropdown over `pager`: the first
 * `shown` values of the first `size`, and how many exist (`count`, one past `size`
 * when more follow — the dialog pages the rest). A superseded search is dropped.
 */
export function useDistinctPicker(
  pager: ReturnType<typeof createDistinctPager>,
  size: number,
  shown: number,
) {
  const rows = shallowRef<Row[]>([]);
  const count = ref(0);
  /** More values exist past the first `size` (`count` is then one past `size`). */
  const more = ref(false);
  const querying = ref(false);
  const error = shallowRef<Error | null>(null);
  /** The first page arrived once — reopening the dropdown does not ask again. */
  const loaded = ref(false);
  let seq = 0;

  async function load(text: string) {
    const mine = ++seq;
    querying.value = true;
    try {
      const res = await pager(text, 1, size);
      if (mine !== seq) return;
      rows.value = res.data.slice(0, shown);
      count.value = res.count;
      more.value = res.count > size;
      error.value = null;
      loaded.value = true;
    } catch (err) {
      if (mine !== seq) return;
      rows.value = [];
      count.value = 0;
      more.value = false;
      error.value = err instanceof Error ? err : new Error(String(err));
    } finally {
      if (mine === seq) querying.value = false;
    }
  }

  return { rows, count, more, querying, error, loaded, load };
}

/**
 * The column a filter picker works with (since 0.1.190). A column that lists
 * its dictionary (`listsDictionary`: bound, typed `@ui.type 'select'`, no
 * options of its own) gets the dictionary's values (in the binding's scope,
 * `valueHelpDropdown`) as literal options once they load, so its picker is
 * the options checklist; while they load, when the read fails or when there
 * are more than `VALUE_HELP_OPTIONS_CAP`, it stays the column itself (the
 * dictionary picker, which declines a 4xx itself). Only the picker works with
 * it: the chips word the values with the column itself, as the cells do.
 */
export function useBoundSelectColumn(
  column: MaybeRefOrGetter<ColumnDef | null>,
  opts: ValueHelpSourceOptions,
): ComputedRef<ColumnDef | null> {
  const loaded = shallowRef<{ source: ColumnDef; column: ColumnDef }>();
  watch(
    () => toValue(column),
    (col) => {
      if (!col || !listsDictionary(col) || loaded.value?.source === col) return;
      // read in the browser only: a server render asks nothing
      if (typeof window === "undefined") return;
      const info = col.valueHelpInfo!;
      void (async () => {
        try {
          const source = valueHelpSource(info, opts);
          const read = await source.search({
            limit: VALUE_HELP_OPTIONS_CAP + 1,
            filter: info.filter,
          });
          const options = valueHelpDropdown(read.items, await source.resolve(), info);
          if (!options) return;
          const { valueHelpInfo: _picker, ...rest } = col;
          loaded.value = { source: col, column: { ...rest, options } };
        } catch {
          // no verdict here: the dictionary picker stays
        }
      })();
    },
    { immediate: true },
  );
  return computed(() => {
    const col = toValue(column);
    return col && loaded.value?.source === col ? loaded.value.column : col;
  });
}

/**
 * The picker table over a binding's dictionary — the filter field's dropdown
 * and the value-help table (the filter dialog's, a form field's picker
 * dialog): the binding's `valueHelpSource` (read in the browser only) and an
 * inner `useTable` over the dictionary whose pages fill the texts of its
 * codes, scoped by `opts.scope().filter` and selecting what every value-help
 * read selects (`valueHelpSelect`); `columns` — what it lists
 * (`valueHelpColumns`, without the scope's pinned fields). Each caller keeps
 * its trigger and queries: `open()` resolves the binding (`resolve()`: a 4xx
 * declines the picker on `opts.host`), waits for the inner table's
 * definition and clamps its columns to `columns`.
 */
export function useDictionaryTable(
  info: ValueHelpInfo,
  opts: {
    /** The picker's scope, read live. Default: the binding's own (`info.filter`, `info.pinned`). */
    scope?: () => Pick<ValueHelpInfo, "filter" | "pinned">;
    /** Default: the host's. */
    clientFactory?: ValueHelpSourceOptions["clientFactory"];
    /** The table whose picker a 4xx declines. */
    host?: PickerHost;
  },
  table: Pick<
    UseTableOptions,
    "limit" | "provideContext" | "selectionPersistence" | "selectedRows"
  >,
) {
  const texts = useAsTexts();
  const scope = opts.scope ?? (() => info);
  const clientFactory = opts.clientFactory ?? opts.host?.clientFactory;
  const source =
    typeof window === "undefined" ? undefined : valueHelpSource(info, { texts, clientFactory });
  const resolved = shallowRef<ResolvedValueHelp | null>(null);
  const state = useTable(info.url, {
    ...table,
    // the first query goes out with the columns clamped (`open`), not with every column
    queryOnMount: false,
    rowValueFn: (row) => row[info.targetField],
    clientFactory,
    // its rows fill the texts of the dictionary's codes too
    queryFn: source?.pages,
    // the scope (host references apply in forms only), AND'd into every query
    forceFilters: () => scope().filter,
    alwaysSelected: () =>
      resolved.value ? valueHelpSelect(resolved.value, info, "filter") : [info.targetField],
  });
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
      declineIfRejected(opts.host, info, err);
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

  return { state, source, columns, resolve, open };
}
