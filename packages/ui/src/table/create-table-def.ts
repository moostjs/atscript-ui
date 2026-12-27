import type {
  TAtscriptAnnotatedType,
  TAtscriptTypeComplex,
  TAtscriptTypeFinal,
  TAtscriptTypeObject,
} from "@atscript/typescript/utils";
import { flattenAnnotatedType } from "@atscript/typescript/utils";
import { deserializeServedType } from "../i18n/model-texts";
import type { TDbActionInfo } from "@atscript/db-client";
import { DEV } from "../shared/dev";
import { getFieldMeta } from "../shared/field-resolver";
import { isExactNumberText } from "../shared/exact-number";
import { isIntegerNumber } from "../shared/integer-number";
import {
  DB_HTTP_PATH,
  EXPECT_MAX_LENGTH,
  META_DESCRIPTION,
  META_ID,
  META_LABEL,
  UI_DICT_LABEL,
  UI_TABLE_COMPONENT,
  UI_TABLE_EXCLUDE,
  UI_TABLE_FILL,
  UI_TABLE_ORDER,
  UI_TABLE_SELECT_WITH,
  UI_TABLE_TYPE,
  UI_TABLE_WIDTH,
  UI_TYPE,
  UI_VALUE_HELP_DISTINCT,
} from "../shared/annotation-keys";
import { soleValueMember } from "../form/db-column";
import { dateTypeOfTags } from "../form/field-type";
import { extractMeasurement } from "../form/measurement";
import { parentPrefix } from "../form/path-utils";
import { valueLabelOf, type ValueLabel, type ValueLabelArrangement } from "../shared/value-label";
import { humanizePath, quoted } from "../shared/str";
import { formatOf } from "../shared/text-format";
import {
  extractFieldLiteralOptions,
  isEmptyMember,
  type LiteralOption,
} from "../value-help/extract-literals";
import { extractValueHelp } from "../value-help/extract-ref";
import type { UiT } from "../i18n/ui-texts";
import { columnTotalsOf, totalsSupportOf } from "./totals";
import type {
  ColumnDef,
  ColumnValueKind,
  FieldMeta,
  MetaResponse,
  TableActionsModel,
  TableDef,
} from "./types";

/**
 * Builds a TableDef from a moost-db MetaResponse.
 *
 * 1. Deserializes `meta.type` into a live TAtscriptAnnotatedType
 * 2. Flattens to discover all field paths
 * 3. Builds ColumnDef per field using annotations + meta.fields capabilities
 * 4. Sorts by @ui.table.order
 *
 * `t` words the default boolean option labels (`UI_YES` / `UI_NO`); the
 * active UI texts when omitted.
 */
