import { mergeFilters, type SortControl } from "@atscript/ui";
import type { FilterExpr, Uniquery } from "@uniqu/core";
import type { FieldFilters } from "../filters/filter-types";
import {
  filtersToUniqueryFilter,
  type FiltersToUniqueryOptions,
} from "../filters/filters-to-uniquery";
import type { ConditionEncoder } from "../filters/value-encoder";
import { encodeFilterExpr } from "../filters/encode-expr";
import { mergeSorters } from "./merge-sorters";

/** Options for building a Uniquery from table state. */
export interface BuildTableQueryOptions {
  /** Paths of visible columns — used for `$select` projection. */
  visibleColumnPaths: string[];
  /** Extra leaf paths unioned (deduped) into `$select` beyond the visible columns. Never rendered as columns. */
  extraSelect?: string[];
  /** User-configured sorters. */
  sorters: SortControl[];
  /** Always-applied sorters (prepended before user sorters). */
  forceSorters?: SortControl[];
  /**
   * When true, user `sorters` are omitted from `$sort`; `forceSorters` still
   * apply. Used to preserve search relevance ranking — the caller computes
   * the search-active condition; this function just honours the flag.
   */
  ignoreSorters?: boolean;
  /** User-configured field filters. */
  filters: FieldFilters;
  /**
   * Column-aware value encoder for `filters` (see `createColumnValueEncoder`):
   * temporal conditions become epoch / ISO / date bounds, boolean text becomes
   * a boolean. Also applied to `residualFilters` (URL deep links, presets), so
   * every condition source reaches the server typed the same way; not applied
   * to `forceFilters`, which the app authors as Uniquery.
   */
  encodeCondition?: ConditionEncoder;
  /** Whether the server takes a list on a field of `filters`; by default it does. */
  takesList?: FiltersToUniqueryOptions["takesList"];
  /**
   * Residual filter conditions — AND-ed conjuncts the field-filter model
   * cannot hold (a cross-field `$or`, a second range on one field, …). AND'd
   * after `filters`.
   */
  residualFilters?: FilterExpr[];
  /** Always-applied Uniquery filter (AND'd with user filters). */
  forceFilters?: FilterExpr;
  /** Full-text search term. */
  search?: string;
  /** Search index name for `$search`. */
  searchIndex?: string;
  /**
   * Set `controls.$actions = true` so each returned row carries
   * `$actions: string[]` — server-evaluated names of row/rows-level actions
   * NOT disabled for that row, plus `$disabledReasons` (action → reason)
   * for the ones a predicate disabled with a reason. Off by default;
   * renderers flip it on when a row-actions column will render gateable
   * actions.
   */
  includeActions?: boolean;
}

/**
 * Build a Uniquery object from table UI state.
 *
 * Pure function — no framework dependencies.
 * Combines user filters (field filters, then residual conditions) with force
 * filters, merges sorters,
 * projects visible columns, and applies pagination.
 */
export function buildTableQuery(opts: BuildTableQueryOptions): Uniquery {
  const encode = opts.encodeCondition;
  // One clock reading for the whole query (field filters and residuals): relative dates mean the same "today".
  const now = Date.now();
  const filter = mergeFilters(
    opts.forceFilters,
    filtersToUniqueryFilter(opts.filters, { encode, now, takesList: opts.takesList }),
    ...(opts.residualFilters ?? []).map((expr) =>
      encode ? encodeFilterExpr(expr, encode, now) : expr,
    ),
  );

  const userSorters = opts.ignoreSorters ? [] : opts.sorters;
  const sorters = opts.forceSorters?.length
    ? mergeSorters(opts.forceSorters, userSorters)
    : userSorters;

  const $sort: Record<string, 1 | -1> = {};
  for (const s of sorters) {
    $sort[s.field] = s.direction === "asc" ? 1 : -1;
  }

  const controls: Uniquery["controls"] = {};

  const sel = opts.extraSelect?.length
    ? [...new Set([...opts.visibleColumnPaths, ...opts.extraSelect])]
    : opts.visibleColumnPaths;
  if (sel.length > 0) controls.$select = sel;

  if (sorters.length > 0) {
    controls.$sort = $sort;
  }

  if (opts.search) {
    const searchKey: `$${string}` = opts.searchIndex ? `$search:${opts.searchIndex}` : "$search";
    controls[searchKey] = opts.search;
  }

  if (opts.includeActions) {
    controls.$actions = true;
  }

  const query: Uniquery = { controls };
  if (filter) query.filter = filter;

  return query;
}
