import type { SortControl } from "@atscript/ui";
import type { FilterExpr } from "@uniqu/core";
import { buildUrl } from "@uniqu/url/builder";
import { parseUrl, splitUrlSegments } from "@uniqu/url";
import type { FieldFilters } from "../filters/filter-types";
import {
  decomposeUniqueryFilter,
  filterExprFields,
  unsupported as unsupportedPiece,
  type UnknownFilter,
  type UnsupportedFilter,
} from "../filters/uniquery-to-filters";
import type { GroupingUrl, GroupingUrlReader } from "../grouping/grouping-url";
import type { TableCharts, TableGrouping } from "../grouping/types";
import { groupingToUrl } from "../grouping/grouping-to-url";
import { CHART_KEY, chartsToUrl, readChartsUrl } from "../grouping/charts-url";
import { buildTableQuery } from "./build-table-query";

/** State subset that round-trips through the URL bridge. */
export interface UrlQueryStateLike {
  filters: FieldFilters;
  /**
   * Residual filter conditions, AND-ed after `filters`. Only the ones the
   * filter gate owns are written (see {@link residualGateOwns}).
   */
  residualFilters?: FilterExpr[];
  sorters: SortControl[];
  /** 1-based page number. `1` is the default and is omitted from the URL. */
  page?: number;
  /**
   * Per-page size, `defaultItemsPerPage` when omitted. Turns `page` into the
   * `$skip` of the URL; itself it is never written.
   */
  itemsPerPage?: number;
  /** Full-text search term. Omitted from the URL when empty. */
  searchTerm?: string;
  /**
   * Runtime "preserve relevance ranking" flag — while true and a search is
   * active, user sorters are suppressed at query time. Serialized as
   * `$relevance=1|0` only when a search term is present AND the value differs
   * from `defaultIgnoreSorters`, so a link shared mid-search reproduces what
   * the sharer saw.
   */
  ignoreSorters?: boolean;
  /**
   * The grouping of a table with totals, written as `$group`, `$totals` (also when they are empty)
   * and `$groupSort`. Leave it out for any other table.
   */
  grouping?: TableGrouping;
  /** What the user has chosen in the charts with a `name`, each written as `$chart.<name>`. */
  charts?: TableCharts;
}

/**
 * The URL control that marks a query string as a complete snapshot of the
 * table's filters and sorters. Restoring a URL that carries it clears every
 * filter and sorter the URL owns before applying its own, so nothing the URL
 * omits survives (empty `$sort` included). A URL without it is an overlay:
 * its filters and sorters are laid over the table's starting ones.
 *
 * The encoder writes it bare (`…&$snapshot`) on every URL; the decoder goes
 * by presence alone, whatever the value. `UrlQuerySync.snapshot: false` turns
 * both off.
 */
export const URL_SNAPSHOT_KEY = "$snapshot";

/** Snapshot recovered from a URL string — partial on purpose so callers can layer it onto state. */
export interface UrlQueryStateSnapshot {
  filters: FieldFilters;
  sorters: SortControl[];
  /**
   * `true` when the URL carried {@link URL_SNAPSHOT_KEY} (and `sync.snapshot`
   * is not `false`). Omitted otherwise.
   */
  snapshot?: true;
  /**
   * Pieces of the URL's filter that are left out because field filters
   * cannot express them — see `uniqueryFilterToFieldFilters`. Only the pieces
   * NOT carried in `residual`, plus every URL segment the parser rejects
   * (reason `"syntax"`, segment in `raw`).
   * Omitted when none.
   */
  unsupported?: UnsupportedFilter[];
  /**
   * Filter pieces field filters cannot express, carried as residual
   * conditions (see `decomposeUniqueryFilter`). Omitted when there are none
   * or `sync.residual` is `false`.
   */
  residual?: FilterExpr[];
  /**
   * Filter pieces left out because they name a field outside `knownFields`
   * and `localFields` — a column hidden from this caller, or gone from the
   * schema — with those paths in `fields`. Each is a whole AND-ed piece (a
   * mixed known/unknown one included), so the result is broader by exactly
   * these. A bare `field=value` piece is not listed: without the table
   * definition it reads the same as a flag of the host page. Omitted when
   * none.
   */
  unknown?: UnknownFilter[];
  /**
   * `$sort` entries left out because their field is outside `knownFields`
   * and `localFields`. Omitted when none.
   */
  unknownSorters?: SortControl[];
  /**
   * Raw record offset from `$skip` (omitted when no `$skip` in URL). The
   * decoder does NOT compute a page index — that requires `itemsPerPage`,
   * which is the consumer's private preference. Consumers compute
   * `page = Math.floor(skip / currentItemsPerPage) + 1`.
   */
  skip?: number;
  searchTerm: string;
  /**
   * Runtime relevance flag decoded from `$relevance` (omitted when the URL
   * carries no explicit value — the recipient keeps their configured default).
   */
  ignoreSorters?: boolean;
  /**
   * What the URL says about the groups; lay it over the current ones with `applyGroupingUrl`.
   * Omitted when it says nothing, which changes nothing, also with {@link snapshot}. Its fields are
   * not checked against `knownFields`: `resolveGrouping` does that. Read only with
   * `UrlQueryParseOptions.readGrouping`.
   */
  grouping?: GroupingUrl;
  /**
   * What the URL says about charts; omitted when it says nothing. With {@link snapshot} the others
   * are as at their start.
   */
  charts?: TableCharts;
}

