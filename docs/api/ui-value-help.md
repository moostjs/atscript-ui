---
description: The functions of @atscript/ui for references and dictionaries - read and search the table behind a field, fill a dropdown, show the text of a code, and offer the values of a column.
package: "@atscript/ui"
outline: [2, 3]
---

# Value Help

These functions of [`@atscript/ui`](/api/ui) read the **dictionary** of a field: the table that its value is picked from, such as the customers behind `customerId`. The built-in fields, filters and cells use them. You need them for a picker, a dropdown or a cell of your own. How a field gets a dictionary is in [Pick a Record](/forms/references). It can also be [a list in the code of your server](https://db.atscript.dev/http/dictionaries).

```ts
import { fieldOf, type FormDef, valueHelpRowText, valueHelpSource } from "@atscript/ui";

export async function findCustomers(def: FormDef, text: string) {
  const source = valueHelpSource(fieldOf(def, "customerId").valueHelpInfo!);
  const [dictionary, { items }] = await Promise.all([source.resolve(), source.search({ text })]);
  return items.map((row) => ({ id: row.id, ...valueHelpRowText(dictionary, row) }));
}
```

They read in the browser, with the rights of the user. A page that is rendered on a server shows codes without texts.

## The dictionary of a field

### `ValueHelpInfo` {#valuehelpinfo}

```typescript
interface ValueHelpInfo {
  /** The address of the dictionary. */
  url: string;
  /** The field of the dictionary that a pick stores. */
  targetField: string;
  /** The condition in `@ui.valueHelp`, as far as it compares with fixed values. */
  filter?: FilterExpr;
  /** Fields that this condition sets to one value: a picker needs no column for them. */
  pinned?: string[];
  /** Comparisons with other fields of the form: `target` has to equal the value of `local`. */
  hostFilter?: { target: string; local: string }[];
  /** `@ui.valueHelp.fill`: a pick writes the `target` of the row into the field `local`. */
  fill?: { local: string; target: string }[];
  /** `@ui.valueHelp.column`: the columns of a picker, in their order. */
  columns?: string[];
  /** `@ui.valueHelp.label`: the text for this field. */
  label?: { field: string; arrangement?: ValueLabelArrangement };
}
```

You find it ready at a field of a form and at a column of a table, as `valueHelpInfo`. In a form, `fill` has only the fields that this form can write.

### `extractValueHelp()` {#extractvaluehelp}

```typescript
function extractValueHelp(prop: TAtscriptAnnotatedType): ValueHelpInfo | undefined;
```

Reads the dictionary from the annotations of a type. `@ui.valueHelp` wins over `@db.rel.FK`. A field that refers to a reference, `customerId: Order.customerId`, has the same dictionary. `undefined` when there is none, or when the other table has no `@db.http.path`.

### `valueHelpKey()` {#valuehelpkey}

```typescript
function valueHelpKey(info: Pick<ValueHelpInfo, "url" | "targetField">): string;
```

One text for a dictionary and its stored field, to keep something for each of them in a `Map` or a `Set`.

## Read a dictionary

### `valueHelpSource()` {#valuehelpsource}

```typescript
function valueHelpSource(info: ValueHelpInfo, options?: ValueHelpSourceOptions): ValueHelpSource;

interface ValueHelpSource {
  /** Keep it with `retainMetaEntry()` as long as your component is on the page. */
  readonly entry: MetaCacheEntry;
  /** What the dictionary has. Rejects when the user may not read it. */
  readonly resolve: () => Promise<ResolvedValueHelp>;
  readonly search: (opts?: Omit<ValueHelpSearchOptions, "info">) => Promise<ValueHelpResult>;
  /** A page of the dictionary, for the `queryFn` of a table. */
  readonly pages: (query: Uniquery, page: number, size: number) => Promise<PageResult>;
  /** The one record of a code: its key and `fields`. `null` when there is none, or more than one. */
  readonly record: (
    value: unknown,
    fields?: readonly string[],
  ) => Promise<Record<string, unknown> | null>;
}

interface ValueHelpResult {
  items: Record<string, unknown>[];
}
```

The way to read a dictionary. The rows that it reads also give the [texts](#valuehelptext) of their codes, so these need no second request.

#### `ValueHelpSourceOptions`

| Option          | Default                 | Meaning                                                                   |
| --------------- | ----------------------- | ------------------------------------------------------------------------- |
| `clientFactory` | that of the app         | The [client factory](/api/ui-clients#clientfactory) of your form or table |
| `texts`         | the language of the app | The texts of the app, whose locale the requests ask for                   |

#### `ValueHelpSearchOptions`

| Option       | Default           | Meaning                                                                                                                    |
| ------------ | ----------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `text`       | none              | What the user has typed. Without it you get the first rows                                                                 |
| `filter`     | none              | The condition. **It is not added for you:** pass `info.filter`, or in a form [`valueHelpScope(…).filter`](#valuehelpscope) |
| `limit`      | `20`              | The most rows                                                                                                              |
| `mode`       | `"form"`          | `"filter"` also searches and reads the fields with `@ui.dict.attr`                                                         |
| `select`     | none              | More fields to read. Key, label, description, columns and fills are always read                                            |
| `valueField` | `targetField`     | The field that a pick stores                                                                                               |
| `info`       | set by the source | Only for a [`ValueHelpClient`](#valuehelpclient) of your own: the binding, for its columns and fills                       |

If the server can search the table, it does. Otherwise the search looks at the **beginning** of the label, the description and a text key, without regard to case. A key that is a number has to be typed completely. So does an ObjectId, and a UUID, a date or an IP address where the server does not search the column by its beginning. When the text fits no field at all, such as a name in a table of numbers, no request is sent and the list is empty. When a request fails, `search()` rejects.

### `resolveValueHelp()` {#resolvevaluehelp}

```typescript
function resolveValueHelp(
  url: string,
  options?: ValueHelpSourceOptions & {
    /** For its `@ui.valueHelp.label`. */
    info?: Pick<ValueHelpInfo, "label">;
  },
): Promise<ResolvedValueHelp>;

interface ResolvedValueHelp {
  url: string;
  primaryKeys: string[];
  /** The declared text of a code. Without it, codes show alone. */
  label?: ValueLabel;
  /** What a picker shows for a row: the label, else the first text field, else the key. */
  labelField: string;
  /** `@ui.dict.descr`. */
  descrField: string | undefined;
  /** `@ui.dict.attr`. */
  attrFields: string[];
  /** The fields that a search may name. Empty: there is no limit. */
  filterableFields: string[];
  /** The operators of a field, where the server limits them. */
  filterOps?: Record<string, string[]>;
  sortableFields: string[];
  /** The fields that this user may read. Not there when `/meta` does not list them. */
  readableFields?: string[];
  /** The server has a search for the table. */
  searchable: boolean;
  targetType: TAtscriptAnnotatedType;
}
```

What a dictionary has, read from its `/meta` once for each address and language. A label, a description or a column that the user may not read is left out. `source.resolve()` does the same for a field.

### `ValueHelpClient` {#valuehelpclient}

```typescript
class ValueHelpClient {
  constructor(client: ClientLike);
  search(resolved: ResolvedValueHelp, opts?: ValueHelpSearchOptions): Promise<ValueHelpResult>;
}
```

The same search with a client of your own, for a dictionary that belongs to no field. Pass the result of `resolveValueHelp()`.

### `valueHelpRowText()` {#valuehelprowtext}

```typescript
function valueHelpRowText(
  resolved: { labelField: string; descrField?: string },
  row: Record<string, unknown>,
): { label?: string; descr?: string };
```

The two texts of a row in a list. An empty one is `undefined`: show the key then.

### `invalidateValueHelpCache()`, `setValueHelpCacheTtl()` {#invalidatevaluehelpcache}

```typescript
function invalidateValueHelpCache(client?: ClientLike): void;
function setValueHelpCacheTtl(ms: number): void;
```

In the browser, equal searches share one request, and its answer is used again for a while. After your own code has written to a dictionary, call `invalidateValueHelpCache()`. Otherwise the old rows and texts stay. With a `client` it is only for the dictionaries of this one. The actions of a table do it themselves.

`setValueHelpCacheTtl()` sets how long an answer is used. Default `5000` milliseconds. `0` shares only requests that are still running, a negative number shares nothing.

## In a form

### `valueHelpScope()` {#valuehelpscope}

```typescript
function valueHelpScope(info: ValueHelpInfo, read: (local: string) => unknown): ValueHelpScope;

interface ValueHelpScope {
  /** For `search()`. */
  filter?: FilterExpr;
  /** Fields that have one value now: no column needed. */
  pinned: string[];
}
```

The condition of a list that [depends on other fields](/forms/reference-bindings#values-of-the-form-narrow-the-picker). `read` returns the value of a field next to the reference. While that field is empty, or holds a list or an object, its condition is left out.

### `valueHelpFills()` {#valuehelpfills}

```typescript
function valueHelpFills(
  info: ValueHelpInfo,
  row: Record<string, unknown>,
  /** Also leaves out what this user may not read. */
  resolved?: ResolvedValueHelp | null,
): ValueHelpFillWrite[];

interface ValueHelpFillWrite {
  local: string;
  value: unknown;
}
```

What to write into [other fields](/forms/reference-bindings#a-pick-fills-other-fields-ui-valuehelp-fill) after a pick, in the order of the annotations. A field that the row does not have is left out, so its target keeps its value. One that is there and `null` empties the target.

## Dropdowns

### `listsDictionary()` {#listsdictionary}

```typescript
function listsDictionary(holder: {
  valueHelpInfo?: ValueHelpInfo;
  type: string;
  prop?: TAtscriptAnnotatedType;
  options?: readonly unknown[];
}): boolean;
```

Whether a field or a column is a dropdown or radio buttons with the values of its dictionary. `false` when it has options of its own.

### `valueHelpDropdown()` {#valuehelpdropdown}

```typescript
const VALUE_HELP_OPTIONS_CAP = 200;

function valueHelpDropdown(
  rows: Record<string, unknown>[],
  resolved: ResolvedValueHelp,
  info: Pick<ValueHelpInfo, "targetField">,
): Exclude<TFormEntryOptions, string>[] | undefined;

/** The same without the limit. */
function valueHelpOptions(
  rows: Record<string, unknown>[],
  resolved: ResolvedValueHelp,
  info: Pick<ValueHelpInfo, "targetField">,
): Exclude<TFormEntryOptions, string>[];
```

Rows as options: the label, and after a dash the description. `undefined` for more than 200 rows. So ask for one more than the limit, and show a search list when there are too many:

```ts fragment
const { items } = await source.search({ limit: VALUE_HELP_OPTIONS_CAP + 1, filter: info.filter });
const options = valueHelpDropdown(items, await source.resolve(), info);
```

Guide: [A dropdown](/forms/reference-lists#a-dropdown-from-a-dictionary).

## Pickers with a table

### `valueHelpColumns()` {#valuehelpcolumns}

```typescript
function valueHelpColumns<T extends { path: string }>(
  resolved: ResolvedValueHelp,
  info: Pick<ValueHelpInfo, "columns" | "pinned">,
  available: readonly T[],
): T[];
```

Which of the `available` columns a picker shows: those of `@ui.valueHelp.column`, in their order. Without it, the key, label, description and `@ui.dict.attr` fields, except the pinned ones.

### `valueHelpSelect()` {#valuehelpselect}

```typescript
function valueHelpSelect(
  resolved: ResolvedValueHelp,
  info?: Pick<ValueHelpInfo, "targetField" | "columns" | "fill">,
  mode?: "form" | "filter",
  valueField?: string,
): string[];
```

The fields that a picker has to read, for the `alwaysSelected` of a table. `mode` is that of [`ValueHelpSearchOptions`](#valuehelpsource). A column or a fill that the user may not read is left out, and during development the console names it.

### `valuePickerMode()` {#valuepickermode}

```typescript
type ValuePickerMode = "dictionary" | "options" | "distinct";

function valuePickerMode(
  column: Pick<ColumnDef, "filterable" | "filterOps" | "valueHelpInfo" | "options" | "distinct"> &
    Partial<Pick<ColumnDef, "type" | "valueKind" | "minor" | "minorDigits">>,
  declined?: ReadonlySet<string>,
): ValuePickerMode | undefined;
```

What a filter offers for a column: the rows of its dictionary, else its options, else the values that are in the table (`@ui.valueHelp.distinct`). `undefined`: the user can only type a condition, because the column has none of these, or the server does not compare it by value. A dictionary of ISO texts, and a plain text shown as a date, also need a server that [takes ranges](/tables/date-filters#no-ranges). `declined` holds the [keys](#valuehelpkey) of dictionaries that the server has refused.

### `createDistinctPager()` {#createdistinctpager}

```typescript
function createDistinctPager(
  column: Pick<ColumnDef, "distinct" | "sortable" | "valueKind"> &
    Partial<Pick<ColumnDef, "nullable" | "format" | "filterOps" | "minor" | "minorDigits">>,
  opts?: DistinctPagerOptions,
): DistinctPager;

/** Each row has `__value` and its text, `__label`. */
type DistinctPager = (
  searchTerm: string,
  page: number,
  size: number,
) => Promise<PageResult<Record<string, unknown>>>;
```

Reads the different values of a column with `@ui.valueHelp.distinct`, page by page. A text is searched by its beginning where the server takes `$regex`, else by its whole value. A number is searched exactly. A column that cannot be sorted has only one page. The first page without a search is kept for 30 seconds, or until [`invalidateValueHelpCache()`](#invalidatevaluehelpcache). It rejects when the server refuses.

`count` in the answer is not the number of all values. It is one more than those loaded so far, as long as more follow.

#### `DistinctPagerOptions`

| Option          | Default                 | Meaning                                                                                                 |
| --------------- | ----------------------- | ------------------------------------------------------------------------------------------------------- |
| `scope`         | none                    | A function that returns the fixed filter of the table. Without it the list has values that no row shows |
| `clientFactory` | that of the app         | The factory of the table                                                                                |
| `texts`         | the language of the app | As in [`ValueHelpSourceOptions`](#valuehelpsource)                                                      |

## Texts of codes

### `valueHelpText()` {#valuehelptext}

```typescript
function valueHelpText(
  info: ValueHelpInfo,
  value: unknown,
  options?: ValueHelpTextOptions,
): ValueText | undefined;

interface ValueText {
  text: string;
  arrangement: ValueLabelArrangement;
}
```

The text of a code, "Acme" for `3`. It answers at once: `undefined` while the text is not there, and a request is sent. Codes that you ask for at the same moment go out together, up to 50 in one request. Show the result with [`displayValue()`](/api/ui-values#displayvalue), which puts the code next to it.

The options are those of [`valueHelpSource()`](#valuehelpsource), and `peek: true`, which returns only what is known and sends nothing. Take it for a value that the user is still typing.

It stays `undefined` in the [cases of the guide](/forms/reference-texts#when-a-text-is-missing), and when two rows have the same code with different texts. The last 10,000 texts of each dictionary are kept.

### `onValueHelpTexts()` {#onvaluehelptexts}

```typescript
function onValueHelpTexts(listener: (binding?: string) => void): () => void;
```

Calls you when texts have arrived or are out of date, so that your view asks again. It passes the [key](#valuehelpkey) of the dictionary, or nothing when all of them may have changed. Returns the function that ends it.

```ts fragment
const stop = onValueHelpTexts((key) => {
  if (key === undefined || key === valueHelpKey(info)) render();
});
```

### `loadValueHelpTexts()` {#loadvaluehelptexts}

```typescript
function loadValueHelpTexts(
  info: ValueHelpInfo,
  values: Iterable<unknown>,
  options?: ValueHelpSourceOptions,
): Promise<void>;
```

Loads the texts of many values, for example before you write a file. Afterwards `valueHelpText()` knows them. It never rejects: a code whose text could not be read stays alone.

### `readValueHelpTexts()` {#readvaluehelptexts}

```typescript
function readValueHelpTexts(
  info: ValueHelpInfo,
  values: Iterable<unknown>,
  options?: ValueHelpSourceOptions,
): Promise<void>;
```

The same, for code that has to know: it rejects with the error of the server when a text could not be read. Called again, it asks at once, and only for the codes that still have no text.

## For adapters

Exported for the packages for Vue and React, and for an adapter of your own. An app does not need them.

| Export                | What it does                                                                     |
| --------------------- | -------------------------------------------------------------------------------- |
| `valueHelpDictPaths`  | the key, label, description and `@ui.dict.attr` fields of a dictionary, as a set |
| `resetValueHelpCache` | another name of [`resetMetaCache()`](/api/ui-clients#resetmetacache)             |
