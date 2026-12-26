import type { Uniquery } from "@uniqu/core";

/** Default page size used by the export pager when the caller gives none. */
export const DEFAULT_EXPORT_PAGE_SIZE = 1000;
/** How many requests the export pager has on their way at once when the caller gives no number. */
export const DEFAULT_EXPORT_CONCURRENCY = 3;

/** One page of an export run — the subset of `PageResult` the pager needs. */
export interface ExportPage {
  data: Record<string, unknown>[];
  /** Total row count, when the endpoint reports one. */
  count?: number;
  /** The page size the endpoint used, when it gives fewer rows at once than asked for. */
  itemsPerPage?: number;
}

/**
 * Fetches one page of the export query, as `client.pages(query, page, size, { signal })` does.
 * Pass `options` on: a cancel, or another page that fails, then ends the request. It is asked for
 * several pages at the same time.
 */
export type ExportPageFetcher = (
  query: Uniquery,
  page: number,
  size: number,
  options?: { signal: AbortSignal },
) => Promise<ExportPage>;

/** Rejection raised when an export is cancelled through its `AbortSignal`. */
export class ExportAbortError extends Error {
  /** Matches the DOM convention so `err.name === "AbortError"` checks work. */
  override readonly name = "AbortError";
  constructor(message = "Export aborted") {
    super(message);
  }
}

export interface CollectExportRowsOptions<T = Record<string, unknown>> {
  /** The query to page through. Pass it through {@link withStableOrder} first. */
  query: Uniquery;
  /** Rows per request. Default {@link DEFAULT_EXPORT_PAGE_SIZE}. */
  pageSize?: number;
  /** Requests at the same time. Default {@link DEFAULT_EXPORT_CONCURRENCY}. */
  concurrency?: number;
  fetchPage: ExportPageFetcher;
  /**
   * Aborts at once, also while pages are on their way; the returned promise rejects with
   * {@link ExportAbortError}.
   */
  signal?: AbortSignal;
  /** Called after every settled page. `total` comes from the first page's `count`. */
  onProgress?: (done: number, total?: number) => void;
  /** Hard ceiling on collected rows — the pager stops once it is reached. */
  maxRows?: number;
  /**
   * Project each row as it arrives — the collected array holds the projection,
   * not the raw row, so a formatted export never keeps both in memory.
   * Identity by default.
   */
  mapRow?: (row: Record<string, unknown>) => T;
  /**
   * Takes the rows of each page, in the order of the query. The result then has no `rows`, so that
   * no more than a few pages are held. The next pages wait for a returned promise.
   */
  onRows?: (rows: T[]) => void | Promise<void>;
  /**
   * The fields that name a row ({@link withStableOrder}). When an endpoint gives a page in parts,
   * a row they show to be there already is not taken twice.
   */
  primaryKeys?: readonly string[];
}

/**
 * Append the primary key(s) to a query's `$sort` as a tiebreaker so paging is
 * stable: two rows equal on every user sorter keep a deterministic relative
 * order, and no row is skipped or duplicated across page boundaries.
 *
 * Existing sort fields are preserved in order and never replaced — a pk the
 * user already sorts by is left where it is. Returns the input query when
 * there is nothing to add.
 */
export function withStableOrder(query: Uniquery, primaryKeys: readonly string[]): Uniquery {
  if (primaryKeys.length === 0) return query;
  const current = query.controls?.$sort ?? {};
  const missing = primaryKeys.filter((pk) => !(pk in current));
  if (missing.length === 0) return query;
  const $sort: Record<string, 1 | -1> = { ...(current as Record<string, 1 | -1>) };
  for (const pk of missing) $sort[pk] = 1;
  return { ...query, controls: { ...query.controls, $sort } };
}

/**
 * Page through `query` until the endpoint runs out of rows, collecting every row into one array, or
 * handing them to `onRows`.
 *
 * The first page is asked for alone, as it brings the count; the others then side by side, and the
 * rows keep their order. Without a count one page follows the other, until one comes back short
 * (fewer rows than `pageSize`). It also ends when `maxRows` is hit. An abort of `signal`, or a page
 * that fails, ends it at once, with all requests on their way.
 *
 * An endpoint may give fewer rows at once than asked for: while the count says there are more, the
 * missing ones are asked for in smaller pages.
 */