export function createTableDef(
  meta: MetaResponse,
  preDeserializedType?: TAtscriptAnnotatedType,
  t?: UiT,
): TableDef {
  const type = preDeserializedType ?? deserializeServedType(meta.type);

  // Only flatten if the root is an object type
  const flatMap =
    type.type.kind === "object"
      ? flattenAnnotatedType(type as TAtscriptAnnotatedType<TAtscriptTypeObject>, {
          excludePhantomTypes: true,
        })
      : new Map<string, TAtscriptAnnotatedType>();

  const totals = totalsSupportOf(meta);
  const columns: ColumnDef[] = [];
  const unlisted: string[] = [];

  for (const [path, prop] of flatMap.entries()) {
    if (path === "") continue;
    if (path === meta.versionColumn) continue;
    // Only readable fields become columns: the server lists them in meta.fields
    // and does not mark them `writeOnly`. Anything else would be rejected in
    // `$select` / filters / `$sort`. The gate also keeps atomic JSON/document
    // columns from leaking their internals as synthetic sub-path columns, and
    // skips flat-flattened object parents (no `@db.json`), whose leaves are the
    // real physical columns listed in meta.fields.
    const fieldMeta = meta.fields[path];
    if (!isReadable(fieldMeta)) continue;

    // `@ui.table.exclude` fields never become columns (not displayable,
    // filterable, sortable, or shown in the config dialog). They stay in
    // `fetchableFields` below so they remain valid `@ui.table.selectWith` targets.
    if (getFieldMeta(prop, UI_TABLE_EXCLUDE) !== undefined) continue;

    const column = buildColumn(path, prop, fieldMeta, t);
    if (!column.valueHelpInfo && !column.options && fieldMeta.groupable && fieldMeta.filterable) {
      // Distinct-values picker: opt-in per field, served by this table's own controller.
      const url = type.metadata.get(DB_HTTP_PATH) as string | undefined;
      if (getFieldMeta(prop, UI_VALUE_HELP_DISTINCT) !== undefined) {
        if (url) column.distinct = { url, field: path };
        else unlisted.push(path);
      }
    }
    columns.push(Object.assign(column, columnTotalsOf(prop, fieldMeta, column.valueKind, totals)));
  }

  if (DEV && unlisted.length > 0) warnUnlisted(type, unlisted);

  columns.sort((a, b) => a.order - b.order);

  const actions = groupActions(meta.actions ?? []);
  const crud = meta.crud ?? {};
  // Older servers / stub fixtures may omit `preferredId` — fall back to PK
  // so identifier extraction and `$1` substitution stay defined.
  const preferredId = meta.preferredId ?? meta.primaryKeys;

  return {
    type,
    columns,
    flatMap,
    fetchableFields: new Set(Object.keys(meta.fields).filter((p) => isReadable(meta.fields[p]))),
    primaryKeys: meta.primaryKeys,
    preferredId,
    identifierFields: identifierFieldsOf(preferredId, meta.actions ?? []),
    versionColumn: meta.versionColumn,
    label: dictLabelOf(meta, type),
    crud,
    canRemove: "remove" in crud,
    actions,
    searchable: meta.searchable,
    vectorSearchable: meta.vectorSearchable,
    searchIndexes: meta.searchIndexes,
    relations: meta.relations,
    ...(totals && { totals }),
    ...(meta.readsByPost === true && { readsByPost: true as const }),
  };
}

/**
 * The column of one field: what `prop` says, with the capabilities of `fieldMeta`
 * (none without a `/meta`: `fieldColumn`). A view's host-computed field
 * (`@db.compute.host`) is served `sortable: false, filterable: false`, so it
 * shows as a plain read-only column.
 */
export function buildColumn(
  path: string,
  prop: TAtscriptAnnotatedType,
  fieldMeta: Partial<FieldMeta>,
  t?: UiT,
): ColumnDef {
  const options = extractFieldLiteralOptions(prop, t);
  const valueHelpInfo = extractValueHelp(prop);
  const maxLengthMeta = getFieldMeta(prop, EXPECT_MAX_LENGTH) as
    | { length: number; message?: string }
    | undefined;
  const tableType = getFieldMeta(prop, UI_TABLE_TYPE) as string | undefined;
  const sharedType = getFieldMeta(prop, UI_TYPE) as string | undefined;
  const tableComponent = getFieldMeta(prop, UI_TABLE_COMPONENT) as string | undefined;
  const description = getFieldMeta(prop, META_DESCRIPTION) as string | undefined;
  const filterOps = fieldMeta.filterOps;
  const format = formatOf(prop);
  const measurement = extractMeasurement(prop);
  const label = valueLabelOf(prop);
  // The siblings a cell reads — the `@ui.valueLabel` text, the currency / unit
  // `.ref` — are fetched with the column.
  const siblings = parentPrefix(path);
  const valueLabel = label && { path: siblings + label.field, arrangement: label.arrangement };
  let selectWith = getFieldMeta(prop, UI_TABLE_SELECT_WITH) as string[] | undefined;
  for (const field of [label?.field, measurement.currencyRefField, measurement.unitRefField]) {
    const sibling = field && siblings + field;
    if (sibling && !selectWith?.includes(sibling)) selectWith = [...(selectWith ?? []), sibling];
  }
  return {
    path,
    label: (getFieldMeta(prop, META_LABEL) as string | undefined) ?? humanizePath(path),
    ...(description && { description }),
    type: tableType ?? sharedType ?? (valueHelpInfo ? "ref" : inferDisplayType(prop, options)),
    valueKind: inferValueKind(prop),
    ...(format && { format }),
    component: tableComponent,
    selectWith,
    sortable: fieldMeta.sortable ?? false,
    filterable: fieldMeta.filterable ?? false,
    ...(filterOps && { filterOps: [...filterOps] }),
    nullable: prop.optional === true || hasEmptyMember(prop),
    ...(prop.metadata.has(META_ID) && { identifier: true }),
    width: getFieldMeta(prop, UI_TABLE_WIDTH) as string | undefined,
    ...(getFieldMeta(prop, UI_TABLE_FILL) !== undefined && { fill: true }),
    maxLen: maxLengthMeta?.length,
    order: (getFieldMeta(prop, UI_TABLE_ORDER) as number | undefined) ?? Infinity,
    options,
    valueHelpInfo,
    ...(valueLabel && { valueLabel }),
    ...measurement,
  };
}

