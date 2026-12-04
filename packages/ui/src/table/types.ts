import type { TAtscriptAnnotatedType, TSerializedAnnotatedType } from "@atscript/typescript/utils";
import type { TCrudPermissions, TDbActionInfo } from "@atscript/db-client";
import type { ValueHelpInfo } from "../value-help/types";
import type { ValueLabel, ValueLabelArrangement } from "../shared/value-label";
import type { MeasurementInfo } from "../form/measurement";

// ── MetaResponse types (structurally compatible with @atscript/db-client) ────

/** Search index metadata from the server. */
export interface SearchIndexInfo {
  name: string;
  description?: string;
  type?: "text" | "vector";
}

/** Relation summary in meta response. */
export interface RelationInfo {
  name: string;
  /**
   * `"store"` (since 0.1.190, `@db.rel.store`, `@atscript/db` 0.1.196+): no
   * foreign key, the store correlates the rows; like `"to"` / `"from"`, it is
   * a to-one relation unless `isArray`.
   */
  direction: "to" | "from" | "via" | "store";
  isArray: boolean;
  /**
   * `true` when the relation is `@db.rel.filterable`: the server accepts
   * filters by related rows on it (`ticket: { $some: {…} }` /
   * `{ $none: {…} }`, URL `ticket=$some(status=open)`). Absent otherwise.
   * Tables display such predicates (residual filters) but offer no UI to
   * author them. Needs `@atscript/moost-db` 0.1.147+. Since 0.1.147.
   */
  filterable?: boolean;
}

/** Per-field capability flags. */
export interface FieldMeta {
  sortable: boolean;
  /** Whether the field accepts value comparisons (`=`, `>`, `$regex`, …). */
  filterable: boolean;
  /**
   * The filter operators the server accepts on this field when that is fewer
   * than its type takes: an adapter's own list (served on a `filterable` field
   * too since `@atscript/moost-db` 0.1.196; `filterable` is `false` when it
   * leaves no comparison), or the narrower predicates that still pass on a
   * field that is not `filterable` — e.g. `["$exists"]` on a JSON-stored
   * column (`@atscript/moost-db` 0.1.132+). Absent: no restriction.
   * Since 0.1.139.
   */
  filterOps?: string[];
  /**
   * The caller may write this field but not read it (an access-control
   * projection kept it in `/meta` for forms). The server rejects it in
   * `$select`, filters and `$sort`, so it is never a table column and never
   * fetchable. Since 0.1.141.
   */
  writeOnly?: boolean;
  /**
   * Read, never written, through this endpoint (`@atscript/db` 0.1.209+): the
   * field is not in the model's write model — `derived`, `computed`,
   * `hostComputed`, a `@db.view.writable` view's own field — or a permission
   * overlay marks it. A write carrying it drops the key. `createFormDef`
   * (`CreateFormDefOptions.metaFields`) marks such a field `derived`: rendered
   * read-only, never sent. Since 0.1.205.
   */
  readOnly?: true;
  /**
   * Server-computed (`@db.column.derived`, `@atscript/db` 0.1.141+) — why the
   * field is `readOnly`: filterable and sortable like any column, but a value
   * written to it is dropped. Since 0.1.144.
   */
  derived?: boolean;
  /**
   * A computed view column (`@db.compute`, `@atscript/db` 0.1.147+) — why
   * the field is `readOnly`: the database evaluates it from other fields of
   * the view. Sorting and filtering follow `sortable` / `filterable`.
   * Since 0.1.147.
   */
  computed?: boolean;
  /**
   * A view's host-computed field (`@db.compute.host`, `@atscript/db`
   * 0.1.205+) — why the field is `readOnly`: no column, the server's
   * `computeHost` fills it after each read. Served `sortable: false,
   * filterable: false`, so it is a column with no sort or filter. Since
   * 0.1.203 (replaces `decoration`).
   */
  hostComputed?: boolean;
  /**
   * `$groupBy` on this field passes the server's gate (`@atscript/moost-db`
   * 0.1.148+). Together with `filterable` and `@ui.valueHelp.distinct` it
   * enables the distinct-values picker. Since 0.1.148.
   */
  groupable?: boolean;
}

