---
description: The functions and types of @atscript/ui for tables - the definition of a table and its columns, the /meta answer it is made from, addresses of actions, and routes from your models.
package: "@atscript/ui"
outline: [2, 3]
---

# Table Definition & Routes

These functions and types of [`@atscript/ui`](/api/ui) describe a table: its columns, what the server allows, and its actions. `<AsTableRoot>` makes the definition for you. You need this page for a cell, a filter or a toolbar of your own, which get a [`ColumnDef`](#columndef) or the whole [`TableDef`](#tabledef). The logic of filters, sorting and saved views is in [`@atscript/ui-table`](/api/ui-table).

```ts
import { getColumn, getMetaEntry, getMetaTableDef } from "@atscript/ui";

const def = await getMetaTableDef(getMetaEntry("/api/orders"));
getColumn(def, "status")?.options; // [{ key: "open", label: "Open", value: "open" }, …]
```

## The definition of a table

### `createTableDef()` {#createtabledef}

```typescript
function createTableDef(meta: MetaResponse, type?: TAtscriptAnnotatedType, t?: UiT): TableDef;
```

Makes the definition from the [answer of `/meta`](#metaresponse). Pass `type` when you have read `meta.type` already. `t` words Yes and No. [`getMetaTableDef()`](/api/ui-clients#getmetatabledef) does the same and keeps the result, so take that one in a page.

A field becomes a column when this user may read it. The version of the row and fields with `@ui.table.exclude` do not. Guide: [Which fields a table can use](/tables/hidden-fields#which-fields-a-table-can-use).

### `TableDef` {#tabledef}

```typescript
interface TableDef {
  type: TAtscriptAnnotatedType;
  /** In the order of `@ui.table.order`. */
  columns: ColumnDef[];
  /** Every path of the type. */
  flatMap: Map<string, TAtscriptAnnotatedType>;
  /** Fields that this user may read, also those without a column. */
  fetchableFields: Set<string>;
  primaryKeys: string[];
  /** The fields that name a row in an address or a request. */
  preferredId: string[];
  /** `preferredId`, and what the actions of another table need. */
  identifierFields?: string[];
  /** The field with the version of the row. It is no column. */
  versionColumn?: string;
  /** The text of a row: the field with `@ui.dict.label`. */
  label?: ValueLabel;
  /** What this user may do. A missing key means: not allowed. */
  crud: TCrudPermissions;
  canRemove: boolean;
  actions: TableActionsModel;
  searchable: boolean;
  vectorSearchable: boolean;
  searchIndexes: SearchIndexInfo[];
  relations: RelationInfo[];
  /** What the server can total. Missing when it says nothing about it. */
  totals?: TableTotalsSupport;
  /** The server also takes a query in the body of a `POST`. */
  readsByPost?: true;
}
```

### `ColumnDef` {#columndef}

```typescript
interface ColumnDef extends MeasurementInfo {
  /** `"status"`, or `"shipTo.city"`. */
  path: string;
  /** `@meta.label`, else the path in words. */
  label: string;
  /** `@meta.description`: the tooltip of the header. */
  description?: string;
  /** The kind of cell: a key of the `types` map, such as `"text"`, `"number"` or `"ref"`. */
  type: string;
  /** `@ui.table.component`: a key of the `components` map. */
  component?: string;
  /** What the column stores. It decides which filter fits. */
  valueKind?: ColumnValueKind;
  /** Set for a UUID, a date, an IP address or an ObjectId: a filter compares only with a whole value. */
  format?: { read: (text: string) => string | undefined; noPatterns?: boolean };
  sortable: boolean;
  /** The server compares the column with values. */
  filterable: boolean;
  /** The only operators that the server takes. Without it, there is no limit. */
  filterOps?: string[];
  /** The value can be missing. */
  nullable: boolean;
  /** The values of `'open' | 'paid'` or of a boolean. Filter with `value`, not with `key`. */
  options?: { key: string; label: string; value?: string | number | boolean }[];
  /** The dictionary of a reference. */
  valueHelpInfo?: ValueHelpInfo;
  /** `@ui.valueLabel`: the field of the same row that has the text of the code. */
  valueLabel?: { path: string; arrangement: ValueLabelArrangement };
  /** `@ui.valueHelp.distinct`: where the values of the column are read. */
  distinct?: { url: string; field: string };
  /** More fields to read when the column is shown. */
  selectWith?: string[];
  /** `@ui.table.order`; `Infinity` without it. */
  order: number;
  /** `@meta.id`. */
  identifier?: boolean;
  /** `@ui.table.width`. */
  width?: string;
  /** `@ui.table.fill`: the column takes the free width. */
  fill?: boolean;
  /** `@expect.maxLength`. */
  maxLen?: number;
  /** A column of the table itself, such as that of the row actions: the user cannot move or hide it. */
  fixed?: boolean;
  /** A display column: the server does not know it. */
  local?: boolean;
  /** `@db.column.dimension`: the table can be grouped by it. */
  dimension?: boolean;
  /** `@db.column.measure`: it can be totaled. */
  measure?: boolean;
  /** `@ui.table.period`, else `"month"`: for a dimension that is a timestamp. */
  period?: PeriodUnit;
  /** `@ui.table.total`, else `"sum"` for a measure. */
  total?: TotalFn;
}
```

The currency, the unit and the number of digits are those of [`MeasurementInfo`](/api/ui-values#extractmeasurement). Which annotation sets what: [Table Annotations](/tables/annotations).

::: tip Which columns can be filtered?
A column with `filterable: false` can still take "is empty". Ask `isColumnFilterable()` of [`@atscript/ui-table`](/api/ui-table#conditions-per-type) and not `filterable`.
:::

### `ColumnValueKind` {#columnvaluekind}

```typescript
type ColumnValueKind =
  | "string" // string
  | "date" // string.day and string.date, "2026-10-05"
  | "isoDate" // string.isoDate, a text with date and time
  | "number" // number
  | "integer" // number.int, and other whole numbers
  | "decimal" // decimal, a text
  | "long" // long, a text
  | "timestamp" // number.timestamp, in milliseconds
  | "boolean";

/** `"number"`, `"integer"`, `"decimal"` and `"long"`. */
const NUMERIC_VALUE_KINDS: ReadonlySet<ColumnValueKind>;
```

A union has a kind when all its values have the same one: `1 | 2` is a `"number"`. Lists, objects and mixed unions have none. A `"decimal"` and a `"long"` are texts: never put them through `Number()`, use the functions for [exact numbers](/api/ui-values#exact-numbers).

### `TableTotalsSupport` {#tabletotalssupport}

```typescript
type TotalFn = "sum" | "avg" | "min" | "max" | "count" | "countDistinct";
type PeriodUnit = "hour" | "day" | "week" | "month" | "quarter" | "year";

interface TableTotalsSupport {
  fns: readonly TotalFn[];
  periods: readonly PeriodUnit[];
  /** It can also read the first and the last row of a group. For our charts; there is nothing to choose. */
  firstLast?: boolean;
  /** `false`: it has no totals for the rows that a search text finds. */
  search?: false;
}
```

What the database can do for a [table with totals](/tables/totals). `dimension` and `measure` of a column are only there if the server allows them for this user.

### `getColumn()`, `getSortableColumns()`, `getFilterableColumns()` {#getcolumn}

```typescript
function getColumn(def: TableDef, path: string): ColumnDef | undefined;
function getSortableColumns(def: TableDef): ColumnDef[];
/** Columns with `filterable`: see the tip above. */
function getFilterableColumns(def: TableDef): ColumnDef[];
```

### State of a query {#tablequerystate}

```typescript
interface SortControl {
  field: string;
  direction: "asc" | "desc";
}
interface PaginationControl {
  /** From 1. */
  page: number;
  itemsPerPage: number;
}
interface TableQueryState {
  sort?: SortControl[];
  pagination?: PaginationControl;
  search?: string;
  filters?: Record<string, unknown>;
}
```

`sorters` and `pagination` of a table are of these types.

## The answer of `/meta` {#meta}

### `MetaResponse` {#metaresponse}

```typescript
interface MetaResponse {
  /** The type of a row. `deserializeServedType()` makes a type of it. */
  type: TSerializedAnnotatedType;
  /** The fields that this user may read or write. */
  fields: Record<string, FieldMeta>;
  primaryKeys: string[];
  preferredId: string[];
  /** The field with `@db.column.version`, by the name that you read and write. */
  versionColumn?: string;
  crud: TCrudPermissions;
  actions: TDbActionInfo[];
  relations: RelationInfo[];
  searchable: boolean;
  vectorSearchable: boolean;
  searchIndexes: SearchIndexInfo[];
  /** `false`: the server has no totals together with a search text. */
  aggregateSearch?: boolean;
  /** The functions for totals: `"sum"`, `"countDistinct"`, … Missing: it has no totals. */
  aggregateFns?: string[];
  /** The periods to group a timestamp by. */
  bucketUnits?: string[];
  /** `true`: the server also takes a query in the body of a `POST`, so a long one does not fail. */
  readsByPost?: boolean;
}

interface FieldMeta {
  sortable: boolean;
  filterable: boolean;
  filterOps?: string[];
  /** The user may write the field, not read it. It is never a column. */
  writeOnly?: boolean;
  /** The user may read the field, not write it. Give `fields` to `createFormDef()` as `metaFields`. */
  readOnly?: true;
  /** Why it is `readOnly`: `@db.column.derived`, `@db.compute`, `@db.compute.host`. */
  derived?: boolean;
  computed?: boolean;
  hostComputed?: boolean;
  /** The server can list the different values, and group by the field. */
  groupable?: boolean;
  /** A timestamp that can be grouped by a period. */
  bucketable?: boolean;
  /** The server can calculate with the field: a `number`, no `decimal` and no `long`. */
  numeric?: boolean;
}

interface SearchIndexInfo {
  name: string;
  description?: string;
  type?: "text" | "vector";
}

interface RelationInfo {
  name: string;
  direction: "to" | "from" | "via" | "store";
  isArray: boolean;
  /** `@db.rel.filterable`: the server filters by the related rows. */
  filterable?: boolean;
}
```

What a controller of [Atscript DB](https://db.atscript.dev/http/meta) says about its table, for the user who asks. A server without Atscript DB has to answer the same: see [the contract](https://db.atscript.dev/http/meta-contract).

`TCrudPermissions`, `TCrudOp`, `TDbActionInfo`, `TDbActionLevel`, `TDbActionIntent` and `TDbActionProcessor` are types of `@atscript/db-client`, which this package exports again. They are explained in [What `/meta` Tells](https://db.atscript.dev/http/meta) and [Actions](https://db.atscript.dev/http/action-reference#meta-entry).

## Actions

### `TableActionsModel` {#tableactionsmodel}

```typescript
interface TableActionsModel {
  /** For the whole table. */
  table: TDbActionInfo[];
  /** For one row. */
  row: TDbActionInfo[];
  /** For the selected rows. */
  rows: TDbActionInfo[];
  /** The first action of each level with `default: true`. */
  default: {
    table?: TDbActionInfo;
    row?: TDbActionInfo;
    rows?: TDbActionInfo;
  };
}
```

`def.actions`: what the server offers, each list in its order. Guide: [Actions and Selection](/tables/actions).

### `navigateHrefFor()` {#navigatehreffor}

```typescript
function navigateHrefFor(
  action: TDbActionInfo,
  id: Record<string, unknown> | undefined,
  preferredId: readonly string[],
): string | undefined;
```

The address that an action with `processor: "navigate"` leads to, to show it as a link. `id` is the row, or the fields that name it, and `preferredId` is `def.preferredId`. In an action for one row, they take the place of `$1`.

`undefined` when there is no address: the action does something else, or the row has no id. Show a button then. Guide: [Actions That Are Links](/tables/action-links).

## Routes from your models

### `buildModelRoutes()` {#buildmodelroutes}

```typescript
function buildModelRoutes(
  models: readonly TAtscriptAnnotatedType[],
  opts?: { t?: UserTextT },
): TModelRoute[];

interface TModelRoute {
  model: TAtscriptAnnotatedType;
  /** `"api/orders"`, without a slash at the start or the end. */
  path: string;
  label: string;
  kind: "table" | "view";
  /** `@ui.nav.group`. */
  group?: string;
  /** `@ui.nav.order`. */
  order?: number;
  /** `@ui.nav.hidden`. The route is in the list: leave it out yourself. */
  hidden?: boolean;
}
```

A list of your tables and views for a menu, sorted by `order`. Types without `@db.table`, `@db.view` or `@db.view.for` are left out. `t` translates the label and the group of a type that your app imports: pass `useAsLocale().t`. Guide: [Routes and Menu from Your Models](/tables/model-routes).
