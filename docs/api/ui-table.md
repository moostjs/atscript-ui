---
description: The functions of @atscript/ui-table - filters and what a user types, Uniquery both ways, the query of a table, selection, columns, export and cell texts.
outline: [2, 3]
---

# @atscript/ui-table

The functions behind a table: filters, queries, selection, columns, export. They need neither Vue nor React, so they also work on a server and in tests. The components are in [`@atscript/vue-table`](/api/vue-table) and [`@atscript/react-table`](/api/react-table), which bring this package along.

Two parts have a page of their own: [Table State in the URL](/api/ui-table-url) and [Presets & Preferences](/api/ui-table-presets).

```bash
npm install @atscript/ui-table @atscript/ui @atscript/db-client
```

```ts
import { filtersToUniqueryFilter } from "@atscript/ui-table";

const filter = filtersToUniqueryFilter({
  status: [{ type: "eq", value: ["open"] }],
  total: [{ type: "gt", value: [100] }],
});
// { $and: [{ status: "open" }, { total: { $gt: 100 } }] }
```

Some parts have an address of their own, so that a server or a page loads them alone: `@atscript/ui-table/csv` with [`toCsv()` and `csvCell()`](#tocsv), `@atscript/ui-table/xlsx` with [`createXlsx()`](#createxlsx), and `@atscript/ui-table/typed-sheet` with [`typedSheet()`](#typedsheet). The first two load nothing else.

**Texts for people.** Functions that write words take a last parameter `t`, the [texts of a language](/api/ui-values#usertext). Without it, they use the language of the app.

## Filters {#filter-model}

### `FieldFilters` {#fieldfilters}

```typescript
/** The conditions of each column, by its path. */
type FieldFilters = Record<string, FilterCondition[]>;

interface FilterCondition {
  type: FilterConditionType;
  /** Most take one value, `"bw"` two, `"null"` and `"notNull"` none. */
  value: (string | number | boolean)[];
}

type FilterConditionType =
  | "eq"
  | "ne"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "contains"
  | "starts"
  | "ends"
  | "bw"
  | "null"
  | "notNull"
  | "regex";
```

A row has to match every column. Within one column, one of the conditions is enough, but every `"ne"` and `"notNull"` has to hold. Guide: [Filters](/tables/filtering#combination-rules).

### Read and change conditions {#condition-helpers}

```typescript
/** Whether a condition has a value. `false` and `0` count, `""` and `[]` do not. `"null"` needs none. */
function isFilled(condition: FilterCondition): boolean;
/** `true` for `"bw"`. */
function hasSecondValue(type: FilterConditionType): boolean;
/** A filled `"eq"`: what a list of values sets. */
function isSimpleEq(condition: FilterCondition): boolean;

/** The values that a list shows as picked: those of all filled `"eq"`. */
function pickedValues(
  column: Pick<ColumnDef, "options">,
  conditions: readonly FilterCondition[] | undefined,
): unknown[];
/** The other way: one `"eq"` for each value. */
function pickedConditions(values: readonly unknown[]): FilterCondition[];

/** How many columns have a filled condition. For a number on a button. */
function filledFilterCount(filters: FieldFilters): number;
/** Without the columns that have none. The same object if nothing goes. */
function compactFieldFilters(filters: FieldFilters): FieldFilters;

/** `"greater than"`; for a date `"after"`. */
function conditionLabel(type: FilterConditionType, kind?: ColumnFilterType, t?: UiT): string;
/** The text of a chip: `"Total greater than 5"`, `"Status: 2 conditions"`. */
function filterTokenLabel(
  path: string,
  conditions: FilterCondition[],
  columnLabel?: string,
  t?: UiT,
): string;

/** `"null"` and `"notNull"`. */
const NULL_OPS: ReadonlySet<FilterConditionType>;
```

A list of values keeps the other conditions of its column: put those that are not `isSimpleEq()` next to the picked ones.

### Conditions of a column {#conditions-per-type}

```typescript
/** Whether the column takes any filter. Ask this, not `column.filterable`. */
function isColumnFilterable(column: FilterableColumn): boolean;
/** The conditions it offers; `[]` for none. */
function columnFilterConditions(column: FilterableColumn): readonly FilterConditionType[];
/** The one an input starts with: `"contains"` for a text, else `"eq"`. */
function columnDefaultCondition(column: FilterableColumn): FilterConditionType;
/** Which kind of input it needs. */
function columnFilterKind(
  column: Pick<FilterableColumn, "type" | "valueKind"> & Partial<FilterableColumn>,
): ColumnFilterType;

/** `"datetime"`: a point in time, that people filter by day. */
type ColumnFilterType = "text" | "number" | "date" | "datetime" | "boolean" | "enum" | "ref";
type FilterableColumn = Pick<
  ColumnDef,
  "type" | "nullable" | "filterable" | "filterOps" | "valueKind" | "format"
>;
```

**`column.filterable` is not the whole answer.** It says whether the server compares the values of the column. A column stored as JSON has `false`, and can still be filtered by "is empty". `isColumnFilterable()` knows both.

| Kind of column                     | Conditions                                                         |
| ---------------------------------- | ------------------------------------------------------------------ |
| `"text"`, `"enum"`, `"ref"`        | `eq` `ne` `contains` `starts` `ends` `bw` `regex` `null` `notNull` |
| `"number"`, `"date"`, `"datetime"` | `eq` `ne` `gt` `gte` `lt` `lte` `bw` `null` `notNull`              |
| `"boolean"`                        | `eq` `ne` `null` `notNull`                                         |

- A column that is never empty has no `null` and `notNull`.
- A column that stores no text, such as a list of numbers with names, or an ObjectId, has none of the four for texts.
- What the server does not accept is left out, if its `/meta` says so. A date needs ranges (`$gte`, `$lt`); only a [column of days](/tables/date-filters#no-ranges) keeps `eq` and `ne` without them.

For a kind without a column: `conditionsForType()`, `defaultCondition()`, and `columnFilterType()`, which makes a kind from the `type` of a column.

```typescript
function conditionsForType(
  type: ColumnFilterType,
  nullable?: boolean,
  valueKind?: ColumnDef["valueKind"],
): readonly FilterConditionType[];
function defaultCondition(columnType: ColumnFilterType): FilterConditionType;
function columnFilterType(columnType: string): ColumnFilterType;
```

## What a user types {#filter-input-format}

### `parseColumnFilterInput()` {#parsecolumnfilterinput}

```typescript
function parseColumnFilterInput(
  text: string,
  column: Pick<FilterableColumn, "type" | "valueKind"> &
    Partial<FilterableColumn> &
    Partial<Pick<ColumnDef, "options">>,
): FilterCondition | undefined;
```

Makes a condition from the text of a filter input. `undefined` if the column cannot take it: then set no filter.

| Text                  | Condition                         |
| --------------------- | --------------------------------- |
| `tea`                 | contains, for a text; else equals |
| `!=tea`               | not equals                        |
| `>5` `>=5` `<5` `<=5` | compares, for numbers and dates   |
| `*tea*` `tea*` `*tea` | contains, starts with, ends with  |
| `1...5`               | between                           |
| `<empty>` `!<empty>`  | is empty, is not empty            |
| `/^a.*z/`             | matches the pattern               |

- With `options`, the label or the key of one, in any case, is its value: `Open` gives `"open"`. A part of a label is searched as text.
- Dates take days, months and [relative values](/tables/date-filters) such as `today-6`.
- An `integer` takes no fraction. A `decimal` and a `long` stay a text, so that no digit is lost.

Guide: [What a user can type](/tables/filtering#what-a-user-can-type).

```typescript
/** The same for a kind instead of a column. */
function parseFilterInput(
  text: string,
  columnType: ColumnFilterType,
  nullable?: boolean,
): FilterCondition | undefined;

/** A condition as such a text. */
function formatFilterCondition(condition: FilterCondition): string;

/** Writes a text so that a pattern takes it literally, and back. */
function escapeRegex(value: string): string;
function unescapeRegex(input: string): string;
```

### `splitFilterValues()` {#splitfiltervalues}

```typescript
function splitFilterValues(
  text: string,
  column: Pick<FilterableColumn, "type" | "valueKind"> & Partial<ColumnDef>,
  locale?: string,
): SplitFilterValues | undefined;

interface SplitFilterValues {
  /** The values of the column, each once, in the order of the text. */
  values: (string | number | boolean)[];
  /** The parts that are no value of the column, as they were written. */
  rest: string[];
  /** How many parts said a value again. */
  duplicates: number;
}
```

Takes a pasted text apart into values of a column. `undefined` if it is one value, or a condition such as `>5`: then leave it to the browser and to `parseColumnFilterInput()`.

| The text has                | It is split                                                                                                      |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| line breaks or tabs         | there: every cell of a spreadsheet is a value. Empty cells and the line break at the end count for nothing       |
| else semicolons             | there, in every column                                                                                           |
| else commas, or else spaces | there, but not in a text column. It has no `format`, no `options` and no value help, and `New York` is one value |

- A cell in quotes may have line breaks and tabs in it.
- Numbers are read as `locale` writes them, `1.234,50`, and with a point. The default is the language of the runtime.
- With `options`, a part is the label or the key of one. Codes of a value help are not looked up.

```typescript
splitFilterValues("101\n102\nabc\n", price); // values: [101, 102], rest: ["abc"]
splitFilterValues("A-1\tA-2\n", sku); // values: ["A-1", "A-2"]
splitFilterValues("New York", city); // undefined
```

`pickedConditions(values)` makes the filter of them. Guide: [Paste many values](/tables/filtering#paste-many-values).

## Filters and Uniquery {#filters-and-uniquery}

[Uniquery](https://db.atscript.dev/api/filters) is the form of a filter that the server takes.

### `filtersToUniqueryFilter()` {#filterstouniqueryfilter}

```typescript
function filtersToUniqueryFilter(
  fieldFilters: FieldFilters,
  opts?: FiltersToUniqueryOptions,
): FilterExpr | undefined;
```

`undefined` if no condition is filled. Several values that a field may equal become one list, `{ status: { $in: ["open", "paid"] } }`, and several that it may not a `$nin`. A server that takes none for a field says so in its `/meta`, and the column has it in `filterOps`:

```ts fragment
const takesList = (field: string, op: "$in" | "$nin") =>
  tableDef.columns.find((column) => column.path === field)?.filterOps?.includes(op) ?? true;
```

#### `FiltersToUniqueryOptions`

| Option      | Default                 | Meaning                                                                                                                                                           |
| ----------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `encode`    | values stay as they are | Writes the values as the columns store them, from [`createColumnValueEncoder()`](#createcolumnvalueencoder). **Needed for dates**, and for values from an address |
| `takesList` | every field takes one   | `(field, op) => boolean`, with `op` `"$in"` or `"$nin"`. `false`: the server takes no list for this field, and several values are sent one by one                 |
| `now`       | the clock               | The time in milliseconds that `today` is counted from                                                                                                             |

### `createColumnValueEncoder()` {#createcolumnvalueencoder}

```typescript
function createColumnValueEncoder(
  columns: readonly (Pick<ColumnDef, "path" | "type" | "valueKind" | "distinct"> &
    Partial<Pick<ColumnDef, "filterOps">>)[],
  opts?: TemporalOptions,
): ConditionEncoder;

/** `undefined`: the condition is written as usual. */
type ConditionEncoder = (
  field: string,
  cond: FilterCondition,
  now?: number,
) => FilterExpr | undefined;

interface TemporalOptions {
  /** `"Europe/Berlin"`. Default: that of the browser. */
  timeZone?: string;
  /** `1` is Monday, `7` Sunday. Default `1`. */
  weekStart?: number;
  /** "Now" in milliseconds. Default: the clock. */
  now?: number;
}
```

A filter keeps `"today-6"` or `"5"`, the database has milliseconds and numbers. This function turns the one into the other, for each [kind of column](/api/ui-tables#columnvaluekind):

| Column stores       | What is sent                                                                                                                  |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `timestamp`         | milliseconds. A day is a range: from its midnight in `timeZone` to the next                                                   |
| `isoDate`           | the same as ISO texts. A value picked from [the values in the column](/tables/filter-pickers#distinct-values) is sent exactly |
| `date`              | `"2026-10-05"`, as a range. For a server that [takes none](/tables/date-filters#no-ranges), the day itself                    |
| `number`, `integer` | a number                                                                                                                      |
| `decimal`, `long`   | a text with all digits                                                                                                        |
| `boolean`           | `true` or `false`                                                                                                             |
| anything else       | the value as it is                                                                                                            |

A text that is no such value is sent as it is, and the server answers with a `400`.

```ts
import { buildTableQuery, createColumnValueEncoder } from "@atscript/ui-table";
import type { TableDef } from "@atscript/ui";

function lastWeek(tableDef: TableDef) {
  return buildTableQuery({
    visibleColumnPaths: ["id", "createdAt"],
    sorters: [],
    filters: { createdAt: [{ type: "bw", value: ["today-6", "today"] }] },
    encodeCondition: createColumnValueEncoder(tableDef.columns, { timeZone: "Europe/Berlin" }),
  });
}
```

### `uniqueryFilterToFieldFilters()` {#uniqueryfiltertofieldfilters}

```typescript
function uniqueryFilterToFieldFilters(
  expr: FilterExpr | undefined,
  knownFields?: Iterable<string> | Set<string>,
  onUnsupportedFilter?: (issue: UnsupportedFilter) => void,
): FieldFilters;

interface UnsupportedFilter {
  reason: UnsupportedFilterReason;
  /** The part that was left out. */
  expr: FilterExpr;
  /** The columns in it. For a relation only its name. */
  fields: string[];
  /** For `"syntax"`: the part of the address as it is written. `expr` is then `{}`. */
  raw?: string;
}
```

The way back. Everything that `filtersToUniqueryFilter()` writes comes back the same. These are read exactly too:

| Uniquery                                           | Conditions               |
| -------------------------------------------------- | ------------------------ |
| `{ status: { $in: ["open", "paid"] } }`            | two `eq`                 |
| `{ status: { $nin: ["open", "paid"] } }`           | two `ne`                 |
| `{ $or: [{ n: 1 }, { n: { $gte: 5, $lte: 9 } }] }` | `eq` and `bw` of `n`     |
| `{ $not: { status: "open" } }`                     | `ne`                     |
| `{ name: { $regex: "/^acme/i" } }`                 | `starts`                 |
| `{ name: { $regex: "/^a.*z/i" } }`                 | `regex` with the pattern |

::: warning Some filters come back wider
Conditions of single columns cannot hold every filter. A part that does not fit is **left out as a whole**, so the result selects **more** rows than `expr`, never fewer. Give `onUnsupportedFilter`, or use [`decomposeUniqueryFilter()`](#decomposeuniqueryfilter) and keep the rest. Without the listener, the development build warns in the console.
:::

#### `UnsupportedFilterReason`

| Value           | Example                                           | Why                                                                            |
| --------------- | ------------------------------------------------- | ------------------------------------------------------------------------------ |
| `"cross-field"` | `{ $or: [{ status: "paid" }, { total: 5 }] }`     | It connects two columns                                                        |
| `"conjunction"` | `{ total: { $gt: 1, $lt: 5 } }`                   | Two limits have to hold for one column. The first stays, `total` above 1       |
| `"negation"`    | `{ $not: { total: { $gt: 5 } } }`                 | There is no opposite condition for it                                          |
| `"operator"`    | `{ tags: { $all: ["a"] } }`, `{ n: { $in: [] } }` | There is no condition for the operator                                         |
| `"relation"`    | `{ lines: { $some: { qty: 5 } } }`                | It asks for other rows                                                         |
| `"syntax"`      | `priority>>2`                                     | A part of an address that cannot be read. Only from [there](/api/ui-table-url) |

**With `knownFields`,** parts that name another field are left out without a report. `decomposeUniqueryFilter()` lists them in `unknown`.

### `decomposeUniqueryFilter()` {#decomposeuniqueryfilter}

```typescript
function decomposeUniqueryFilter(
  expr: FilterExpr | undefined,
  opts?: DecomposeUniqueryFilterOptions,
): DecomposedUniqueryFilter;

interface DecomposedUniqueryFilter {
  filters: FieldFilters;
  /** With `carry`: the parts that `filters` cannot hold. */
  residual: FilterExpr[];
  /** Left out and lost, because no condition can say it. */
  unsupported: UnsupportedFilter[];
  /** Left out, because it names a field that is not in `knownFields`. */
  unknown: UnknownFilter[];
}

interface UnknownFilter {
  expr: FilterExpr;
  /** Only the unknown ones. */
  fields: string[];
}
```

The same, with everything that did not fit. It never warns.

#### `DecomposeUniqueryFilterOptions`

| Option        | Default    | Meaning                                                                                                          |
| ------------- | ---------- | ---------------------------------------------------------------------------------------------------------------- |
| `knownFields` | all fields | The paths of the columns                                                                                         |
| `carry`       | `false`    | Keeps parts that do not fit in `residual`. `filters` and `residual` together then select the same rows as `expr` |

With `carry`, `{ total: { $gt: 1, $lt: 5 } }` goes to `residual` as a whole, so that no filter shows half of the range.

::: vue

```ts fragment
const { filters, residual } = decomposeUniqueryFilter(expr, {
  knownFields: state.allColumns.value.map((column) => column.path),
  carry: true,
});
state.filters.value = filters;
state.setResidualFilters(residual);
```

:::

::: react

```ts fragment
const { filters, residual } = decomposeUniqueryFilter(expr, {
  knownFields: table.getState().allColumns.map((column) => column.path),
  carry: true,
});
table.set({ filters, residualFilters: residual });
```

:::

Guide: [Conditions No Field Can Hold](/tables/custom-conditions).

### Filters as text {#formatfilterexpr}

```typescript
/** In words, for a chip: `(Total greater than 500 and Status equals Paid) or …`. */
function formatFilterExpr(
  expr: FilterExpr,
  labelOf?: (path: string) => string | undefined,
  /** The words for a value; `undefined` writes it as it is. */
  formatValue?: (path: string, value: unknown) => string | undefined,
  t?: UiT,
): string;

/** A key to compare two filters. Equal keys select the same rows; different ones may too. */
function filterExprKey(expr: FilterExpr): string;
```

## Dates in filters {#date-and-time-filters}

```typescript
/** Today, yesterday, the last 7 and 30 days, this and the last week and month, this year. */
function temporalShortcuts(t?: UiT): TemporalShortcut[];

interface TemporalShortcut {
  /** `"last-7-days"` */
  id: string;
  /** `"Last 7 days"` */
  label: string;
  /** Relative values, such as `today-6`: a saved filter stays right tomorrow. */
  conditions: FilterCondition[];
}

/** Whether a value can stand in a date filter: `"2026-10-05"`, `"2026-10"`, `"today-6"`, an ISO text, milliseconds. */
function isTemporalValue(v: unknown): boolean;
```

Guide: [Date Filters](/tables/date-filters).

::: warning Do not use `dateShortcuts()`
It is deprecated. `dateShortcuts()` and its type `DateShortcut` give fixed dates, which are wrong the next day in a saved filter, and know no time zone. Use `temporalShortcuts()`.
:::

## The query of a table {#query-builder}

### `buildTableQuery()` {#buildtablequery}

```typescript
function buildTableQuery(opts: BuildTableQueryOptions): Uniquery;
```

Makes the request of a table from its state, without the page. Use it to ask for the same rows elsewhere.

#### `BuildTableQueryOptions`

| Option               | Default               | Meaning                                                                                             |
| -------------------- | --------------------- | --------------------------------------------------------------------------------------------------- |
| `visibleColumnPaths` | required              | The columns to load. With `[]` the server sends all                                                 |
| `extraSelect`        | none                  | More fields to load, without a column                                                               |
| `filters`            | required              | The filters of the user                                                                             |
| `encodeCondition`    | none                  | From [`createColumnValueEncoder()`](#createcolumnvalueencoder), for `filters` and `residualFilters` |
| `takesList`          | every field takes one | As in [`filtersToUniqueryFilter()`](#filterstouniqueryfilter), for `filters`                        |
| `residualFilters`    | none                  | [Conditions over several columns](/tables/custom-conditions)                                        |
| `forceFilters`       | none                  | A filter that always holds. Its values are sent as they are                                         |
| `sorters`            | required              | The sorting of the user                                                                             |
| `forceSorters`       | none                  | Comes first. A sorting of the user by the same column is left out                                   |
| `ignoreSorters`      | `false`               | Leaves out `sorters`, so that the best matches of a search come first                               |
| `search`             | none                  | What the user searches for                                                                          |
| `searchIndex`        | none                  | The search index, if the table has [several](https://db.atscript.dev/search/#target-an-index)       |
| `includeActions`     | `false`               | Asks which [actions](/tables/actions) each row allows                                               |

`mergeSorters(forceSorters, userSorters)` puts two sortings together in the same way:

```typescript
function mergeSorters(forceSorters: SortControl[], userSorters: SortControl[]): SortControl[];
```

For two filters there is [`mergeFilters()`](/api/ui#mergefilters) of `@atscript/ui`, which this package exports too.

## Selection {#selection}

```typescript
type SelectionMode = "none" | "single" | "multi";

/** The selection after a click on a row. Always a new list, except with `"none"`. */
function togglePk(
  selection: readonly unknown[],
  pk: unknown,
  mode: SelectionMode,
  /** What to compare by, for values that are objects. */
  keyOf?: (value: unknown) => unknown,
): unknown[];

/** Without the values that are not in `presentPks`. */
function trimSelection(selection: readonly unknown[], presentPks: ReadonlySet<unknown>): unknown[];

function rowsToPks(
  rows: readonly Record<string, unknown>[],
  rowValueFn: (row: Record<string, unknown>) => unknown,
): unknown[];

/** What a query selects, without sorting, columns and page. For all matching rows. */
function selectionQueryOf(query: Uniquery): SelectionQuery;
/** The same text for the same selection of rows, to notice a change. */
function selectionSignature(query: SelectionQuery): string;

interface SelectionQuery {
  filter?: FilterExpr;
  search?: string;
  index?: string;
}
```

Guides: [Select Rows](/tables/selection), [Select All Matching Rows](/tables/select-all-matching).

## Columns {#column-widths}

```typescript
type ColumnWidthsMap = Record<string, ColumnWidthEntry>;
interface ColumnWidthEntry {
  /** The width now: `"15.4em"`, or `"200px"` after a change by the user. */
  w: string;
  /** The width without a change by the user. */
  d: string;
}

/** `@ui.table.width`, else a width for the type, the length and the label: 4.9em to 24.6em. */
function computeDefaultColumnWidth(col: ColumnDef): string;
/** 24.6: a longer text gets no wider column by itself. */
const MAX_DEFAULT_COLUMN_WIDTH_EM: number;
/** Adds new columns, and keeps what the user has resized. */
function reconcileColumnWidthDefaults(
  allColumns: ColumnDef[],
  current: ColumnWidthsMap,
): ColumnWidthsMap;

/** Moves a column before or after another one. Changes nothing if one is missing. */
function reorderColumnNames(
  names: string[],
  fromPath: string,
  toPath: string,
  position: ColumnReorderPosition,
): string[];
type ColumnReorderPosition = "before" | "after";
```

### `DisplayColumnDef` {#display-columns}

A column that the server does not have. Tables take a list of them in the option `displayColumns`; `mergeDisplayColumns()` puts them between the others. Guide: [Extra Columns](/tables/display-columns).

| Option      | Default           | Meaning                                                                       |
| ----------- | ----------------- | ----------------------------------------------------------------------------- |
| `key`       | required          | The path of the column. Not the name of a field                               |
| `label`     | required          | The text of the header                                                        |
| `width`     | by type and label | `"120px"`                                                                     |
| `order`     | at the end        | The place among the columns, compared with their `@ui.table.order`            |
| `sortable`  | `false`           | `"local"` sorts the loaded rows in the browser. Not in an `<AsWindowTable>`   |
| `sortValue` | `row[key]`        | A function that returns the value of a row to sort by                         |
| `component` | none              | A name in the `components` of the table, for the [cell](/tables/custom-cells) |
| `type`      | `"text"`          | The type of the cell                                                          |

```typescript
function mergeDisplayColumns(base: ColumnDef[], display: readonly DisplayColumnDef[]): ColumnDef[];
```

## Export {#export}

For a file of your own, or on a server. In the browser, a table has it ready: `useTableExport()` for [Vue](/api/vue-table-state#usetableexport) and [React](/api/react-table-state#usetableexport). Guide: [Export](/tables/export).

### `toCsv()` {#tocsv}

```typescript
function toCsv(
  header: readonly string[],
  rows: readonly (readonly ExportScalar[])[],
  opts?: CsvOptions,
): string;
/** One value, with the quotes it needs. */
function csvCell(value: ExportScalar | undefined, opts?: CsvOptions): string;

type ExportScalar = string | number | boolean | null;
```

#### `CsvOptions`

| Option           | Default | Meaning                                                                                                                                                                          |
| ---------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bom`            | `false` | Marks the file as UTF-8. Excel needs it                                                                                                                                          |
| `escapeFormulas` | `true`  | Puts a `'` before a text that a spreadsheet would run as a formula: `=1+1`. Numbers stay, also `"-12.50"`. **Set `false` only for a file that no person opens in a spreadsheet** |
| `delimiter`      | `","`   | `";"` for Excel in many European languages                                                                                                                                       |

### `createXlsx()` {#createxlsx}

```typescript
// import { createXlsx } from "@atscript/ui-table/xlsx";
function createXlsx(options?: XlsxOptions): XlsxBook;

interface XlsxOptions {
  /** For each `Date`: Excel has no time zones. Default: that of the computer. */
  timeZone?: string;
}

interface XlsxBook {
  /** The sheets stand in the file in this order. Any of them takes rows at any time. */
  sheet: (name: string, columns: readonly XlsxColumn[], options?: XlsxSheetOptions) => XlsxSheet;
  /** Texts longer than a cell can hold: they end with "…". */
  readonly cutTexts: number;
  finish: () => Promise<Blob>;
}

interface XlsxColumn {
  label: string;
  /** In characters. */
  width?: number;
}

interface XlsxSheetOptions {
  /** The header has filter buttons. Default `true`. */
  filter?: boolean;
  /** The largest `level` of the rows to come. */
  levels?: number;
}

interface XlsxSheet {
  /** Excel does not take every name, nor one twice. */
  readonly name: string;
  readonly rowCount: number;
  add: (rows: readonly (readonly XlsxCell[])[], style?: XlsxRowStyle) => Promise<void>;
  /** The filter buttons leave the rows from here on alone. */
  endData: () => void;
}

interface XlsxRowStyle {
  bold?: boolean;
  /** How deep the rows stand in the groups above them, up to 7: Excel can fold them. */
  level?: number;
}
```

Writes an Excel file, in a browser or in Node.js. Wait for each `add`: the rows are packed as they come, and only the packed part is kept. The same rows give the same file. `XLSX_MAX_ROWS` is how many rows a sheet holds, its header among them, and `XLSX_TYPE` the content type of the file.

```typescript
type XlsxValue = string | number | boolean | Date | null | undefined;
type XlsxCell = XlsxValue | { value: XlsxValue; format?: XlsxFormat };

interface XlsxFormat {
  /** An ISO 4217 code: `EUR 1,234.50`. */
  currency?: string;
  /** `12 kg` */
  unit?: string;
  /** After the decimal point. */
  digits?: number;
  /** A date: the day alone, or with its time. */
  date?: "day" | "time";
}
```

- A text is always a text, also `"007"` and `"=1+1"`. With a `format` it can be a number, `{ value: "12.50", format: { digits: 2 } }`, or a date, `{ value: "2026-10-05", format: { date: "day" } }`.
- A number with more than 15 digits and a date before March 1900 are written as texts, as Excel has none of them.
- More than 1,048,576 rows or 16,384 columns in a sheet throw an error, and so does a file over 4 GB.

### `typedSheet()` {#typedsheet}

```typescript
// import { typedSheet } from "@atscript/ui-table/typed-sheet";
function typedSheet(
  type: TableDef["type"],
  paths: readonly string[],
  options?: TypedSheetOptions,
): TypedSheet;

/** `values` as in the export of a table: `{ customerId: ["raw", "label"] }`. */
interface TypedSheetOptions extends CellTextOptions {
  values?: ExportValues;
}
/** As a cell of a table shows it, the text of a code alone, or as it is stored. */
type ExportValue = "cell" | "label" | "raw";
/** Two for one path make two columns. */
type ExportValues =
  | ExportValue
  | Readonly<Record<string, ExportValue | readonly ExportValue[] | undefined>>;

interface TypedSheet {
  columns: XlsxColumn[];
  row: (row: object) => XlsxCell[];
}
```

The columns and cells of `createXlsx()` from a type, for [a file on a server](/tables/export-server#excel). `paths` are those of [`formatFieldValue()`](#formatfieldvalue): they lead into objects and, by an index, into lists. An amount whose currency is in another field has a column with that currency beside it, unless `paths` has it. It throws when the type has no field at a path.

### `collectExportRows()` {#collectexportrows}

```typescript
function collectExportRows<T = Record<string, unknown>>(
  opts: CollectExportRowsOptions<T>,
): Promise<{ rows: T[]; total?: number }>;

interface CollectExportRowsOptions<T = Record<string, unknown>> {
  query: Uniquery;
  fetchPage: ExportPageFetcher;
  /** Default `1000`. */
  pageSize?: number;
  /** Requests at the same time, after the first one. Default `3`. */
  concurrency?: number;
  /** Stops after so many rows. */
  maxRows?: number;
  signal?: AbortSignal;
  onProgress?: (done: number, total?: number) => void;
  /** Turns each row into what you keep of it. */
  mapRow?: (row: Record<string, unknown>) => T;
  /** Takes each page, in order. The result has no `rows` then, and the next pages wait for it. */
  onRows?: (rows: T[]) => void | Promise<void>;
  /** The fields that name a row, for an endpoint that gives fewer rows at once than asked for. */
  primaryKeys?: readonly string[];
}

/** `page` counts from 1. */
type ExportPageFetcher = (
  query: Uniquery,
  page: number,
  size: number,
  options?: { signal: AbortSignal },
) => Promise<ExportPage>;
interface ExportPage {
  data: Record<string, unknown>[];
  /** How many rows there are in all. */
  count?: number;
  /** The page size used, if it is smaller than asked for. */
  itemsPerPage?: number;
}
```

Loads all rows of a query. The first page brings the `count`; then several are loaded at the same time, and the rows keep their order. Without a `count`, one page follows the other until one is short. When `signal` is aborted, it throws an `ExportAbortError` at once, whose `name` is `"AbortError"`. Pass the `options` of `fetchPage` on to your request: an abort, or another page that fails, cancels it too.

::: warning Give the query a clear order
Rows with equal values may change places between two pages: then one is twice in the file, and another is missing. `withStableOrder()` adds the primary key to the sorting:

```typescript
function withStableOrder(query: Uniquery, primaryKeys: readonly string[]): Uniquery;
```

:::

```ts
import { Client } from "@atscript/db-client";
import { collectExportRows, toCsv, withStableOrder } from "@atscript/ui-table";

const client = new Client("/api/orders");
const { rows } = await collectExportRows({
  query: withStableOrder({ filter: { status: "open" }, controls: { $sort: { due: 1 } } }, ["id"]),
  fetchPage: (query, page, size, options) => client.pages(query, page, size, options),
  mapRow: (row) => [String(row.id), String(row.total)],
});
const csv = toCsv(["No.", "Total"], rows, { bom: true });
```

### `resolveExportValue()` {#resolveexportvalue}

```typescript
function resolveExportValue(
  column: ColumnDef,
  row: Record<string, unknown>,
  opts?: CellTextOptions,
): ExportScalar;
```

The value of a cell for a file: words where the cell shows words, as a label or `Yes`. Numbers and decimals stay plain, a moment becomes `2026-10-05 12:30` in the `timeZone` of `opts` and a day `2026-10-05`, a list its items with commas, another object JSON. With the `textOptions` of a table, the file reads like the screen.

## Cell texts {#cell-text}

```typescript
/** The text of a cell: `"€1,234.50"`, `"Oct 05, 2026"`, `"Acme (3)"`. */
function formatCellText(
  column: ColumnDef,
  row: Record<string, unknown>,
  opts?: CellTextOptions,
): string;

/** The texts of the items of a list. `undefined` if it is empty, or has objects in it. */
function formatCellItems(
  column: ColumnDef,
  row: Record<string, unknown>,
  opts?: CellTextOptions,
): string[] | undefined;

/** The value at a path such as `"shipTo.city"`. */
function getCellValue(row: Record<string, unknown>, path: string): unknown;

/** The value as a `Date`; `undefined` if it is empty, `0` or no date. */
function cellDate(value: unknown): Date | undefined;
```

`cellDate()` reads `"2026-10-05"` as midnight in UTC. Write such a date in UTC, or it is the day before in America: [`toDate()`](/api/ui-values#todate) tells you which one it is.

#### `CellTextOptions` {#celltextoptions}

A table has them ready, in `textOptions` of its state.

| Option      | Default                 | Meaning                                                                                                       |
| ----------- | ----------------------- | ------------------------------------------------------------------------------------------------------------- |
| `locale`    | that of the browser     | `"de-DE"`, for numbers and dates                                                                              |
| `timeZone`  | that of the browser     | `"Europe/Berlin"`                                                                                             |
| `t`         | the language of the app | The texts for Yes and No                                                                                      |
| `valueText` | none                    | `(column, value) => ValueText \| undefined`: the text for a code, from [its dictionary](/tables/value-labels) |

### `formatFieldValue()` {#formatfieldvalue}

```typescript
function formatFieldValue(
  type: TAtscriptAnnotatedType,
  path: string,
  row: object,
  options?: CellTextOptions,
): string;
```

The text that a table shows for a field, without a table, a column or a request: `formatFieldValue(Invoice, "amount", row, { locale: "nl-NL" })` is `"€ 1.234,56"`. It works on a server. `type` is the type that you import from the `.as` file, `row` the whole row. Guide: [The same text in a mail](/tables/cells#without-a-table).

- `path` can lead into objects, related rows and lists: `"address.city"`, `"lines.0.amount"`, `"tags.0"`.
- `t` words the labels of the type too. A type that [a server has translated](/api/ui-values#deserializeservedtype) keeps its labels.
- It throws for a path that the type does not have. A missing value is `""`.

### `recordFacts()` {#recordfacts}

```typescript
function recordFacts(
  type: TAtscriptAnnotatedType,
  paths: readonly string[],
  row: object | null | undefined,
  options?: CellTextOptions,
): Fact[];

interface Fact {
  path: string;
  label: string;
  /** `""` for an empty value, `undefined` without a `row`. */
  text: string | undefined;
  /** A number or an amount: `<AsFacts>` gives it the font of numbers. */
  isNumber?: true;
}

/** The fields with `@ui.dict.attr`. */
function markedFacts(type: TAtscriptAnnotatedType): string[];
/** `paths`, and the fields that their texts need, such as a currency. */
function factFields(type: TAtscriptAnnotatedType, paths: readonly string[]): string[];
```

Some fields of one record with their labels, each written as [`formatFieldValue()`](#formatfieldvalue) does: what [`<AsFacts>`](/tables/quick-view#as-facts) shows. A path that the type does not have is left out. To read only what they need, pass `factFields()` as `$select`.

## Groups and totals {#groups}

The functions behind a [table with totals](/tables/totals). In a page, `useTableTotals()` and `useTableGroups()` do all of it: for [Vue](/api/vue-table-state#totals) and [React](/api/react-table-state#totals).

### `TableGrouping` {#tablegrouping}

```typescript
interface TableGrouping {
  /** The levels, from the outside to the inside. */
  by: GroupingField[];
  totals: GroupingTotal[];
  /** Missing: by the value of the group, ascending. */
  sort?: GroupingSort;
}
interface GroupingField {
  field: string;
  /** For a timestamp. */
  period?: PeriodUnit;
}
/** The number of rows is `{ fn: "count", field: "*" }`, the constant `ROW_COUNT`. */
interface GroupingTotal {
  fn: TotalFn;
  field: string;
}
interface GroupingSort {
  /** Missing: by the value of the group. */
  total?: GroupingTotal;
  direction: "asc" | "desc";
}

/** What you write: a name alone is enough for a level, and what is missing comes from the columns. */
interface TableGroupingInput {
  by?: readonly (string | GroupingField)[];
  totals?: readonly GroupingTotal[];
  sort?: GroupingSort;
}
```

`TotalFn` and `PeriodUnit` are in [`@atscript/ui`](/api/ui-tables#tabletotalssupport).

### `TableCharts` {#tablecharts}

```typescript
/** What the user has chosen in charts, by the `name` of the chart. */
type TableCharts = Readonly<Record<string, ChartPick>>;
/** What is missing is as at the start of the chart. */
interface ChartPick {
  /** `"country"`, `"soldAt:quarter"` */
  by?: string;
  /** `"sum(revenue)"` */
  total?: string;
}
```

Guide: [Keep the choice](/tables/charts#name).

### `resolveGrouping()` {#resolvegrouping}

```typescript
/** Fills in what is missing, and takes out what this table does not have. */
function resolveGrouping(
  input: TableGroupingInput,
  source: GroupingSource,
): { grouping: TableGrouping; dropped: DroppedGrouping | null };

/** A `TableDef` fits. */
type GroupingSource = Pick<TableDef, "columns" | "totals">;
interface DroppedGrouping {
  by: GroupingField[];
  totals: GroupingTotal[];
  sort?: GroupingSort;
}

function sameGrouping(a: TableGrouping, b: TableGrouping): boolean;

/** The columns to group by, and those with a total. */
function groupingDimensions(source: GroupingSource): ColumnDef[];
function groupingMeasures(source: GroupingSource): ColumnDef[];
/** The functions for one column. None if its currency or unit is no dimension. */
function totalFnsOf(column: ColumnDef, source: GroupingSource): TotalFn[];
/** The totals of a table that names none. */
function defaultTotals(source: GroupingSource): GroupingTotal[];
function defaultPeriod(column: ColumnDef): PeriodUnit | undefined;
/** The fields with the currency and the unit of a column. */
function measureRefs(column: ColumnDef): string[];
/** `"sum(revenue)"` */
function totalKey(total: GroupingTotal): string;
```

### `loadTotals()` {#loadtotals}

```typescript
function loadTotals(
  source: TotalsSource,
  input: TotalsInput,
  run: (query: AggregateQuery) => Promise<readonly Record<string, unknown>[]>,
): Promise<TotalsPage>;

/** A `TableDef` fits. */
type TotalsSource = Pick<TableDef, "columns" | "flatMap">;

interface TotalsPlace {
  /** Which rows: filter, search and search index. */
  scope: SelectionQuery;
  /** The groups around this level. */
  parent?: readonly GroupStep[];
  /** `settled` of the page with the totals over all rows. */
  settled?: readonly string[];
}
interface TotalsInput extends TotalsPlace {
  totals: readonly GroupingTotal[];
  /** Without it, one result for all rows. */
  by?: GroupingField;
  sort?: GroupingSort;
  limit?: number;
  skip?: number;
  clock?: PeriodClock;
}
interface TotalsPage {
  groups: TotalsGroup[];
  /** There are more groups. */
  more: boolean;
  /** The currency and unit fields with one value in all rows. */
  settled?: string[];
  /** The `settled` you gave is out of date, and this page was loaded without it. Leave it out for the other pages of this level. */
  isUnsettled?: boolean;
}
interface TotalsGroup {
  path: GroupStep[];
  /** By `totalKey()`: one entry, or one for each currency or unit. */
  totals: Record<string, TotalEntry[]>;
}
interface TotalEntry {
  value: unknown;
  /** `{ currency: "EUR" }` */
  refs?: Record<string, unknown>;
}
```

Loads one level of groups. `run` sends a query: `(query) => client.aggregate(query)` with the [client](https://db.atscript.dev/http/client) of Atscript DB. One level can be several queries, because each currency needs its own total.

```typescript
/** Why these groups cannot be sorted by a total. `undefined` when they can. */
function totalSortIssue(
  source: TotalsSource,
  total: GroupingTotal,
  place: TotalsPlace,
): TotalSortIssue | undefined;
type TotalSortIssue = "currencies" | "units";
```

### `groupFilter()`, `groupText()`, `totalText()` {#groupfilter}

```typescript
/** A group of one level and its value: `null` without one, `"2026-03-01"` for a month. */
interface GroupStep extends GroupingField {
  value: unknown;
}
/** `timeZone`, and `weekStart` from `1` (Monday) to `7`. */
type PeriodClock = Pick<TemporalOptions, "timeZone" | "weekStart">;

/** The filter for the rows of a group. `path` has the groups around it, and itself. */
function groupFilter(path: readonly GroupStep[], clock?: PeriodClock): FilterExpr | undefined;
/** One text for a path, as a key. */
function groupKey(path: readonly GroupStep[]): string;
/** `"March 2026"`, `"Web shop"`, `"empty"` */
function groupText(step: GroupStep, column: ColumnDef | undefined, opts?: CellTextOptions): string;
/** `"€1,234.50"`. `column` is that of the total, `undefined` for the number of rows. */
function totalText(
  total: GroupingTotal,
  column: ColumnDef | undefined,
  entry: TotalEntry,
  opts?: CellTextOptions,
): string;
```

### `chartScale()`, `tickText()`, `periodSeries()` {#chartscale}

```typescript
/** An axis with zero in it, for a chart. Places and lengths are in percent. */
function chartScale(values: readonly (number | null)[], options?: ChartScaleOptions): ChartScale;

interface ChartScaleOptions {
  /** The axis ends at the farthest values, not at round ones. There are no ticks then. */
  isExact?: boolean;
  /** No ticks between two whole numbers. */
  isWhole?: boolean;
}
interface ChartScale {
  /** Round numbers at equal distances, zero among them. */
  ticks: number[];
  /** The place of zero. */
  zero: number;
  placeOf: (value: number) => number;
  /** Where the bar of a value begins, at its smaller end, and how long it is. */
  barOf: (value: number | null) => { start: number; share: number };
}

/** A short text for a tick: `"€1.2M"`, `"1.2K kg"`. */
function tickText(value: number, measure: TotalMeasure, locale?: string): string;
interface TotalMeasure {
  currency?: string;
  unit?: string;
  /** The digits of an amount that is stored in cents. */
  minorDigits?: number;
  isWhole?: boolean;
}

/** All periods from the first to the last one, such as `"2026-01-01"` to `"2026-12-01"`. `undefined`: more than `max`. */
function periodSeries(
  first: string,
  last: string,
  unit: PeriodUnit,
  clock: PeriodClock,
  max: number,
): string[] | undefined;
```

The axis of our [charts](/tables/charts), for a chart outside of a table. Inside of one, `useTableChart()` for [Vue](/api/vue-table-state#usetablechart) and [React](/api/react-table-state#usetablechart) has all of it done.

### `chartLine()`, `chartSlices()`, `chartTrend()` {#chartline}

```typescript
/** The points of a chart as a line. */
function chartLine(points: readonly ChartShapePoint[]): ChartLine;
interface ChartLine {
  /** For one `<path>`: all pieces of two points and more. Empty for none. */
  path: string;
  /** From one gap to the next. */
  pieces: ChartNode[][];
  /** Every point with a value. `isSingle`: it stands between two gaps, and no line shows it. */
  dots: (ChartNode & { isSingle: boolean })[];
  /** Up to 24 points: there is room for all dots. */
  hasAllDots: boolean;
}
interface ChartNode {
  /** Of the point. */
  key: string;
  x: number;
  y: number;
}

/** The slices of a pie, or of a ring. */
function chartSlices(
  points: readonly { key: string; part: number | null }[],
  /** `0.6`: 60% of the radius. */
  hole?: number,
  /** The room between two slices. The radius is 50, so `1.2` is a thin line. */
  gap?: number,
): ChartSlice[];
interface ChartSlice {
  /** Of the point. */
  key: string;
  /** Degrees, clockwise from the top. */
  from: number;
  to: number;
  path: string;
}

/** The straight line nearest to the points. `undefined` when fewer than three count. */
function chartTrend<T extends ChartShapePoint>(
  points: readonly T[],
  /** The line goes over this point, but it does not count. */
  isLeftOut?: (point: T) => boolean,
): ChartTrendLine | undefined;
interface ChartTrendLine {
  from: { x: number; y: number };
  to: { x: number; y: number };
  /** The change from one point to the next. */
  perStep: number;
}

/** What they read of a `ChartPoint`. */
interface ChartShapePoint {
  key: string;
  size: number | null;
  /** Of its bar, as `barOf()` of the scale gives them. */
  start: number;
  share: number;
  isEmptyGroup?: boolean;
  /** Neither this nor an empty one is a step of a line. */
  isNoPeriod?: boolean;
}
```

All places are in percent, with `y` from the top, so they fit an SVG with `viewBox="0 0 100 100"`. A point whose `part` is `0` or `null` has no slice. `@atscript/vue-table` and `@atscript/react-table` export the three and their types too. Guide: [The shapes of a line and a ring](/tables/own-charts#shapes).

### `sparkLine()` {#sparkline}

```typescript
/** A small line without an axis, down to zero. `undefined` for fewer than two values. */
function sparkLine(values: readonly (number | null)[]): SparkLine | undefined;
interface SparkLine {
  path: string;
  /** Between the line and zero, to fill. */
  area: string;
  /** Where each value is, in percent; `null` for a missing one. */
  places: ({ x: number; y: number } | null)[];
}
```

The line in a [KPI tile](/tables/kpis), for `viewBox="0 0 100 100"` too. In a page, [`useTableKpis()`](/tables/kpis#own) gives it with its months. `PeriodCompare` is the type of its option `compare`: `"year"`, `"before"` or `false`.

What the address says about the groups is in [Table State in the URL](/api/ui-table-url#readgroupingurl).

## Small functions {#utilities}

```typescript
/** Sorts rows in the browser. `exactFields`: columns whose texts are numbers, such as a `decimal`. */
function sortRowsLocally<T extends Record<string, unknown>>(
  rows: T[],
  sorters: readonly SortControl[],
  getValue?: (row: T, field: string) => unknown,
  exactFields?: ReadonlySet<string>,
): T[];

/** Waits until there was no call for `ms` milliseconds. */
function debounce<T extends (...args: unknown[]) => void>(
  fn: T,
  ms: number,
): T & { cancel(): void };

/** The same items in the same order. */
function arraysEqual<T>(a: readonly T[], b: readonly T[]): boolean;
/** The same items in any order. */
function sameColumnSet<T>(a: readonly T[], b: readonly T[]): boolean;
function setsEqual<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): boolean;
function sortersEqual(a: SortControl[], b: SortControl[]): boolean;
```

`DEV` is `true` in a development build, as in [`@atscript/ui`](/api/ui).

## For adapters {#state-contracts}

Exported for the packages for Vue and React, and for an adapter of your own. An app does not need them.

| Export                                                                                                                                 | What it does                                                                                                                                        |
| -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TableStateData`, `TableStateMethods`, `QueryOptions`, `ConfigTab`                                                                     | the types of the state of a table and of its functions. The pages for [Vue](/api/vue-table-state) and [React](/api/react-table-state) describe them |
| `TTableActionInfo`, `RowActionsConfig`, `LocalRowAction`, `ConfirmScope`, `REMOVE_PROCESSOR`                                           | the types of actions: see [`<AsTableRoot>`](/api/vue-table#rowactionsconfig)                                                                        |
| `compileRowActionsConfig`, `RowActionsPolicy`, `localActionOf`                                                                         | applies the option `rowActions` to the actions of a table                                                                                           |
| `ActionBuckets`, `ActionGate`, `ActionVerdict`, `applyGate`, `applyRowsGate`, `rowActionGate`, `isActionDisabled`                      | which actions rows allow, and why not                                                                                                               |
| `queryTargetGate`, `QUERY_TARGET_UNSUPPORTED_REASON`                                                                                   | the same for all matching rows                                                                                                                      |
| `identifierFieldsOf`, `extractIdentifier`, `actionIdentifiers`, `excludeIdentifiers`, `pkForLevel`, `idsForAction`                     | the ids that an action sends                                                                                                                        |
| `intentToScope`, `ariaLabelFor`, `ariaDisabled`, `isLinkTrigger`, `triggerBindings`, `substitute`, `rowsLabel`                         | the color, the texts and the attributes of the button of an action                                                                                  |
| `isPlainLeftClick`, `isModClick`, `createMenuItemGestures`, `MenuItemGesturesOptions`                                                  | clicks on an entry of a menu that is a link                                                                                                         |
| `columnFilter`, `ColumnFilter`, `ValueEncoding`, `isTemporalKind`                                                                      | everything about the filter of a column at once                                                                                                     |
| `temporalKind`, `temporalInputValue`                                                                                                   | what kind of date a value is, and its text for an input of the browser                                                                              |
| `formatColumnCondition`, `formatColumnValue`, `FormatColumnConditionOptions`                                                           | a condition and its value in the words of the column                                                                                                |
| `ComparedPeriods`, `NoPeriodBefore`                                                                                                    | the period of a KPI tile, the one before, and why there is none                                                                                     |
| `filterExprFields`, `normalizeResidualFilters`                                                                                         | the fields in a filter; a list of conditions in one order, without double ones                                                                      |
| `createCellTexts`, `CellTexts`, `cellCodes`                                                                                            | `cellText` and `cellItems` of a table; the codes of a column whose texts have to be loaded                                                          |
| `planFetch`, `PlanFetchArgs`, `FetchPlan`, `FetchPlanMode`                                                                             | which rows a table with all rows loads next                                                                                                         |
| `pageAlignedBlocksFor`, `PageAlignedBlock`, `blockStartFor`, `clampTopIndex`, `walkForwardAbsorb`, `walkBackwardAbsorb`, `MergeResult` | the blocks of rows of such a table                                                                                                                  |
| `planVirtualRows`, `VirtualRows`, `VirtualRowsOptions`, `VirtualRowItem`, `DEFAULT_ROW_HEIGHT_PX`                                      | which rows are drawn while the user scrolls                                                                                                         |
| `DEFAULT_EXPORT_PAGE_SIZE`                                                                                                             | the default of `pageSize`: 1000                                                                                                                     |
| `DEFAULT_EXPORT_CONCURRENCY`                                                                                                           | the default of `concurrency`: 3                                                                                                                     |
| `getColumnWidth`                                                                                                                       | a width in `em` by the type of a column. A table does not use it: its widths are in `columnWidths`                                                  |
| `cellAsString`, `errorMessage`, `tabOfKey`, `textAround`, `weekStartOf`                                                                | small helpers of the components                                                                                                                     |
