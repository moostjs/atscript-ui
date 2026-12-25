import type { ClientLike, FilterExpr, PageResult } from "@atscript/db-client";
import { toMainUnit, toSmallestUnit } from "../form/amount";
import { getByPath } from "../form/path-utils";
import { clientStore, type ClientStore } from "./client-store";
import { mergeFilters } from "../shared/merge-filters";
import { getMetaEntry } from "../shared/meta-cache";
import { stableValueKey } from "../shared/stable-key";
import type { ColumnDef, ColumnValueKind } from "../table/types";
import { searchField } from "./field-search";
import type { ValueHelpSourceOptions } from "./source";

type Row = Record<string, unknown>;

export interface DistinctValuesOptions {
  /** Search text: the beginning of a string in any case, or a whole value (`filterOps`). */
  text?: string;
  /** Page size. Default: 50. */
  limit?: number;
  /**
   * Rows to skip (the next page of a scrolled picker). Distinct values are only
   * stable across pages when ordered, so a caller pages only with `sortable`.
   */
  skip?: number;
  /** Send `$sort` on the grouped field — only when the server lists it as sortable. */
  sortable?: boolean;
  /**
   * The field's storage kind (default: a text). A number is
   * searched by exact value — text that is no value of it finds nothing; a
   * `decimal` / `long` value is sent as text.
   */
  valueKind?: ColumnValueKind;
  /** As in {@link ColumnDef}. */
  format?: ColumnDef["format"];
  /**
   * As in {@link ColumnDef}: a text the server does not search by its beginning (no `$regex`) is
   * found by its whole value.
   */
  filterOps?: string[];
  /**
   * The field may be empty: the group of empty rows is left out by the query
   * (`$exists`), so a page holds `limit` values and the next starts after them.
   */
  nullable?: boolean;
  /** Extra scope AND'd into the query (e.g. the table's `forceFilters`). */
  filter?: FilterExpr;
}

/** Distinct values of a field; `hasMore` — another page follows. */
export interface DistinctValues {
  items: unknown[];
  hasMore: boolean;
}

/**
 * `true` for a 4xx answer — the server declined this picker (gate, ARBAC, unknown field).
 * @internal Shared with `@atscript/vue-table`.
 */
export function isPickerDeclined(err: unknown): boolean {
  const status = (err as { status?: unknown } | null)?.status;
  return typeof status === "number" && status >= 400 && status < 500;
}

/**
 * Distinct values of one column of the table behind `client`, via
 * `/query?$groupBy=<field>`. All server gates (hidden field, ARBAC `$groupBy`
 * control, row scope, write-only, encrypted) apply as for any grouped read; a
 * 4xx rejects with a `ClientError` — see {@link isPickerDeclined}.
 * `hasMore` tells whether another page follows.
 *
 * @internal Backs {@link createDistinctPager}.
 */
export async function fetchDistinctValues(
  client: Pick<ClientLike, "aggregate">,
  field: string,
  opts: DistinctValuesOptions = {},
): Promise<DistinctValues> {
  const limit = opts.limit ?? 50;
  const text = opts.text?.trim();

  let search: FilterExpr | undefined;
  if (text) {
    search = searchField(field, text, { ...opts, valueKind: opts.valueKind ?? "string" });
    // No value can match: nothing to ask.
    if (!search) return { items: [], hasMore: false };
  } else if (opts.nullable) {
    search = { [field]: { $exists: true } } as FilterExpr;
  }
  const filter = mergeFilters(opts.filter, search);

  const rows = (await client.aggregate({
    ...(filter && { filter }),
    controls: {
      $groupBy: [field],
      $select: [field],
      ...(opts.sortable && { $sort: { [field]: 1 } }),
      // one extra row tells whether another page follows
      $limit: limit + 1,
      $skip: opts.skip ?? 0,
    },
  } as never)) as Record<string, unknown>[];

  // a nested leaf (`price.amount`) comes back nested: `{ price: { amount } }`
  const items = rows
    .slice(0, limit)
    .map((r) => getByPath({ value: r }, field))
    .filter((v) => v !== null && v !== undefined);
  return { items, hasMore: rows.length > limit };
}