/**
 * Per-aspect opt-in/out for the URL bridge. Honoured symmetrically by both
 * `stateToUrlQueryString` (encoder) and `urlQueryStringToState` (decoder) —
 * the same gate must apply to both directions or the `lastEmittedUrl`
 * echo guard mismatches and produces self-echoing URLs.
 *
 * Default (omitted, or any field `undefined` / `true`): full sync.
 */
export interface UrlQuerySync {
  /**
   * Filters round-trip.
   * - `true` / `undefined` (default): all filters.
   * - `false` / `[]`: no filters in URL; `applyUrlQuery` skips filter writes.
   * - `string[]`: only listed field paths; non-allowlist filters stay private.
   */
  filters?: boolean | string[];
  /** Sorters — same `boolean | string[]` semantics, allowlist matches `SortControl.field`. */
  sorters?: boolean | string[];
  /** Whether `searchTerm` syncs as `$search`. Default true. */
  search?: boolean;
  /** Whether the groups and totals sync, as `$group`, `$totals`, `$groupSort`. Default true. */
  grouping?: boolean;
  /** Whether the choices in charts with a `name` sync, as `$chart.<name>`. Default true. */
  charts?: boolean;
  /**
   * Whether the page syncs, as `$skip`. The page size (`$limit`) is neither written nor read: that
   * of the one who opens the address counts.
   */
  pagination?: boolean;
  /**
   * Whether the encoder writes {@link URL_SNAPSHOT_KEY} and the decoder
   * honours it. Default `true`; `false` makes every URL an overlay.
   */
  snapshot?: boolean;
  /**
   * Whether filter pieces the field-filter model cannot hold travel as
   * residual conditions. Default `true`: the encoder writes
   * `UrlQueryStateLike.residualFilters` and the decoder returns them as
   * `residual`. `false`: neither — such pieces are left out and
   * reported. Inert when `filters` is off.
   */
  residual?: boolean;
}

export interface UrlQueryDefaults {
  /**
   * The page size (`limit` of the table) that `$skip` is worked out with when
   * the state names none. A URL never has a page size (`$limit`): that of the
   * one who opens it counts.
   */
  defaultItemsPerPage: number;
  /** Per-aspect sync gates. Omitted = full sync (existing behaviour). */
  sync?: UrlQuerySync;
  /**
   * Consumer's configured `ignoreSortersWhenSearched` default. `$relevance`
   * is emitted only when the runtime flag differs from this. Default `false`.
   */
  defaultIgnoreSorters?: boolean;
}

/**
 * Resolve a `boolean | string[]` aspect gate into a tri-state:
 * - `"all"` → pass through unchanged
 * - `"none"` → empty / off
 * - `Set<string>` → allowlist
 */
export type AspectGate = "all" | "none" | Set<string>;

export function resolveAspectGate(value: boolean | string[] | undefined): AspectGate {
  if (value === undefined || value === true) return "all";
  if (value === false) return "none";
  if (value.length === 0) return "none";
  return new Set(value);
}

/**
 * Does a URL under `gate` own `path`? The single place the tri-state is decided,
 * and the companion to {@link resolveAspectGate}.
 *
 * "Owns" means the URL is authoritative for that field: it serializes the field
 * on write, and on read its silence about the field is meaningful. An `"all"`
 * gate owns every path, an allowlist owns exactly its members (the rest are
 * private and never round-trip), `"none"` owns nothing.
 *
 * Both directions need it. The encoder writes only owned fields; a history
 * restore must clear the owned ones before overlaying the URL, or a filter the
 * user removed survives the Back that should have removed it.
 */
export function gateOwns(gate: AspectGate, path: string): boolean {
  if (gate === "all") return true;
  if (gate === "none") return false;
  return gate.has(path);
}