/** Meta response from moost-db `/meta` endpoint. */
export interface MetaResponse {
  searchable: boolean;
  vectorSearchable: boolean;
  searchIndexes: SearchIndexInfo[];
  primaryKeys: string[];
  /**
   * Preferred row identifier (UI/wire addressing). From
   * `@db.table.preferredId.uniqueIndex` — defaults to `primaryKeys` when the
   * server omits it (older servers / stub fixtures). Drives identifier object
   * construction for action POSTs and `'navigate'` URL `$1` substitution.
   */
  preferredId: string[];
  /**
   * Server-managed OCC column name (from `@db.column.version`). When present,
   * names a normal `int` field that ships with rows like any other column.
   * Consumers MUST keep the field's value in update payloads — the server
   * auto-lifts it to `$cas` to detect concurrent writes — but MUST NOT render
   * it as a user-facing column, filter, or sorter. `createTableDef` skips it
   * from the generated `columns[]` array on this basis.
   */
  versionColumn?: string;
  crud: TCrudPermissions;
  actions: TDbActionInfo[];
  relations: RelationInfo[];
  fields: Record<string, FieldMeta>;
  type: TSerializedAnnotatedType;
}

// ── Table action model ──────────────────────────────────────

/**
 * Server-declared actions grouped by `level`. Built by `createTableDef` from
 * `meta.actions[]` — sorted within each group by `(order ?? 0)` then
 * declaration order. `default.{table,row,rows}` is the first `default: true`
 * entry per level (or `undefined`). The synthesised `__remove` UI action is
 * never selected as a default.
 */
export interface TableActionsModel {
  table: TDbActionInfo[];
  row: TDbActionInfo[];
  rows: TDbActionInfo[];
  default: {
    table?: TDbActionInfo;
    row?: TDbActionInfo;
    rows?: TDbActionInfo;
  };
}

// ── Table definition types ──────────────────────────────────

/** Complete table definition — produced by createTableDef(). */
export interface TableDef {
  type: TAtscriptAnnotatedType;
  columns: ColumnDef[];
  /**
   * Flattened type tree (path → annotated prop). Empty Map for non-object roots.
   * Excludes phantom types. Consumers (e.g. cell-resolver) read this instead
   * of re-walking the type.
   */
  flatMap: Map<string, TAtscriptAnnotatedType>;
  /**
   * Server-returnable field paths (from meta.fields) — the gate for
   * @ui.table.selectWith targets, includes @ui.table.exclude fields.
   * `writeOnly` fields are not readable, so they are left out (since 0.1.141).
   */
  fetchableFields: Set<string>;
  primaryKeys: string[];
  /** Preferred row identifier — see `MetaResponse.preferredId`. */
  preferredId: string[];
  /**
   * The row fields an action identifier is built from: `preferredId` plus
   * every path a delegated action's `idMap` reads (an action another
   * controller owns, e.g. a view listing its source table's actions). The
   * table keeps these values on every identifier it hands to an action, so
   * the client can map them to the owner's identification. Equals
   * `preferredId` when no action carries an `idMap`. Always set by
   * `createTableDef`; a hand-built `TableDef` may omit it (consumers fall back
   * to `preferredId`). Since 0.1.147.
   */
  identifierFields?: string[];
  /** Server-managed OCC column name — see `MetaResponse.versionColumn`. */
  versionColumn?: string;
  /**
   * The label of the table's own rows: the field its type's `@ui.dict.label`
   * marks — one the caller can read — with its arrangement (default
   * `textKey`). `undefined` without one. An action dialog names a row by it
   * (`Dune (3f2a9c1e-7b4d-4e2a-9f10-6c8b2d4e1a05)`). Since 0.1.208.
   */
  label?: ValueLabel;
  /** Per-op CRUD permissions advertised in `/meta`. Key absent → denied. */
  crud: TCrudPermissions;
  canRemove: boolean;
  /** Server-declared actions, grouped by level with defaults pre-resolved. */
  actions: TableActionsModel;
  searchable: boolean;
  vectorSearchable: boolean;
  searchIndexes: SearchIndexInfo[];
  relations: RelationInfo[];
}

/**
 * Scalar storage kind of a column's value — what the server's filter guard
 * checks. `string` / `date` / `isoDate` are `string`, `string.date` and
 * `string.isoDate`; `timestamp` is `number.timestamp` (epoch ms); `decimal`
 * and `long` hold exact numbers as text (`long` since 0.1.205).
 * Since 0.1.148.
 */
export type ColumnValueKind =
  | "string"
  | "date"
  | "isoDate"
  | "number"
  | "integer"
  | "decimal"
  | "long"
  | "timestamp"
  | "boolean";

/**
 * A single column definition — built from field metadata + annotations; its
 * currency / unit / precision fields are the `MeasurementInfo` of
 * `extractMeasurement`.
 */
