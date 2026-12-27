import type { SortControl } from "@atscript/ui";
import type { FilterExpr } from "@uniqu/core";
import { compactFieldFilters } from "../filters/filter-conditions";
import type { FieldFilters } from "../filters/filter-types";
import { filterExprFields } from "../filters/uniquery-to-filters";
import type { DroppedGrouping, TableGrouping, TableGroupingInput } from "../grouping/types";
import type { PresetSnapshot } from "./preset-types";

/**
 * The field paths a table can use, derived from its column list. A path
 * outside these sets is one the server does not expose to the current caller
 * (hidden by role, removed from the schema) — naming it in a query is rejected.
 */
export interface KnownFields {
  /**
   * Every column path, client-owned (display) columns included, in column
   * order. Gates `columnNames`, column widths and sorters (a sorter on a
   * client-owned column is applied in memory).
   */
  columns: ReadonlySet<string>;
  /**
   * Server-backed column paths. Gates displayed filter inputs, field filters
   * and residual filter conditions.
   */
  server: ReadonlySet<string>;
  /**
   * Makes a grouping whole and prunes it: `(g) => resolveGrouping(g, tableDef)`, on a table with a
   * grouping. Without it the `grouping` aspect passes through.
   */
  resolveGrouping?: (grouping: TableGroupingInput) => {
    grouping: TableGrouping;
    dropped: DroppedGrouping | null;
  };
}

/**
 * What pruning left out of a preset snapshot or of residual conditions
 * because it names a field outside {@link KnownFields}.
 */
export interface DroppedFields {
  /** The unavailable field paths behind the drops, deduped, in order of appearance. */
  fields: string[];
  /** Dropped `columnNames` entries. */
  columns: string[];
  /** Dropped displayed filter inputs. */
  filterFields: string[];
  /** Dropped field filters — whole entries, one per field. */
  filters: FieldFilters;
  /** Dropped filter conditions — each a whole AND-ed conjunct. */
  residual: FilterExpr[];
  /** Dropped sorters. */
  sorters: SortControl[];
  /** Dropped levels and totals: hidden fields, and what the database cannot do. */
  grouping?: DroppedGrouping;
}

/** `[kept, dropped]` in one pass. */
function partition<T>(list: readonly T[], keep: (x: T) => boolean): [T[], T[]] {
  const kept: T[] = [];
  const dropped: T[] = [];
  for (const x of list) (keep(x) ? kept : dropped).push(x);
  return [kept, dropped];
}

/** The columns aspect, an empty width map spelled by omission — the way capture writes it. */
function columnsAspect(
  columnNames: string[],
  columnWidths: Record<string, string> | undefined,
): NonNullable<PresetSnapshot["columns"]> {
  return columnWidths && Object.keys(columnWidths).length > 0
    ? { columnNames, columnWidths }
    : { columnNames };
}

/**
 * Remove every entry of `snapshot` that names a field outside `known`, per
 * aspect:
 *
 * - `columns.columnNames` — unknown names go, the rest keep their order. When
 *   none survives, it falls back to every column, never an empty grid.
 * - `columns.columnWidths` — unknown keys go.
 * - `filters` (displayed inputs) and `filterOps` — entries on a field outside
 *   `known.server` go. A field's conditions are one AND-ed conjunct, so
 *   dropping one only broadens the result.
 * - `sorters` — unknown entries go, the rest keep their priority.
 * - `itemsPerPage` — untouched.
 * - `grouping` — in full, without the levels, totals and sort the table does not have.
 * - `charts` — untouched: a chart leaves alone what it does not offer.
 *
 * `dropped` is `null` when nothing user-visible went (a width-only drop is
 * hygiene). The input is never mutated.
 */
export function prunePresetSnapshot(
  snapshot: PresetSnapshot,
  known: KnownFields,
): { snapshot: PresetSnapshot; dropped: DroppedFields | null } {
  const isColumn = (p: string) => known.columns.has(p);
  const isServer = (p: string) => known.server.has(p);
  const out: PresetSnapshot = { ...snapshot };
  const dropped: DroppedFields = {
    fields: [],
    columns: [],
    filterFields: [],
    filters: {},
    residual: [],
    sorters: [],
  };

  if (snapshot.columns) {
    const [names, gone] = partition(snapshot.columns.columnNames, isColumn);
    const [widths] = partition(Object.entries(snapshot.columns.columnWidths ?? {}), ([p]) =>
      isColumn(p),
    );
    dropped.columns = gone;
    // A grid with no columns renders nothing — show every column instead.
    const columnNames = names.length > 0 || gone.length === 0 ? names : [...known.columns];
    out.columns = columnsAspect(columnNames, Object.fromEntries(widths));
  }
  if (snapshot.filters) {
    [out.filters, dropped.filterFields] = partition(snapshot.filters, isServer);
  }
  if (snapshot.filterOps) {
    const [kept, gone] = partition(Object.entries(snapshot.filterOps), ([p]) => isServer(p));
    out.filterOps = Object.fromEntries(kept);
    dropped.filters = Object.fromEntries(gone);
  }
  if (snapshot.sorters) {
    [out.sorters, dropped.sorters] = partition(snapshot.sorters, (s) => isColumn(s.field));
  }
  if (snapshot.grouping && known.resolveGrouping) {
    const resolved = known.resolveGrouping(snapshot.grouping);
    out.grouping = resolved.grouping;
    if (resolved.dropped) dropped.grouping = resolved.dropped;
  }

  const { by = [], totals = [], sort } = dropped.grouping ?? {};
  const grouped = [...by, ...totals, ...(sort?.total ? [sort.total] : [])];
  dropped.fields = [
    ...new Set([
      ...dropped.columns,
      ...dropped.filterFields,
      ...Object.keys(dropped.filters),
      ...dropped.sorters.map((s) => s.field),
      ...grouped.map((g) => g.field),
    ]),
  ];
  return { snapshot: out, dropped: dropped.fields.length > 0 ? dropped : null };
}