/**
 * `preferredId` ∪ every delegated action's `idMap` paths, in that order —
 * the same array when no action carries an `idMap`.
 */
function identifierFieldsOf(preferredId: string[], actions: TDbActionInfo[]): string[] {
  let out: string[] | undefined;
  for (const a of actions) {
    if (!a.idMap) continue;
    for (const path of Object.values(a.idMap)) {
      if (preferredId.includes(path) || out?.includes(path)) continue;
      (out ??= [...preferredId]).push(path);
    }
  }
  return out ?? preferredId;
}

/**
 * A field the caller may read: listed in `meta.fields` and not write-only —
 * the one rule for a table's columns and a dictionary's label, description and
 * attribute fields.
 *
 * @internal Shared with the value help.
 */
export function isReadable(field: FieldMeta | undefined): field is FieldMeta {
  return field !== undefined && field.writeOnly !== true;
}

/**
 * The label a type's rows declare: the own field its `@ui.dict.label` marks
 * (`@ui.dict.label 'keyText'` → that arrangement, default `textKey`), when
 * the caller can read it. The one rule for a dictionary's label
 * (`ResolvedValueHelp.label`) and a table's (`TableDef.label`).
 */
export function dictLabelOf(
  meta: MetaResponse,
  type: TAtscriptAnnotatedType,
): ValueLabel | undefined {
  if (type.type.kind !== "object") return undefined;
  let label: ValueLabel | undefined;
  for (const [field, prop] of (type.type as TAtscriptTypeObject).props) {
    const declared = prop.metadata.get(UI_DICT_LABEL);
    if (declared === undefined || field === meta.versionColumn) continue;
    const arrangement =
      typeof declared === "string" ? (declared as ValueLabelArrangement) : undefined;
    label = readableLabel(meta, field, arrangement);
  }
  return label;
}

/**
 * `field` of the served type as a label, when the caller may read it
 * (`isReadable`); the arrangement defaults to `textKey`.
 *
 * @internal Shared with the value help.
 */
export function readableLabel(
  meta: MetaResponse,
  field: string,
  arrangement: ValueLabelArrangement | undefined,
): ValueLabel | undefined {
  if (!isReadable(meta.fields?.[field])) return undefined;
  return { field, arrangement: arrangement ?? "textKey" };
}

const warnedUnlisted = new Set<string>();
/** Once per type: a table's definition is made again in another language. */
function warnUnlisted(type: TAtscriptAnnotatedType, paths: string[]): void {
  const name = type.id ?? paths.join(", ");
  if (warnedUnlisted.has(name)) return;
  warnedUnlisted.add(name);
  console.warn(
    `[atscript-ui] @ui.valueHelp.distinct of ${quoted(paths)} does nothing: ${type.id ? `the type "${type.id}"` : "the table's type"} has no @db.http.path to ask for the values.`,
  );
}

/** Sort by (order ?? 0). `toSorted` is stable per spec, so ties preserve declaration order. */
function byOrder(xs: TDbActionInfo[]): TDbActionInfo[] {
  return xs.toSorted((x, y) => (x.order ?? 0) - (y.order ?? 0));
}

/**
 * Partition actions by `level`, sort each group by `(order ?? 0)` then
 * declaration order, and pick the first `default: true` entry per level.
 * The synthesised `__remove` UI action lives outside this set and is never
 * a candidate for `default.row`.
 */
