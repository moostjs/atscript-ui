# @atscript/ui

Framework-agnostic core for type-driven UIs. Reads compiled Atscript metadata, builds form and table definitions, exposes a pluggable field resolver, validators, value-help, and a battery of pure utilities consumed by every Vue package. No Vue, no React — plain TypeScript.

## Contents

- [Plugin](#plugin)
- [Form types](#form-types)
- [Form factories](#form-factories)
- [Optional fields](#optional-fields)
- [Table types](#table-types)
- [Table factory](#table-factory)
- [Navigate action hrefs](#navigate-action-hrefs)
- [Model nav routes](#model-nav-routes)
- [Field resolver](#field-resolver)
- [Annotation key constants](#annotation-key-constants)
- [Validators](#validators)
- [Form diff engine](#form-diff-engine)
- [Path utilities](#path-utilities)
- [Value-help](#value-help)
- [Grid layout](#grid-layout)
- [Decimal helpers](#decimal-helpers)
- [Column helpers](#column-helpers)
- [Error map utilities](#error-map-utilities)
- [Type guards](#type-guards)
- [Misc utilities](#misc-utilities)
- [Client factory](#client-factory)
- [Meta cache](#meta-cache)
- [UI texts](#ui-texts)

## Plugin

`@atscript/ui/plugin` exposes the build-time plugin that registers every static `@ui.*` annotation key. Wire it in `atscript.config.ts`:

```typescript
import uiPlugin from "@atscript/ui/plugin";

export default {
  plugins: [uiPlugin()],
};
```

For dynamic `@ui.fn.*` and `@ui.form.validate`, also register [`@atscript/ui-fns/plugin`](/api/ui-fns).

## Form types

### `FormDef`

Complete form definition produced by `createFormDef(type)`.

```typescript
interface FormDef {
  type: TAtscriptAnnotatedType;
  rootField: FormFieldDef;
  fields: FormFieldDef[];
  flatMap: Map<string, TAtscriptAnnotatedType>;
  /** Since 0.1.170: `type` was served already translated (`deserializeServedType`) — a renderer does not translate its texts again. */
  served?: true;
  /** Since 0.1.205: built with `createFormDef(type, { mode: "edit" })` — the form edits a stored record, so an emptied optional field holds its empty value ([`emptiedValue`](#emptiedvalue-field-opts)). Root def only. */
  edit?: true;
}
```

### `FormFieldDef`

Thin pointer to one atscript prop. Metadata lives on `prop.metadata` and is resolved on demand.

```typescript
interface FormFieldDef {
  /** Dot-separated path relative to the parent data container. `""` = root. */
  path: string;
  /** The prop the field edits — on a create form an optional view of a `@db.default*` one (since 0.1.206). */
  prop: TAtscriptAnnotatedType;
  /** Render-kind: structural names (`array`, `object`, `union`, `tuple`) or primitive override from `@ui.form.type`. */
  type: string;
  /**
   * Optional `@ui.form.type` / `@ui.type` override that lets a structured kind
   * (`array`, `object`, `union`, `tuple`) dispatch to a different built-in
   * renderer in the `:types` map. Reserved for built-in ids — custom
   * components are wired via `@ui.form.component` + `:components`.
   */
  customType?: string;
  /**
   * `@ui.form.component` — the name of the component that renders the field
   * (`components[name]`), read once while the def is built. A renderer passes
   * the field to `resolveComponent`. Since 0.1.208.
   */
  component?: string;
  phantom: boolean;
  name: string;
  /** True when no `ui.fn.*` keys exist on the prop — perf flag. */
  allStatic: boolean;
  /** `@ui.form.pushDown` — render below the submit button instead of in the main grid. */
  pushDown: boolean;
  /**
   * Value-help target for an FK field, resolved once by `extractValueHelp()`
   * while the def is built (since 0.1.134). `undefined` for non-FK fields.
   * Renderers read this instead of re-walking the annotations per mount —
   * `<AsField>` forwards it to the control as the `valueHelp` prop.
   */
  valueHelpInfo?: ValueHelpInfo;
  /**
   * Set on an object property (at any depth: a nested object, an object row
   * of an array) the form renders as a value-help picker — the `ref` picker,
   * or a dropdown / radio group of the dictionary. A new form leaves it
   * unset; left unpicked, a required one fails with code `REQUIRED`. Not set
   * on an array item, a tuple position, a union-typed field or a reference
   * whose `@ui.type` / `@ui.form.type` names anything but `ref` / `select` /
   * `radio` (`@ui.form.component` keeps it a picker). Since 0.1.198.
   */
  picker?: true;
  /**
   * Set for a field the server owns: `@db.column.derived`, `@db.compute` or
   * `@db.compute.host` (read from the type), a field `opts.metaFields` marks
   * `readOnly` that the form never writes (since 0.1.205), a field a compiled
   * `@db.view.writable` view declares itself (since 0.1.204), an
   * `@db.onUpdate.now` / `.inc` field in an edit form (`opts.mode: "edit"`),
   * or a field the form's write may not set — `@db.writable.update` in a
   * create form, `@db.writable.create` in an edit form (since 0.1.209).
   * Every field below a derived object, array, tuple or union is derived too
   * (since 0.1.211). `<AsField>` renders it read-only with no required
   * marker; validators skip it, and `buildFormDiff` leaves it out (never a
   * change, never sent). Since 0.1.144.
   */
  derived?: true;
  /**
   * The enclosing prop whose `@ui.literalLabel` labels also apply: the array
   * prop of an item field (`flags: boolean[]`) or the union prop of a variant
   * (`active: boolean | null`). Set only when that prop declares labels.
   * Since 0.1.165.
   */
  labelsFrom?: TAtscriptAnnotatedType;
}
```

### `FormArrayFieldDef`, `FormObjectFieldDef`, `FormUnionFieldDef`, `FormTupleFieldDef`

Extended field defs for structural kinds.

```typescript
interface FormArrayFieldDef extends FormFieldDef {
  itemType: TAtscriptAnnotatedType;
  itemField: FormFieldDef;
  /** `@expect.array.uniqueItems` — its own, or its union's on a `T[] | null` variant: a free-entry control refuses a duplicate. Since 0.1.208. */
  uniqueItems: boolean;
  /** The items are numbers: a free-entry control converts the typed text. Since 0.1.208. */
  numericItems: boolean;
}

interface FormObjectFieldDef extends FormFieldDef {
  objectDef: FormDef;
}

interface FormUnionFieldDef extends FormFieldDef {
  unionVariants: FormUnionVariant[];
}

interface FormTupleFieldDef extends FormFieldDef {
  itemFields: FormFieldDef[];
}
```

### `FormUnionVariant`

One branch of a union.

```typescript
interface FormUnionVariant {
  label: string;
  /** Since 0.1.170: the `@meta.label` text `label` ends with — translate it at render time (`userText`). */
  labelText?: string;
  /** Since 0.1.165: the UI text code of a generated type name ("1. String" → `UI_FORM_TYPE_STRING`); render it in the UI locale. */
  labelCode?: AsUiMessageCode;
  type: TAtscriptAnnotatedType;
  /** Pre-built FormDef for object variants. */
  def?: FormDef;
  /** Pre-built field def for primitive variants. */
  itemField?: FormFieldDef;
  /** "string" | "number" | "boolean" for primitive variants. */
  designType?: string;
}
```

### `TFormAction`

```typescript
interface TFormAction {
  id: string;
  label: string;
}
```

### `getDeclaredFormActions(def)` / `getDeclaredFormAction(def, id)`

```typescript
interface FormActionInfo {
  id: string;
  /** A `@wf.action.withData` action: it carries the form's data. */
  withData: boolean;
}

function getDeclaredFormActions(def: FormDef): FormActionInfo[];
function getDeclaredFormAction(def: FormDef, id: string): FormActionInfo | undefined; // since 0.1.208
```

The actions a form declares — `@ui.form.action` and `@wf.action.withData` ids across its fields. `getDeclaredFormAction` is the one `id`, `undefined` when the form declares none: what `<AsForm>` emits `action` or `unsupported-action` on, and what `useWfForm`'s `supportsAction` / `dispatchAction` gate and route on.

### `TFormEntryOptions`

A select/radio option — plain string or `{ key, label }` pair.

```typescript
type TFormEntryOptions = { key: string; label: string } | string;
```

## Form factories

### `createFormDef(type, opts?)`

Builds a `FormDef` from an annotated type. Walks props, pre-resolves structural sub-defs, and caches the flat map.

```typescript
function createFormDef(type: TAtscriptAnnotatedType, opts?: CreateFormDefOptions): FormDef;

interface CreateFormDefOptions {
  versionColumn?: string;
  /** `meta.fields` of the `/meta` the type came from: a field it marks `readOnly` (`@atscript/db` 0.1.209) is `derived` unless the form writes it. Since 0.1.147; reads `readOnly` since 0.1.205 (`computed` before). */
  metaFields?: Record<string, { readOnly?: boolean }>;
  /** `"edit"` — `@db.onUpdate.now` / `.inc` and `@db.writable.create` fields are marked `derived`, and `FormDef.edit` is set (an emptied optional field holds its empty value; since 0.1.205). Default `"create"` — a `@db.default*` field is optional (since 0.1.206), a `@db.writable.update` field `derived` (since 0.1.209). Since 0.1.154. */
  mode?: "create" | "edit";
}
```

When `opts.versionColumn` is supplied, the matching prop is excluded from the returned `fields[]` (so `AsForm`'s renderer doesn't paint it) but remains in `flatMap` and in the form's underlying data wrapper. This is the contract OCC needs: hide the version input from users while keeping the value in the wire payload so the server can lift it into `$cas`. Pass `meta.versionColumn` directly — it is the logical field name (see [`MetaResponse`](#metaresponse)). With `mode: "edit"` it defaults to the top-level `@db.column.version` field, so an edit form built straight from the type hides it too. Since 0.1.164.

Navigation fields (`@db.rel.from` / `@db.rel.to` / `@db.rel.via`, and `@db.rel.store` since 0.1.190) are left out of the form: they hold related rows, not data the row's own form edits. Annotate one with any `@ui.form.*` (e.g. `@ui.form.order`) to include it — an included navigation object renders as a section, and its changes are nested writes to the related table. A skipped navigation field is also skipped by the [form validator](#validators), and its loaded rows are never sent: not by `buildFormDiff` (at any depth), not in `AsForm`'s `submit` data. Since 0.1.164.

### `omitSkippedNavFields(def, data)`

A deep copy of form data (the unwrapped domain value) without the navigation fields `def` leaves out, at any depth. Returns `data` itself when there are none. Use it when you send form data yourself instead of through `AsForm`'s `submit` event or `buildFormDiff`, which apply it already. Since 0.1.164.

```typescript
function omitSkippedNavFields<T>(def: FormDef, data: T): T;
```

### `omitDerivedFields(def, data)`

Form data (the unwrapped domain value) without the root fields `def` marks [`derived`](#formfielddef): the fields the server owns and drops from a write (or refuses). A copy when it removes something (only the objects on a removed path are copied; the rest is shared with `data`), else `data` itself. `AsForm`'s `submit` data (and an action's) applies it; use it when you send form data yourself. Since 0.1.205.

```typescript
function omitDerivedFields<T>(def: FormDef, data: T): T;
```

### `formPayload(def, data)`

What a form sends of its data (the unwrapped domain value, normalized) — `AsForm`'s `submit` data and an action's: [`omitSkippedNavFields`](#omitskippednavfields-def-data), then [`omitDerivedFields`](#omitderivedfields-def-data). Since 0.1.208.

```typescript
function formPayload<T>(def: FormDef, data: T): T;
```

Recursive types (a tree's `children: Node[]`, mutual references, a union containing the type itself) are supported at any depth: the nested defs repeat instead of expanding forever, and an object reached again inside itself renders as a nested object field rather than inline. Since 0.1.164.

A `@db.column.derived` field (a top-level column the server computes from a `@db.json` leaf) needs no option: `createFormDef` reads the annotation from the type — `/meta` keeps it in the serialized type since `@atscript/db` 0.1.142 — and sets [`FormFieldDef.derived`](#formfielddef). `<AsField>` renders the field read-only with no required marker, the [validators](#validators) never fail it (a required derived field left empty on a create form passes), and `buildFormDiff` never sends it. Since 0.1.144.

A view's computed column (`@db.compute`) and host-computed field (`@db.compute.host`) get the same treatment from the type: `@atscript/db` 0.1.205+ serves them as `db.compute: true` and `db.compute.host: [inputs]`. Since 0.1.203.

Pass `opts.metaFields: meta.fields` for every form over a `/meta` type. `/meta` marks [`fields[path].readOnly`](https://db.atscript.dev/http/crud#meta-read-only) (`@atscript/db` 0.1.209) on every field a write never stores: a `@db.column.derived`, `@db.compute` or `@db.compute.host` field, a [writable view](https://db.atscript.dev/http/writable-views)'s own fields (join columns, aliases) — read through the view, never written to its table — and the fields a permission layer lets the caller read but not write. With `metaFields` such a field is `derived`: read-only, never required (a create form may leave it out), never validated (a loaded value the user cannot fix never blocks the submit), never sent (create payload, update or patch) and left out of change tracking. A read-only field the form writes itself stays an ordinary field, validated and sent — one a pick fills ([`@ui.valueHelp.fill`](/forms/references#a-pick-fills-other-fields-ui-valuehelp-fill)), one `@ui.form.fn.value` computes, one `@ui.form.fn.readonly` can make editable — and the server drops the key: a pick keeps updating a writable view's join column shown next to the code. Since 0.1.205 (before, `metaFields` read `computed`: see [upgrading](/guide/installation#ecosystem-versions)).

A `@meta.readonly` your model declares is a display flag, with or without `metaFields`: the field renders read-only, but it is validated (`@meta.required` included) and sent when it changes — app code may set it (an action writing `data.status`). If the server fills such a field (in the controller's [`onWrite`](https://db.atscript.dev/http/customization#onwrite), say), make it optional, give it a `@db.default*`, or pin its value with a permission overlay: as a required field, a create form left without it fails. Since 0.1.205 (before, a top-level one on a form with `metaFields` was never required or validated).

A form built from a writable view's type compiled into the client — no `/meta`, so no `metaFields` — reads the view's own fields from the type itself: a top-level field the view declares rather than inherits from its table (a join column, an alias, a computed or host-computed field) is `derived` as above — read-only, never required, never validated, never sent. The fields it inherits from its table stay editable, and a field the form writes stays an ordinary one, as above. Since 0.1.204.

Pass `opts.mode: "edit"` for a form that edits a stored row. An `@db.onUpdate.now` field — `number.timestamp.updated`, which also carries `@db.default.now` — is set by the server on every update and replace, and a value the client sends is ignored, so an edit form marks it `derived` too: read-only, never validated, never sent. This applies at any depth (embedded objects, array items, `T | null`) — but not to a field that references another one (`updatedAt: Order.updatedAt`), an element of an array of numbers, or a field below a tuple or a union of several types: the server stores those as sent, so they stay editable and validated. In a create form (the default) the field stays editable: with `@db.default.now` it may be left empty (the server fills it, like `number.timestamp.created`); a bare `@db.onUpdate.now` without a default is required on insert. `/meta` keeps the annotation since `@atscript/db` 0.1.156. Since 0.1.154.

A create form (the default) makes a field the database fills when an insert leaves it out — every `@db.default*`, the fields `@atscript/db` makes optional on insert — an optional field, declared optional or not: its [`FormFieldDef.prop`](#formfielddef) is a view of the type's prop with `optional: true` (the type itself is unchanged), so it is offered, [emptied](#emptiedvalue-field-opts) and validated as an optional field, and a create leaves it out while it is unset. This applies at any depth (embedded objects, object rows of an array, `T | null`), but not to a field that references another one, an array element, or a field below a tuple or a union of several types — the database fills none there. An edit form leaves such a field as its type declares it. Compiled and served (`/meta`) types alike. See [Fields the database fills](/forms/validation#fields-the-database-fills). Since 0.1.206.

An edit form also sets [`FormDef.edit`](#formdef): an optional field the user empties holds its empty value — `""`, `null` or `false`, see [`emptiedValue`](#emptiedvalue-field-opts) — so a whole-record update clears it as well as a patch does. Without `mode: "edit"` it is `undefined`: [`buildFormDiff`](#buildformdiff-def-baseline-current-opts) still sends `null` for a stored value, but a whole-record update leaves the field unchanged. Since 0.1.205.

An `@db.onUpdate.inc` change counter (`@atscript/db` 0.1.162+) — a top-level integer the server starts at `0` and increments on every update and replace, ignoring a sent value — gets the same treatment: `derived` in an edit form; editable in a create form, where it may be left empty (the server starts it at `0`). Since `@atscript/ui` 0.1.159.

#### A form per write mode {#a-form-per-write-mode}

A field written in one kind of write only — [`@db.writable.create`](https://db.atscript.dev/api/write-lifecycle) (set by the insert, never changed after) or `@db.writable.update` (never set by the insert, written by updates), `@atscript/db` 0.1.213 — is [`derived`](#formfielddef) in the form whose write may not set it: a `@db.writable.update` field in a create form (the default), a `@db.writable.create` field in an edit form (`mode: "edit"`). An object field with the flag is one read-only section there, never rendered inline: its leaves do not carry the flag. Every field inside such a section — or any derived object, array, tuple or union — is `derived` too, so it is never validated, live or at submit (since 0.1.211; before, a renderer validated those fields live, and after a failed submit they showed errors nobody could fix). So a required update-only field without a default does not block a create form, and a pick never [fills](/forms/references#a-pick-fills-other-fields-ui-valuehelp-fill) it; [`createFormData`](#createformdata-type-resolver) leaves the update-only fields unset. In the other form the field is an ordinary one, though an absent update-only value passes the [validators](#validators). `/meta` serves both annotations, so a served type reads the same; the server drops such a value or, with `unwritable: "reject"`, refuses it with a `FIELD_NOT_WRITABLE` entry at the field — mapped onto the field like any other [server field error](/forms/validation#external-errors). Since 0.1.209.

A form built without `mode` is a create form, so a workflow or action input form holds a `@db.writable.update` field read-only and never sends it — when its input type carries the flag: an interface that `extends` a table or an `annotate … as` copy of one (a field reference does not carry it).

```ts
// An edit form
formDef.value = createFormDef(deserializeServedType(meta.type), {
  mode: "edit",
  versionColumn: meta.versionColumn,
  metaFields: meta.fields,
});
```

See the [Edit forms with optimistic concurrency](/tables/edit-form-occ) pattern guide for the end-to-end flow.

### `buildUnionVariants(type)`

Returns the variant list for a union prop — used internally by `createFormDef` for union fields and union array items.

```typescript
function buildUnionVariants(type: TAtscriptAnnotatedType): FormUnionVariant[];
```

### `createFormData(type, resolver?, opts?)` {#createformdata-type-resolver}

Creates the wrapped data container `{ value: domainData }` populated from atscript defaults and `@meta.default`. The optional `resolver` (`TFormValueResolver`) overrides the per-field defaulting strategy.

Since 0.1.197 a scalar property of an object in `type` that the form renders as a value-help picker (`@db.rel.FK`, `@ui.valueHelp`) is left unset unless the resolver gives it a value — a plain field's `0` / `""` is no valid key. `type` itself, array items, tuple positions and union-typed fields keep their structural value. See [References — in a new form](/forms/references#in-a-new-form).

Since 0.1.206 a property the database fills when an insert leaves it out (`@db.default*`) is left unset the same way — not below a tuple or a union of several types built here, where the database fills none. `createFormData` builds a new record's data whatever the form's mode, so an edit form's `reset()` leaves such a field unset too. See [Fields the database fills](/forms/validation#fields-the-database-fills).

Since 0.1.209 a number property the form renders as a date or time input — `number.timestamp`, or a number with `@ui.form.type` / `@ui.type` `'date'`, `'datetime'` or `'time'` (the field type `createFormDef` gives it) — is left unset the same way, at any depth: its `0` would be the epoch instant, which the input shows as no date. Since 0.1.211 so is a string the form renders as one — `string.date`, `string.isoDate`, or a string with such a declared type: its `""` is no date either, and a required one would fail its date format rather than as `REQUIRED`. A required `T | null` of one (`number.timestamp | null`, `string.date | null`) starts `null`, its empty value. Since 0.1.211 a date or time input at a position of a tuple built here starts unset too, the position kept — `undefined` (`null` for a `T | null`): a required `[number.timestamp, number.timestamp]` starts `[undefined, undefined]`, refused until both are picked (it started `[0, 0]`, shown empty yet valid); the tuple's other positions keep their value. A plain number keeps its `0`, a plain string its `""`. `opts.added` marks `type` as a value a form adds — an array item, a tuple position, a union variant switched to — so `type` itself, such a number, starts unset too. `<AsForm>` sets it on every add except where only the value shows what was added, which keeps its `0`: an optional field switched on (the technical mode's placeholder), an optional union's variant, an array's union item (its variant is read off the value). A `@db.writable.update` property is left unset too, whatever its default: an insert never sets it (see [A form per write mode](#a-form-per-write-mode)).

```typescript
function createFormData<T extends TAtscriptAnnotatedType>(
  type: T,
  resolver?: TFormValueResolver,
  opts?: { added?: boolean },
): { value: TAtscriptDataType<T> };
```

### `createFormValueResolver(data?, context?)`

Returns a value resolver that reads `@meta.default` or `@ui.form.fn.value`, given a scope.

```typescript
type TFormValueResolver = (prop: TAtscriptAnnotatedType, path: string) => unknown;

function createFormValueResolver(
  data?: Record<string, unknown>,
  context?: Record<string, unknown>,
): TFormValueResolver;
```

## Optional fields

How a form offers an optional scalar field (`name?: T`): the business and technical modes. Narrative: [Optional fields](/forms/validation#optional-fields). Since 0.1.205; all re-exported by `@atscript/vue-form`.

### `TOptionalMode`

```typescript
type TOptionalMode = "business" | "technical";
```

`"business"` (the default): a plain input, as for a required field — no unset ×, no "Not set" placeholder. `"technical"`: the tri-state — "Not set" until the user switches the field on, an unset × while it holds a value.

### `setDefaultOptionalMode(mode)` / `getDefaultOptionalMode()`

```typescript
function setDefaultOptionalMode(mode: TOptionalMode): void;
function getDefaultOptionalMode(): TOptionalMode; // "business" unless set
```

The app-wide mode. Call `setDefaultOptionalMode` once at startup, next to `createDefaultTypes()` — module state, like [`setDefaultClientFactory`](#client-factory). A form's `optional-mode` and a field's `@ui.form.optionalMode` take precedence.

### `resolveOptionalMode(field, formMode?)`

```typescript
function resolveOptionalMode(field: FormFieldDef, formMode?: TOptionalMode): TOptionalMode;
```

The mode of an optional field: its own `@ui.form.optionalMode` ▸ `formMode` (the form's `optional-mode`) ▸ the app-wide default. An object, array (multiselect and tags included), tuple or union field is always `"technical"`. `<AsField>` hands the result to components as `optionalMode`; call it in a form renderer of your own.

### `emptiedValue(field, opts)`

```typescript
function emptiedValue(
  field: FormFieldDef,
  opts?: { mode?: TOptionalMode; edit?: boolean },
): unknown;
```

The value an input of `field` writes when the user empties it — the rule, per input and form: [Emptied inputs](/forms/validation#emptied-inputs). `mode` is the field's [`resolveOptionalMode`](#resolveoptionalmode-field-formmode) (`"business"` when left out), `edit` the form's [`FormDef.edit`](#formdef) (`false` when left out); both matter for an optional field only. A required boolean empties to `false` since 0.1.208 (was `null`). `<AsField>` hands it to components as `emptiedValue`.

### `isFieldRequired(field, opts?)`

```typescript
function isFieldRequired(
  field: FormFieldDef,
  opts?: { mode?: TOptionalMode; edit?: boolean; readonly?: boolean; variant?: FormFieldDef },
): boolean;
```

Whether `field` shows as required — the `*` of its label and `aria-required` (since 0.1.208): the value the field is left with once emptied is one the validator refuses — the rule, per kind of field: [The required marker](/forms/validation#the-required-marker). `mode` is the field's [`resolveOptionalMode`](#resolveoptionalmode-field-formmode), `edit` the form's [`FormDef.edit`](#formdef) (both for its [`emptiedValue`](#emptiedvalue-field-opts)), `readonly` the read-only state the field shows (`@ui.form.fn.readonly`, an enclosing field's lock; `@meta.readonly` when left out), `variant` the variant a union shows. `<AsField>` hands the result to components as `required` — `AsUnion` its variant's; call it in a form renderer of your own (below `<AsForm>`, `useAsData()` gives the form's `optionalMode` and `edit`).

### `normalizeLoadedEmpty(def, value, opts?)`

```typescript
function normalizeLoadedEmpty(
  def: FormDef,
  value: unknown,
  opts?: { mode?: TOptionalMode; edit?: boolean },
): void;
```

Rewrites, in place, a `""` that loaded data holds on an optional scalar field whose type refuses `""` (an e-mail, a pattern, a number, a date, a selection, a key) to the field's [`emptiedValue`](#emptiedvalue-field-opts): `null` on a business edit form, the key removed on a create form or in the technical mode. A plain text field that accepts `""` keeps it, and a union field is left as it is; nested objects, array rows, tuples and union variants are walked. `value` is the unwrapped domain data, `mode` the form's optional mode, `edit` its [`FormDef.edit`](#formdef). `<AsForm>` runs it whenever its data arrives, before change tracking takes its baseline; call it in a form renderer of your own. Since 0.1.205.

## Table types

### `TableDef`

Complete table definition built by `createTableDef(meta, type)`.

```typescript
interface TableDef {
  type: TAtscriptAnnotatedType;
  columns: ColumnDef[];
  flatMap: Map<string, TAtscriptAnnotatedType>;
  /** Readable `meta.fields` paths — the gate for `@ui.table.selectWith` / `alwaysSelected`; includes `@ui.table.exclude` fields, excludes `writeOnly` ones (since 0.1.141). */
  fetchableFields: Set<string>;
  primaryKeys: string[];
  /** Preferred row identifier for URL/wire addressing. */
  preferredId: string[];
  /** `preferredId` + every delegated action's `idMap` path — the fields action identifiers are built from. Equals `preferredId` when no action has an `idMap`. Since 0.1.147. */
  identifierFields: string[];
  /** Mirrors `MetaResponse.versionColumn` — name of the OCC version column when the table opts into `@db.column.version`. */
  versionColumn?: string;
  /** The label of the table's own rows: the field its type's `@ui.dict.label` marks (one the caller can read) and its arrangement. Since 0.1.208. */
  label?: ValueLabel;
  crud: TCrudPermissions;
  canRemove: boolean;
  actions: TableActionsModel;
  searchable: boolean;
  vectorSearchable: boolean;
  searchIndexes: SearchIndexInfo[];
  relations: RelationInfo[];
}
```

`createTableDef` propagates `versionColumn` from the meta envelope and skips the matching entry from `def.columns`, so filter/sort/column-picker dialogs ignore the version column automatically — see [Edit forms with optimistic concurrency](/tables/edit-form-occ).

### `ColumnDef`

A single column definition built from field metadata + annotations.

```typescript
/** The currency / unit / precision fields are `MeasurementInfo`'s (see Misc utilities). */
interface ColumnDef extends MeasurementInfo {
  path: string;
  label: string;
  type: string;
  /**
   * Scalar storage kind of the value — what the server's filter guard checks,
   * derived from the atscript type by `createTableDef`. Filter UIs and the
   * query builder read it to pick the filter kind (a `timestamp` gets a
   * date-time filter) and to encode values. `undefined` for arrays, objects,
   * JSON and mixed unions: no coercion. Since 0.1.148.
   */
  valueKind?: ColumnValueKind;
  component?: string;
  /** Extra sibling leaf paths to fetch when this column is visible — `@ui.table.selectWith`'s, the `@ui.valueLabel` text and (since 0.1.208) the currency / unit `.ref` siblings; see [Custom Cells](/tables/custom-cells). */
  selectWith?: string[];
  sortable: boolean;
  /** Value comparisons accepted (the server's `filterable`). */
  filterable: boolean;
  /** The operators accepted when fewer than the type takes: an adapter's list (also on a `filterable` column, `@atscript/moost-db` 0.1.196+), or `["$exists"]` on a JSON-stored column. Absent: no restriction. Since 0.1.139. */
  filterOps?: string[];
  /** `true` for an optional prop, and (since 0.1.165) for a type with a `null` member (`T | null`). */
  nullable: boolean;
  visible: boolean;
  width?: string;
  /** `@ui.table.fill`: the column takes the spare width of a wide table; its width is its minimum. The first visible one in display order wins. Set only when `true`. Since 0.1.201. */
  fill?: boolean;
  maxLen?: number;
  order: number;
  /** A literal union's options and (since 0.1.165) a boolean's — `true` / `false`, labelled Yes / No unless `@ui.literalLabel` says otherwise. `value` (since 0.1.148) is the typed literal — `true`, `3` — that a filter sends; `key` is its string form. Always set by `createTableDef`; a hand-built column may omit it. */
  options?: { key: string; label: string; value?: string | number | boolean }[];
  valueHelpInfo?: ValueHelpInfo;
  /** `@ui.valueLabel`: the value is a code shown with the text the row holds at `path` (a sibling, joined to `selectWith`) — `arrangeText(code, text, arrangement)`. Sorting and filtering stay on the code. Since 0.1.190. */
  valueLabel?: { path: string; arrangement: ValueLabelArrangement };
  /** Distinct-values picker (`@ui.valueHelp.distinct`): the table's own controller answers the values of `field`. Since 0.1.148. */
  distinct?: { url: string; field: string };
  /** Synthesised columns (e.g. row-actions) — locked chrome, excluded from `columnNames`. */
  fixed?: boolean;
}
```

### `ColumnValueKind`

Since 0.1.148.

```typescript
type ColumnValueKind =
  | "string" // string
  | "date" // string.date (stored as `YYYY-MM-DD`)
  | "isoDate" // string.isoDate (stored as an ISO date-time string)
  | "number" // number, float
  | "integer" // number.int (or @expect.int / @db.default.increment / now / agg.count)
  | "decimal" // decimal (strings end to end)
  | "long" // long (integer text end to end; since 0.1.205)
  | "timestamp" // number.timestamp (epoch milliseconds)
  | "boolean";
```

A union whose non-null members agree on one kind takes it (`1 | 2` is `number`, `'a' | 'b' | null` is `string`); anything else has none. See [Filterable columns](/tables/filtering#storage-kind-valuekind).

### Numeric kinds and exact numbers

```typescript
/** "number", "integer", "decimal" and "long" — a decimal or long value is exact numeric text. */
const NUMERIC_VALUE_KINDS: ReadonlySet<ColumnValueKind>;
/** Plain decimal-number text: "12", "-0.5", "1e3" — not "Infinity", "0x1" or "1_000". */
function isNumericText(raw: string): boolean;
/** Numeric text typed for a field of `valueKind`, or `undefined` when it is no value of it. */
function coerceNumericText(raw: string, valueKind?: ColumnValueKind): string | number | undefined;
/** Orders two decimals or longs by value: negative, 0, positive; NaN when either is no number. */
function compareExact(a: unknown, b: unknown): number; // re-exported from @atscript/db/meta
```

`coerceNumericText` is how filters and value-help searches type what the user typed: an `integer` takes whole numbers, a `decimal` keeps the trimmed text, a `long` takes integer text within the 64-bit range as canonical text (`" +007 "` → `"7"`), any other kind a finite number. Never send a `decimal` or `long` through `Number()`: past 15 significant digits it rounds. Since 0.1.205.

### `MetaResponse`

The payload returned by the `moost-db` `/meta` endpoint.

```typescript
interface MetaResponse {
  searchable: boolean;
  vectorSearchable: boolean;
  searchIndexes: SearchIndexInfo[];
  primaryKeys: string[];
  preferredId: string[];
  versionColumn?: string;
  crud: TCrudPermissions;
  actions: TDbActionInfo[];
  relations: RelationInfo[];
  fields: Record<string, FieldMeta>;
  type: TSerializedAnnotatedType;
}

interface FieldMeta {
  sortable: boolean;
  filterable: boolean;
  /** The operators accepted when fewer than the type takes: an adapter's list, served on a `filterable` field too since `@atscript/moost-db` 0.1.196 (`filterable` is `false` when it leaves no comparison), or the narrower predicates of a field that is not `filterable` (0.1.132+). Since 0.1.139. */
  filterOps?: string[];
  /** The caller may write but not read this field (kept in `/meta` for forms). Never a column, never fetchable. Since 0.1.141. */
  writeOnly?: boolean;
  /** `@db.column.derived` — server-computed; a written value is dropped (`@atscript/db` 0.1.141+). Forms read the annotation from the type instead. Since 0.1.144. */
  derived?: boolean;
  /** Computed view column (`@db.compute`, `@atscript/db` 0.1.147+). An ordinary column for sorting / filtering; read-only in forms (from the served `db.compute` marker). Since 0.1.147. */
  computed?: boolean;
  /** A view's host-computed field (`@db.compute.host`, `@atscript/db` 0.1.205+): filled by the server after the read; served `sortable: false, filterable: false`, so its column has no sort or filter, and forms render it read-only. Since 0.1.203 (replaces `decoration`). */
  hostComputed?: boolean;
  /** `$groupBy` on this field passes the server's gate (`@atscript/moost-db` 0.1.148+). With `filterable` and `@ui.valueHelp.distinct` it enables the distinct-values picker. Since 0.1.148. */
  groupable?: boolean;
  /** Read, never written through this endpoint (`@atscript/db` 0.1.209+): a `@db.column.derived`, `@db.compute` or `@db.compute.host` field, a writable view's own field, or a field a permission layer marks. Forms read it through [`CreateFormDefOptions.metaFields`](#createformdef-type-opts). Since 0.1.205. */
  readOnly?: true;
}

interface SearchIndexInfo {
  name: string;
  description?: string;
  type?: "text" | "vector";
}

interface RelationInfo {
  name: string;
  /** `"store"` since 0.1.190 (`@db.rel.store`): no foreign key, the store correlates the rows; to-one unless `isArray`. */
  direction: "to" | "from" | "via" | "store";
  isArray: boolean;
  /** `@db.rel.filterable` — the server accepts `name: { $some | $none: … }` filters (`@atscript/moost-db` 0.1.147+). Since 0.1.147. */
  filterable?: boolean;
}
```

**`versionColumn?: string`** — logical field name of the server-managed row version field on OCC-protected tables (declared with `@db.column.version` in your `.as` schema). A `@db.column 'row_version'` rename changes only the storage column; `/meta` reports the field name you read and write (`@atscript/db` 0.1.141+ — earlier servers sent the storage name, which broke OCC for renamed fields). Absent on tables that don't opt into OCC. Consumer code should pass this through to `createFormDef` so the version field doesn't render as an editable input, while still riding in the form data for the server's `$cas` round-trip. See the [Edit forms with optimistic concurrency](/tables/edit-form-occ) pattern guide for the full flow.

### `TableActionsModel`

Server-declared actions grouped by `level`.

```typescript
interface TableActionsModel {
  table: TDbActionInfo[];
  row: TDbActionInfo[];
  rows: TDbActionInfo[];
  default: {
    table?: TDbActionInfo;
    row?: TDbActionInfo;
    rows?: TDbActionInfo;
  };
}
```

### `TableQueryState`, `SortControl`, `PaginationControl`

```typescript
interface SortControl {
  field: string;
  direction: "asc" | "desc";
}
interface PaginationControl {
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

## Table factory

### `createTableDef(meta, type)`

Builds a `TableDef` from a `MetaResponse` plus the deserialized atscript type.

```typescript
/** `t` (since 0.1.165) words the default boolean labels; the active UI texts by default. */
function createTableDef(meta: MetaResponse, type: TAtscriptAnnotatedType, t?: UiT): TableDef;
```

See [Annotations Reference](/tables/annotations) for how `@ui.table.*` and `@db.*` annotations populate `ColumnDef`.

A view's host-computed field (`@db.compute.host`, `@atscript/db` 0.1.205+) is a column like any other: it is in `meta.type`, and `meta.fields` serves it `sortable: false`, `filterable: false` — see [Host-computed columns](/tables/customization#host-computed-columns). Since 0.1.203 `MetaResponse.decorations` / `FieldMeta.decoration` (`@DbDecorations`, removed in `@atscript/db` 0.1.205) are gone.

Only readable fields become columns: a path must be listed in `meta.fields` and not be `writeOnly`. Since 0.1.141 a `writeOnly` field and a top-level field missing from `meta.fields` are no longer columns — either would fail the query's `$select`. See [Fields Hidden by Role](/tables/hidden-fields#which-fields-a-table-can-use).

## Navigate action hrefs

### `navigateHrefFor(action, id, preferredId)`

Computes, at render time, the href a `processor: 'navigate'` action would open — interpolating `$1` in `action.value` with the row's URL-encoded `preferredId`. Lets a custom action-chrome renderer produce the same anchor the built-in `<AsRowActions>` / `<AsTableActions>` do. Returns `undefined` when no link is possible (not a navigate action, or a row-level action with no identifiable pk) → render a `<button>` and let the client handle the invoke. Since 0.1.147 a delegated action (`action.idMap`) reads `id` as this table's row and encodes the owner's identification it maps to, in `Object.keys(idMap)` order (no link when a mapped column is missing).

```typescript
function navigateHrefFor(
  action: TDbActionInfo,
  id: Record<string, unknown> | undefined,
  preferredId: readonly string[],
): string | undefined;
```

See [Navigate actions](/tables/actions#navigate-actions) for the rendering and click-semantics narrative.

## Model nav routes

### `buildModelRoutes(models, opts?)`

Derives a declarative route registry from a list of annotated model types (typically the `atscriptModels` manifest generated by `@atscript/db`'s `dbPlugin({ manifest })`). Only DB entities (`@db.table` / `@db.view` / `@db.view.for`) with a derivable path are included; the result is sorted by `order` ascending (undefined last, stable).

```typescript
function buildModelRoutes(
  models: readonly TAtscriptAnnotatedType[],
  opts?: { t?: (text: string) => string | undefined }, // since 0.1.170
): TModelRoute[];
```

`opts.t` translates the label and the group of a compiled model (the source text is the key; pass `useAsLocale().t`). A served model is left as it is. See [Types compiled into the client](/guide/i18n#types-compiled-into-the-client).

### `TModelRoute`

One navigable route derived from a DB-backed model's metadata.

```typescript
interface TModelRoute {
  model: TAtscriptAnnotatedType;
  /** Route path without leading/trailing slashes — mountable anywhere. */
  path: string;
  /** Display label — from @meta.label or humanized last path segment. */
  label: string;
  kind: "table" | "view";
  /** Nav section from @ui.nav.group — grouping is the consumer's job. */
  group?: string;
  /** Position from @ui.nav.order — lower first, undefined last. */
  order?: number;
  /** From @ui.nav.hidden — hidden routes are still returned; consumers filter. */
  hidden?: boolean;
}
```

See [Model Routes & Nav](/tables/model-routes) for the manifest → routes → router pipeline, the path/label derivation contract, and consumer mapping examples.

## Field resolver

The resolver is pluggable so static-only consumers ship with zero `new Function` overhead and dynamic consumers (`@atscript/ui-fns`) opt in by replacing the global instance.

### `FieldResolver`

```typescript
interface FieldResolver {
  resolveFieldProp<T>(
    prop: TAtscriptAnnotatedType,
    fnKey: string,
    staticKey: string | undefined,
    scope: Record<string, unknown>,
    opts?: TResolveOptions<T>,
  ): T | undefined;

  resolveFormProp<T>(
    type: TAtscriptAnnotatedType,
    fnKey: string,
    staticKey: string | undefined,
    scope: Record<string, unknown>,
    opts?: TResolveOptions<T>,
  ): T | undefined;

  hasComputedAnnotations(prop: TAtscriptAnnotatedType): boolean;
}

interface TResolveOptions<T> {
  staticAsBoolean?: boolean;
  /** Since 0.1.170: translates a static text of the model before it is returned; a dynamic result is the resolver's own. */
  t?: (text: string) => string | undefined;
  transform?: (raw: unknown) => T;
}
```

### `StaticFieldResolver`

Class implementing `FieldResolver` with static-only semantics — fn keys are ignored.

### `setResolver(resolver)` / `getResolver()` / `defaultResolver`

```typescript
function setResolver(resolver: FieldResolver): void;
function getResolver(): FieldResolver;
const defaultResolver: StaticFieldResolver;
```

### Standalone helpers

```typescript
function resolveFieldProp<T>(prop, fnKey, staticKey, scope, opts?): T | undefined;
function resolveFormProp<T>(type, fnKey, staticKey, scope, opts?): T | undefined;
function resolveStatic<T>(metadata, staticKey, opts?): T | undefined;
function hasComputedAnnotations(prop: TAtscriptAnnotatedType): boolean;
function getFieldMeta<K extends keyof AtscriptMetadata>(
  prop: TAtscriptAnnotatedType,
  key: K,
): AtscriptMetadata[K] | undefined;

/** Whether a metadata key is present on a prop (no resolver needed). */
function hasFieldMeta(prop: TAtscriptAnnotatedType, key: string): boolean;

/**
 * SSOT for field hidden resolution — resolves `@ui.form.fn.hidden` (dynamic, via
 * the active resolver) with static `@ui.form.hidden` presence as the fallback.
 * Absent both → `false` (visible). `scope` is the fn scope for the field
 * (`{ v, data, context, entry }`); dynamic resolution needs `@atscript/ui-fns`.
 */
function isFieldHidden(prop: TAtscriptAnnotatedType, scope: Record<string, unknown>): boolean;

/** A field's own disabled state: `@ui.form.fn.disabled`, else `@ui.form.disabled`; `false` without both. Since 0.1.208. */
function isFieldDisabled(prop: TAtscriptAnnotatedType, scope: Record<string, unknown>): boolean;

/**
 * A field's own read-only state: always for a field the server owns (`FormFieldDef.derived`),
 * else `@ui.form.fn.readonly`, else `@meta.readonly`; `false` without them. Since 0.1.208.
 */
function isFieldReadonly(field: FormFieldDef, scope: Record<string, unknown>): boolean;
```

`resolveStatic` is exposed so dynamic resolvers (in `ui-fns`) can fall back to it without duplicating logic. `hasFieldMeta` and `isFieldHidden` are shared by `AsField` and vue-form's [`useAsVisibleFields`](/api/vue-form#useasvisiblefields-fields). `isFieldDisabled` and `isFieldReadonly` are the flags `<AsField>` and the fn `entry` ([`buildFieldEntry`](/api/ui-fns#buildfieldentry-field-basescope-path-opts)) read — a field's own, not an enclosing field's lock. All four are re-exported from `@atscript/vue-form` for container-renderer code.

### `parseStaticAttrs(value)` / `resolveAttrs(prop, scope, keys?)`

Resolve `@ui.form.attr` and the dynamic `@ui.form.fn.attr` counterpart into a single record. `keys` overrides the static/fn key pair for `@ui.table.attr` and friends.

```typescript
function parseStaticAttrs(value: unknown): Record<string, unknown> | undefined;
function resolveAttrs(
  prop: TAtscriptAnnotatedType,
  scope: Record<string, unknown>,
  keys?: { staticKey?: string; fnKey?: string },
): Record<string, unknown> | undefined;
```

## Annotation key constants

Every supported annotation has a stringly-typed constant exported from `@atscript/ui` so consumers can build resolvers, mappers, or codegen against named keys instead of magic strings.

### Cross-surface

| Name      | Value       |
| --------- | ----------- |
| `UI_TYPE` | `"ui.type"` |

### Form static keys

`UI_FORM_PLACEHOLDER`, `UI_FORM_HINT`, `UI_FORM_CLASSES`, `UI_FORM_STYLES`, `UI_FORM_AUTOCOMPLETE`, `UI_FORM_DISABLED`, `UI_FORM_OPTIONS`, `UI_FORM_ORDER`, `UI_FORM_TYPE`, `UI_FORM_COMPONENT`, `UI_FORM_HIDDEN`, `UI_FORM_ATTR`, `UI_FORM_GRID_COL_SPAN`, `UI_FORM_GRID_ROW_SPAN`, `UI_FORM_SUBMIT_TEXT`, `UI_FORM_LABEL_SINGULAR`, `UI_FORM_ACTION`, `UI_FORM_PREFIX`, `UI_FORM_PREFIX_REF`, `UI_FORM_PREFIX_ICON`, `UI_FORM_SUFFIX`, `UI_FORM_SUFFIX_REF`, `UI_FORM_SUFFIX_ICON`, `UI_FORM_VALIDATE`, `UI_FORM_OPTIONAL_MODE` (since 0.1.205; re-exported by `@atscript/vue-form`).

### Form dynamic keys

`UI_FORM_FN_PREFIX`, `UI_FORM_FN_LABEL`, `UI_FORM_FN_PLACEHOLDER`, `UI_FORM_FN_DESCRIPTION`, `UI_FORM_FN_HINT`, `UI_FORM_FN_HIDDEN`, `UI_FORM_FN_DISABLED`, `UI_FORM_FN_READONLY`, `UI_FORM_FN_OPTIONS`, `UI_FORM_FN_ATTR`, `UI_FORM_FN_VALUE`, `UI_FORM_FN_CLASSES`, `UI_FORM_FN_STYLES`, `UI_FORM_FN_TITLE`, `UI_FORM_FN_SUBMIT_TEXT`, `UI_FORM_FN_SUBMIT_DISABLED`.

### Table static keys

`UI_TABLE_WIDTH`, `UI_TABLE_FILL`, `UI_TABLE_COMPONENT`, `UI_TABLE_SELECT_WITH`, `UI_TABLE_EXCLUDE`, `UI_TABLE_ATTR`, `UI_TABLE_CLASSES`, `UI_TABLE_STYLES`, `UI_TABLE_TYPE`, `UI_TABLE_ORDER`.

### Table dynamic keys

`UI_TABLE_FN_PREFIX`, `UI_TABLE_FN_ATTR`, `UI_TABLE_FN_CLASSES`, `UI_TABLE_FN_STYLES`.

### Dictionary

`UI_DICT_LABEL`, `UI_DICT_DESCR`, `UI_DICT_ATTR`, `UI_DICT_FILTERABLE`, `UI_DICT_SORTABLE`, `UI_DICT_SEARCHABLE`.

`UI_VALUE_LABEL` (since 0.1.190) — `@ui.valueLabel`, read with [`valueLabelOf`](#arrangetext-key-text-arrangement-valuelabelof-prop).

### Navigation

`UI_NAV_GROUP`, `UI_NAV_ORDER`, `UI_NAV_HIDDEN` — the `@ui.nav.*` keys read by [`buildModelRoutes`](#model-nav-routes).

### DB-aware

`DB_REL_FK`, `DB_HTTP_PATH`, `DB_AMOUNT_CURRENCY`, `DB_AMOUNT_CURRENCY_REF`, `DB_UNIT`, `DB_UNIT_REF`, `DB_COLUMN_PRECISION`.

### Workflow

`WF_ACTION_WITH_DATA`.

### Meta / expect

`META_LABEL`, `META_ID`, `META_DESCRIPTION`, `META_READONLY`, `META_REQUIRED`, `META_DEFAULT`, `META_SENSITIVE`, `EXPECT_MAX_LENGTH`, `EXPECT_ARRAY_UNIQUE_ITEMS` (since 0.1.208).

## Validators

Both validators let server-managed db fields through, so a create form built from a `/meta` type isn't blocked on values the server fills in: a `@db.column.derived` field is never validated, and an absent `@db.default*`, `@db.column.version`, `@db.onUpdate.inc` or `@db.writable.update` value passes — the last since 0.1.209: an insert never sets it, so a row never updated lacks it, and requiring it would block every other edit of that row (an emptied one fails). A `@db.rel.FK` field stays required — the form, not the server, supplies it — unless it carries a `@db.default*` of its own: the database fills it then, so an absent one passes (since 0.1.197). Since 0.1.144.

Both validators report a required value left empty with code `REQUIRED`, `""` included on a value-help picker ([`FormFieldDef.picker`](#formfielddef)) over a foreign key — see [A required field left empty](/forms/validation#a-required-field-left-empty) and [References — in a new form](/forms/references#in-a-new-form). Since 0.1.209; for a picker since 0.1.198. An absent field with a `@db.default*` of its own passes (an emptied one does not on an edit form; a create form empties it to unset, since 0.1.206). `getFormValidator` finds the pickers in the type; pass `createFieldValidator` the field's `picker`.

`getFormValidator` also never validates any other field its def marks [`derived`](#formfielddef), and neither does `<AsField>`. `createFieldValidator` sees only the prop's annotations. Since 0.1.154.

### `getFormValidator(def, opts?)`

Returns a reusable validator bound to a `FormDef`. Built once, called per submit.

```typescript
function getFormValidator(def: FormDef, opts?: Partial<TValidatorOptions>): FormValidator;

interface FormValidator {
  (callOpts: {
    data: Record<string, unknown>;
    context?: Record<string, unknown>;
    t?: UiT; // since 0.1.165: the app's texts — see below
  }): Record<string, string>;
  normalize<T>(data: T): T; // since 0.1.165
}
```

Calling it returns an errors record keyed by dot-separated field path (empty when valid). An error on the root type itself (a failing interface-level `@ui.form.validate`) is keyed `__form` (_since 0.1.158_; earlier it was keyed `""`).

`normalize(data)` (_since 0.1.165_) applies the type's `@normalize.*` annotations (`trim`, `lowercase`, `uppercase`) to the data — copy-on-change, `data` itself when nothing changes — judged with this validator's options. The validator checks data as given, so validate and submit the normalized value, as the server does:

```typescript
const validator = getFormValidator(def);
const data = validator.normalize(formData.value);
const errors = validator({ data, t });
if (Object.keys(errors).length === 0) await client.insert(data);
```

### `createFieldValidator(prop, opts?)`

Field-level validator with internal `Validator` caching. Returns `true` on success or the first error message string. The value is judged with the prop's `@normalize.*` applied, as a submit judges it (_since 0.1.165_); the value itself is not changed.

```typescript
function createFieldValidator(
  prop: TAtscriptAnnotatedType,
  opts?: { rootOnly?: boolean; t?: UiT; served?: () => boolean; picker?: boolean }, // `t` since 0.1.165: words the fallback error; `served` since 0.1.170, see below; `picker` since 0.1.198: the field's `FormFieldDef.picker`
): (
  value: unknown,
  externalCtx?: { data: unknown; context: unknown; t?: UiT; path?: string },
) => true | string;
```

`externalCtx.path` (_since 0.1.208_): where the value sits in the form data —
[`TValidatorContext.path`](/api/ui-fns#tvalidatorcontext).

`externalCtx.t` / `callOpts.t` (since 0.1.165) is the app's texts: the `t`
argument of `@ui.form.validate` rules, and the language every message is
reported in ([Texts in the user's language](/forms/dynamic-fields#texts-in-the-users-language),
[Validation messages in the browser](/guide/i18n#validation-messages-in-the-browser)).
Without `t`, the active UI texts are used.
`<AsForm>` passes its app's.

_Since 0.1.170._ A failing `@ui.form.validate` rule reports a message already
worded with `t` (error code `UI_FORM_VALIDATE_ERROR_CODE`), which the validators
return as it is. The custom `@expect.*` / `@meta.required` messages of a type
whose def is `served` (`FormDef.served`) are final too: `getFormValidator` reads
it from the def; for `createFieldValidator` pass `served: () => true` when the
prop's schema was served translated. Validator codes (`MIN_LENGTH`, …) are always
looked up.

### `UI_FORM_VALIDATE_ERROR_CODE`

```typescript
const UI_FORM_VALIDATE_ERROR_CODE = "UI_FORM_VALIDATE";
```

_Since 0.1.170._ The `code` of the error a failing `@ui.form.validate` rule
reports on an atscript `Validator` (with the ui-fns plugin installed). Its
message is final text, already worded with the app's `t`, so the validators
above never look it up again. Not a UI text code (it is not in
`AS_UI_MESSAGES`, your `translate` never receives it), and not the
annotation-key constant `UI_FORM_VALIDATE` (`"ui.form.validate"`).

### `isContainerKind(kind)`

```typescript
function isContainerKind(kind: string): boolean;
```

`true` for the container kinds `object`, `array` and `tuple` (a prop's `type.kind`). With `rootOnly`, `createFieldValidator` validates a container prop at its root only. Union and intersection kinds are not containers. Since 0.1.158.

### Default validator plugins

`setDefaultValidatorPlugins(plugins)` installs validator plugins globally; both `getFormValidator` and `createFieldValidator` apply them. `getDefaultValidatorPlugins()` returns the current list. `@atscript/ui-fns` uses this to wire its `uiFnsValidatorPlugin()`.

```typescript
function setDefaultValidatorPlugins(plugins: TValidatorPlugin[]): void;
function getDefaultValidatorPlugins(): TValidatorPlugin[];
```

See the [Validation guide](/forms/validation) for end-to-end usage.

## Form diff engine

Framework-agnostic change tracking — diffs a form's current data against a baseline snapshot and produces both a changed-fields list and an `@atscript/db` patch object, plus a pure 3-way rebase that folds fresh server data back into a form with unsaved local edits. Vue's [`useAsFormPatch()`](/api/vue-form#useasformpatch) wraps these. See the [Change tracking](/forms/change-tracking) guide.

### `buildFormDiff(def, baseline, current, opts?)`

Diffs `current` against `baseline` (both the WRAPPED `{ value: domainData }` container) and returns the dirty flag, the per-field change list, and a ready-to-ship `@atscript/db` patch. Revert-aware — a value edited back to its baseline produces no change and no patch entry. A `decimal` or `long` value is compared by value, at any depth (since 0.1.211): `"36.00"` over a stored `"36"` is no change ([`deepEqual`](#deepequal-a-b-type)). A value stored unset (`null` / absent) that `current` holds as `""` is no change either, at any depth; a stored `""` that is now unset is a change, sent as `null` (since 0.1.205). Lifts a top-level `$cas` sibling for optimistic concurrency when the type has a `@db.column.version` field and `opts.cas !== false`. The result holds live references into `baseline` / `current` — snapshot first if you keep editing (see [Change tracking](/forms/change-tracking)).

```typescript
function buildFormDiff(
  def: FormDef,
  baseline: Record<string, unknown>,
  current: Record<string, unknown>,
  opts?: FormDiffOptions,
): FormDiffResult;
```

### `FormDiffResult`

```typescript
interface FormDiffResult {
  /** True when at least one field changed (revert-aware). */
  isDirty: boolean;
  /** Per-field changes (revert-aware — reverted fields are absent). */
  changes: FormFieldChange[];
  /** `@atscript/db` patch — flat, keyed by field; `{}` when nothing changed; carries `$cas` when applicable. */
  patch: Record<string, unknown>;
}
```

### `FormDiffOptions`

```typescript
interface FormDiffOptions {
  /**
   * Optimistic-concurrency control. `true` (default) auto-includes a top-level
   * `$cas: { [versionColumn]: baselineVersion }` whenever the form has a
   * `@db.column.version` column, the patch is non-empty, and a baseline integer
   * version exists — or, since 0.1.190 on a `@db.column.version.token` field, a
   * non-empty string token (left out when the patch changes navigation fields
   * only). `false` suppresses it. The version column is never emitted
   * as a normal SET regardless. See [Change tracking — `$cas`](/forms/change-tracking#optimistic-concurrency-cas).
   */
  cas?: boolean;
}
```

### `FormFieldChange`

One field that differs between baseline and current. `kind: 'set'` is a scalar / object / union / tuple field whose whole value changed; `kind: 'array'` is an array whose membership or item content changed. `before` / `after` hold live references into the supplied containers.

```typescript
interface FormFieldChange {
  /** Dot-separated path relative to the form root (e.g. `"address.city"`). */
  path: string;
  kind: "set" | "array";
  before: unknown;
  after: unknown;
}
```

### `isPathDirty(changes, path)`

Pure predicate over a `FormFieldChange[]`: `true` when the field at dot-path `path` changed. A field is dirty iff some change path equals `path` OR starts with `path + "."`, so a leaf matches exactly, an object/section container matches via its leaves, and a whole-array field matches at its root. The trailing dot rules out false positives (`item` never matches a change at `items`); the empty root path `''` is dirty iff there are any changes. Reuse this to mark changed fields in a non-Vue renderer; Vue's [`isDirtyPath()`](/api/vue-form#useasformpatch) / [`useAsField().isDirty`](/api/vue-form#useasfield-opts) wrap it over the reactive change list. See [Change tracking — per-field dirty](/forms/change-tracking#marking-changed-fields-per-field-dirty).

```typescript
function isPathDirty(changes: FormFieldChange[], path: string): boolean;
```

### `buildFormRebase(def, baseline, current, upstream, opts?, diffOptions?)`

Pure 3-way merge: given the baseline, the live form, and a fresh `upstream` (all WRAPPED `{ value: domainData }` containers), produces the form rewritten as `upstream` + the local diff reapplied on top. Untouched fields adopt upstream, local edits survive, both-sides edits are conflicts resolved by `opts.conflict` — unless both sides hold the same value, compared as [`deepEqual`](#deepequal-a-b-type) compares it with the field's type (a local `"36.00"` and an upstream `"36"` in a `decimal` field are no conflict, since 0.1.211). No input is mutated. `diffOptions` are forwarded to BOTH internal `buildFormDiff` passes — keep them identical to your own tracking options so the version-column / `$cas` exclusion matches on both sides. Vue's [`rebaseOnto()`](/api/vue-form#useasformpatch) is the thin reactive wrapper over this. See the [Change tracking](/forms/change-tracking#folding-in-fresh-server-data-rebaseonto) guide.

```typescript
function buildFormRebase(
  def: FormDef,
  baseline: Record<string, unknown>,
  current: Record<string, unknown>,
  upstream: Record<string, unknown>,
  opts?: FormRebaseOptions,
  diffOptions?: FormDiffOptions,
): FormRebaseResult;
```

### `FormRebaseOptions`

```typescript
interface FormRebaseOptions {
  /**
   * How to resolve a field changed on BOTH sides to a different value:
   * - `'ours'` (default) — keep the local edit, discard upstream's value.
   * - `'theirs'` — take upstream's value, discard the local edit.
   * A field changed on both sides to the SAME value is never a conflict.
   */
  conflict?: "ours" | "theirs";
}
```

### `FormRebaseResult`

```typescript
interface FormRebaseResult {
  /** The rebased WRAPPED container to install — a fresh clone of `upstream` with the local diff reapplied. */
  next: Record<string, unknown>;
  /** Paths changed on both sides to different values, plus ancestor-clear paths. De-duplicated. */
  conflicts: string[];
  /** The surviving diff of `next` against the new baseline (`upstream`); `[]` when fully clean. */
  reapplied: FormFieldChange[];
}
```

### `applyFormChanges(def, data, changes)`

Reapplies a `FormFieldChange[]` onto a WRAPPED container, MUTATING it in place and returning the same reference — the inverse of `buildFormDiff`. A `set` change with `after === undefined` deletes the key; an `array` change is a whole-array set. Pass a clone, never the live fetched row.

```typescript
function applyFormChanges(
  def: FormDef,
  data: Record<string, unknown>,
  changes: FormFieldChange[],
): Record<string, unknown>;
```

### `deepEqual(a, b, type?)`

Shared structural comparator behind the diff and the rebase (order-sensitive arrays, `NaN`-equal). Unset is one value: `null`, `undefined` and an absent object prop are equal at any depth (_since 0.1.176_; before, `null` ≠ `undefined` and an `undefined`-valued own prop ≠ an absent one); `""` and `0` are values. Use it for the same equality semantics the change tracker applies — except that the diff also counts `""` over a stored unset value as unchanged ([`buildFormDiff`](#buildformdiff-def-baseline-current-opts), since 0.1.205); `deepEqual` does not.

`type` (_since 0.1.211_) is the annotated type of the two values — a field's `prop`, or `def.type` for a form's whole domain value. With it, a `decimal` or `long` value compares by value: `"36"`, `"36.00"` and `36` are equal, as in [`compareExact`](#numeric-kinds-and-exact-numbers). This holds through `T | null` and at any depth of an object, an array or a tuple; text that is no number compares as text. Every other type, a union of several types, and a call without `type` compare strictly: `"36"` and `"36.00"` in a `string` field differ. The diff and the rebase pass the field's type.

```typescript
function deepEqual(a: unknown, b: unknown, type?: TAtscriptAnnotatedType): boolean;
```

### `deepClone(value, unwrap?)`

Structural deep clone of plain JSON-ish data (objects / arrays / primitives / `Date`), own-enumerable keys only. The optional `unwrap` hook lets a framework strip a reactive proxy off each visited value first (vue-form passes Vue's `toRaw`). The single deep-clone primitive for the form engine — used by `applyFormChanges`, `buildFormRebase`, and vue-form's baseline snapshot.

```typescript
type CloneUnwrap = (value: unknown) => unknown;

function deepClone<T>(value: T, unwrap?: CloneUnwrap): T;
```

## Path utilities

Form data is wrapped: `{ value: domainData }`. These helpers de-reference the wrapper automatically.

### `joinPath(prefix, segment)`

Joins a dot-separated path prefix with a segment. Empty-safe on both sides: an empty segment returns the prefix as-is, an empty prefix returns the segment as-is (no leading/trailing dots). The single primitive `AsField` / `AsIterator` and container renderers use to build absolute child paths. Re-exported from `@atscript/vue-form` for container-renderer code.

```typescript
function joinPath(prefix: string, segment: string): string;
```

### `getByPath(data, path)` / `setByPath(data, path, value)`

```typescript
function getByPath(obj: Record<string, unknown>, path: string): unknown;
function setByPath(obj: Record<string, unknown>, path: string, value: unknown): void;
```

`path === ""` returns or replaces the entire `obj.value`. Intermediate objects are auto-created on set.

### `detectUnionVariant(value, variants)`

Returns the index of the variant matching `value`. Uses a discriminator when atscript detects one, otherwise probes each variant's validator. Falls back to `0`.

```typescript
function detectUnionVariant(value: unknown, variants: FormUnionVariant[]): number;
```

### `fieldsAlongPath(def, path, data)`

The fields `def` renders along `path` — a data path of the form, such as an error's — outermost first, each with its own path (the root field left out): an object's field (dotted for an object rendered inline), an array's item at an index, a tuple's position, and below a union the fields of the variant its value in `data` (the `{ value }` container) holds. It ends where `def` has no field for the rest of the path: the last entry is the field at `path`, or the closest one above it. `@atscript/vue-form` finds the [errors of hidden fields](/forms/validation#errors-of-hidden-fields) with it — whether a field along an error's path is hidden ([`isFieldHidden`](#field-resolver)), and the label to show. Since 0.1.211.

```typescript
function fieldsAlongPath(
  def: FormDef,
  path: string,
  data: Record<string, unknown>,
): { field: FormFieldDef; path: string }[];
```

## Value-help

### `ValueHelpInfo`

Sync probe for a dictionary value-help prop (FK or `@ui.valueHelp` binding).

```typescript
interface ValueHelpInfo {
  /** HTTP path of the value-help target. */
  url: string;
  /** Field on the target that this FK / binding references — the value a pick commits. */
  targetField: string;
  /** Static dictionary scope (`@ui.valueHelp`'s filter), AND'd into every picker query — literal comparisons only. Since 0.1.148. */
  filter?: FilterExpr;
  /** Target fields the filter pins with `=` — constant in the picker, hidden from its columns. Since 0.1.148. */
  pinned?: string[];
  /** The filter's host references (`target = Host.local`): in a form, `target` is filtered by the sibling `local`'s value. Since 0.1.190. */
  hostFilter?: { target: string; local: string }[];
  /** `@ui.valueHelp.fill`: in a form, a pick writes the row's `target` into the sibling `local`. Since 0.1.190. */
  fill?: { local: string; target: string }[];
  /** `@ui.valueHelp.column`: the fields the picker dialogs show, in order. Since 0.1.190. */
  columns?: string[];
  /** `@ui.valueHelp.label`: the dictionary field holding this binding's text (instead of `@ui.dict.label`) and its arrangement. Since 0.1.207. */
  label?: { field: string; arrangement?: ValueLabelArrangement };
}

/** The identity of a binding's dictionary and committed field — key caches and per-binding state by it. Since 0.1.207. */
function valueHelpKey(info: Pick<ValueHelpInfo, "url" | "targetField">): string;
```

Since 0.1.190 a filter's host references (`targetField = Host.field`) are
lifted out of `filter` into `hostFilter`, so `filter` never holds a
field-to-field comparison: a custom component that passes `info.filter` to
the dictionary keeps working, and table filters (which read `filter` only)
ignore host values. `fill` holds, on a form field's def, only the fills that
form can write (`createFormDef` drops those whose field is missing, derived
or a navigation; since 0.1.191 it keeps a read-only one). A binding without the new annotations yields the
same info as before — the new keys are absent.

### `valueHelpScope(info, read)` / `valueHelpFills(info, row)`

_Since 0.1.190._ The form side of a binding: the scope a picker searches with,
given the form's sibling values (`read(local)`), and what a pick writes.

```typescript
function valueHelpScope(info: ValueHelpInfo, read: (local: string) => unknown): ValueHelpScope;
function valueHelpFills(info: ValueHelpInfo, row: Record<string, unknown>): ValueHelpFillWrite[];

interface ValueHelpScope {
  /** `info.filter` AND'd with `{ [target]: value }` per host reference whose sibling holds one value. */
  filter?: FilterExpr;
  /** `info.pinned` plus the targets those values pin. */
  pinned: string[];
}
interface ValueHelpFillWrite {
  local: string;
  value: unknown; // row[target]
}
```

A sibling that is empty (`undefined`, `null`, `""`) or holds no single value
(an array, an object) leaves its condition out. vue-form's `useAsValueHelp`
reads the siblings with `useAsData().siblingValue`.

### `extractValueHelp(prop)` / `extractLiteralOptions(prop)` / `isPureLiteralUnion(prop)`

```typescript
function extractValueHelp(prop: TAtscriptAnnotatedType): ValueHelpInfo | undefined;
function extractLiteralOptions(
  prop: TAtscriptAnnotatedType,
  outer?: TAtscriptAnnotatedType,
  t?: UiT, // since 0.1.165 — words the default boolean labels; the active UI texts by default
): { key: string; label: string; value: string | number | boolean }[] | undefined; // `value` since 0.1.148
function isPureLiteralUnion(prop: TAtscriptAnnotatedType): boolean;
/** The labels of an unlabelled boolean's two values. Since 0.1.165. */
const DEFAULT_BOOLEAN_LABELS: Readonly<{ true: string; false: string }>; // { true: "Yes", false: "No" } — English; shown as UI_YES / UI_NO in the UI locale
```

Since 0.1.165 `extractLiteralOptions` also answers a `boolean`: the options
`true` / `false` with `DEFAULT_BOOLEAN_LABELS` unless `@ui.literalLabel` names
them; `null` / `undefined` members of a union (`boolean | null`,
`'a' | 'b' | null`) are skipped instead of making the type option-less.
`isPureLiteralUnion` is unchanged, so a form still renders a boolean as a
checkbox.

`extractValueHelp` reads a `@ui.valueHelp` binding first (since 0.1.148) and returns its `filter` / `pinned`; a binding beats `@db.rel.FK`, and one whose target has no `@db.http.path` is ignored. It follows reference chains since 0.1.134: when the prop itself has no `@db.rel.FK`, it hops through `ref.type().props[ref.field]` (bounded, cycle-safe) until it meets a link that carries `@db.rel.FK` and whose target has `@db.http.path`, so a view field projected from an FK column resolves to the dictionary, not the intermediate table. The server does the same in `/meta` since @atscript/db 0.1.128.

You rarely call it directly: `createFormDef()` and `createTableDef()` run it once per field and store the result on the def ([`FormFieldDef.valueHelpInfo`](#formfielddef) / [`ColumnDef.valueHelpInfo`](#columndef)), which is where renderers read it from.

### `ValueHelpClient`

Thin wrapper over a pre-built `Client` (from `@atscript/db-client`) that runs FK-flavoured searches against the value-help target. Most consumers stick to `resolveValueHelp()` plus their own `Client`; this class formalises the search semantics (full-text `$search` when the target is searchable, `$or`-regex fallback otherwise) so picker UIs don't reimplement them.

```typescript
class ValueHelpClient {
  constructor(client: ClientLike);
  search(resolved: ResolvedValueHelp, opts?: ValueHelpSearchOptions): Promise<ValueHelpResult>;
}

interface ValueHelpSearchOptions {
  /** Search term. Empty / undefined returns all records. */
  text?: string;
  /** `"form"` = PK + label + descr; `"filter"` = all dict fields including attrs. Default: `"form"`. */
  mode?: "form" | "filter";
  /** Max results. Default: 20. */
  limit?: number;
  /** Fields added to the ones every value-help read selects (`valueHelpSelect`). Adds since 0.1.190 (replaced before). */
  select?: string[];
  /** Scope — `ValueHelpInfo.filter`, or in a form `valueHelpScope(info, read).filter` — AND'd with the search filter and with `$search`. Since 0.1.148. */
  filter?: FilterExpr;
  /**
   * The field the picker commits (`ValueHelpInfo.targetField`). It is always selected and is the
   * exact-match key of a non-searchable search. Default: `primaryKeys[0]`, or `info.targetField`. Since 0.1.148.
   */
  valueField?: string;
  /** The binding: its `targetField`, `columns` and fill targets are always selected. Since 0.1.190. */
  info?: Pick<ValueHelpInfo, "targetField" | "columns" | "fill">;
}

interface ValueHelpResult {
  items: Record<string, unknown>[];
}
```

The non-searchable fallback (`$or` of prefix regexes plus an exact match on
the committed field) runs over the dictionary's own key, label and description
fields (and `@ui.dict.attr` fields in `"filter"` mode) — never over the
columns, fill targets or `select` additions. Since 0.1.205 it is typed by
the fields' storage kinds: a prefix regex only on string and whole-number
fields, the exact match only when the text is a value of the committed field
(`coerceNumericText` for a numeric one — a `decimal` / `long` key gets the
text, never a rounded number), and no request at all when nothing is left to
match (the result is empty).

::: warning Changed in 0.1.190
`select` adds fields to the ones a value-help search always reads; before, it
replaced them, and could leave out the committed field. Pass only the extra
fields you need.
:::

### `valueHelpSelect(resolved, info?, mode?, valueField?)`

_Since 0.1.190._ The one select rule of every value-help read — the form
picker, the dropdown, the table's filter dialog and inline picker: the
dictionary's keys, label and description (plus `@ui.dict.attr` fields in
`"filter"` mode), the committed field, `info.columns` and the target fields of
`info.fill`. `ValueHelpClient.search` selects it; the filter dialogs pass it as
`alwaysSelected`.

```typescript
function valueHelpSelect(
  resolved: ResolvedValueHelp,
  info?: Pick<ValueHelpInfo, "targetField" | "columns" | "fill">,
  mode?: "form" | "filter", // default "form"
  valueField?: string, // default info.targetField
): string[];
```

### `valueHelpOptions(rows, resolved, info)` / `VALUE_HELP_OPTIONS_CAP`

_Since 0.1.190._ Dictionary rows as dropdown options: the committed field's
value, the label field's text (the key when it has none) and the description
after a dash. A dropdown from a dictionary reads at most
`VALUE_HELP_OPTIONS_CAP` (200) values, asking for one more to tell a longer
list, which keeps the search picker.

```typescript
const VALUE_HELP_OPTIONS_CAP: 200;
function valueHelpOptions(
  rows: Record<string, unknown>[],
  resolved: ResolvedValueHelp,
  info: Pick<ValueHelpInfo, "targetField">,
): { key: string; label: string; value: string | number | boolean }[];
```

### `valueHelpRowText(resolved, row)`

_Since 0.1.207._ The text of a dictionary row: its label field's
(`resolved.labelField`) and its description, each a non-empty text or
`undefined`. The one reader of a row's text — the reference field's list, the
dropdown options and the texts of codes. A custom picker lists its rows with it.

```typescript
function valueHelpRowText(
  resolved: { labelField: string; descrField?: string },
  row: Record<string, unknown>,
): { label?: string; descr?: string };
```

### `valueHelpDropdown(rows, resolved, info)` / `listsDictionary(holder)`

_Since 0.1.207._ A dropdown that lists its dictionary. `listsDictionary` tells
whether a form field or a column does: bound to a dictionary
(`valueHelpInfo`), typed `select` or `radio`, and with no options of its own —
for a form field none declared on its `prop` (`@ui.form.options`,
`@ui.form.fn.options`, a literal union), for a column none in `options`.
`valueHelpDropdown` lists its options from one read of
`VALUE_HELP_OPTIONS_CAP + 1` rows of the binding's
[source](#valuehelpsource-info-options) in its scope (in a form
`valueHelpScope(info, read).filter`): the rows as options
(`valueHelpOptions`), or `undefined` when there are more rows than the cap —
the field then keeps its search picker. Forms and tables list their dropdowns
with it.

```typescript
function listsDictionary(holder: {
  valueHelpInfo?: ValueHelpInfo;
  type: string;
  prop?: TAtscriptAnnotatedType;
  options?: readonly unknown[];
}): boolean;
function valueHelpDropdown(
  rows: Record<string, unknown>[],
  resolved: ResolvedValueHelp,
  info: Pick<ValueHelpInfo, "targetField">,
): { key: string; label: string; value: string | number | boolean }[] | undefined;
```

```typescript
if (listsDictionary(field)) {
  const info = field.valueHelpInfo!;
  const source = valueHelpSource(info);
  const { items } = await source.search({ limit: VALUE_HELP_OPTIONS_CAP + 1, filter: info.filter });
  const options = valueHelpDropdown(items, await source.resolve(), info);
  // undefined → render the search picker instead of a dropdown
}
```

### `valuePickerMode(column, declined?)`

_Since 0.1.208._ The picker a column's value filter offers — the one rule of
the stock filter field, the filter dialog and a custom filter (a table passes
its declined dictionaries through
[`state.valuePickers.mode`](/api/vue-table#value-pickers)):

1. `"dictionary"` — a `@ui.valueHelp` binding or a foreign key
   (`valueHelpInfo`), unless its `valueHelpKey(info)` is in `declined` (the
   server answered 4xx);
2. `"options"` — `column.options` (a literal union, a boolean's labels, a
   dictionary's values loaded as options);
3. `"distinct"` — `column.distinct` (`@ui.valueHelp.distinct`);
4. `undefined` — no picker: typed conditions only.

Only a column the server filters by value with `$eq` (what a pick sends) has
one: an existence-only (JSON-stored) column, or one whose `filterOps` lack
`$eq`, gets `undefined`.

```typescript
type ValuePickerMode = "dictionary" | "options" | "distinct";
function valuePickerMode(
  column: Pick<ColumnDef, "filterable" | "filterOps" | "valueHelpInfo" | "options" | "distinct">,
  declined?: ReadonlySet<string>,
): ValuePickerMode | undefined;
```

### `createDistinctPager(column, opts?)`

_Since 0.1.208._ The pager over a column's distinct values
(`column.distinct`, `@ui.valueHelp.distinct`): each call reads one page from
the table's own controller with `$groupBy`, in the current `opts.scope` (a
table's `forceFilters`). A sortable column is ordered and paged; on another
the first `size` values are the whole list (a later page is empty) and a
search narrows it — a text prefix, case-insensitive; a number exactly. A 4xx
rejects. The unsearched first page is reused for 30 s per page size and
scope, so the pickers sharing one pager ask once — until the data drops
([`invalidateValueHelpCache`](#setvaluehelpcachettl-ms-invalidatevaluehelpcache-client),
which a table action or delete runs); a failure is not kept. Each
request asks in the current locale of `opts.texts` through that locale's
`/meta` entry, built with `opts.clientFactory`. A table gives one pager per
column: [`state.valuePickers.distinctPager`](/api/vue-table#value-pickers).

```typescript
function createDistinctPager(
  column: Pick<ColumnDef, "distinct" | "sortable" | "valueKind">,
  opts?: DistinctPagerOptions,
): DistinctPager;

/** Picker rows: `__value` (the value) and `__label` (its text); `count` is one past the loaded values while more follow. */
type DistinctPager = (
  searchTerm: string,
  page: number,
  size: number,
) => Promise<PageResult<Record<string, unknown>>>; // PageResult from @atscript/db-client

interface DistinctPagerOptions extends ValueHelpSourceOptions {
  /** The scope, read at every request: the values narrow like the table's rows. */
  scope?: () => FilterExpr | undefined;
}
```

### `setValueHelpCacheTtl(ms)` / `invalidateValueHelpCache(client?)`

_Since 0.1.151._ In the browser, identical `ValueHelpClient.search()` calls on the same `Client` are shared: a call joins a request still in flight, and a settled result is reused for `ms` milliseconds (default 5000). A form with many pickers on one dictionary sends one request instead of one per picker. Server-side rendering never shares.

```typescript
function setValueHelpCacheTtl(ms: number): void; // 0 = share in-flight only, < 0 = off
function invalidateValueHelpCache(client?: ClientLike): void; // one client, or all when omitted
```

`resetMetaCache()` clears every shared search, and so does a backend action or delete run through `<AsTable>`. Call `invalidateValueHelpCache()` after writing a dictionary any other way when pickers must refetch immediately. Since 0.1.207 it also turns the [texts of codes](#value-help-texts) read from the dictionaries (of `client`, or of every client) stale: a code keeps showing its text until it is read again — the mounted views read at once (`onValueHelpTexts` listeners run), one batched request per dictionary — and the new text replaces it. The labels the bindings resolved stay (they are metadata); a dictionary whose `/meta` failed is asked again. `resetMetaCache()` drops the texts and the labels. Since 0.1.208 a [distinct-values pager](#createdistinctpager-column-opts) reads its first page again after it, too.

### `resolveValueHelp(url, options?)` / `resetValueHelpCache()`

Globally caches resolved value-help endpoints by URL (and UI locale) so multiple fields pointing at the same target share one `/meta` fetch. `options.texts` (_since 0.1.165_) is the app's UI texts, as for [`getMetaEntry`](#meta-cache). `options.clientFactory` (_since 0.1.168_) is the factory of the host the picker belongs to (a form's or a table's `clientFactory`): it builds the client when this call creates the entry for the URL and locale — e.g. after a locale switch — instead of the app-wide default. `options.info` (_since 0.1.207_) is the binding resolved for: its `@ui.valueHelp.label` becomes `label` and `labelField`, so pass it from a picker. A dictionary is resolved once per entry and binding label.

A label field is readable by the rule of table columns: listed in the
dictionary's `/meta` `fields` and not write-only for the caller. A binding's
`@ui.valueHelp.label` the caller cannot read (not served, not listed,
write-only) counts as absent: the dictionary's `@ui.dict.label` applies. A
dictionary's own `@ui.dict.label` the caller cannot read gives no `label`: its
codes show alone, and the pickers fall back to the first string field.

```typescript
function resolveValueHelp(
  url: string,
  options?: {
    texts?: MetaEntryOptions["texts"];
    clientFactory?: ClientFactory;
    info?: Pick<ValueHelpInfo, "label">; // since 0.1.207
  },
): Promise<ResolvedValueHelp>;
function resetValueHelpCache(): void;

interface ResolvedValueHelp {
  url: string;
  primaryKeys: string[];
  /** The declared label of the codes: the binding's `@ui.valueHelp.label` (with `info`), else `@ui.dict.label`, with its arrangement; an unreadable binding label counts as absent; `undefined` when none is declared and readable. Since 0.1.207. */
  label?: ValueLabel;
  /** The picker's row text: `label.field`, else the first non-key string field, else the key. */
  labelField: string;
  descrField: string | undefined;
  attrFields: string[];
  filterableFields: string[];
  sortableFields: string[];
  searchable: boolean;
  targetType: TAtscriptAnnotatedType;
}
```

### `valueHelpSource(info, options?)`

_Since 0.1.207._ A binding's dictionary — the one entry point of every reader:
the pickers in forms and tables, the dropdowns that list a dictionary and the
[texts of codes](#value-help-texts). One source per binding, meta-cache entry
and UI locale. Rows read through `search` or `pages` fill the texts of the
dictionary's codes. Browser only: a server render reads no dictionary.

```typescript
function valueHelpSource(info: ValueHelpInfo, options?: ValueHelpSourceOptions): ValueHelpSource;

type ValueHelpSourceOptions = {
  texts?: MetaEntryOptions["texts"]; // the app's UI texts — their locale picks the `/meta` entry
  clientFactory?: ClientFactory; // the host's (a form's or a table's); default the app-wide one
};

interface ValueHelpSource {
  /** The dictionary's meta-cache entry: hold it while mounted (`retainMetaEntry`). */
  readonly entry: MetaCacheEntry;
  /** `resolveValueHelp` with `info`, once per entry and label. Rejects when the `/meta` fails. */
  readonly resolve: () => Promise<ResolvedValueHelp>;
  /** A value-help search for the binding (`ValueHelpClient.search` with `info`). */
  readonly search: (opts?: Omit<ValueHelpSearchOptions, "info">) => Promise<ValueHelpResult>;
  /** One page of the dictionary for a picker table — usable as `useTable`'s `queryFn`. */
  readonly pages: (query: Uniquery, page: number, size: number) => Promise<PageResult>;
}
```

```typescript
const source = valueHelpSource(info, { clientFactory });
const release = retainMetaEntry(source.entry); // while mounted
const { items } = await source.search({ text: "ber" });
const label = valueHelpRowText(await source.resolve(), items[0]).label;
```

### `valueHelpDictPaths(resolved)`

Returns the dict-view path set of a resolved value-help target (PKs + label + descr + attr fields). Filter dialogs use it to clamp visible columns to the dictionary subset.

```typescript
function valueHelpDictPaths(resolved: ResolvedValueHelp): Set<string>;
```

### `valueHelpColumns(resolved, info, available)`

_Since 0.1.207._ The fields a picker table lists, of the `available` ones: the
binding's `@ui.valueHelp.column` fields, in the order it names them; else the
dictionary view (`valueHelpDictPaths`) minus the fields the binding's scope
pins with `=`. One rule for the table's filter dropdown, its filter dialog and
the form's picker dialog.

```typescript
function valueHelpColumns<T extends { path: string }>(
  resolved: ResolvedValueHelp,
  info: Pick<ValueHelpInfo, "columns" | "pinned">,
  available: readonly T[],
): T[];
```

See [Forms — References (FK)](/forms/references).

### Option helpers

```typescript
type TFormEntryOptions =
  | { key: string; label: string; value?: string | number | boolean } // `value` since 0.1.165
  | string;
function optKey(opt: TFormEntryOptions): string;
function optLabel(opt: TFormEntryOptions): string;
/** What a picker writes into the model: the typed literal (`true`, `3`) when the option has one, else the key (a string option is itself). Since 0.1.148; form options since 0.1.165. */
function optionValue(opt: TFormEntryOptions): string | number | boolean;
/** The label of the option holding `value` (`@ui.literalLabel`) — a union column's, or since 0.1.207 a form field's options (a string option is its own label); `undefined` when none. Since 0.1.148. */
function optionLabel(
  holder: { options?: readonly TFormEntryOptions[] },
  value: unknown,
): string | undefined;
function parseStaticOptions(
  value: unknown,
  t?: (text: string) => string | undefined, // since 0.1.170 — translates labels, never keys
): TFormEntryOptions[] | undefined;
function resolveOptions(
  prop: TAtscriptAnnotatedType,
  scope: Record<string, unknown>,
  labelsFrom?: TAtscriptAnnotatedType, // since 0.1.165
  t?: UiT, // since 0.1.165 — words the default boolean labels (pass `useAsLocale().t` from a component)
  text?: (text: string) => string | undefined, // since 0.1.170 — translates `@ui.form.options` / `@ui.literalLabel` labels
): TFormEntryOptions[] | undefined;
```

`resolveOptions` checks `@ui.form.fn.options` via the active resolver (with `@atscript/ui-fns` installed), then `@ui.form.options`, then literal-union (and, since 0.1.165, boolean) extraction. Pass `field.labelsFrom` as `labelsFrom` so an array item or a union variant also takes the enclosing prop's `@ui.literalLabel` labels. The built-in `AsSelect`, `AsRadio` and `AsMultiSelect` bind `optionValue(opt)`, so a select over a boolean or a number union writes `true` / `3`, not `"true"` / `"3"` (since 0.1.165); a custom picker should do the same.

### Value-help texts

_Since 0.1.207._ The text of a code bound to a dictionary — the label its
binding declares (`@ui.valueHelp.label`, else the dictionary's
`@ui.dict.label`). Read by key through the binding's
[`valueHelpSource`](#valuehelpsource-info-options) — the client its pickers
use, in the binding's scope: the misses of one tick go out as one request per
dictionary and scope (`$filter` the binding's static `@ui.valueHelp` filter AND
the key `$in` the codes, `$select` the key and the label field); answers and
the rows the pickers read for that binding land in one cache per client and
scope — stale after `invalidateValueHelpCache`, dropped by `resetMetaCache`.
Browser only — a server render shows codes. A table's and a form's root wire these for you
([table](/api/vue-table#value-texts), [form](/api/vue-form#useaspath-useastypemap-useasdata));
reach for them in another framework or a custom root, and put the code and
its text together with [`displayValue`](#displayvalue-holder-value-opts-codeof-value).

```typescript
interface ValueText {
  text: string;
  arrangement: ValueLabelArrangement;
}
/**
 * The text of `value` (sync). `undefined` while it loads — a miss asks for it —
 * and when the code shows alone (see below).
 */
function valueHelpText(
  info: ValueHelpInfo,
  value: unknown,
  options?: ValueHelpTextOptions,
): ValueText | undefined;
type ValueHelpTextOptions = ValueHelpSourceOptions & {
  /** Only a text already known — no lookup: a value still being typed (a draft filter chip). */
  peek?: boolean;
};
/** Loads the texts of `values` in one batched read; resolves when they are known, never rejects. No code among them: reads nothing. */
function loadValueHelpTexts(
  info: ValueHelpInfo,
  values: Iterable<unknown>,
  options?: ValueHelpSourceOptions,
): Promise<void>;
/**
 * Runs `listener` when texts arrive — with the binding's `valueHelpKey(info)`, so
 * only its views read `valueHelpText` again — or when the cache is dropped (no
 * binding: every view). Returns the unsubscribe.
 */
function onValueHelpTexts(listener: (binding?: string) => void): () => void;
```

```typescript
const info = extractValueHelp(prop)!;
onValueHelpTexts(() => render()); // read again when a text lands
function render() {
  const text = displayValue({}, row.categoryId, {
    valueText: () => valueHelpText(info, row.categoryId),
  });
  el.textContent = text ?? String(row.categoryId); // `Laptops (2)`, `2` until it arrives
}
```

When the code shows alone:

- No label is declared, or the label field is not readable (see
  [`resolveValueHelp`](#resolvevaluehelp-url-options-resetvaluehelpcache)).
- Limitations — no lookup: the dictionary is keyed by more than one field, or
  the binding's filter refers to host values (`info.hostFilter`) while its key
  is not the dictionary's single primary key.
- The dictionary's `/meta` cannot be read (403, 404, no network), also when its
  cache entry is made again (evicted, another UI locale): it is not asked again
  until `resetMetaCache()` / `invalidateValueHelpCache()`.
- A successful answer holds no row for the code, several rows hold it with
  different texts (never the first row's), or its text is empty: the code
  shows alone until the cache is dropped.
- A lookup fails: its codes show alone and are asked again after 30 s — the
  `onValueHelpTexts` listeners then run, so a view that does not render again
  reads too. A failure is never kept as "no text".

The cache keeps the 10 000 most recently read texts per dictionary, scope and
label field. `invalidateValueHelpCache` makes them stale: a read returns the
old text and asks once again, rows read before it land as stale texts.
Dropping or staling it runs the `onValueHelpTexts` listeners, so mounted views
read again.

### `displayValue(holder, value, opts?)` / `codeOf(value)`

_Since 0.1.207._ The words a value shows as — the one rule behind the table
cells, the filter chips, the export and the read-only form fields, in this
order:

1. the label of its option (`optionLabel`: `@ui.literalLabel`, a form field's
   own options);
2. `Yes` / `No` for a boolean (`UI_YES` / `UI_NO`, in the UI locale);
3. a code (`codeOf`) with its text, arranged (`arrangeText`): its
   `@ui.valueLabel` sibling's (`opts.siblingText` — it wins even when empty,
   then the code shows alone), else its dictionary's (`opts.valueText()`,
   called only when reached, so a value an option labels sends no lookup).

`undefined` when none applies: the value shows as itself. `codeOf` is the one
"is this a code" guard: a non-empty string, or a finite number written out.

```typescript
function displayValue(
  holder: { options?: readonly TFormEntryOptions[] }, // a column, or `{ options }` of a form field
  value: unknown,
  opts?: DisplayValueOptions,
): string | undefined;
function codeOf(value: unknown): string | undefined;

interface DisplayValueOptions {
  /** The code as the caller writes it (a cell's number in its locale). Default: the code. */
  keyText?: string;
  /** The value's `@ui.valueLabel` sibling's text, read from its row, with the annotation's arrangement. */
  siblingText?: { text: unknown; arrangement: ValueLabelArrangement };
  /** The dictionary text of the code (`valueHelpText`) — called only when reached. */
  valueText?: () => ValueText | undefined;
  /** Words booleans. Default: the active UI texts. */
  t?: UiT;
}
```

### `arrangeText(key, text, arrangement?)` / `valueLabelOf(prop)`

_Since 0.1.190._ The one rendering of a code with its text — a sibling's
(`@ui.valueLabel`) or a dictionary's ([`valueHelpText`](#value-help-texts),
since 0.1.207). Cells, export, filter chips and form fields use it; so can a
custom cell.

```typescript
type ValueLabelArrangement = "textKey" | "keyText" | "text";
interface ValueLabel {
  /** The field holding the text: a sibling's name (`@ui.valueLabel`), or a field of the dictionary (`ResolvedValueHelp.label`). */
  field: string;
  arrangement: ValueLabelArrangement;
}
/** `textKey` (default) `text (key)`, `keyText` `key (text)`, `text` the text alone. An empty text yields `key`; an empty key yields `""`. */
function arrangeText(key: string, text: unknown, arrangement?: ValueLabelArrangement): string;
/** The field's `@ui.valueLabel`, the arrangement defaulted to `textKey`; `undefined` without one. */
function valueLabelOf(prop: TAtscriptAnnotatedType): ValueLabel | undefined;
```

## Grid layout

Framework-agnostic helpers for `@ui.form.grid.colSpan` / `@ui.form.grid.rowSpan`. Each annotation has the shape `{ desktop, narrow? }` — `getFieldMeta(prop, UI_FORM_GRID_COL_SPAN)` returns a `GridSpanArgs`.

```typescript
const DEFAULT_COL_SPAN: number; // 12
const DEFAULT_ROW_SPAN: number; // 1

interface GridSpec {
  col: { desktop: number; narrow: number };
  row: { desktop: number; narrow: number };
}

interface GridSpanArgs {
  desktop: string;
  narrow?: string;
}

/** Accepts `"1"`–`"12"` and the aliases `"full"` (12), `"half"` (6), `"third"` (4). */
function parseColSpan(raw: string | undefined): number | undefined;

/** Accepts numeric strings `"1"`+; rejects `"0"`, negatives, decimals, aliases. */
function parseRowSpan(raw: string | undefined): number | undefined;

/** Compose a resolved spec from already-extracted `colSpan` / `rowSpan` annotation values. */
function resolveGridSpec(
  colSpan: GridSpanArgs | undefined,
  rowSpan: GridSpanArgs | undefined,
): GridSpec;

/** Emit `col-span-X` / `row-span-X` + `as-narrow:` variants for the spec. */
function buildGridClasses(spec: GridSpec): string;
```

See [Grid Layout](/forms/grid-layout).

## Decimal helpers

Framework-agnostic decimal-string formatting and parsing — shared by `@atscript/vue-form` AsDecimal and `@atscript/vue-table` cells. Storage is string-only so DB-precision decimals never bounce through floats.

```typescript
interface CurrencyDisplay {
  /** Narrow symbol: `$` / `€` / `US$`, by locale; the code itself when `Intl` rejects it. */
  symbol: string;
  /** Whether the symbol sits before or after the amount. */
  position: "prefix" | "suffix";
}
interface DecimalParts {
  sign: "" | "-";
  /** Integer digits, no grouping, no leading zeros beyond `"0"`. */
  integer: string;
  /** Fraction digits as given, no separator; `""` when absent. */
  decimal: string;
}
interface FormatDecimalOptions {
  value: string | number | null | undefined;
  /** Fraction digits: pads with zeros, cuts further digits (not rounded); with a `currency`, the minimum. */
  scale?: number;
  locale?: string;
  /** `Intl.NumberFormat` currency style. Money is never cut: every digit, at least `scale`, else the currency's (since 0.1.208). */
  currency?: string;
  /** Without a currency: `"<number> <unit>"`, the unit as given. */
  unit?: string;
  /** Group thousands. Default: when `currency`, `unit` or `scale` is set. */
  useGrouping?: boolean;
}

/** `s` with exactly `scale` fraction digits (padded or cut; `roundHalfUp` rounds); `s` itself when `scale` is `undefined`. */
function enforceScale(
  s: string,
  scale: number | undefined,
  opts?: { roundHalfUp?: boolean },
): string;
/** Display text of a decimal — from its text, never through a float; `""` for an empty value, a non-number text as it is. */
function formatDecimalForDisplay(opts: FormatDecimalOptions): string;
/** Typed text → canonical decimal (`"1234.56"`): either separator, the locale's grouping dropped, scale not enforced; `null` when invalid. */
function parseDecimalInput(raw: string, locale?: string): string | null;
/** The currency's fraction digits (JPY 0, USD 2, KWD 3); `undefined` for a code `Intl` rejects. */
function getCurrencyDecimals(code: string, locale?: string): number | undefined;
function getCurrencyDisplayParts(code: string, locale?: string): CurrencyDisplay;
/** `"."` in en-US, `","` in fr-FR. */
function getDecimalSeparator(locale?: string): string;
/** `","` in en-US; `""` when the locale groups with none. */
function getThousandsSeparator(locale?: string): string;
/** An integer digit string with the locale's grouping inserted. */
function groupInteger(integer: string, locale?: string): string;
function joinDecimalString(parts: DecimalParts): string;
function splitDecimalString(s: string): DecimalParts;
```

## Column helpers

```typescript
function getSortableColumns(def: TableDef): ColumnDef[];
function getFilterableColumns(def: TableDef): ColumnDef[];
function getColumn(def: TableDef, path: string): ColumnDef | undefined;
```

`getFilterableColumns` returns the value-filterable columns (`filterable: true`). To list every column a filter UI can offer — existence-only columns included — filter with `isColumnFilterable` from `@atscript/ui-table`.

## Error map utilities

```typescript
/** Error-map key of the form-level error: `"__form"`. */
const FORM_ERROR_KEY: "__form";

/** Turn a validator's error list (`validator.errors`, or a thrown `ValidatorError`'s `errors`) into an error map. A root-level error (empty path) is keyed `__form`; the first error per path wins. */
function validatorErrorsToMap(
  errors: ReadonlyArray<{ path: string; message: string }>,
): Record<string, string>;

/** Merge any number of partial error maps; falsy values are dropped, later maps win when both have a string. */
function mergeErrorMaps(
  ...maps: Array<Record<string, string | undefined> | undefined>
): Record<string, string>;

/** Return `errors` without the entries whose key is in `paths`. Identity-preserving: when no key matches, the ORIGINAL object is returned unchanged — compare `result !== errors` to detect pruning and skip spurious reactive writes. */
function omitPaths(
  errors: Record<string, string>,
  paths: ReadonlySet<string>,
): Record<string, string>;

/** Yields every ancestor prefix longest-first, including the path itself. `"a.b.c"` → `"a.b.c", "a.b", "a"`. */
function* iteratePathAncestors(path: string): Generator<string>;

/** Build `Map<absolutePath, descendantErrorCount>` so each struct in the tree renders an error-count badge in O(1). */
function buildDescendantErrorCounts(
  errors: Record<string, string | undefined>,
): Map<string, number>;
```

`buildDescendantErrorCounts` powers the count badges on `AsObject` headers.

`validatorErrorsToMap` builds the same map `getFormValidator` returns, so errors from your own `Validator` (e.g. a server-side check) feed `:errors` with the keys the form expects. `FORM_ERROR_KEY` and `validatorErrorsToMap` are exported since 0.1.158.

## Type guards

```typescript
function isArrayField(field: FormFieldDef): field is FormArrayFieldDef;
function isObjectField(field: FormFieldDef): field is FormObjectFieldDef;
function isUnionField(field: FormFieldDef): field is FormUnionFieldDef;
function isTupleField(field: FormFieldDef): field is FormTupleFieldDef;
```

## Misc utilities

```typescript
function asArray<T>(x: T | T[]): T[];

/** `@ui.form.label.singular` for array fields; falls back to `"item"`. */
/** `@ui.form.label.singular`, else `t("UI_ITEM")` ("item"); `t` defaults to the active UI texts. */
function resolveSingularLabel(prop: TAtscriptAnnotatedType | undefined, t?: UiT): string;

interface MeasurementInfo {
  /** `@db.amount.currency 'EUR'` */
  currencyCode?: string;
  /** `@db.amount.currency.ref 'field'`: the sibling holding the code */
  currencyRefField?: string;
  /** `@db.unit 'kg'` */
  unitCode?: string;
  /** `@db.unit.ref 'field'`: the sibling holding the unit */
  unitRefField?: string;
  /** `@db.column.precision precision, scale`'s scale: the digits the column stores */
  precisionScale?: number;
}
/** Always returns a `MeasurementInfo` — individual fields are `undefined` when their annotation is absent. */
function extractMeasurement(prop: TAtscriptAnnotatedType): MeasurementInfo;

/** A measured number's currency, unit and fraction digits. Since 0.1.208. */
interface Measurement {
  currency?: string;
  unit?: string;
  scale?: number;
}
/** The currency, unit and scale of the number at `path`; `read` reads a path of the same data (a row, the form's data). Since 0.1.208. */
function resolveMeasurement(
  info: MeasurementInfo,
  path: string,
  read: (path: string) => unknown,
  locale?: string,
): Measurement;

/** A date value read by `toDate`. Since 0.1.208. */
interface DateValue {
  /** The instant; a date-only value's is midnight UTC of its day. */
  date: Date;
  /** A calendar date (no time part): write it in UTC — `timeZone: "UTC"`, the `getUTC*` getters. */
  dateOnly: boolean;
}
/** A `Date`, epoch ms or date text; `undefined` when empty, invalid or the epoch instant (`0`). Since 0.1.208. */
function toDate(value: unknown): DateValue | undefined;

function str(value: unknown): string;

/**
 * AND-merge filters (`undefined` ones skipped) into one `$and`. Since 0.1.208
 * here (`@atscript/ui-table` re-exports it).
 */
function mergeFilters(...exprs: (FilterExpr | undefined)[]): FilterExpr | undefined;

/**
 * Which component renders a form field, a union variant or a table cell. Since 0.1.208.
 */
function resolveComponent<C>(
  entry: { component?: string; customType?: string; type: string },
  maps: { components?: Record<string, C>; types?: Record<string, C> },
): C | undefined;

/** `true` outside a production build. Since 0.1.208 here (`@atscript/ui-table` re-exports it). */
const DEV: boolean;
```

`mergeFilters` is how the UI ANDs every filter it sends: a nested `$and` is
flattened into the one (the fields next to it kept); one expression comes
back as is. Use it to AND your own filters into a query.

`resolveComponent` is the one order of `<AsField>`, `AsUnion`'s variants and
a table's cells — `entry` is the field's `FormFieldDef` or the column's
`ColumnDef`: the component `entry.component` names
(`@ui.form.component` / `@ui.table.component`) in `maps.components`, else
`maps.types[entry.customType]` (a form's `@ui.form.type` / `@ui.type` on a
structured field), else `maps.types[entry.type]`; `undefined` — the caller's
default (a table's is `AsTableCellValue`). A named component the map lacks
falls through to the type's; a development build (`DEV`) warns once per name:
`component "stars" is not in the components map — rendering the type's
component`. A table cell resolves with
[`resolveCellComponent`](/api/vue-table#resolvecellcomponent-column-ctx).

`DEV` reads `process.env.NODE_ENV !== "production"`, which bundlers replace
with a literal — the gate of the packages' authoring-time warnings; gate your
own with it so they cost a shipped app nothing.

`extractMeasurement` reads `@db.amount.currency*` / `@db.unit*` / `@db.column.precision` and returns a structured info record (a table column carries it too: `ColumnDef.currencyCode` …).

`resolveMeasurement` is the one rule a form field (`AsField`'s `currencyCode`, `unitCode` and `scale` props) and a table cell (`formatCellText` in `@atscript/ui-table`) write a number by. A `.ref` names the field next to the number — `price.currency` for `price.amount` — and only a non-empty string counts. The `scale` is the currency's fraction digits (CLDR) capped at the declared storage scale (`@db.column.precision`'s): `USD` with scale `0` → `0`, `KWD` with scale `2` → `2`, `USD` with scale `4` → `2`; without a currency, the storage scale. A stored digit is never cut: a cell pads money to `scale` and still shows any further digit the amount holds (`$0.1234` in a `USD` column of scale `4`) — `formatDecimalForDisplay` writes it so; a form input (`useAsDecimal`) shows and edits at `scale` widened to the digits the stored value holds, up to the storage scale when one is declared (`0.1234` stays `0.1234`, an edit keeps four digits; a new value pads to `2`). Call it when you format a measured number outside both — a custom control gets the resolved props, a custom cell `formatCellText`:

```ts
import {
  extractMeasurement,
  formatDecimalForDisplay,
  getByPath,
  resolveMeasurement,
} from "@atscript/ui";

const info = extractMeasurement(amountProp); // or a table column: it carries the same fields
const read = (path: string) => getByPath({ value: order }, path);
const text = formatDecimalForDisplay({
  value: read("price.amount") as string,
  locale,
  ...resolveMeasurement(info, "price.amount", read, locale),
});
```

`toDate` reads a stored date value — a form's date input and a table's date cell read theirs with it. The time-zone rule:

- A calendar date — a value with no time part: the `string.date` shapes `YYYY-MM-DD`, `MM/DD/YYYY`, `DD-MM-YYYY` and `D Month YYYY` — shows the same day in every time zone. `toDate` marks it `dateOnly` and reads it as midnight UTC of its day: write it in UTC. A day that does not exist (`2026-13-01`, `31/12/2026` as `MM/DD/YYYY`, `30 February 2026`) is no date; a year below 100 is that year (`0050-01-01`).
- The epoch instant — the number `0`, a `Date` or text at `1970-01-01T00:00Z` — is an unset timestamp, no date; the calendar date `1970-01-01` is a date.
- The zone applies only to a value that carries a time — a number (epoch ms), a `Date`, a text with a time: a form's date input shows it on the local clock (the clock a native date input edits), a table cell in the cell time zone (`provideCellLocale`, else the runtime's). A day picked in a form date input over a number field is stored as its local midnight, so it reads back as that day.

```ts
import { toDate } from "@atscript/ui";

const read = toDate(row.birthday); // "1990-04-12"
const text = read
  ? new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeZone: read.dateOnly ? "UTC" : timeZone,
    }).format(read.date)
  : "";
```

## Client factory

`ClientFactory` is the contract Vue tables and value-help use to build HTTP clients. Override globally to inject auth headers / retries / interceptors.

```typescript
type ClientFactory = (url: string, options?: ClientFactoryOptions) => ClientLike; // from `@atscript/db-client`, re-exported; `Client` before 0.1.190
type ClientFactoryOptions = Pick<ClientOptions, "metaKey" | "metaStore"> & { locale?: string }; // since 0.1.153; `locale` since 0.1.165

/** What `getDefaultClientFactory()` returns: generic like `Client` (since 0.1.164). */
type TypedClientFactory = <T extends AtscriptClientShape = AtscriptClientShape>(
  url: string,
  options?: ClientFactoryOptions,
) => ClientLike<T>;

function setDefaultClientFactory(factory: ClientFactory): void;
function getDefaultClientFactory(): TypedClientFactory; // never `undefined` — falls back to `(url, options) => new Client(url, options)`
function resetDefaultClientFactory(): void;
```

The factory you install is any function returning a `ClientLike`: a `Client`, one handed back from a cache, or (_since 0.1.190_) any object with the public members of `Client` that does not extend the class. `ClientLike<T>` is `@atscript/db-client`'s `Pick<Client<T>, keyof Client<T>>`; `@atscript/ui` re-exports it. The default factory you read back is generic: pass a model to get a typed client, or nothing for the untyped one. The type argument only types the client; nothing is checked at runtime.

```typescript
import { Product } from "./models/product.as";

const products = getDefaultClientFactory()<typeof Product>("/api/db/tables/products");
await products.insert({ name: "Lamp", price: 12 }); // typed against Product
```

Spread the optional second argument into the `Client` options you build (_since 0.1.153_): the library passes `metaKey` for a table given [`metaKey`](#meta-cache), `metaStore: false` during server rendering, and _since 0.1.165_ the app's UI `locale` (when it has one), which the client sends as `Accept-Language` so `/meta`, action forms and error bodies come back in that language. A factory that ignores it still works, but loses those behaviors.

```typescript
setDefaultClientFactory((url, options) => new Client(url, { ...options, fetch: appFetch }));
```

A factory that hands back cached clients keeps one per URL **and locale** — a client answers in the locale it was created with:

```typescript
const clients = new Map<string, Client>();
setDefaultClientFactory((url, options) => {
  const key = `${url}#${options?.locale ?? ""}`;
  let client = clients.get(key);
  if (!client) clients.set(key, (client = new Client(url, { ...options, fetch: appFetch })));
  return client;
});
```

::: warning BREAKING
Since 0.1.165 the library asks a factory for a client per URL **and locale**
(`options.locale`). A factory that caches clients by URL alone hands the
first locale's client to every locale: `/meta`, action forms and errors come
back in the wrong language, and that language's texts are merged into the
other locale. Key cached clients by URL and `options.locale`, as above.
:::

## Meta cache

A single `/meta` fetch per URL and UI locale is cached across `useTable` instances and `resolveValueHelp` calls. `getMetaEntry` is synchronous — the promises on the entry resolve once the underlying fetch settles.

```typescript
function getMetaEntry(
  url: string,
  factory?: ClientFactory,
  options?: MetaEntryOptions,
): MetaCacheEntry;
/** One per UI locale (since 0.1.165): `texts` defaults to the active UI texts; `useTable` passes the app's. */
function getMetaTableDef(
  entry: MetaCacheEntry,
  texts?: { locale(): string | undefined; t: UiT },
): Promise<TableDef>; // since 0.1.153
function retainMetaEntry(entry: MetaCacheEntry): () => void; // since 0.1.154
function setMetaCacheMaxEntries(max?: number): void; // since 0.1.154 — default 100
function resetMetaCache(): void;
function setMetaCacheIdentity(key: string | null | undefined): void; // since 0.1.151
function getMetaCacheIdentity(): string | null | undefined; // since 0.1.153
function onMetaCacheReset(listener: () => void): () => void; // since 0.1.153

interface MetaEntryOptions {
  metaKey?: string; // since 0.1.153 — `/meta` revalidation key, default the URL
  /** Since 0.1.165 — the app's UI texts; default: the active ones. Components pass their app's. */
  texts?: {
    locale(): string | undefined;
    merge(locale: string | undefined, served: unknown): void; // receives `/meta` `type.$i18n`
  };
}

interface MetaCacheEntry {
  client: ClientLike; // from `@atscript/db-client`; `Client` before 0.1.190
  meta: Promise<MetaResponse>;
  type: Promise<TAtscriptAnnotatedType>; // pre-deserialized
  resolved?: Promise<ResolvedValueHelp>; // populated lazily by `resolveValueHelp`
}
```

`/meta` is projected per user — the server strips the columns, actions and value-help a role may not use — so the cache belongs to one signed-in viewer:

- **Bind it to the viewer** (_since 0.1.151_). Call `setMetaCacheIdentity(key)` with a key naming the user and role (e.g. `` `${userId}:${role}` ``, `null` when signed out) after login, after logout and whenever you reload the current user. A different key resets the cache; the same key keeps it. Without it, an SPA that logs out and signs in as another user without a page reload keeps rendering the previous user's columns and actions. Binding an identity also turns on the [table-presets cache](/tables/presets#session-cache) (_since 0.1.153_).
- **`resetMetaCache()`** drops every entry, the value-help searches shared under them and — _since 0.1.151_, with `@atscript/db-client` ≥ 0.1.151 — the `/meta` each cached `Client` memoizes (`Client.invalidateMeta()`), so a `ClientFactory` that reuses `Client` instances refetches too. _Since 0.1.153_ it also clears the `@atscript/db-client` meta stores (the shared default one, and any custom `metaStore` your factory gave a cached client) and runs every `onMetaCacheReset` listener (the presets cache registers one). Components already mounted keep the entry they hold; remount them (e.g. navigate) to pick up the new `/meta`. Clients you use outside the cache (`client.meta()`, `client.action()` on a client you keep yourself) need their own `invalidateMeta()` call.
- **Server rendering never caches** (_since 0.1.151_). Without a browser `window`, every `getMetaEntry` call builds a fresh entry, so one viewer's render never sees another's `/meta`, and _since 0.1.153_ the factory is asked for `metaStore: false` so no `/meta` body lands in a process-wide store. Your server-side `ClientFactory` must not hand one `Client` to several requests either — a `Client` memoizes its `/meta`. Never mutate the `meta` object an entry resolves to: in-process consumers may share it by reference.

### One entry per UI locale

_Since 0.1.165._ Each entry belongs to the locale of `options.texts` (in Vue, `useTable` and the value-help pass the app's texts from `provideAsLocale`; without `texts`, the active UI texts, see `setUiLocale`). Its client is created with that `locale`, so it asks `/meta` in it (`Accept-Language`); the texts `/meta` serves (`type.$i18n`: validator templates, built-in UI texts, translated expression texts) are merged into the app's texts for that locale once it arrives. After a locale switch, remounted views get the new locale's entry; switching back finds the previous one still cached. A server render passes the request's texts and gets a fresh, uncached entry as before; nothing is kept per locale in module state. On a server the process-wide texts (`setUiLocale`, the default without `texts`) never take served texts — one request's language must not reach the next.

### Size limit

_Since 0.1.154._ The cache keeps the 100 most recently used entries (one per URL and locale); a hit makes an entry the most recent, and older entries beyond the limit are dropped (their `type` / `TableDef`, shared per `ETag`, go with the last entry using them). An app that opens many parametric URLs (`/api/db/ticket-issue/${key}`) no longer grows the cache for the life of the tab. 100 covers a page's tables plus the dictionaries its filters and forms pick from, and the recent navigation history; revisiting a dropped URL costs one `/meta` request — a `304` when the db-client meta store still holds its body. Dropping entries never clears the shared default meta store; a custom `metaStore` your factory supplied is cleared once no cached entry uses it any more, since a reset would no longer reach it.

```typescript
setMetaCacheMaxEntries(300); // keep more; `Infinity` = no limit, no argument = back to 100
```

Entries in use are never dropped: `useTable` (so every mounted `<AsTableRoot>` and its filter pickers) and the form value-help hold their entry until their component unmounts, and may push the cache past the limit while they do. Hold an entry you keep using outside those yourself:

```typescript
const entry = getMetaEntry(url);
const release = retainMetaEntry(entry);
// … later, when done (idempotent):
release();
```

An entry dropped while you still use it keeps working, but the next `getMetaEntry(url)` builds a new entry and `Client` (with the factory passed then), and a dropped entry's `Client` forgets its memoized `/meta`. `resetMetaCache()` and a new `setMetaCacheIdentity()` key still drop every entry, held or not.

### Parametric mounts (`metaKey`)

_Since 0.1.153, with `@atscript/db-client` ≥ 0.1.153._ A controller mounted under a route parameter (`/api/db/ticket-issue/:key`) serves byte-identical `/meta` for every key, but each key is its own URL — so each new key used to download the full `/meta`. Pass the route template as `metaKey` and every key shares one entry in the db-client meta store: the first visit to a new key sends the stored `ETag` as `If-None-Match` and costs a `304`.

```typescript
getMetaEntry(`/api/db/ticket-issue/${key}`, undefined, { metaKey: "/api/db/ticket-issue/:key" });
```

In Vue, pass it on the table: `<AsTableRoot :url="`/api/db/ticket-issue/${key}`" meta-key="/api/db/ticket-issue/:key">` (or `useTable(url, { metaKey })`).

- `metaKey` is honoured on the first `getMetaEntry` call per URL, like `factory`. A custom `ClientFactory` must spread its second argument into the `Client` options, or the key never reaches the client.
- Entries whose `/meta` resolved to the same `ETag` (`Client.metaEtag()`) share the deserialized `type` and the `TableDef` — a new key with an unchanged `/meta` deserializes nothing. This holds with or without `metaKey`.
- Cross-origin APIs must expose the header (`Access-Control-Expose-Headers: ETag`) and allow `If-None-Match` in CORS preflights; otherwise the client falls back to plain downloads.
- Use it only when `/meta` really does not depend on the route parameter. An app-side meta overlay that reads the parameter makes the bodies (and ETags) differ — still correct, but no `304`s.

## Cross-links

- [Forms — Annotations Reference](/forms/annotations)
- [Forms — Validation](/forms/validation)
- [Forms — References (FK)](/forms/references)
- [Tables — Annotations Reference](/tables/annotations)
- [@atscript/ui-fns](/api/ui-fns) — dynamic resolver
- atscript.dev — `.as` syntax and `Validator`

## UI texts

The built-in texts of the components, by code. Narrative: [Language & Translations](/guide/i18n).

### `AS_UI_MESSAGES` — `@atscript/ui/messages`

```typescript
import { AS_UI_MESSAGES } from "@atscript/ui/messages";

const AS_UI_MESSAGES: Readonly<Record<AsUiMessageCode, string>>; // { UI_CANCEL: "Cancel", UI_FORM_ADD: "Add {item}", … }
type AsUiMessageCode = keyof typeof AS_UI_MESSAGES;
```

Every code → its English template with `{name}` placeholders. The subpath
imports nothing (no Vue, no DOM): register it on the server with moost's
`registerMessages(AS_UI_MESSAGES)`.

### `userText` / `fieldText` / `deserializeServedType` / `markServedType`

_Since 0.1.170._ The model's own texts of a type compiled into the client, translated at render time with the same keys and rules the server translates a served schema by ([Types compiled into the client](/guide/i18n#types-compiled-into-the-client)).

```typescript
/** Translates one text; `undefined` keeps it. A `UiT` (`useAsLocale().t`) is one. */
type UserTextT = (text: string) => string | undefined;

/** The value of metadata `key` in the app's language: a text key's strings are `t(text)`, any other key stays. Never changes `value`. */
function userText<T>(key: string, value: T, t?: UserTextT): T;
/** `userText` for the static metadata `key` of `prop`. */
function fieldText(prop: TAtscriptAnnotatedType, key: string, t?: UserTextT): unknown;

/** `deserializeAnnotatedType` for a served schema: one carrying `$i18n` (even an empty `{}`) is marked translated, and a form built from it does not translate it again. */
function deserializeServedType(json: TSerializedAnnotatedType): TAtscriptAnnotatedType;
/**
 * Marks a root you got from a served, translated schema without `deserializeServedType`:
 * `client.getActionForm()` with your own `getActionFormTexts()` handling, or a type carried
 * through SSR state. Mark it when the server translated it (it returned `$i18n`).
 */
function markServedType<T extends TAtscriptAnnotatedType>(type: T): T;
```

`@atscript/vue-form`'s built-in components do this for you; use these in a custom component that renders a model text itself.

### `setUiLocale(locale, translate?)`

```typescript
type UiTextParams = Record<string, unknown>;
type UiTranslate = (
  id: string,
  params: UiTextParams | undefined,
  locale: string | undefined,
) => string | undefined;
type UiT = (id: string, params?: UiTextParams) => string;

function setUiLocale(locale: string | undefined, translate?: UiTranslate): void;
```

Browser-global locale (and optional translator) of the built-in texts, for an
app without the Vue provider (`provideAsLocale` in `@atscript/vue-form`). Code
that produces text outside components — `createTableDef` boolean labels,
`@atscript/ui-table` chip wording — reads it unless given a `t`.
`translate` works as in [`provideAsLocale`](/guide/i18n#provideaslocale-getter-translate);
its `id` is a catalog code or, since 0.1.170, the source text of a model text.
Never call it on a server rendering for many users.