/**
 * Spell a snapshot the way table state holds it, so it compares equal to a
 * capture of the state it produces:
 *
 * - `columns.columnWidths` — an entry equal to its column's default width, or
 *   on a path with no default (not a column), goes; an emptied map is
 *   omitted. Capture writes overrides only.
 * - `filterOps` — a field with no filled condition goes
 *   (`compactFieldFilters`). Table state never holds one.
 * - `grouping` — `prunePresetSnapshot` has written it in full already.
 *
 * `defaultWidths` maps each column path to its default width — the `d` of
 * its `ColumnWidthsMap` entry. Other aspects pass through. Returns `snapshot`
 * itself when nothing changes; the input is never mutated.
 */
export function canonicalPresetSnapshot(
  snapshot: PresetSnapshot,
  defaultWidths: Readonly<Record<string, string>>,
): PresetSnapshot {
  let out = snapshot;
  const columns = snapshot.columns;
  if (columns?.columnWidths) {
    const entries = Object.entries(columns.columnWidths);
    const [kept] = partition(entries, ([p, w]) => {
      const d = defaultWidths[p];
      return d !== undefined && d !== w;
    });
    if (kept.length !== entries.length || kept.length === 0) {
      out = { ...out, columns: columnsAspect(columns.columnNames, Object.fromEntries(kept)) };
    }
  }
  if (snapshot.filterOps) {
    const filterOps = compactFieldFilters(snapshot.filterOps);
    if (filterOps !== snapshot.filterOps) out = { ...out, filterOps };
  }
  return out;
}

/**
 * Split residual filter conditions, in one pass, into the ones that name
 * only `known` fields and the ones that do not. A condition naming any
 * unknown field is dropped WHOLE — never pruned inside an `$or` (that would
 * narrow the result) or a `$not` (that would invert it). Each condition is an
 * AND-ed conjunct, so dropping one only broadens the result.
 *
 * `dropped` holds the conditions in `residual` and the unknown paths in
 * `fields`; `null` when every condition is kept.
 */
export function pruneResidualFilters(
  exprs: FilterExpr[],
  known: ReadonlySet<string>,
): { kept: FilterExpr[]; dropped: DroppedFields | null } {
  const kept: FilterExpr[] = [];
  const residual: FilterExpr[] = [];
  const fields = new Set<string>();
  for (const expr of exprs) {
    const unknown = filterExprFields(expr).filter((p) => !known.has(p));
    if (unknown.length === 0) {
      kept.push(expr);
      continue;
    }
    residual.push(expr);
    for (const p of unknown) fields.add(p);
  }
  if (residual.length === 0) return { kept, dropped: null };
  const dropped: DroppedFields = {
    fields: [...fields],
    columns: [],
    filterFields: [],
    filters: {},
    residual,
    sorters: [],
  };
  return { kept, dropped };
}

/**
 * Append what a prune dropped back onto a snapshot captured from (pruned)
 * table state, so overwriting a preset with a narrower view does not destroy
 * the parts the saver cannot see. Column names, filter inputs and sorters go
 * after the captured ones; field filters are added back. Only aspects
 * `captured` carries are touched; widths of hidden columns are not kept.
 */
export function restoreDroppedEntries(
  captured: PresetSnapshot,
  dropped: DroppedFields,
): PresetSnapshot {
  const out: PresetSnapshot = { ...captured };
  if (captured.columns) {
    out.columns = columnsAspect(
      [...captured.columns.columnNames, ...dropped.columns],
      captured.columns.columnWidths,
    );
  }
  if (captured.filters) out.filters = [...captured.filters, ...dropped.filterFields];
  if (captured.filterOps) out.filterOps = { ...captured.filterOps, ...dropped.filters };
  if (captured.sorters) out.sorters = [...captured.sorters, ...dropped.sorters];
  if (captured.grouping && dropped.grouping) {
    const { by = [], totals = [], sort = dropped.grouping.sort } = captured.grouping;
    out.grouping = {
      by: [...by, ...dropped.grouping.by],
      totals: [...totals, ...dropped.grouping.totals],
      ...(sort && { sort }),
    };
  }
  return out;
}
