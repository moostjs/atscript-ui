---
outline: deep
---

# Annotations Reference

This is the authoritative list of every annotation a form
reads. Keep it open while you write `.as` types — most form questions
("how do I hide this field on weekends?", "how do I add a prefix `$`
to a price input?") resolve to "find the right annotation key".

Annotations come from three families:

- **`@meta.*`** and **`@expect.*`** — defined by atscript core. A form
  reads them; the language defines them. Full reference at
  [atscript.dev](https://atscript.dev).
- **`@ui.form.*`** — static UI configuration, defined by `@atscript/ui`.
- **`@ui.form.fn.*`** — dynamic JS-expression equivalents of the static
  keys. Require [`@atscript/ui-fns`](/forms/dynamic-fields) to evaluate.
- **`@ui.type`** — cross-cutting render-type override.
- **`@db.*`** — defined by `@atscript/db`. A form reads a few of them
  for measurement adornments and FK pickers. See
  [db.atscript.dev](https://db.atscript.dev).

Every table below pairs the `.as` syntax with the underlying string key —
the [annotation key constants](/api/ui#annotation-key-constants) exported by
`@atscript/ui` name them.

## `@meta.*` — semantics

Defined by the atscript core (`@atscript/typescript`). These describe
**what the field means**, independent of how it's rendered.

| Annotation              | Arg    | Effect in a form                                                                |
| ----------------------- | ------ | ------------------------------------------------------------------------------- |
| `@meta.label 'X'`       | string | Field title / structured-section title; on the type itself it titles the form.  |
| `@meta.description 'X'` | string | Help text rendered below the field label.                                       |
| `@meta.default 'X'`     | string | Default value applied by `createFormData` at form mount.                        |
| `@meta.required 'msg'`  | string | Marks the field required + supplies the validation error message.               |
| `@meta.readonly`        | flag   | Renders read-only; still validated and sent when changed (app code may set it). |
| `@meta.id`              | flag   | Marks the identity field (used by atscript-db and AsRef pickers).               |
| `@meta.sensitive`       | flag   | Hint to consumers that the value is sensitive (passwords, tokens).              |

Example:

```atscript
@meta.label 'Age'
@meta.default '18'
age: number

@meta.label 'Nickname'
@meta.required 'Nickname is required'
nickname: string
```

See [Annotations Reference](https://atscript.dev/packages/typescript/annotations-reference#meta-annotations-meta)
in the Atscript docs for the full list of meta annotations the language ships with.

## `@expect.*` — validation

Defined by atscript core. A form runs them through the standard
atscript validator (`getFormValidator(def)`) — no extra wiring on the
page.

| Annotation                             | Effect                                     |
| -------------------------------------- | ------------------------------------------ |
| `@expect.min N, 'msg'`                 | numeric lower bound                        |
| `@expect.max N, 'msg'`                 | numeric upper bound                        |
| `@expect.exclusiveMin N, 'msg'`        | numeric lower bound, N excluded            |
| `@expect.exclusiveMax N, 'msg'`        | numeric upper bound, N excluded            |
| `@expect.minLength N, 'msg'`           | string / array length lower bound          |
| `@expect.maxLength N, 'msg'`           | string / array length upper bound          |
| `@expect.pattern 're', 'flags', 'msg'` | regex match; no slashes, `''` for no flags |
| `@expect.int`                          | whole numbers only                         |

The limits of numbers are for `number` fields. A `decimal` or `long` holds text and takes none of them: see
[Limits of numbers](/forms/validation#limits-of-numbers).

On arrays, `@expect.minLength` and `@expect.maxLength` also drive the
`canAdd` / `canRemove` toggles on the rendered `AsArray` — see
[Arrays](/forms/arrays).

```atscript
@meta.label 'Username'
@meta.required 'Username is required'
@expect.minLength 3, 'Must be at least 3 characters'
@expect.maxLength 20, 'Must be at most 20 characters'
username: string
```

## `@ui.type` — built-in renderer override

The cross-surface render-type override. Flips which **built-in**
renderer a field uses on whichever surface lacks its own override
(`@ui.form.type` for forms, `@ui.table.type` for tables). The value
must be one of the built-in type ids that the form/cell type maps
know how to dispatch — `text`, `password`, `textarea`, `number`,
`decimal`, `select`, `radio`, `checkbox`, `multiselect`, `paragraph`,
`action`, `date`, `datetime`, `time`, etc.

For primitives it folds into the field's structural `type` at
FormDef-build time; for structured fields (`object`, `array`, `union`,
`tuple`) it lives in `customType` and is checked first in the lookup
(see [Component resolution](/forms/field-types#component-resolution)).

```atscript
@ui.type 'password'
password: string

@ui.type 'select'
@ui.form.options 'admin'
@ui.form.options 'user'
@ui.form.options 'guest'
role: string

@ui.type 'textarea'
bio?: string
```

For **custom** renderers, use `@ui.form.component` (and
`@ui.table.component` on the table side) instead. Those routes look up
in the dedicated `components` map — see
[Custom Components](/forms/custom-components) and
[Field Types](/forms/field-types).

## `@ui.form.*` — static UI config

The bulk of form customization lives here. Every key is **read once**
at field-setup time; values are inlined into the rendered component's
props. For values that depend on other field data, use the matching
`@ui.form.fn.*` key (next section).

### Display

| Annotation                            | Type   | Controls                                                                                                     |
| ------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------ |
| `@ui.form.placeholder 'X'`            | string | input placeholder                                                                                            |
| `@ui.form.hint 'X'`                   | string | inline hint below the input (overrides `meta.description` when both present and the field is in error state) |
| `@ui.form.label.singular 'tag'`       | string | what one item of an array is called: "Add tag"                                                               |
| `@ui.array.add.label 'New tag'`       | string | the whole text of an array's add button ([Arrays](/forms/arrays#button-texts))                               |
| `@ui.array.remove.label 'Remove tag'` | string | tooltip and accessible name of each item's remove button                                                     |
| `@ui.form.submit.text 'X'`            | string | submit button text (on the type, not on a field)                                                             |

Field descriptions come from `@meta.description`; `@ui.form.*` has no
annotation of its own for them. For dynamic descriptions use `@ui.form.fn.description` (see [Dynamic Fields](/forms/dynamic-fields)).

### Behaviour

| Annotation                          | Controls                                                                                              |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `@ui.form.hidden`                   | hide field — phantom-renders, never visible; its errors show in the form's banner                     |
| `@ui.form.disabled`                 | disable input                                                                                         |
| `@ui.form.autocomplete 'email'`     | sets the HTML `autocomplete` attribute; `'one-time-code'` for a code by email, SMS or an app          |
| `@ui.form.optionalMode 'technical'` | how this optional field is offered: `'business'` a plain input, `'technical'` the "Not set" tri-state |

For read-only, use `@meta.readonly` — it is the single source of truth
that both forms and other surfaces read. For the dynamic counterpart
use `@ui.form.fn.readonly`. It is a display flag: the field is still validated
(`@meta.required` included) and sent when it changes. A field the server owns
— derived, computed, a writable view's own field, a field the form's write may
not set (`@db.writable.*`) — is read-only through its `@db.*` annotation or
`/meta`'s `readOnly` instead, and is never sent; see
[`createFormDef`](/api/ui#createformdef-type-opts) for that rule and for a
`@meta.readonly` field the server fills.

`@ui.form.optionalMode` overrides the form's `optional-mode` for one optional
scalar field (`name?: T`), in either direction; it is a compile error on a
required field and on an optional object, array, tuple or union. See
[Optional fields](/forms/validation#optional-fields).

A disabled or read-only field shows no unset or remove ×. Its value cannot
change through the form at all:

- an unset optional field shows an inert "Not set" placeholder (technical
  mode — a business one shows its empty input, locked) and a disabled
  "Add …" button — neither switches it on;
- an object, array, tuple or union passes its read-only / disabled state to
  every field inside it, so an array's items, an object's members and a union's
  variant are locked with it, and a read-only array has no working Add, remove
  or Clear (a nested `<AsForm>` that a custom component renders starts
  unlocked);
- a read-only select renders as a read-only text input showing the option's
  label (a native `<select>` ignores `readonly`) — the field's
  `displayText()`: its own option's label, else a code with its dictionary
  text; a read-only radio group disables every option but the checked one.

The value can still be set programmatically.
A `@db.column.derived` field is read-only without any `@ui.*`
annotation — see [`createFormDef`](/api/ui#createformdef-type-opts).
So is an `@db.onUpdate.now` field (`number.timestamp.updated`) in a form
built with `createFormDef(type, { mode: "edit" })`: the server sets it on
every update. So is an `@db.onUpdate.inc` field — see
[`createFormDef`](/api/ui#createformdef-type-opts). So is a
`@db.writable.update` field in a create form and a `@db.writable.create` one in
an edit form — see [A form per write mode](/api/ui#a-form-per-write-mode).

### Layout

| Annotation                                                       | Controls                                             |
| ---------------------------------------------------------------- | ---------------------------------------------------- |
| `@ui.form.order N`                                               | sort order within siblings                           |
| `@ui.form.grid.colSpan 'full' \| 'half' \| 'third' \| '1'..'12'` | grid column width (12-col grid)                      |
| `@ui.form.grid.rowSpan '1'..'4'`                                 | grid row span                                        |
| `@ui.form.classes 'a b'`                                         | extra classes on the field wrapper                   |
| `@ui.form.styles { ... }`                                        | inline style object                                  |
| `@ui.form.attr { ... }`                                          | extra HTML attributes forwarded to the input element |

See [Grid Layout](/forms/grid-layout) for the 12-column grid and the
`full`/`half`/`third` aliases.

### Adornments

Read together to drive the merged prefix / suffix chrome inside
numeric and decimal inputs.

| Annotation                                | Effect                                              |
| ----------------------------------------- | --------------------------------------------------- |
| `@ui.form.prefix '$'`                     | literal prefix string                               |
| `@ui.form.prefix.ref 'currency'`          | resolve prefix from a sibling field's current value |
| `@ui.form.prefix.icon 'icon-credit-card'` | render an icon glyph as the prefix                  |
| `@ui.form.suffix '%'`                     | literal suffix string                               |
| `@ui.form.suffix.ref 'unit'`              | resolve suffix from a sibling field                 |
| `@ui.form.suffix.icon 'icon-percent'`     | suffix icon glyph                                   |

Currency and unit values are also pulled from `@db.amount.currency*`
and `@db.unit*` — see [DB annotations](#db-annotations-cross-cutting)
below.

### Actions

| Annotation                                             | Effect                                                                                  |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `@ui.type 'action'`                                    | renders the field as an action button (uses `AsAction`)                                 |
| `@ui.form.action { id, label }`                        | declares the action's id + label; `AsForm` emits `action` with the form data when fired |
| `@ui.form.pushDown`                                    | render this field in its own grid **below** the submit button instead of above it       |
| `@ui.form.attr 'text', '…'`                            | on an action field — text rendered before the link (e.g. "Already have an account?")    |
| `@ui.form.attr 'align', 'left' \| 'center' \| 'right'` | on an action field — alignment of the text + link row (default `left`)                  |
| `@ui.form.submit.text 'Save'`                          | on the type itself — submit button text                                                 |

See [Actions](/forms/actions) for the action lifecycle, below-submit placement,
and how `AsWfForm` extends this with workflow round-trips.

### Choice fields

| Annotation                                 | Effect                                        |
| ------------------------------------------ | --------------------------------------------- |
| `@ui.form.options 'a' \| 'b' \| 'c'`       | static option list for `select` / `radio`     |
| `@ui.form.options [{ value, label }]`      | richer static option list (objects)           |
| `@ui.form.fn.options '(v, data) => [...]'` | dynamic options (requires `@atscript/ui-fns`) |

`@ui.form.options` accepts either a string-literal-union shorthand or
an explicit array. Inline string unions (`'admin' | 'user'` directly
on the field type) are extracted automatically — no
`@ui.form.options` needed:

```atscript
role: 'admin' | 'user' | 'guest'
```

The same option sources also feed the `multiselect` renderer on array
fields — see [Field Types — Multi-select arrays](/forms/field-types#multi-select-arrays)
for the dispatch rules.

### Custom validation

| Annotation                                       | Effect                                                                                               |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `@ui.form.validate '(v) => !!v \|\| "required"'` | custom validator expression (requires `@atscript/ui-fns`). Returns `true` on pass or a string error. |

The validator receives `(value, data, context)`. It is allowed on a
field, a type and an interface; on the form's root interface it is a
form-level rule. See [Validation](/forms/validation) and
[Form-level errors](/forms/validation#form-level-errors).

### Component swap

| Annotation                     | Effect                                                                                                                                                                                                                     |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ui.form.type 'textarea'`     | Flips to a different **built-in** renderer (`text`, `password`, `textarea`, `number`, `decimal`, `select`, `radio`, `checkbox`, `multiselect`, `date`, `datetime`, `time`, `paragraph`, `action`). Reserved for built-ins. |
| `@ui.form.component 'MyInput'` | Resolves a **named** component from the `components` map (highest precedence). The dedicated mechanism for custom renderers.                                                                                               |

Resolution precedence:

```text
@ui.form.component  →  components[name]
@ui.form.type       →  types[customType]
field.type          →  types[type]
```

`@ui.form.type` is preferred for structured types where you want the
type-map (so the swap also applies to nested same-typed fields);
`@ui.form.component` is preferred when you have a one-off swap or
multiple shapes of the same structural type that need different
renderers. See [Custom Components](/forms/custom-components).

## `@ui.form.fn.*` — dynamic UI config

Identical key namespace to `@ui.form.*` but the value is a JS
function expression. The expression is parsed and evaluated through
`@atscript/ui-fns` against a per-field scope:

```ts
type TFnScope = {
  v: unknown; // current field value
  data: Record<string, unknown>; // entire form domain data
  context: Record<string, unknown>; // form-level context
  entry: { type; component; name; optional; disabled; hidden; readonly };
};
```

Field-level (declared on a prop):

| Annotation                | Computes                                                                          |
| ------------------------- | --------------------------------------------------------------------------------- |
| `@ui.form.fn.label`       | label string                                                                      |
| `@ui.form.fn.description` | description string                                                                |
| `@ui.form.fn.hint`        | hint string                                                                       |
| `@ui.form.fn.placeholder` | placeholder string                                                                |
| `@ui.form.fn.hidden`      | boolean                                                                           |
| `@ui.form.fn.disabled`    | boolean                                                                           |
| `@ui.form.fn.readonly`    | boolean                                                                           |
| `@ui.form.fn.classes`     | class object / string                                                             |
| `@ui.form.fn.styles`      | style object                                                                      |
| `@ui.form.fn.attr`        | HTML attribute map                                                                |
| `@ui.form.fn.options`     | dynamic option list                                                               |
| `@ui.form.fn.value`       | derived value (readonly fields are auto-synced; phantom paragraph/action display) |

Top-level (declared on the root `interface` / `type`, receives `(data, context)`):

| Annotation                    | Computes                        |
| ----------------------------- | ------------------------------- |
| `@ui.form.fn.title`           | dynamic form title              |
| `@ui.form.fn.description`     | dynamic form description        |
| `@ui.form.fn.submit.text`     | dynamic submit button text      |
| `@ui.form.fn.submit.disabled` | dynamic submit-disabled boolean |

Example — hide a "Room" field when no Floor has been picked:

```atscript
@meta.label 'Room'
@ui.form.fn.hidden '(v, data) => !data.contact?.department?.floor'
room?: string
```

Full coverage in [Dynamic Fields](/forms/dynamic-fields).

::: warning Trade-offs
Every `@ui.form.fn.*` key on a field promotes it from the static
fast-path to the dynamic path. The
dynamic path builds a reactive `TFnScope` per evaluation, so reach
for `fn.*` when the value depends on other form state and stick with
the static keys when it doesn't.
:::

## DB annotations (cross-cutting)

A form reads these even though they're defined by `@atscript/db`.
Use them on `.as` types that are shared between the form and the
database layer — you write the metadata once and both surfaces pick it
up. Full coverage at [db.atscript.dev](https://db.atscript.dev).

### Currency & units

| Annotation                      | Effect on form                                                                            |
| ------------------------------- | ----------------------------------------------------------------------------------------- |
| `@db.amount.currency 'USD'`     | hard-code the currency — drives `AsDecimal`'s prefix glyph + `Intl.NumberFormat` decimals |
| `@db.amount.currency.ref 'cur'` | resolve currency from a sibling field at runtime                                          |
| `@db.unit 'kg'`                 | hard-code a measurement unit — drives suffix                                              |
| `@db.unit.ref 'unit'`           | resolve unit from a sibling                                                               |
| `@db.column.precision 10, 2`    | numeric precision, scale; `scale` caps the displayed decimals                             |

### Foreign keys (AsRef value-help)

| Annotation                       | Effect                                     |
| -------------------------------- | ------------------------------------------ |
| `@db.rel.FK` + `field: Other.id` | declares a foreign-key relation            |
| `@db.http.path '/api/customers'` | URL the `AsRef` picker queries for options |

When both are present the field renders an `AsRef` picker by default
(searchable, paged, server-driven). See [References](/forms/references).

`@ui.valueHelp` binds a field to a dictionary without a foreign
key — see [References](/forms/references#binding-without-a-foreign-key-ui-valuehelp).
Its filter can name fields of the form
(`country = Customer.country` — [values of the form narrow the picker](/forms/references#values-of-the-form-narrow-the-picker)),
`@ui.valueHelp.fill 'local', 'targetField'` makes a pick fill other fields
([fills](/forms/references#a-pick-fills-other-fields-ui-valuehelp-fill)),
`@ui.valueHelp.column 'field'` sets the picker dialog's columns
([picker dialog](/forms/references#a-picker-dialog-asrefpicker)), and
`@ui.form.type 'select'` on a bound field lists the dictionary's values
([dropdown](/forms/references#a-dropdown-from-a-dictionary)).
A bound field whose dictionary declares `@ui.dict.label` (or whose binding
names one with `@ui.valueHelp.label`) shows its code with the
dictionary row's text in read-only fields and in the reference field while it
is not focused — see [A code with its text](/forms/references#a-code-with-its-text-ui-dict-label).
`@ui.valueLabel 'field', 'arrangement'?` does the same with the
text of a sibling field — see [A code with a text of the row](/forms/references#a-code-with-a-text-of-the-row-ui-valuelabel).
`@ui.literalLabel` labels the literals of a union field's select / radio options
without restating them in `@ui.form.options` — see
[Union labels](/tables/filtering#union-labels). On a `boolean`
it names `'true'` / `'false'`: the field stays a checkbox, and a read-only one
shows the label instead (`Yes` / `No` when unlabelled) — see
[Boolean labels](/tables/filtering#boolean-labels).

## Cross-cutting reads

A few patterns you'll see again and again:

- **Optional + required** — `firstName?: string` with `@meta.required`
  means "if you provide it, you must provide a value". A create form leaves
  it out when emptied; an edit form in the business mode reports it
  `REQUIRED` when emptied, as the server would, and only there it shows the
  `*` (see [The required marker](/forms/validation#the-required-marker)).
- **Optional fields** — `name?: T` renders as a plain input (business
  mode) or with the "Not set" tri-state (technical) — see
  [Optional fields](/forms/validation#optional-fields).
- **Phantom fields** — fields with no input element (paragraphs,
  actions) read `@meta.default` (or `@ui.form.fn.value` dynamically) as
  the displayed value.
- **Order resolution** — `@ui.form.order` is numeric; ties fall through
  in declaration order. Mixing some-ordered + some-unordered fields
  works. Unordered fields come after ordered ones.
- **Order with `extends`** — an interface's declaration order puts the
  inherited fields first, then its own. To show an own field earlier
  (`SignupForm extends NamedForm { username }` with `username` on top),
  give it a `@ui.form.order` lower than the fields it should precede — or
  order every field you care about.

## Next steps

- [Field Types](/forms/field-types) — what each `@ui.type` value
  resolves to.
- [Validation](/forms/validation) — `@expect.*`, `@ui.form.validate`,
  external errors.
- [Dynamic Fields](/forms/dynamic-fields) — full coverage of
  `@ui.form.fn.*`.
- [References](/forms/references) — `@db.rel.FK` and value-help pickers.