/**
 * `(searchTerm, page, size)` → one page of a column's distinct values as
 * picker rows — `__value` (the value) and `__label` (its text) — sized for a
 * window: `count` is one past the values loaded so far while more follow
 * (see {@link createDistinctPager}).
 */
export type DistinctPager = (
  searchTerm: string,
  page: number,
  size: number,
) => Promise<PageResult<Row>>;

export interface DistinctPagerOptions extends ValueHelpSourceOptions {
  /**
   * The table's scope, read at every request (its `forceFilters`): the values
   * narrow like the rows, so a picker never offers one the table cannot show.
   */
  scope?: () => FilterExpr | undefined;
}

/** How long an unsearched first page is reused. */
const PAGE1_TTL_MS = 30_000;

/**
 * The pager over the distinct values of `column.distinct`
 * (`@ui.valueHelp.distinct`): each page is a
 * {@link fetchDistinctValues} on the table's controller, in the current scope
 * (`opts.scope`). Values are ordered, and so paged, only on a sortable column;
 * otherwise the first `size` values are the whole list (a later page is
 * empty) and a search narrows it. A 4xx rejects. The unsearched first page
 * is reused for 30 s per page size and scope, so every picker sharing this
 * pager asks once — until the data drops (`invalidateValueHelpCache`, which
 * a table action or delete runs); a failure is not kept. Each request asks
 * in the current locale of `opts.texts` through that locale's `/meta` entry,
 * built with `opts.clientFactory` (the table's).
 */
export function createDistinctPager(
  column: Pick<ColumnDef, "distinct" | "sortable" | "valueKind"> &
    Partial<Pick<ColumnDef, "nullable" | "format" | "filterOps" | "minor" | "minorDigits">>,
  opts: DistinctPagerOptions = {},
): DistinctPager {
  const { url, field } = column.distinct!;
  // An amount stored in the smallest unit is searched for and shown in the main one.
  const digits = column.minor ? column.minorDigits : undefined;
  const paged = column.sortable;
  // Only where the server filters the column by emptiness: a refused `$exists` would decline the picker.
  const nullable = column.nullable && (column.filterOps?.includes("$exists") ?? true);
  // `store`: the client's value-help store the page was read under — a data drop replaces it
  const page1 = new Map<
    string,
    { at: number; store: ClientStore; result: Promise<DistinctValues> }
  >();

  return async (searchTerm, page, size) => {
    const typed = searchTerm.trim();
    const text = typed && digits !== undefined ? toSmallestUnit(typed, digits) : typed;
    const skip = paged ? (page - 1) * size : 0;
    const scope = opts.scope?.();
    const client = getMetaEntry(url, opts.clientFactory, { texts: opts.texts }).client;
    const load = () =>
      fetchDistinctValues(client, field, {
        text,
        limit: size,
        skip,
        sortable: paged,
        valueKind: column.valueKind,
        format: column.format,
        filterOps: column.filterOps,
        nullable,
        filter: scope,
      });

    let result: DistinctValues;
    if (text === undefined || (!paged && page > 1)) {
      result = { items: [], hasMore: false };
    } else if (text || page > 1) {
      result = await load();
    } else {
      const key = `${size}\0${scope ? stableValueKey(scope) : ""}`;
      const store = clientStore(client);
      const at = Date.now();
      for (const [k, old] of page1) if (at - old.at > PAGE1_TTL_MS) page1.delete(k);
      let hit = page1.get(key);
      if (hit?.store !== store) {
        const entry = { at, store, result: load() };
        entry.result.catch(() => page1.get(key) === entry && page1.delete(key));
        page1.set(key, entry);
        hit = entry;
      }
      result = await hit.result;
    }

    const hasMore = paged && result.hasMore;
    const count = skip + result.items.length + (hasMore ? 1 : 0);
    return {
      data: result.items.map((v) => ({
        __value: v,
        __label: (digits === undefined ? undefined : toMainUnit(v, digits)) ?? String(v),
      })),
      count,
      page,
      itemsPerPage: size,
      pages: Math.max(1, Math.ceil(count / size)),
    };
  };
}
