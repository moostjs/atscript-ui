---
description: The base package of Atscript UI, without a framework - the plugin for the annotations, reading a field, paths, the grid, and where all the other functions are.
outline: [2, 3]
---

# @atscript/ui

The part of Atscript UI that needs no framework: the plugin that knows the annotations, and the functions that make a form or a table from a type. The packages for Vue and React are built on it and install it. Add it to your own dependencies when you import from it:

```bash
npm install @atscript/ui
```

```ts
import { createFormDef } from "@atscript/ui";
import { AS_UI_MESSAGES } from "@atscript/ui/messages";
```

The subpaths are `/plugin`, for the compiler, and `/messages`, with the [built-in texts](/api/ui-values#as-ui-messages).

## Where is what {#where-is-what}

| You look for                                                     | Page                                        |
| ---------------------------------------------------------------- | ------------------------------------------- |
| the fields of a form, start values, validation, errors, changes  | [Form Functions](/api/ui-forms)             |
| the dictionary of a reference: search, dropdowns, texts of codes | [Value Help](/api/ui-value-help)            |
| the columns of a table, the answer of `/meta`, actions, routes   | [Table Definition & Routes](/api/ui-tables) |
| words for a value, decimals, money, dates, translated texts      | [Values & Texts](/api/ui-values)            |
| requests: how clients are made, and the memory of `/meta`        | [Clients & the Meta Cache](/api/ui-clients) |
| the plugin, reading a field, paths, the grid                     | this page                                   |

### Client factory {#client-factory}

How the clients of all forms and tables are made, with a token or your own `fetch`: [`setDefaultClientFactory()`](/api/ui-clients#setdefaultclientfactory).

### `MetaResponse` {#metaresponse}

What a server says about a table, with `versionColumn` and `fields`: [`MetaResponse`](/api/ui-tables#metaresponse).

### Form diff engine {#form-diff-engine}

What has changed in a form, as a list and as a patch: [`buildFormDiff()`](/api/ui-forms#buildformdiff) and [`buildFormRebase()`](/api/ui-forms#buildformrebase).

## Plugin

```js
// atscript.config.js
import ts from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";

export default {
  rootDir: "src",
  plugins: [ts(), uiPlugin()],
};
```

Teaches the [compiler](https://atscript.dev/packages/typescript/configuration) the annotations `@ui.*` and the types `ui.*`, such as `ui.select` and `ui.action`. `ts()` writes the code: without it nothing is written, and there is only a warning. For `@ui.form.fn.*`, `@ui.table.fn.*` and `@ui.form.validate` add the plugin of [`@atscript/ui-fns`](/api/ui-fns#plugin).

## Read a field

For a component of your own that shows what the type says. `prop` is `field.prop` of a [form field](/api/ui-forms#formfielddef), or an entry of `flatMap`.

### `getFieldMeta()`, `hasFieldMeta()` {#getfieldmeta}

```typescript
function getFieldMeta<K extends keyof AtscriptMetadata>(
  prop: TAtscriptAnnotatedType,
  key: K,
): AtscriptMetadata[K] | undefined;
function getFieldMeta(prop: TAtscriptAnnotatedType, key: string): unknown;

function hasFieldMeta(prop: TAtscriptAnnotatedType, key: string): boolean;
```

The value of an annotation as it stands in the type, also [one of your own](https://atscript.dev/packages/typescript/custom-annotations): `getFieldMeta(prop, "shop.color")`. For a text that people read take [`fieldText()`](/api/ui-values#usertext), which translates it.

### `isFieldHidden()`, `isFieldDisabled()`, `isFieldReadonly()` {#isfieldhidden}

```typescript
function isFieldHidden(prop: TAtscriptAnnotatedType, scope: object): boolean;
function isFieldDisabled(prop: TAtscriptAnnotatedType, scope: object): boolean;
/** Takes the field, as one that belongs to the server is always read-only. */
function isFieldReadonly(field: FormFieldDef, scope: object): boolean;
```

The state of one field, by its function (`@ui.form.fn.hidden`) or its fixed annotation. A lock on an object around the field is not in it. `scope` is what the [functions of a type](/api/ui-fns#tfnscope) get: `{ v, data, context }`.

### `resolveFieldProp()`, `resolveFormProp()` {#resolvefieldprop}

```typescript
function resolveFieldProp<T>(
  prop: TAtscriptAnnotatedType,
  fnKey: string,
  staticKey: string | undefined,
  scope: object,
  opts?: TResolveOptions<T>,
): T | undefined;

/** The same for an annotation above the type, such as the title. */
function resolveFormProp<T>(
  type: TAtscriptAnnotatedType,
  fnKey: string,
  staticKey: string | undefined,
  scope: object,
  opts?: TResolveOptions<T>,
): T | undefined;
```

The value of an annotation that can be a function: the result of `fnKey`, else the fixed value of `staticKey`. Without [`installDynamicResolver()`](/api/ui-fns#installdynamicresolver) functions are ignored.

```ts fragment
const hint = resolveFieldProp<string>(field.prop, UI_FORM_FN_HINT, UI_FORM_HINT, scope);
```

#### `TResolveOptions`

| Option            | Default | Meaning                                                                         |
| ----------------- | ------- | ------------------------------------------------------------------------------- |
| `staticAsBoolean` | `false` | A fixed annotation counts as `true`, for one without a value                    |
| `t`               | none    | Translates a fixed text                                                         |
| `transform`       | none    | Changes the fixed value before you get it. Results of functions are not changed |

### `resolveAttrs()` {#resolveattrs}

```typescript
function resolveAttrs(
  prop: TAtscriptAnnotatedType,
  scope: object,
  keys?: { staticKey?: string; fnKey?: string },
): Record<string, unknown> | undefined;
```

The attributes of `@ui.form.attr` and `@ui.form.fn.attr` as one object; a function wins over a fixed value. For those of a table pass `UI_TABLE_ATTR` and `UI_TABLE_FN_ATTR` as `keys`. `undefined` when there are none.

### `resolveComponent()` {#resolvecomponent}

```typescript
function resolveComponent<C>(
  entry: { component?: string; customType?: string; type: string },
  maps: { components?: Record<string, C>; types?: Record<string, C> },
): C | undefined;
```

Which component shows a field, a variant or a cell. `entry` is the field or the column. It looks for `component` in `components`, then for `customType` and `type` in `types`. If a named component is missing, the console says so during development, and that of the type is taken. Guide: [How the form finds a component](/forms/field-types#component-resolution).

### Type guards {#type-guards}

```typescript
function isObjectField(field: FormFieldDef): field is FormObjectFieldDef;
function isArrayField(field: FormFieldDef): field is FormArrayFieldDef;
function isTupleField(field: FormFieldDef): field is FormTupleFieldDef;
function isUnionField(field: FormFieldDef): field is FormUnionFieldDef;
```

What a field holds. Afterwards TypeScript knows [its other members](/api/ui-forms#formfielddef), such as `objectDef`.

## Annotation keys {#annotation-key-constants}

There is a constant for each annotation that the library reads, for `getFieldMeta()` and the like. Its name is the key in capitals, with `_` for a dot and before a capital: `UI_FORM_GRID_COL_SPAN` is `"ui.form.grid.colSpan"`.

| Group           | Constants                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Both            | `UI_TYPE`, `UI_VALUE_LABEL`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Form            | `UI_FORM_ACTION`, `UI_FORM_ATTR`, `UI_FORM_AUTOCOMPLETE`, `UI_FORM_CLASSES`, `UI_FORM_COMPONENT`, `UI_FORM_DISABLED`, `UI_FORM_GRID_COL_SPAN`, `UI_FORM_GRID_ROW_SPAN`, `UI_FORM_HIDDEN`, `UI_FORM_HINT`, `UI_FORM_LABEL_SINGULAR`, `UI_FORM_OPTIONAL_MODE`, `UI_FORM_OPTIONS`, `UI_FORM_ORDER`, `UI_FORM_PLACEHOLDER`, `UI_FORM_PREFIX`, `UI_FORM_PREFIX_ICON`, `UI_FORM_PREFIX_REF`, `UI_FORM_STYLES`, `UI_FORM_SUBMIT_HIDDEN`, `UI_FORM_SUBMIT_TEXT`, `UI_FORM_SUFFIX`, `UI_FORM_SUFFIX_ICON`, `UI_FORM_SUFFIX_REF`, `UI_FORM_TYPE`, `UI_FORM_VALIDATE`, `UI_ARRAY_ADD_LABEL`, `UI_ARRAY_REMOVE_LABEL` |
| Form, function  | `UI_FORM_FN_ATTR`, `UI_FORM_FN_CLASSES`, `UI_FORM_FN_DESCRIPTION`, `UI_FORM_FN_DISABLED`, `UI_FORM_FN_HIDDEN`, `UI_FORM_FN_HINT`, `UI_FORM_FN_LABEL`, `UI_FORM_FN_OPTIONS`, `UI_FORM_FN_PLACEHOLDER`, `UI_FORM_FN_READONLY`, `UI_FORM_FN_STYLES`, `UI_FORM_FN_SUBMIT_DISABLED`, `UI_FORM_FN_SUBMIT_HIDDEN`, `UI_FORM_FN_SUBMIT_TEXT`, `UI_FORM_FN_TITLE`, `UI_FORM_FN_VALUE`                                                                                                                                                                                                                              |
| Table           | `UI_TABLE_ATTR`, `UI_TABLE_CLASSES`, `UI_TABLE_COMPONENT`, `UI_TABLE_EXCLUDE`, `UI_TABLE_FILL`, `UI_TABLE_ORDER`, `UI_TABLE_SELECT_WITH`, `UI_TABLE_STYLES`, `UI_TABLE_TYPE`, `UI_TABLE_WIDTH`                                                                                                                                                                                                                                                                                                                                                                                                            |
| Table, function | `UI_TABLE_FN_ATTR`, `UI_TABLE_FN_CLASSES`, `UI_TABLE_FN_STYLES`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Dictionary      | `UI_DICT_ATTR`, `UI_DICT_DESCR`, `UI_DICT_FILTERABLE`, `UI_DICT_LABEL`, `UI_DICT_SEARCHABLE`, `UI_DICT_SORTABLE`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Menu            | `UI_NAV_GROUP`, `UI_NAV_HIDDEN`, `UI_NAV_ORDER`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Atscript        | `META_DEFAULT`, `META_DESCRIPTION`, `META_ID`, `META_LABEL`, `META_READONLY`, `META_REQUIRED`, `META_SENSITIVE`, `EXPECT_ARRAY_UNIQUE_ITEMS`, `EXPECT_MAX_LENGTH`                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Database        | `DB_AMOUNT_CURRENCY`, `DB_AMOUNT_CURRENCY_REF`, `DB_COLUMN_PRECISION`, `DB_HTTP_PATH`, `DB_REL_FK`, `DB_UNIT`, `DB_UNIT_REF`, `DB_WRITE_ONLY`                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Workflow        | `WF_ACTION_WITH_DATA`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

`UI_FORM_FN_PREFIX` (`"ui.form.fn."`) and `UI_TABLE_FN_PREFIX` (`"ui.table.fn."`) are what the keys of functions begin with. What the annotations do: [forms](/forms/annotations), [tables](/tables/annotations).

## Paths

A form keeps its data in a container, `{ value: order }`. These functions take the container, and a path begins inside the order.

### `getByPath()`, `setByPath()` {#getbypath}

```typescript
function getByPath(obj: Record<string, unknown>, path: string): unknown;
function setByPath(obj: Record<string, unknown>, path: string, value: unknown): void;
```

Read or write `"shipTo.city"` or `"lines.0.pieces"`. The path `""` is the order itself. `getByPath()` gives `undefined` when something on the way is missing. `setByPath()` changes the container, and makes the missing objects and lists.

### `joinPath()` {#joinpath}

```typescript
function joinPath(prefix: string, segment: string): string;
```

`"shipTo"` and `"city"` give `"shipTo.city"`. Each of them may be `""`.

## Grid {#grid-layout}

The place of a field in the [grid of a form](/forms/grid-layout), for a layout of your own.

```typescript
/** Both annotations of a field as numbers. What is missing takes the whole row, or one row. */
function resolveGridSpec(
  colSpan: GridSpanArgs | undefined,
  rowSpan: GridSpanArgs | undefined,
): GridSpec;
/** The classes for it, to be used inside of `as-form-grid`. `""` for a field of full width. */
function buildGridClasses(spec: GridSpec): string;

/** The value of `UI_FORM_GRID_COL_SPAN` and `UI_FORM_GRID_ROW_SPAN`. */
interface GridSpanArgs {
  desktop: string;
  narrow?: string;
}
interface GridSpec {
  col: { desktop: number; narrow: number };
  row: { desktop: number; narrow: number };
}

/** `"1"` to `"12"`, `"third"`, `"half"` or `"full"`; `undefined` for anything else. */
function parseColSpan(raw: string | undefined): number | undefined;
/** `"1"` and more. */
function parseRowSpan(raw: string | undefined): number | undefined;
const DEFAULT_COL_SPAN = 12;
const DEFAULT_ROW_SPAN = 1;
```

## Filters

### `mergeFilters()` {#mergefilters}

```typescript
function mergeFilters(...exprs: (FilterExpr | undefined)[]): FilterExpr | undefined;
```

Several conditions in one that asks for all of them, for a query that you send yourself. `undefined` ones are left out; without any, the result is `undefined`.

## For adapters

Exported for the packages for Vue and React, and for an adapter of your own. An app does not need them.

### `FieldResolver` {#field-resolver}

```typescript
interface FieldResolver {
  resolveFieldProp<T>(
    prop: TAtscriptAnnotatedType,
    fnKey: string,
    staticKey: string | undefined,
    scope: object,
    opts?: TResolveOptions<T>,
  ): T | undefined;
  resolveFormProp<T>(
    type: TAtscriptAnnotatedType,
    fnKey: string,
    staticKey: string | undefined,
    scope: object,
    opts?: TResolveOptions<T>,
  ): T | undefined;
  hasComputedAnnotations(prop: TAtscriptAnnotatedType): boolean;
}
```

How annotations are read, everywhere in the library. `setResolver()` replaces it for the whole page, and [`@atscript/ui-fns`](/api/ui-fns) does so to run functions.

| Export                       | What it does                                                                              |
| ---------------------------- | ----------------------------------------------------------------------------------------- |
| `setResolver`, `getResolver` | set and get the resolver                                                                  |
| `defaultResolver`            | the one from the start, a `StaticFieldResolver`: it ignores all functions                 |
| `resolveStatic`              | the fixed value of an annotation, for a resolver of your own                              |
| `hasComputedAnnotations`     | whether something in a field is a function, for the resolver in use                       |
| `parseStaticAttrs`           | the value of `@ui.form.attr` as an object                                                 |
| `findComponent`              | [`resolveComponent()`](#resolvecomponent) without the message                             |
| `isServedType`               | whether a type has the mark of [`markServedType()`](/api/ui-values#deserializeservedtype) |
| `asArray`                    | `[x]` for `x`, and a list as it is                                                        |
| `str`                        | any value as a text, an object as JSON                                                    |
| `escapeRegex`                | a typed text for the inside of a `$regex`                                                 |
| `DEV`                        | `true` outside of a production build                                                      |