export interface ColumnDef extends MeasurementInfo {
  /** Field path in dot-notation (e.g. 'address.city'). */
  path: string;
  /** Display label — from @meta.label or humanized path. */
  label: string;
  /** Display type — from @ui.table.type, then @ui.type, then inferred from designType. */
  type: string;
  /**
   * Scalar storage kind of the column's value, derived from the atscript type
   * (a union of one kind counts; arrays, objects, JSON and mixed unions have
   * none). Filter UIs and the query builder read it to pick the filter kind
   * and to encode values the way the server's filter guard expects.
   * Since 0.1.148.
   */
  valueKind?: ColumnValueKind;
  /** Named component override from @ui.table.component — looked up in the table components map. */
  component?: string;
  /**
   * Extra leaf field paths to include in `$select` whenever this column is displayed.
   * Never rendered as columns; declared via @ui.table.selectWith.
   */
  selectWith?: string[];
  /** Whether this column supports sorting. */
  sortable: boolean;
  /** Whether this column supports value filtering (the server's `filterable`). */
  filterable: boolean;
  /**
   * The filter operators the server accepts on this column when that is
   * fewer than its type takes — an adapter's list on a value-filterable
   * column, or `["$exists"]` on a JSON-stored one, whose value cannot be
   * compared but whose presence can. Copied from
   * `meta.fields[path].filterOps`; omitted when absent (no restriction).
   * Filter UIs read it through `columnFilterConditions()` from
   * `@atscript/ui-table`. Since 0.1.139.
   */
  filterOps?: string[];
  /**
   * Whether the column accepts `null` values (atscript prop is `optional`, or —
   * since 0.1.165 — its type has a `null` member: `T | null`).
   * Drives operator-picker availability — `null` / `notNull` are dropped
   * for non-nullable columns since they can never match.
   */
  nullable: boolean;
  /** Default column width from @ui.table.width. */
  width?: string;
  /**
   * `@ui.table.fill`: the column takes the spare width of a table wider than
   * its columns, in place of the trailing filler column; its width is its
   * minimum. When several visible columns carry it, the first one in display
   * order fills. Set only when `true`. Since 0.1.201.
   */
  fill?: boolean;
  /** Maximum length constraint from @expect.maxLen — used to derive default column width. */
  maxLen?: number;
  /** Initial column ordering from @ui.table.order (lower = first). */
  order: number;
  /**
   * Enumerated options for union literal types (e.g. 'a' | 'b' | 'c') and — since
   * 0.1.165 — booleans (`true` / `false`, labelled Yes / No unless
   * `@ui.literalLabel` says otherwise). `value` is
   * the typed literal (`true`, `3`) — what a filter sends to the server; the
   * `key` is its string form. `createTableDef` always sets it (since 0.1.148);
   * a hand-built column may omit it, and the string `key` is used.
   */
  options?: { key: string; label: string; value?: string | number | boolean }[];
  /** Value-help info for FK columns (from extractValueHelp). */
  valueHelpInfo?: ValueHelpInfo;
  /**
   * `@ui.valueLabel`: the column's value is a code shown with its text, which
   * the row holds at `path` (the sibling field, joined to `selectWith`). Cells
   * and export show `arrangeText(code, text, arrangement)`; sorting, filtering
   * and filter chips keep the code. Since 0.1.190.
   */
  valueLabel?: { path: string; arrangement: ValueLabelArrangement };
  /**
   * Distinct-values picker (`@ui.valueHelp.distinct`): the table's own controller
   * (`url`) answers the values of `field` via `$groupBy`. Set only when the server
   * lists the field `filterable` and `groupable` and no dictionary help or literal
   * options apply — independent of `valueHelpInfo`. Since 0.1.148.
   */
  distinct?: { url: string; field: string };
  /**
   * Synthesised, locked-chrome column. When `true`: header-cell column-menu
   * skipped, resize handle skipped, drag-reorder excluded, NOT in the
   * `columnNames` v-model. Used for the row-actions pseudo-column
   * (`path: '__actions'`).
   */
  fixed?: boolean;
  /**
   * Client-owned (display-only) column: nothing on the server backs it, so it
   * never enters `$select`, server sorting or filters. It still takes part in
   * column visibility, reordering and presets like any other column. Produced
   * from `<AsTableRoot :display-columns>`. A `local` column with
   * `sortable: true` is sorted in memory over the loaded page, never by the
   * server. Since 0.1.134.
   */
  local?: boolean;
}

// ── Query state types ───────────────────────────────────────

/** A single sort directive. */
export interface SortControl {
  field: string;
  direction: "asc" | "desc";
}

/** Pagination state. */
export interface PaginationControl {
  page: number;
  itemsPerPage: number;
}

/** Reactive query state for a table — mirrors @uniqu/core controls. */
export interface TableQueryState {
  sort?: SortControl[];
  pagination?: PaginationControl;
  search?: string;
  filters?: Record<string, unknown>;
}