/**
 * Does a URL under `gate` own the residual condition `expr`? Only when it
 * owns every field the condition references — a condition that touches a
 * private field stays private as a whole.
 *
 * @internal Exported for `@atscript/vue-table`.
 */
export function residualGateOwns(gate: AspectGate, expr: FilterExpr): boolean {
  const fields = filterExprFields(expr);
  return fields.length > 0 && fields.every((path) => gateOwns(gate, path));
}

function pickFilterPaths(filters: FieldFilters, gate: AspectGate): FieldFilters {
  const out: FieldFilters = {};
  for (const path in filters) {
    if (gateOwns(gate, path)) out[path] = filters[path];
  }
  return out;
}

/**
 * Serialize the table state subset into a URL query string.
 *
 * Reuses `buildTableQuery` for the filter/sort/search shape (no `$select`,
 * `$actions`, `forceFilters`, `forceSorters` — those are not user state) and
 * appends `$skip` for the page; the page size is not written.
 *
 * Stamps {@link URL_SNAPSHOT_KEY} unless `defaults.sync.snapshot` is `false`
 * (or neither filters nor sorters sync), so the default view serializes to
 * `"$snapshot"`; with the marker off it serializes to `""` (no leading `?`).
 */
export function stateToUrlQueryString(
  state: UrlQueryStateLike,
  defaults: UrlQueryDefaults,
): string {
  const filtersGate = resolveAspectGate(defaults.sync?.filters);
  const sortersGate = resolveAspectGate(defaults.sync?.sorters);
  const searchOff = defaults.sync?.search === false;
  const paginationOff = defaults.sync?.pagination === false;

  // "all" passes the state through untouched; every other gate filters by
  // ownership, which covers "none" (owns nothing) without its own arm.
  const filters: FieldFilters =
    filtersGate === "all" ? state.filters : pickFilterPaths(state.filters, filtersGate);

  const sorters: SortControl[] =
    sortersGate === "all"
      ? state.sorters
      : state.sorters.filter((s) => gateOwns(sortersGate, s.field));

  const residualFilters =
    defaults.sync?.residual === false || !state.residualFilters?.length
      ? undefined
      : state.residualFilters.filter((expr) => residualGateOwns(filtersGate, expr));

  const query = buildTableQuery({
    visibleColumnPaths: [],
    sorters,
    filters,
    residualFilters,
    search: searchOff ? undefined : state.searchTerm || undefined,
  });

  // `$relevance` rides with `$search` — meaningless without one, and only
  // when the runtime flag differs from the recipient-side default.
  if (
    !searchOff &&
    state.searchTerm &&
    state.ignoreSorters !== undefined &&
    state.ignoreSorters !== (defaults.defaultIgnoreSorters ?? false)
  ) {
    query.controls!.$relevance = state.ignoreSorters ? 1 : 0;
  }

  if (!paginationOff) {
    // Emit `$skip` only — `$limit` (page size) is a private user preference,
    // not view-defining state. Recipients keep their own page size and the
    // raw offset lands them on records that include the linker's window.
    const itemsPerPage = state.itemsPerPage ?? defaults.defaultItemsPerPage;
    const page = state.page ?? 1;
    if (page > 1) query.controls!.$skip = (page - 1) * itemsPerPage;
  }

  const parts = [buildUrl(query)];
  if (state.grouping && defaults.sync?.grouping !== false)
    parts.push(groupingToUrl(state.grouping));
  if (state.charts && defaults.sync?.charts !== false) parts.push(chartsToUrl(state.charts));
  // Meaningless when the URL carries neither filters nor sorters.
  if (defaults.sync?.snapshot !== false && (filtersGate !== "none" || sortersGate !== "none")) {
    parts.push(URL_SNAPSHOT_KEY);
  }
  return parts.filter(Boolean).join("&");
}

/**
 * The `$`-controls {@link urlQueryStringToState} actually reads. Any other
 * `$key` is ignored by the parser, so it is NOT the table's to remove.
 */
const CONSUMED_CONTROLS = new Set([
  "$sort",
  "$search",
  "$relevance",
  "$skip",
  "$group",
  "$totals",
  "$groupSort",
  URL_SNAPSHOT_KEY,
]);

function toSet(paths: Iterable<string> | undefined): ReadonlySet<string> | null {
  if (!paths) return null;
  return paths instanceof Set ? paths : new Set(paths);
}

/**
 * `field=value` (or `field=null`) — the one filter shape a host page flag
 * shares, so a bare one on an unknown field is not reported as dropped.
 */
function isBareEquality(expr: FilterExpr): boolean {
  const keys = Object.keys(expr);
  if (keys.length !== 1 || keys[0].startsWith("$")) return false;
  const v = (expr as Record<string, unknown>)[keys[0]];
  return v === null || typeof v !== "object";
}