function groupActions(actions: TDbActionInfo[]): TableActionsModel {
  const table: TDbActionInfo[] = [];
  const row: TDbActionInfo[] = [];
  const rows: TDbActionInfo[] = [];

  for (const a of actions) {
    if (a.level === "table") table.push(a);
    else if (a.level === "row") row.push(a);
    else if (a.level === "rows") rows.push(a);
  }

  const tableSorted = byOrder(table);
  const rowSorted = byOrder(row);
  const rowsSorted = byOrder(rows);

  return {
    table: tableSorted,
    row: rowSorted,
    rows: rowsSorted,
    default: {
      table: tableSorted.find((a) => a.default === true),
      row: rowSorted.find((a) => a.default === true),
      rows: rowsSorted.find((a) => a.default === true),
    },
  };
}

/** Infers a display type string from the annotated type's kind and designType. */
function inferDisplayType(prop: TAtscriptAnnotatedType, literalOpts?: LiteralOption[]): string {
  const kind = prop.type.kind;
  if (kind === "array") return "array";
  if (kind === "object") return "object";
  if (kind === "union") {
    if (literalOpts === undefined) {
      // `T | null`: shown as its value (a nullable date is a date column)
      const value = soleValueMember(prop);
      return value ? inferDisplayType(value) : "union";
    }
    // `boolean | null`: the two values of a boolean, not an enum
    return literalOpts.every((o) => typeof o.value === "boolean") ? "boolean" : "enum";
  }
  if (kind === "") {
    const final = prop.type as TAtscriptTypeFinal;
    // a date by its tags, as the form reads it
    const dateType = dateTypeOfTags(final.tags);
    if (dateType) return dateType;
    // a number, or an exact number as text (`decimal`, `long`; the cell shows the text): numeric
    if (final.designType === "number" || isExactNumberText(prop)) return "number";
    if (final.designType === "boolean") return "boolean";
    return "text";
  }
  return "text";
}

/** What a text column stores, by the date type its tags name. */
const TEXT_KINDS = { date: "date", datetime: "isoDate", text: "string" } as const;

/** The kind of one scalar leaf, or `undefined` for a non-scalar / unknown design type. */
function scalarValueKind(prop: TAtscriptAnnotatedType): ColumnValueKind | undefined {
  const final = prop.type as TAtscriptTypeFinal;
  const tags = final.tags;
  switch (final.designType) {
    case "string":
      return TEXT_KINDS[dateTypeOfTags(tags) ?? "text"];
    case "number":
      if (tags?.has("timestamp")) return "timestamp";
      return isIntegerNumber(prop) ? "integer" : "number";
    case "decimal":
      return "decimal";
    case "long":
      return "long";
    case "boolean":
      return "boolean";
    default:
      return undefined;
  }
}

/** Whether a union has a `null` / `undefined` member (`T | null`): its value can be empty. */
function hasEmptyMember(prop: TAtscriptAnnotatedType): boolean {
  if (prop.type.kind !== "union") return false;
  return (prop.type as TAtscriptTypeComplex).items.some(
    (item) => isEmptyMember(item) || hasEmptyMember(item),
  );
}

/** Kinds of every non-null leaf of a (possibly nested) union; `null` when one is not a scalar. */
function collectUnionKinds(
  items: TAtscriptAnnotatedType[],
  out: Set<ColumnValueKind | undefined>,
): void {
  for (const item of items) {
    if (item.type.kind === "union") {
      collectUnionKinds((item.type as TAtscriptTypeComplex).items, out);
      continue;
    }
    if (item.type.kind === "") {
      if (!isEmptyMember(item)) out.add(scalarValueKind(item));
      continue;
    }
    out.add(undefined);
  }
}

/**
 * Scalar storage kind of the column's value — what the server's filter guard
 * checks. A scalar maps to its kind; a union that agrees on one kind across
 * its non-null members (`'a' | 'b'`, `1 | 2`, `number.timestamp | null`)
 * takes it; arrays, objects, JSON and mixed unions have none (`undefined`),
 * which means no value coercion.
 */
export function inferValueKind(prop: TAtscriptAnnotatedType): ColumnValueKind | undefined {
  const kind = prop.type.kind;
  if (kind === "") return scalarValueKind(prop);
  if (kind !== "union") return undefined;
  const kinds = new Set<ColumnValueKind | undefined>();
  collectUnionKinds((prop.type as TAtscriptTypeComplex).items, kinds);
  if (kinds.size !== 1) return undefined;
  return [...kinds][0];
}