export async function collectExportRows<T = Record<string, unknown>>(
  opts: CollectExportRowsOptions<T>,
): Promise<{ rows: T[]; total?: number }> {
  const { signal, maxRows = Infinity, primaryKeys = [] } = opts;
  const mapRow = opts.mapRow ?? ((row: Record<string, unknown>) => row as unknown as T);
  const concurrency = Math.max(1, opts.concurrency ?? DEFAULT_EXPORT_CONCURRENCY);
  const rows: T[] = [];
  /** Always divides `offset`: pages are asked for by their number. */
  let size = opts.pageSize && opts.pageSize > 0 ? opts.pageSize : DEFAULT_EXPORT_PAGE_SIZE;
  let offset = 0;
  let total: number | undefined;
  let arrived = 0;
  let given = 0;
  let isAtEnd = false;

  if (signal?.aborted) throw new ExportAbortError();
  const requests = new AbortController();
  let fail!: (error: unknown) => void;
  const failed = new Promise<never>((_, reject) => (fail = reject));
  failed.catch(() => {});
  const onAbort = () => fail(new ExportAbortError());
  signal?.addEventListener("abort", onAbort);

  const ask = (at: number, count: number) =>
    opts.fetchPage(opts.query, at / count + 1, count, { signal: requests.signal });

  /** The rows of the page at `offset`, in as many requests as the endpoint takes for it. */
  async function read(): Promise<T[]> {
    const start = offset;
    const asked = size;
    offset += size;
    const page = await ask(start, asked);
    const data = [...(page.data ?? [])];
    if (start === 0) total = page.count;

    const own = page.itemsPerPage;
    const isSmaller = own !== undefined && own > 0 && own < asked && data.length <= own;
    if (isSmaller && start === 0) offset = size = own;
    const end = Math.min(
      start + (isSmaller && start === 0 ? own : asked),
      page.count ?? 0,
      maxRows,
    );
    let part = data.length;
    while (part > 0 && start + data.length < end) {
      const missing = data.length;
      part = divisorOf(asked, part);
      const known = missing - (missing % part);
      const more = (await ask(start + known, part)).data ?? [];
      data.push(...newRows(data, more, missing - known, primaryKeys));
      if (data.length === missing) break;
      // What follows is asked for at once in pages that the endpoint gives whole.
      if (start + asked === offset) size = part;
      part = Math.min(part, more.length);
    }

    // More than asked for is all there is: the endpoint has no pages.
    if (data.length === 0 || data.length > asked) isAtEnd = true;
    if (total === undefined && data.length < size) isAtEnd = true;
    const mapped: T[] = [];
    for (let i = 0; i < data.length && start + i < maxRows; i++) mapped.push(mapRow(data[i]!));
    arrived += mapped.length;
    opts.onProgress?.(arrived, total);
    return mapped;
  }

  async function give(page: T[]): Promise<void> {
    const part = given + page.length > maxRows ? page.slice(0, maxRows - given) : page;
    given += part.length;
    if (opts.onRows) await opts.onRows(part);
    else for (const row of part) rows.push(row);
  }

  try {
    const pages: Promise<T[]>[] = [];
    const next = () => {
      const page = read();
      page.catch(fail);
      return page;
    };
    const hasMore = () => !isAtEnd && offset < Math.min(total ?? Infinity, maxRows);
    // Until the count is known, one at a time.
    const fill = () => {
      while (hasMore() && pages.length < (total === undefined ? 1 : concurrency))
        pages.push(next());
    };
    fill();
    while (pages.length > 0) {
      const page = await Promise.race([failed, pages.shift()!]);
      fill();
      await Promise.race([failed, give(page)]);
    }
  } finally {
    signal?.removeEventListener("abort", onAbort);
    requests.abort();
  }
  return { rows, total };
}

/** The largest number up to `max` that divides `size`. */
function divisorOf(size: number, max: number): number {
  let part = Math.min(size, max);
  while (size % part !== 0) part--;
  return part;
}

/** The rows of `more` that `data` lacks. `overlap`: so many of the first ones it has by their place. */
function newRows(
  data: readonly Record<string, unknown>[],
  more: readonly Record<string, unknown>[],
  overlap: number,
  primaryKeys: readonly string[],
): Record<string, unknown>[] {
  const keyOf = (row: Record<string, unknown>) =>
    JSON.stringify(primaryKeys.map((path) => row[path]));
  const isNamed = primaryKeys.length > 0 && more.every((row) => primaryKeys.every((k) => k in row));
  if (!isNamed) return more.slice(overlap);
  const known = new Set(data.map(keyOf));
  return more.filter((row) => !known.has(keyOf(row)));
}