/**
 * Characters that can only appear in a uniqu filter key, never in a page flag:
 * comparison operators, `^` (OR), `( )` (groups) and `{ }` (`$in` lists).
 */
const FILTER_OPERATOR_CHAR = /[<>!~()^{}]/;

/**
 * Whether {@link urlQueryStringToState} would consume the query key `key` —
 * i.e. whether the key belongs to the table rather than to the page hosting
 * it. This is the ownership rule the `useTableUrlQuery` router bridge reads
 * and writes by, so both directions agree: a key the parser ignores is never
 * removed, and a key it reads is the table's to remove.
 *
 * Shape-only, and deliberately conservative for bare `field=value` keys: a
 * filter on a column and a host flag are indistinguishable without the table
 * definition, so those are owned only once the bridge has written them
 * itself (or once a `prefix` namespaces them).
 */
export function urlQueryConsumesKey(key: string): boolean {
  if (key.startsWith("$")) return CONSUMED_CONTROLS.has(key) || key.startsWith(CHART_KEY);
  return FILTER_OPERATOR_CHAR.test(key);
}

/**
 * `parseUrl`, segment by segment when the whole string does not parse: the
 * top-level segments that parse on their own are kept, the rest come back as
 * `"syntax"` pieces. A segment that fails is left out whole — an unbalanced
 * group swallows up to the end of the string, never splitting a `!( … )`
 * whose halves alone would select fewer rows than the link meant.
 */
function parseLeniently(urlString: string): {
  parsed: ReturnType<typeof parseUrl> | null;
  rejected: UnsupportedFilter[];
} {
  try {
    return { parsed: parseUrl(urlString), rejected: [] };
  } catch {
    // Fall through to the per-segment pass.
  }
  const kept: string[] = [];
  const rejected: UnsupportedFilter[] = [];
  for (const raw of splitUrlSegments(urlString)) {
    if (!raw) continue;
    try {
      parseUrl(raw);
      kept.push(raw);
    } catch {
      rejected.push({ reason: "syntax", expr: {} as FilterExpr, fields: [], raw });
    }
  }
  try {
    return { parsed: parseUrl(kept.join("&")), rejected };
  } catch {
    return { parsed: null, rejected };
  }
}

export interface UrlQueryParseOptions {
  /**
   * Field paths the table knows about. Conditions and sorters on fields
   * outside this set are dropped and listed in `unknown` / `unknownSorters`.
   * Omit to accept any field (useful when the table definition isn't loaded
   * yet).
   */
  knownFields?: Iterable<string>;
  /**
   * Client-owned column paths. The URL never restores them (no server query
   * can use them), but they are not unknown either: a sorter on one is
   * ignored, and a filter piece correlating one with a known field is
   * reported as `unsupported` (`"cross-field"`).
   */
  localFields?: Iterable<string>;
  /** Per-aspect sync gates — must match the encoder's config to keep the round-trip symmetric. */
  sync?: UrlQuerySync;
  /** Reads the groups and totals: `readGroupingUrl`, on a table with a grouping. */
  readGrouping?: GroupingUrlReader;
}

/**
 * Parse a URL query string back into the table state subset.
 *
 * Robust by design — schema drift, fields hidden from the recipient and
 * copy-paste errors must not break the recipient's view:
 * - unknown fields (not in `knownFields`) → dropped, listed in `unknown` /
 *   `unknownSorters` (the parser does not warn — the caller decides)
 * - filter pieces field filters cannot express (cross-field OR, unknown
 *   operator, …) → left out of `filters` and listed in `unsupported`, never
 *   approximated (the parser does not warn — the caller decides). Unless
 *   `sync.residual` is `false`, those whose fields are all known come back
 *   in `residual` instead
 * - broken values of `$group`, `$totals` and `$groupSort` → left out and listed in `unsupported`
 *   with reason `"syntax"`
 * - unknown controls (e.g. `$weird=42`) → silently ignored
 * - a segment the `@uniqu/url` parser rejects → left out and listed in
 *   `unsupported` with reason `"syntax"` and the segment in `raw`; the other
 *   segments still apply
 *
 * `skip` is returned only when the URL has a `$skip`: the caller makes the page of it with its own
 * page size. A `$limit` in the URL is not read.
 */
