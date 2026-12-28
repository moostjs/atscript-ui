---
description: The functions of @atscript/ui for forms - make a form from a type, start values, optional fields, validation, error maps, changes and patches, options and labels.
package: "@atscript/ui"
outline: [2, 3]
---

# Form Functions

These functions of [`@atscript/ui`](/api/ui) make a form from a type, check its data, and find what has changed. `<AsForm>` calls them for you. You need them for a form without our components, for a check on a server, or in a test.

```ts
import { createFormData, createFormDef, getFormValidator } from "@atscript/ui";
import { Order } from "./order.as";

const def = createFormDef(Order);
const formData = createFormData(Order); // { value: { … } }
const errors = getFormValidator(def)({ data: formData.value }); // { due: "Must not be empty" }
```

**Two shapes of data.** A form keeps its data in a container, `{ value: order }`. The functions for [changes](#form-diff-engine) and paths take the container. The validator and the functions for sending take the order itself, `formData.value`.

## Make a form

### `createFormDef()` {#createformdef}

```typescript
function createFormDef<T extends TAtscriptAnnotatedType>(
  type: T,
  opts?: CreateFormDefOptions,
): FormDef<TAtscriptDataType<T>>;
```

The definition of a form: its fields, in their order, with the kind of input for each. Build it once for each type.

#### `CreateFormDefOptions`

| Option          | Default                             | Meaning                                                                                                                                                                             |
| --------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode`          | `"create"`                          | `"edit"` for a form of a stored record. See below                                                                                                                                   |
| `metaFields`    | none                                | `meta.fields` of the `/meta` that the type came from. Pass it for **every** form of a served type: a field that this user may not write is then only read, and not sent             |
| `versionColumn` | the field with `@db.column.version` | The name of the field with the version of the row. No form shows it, but a loaded value stays in the data, so that the server can compare it. `false` shows it like any other field |

What `mode` changes:

| Kind of field                                  | `"create"`                      | `"edit"`                                          |
| ---------------------------------------------- | ------------------------------- | ------------------------------------------------- |
| with `@db.default…`                            | optional: the database fills it | as its type says                                  |
| `@db.onUpdate.now`, `@db.onUpdate.inc`         | can be edited                   | `derived`: the server sets it at each save        |
| `@db.writable.update`                          | `derived`                       | can be edited                                     |
| `@db.writable.create`                          | can be edited                   | `derived`                                         |
| optional, [emptied](#emptiedvalue) by the user | not set                         | `""`, `null` or `false`, so that a save clears it |

**`derived`** means: the field belongs to the server. It is only read, never required, not validated, not sent, and is no change. Computed fields (`@db.column.derived`, `@db.compute`, `@db.compute.host`) are `derived` in every form, and so are the fields that a view with [`@db.view.writable`](https://db.atscript.dev/views/writable-views) declares itself.

- With `metaFields`, a read-only field that the form fills itself stays an ordinary one: the target of a [fill](/forms/reference-bindings#a-pick-fills-other-fields-ui-valuehelp-fill), and a field with `@ui.form.fn.value` or `@ui.form.fn.readonly`. It is sent, and the server drops it.
- Below a tuple or a union of several types, and at a field that refers to another one (`Order.createdAt`), the database fills nothing and stamps nothing. There a field stays as its type says.
- Fields for related rows (`@db.rel.from`, `.to`, `.via`, `.store`) are left out, unless they have an annotation `@ui.form.*`.
- A type may contain itself, at any depth.

Guides: [Optional and Empty Fields](/forms/optional-fields), [A form for any table](/tables/edit-form-occ#from-meta).

### `FormDef` {#formdef}

```typescript
interface FormDef<TData = unknown> {
  type: TAtscriptAnnotatedType;
  /** The whole form as one field. */
  rootField: FormFieldDef;
  fields: FormFieldDef[];
  /** `fields` above the submit button, and those with `@ui.form.pushDown` below it. */
  mainFields: FormFieldDef[];
  pushDownFields: FormFieldDef[];
  /** Every path of the type, also of fields that the form does not show. */
  flatMap: Map<string, TAtscriptAnnotatedType>;
  /** A server has translated the texts of the type. */
  served?: true;
  /** Made with `mode: "edit"`. */
  edit?: true;
}
```

`TData` is the type of the data, which [`fieldOf()`](#fieldof) uses. For a definition that can be of different types, write `FormDef` without it.

### `FormFieldDef` {#formfielddef}

```typescript
interface FormFieldDef<V = unknown> {
  /** Below the object that has the field: `"note"`, or `"shipTo.city"` for an object without a section. `""` is the whole form. */
  path: string;
  /** The last part of the path. */
  name: string;
  /** The type of the field, with its annotations. */
  prop: TAtscriptAnnotatedType;
  /** The kind of input: a key of the `types` map, such as `"text"`, `"array"` or `"union"`. */
  type: string;
  /** `@ui.form.type` of an object, a list, a tuple or a union. */
  customType?: string;
  /** `@ui.form.component`: a key of the `components` map. */
  component?: string;
  /** A field without data: a button or a text. */
  phantom: boolean;
  /** No `@ui.form.fn.*` at the field: nothing in it is computed. */
  allStatic: boolean;
  pushDown: boolean;
  /** The dictionary of a reference. */
  valueHelpInfo?: ValueHelpInfo;
  /** A property that is picked from a dictionary. It starts empty, and `""` is no value. */
  picker?: true;
  /** The field belongs to the server. */
  derived?: true;
  /** It stands in an object without a section that is `@meta.readonly`. */
  inReadonly?: true;
  /** The path of the optional object without a section around it. Not validated while the data does not have this object. */
  inOptional?: string;
  /** The list or the union around the field, when its `@ui.literalLabel` counts for the field too. */
  labelsFrom?: TAtscriptAnnotatedType;
  /** The list or the union around the field, when its `@db.amount.minor` is for this value. */
  amountFrom?: TAtscriptAnnotatedType;
}
```

Labels, hints and the like are not in it. Read them with [`fieldText()`](/api/ui-values#usertext) or [`resolveFieldProp()`](/api/ui#resolvefieldprop).

A field that holds other fields has more members. [`isObjectField()` and its like](/api/ui#type-guards) tell which one it is:

```typescript
interface FormObjectFieldDef extends FormFieldDef {
  objectDef: FormDef;
}
interface FormArrayFieldDef extends FormFieldDef {
  itemType: TAtscriptAnnotatedType;
  /** The field of each item; its `path` is `""`. */
  itemField: FormFieldDef;
  /** `@expect.array.uniqueItems`. */
  uniqueItems: boolean;
  /** The items are numbers. */
  numericItems: boolean;
}
interface FormTupleFieldDef extends FormFieldDef {
  /** One field for each position. */
  itemFields: FormFieldDef[];
}
interface FormUnionFieldDef extends FormFieldDef {
  unionVariants: FormUnionVariant[];
}
```

### `FormUnionVariant` {#formunionvariant}

```typescript
interface FormUnionVariant {
  /** Its `@meta.label` (of a fixed value first its `@ui.literalLabel`), or a made name: `"1. String"`. */
  label: string;
  /** The part of `label` that is your text, to translate it. */
  labelText?: string;
  /** The code of a made name, to translate it. */
  labelCode?: AsUiMessageCode;
  type: TAtscriptAnnotatedType;
  /** The form of an object. */
  def?: FormDef;
  /** The field of anything else. */
  itemField?: FormFieldDef;
  /** `"string"`, `"number"` or `"boolean"` of a single value. */
  designType?: string;
  /** The only value of this shape: `"not_yet"` in `string.day | 'not_yet'`. It needs no input. */
  fixedValue?: string | number | boolean;
}
```

Show its name with [`variantLabel()`](#variantlabel), which translates both kinds.

### `fieldOf()` {#fieldof}

```typescript
function fieldOf<TData, P extends FieldPathOf<TData>>(
  def: FormDef<TData>,
  path: P,
): FormFieldDef<FieldValueAt<TData, P>>;
```

One field by its name, for a form that you lay out yourself. A name that the type does not have is a type error. At run time it throws, and the message lists the fields of the form.

```ts fragment
fieldOf(def, "note");
fieldOf(def, "shipTo.city"); // only when shipTo has no section of its own
fieldOf(def as FormDef, "help"); // a button or a text: the data does not have it
```

`FieldPathOf<TData>` and `FieldValueAt<TData, P>` are the types of the path and of its value. `"address.city"` is checked to its end, down to the third level: what is below it is any text. Guide: [A Form in Your Own Layout](/forms/own-ui#fields-by-name).

### `createFormData()` {#createformdata}

```typescript
function createFormData<T extends TAtscriptAnnotatedType>(
  type: T,
  resolver?: TFormValueResolver,
  opts?: {
    /** Gets what a `@ui.form.fn.value` has thrown. Without it, the console does. */
    onError?: (error: unknown, path: string, prop: TAtscriptAnnotatedType) => void;
  },
): { value: TAtscriptDataType<T> };
```

The data that a new record starts with, in its container. A default of the type (`@ui.form.fn.value`, else `@meta.default`) comes first. Without one:

| Kind of field                                        | Starts as                                         |
| ---------------------------------------------------- | ------------------------------------------------- |
| optional, or filled by the database (`@db.default…`) | not in the data                                   |
| text                                                 | `""`                                              |
| boolean                                              | `false`                                           |
| number, `decimal`, `long`, date, time, reference     | not in the data; `null` if the type has `\| null` |
| one of several values, `'open' \| 'paid'`            | the first one                                     |
| list, object                                         | `[]`, and an object with its own start values     |
| tuple                                                | all positions, the empty ones `undefined`         |
| `@db.writable.update`                                | not in the data, also with a default              |

So a required number can be missing, although the type of the result has it. It is always the data of a **new** record, also for a type whose form edits stored ones.

### `createFormValueResolver()` {#createformvalueresolver}

```typescript
function createFormValueResolver(
  data?: Record<string, unknown>,
  context?: Record<string, unknown>,
): TFormValueResolver;

type TFormValueResolver = (
  prop: TAtscriptAnnotatedType,
  path: string,
  built?: Record<string, unknown>,
) => unknown;
```

The `resolver` of `createFormData()` that gives your `context` to the functions in the type. Pass `data` only for a value that is added to an existing form, such as a new line: the functions then read the data of this form. A resolver of your own returns the start value of a field, or `undefined` for the usual one.

```ts fragment
const formData = createFormData(Order, createFormValueResolver(undefined, { customer }));
```

### `getDeclaredFormActions()`, `getDeclaredFormAction()` {#getdeclaredformactions}

```typescript
function getDeclaredFormActions(def: FormDef): FormActionInfo[];
function getDeclaredFormAction(def: FormDef, id: string): FormActionInfo | undefined;

interface FormActionInfo {
  id: string;
  /** `@wf.action.withData`: the action sends the data of the form. */
  withData: boolean;
}
```

The buttons that a type declares with `@ui.form.action` or `@wf.action.withData`, also those inside an object. Not those in the rows of a list or in a variant of a union, which [do not run](/forms/actions). `TFormAction`, `{ id, label }`, is the type of the one action of a field.

### `detectUnionVariant()` {#detectunionvariant}

```typescript
function detectUnionVariant(value: unknown, variants: FormUnionVariant[]): number;
```

The index of the variant that a value is. A [fixed value](/forms/unions#fixed-values) or a literal field, such as `kind: 'card'`, decides. Without one, it is the first variant that the value is valid for, else the one that fits best. `0` for no value. Guide: [Unions](/forms/unions#variant-detection).

### `fieldsAlongPath()` {#fieldsalongpath}

```typescript
function fieldsAlongPath(
  def: FormDef,
  path: string,
  data: Record<string, unknown>,
): { field: FormFieldDef; path: string }[];
```

The fields on the way to a path, the outermost first: for `"lines.0.pieces"` the list, the line and the number. Use it to say where an error is when its field is not on the page. `data` is the container, needed to know the variant of a union. Where the form has no field for the rest of the path, the list ends with the closest one.

## Send the data

### `formPayload()` {#formpayload}

```typescript
function formPayload<T>(def: FormDef, data: T): T;
```

The data without what the form must not send: related rows that it does not show, and fields that [belong to the server](#createformdef). `<AsForm>` does this for its submit and its actions. Take it when you send `formData.value` yourself, after [`normalize()`](#getformvalidator).

`formPayload()` is these two in one, which you can also call alone:

```typescript
/** Without the related rows, at any depth. */
function omitSkippedNavFields<T>(def: FormDef, data: T): T;
/** Without the top-level fields that belong to the server. */
function omitDerivedFields<T>(def: FormDef, data: T): T;
```

None of them changes `data`. When there is nothing to leave out, you get the same object back.

## Optional fields

The guide is [Optional and Empty Fields](/forms/optional-fields).

### `setDefaultOptionalMode()`, `getDefaultOptionalMode()` {#setdefaultoptionalmode}

```typescript
type TOptionalMode = "business" | "technical";

function setDefaultOptionalMode(mode: TOptionalMode): void;
function getDefaultOptionalMode(): TOptionalMode;
```

How all forms of the app show an optional field. Default `"business"`: a plain input. `"technical"`: "Not set" until the user clicks on it. Call it once, before the first form. A form (`optionalMode`) and a field (`@ui.form.optionalMode`) win over it.

### `resolveOptionalMode()` {#resolveoptionalmode}

```typescript
function resolveOptionalMode(field: FormFieldDef, formMode?: TOptionalMode): TOptionalMode;
```

The mode of one field: its annotation, else that of the form, else that of the app. An object, a list, a tuple and a union are always `"technical"`.

### `emptiedValue()` {#emptiedvalue}

```typescript
function emptiedValue(
  field: FormFieldDef,
  opts?: {
    /** The result of `resolveOptionalMode()`. Default `"business"`. */
    mode?: TOptionalMode;
    /** `def.edit`: the form is for a stored record. */
    edit?: boolean;
    /** The path is one of `keptPaths(def)`: an empty input then keeps the stored secret. */
    kept?: boolean;
  },
): unknown;
```

What an input writes when the user empties it: `""`, `null`, `false` or `undefined`. The rules are in [a table of the guide](/forms/optional-fields#emptied-inputs).

### `isFieldRequired()` {#isfieldrequired}

```typescript
function isFieldRequired(
  field: FormFieldDef,
  opts?: {
    // as for `emptiedValue()`
    mode?: TOptionalMode;
    edit?: boolean;
    kept?: boolean;
    /** The field is locked now, by a function or by an object around it. Default: its `@meta.readonly`. */
    readonly?: boolean;
    /** The field of the variant that a union shows. Without it, a union is not required. */
    variant?: FormFieldDef;
  },
): boolean;
```

Whether the label gets a star: the form would refuse what is left after the user has emptied the field. Rules in `@ui.form.validate` do not count, and a locked field has no star. Guide: [The star](/forms/optional-fields#the-required-marker).

### `normalizeLoadedEmpty()` {#normalizeloadedempty}

```typescript
function normalizeLoadedEmpty(
  def: FormDef,
  value: unknown,
  opts?: { mode?: TOptionalMode; edit?: boolean },
): void;
```

Repairs a loaded record: a `""` in an optional field whose type refuses it, such as an email, becomes the [emptied value](#emptiedvalue). Otherwise it would block every save, though the user has not touched it. It **changes `value`**, the record itself. `<AsForm>` calls it when data arrives; call it before you take a copy for [`buildFormDiff()`](#buildformdiff).

## Validation

### `getFormValidator()` {#getformvalidator}

```typescript
function getFormValidator(def: FormDef, opts?: Partial<TValidatorOptions>): FormValidator;

interface FormValidator {
  (callOpts: TFormValidatorCallOptions): Record<string, string>;
  /** Trims and changes the case as `@normalize.*` says. Does not validate. */
  normalize<T>(data: T): T;
}
```

A function that checks the data of a form and returns the messages by path, `{}` when all is well. A message of the whole form has the key `__form`. Build it once and call it for each submit.

::: warning Normalize first
The validator checks the data as it is. Validate and send the result of `normalize()`, which [trims texts and changes their case](https://atscript.dev/packages/typescript/clean-input#what-normalizefortype-changes) as the server does:

```ts fragment
const order = validate.normalize(formData.value);
const errors = validate({ data: order });
if (Object.keys(errors).length === 0) await orders.insert(formPayload(def, order));
```

:::

#### `TFormValidatorCallOptions`

| Option    | Default                 | Meaning                                                                                                                                                                  |
| --------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `data`    | required                | The record itself, not the container                                                                                                                                     |
| `context` | `{}`                    | What the rules in `@ui.form.validate` get as their `context`                                                                                                             |
| `t`       | the language of the app | The [texts](/api/ui-values#setuilocale) for the messages and for these rules                                                                                             |
| `locale`  | that of the browser     | The locale of the app, for the amounts in the messages of [amounts in cents](/forms/locale#cents). They are written as in the [country of the user](/guide/i18n#country) |

The `opts` of `getFormValidator()` are those of the [validator of Atscript](https://atscript.dev/packages/typescript/validation-reference#options). Unlike there, unknown properties are ignored unless you set `unknownProps`, also where the type has `@expect.unknownProps`, and your data is never changed.

- `@ui.form.validate` runs only after [`installDynamicResolver()`](/api/ui-fns#installdynamicresolver). A rule that throws is not caught here: the call throws.
- Fields that [belong to the server](#createformdef) are not checked, and neither is a missing value that the database fills.
- An empty required value has the code `REQUIRED`.

Guide: [Validation](/forms/validation).

### `createFieldValidator()` {#createfieldvalidator}

```typescript
function createFieldValidator(
  prop: TAtscriptAnnotatedType,
  opts?: TFieldValidatorOptions,
): (
  value: unknown,
  externalCtx?: { data: unknown; context: unknown; t?: UiT; path?: string },
) => true | string;
```

A function that checks one field: `true`, or the first message. The value is judged as if it were normalized. It is never changed, and unknown properties are ignored, as in [`getFormValidator()`](#getformvalidator).

#### `TFieldValidatorOptions`

| Option     | Default                 | Meaning                                                                                                     |
| ---------- | ----------------------- | ----------------------------------------------------------------------------------------------------------- |
| `picker`   | `false`                 | `field.picker`. A reference with `""` is then empty                                                         |
| `kept`     | `false`                 | The path is one of [`keptPaths(def)`](#keptpaths). A missing value then passes                              |
| `rootOnly` | `false`                 | For an object, a list or a tuple: checks it, but not the fields in it                                       |
| `served`   | none                    | A function that returns `true` when a server has translated the type: its messages are not translated again |
| `t`        | the language of the app | The texts for the messages                                                                                  |

`externalCtx` is for `@ui.form.validate`: the data of the whole form, its context, and the path of the field in it.

### `keptPaths()` {#keptpaths}

```typescript
function keptPaths(def: FormDef): ReadonlySet<string>;
```

The [secrets](/forms/patch-rules#write-only-fields) of a form for a stored record: fields with `@db.writeOnly`. They never come back from the server, so they may stay empty, also when they are required. Empty for a form without `mode: "edit"`. Secrets in the rows of a list are not among them.

### `setDefaultValidatorPlugins()`, `getDefaultValidatorPlugins()` {#setdefaultvalidatorplugins}

```typescript
function setDefaultValidatorPlugins(plugins: TValidatorPlugin[]): void;
function getDefaultValidatorPlugins(): TValidatorPlugin[];
```

[Plugins of the validator](https://atscript.dev/packages/typescript/validator-plugins) for every form and field. The new list **replaces** the old one, and with it the plugin of `installDynamicResolver()`. To add one:

```ts fragment
setDefaultValidatorPlugins([...getDefaultValidatorPlugins(), myPlugin]);
```

### `UI_FORM_VALIDATE_ERROR_CODE` {#ui-form-validate-error-code}

```typescript
const UI_FORM_VALIDATE_ERROR_CODE = "UI_FORM_VALIDATE";
```

The `code` of an error that comes from a rule in `@ui.form.validate`. Its message is final, so do not translate it again.

## Errors by path {#errors}

An error map is `{ "lines.0.pieces": "At least one" }`. The guide is [Errors from the Server](/forms/errors).

```typescript
/** The key for a message of the whole form. */
const FORM_ERROR_KEY = "__form";

/** The `errors` of a validator as a map. The first message of a path wins; an empty path becomes `__form`. */
function validatorErrorsToMap(
  errors: ReadonlyArray<{ path: string; message: string }>,
): Record<string, string>;

/** Several maps in one. The last one wins; empty messages are left out. */
function mergeErrorMaps(
  ...maps: Array<Record<string, string | undefined> | undefined>
): Record<string, string>;

/** The map without some paths. When none of them is in it, you get the same object back. */
function omitPaths(
  errors: Record<string, string>,
  paths: ReadonlySet<string>,
): Record<string, string>;

/** The number of errors at and below each path: `{ "shipTo.city": "…" }` gives 1 for both `shipTo.city` and `shipTo`. */
function buildDescendantErrorCounts(
  errors: Record<string, string | undefined>,
): Map<string, number>;
```

### `serverErrors()` {#servererrors}

```typescript
function serverErrors<E extends Pick<TError, "path" | "message" | "code" | "params" | "custom">>(
  errors: readonly E[],
  of: TErrorsOf,
): E[];
```

The errors that a server sends, as a form says them. Give the result to `validatorErrorsToMap()`.

- Amounts in cents are written as with [`amountErrors()`](#amounterrors).
- A unique index over several fields (code `UNIQUE`) and a reference to a record that is not there (`FK_MISSING`) [name the labels of their fields](/forms/errors#labels-of-the-fields): "A record with this Title and Project already exists", "This Project does not exist". A label from `@ui.form.fn.label` is not known here.
- An entry that only says when to ask again (`params.retryAfter` of a 429 or 503, without a code or a path) is left out: it names no mistake of the user. The list is empty then.
- All other errors stay as they are.

The options are those of [`TErrorsOf`](#terrorsof). Guide: [Errors from the Server](/forms/errors).

### `amountErrors()` {#amounterrors}

```typescript
function amountErrors<E extends Pick<TError, "path" | "message" | "code" | "params" | "custom">>(
  errors: readonly E[],
  of: TErrorsOf,
): E[];
```

The errors that a server sends, with the numbers of [amounts in cents](/forms/locale#cents) as the user sees them: "Expected minimum €1.00, got €0.50" in place of "Expected minimum 100, got 50". It changes nothing in other errors, in texts of your own, and in errors without a `code`. A form words its own errors by itself.

#### `TErrorsOf` {#terrorsof}

| Option   | Default                 | Meaning                                                                                                     |
| -------- | ----------------------- | ----------------------------------------------------------------------------------------------------------- |
| `type`   | required                | The type of the record, or `def.type`                                                                       |
| `data`   | required                | The record that was refused, not the container. Its currency says how many digits                           |
| `t`      | the language of the app | The [texts](/api/ui-values#setuilocale)                                                                     |
| `locale` | the language of the app | For the numbers: `"de"`. In a browser they are written as in the [country of the user](/guide/i18n#country) |

Guide: [Errors from the Server](/forms/errors#amounts-in-cents).

## Changes and patches {#form-diff-engine}

What the [change tracking](/forms/change-tracking) of a form does, for code of your own. All data here is in its container, `{ value: order }`.

### `buildFormDiff()` {#buildformdiff}

```typescript
function buildFormDiff(
  def: FormDef,
  baseline: Record<string, unknown>,
  current: Record<string, unknown>,
  opts?: FormDiffOptions,
): FormDiffResult;

interface FormDiffResult {
  isDirty: boolean;
  changes: FormFieldChange[];
  /** For `client.update({ id, ...patch })`; `{}` when nothing has changed. */
  patch: Record<string, unknown>;
}

interface FormFieldChange {
  /** `"shipTo.city"`. A list is one change, at its own path. */
  path: string;
  /** `"array"` for a list, `"set"` for everything else. */
  kind: "set" | "array";
  before: unknown;
  after: unknown;
}
```

Compares the data with the loaded data. A value that was typed back is no change. What is in the patch: [What the Patch Holds](/forms/patch-rules).

#### `FormDiffOptions`

| Option | Default | Meaning                                                                                                                                   |
| ------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `cas`  | `true`  | Puts the loaded version into the patch as `$cas`, when the type has `@db.column.version`. `false`: the last save wins, and nobody is told |

::: warning The result points into your data
`patch` and `changes` are not copies. If the user can go on typing while you use them, compare a copy: `buildFormDiff(def, baseline, deepClone(formData))`.
:::

### `isPathDirty()` {#ispathdirty}

```typescript
function isPathDirty(changes: FormFieldChange[], path: string): boolean;
```

Whether a field, or something in it, is among the changes. `""` asks for the whole form. A path inside a list, `"lines.0.pieces"`, is never `true`: the list is one change.

### `buildFormRebase()` {#buildformrebase}

```typescript
function buildFormRebase(
  def: FormDef,
  baseline: Record<string, unknown>,
  current: Record<string, unknown>,
  upstream: Record<string, unknown>,
  opts?: FormRebaseOptions,
  diffOptions?: FormDiffOptions,
): FormRebaseResult;

interface FormRebaseResult {
  /** The newer record with the changes of the user on top, as a new container. */
  next: Record<string, unknown>;
  /** Your new `baseline`. */
  baseline: Record<string, unknown>;
  /** The paths that both sides have changed to different values. */
  conflicts: string[];
  /** The changes that are left, compared with the newer record. */
  reapplied: FormFieldChange[];
}
```

Puts the changes of the user onto a newer record (`upstream`). It changes none of its arguments. Go on with the `baseline` of the result: it is `upstream`, and also has the related rows that the user has edited, in case `upstream` was read without them. Related rows are put together one by one.

#### `FormRebaseOptions`

| Option     | Default  | Meaning                                                                                                       |
| ---------- | -------- | ------------------------------------------------------------------------------------------------------------- |
| `conflict` | `"ours"` | Who wins a field that both have changed: `"ours"` keeps the value of the user, `"theirs"` takes the newer one |

Pass the same `diffOptions` as to your other calls of `buildFormDiff()`. Guide: [Bring in a newer row](/forms/saving-edits#folding-in-fresh-server-data-rebaseonto).

### `applyFormChanges()` {#applyformchanges}

```typescript
function applyFormChanges(
  def: FormDef,
  data: Record<string, unknown>,
  changes: FormFieldChange[],
): Record<string, unknown>;
```

Writes a list of changes into data. It **changes `data`** and returns it, so pass a copy of a record that you still need. A change whose `after` is `undefined` removes the key.

### `deepEqual()` {#deepequal}

```typescript
function deepEqual(a: unknown, b: unknown, type?: TAtscriptAnnotatedType): boolean;
```

Compares two values as the change tracking does: `null`, `undefined` and a missing key are the same, `""` and `0` are values. With the `type` of the values, a `decimal` and a `long` are compared as numbers: `"36"` equals `"36.00"`. Without it they differ.

One rule is only in `buildFormDiff()`: a field that was not stored and now holds `""` has not changed.

### `deepClone()` {#deepclone}

```typescript
type CloneUnwrap = (value: unknown) => unknown;

function deepClone<T>(value: T, unwrap?: CloneUnwrap): T;
```

A deep copy of plain data and dates. It works on the reactive data of Vue, where `structuredClone()` fails. `unwrap` is called with each value before it is copied. Take it for the copy that [`rebase()`](/forms/saving-edits#after-a-successful-save-rebase) needs.

## Options, lists and tags

For an input of your own that shows choices. The guide is [Choices, Lists and Tags](/forms/choices).

### `resolveOptions()` {#resolveoptions}

```typescript
function resolveOptions(
  prop: TAtscriptAnnotatedType,
  scope: object,
  labelsFrom?: TAtscriptAnnotatedType,
  t?: UiT,
  text?: UserTextT,
): TFormEntryOptions[] | undefined;

type TFormEntryOptions =
  | {
      key: string;
      label: string;
      value?: string | number | boolean;
      /** A sentence that explains the option, shown by radio buttons. */
      description?: string;
      /** The heading that the option stands under. */
      group?: string;
    }
  | string;
```

The choices of a field: from `@ui.form.fn.options`, else from `@ui.form.options`, else the values of its type (`'open' | 'paid'`, or Yes and No of a boolean). `undefined` when it has none. A dictionary is not asked: see [`valueHelpSource()`](/api/ui-value-help#valuehelpsource).

`scope` is what a [function of the type](/api/ui-fns#tfnscope) gets. Pass `field.labelsFrom` as `labelsFrom`. `t` words Yes and No, `text` translates the labels and descriptions of the type.

```typescript
function optKey(opt: TFormEntryOptions): string;
function optLabel(opt: TFormEntryOptions): string;
/** The sentence that explains the option; `undefined` without one. */
function optDescription(opt: TFormEntryOptions): string | undefined;
/** What your input has to store: `3` or `true`, not `"3"`. */
function optionValue(opt: TFormEntryOptions): string | number | boolean;
/** The label of a stored value; `undefined` when no option has it. Takes a column or `{ options }`. */
function optionLabel(
  holder: { options?: readonly TFormEntryOptions[] },
  value: unknown,
): string | undefined;
/** The options of `@ui.form.options`; `[]` for none. `t` translates the labels. */
function parseStaticOptions(value: unknown, t?: UserTextT): TFormEntryOptions[];
```

::: warning Store `optionValue()`, not the key
A key is always a text. A select over `1 | 2` that stores `"1"` is refused at the submit.
:::

### `groupOptions()` {#groupoptions}

```typescript
function groupOptions(options: readonly TFormEntryOptions[] | undefined): OptionGroup[];

interface OptionGroup {
  /** The heading. Missing for options without a group. */
  group?: string;
  options: TFormEntryOptions[];
}
```

The options in the parts that a list shows. A group stands where its first option does and has all its options, in their order. Options without a group stay where they are, between the groups. When no option has a group, the result is one part without a heading; for no options it is `[]`.

```typescript
groupOptions([
  "Anywhere",
  { key: "ber", label: "Berlin", group: "Germany" },
  { key: "ams", label: "Amsterdam", group: "Netherlands" },
  { key: "ham", label: "Hamburg", group: "Germany" },
]);
// [
//   { options: ["Anywhere"] },
//   { group: "Germany", options: [Berlin, Hamburg] },
//   { group: "Netherlands", options: [Amsterdam] },
// ]
```

### `extractLiteralOptions()` {#extractliteraloptions}

```typescript
function extractLiteralOptions(
  prop: TAtscriptAnnotatedType,
  outer?: TAtscriptAnnotatedType,
  t?: UiT,
  text?: UserTextT,
):
  | { key: string; label: string; value: string | number | boolean; description?: string }[]
  | undefined;

/** The type is a union of values only, such as `'open' | 'paid'`. A boolean is none. */
function isPureLiteralUnion(prop: TAtscriptAnnotatedType): boolean;

/** `{ true: "Yes", false: "No" }`, in English. */
const DEFAULT_BOOLEAN_LABELS: Readonly<{ true: string; false: string }>;
```

Only the choices that the type itself has, without its annotations for options. `null` is no choice. `outer` is the list or union around the type, whose `@ui.literalLabel` counts too.

### Keys in a list or a tags input {#list-keys}

```typescript
/** The options whose label contains the text, without regard to case and accents. */
function matchingOptions(
  options: readonly TFormEntryOptions[],
  text: string,
): readonly TFormEntryOptions[];

/** The new marked index after ArrowUp, ArrowDown, Home or End; `undefined` for another key. `-1`: none is marked. */
function moveInList(key: string, at: number, count: number): number | undefined;

/** The list with the typed tag, as a number in a list of numbers. `undefined` when the tag is there and may not repeat. */
function addTag(
  items: readonly (string | number)[],
  text: string,
  field: Pick<FormArrayFieldDef, "numericItems" | "uniqueItems"> | undefined,
): (string | number)[] | undefined;

/** What a key does in the text input behind the tags. */
function keyInTags(
  key: string,
  at: { marked: number | undefined; count: number; atStart: boolean; rtl?: boolean },
): TagsKey;

interface TagsKey {
  marked: number | undefined;
  /** The index of the tag to remove. */
  remove?: number;
  /** The text input must not get the key. */
  handled: boolean;
}
```

For `keyInTags()`, `atStart` says that the caret is at the start of the text. Only then Backspace, Delete and the arrows reach the tags.

## Labels

### `variantLabel()` {#variantlabel}

```typescript
function variantLabel(variant: FormUnionVariant, t: UiT, text?: UserTextT): string;
```

The name of a [variant](#formunionvariant) in the language of the app, with its number: "1. Card". `t` comes from `useAsLocale()`, `text` from `useAsModelTexts()` of the form package. Guide: [Your Own Array, Union or Tuple](/forms/own-structures#a-union).

### `resolveSingularLabel()` {#resolvesingularlabel}

```typescript
function resolveSingularLabel(
  meta: TAtscriptAnnotatedType | undefined,
  t?: UiT,
  text?: UserTextT,
): string;
```

The word for one item of a list, for a button such as "Add line": `@ui.form.label.singular`, else "item".

### `formatIndexedLabelParts()` {#formatindexedlabelparts}

```typescript
function formatIndexedLabelParts(
  label: string | undefined,
  arrayIndex: number | undefined,
): { base: string; suffix?: string } | undefined;
```

The title of a row in two parts: `("line", 0)` gives `{ base: "Line", suffix: "#1" }`. Without an index there is no `suffix`, and without both the result is `undefined`.

## For adapters

Exported for the packages for Vue and React, and for an adapter of your own. An app does not need them.

| Export                       | What it does                                                                            |
| ---------------------------- | --------------------------------------------------------------------------------------- |
| `buildUnionVariants`         | the variants of a union type, as `createFormDef()` makes them                           |
| `isContainerKind`            | whether a kind of type is `object`, `array` or `tuple`                                  |
| `isExactNumberText`          | whether a type is a `decimal` or a `long`                                               |
| `extractFieldLiteralOptions` | `extractLiteralOptions()`, also for a list of such values                               |
| `iteratePathAncestors`       | a path and all above it: `a.b.c`, `a.b`, `a`                                            |
| `collectDirtyPaths`          | all paths for which `isPathDirty()` is `true`, as a set                                 |
| `unionVariantChanged`        | whether a union has another variant in one record than in another                       |
| `childFields`                | the fields directly below a field                                                       |
| `heldOptions`                | the options that the values of a multi-select stand for                                 |
| `isTriState`                 | whether an input can show "Not set"                                                     |
| `numberStep`                 | the `step` for a number input of the browser                                            |
| `soleRow`                    | the one row that holds a value                                                          |
| `tagItem`, `tagItems`        | a typed text as an item of a list, and a list without empty ones                        |
| `deleteByPath`               | removes a key, where [`setByPath()`](/api/ui#getbypath) would leave it with `undefined` |