export function urlQueryStringToState(
  urlString: string,
  opts: UrlQueryParseOptions = {},
): UrlQueryStateSnapshot {
  if (!urlString) {
    return { filters: {}, sorters: [], searchTerm: "" };
  }

  const { parsed, rejected } = parseLeniently(urlString);
  if (!parsed) return { filters: {}, sorters: [], searchTerm: "" };

  const filtersGate = resolveAspectGate(opts.sync?.filters);
  const sortersGate = resolveAspectGate(opts.sync?.sorters);
  const searchOff = opts.sync?.search === false;
  const paginationOff = opts.sync?.pagination === false;

  const knownSet = toSet(opts.knownFields);
  const localSet = toSet(opts.localFields);
  // Outside the schema this caller sees: neither known nor client-owned.
  const isHidden = (f: string) => !!knownSet && !knownSet.has(f) && !localSet?.has(f);

  // For filters, intersect knownFields (schema gate) with allowlist (sync gate).
  let filterKnown: ReadonlySet<string> | undefined;
  if (filtersGate === "all") {
    filterKnown = knownSet ?? undefined;
  } else if (filtersGate !== "none") {
    if (knownSet) {
      const owned = new Set<string>();
      for (const path of filtersGate) if (knownSet.has(path)) owned.add(path);
      filterKnown = owned;
    } else {
      filterKnown = filtersGate;
    }
  }
  const decomposed =
    filtersGate === "none"
      ? null
      : decomposeUniqueryFilter(parsed.filter, {
          knownFields: filterKnown,
          carry: opts.sync?.residual !== false,
        });
  const filters: FieldFilters = decomposed?.filters ?? {};

  const sorters: SortControl[] = [];
  const unknownSorters: SortControl[] = [];
  if (sortersGate !== "none") {
    const $sort = parsed.controls?.$sort;
    if ($sort && typeof $sort === "object") {
      for (const field in $sort) {
        if (!gateOwns(sortersGate, field)) continue;
        const dir = ($sort as Record<string, unknown>)[field];
        if (dir !== 1 && dir !== -1) continue;
        const sorter: SortControl = { field, direction: dir === 1 ? "asc" : "desc" };
        if (!knownSet || knownSet.has(field)) sorters.push(sorter);
        else if (isHidden(field)) unknownSorters.push(sorter);
        // A client-owned column's sorter is applied in memory, never restored.
      }
    }
  }

  const $search = parsed.controls?.$search;
  const searchTerm = !searchOff && typeof $search === "string" ? $search : "";

  const out: UrlQueryStateSnapshot = { filters, sorters, searchTerm };
  const unsupported = [...rejected, ...(decomposed?.unsupported ?? [])];
  if (opts.readGrouping && opts.sync?.grouping !== false) {
    const read = opts.readGrouping(parsed.controls ?? {});
    if (read.grouping) out.grouping = read.grouping;
    unsupported.push(...read.unsupported);
  }
  const charts = opts.sync?.charts === false ? undefined : readChartsUrl(parsed.controls ?? {});
  if (charts) out.charts = charts;
  const unknown: UnknownFilter[] = [];
  for (const piece of decomposed?.unknown ?? []) {
    const hidden = piece.fields.filter(isHidden);
    if (hidden.length > 0) {
      if (!isBareEquality(piece.expr)) unknown.push({ expr: piece.expr, fields: hidden });
      continue;
    }
    // Every field is in the schema, just not the URL's (client-owned, or
    // outside the filter allowlist). Correlated with a field the URL owns,
    // the piece cannot be restored — reported; otherwise not the URL's at all.
    const issue = unsupportedPiece("cross-field", piece.expr);
    if (issue.fields.some((f) => filterKnown?.has(f))) unsupported.push(issue);
  }
  if (unsupported.length) out.unsupported = unsupported;
  if (decomposed?.residual.length) out.residual = decomposed.residual;
  if (unknown.length) out.unknown = unknown;
  if (unknownSorters.length) out.unknownSorters = unknownSorters;

  if (opts.sync?.snapshot !== false && parsed.controls && URL_SNAPSHOT_KEY in parsed.controls) {
    out.snapshot = true;
  }

  if (!searchOff) {
    // `$relevance` round-trips as a string on the wire ("1" / "0").
    const $relevance = parsed.controls?.$relevance;
    if ($relevance === "1" || $relevance === 1) out.ignoreSorters = true;
    else if ($relevance === "0" || $relevance === 0) out.ignoreSorters = false;
  }

  if (!paginationOff) {
    // Decoder returns raw `$skip` only; consumer divides by their own current
    // `itemsPerPage` to compute a page index. `$limit` is intentionally NOT
    // read — page size is the recipient's preference, not the linker's.
    const $skip = parsed.controls?.$skip;
    if (typeof $skip === "number" && $skip > 0 && Number.isFinite($skip)) {
      out.skip = $skip;
    }
  }

  return out;
}
