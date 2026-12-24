# forms

`<AsForm>` / `<AsField>` / `<AsIterator>` API, the built-in type map, the atscript primitive → field-type mapping, and the three-layer validation pipeline.

## Contents

- [AsForm](#asform)
- [AsField](#asfield)
- [AsIterator](#asiterator)
- [Default type map](#default-type-map)
- [Atscript primitive → field type](#atscript-primitive--field-type)
- [Validation](#validation)
- [Optional fields](#optional-fields)
- [firstValidation strategies](#firstvalidation-strategies)
- [Fresh-fields suppression](#fresh-fields-suppression)
- [External errors](#external-errors)
- [Form-level submit validator](#form-level-submit-validator)

## AsForm

Root component. Renders an HTML `<form>`, owns the form-state machine, wires provide/inject for all descendants, and dispatches all emits.

### Props

| Prop                  | Type                                  | Default        | Description                                                                                                                                                             |
| --------------------- | ------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `def`                 | `FormDef`                             | —              | Required. The form definition.                                                                                                                                          |
| `formData`            | `{ value: TFormData }`                | internal `{}`  | External wrapped container.                                                                                                                                             |
| `formContext`         | `TFormContext`                        | `undefined`    | App-wide context for validators / dynamic fn scope.                                                                                                                     |
| `types`               | `TAsTypeComponents`                   | —              | Required. Built-in renderer-id → component map.                                                                                                                         |
| `components`          | `Record<string, Component>`           | `undefined`    | Custom-name → component map. Targeted by `@ui.form.component`.                                                                                                          |
| `errors`              | `Record<string, string \| undefined>` | `undefined`    | Server errors keyed by absolute path; `__form` for top-level.                                                                                                           |
| `firstValidation`     | `TFormState['firstValidation']`       | `'on-change'`  | See [firstValidation strategies](#firstvalidation-strategies).                                                                                                          |
| `hideRootTitle`       | `boolean`                             | `false`        | Suppress the root field's `@meta.label` heading.                                                                                                                        |
| `defaultOpenSections` | `boolean`                             | `false`        | Start the form's sections open, also ones that appear later. With a store lifted above the form: `provideAsNestedSectionsStore({ defaultOpen: true })`.                 |
| `optionalMode`        | `'business' \| 'technical'`           | app default    | How optional scalar fields render. See [Optional fields](#optional-fields).                                                                                             |
| `hideSubmit`          | `boolean`                             | `false`        | Suppress the default submit button. Required because an empty `<template #form.submit />` does not suppress fallback.                                                   |
| `loading`             | `boolean`                             | `false`        | `inert` body + loading overlay; nothing submits meanwhile (outside button, `submit()` → `{ ok: false, errors: [] }`, no event); keyboard focus comes back when it ends. |
| `clientFactory`       | `ClientFactory`                       | global default | Per-form factory for value-help HTTP clients.                                                                                                                           |

### Emits

| Event                | Payload                                                                | When                                                                                                                                                                                                                                              |
| -------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `submit`             | `(data: TFormData)`                                                    | Form submitted; validation passed. `data` is normalized (`@normalize.*`).                                                                                                                                                                         |
| `error`              | `(errors: TAsFormError[])` — `{ path, message }[]`                     | Submit attempted; validation failed. `TAsFormError` is exported.                                                                                                                                                                                  |
| `action`             | `(name: string, data: TFormData)`                                      | A `@ui.form.action` button (or `@wf.action.withData`) fires. `data` = normalized, nav-skipped, NOT validated. Exposed `action(name)` fires one.                                                                                                   |
| `unsupported-action` | `(name: string, data: TFormData)`                                      | Action name dispatched but no field declares it.                                                                                                                                                                                                  |
| `change`             | `(type: TAsChangeType, path: string, value: unknown, data: TFormData)` | Leaf blur (a multiselect / tags / custom whole-value control too: `'update'` with the whole value) / array add+remove / union switch. For dirty state + an `@atscript/db` patch of edits, see [form-change-tracking.md](form-change-tracking.md). |

### Submit outcome + template ref

`submit()` — on the template ref, in the slot props, and `useAsForm().onSubmit()` — returns `TAsFormSubmitResult` next to the event it emits: `{ ok: true, data }` (`data` = what `@submit` carries) or `{ ok: false, errors }` (= what `@error` carries). Several forms saved by one button: `const a = formA.value!.submit(), b = formB.value!.submit(); if (a.ok && b.ok) save(a.data, b.data)`. With `firstValidation: 'none'` nothing is validated → always `ok: true`, unless `loading`.

Type the template ref with `AsFormExposed<typeof formData>` (`ref<AsFormExposed<typeof formData>>()`); `InstanceType<typeof AsForm>` does not compile (`AsForm` is generic). Members: `submit`, `action`, `reset`, `revert`, `clearErrors`, `setErrors`, `isDirty`, `changes`, `getPatch`, `getChanges`, `isDirtyPath`, `rebase`, `rebaseOnto`.

### Slots

Every slot is spread with the full `useAsForm` **slot-props bag** (`title`, `description`, `data`, `errors`, `formError`, `hiddenErrors`, `disabled`, `loading`, `submitText`, `submit`, `action`, `reset`, `revert`, `clearErrors`, `setErrors`, `dismissError`, `dismissFormError`, `formContext`) — documented once in [customization.md → AsForm slot-props bag](customization.md#asform-slot-props-bag). The per-slot extras below layer on top of it.

| Slot           | When                                                                                                                   | Default                                |
| -------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `form.header`  | Above everything inside `<form>`. Use for breadcrumbs / page-level chrome.                                             | empty                                  |
| `form.before`  | Above `<AsField :field="def.rootField" />`.                                                                            | empty                                  |
| `form.after`   | Below the root field; above the error banner.                                                                          | empty                                  |
| `form.error`   | Form-level banner: `formError` + errors no field shows (`hiddenErrors`). Receives `{ message, dismiss }`.              | Built-in `<div role="alert">`.         |
| `form.submit`  | Submit button. Receives `{ disabled, text, ... }`. **Empty slot does not suppress fallback** — use `hide-submit` prop. | Built-in `<button>` with `submitText`. |
| `form.footer`  | Below submit.                                                                                                          | empty                                  |
| `form.loading` | Inside the loading overlay (when `loading=true`).                                                                      | Spinner icon.                          |

## AsField

Renders one field — resolves all annotations, picks the component, manages model binding, and dispatches change/blur events.

### Props

| Prop          | Type           | Description                                                                          |
| ------------- | -------------- | ------------------------------------------------------------------------------------ |
| `field`       | `FormFieldDef` | Required. The field definition from `def.fields[i]` or `def.rootField`.              |
| `error`       | `string`       | Inline override (rare — server errors usually go through `:errors` on AsForm).       |
| `onRemove`    | `() => void`   | Remove-this-item callback. Set by `AsArray` when iterating items.                    |
| `canRemove`   | `boolean`      | Whether removal is allowed (respects `@expect.minLength`).                           |
| `removeLabel` | `string`       | Name of the remove button (`@ui.array.remove.label`).                                |
| `arrayIndex`  | `number`       | Zero-based index when rendered as a direct array item; drives the `#N` label suffix. |

### Component resolution

```typescript
// `field.component` = `@ui.form.component`, set by `createFormDef`
const resolvedComponent = computed(() =>
  resolveComponent(field, { components: components?.value, types: types?.value }),
);
```

Precedence:

1. `@ui.form.component 'name'` → `:components[name]` (a name the map lacks falls through)
2. `@ui.form.type 'id'` / `@ui.type 'id'` → `:types[customType]` (for structured kinds — primitives fold the override into `field.type` at create-def time)
3. Structural `field.type` → `:types[type]`

If no entry matches, AsField renders an inline diagnostic `[Label] No component for type "X" (component "Y" not supplied)`. Union variants and table cells share the order (`resolveComponent` in `@atscript/ui`) — see [customization.md](customization.md).

### Write-only fields (`db.writeOnly`)

Fields whose prop metadata carries `db.writeOnly` (from `@db.writeOnly` on the model or an ARBAC overlay stamp — the server never returns their value) render as **set-only inputs**: the placeholder defaults to `(hidden — enter a value to replace)` unless `@ui.form.placeholder` overrides it. The input always starts empty (reads never populate it); leaving it untouched keeps the key absent from the model, so an edit-submit omits it and the stored value is preserved. Entering a value writes it; an optional one emptied again is `undefined` in every [optional mode](#optional-fields), and on an edit form (`mode: "edit"`) a required one too — there a required one left empty is valid and unmarked (no `*`), except inside an array or a tuple. A create form requires it. No special component is needed — this is default AsField behavior.

### What AsField provides downward

When the field is structured (object/array/tuple) or a union, AsField provides:

- the absolute path of this field (`useAsPath()`), so children compute `parent.child.grandchild`.
- the incremented nesting level (`useAsLevel()`; root structure = 0, each nested struct/array/union increments).

## AsIterator

Renders all fields of a definition. Used to splice in additional fields under a specific path prefix, or to render the root field list manually.

### Props

| Prop          | Type         | Description                                                                                                                   |
| ------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `def`         | `FormDef`    | Definition whose `.fields` to iterate.                                                                                        |
| `pathPrefix`  | `string`     | Optional extra path segment to nest under (appended to the inherited path). Use when iterating a sub-def under a custom path. |
| `onRemove`    | `() => void` | Forwarded to every AsField.                                                                                                   |
| `canRemove`   | `boolean`    | Forwarded.                                                                                                                    |
| `removeLabel` | `string`     | Forwarded.                                                                                                                    |

```vue
<AsIterator :def="def" path-prefix="address" />
```

## Path helpers

Form data is wrapped: `formData = { value: domainData }`. `getByPath` / `setByPath` from `@atscript/ui` read or write a value at a dotted path (array indices are numeric segments — e.g. `contacts.0.email`). Use them when wiring custom side-channels (programmatic mutation, deep links) that need to touch one leaf without remounting the form.

```ts
import { getByPath, setByPath } from "@atscript/ui";

const current = getByPath(formData, "address.street"); // unwraps `.value` automatically
setByPath(formData, "contacts.0.email", "new@example.com");
```

`createFormValueResolver(data, context)` returns a `(prop, path) => unknown` resolver suited to `createFormData(type, resolver)` — it folds `@ui.form.fn.value` (when ui-fns is installed) and `@meta.default` so new wrappers start with their declared defaults. New form: `createFormValueResolver(undefined, context)`, so that a function that throws without data is asked again with the new data.

## Default type map

`createDefaultTypes()` returns this map. Spread it to extend, override individual entries to swap built-ins.

| Renderer id | Component     | Used for                                                                    |
| ----------- | ------------- | --------------------------------------------------------------------------- |
| `text`      | `AsInput`     | `<input type="text">` (default for `string`)                                |
| `textarea`  | `AsInput`     | `<textarea>` — set via `@ui.form.type 'textarea'`                           |
| `password`  | `AsInput`     | `<input type="password">` — set via `@ui.form.type 'password'`              |
| `number`    | `AsNumber`    | Integer / non-decimal numbers                                               |
| `decimal`   | `AsDecimal`   | Decimal numbers (`@db.amount.currency`, `@db.column.precision`, `@db.unit`) |
| `select`    | `AsSelect`    | Literal union (`'a' \| 'b'`) or explicit `@ui.form.type 'select'`           |
| `radio`     | `AsRadio`     | `@ui.form.type 'radio'`                                                     |
| `checkbox`  | `AsCheckbox`  | `boolean`; tri-state only when technical; read-only shows its label         |
| `paragraph` | `AsParagraph` | Read-only display (`@ui.form.type 'paragraph'`)                             |
| `action`    | `AsAction`    | Phantom action button (`@ui.form.action 'id', 'label'`)                     |
| `object`    | `AsObject`    | Nested structures                                                           |
| `array`     | `AsArray`     | `T[]`                                                                       |
| `union`     | `AsUnion`     | `A \| B`                                                                    |
| `tuple`     | `AsTuple`     | `[A, B]`                                                                    |
| `ref`       | `AsRef`       | FK with `@db.rel.FK` + `@db.http.path`                                      |
| `date`      | `AsDate`      | `string.date`, or a number / text with `@ui.form.type 'date'`               |
| `datetime`  | `AsDatetime`  | `number.timestamp`, `string.isoDate`                                        |
| `time`      | `AsTime`      | `HH:mm` (`@ui.form.type 'time'`)                                            |

## Atscript primitive → field type

| `.as` shape            | `field.type` | Default component | Notes                                                                                                                                                                                                                                                                                                          |
| ---------------------- | ------------ | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `string`               | `text`       | `AsInput`         | Set `@ui.form.type 'textarea'` / `'password'` to swap renderer id.                                                                                                                                                                                                                                             |
| `string.email`         | `text`       | `AsInput`         | The type checks the format; there is no annotation for it. The same for `string.url`, `.uuid`, `.phone`.                                                                                                                                                                                                       |
| `number`, `number.int` | `number`     | `AsNumber`        | Value is a JS number; takes `@expect.min` / `.max` (`exclusiveMin` / `exclusiveMax`). With `@db.column.precision` too it stays `number`.                                                                                                                                                                       |
| `decimal`              | `decimal`    | `AsDecimal`       | Value is TEXT (`"12.50"`), a `@meta.default` too. **`@expect.min` / `.max` do not compile on `decimal` and `long`**: use `number` + `@db.column.precision` (server checks too), or `@ui.form.validate '(v) => v == null \|\| Number(v) >= 0 \|\| "Not below zero"'` (form only, check on the server yourself). |
| `long`                 | `text`       | `AsInput`         | Plain text input; value stays canonical int64 TEXT (validator-checked) — never `Number()` it.                                                                                                                                                                                                                  |
| `boolean`              | `checkbox`   | `AsCheckbox`      | Technical optional → tri-state; read-only: label / `Yes` / `No`.                                                                                                                                                                                                                                               |
| `number.timestamp`     | `datetime`   | `AsDatetime`      | Epoch ms; a new form leaves it UNSET (below).                                                                                                                                                                                                                                                                  |
| `string.date`          | `date`       | `AsDate`          | Commits `YYYY-MM-DD`; starts UNSET in a new form. `@ui.form.type 'text'` opts out.                                                                                                                                                                                                                             |
| `string.isoDate`       | `datetime`   | `AsDatetime`      | Commits the ISO instant (`toISOString()`, `…Z`); starts UNSET in a new form.                                                                                                                                                                                                                                   |
| `T[]`                  | `array`      | `AsArray`         | `T` can be primitive, object, union, tuple.                                                                                                                                                                                                                                                                    |
| `[A, B]`               | `tuple`      | `AsTuple`         | Fixed-length positional.                                                                                                                                                                                                                                                                                       |
| `A \| B`               | `union`      | `AsUnion`         | Discriminated by required-prop fingerprint.                                                                                                                                                                                                                                                                    |
| `interface { ... }`    | `object`     | `AsObject`        | Renders flat at root; collapsible when nested.                                                                                                                                                                                                                                                                 |
| FK ref (`@db.rel.FK`)  | `ref`        | `AsRef`           | Requires `@db.http.path` on the target type.                                                                                                                                                                                                                                                                   |

What an own control writes back:

| Field type                 | Value to write                                                                                                       | Vue                                                                                     | React                                                                    |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `number`                   | JS number, `null` when emptied                                                                                       | `useAsNumber`                                                                           | `useAsNumberInput(props).inputProps`                                     |
| `decimal`                  | text with a dot, padded to the precision (`"12.50"`)                                                                 | `useAsDecimalInput(opts)` → `inputProps`; two inputs: `useAsDecimal` + `useAsDualInput` | `useAsDecimalInput(props).inputProps`; two inputs: `useAsDecimal(props)` |
| `date`, `datetime`, `time` | by the type: epoch ms (`number`), ISO instant (`string.isoDate`), `YYYY-MM-DD` (`string.date`); `time`: `HH:mm` text | `useAsDate({ kind, prop })`                                                             | `useAsDate({ ...props, kind }).inputProps`                               |

A field carrying `@ui.form.type 'X'` forces `:types['X']` to render it (or `:components['Y']` via `@ui.form.component 'Y'`).

## Validation

Three layers, run in order on submit. Live (pre-submit) validation runs only the same checks per `firstValidation` policy.

| Layer                       | Source                                       | Runs at                                                                                                                                                                                                             |
| --------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@expect.*` rules           | Atscript Validator (`getFormValidator(def)`) | Submit + live (when active). `min`, `max`, `exclusiveMin`, `exclusiveMax`, `int`, `minLength`, `maxLength`, `pattern 're', 'flags', 'msg'`, `array.uniqueItems`, plus the formats of the types (`string.email`, …). |
| `@meta.required`            | Implicit non-empty check                     | Same as above. The `*` marker follows the validator, not this annotation — see [Required marker](#required-marker).                                                                                                 |
| `@ui.form.validate '(...)'` | Custom validator strings (requires ui-fns)   | Same as above. Receives `TFnScope` with `v`/`data`/`context`/`entry`.                                                                                                                                               |

Optional + `@meta.required` (`name?: string`): atscript rejects `null` there, and `""` fails it — see [Optional fields](#optional-fields) for what an emptied input holds.

**A required field left empty:** `undefined`, or `null` its type refuses (`T | null` takes it) → code `REQUIRED` ("Must not be empty" / its `@expect.message`) for EVERY input kind, form and live validator alike — never the type error (`TYPE` / `UNION` / …), so key its translation on `REQUIRED`. `@meta.required` keeps its own message.

`@expect.*` rules live in the atscript skill — see `expect.md` there for the catalog.

**`@normalize.*`:** `@normalize.trim` / `.lowercase` / `.uppercase` apply before client validation, like on the server. `<AsForm>` validates the normalized data and emits it with `@submit` (`{ login: "ann" }` for `"  Ann "`); the form inputs keep what the user typed. Field live validation judges the normalized value too; `@ui.form.validate` rules get the normalized `data` live (same view as submit), container rules judge their normalized value, and `@action` / withData actions carry normalized data. Own form root: `const v = getFormValidator(def); const data = v.normalize(raw); v({ data, t })`. db-client writes normalize again (idempotent).

**Messages:** client-side errors are worded by code (`MIN_LENGTH` + params) through the app's `t` (`provideAsLocale` translator → served `$i18n` → English).

**Local types:** a form built from a type compiled into the client (`createFormDef(LocalType)`) translates its model texts (label, description, hint, placeholder, prefix/suffix, option labels, title, submit text, union variant labels) at render time through the app's `provideAsLocale` translator, with the source text as the key — the same catalogue as the server's. A served schema (`$i18n`) is not translated again (`deserializeServedType`, `FormDef.served`). Never mutate a compiled type in place. Rules 14–15 in the atscript-ui skill's `references/i18n.md`.

Custom validator example (requires `installDynamicResolver()` from `@atscript/ui-fns`):

```atscript
@ui.form.validate '(v, data) => v.length > 500 ? "Too long" : true'
message: string
```

The `errorLimit` for the form-level validator is set to `MAX_SAFE_INTEGER` so descendant-count badges on collapsed objects reflect every nested error.

### Form-level rule (`@ui.form.validate` on the interface)

Put `@ui.form.validate` on the interface itself (one annotation per line, above `export interface`). `value` (`v`) is the whole object.

```atscript
@ui.form.validate '(v) => v.password === v.confirm || "Passwords must match"'
export interface SignupForm {
    password: string
    confirm: string
}
```

| #   | Rule                                                                                                                                                                                          |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | On the form's root interface: runs on submit, blocks `@submit`, shows in the form-level banner above submit (`formError` slot prop, same banner as an external `__form` error).               |
| 2   | `@error` and `getFormValidator()` report it under the key `__form` (not `""`).                                                                                                                |
| 3   | Field rules still run: their errors stay on their fields, in the same `@error` payload — in the banner only for a HIDDEN field (below). A failing container rule never hides child errors.    |
| 4   | Re-checked live after the first submit, so the banner clears as soon as the data passes. The banner dismiss hides it until the next submit. While failing, it wins over an external `__form`. |
| 5   | Same interface used as a nested object prop (`signup: SignupForm`): the rule reports at that prop's path (`signup`) on the section (`.as-collapsible-error` + badge), NOT as `__form`.        |
| 6   | Read the object's fields from `v`, not `data`: `data` is always the whole form's data, so `data.password` is `undefined` once the interface is nested.                                        |
| 7   | The same applies to `@ui.form.validate` on an object `type`, array or tuple: error at the container's path, children still validated.                                                         |

**Where an error shows** (submit, `:errors`, `setErrors` alike; each once). Field on the page → at the field (a closed section opens). Hidden field, or a path without a field on the page (another union variant, a row that is not there, left out by your markup / another tab, misspelled) → the banner, listed in `hiddenErrors` with the label of the field or the closest one, else the path; it moves to the field when that mounts. `__form` or `""` → the banner itself (`formError`).

**Errors of hidden fields.** The form's validator judges a hidden field (`@ui.form.hidden` / `@ui.form.fn.hidden`, own or enclosing) as the server does — NOT suppressed: a hidden required field left empty refuses the submit, and its error shows in the banner as `<label>: <message>` (the field's own label — `fn.label` / `@meta.label`, else its name; an unlabelled array item / tuple position → its array's label + `#n`, NOT the field's "Item #n"). Every source: submit, live after it (the hidden field's own rule runs; a `useAsField` control's rules under it never run), a server error at the path. A path BELOW a hidden field counts too, rendered or not (read off the def via `fieldsAlongPath`, so a `useAsVisibleFields` container loses none). Shown again (`fn.hidden` flips), the field takes its error back. Same lifecycle as the banner: dismiss → hidden until the next submit; `reset` / `revert` / `clearErrors` / a fresh `:errors` object re-arm. Headless: `hiddenErrors: TAsHiddenError[]` (`{ path, label, message }`) on `useAsForm()` and in the slot bag; the `form.error` slot renders while `formError || hiddenErrors.length`.

## Optional fields

An optional scalar field renders in one of two modes; business is the default.

| Mode               | An optional SCALAR field (`name?: T`: text, textarea, password, number, decimal, long, date/time, select, reference, checkbox)                                                                                          |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| business (default) | Plain input, as if required: no unset ×, no "Not set", no click-to-edit. Checkbox never indeterminate (unset = unchecked). A select over its own options gets an enabled empty option. A radio group cannot be emptied. |
| technical (opt-in) | Tri-state: "Not set" placeholder → click to switch on; unset × while set; checkbox indeterminate.                                                                                                                       |

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Precedence: field `@ui.form.optionalMode 'business' \| 'technical'` ▸ `<AsForm optional-mode="…">` (`useAsForm({ optionalMode: () => … })`) ▸ `setDefaultOptionalMode(mode)` (call once at startup next to `createDefaultTypes()`; `@atscript/ui`, re-exported by vue-form) ▸ `"business"`.                                                                                                                                                                                                                                                                                                                                                                                       |
| 2   | Optional object / array (multiselect, tags too) / tuple / union ALWAYS technical (keep Add / remove / "Not set"). `T \| null` is a union → declare `T?` for a plain input.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 3   | `@ui.form.optionalMode`: compile ERROR on a required field or an optional object/array/tuple/union; served via `/meta`; NOT inherited by a field declared by reference to it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 4   | `optional-mode` is read when the fields mount. `<AsWfForm>` and table action dialogs have no prop — use the app default or the annotation.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 5   | Edit forms MUST be built with `mode: "edit"` (`createAsFormDef(type, undefined, { mode: "edit" })` / `createFormDef(type, { mode: "edit" })` → `FormDef.edit`). Without it emptied = `undefined`: `getPatch()` still sends `null`, but a whole-record `update` leaves the field unchanged.                                                                                                                                                                                                                                                                                                                                                                                        |
| 6   | Custom components: write `props.emptiedValue` when emptied; show your own unset control only when `props.optionalMode === "technical"` ([customization.md](customization.md#tascomponentprops-contract)). `AsFieldShell` given `optional` without `optionalMode` = business chrome.                                                                                                                                                                                                                                                                                                                                                                                               |
| 7   | CREATE form: a field the DB fills on insert — ANY `@db.default*` (`@db.default <v>`, `.uuid`, `.increment`, `.now`, `.store`) — is OPTIONAL even if declared required (compiled + `/meta` types): `FormFieldDef.prop` = view with `optional: true` (type untouched). New form / `reset()` / added object row → UNSET unless `@meta.default` / `@ui.form.fn.value`; emptied → unset; validated only when it holds a value; create payload omits it → DB default. Any depth, NOT below a tuple / multi-type union, not an array element. Select starts on its empty option, checkbox unchecked → add `@meta.default` to show + send the default. Edit forms do not apply this rule. |

### Emptied inputs

What a default input writes when the user deletes its whole value (`resolveOptionalMode` / `emptiedValue` from `@atscript/ui` compute it):

| Input                                                                                                | Required                      | Optional: technical, or a create form | Optional: business EDIT form                                                                                   |
| ---------------------------------------------------------------------------------------------------- | ----------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| text / password / textarea                                                                           | `""`                          | `undefined`                           | `""`; `null` when the type rejects `""` (pattern, `string.email` / formats, `minLength ≥ 1`, `@meta.required`) |
| number / decimal / long (text input, never `""`) / date / datetime / time                            | `null`                        | `undefined`                           | `null`                                                                                                         |
| select over own options (literal union, `@ui.form.options`) — empty option                           | — (none)                      | `undefined` (business create)         | `null`                                                                                                         |
| reference: `AsRef` ×, dictionary dropdown's empty option, plain-text fallback, FK with no value help | `""` string key / `null`      | `undefined`                           | `null` (a string FK too)                                                                                       |
| set-only `@db.writeOnly` (password)                                                                  | create `""`, edit `undefined` | `undefined`                           | `undefined` (an empty input keeps the secret)                                                                  |
| checkbox (unchecked — clicked, not emptied)                                                          | `false`                       | `undefined`                           | `false`                                                                                                        |

- `undefined` = unset: the validator skips it (no `@meta.required` / `@expect.*` / `@ui.form.validate`); a create payload omits it (JSON drops `undefined` → a `@db.default` applies).
- The validator accepts `""` / `null` on optional fields, as `@atscript/db` does. EXCEPT optional + `@meta.required`: a business edit form reports `REQUIRED` (the server refuses it too — once set it can't be cleared); a create form omits it; a technical form passes `undefined`, then the patch's `null` gets a server 400.
- Checkbox is clicked, not emptied: business → `true` / `false`, sent on create too (not omitted); technical → its × unsets (`undefined`).
- Diff: emptying a stored value is a change (`""` / `null`; technical → patch `null`). Stored unset (absent / `null`) → `""` = NO change, any depth, both modes; `null` ≡ `undefined` ≡ absent. Stored `""` → unset = change, sent `null`.
- Loaded `""`: `<AsForm>` normalizes the data object IN PLACE as it arrives (first data + every swapped-in `value`), BEFORE the change-tracking baseline: a `""` on an optional field whose type refuses `""` (e-mail / format, pattern, number, date, select, key) → its emptied value (`null` business edit; key removed on create / technical). No dirty marker, `getPatch()` leaves it out, a whole-record update sends `null`. Plain text accepting `""` keeps it; union fields untouched. Own renderer: `normalizeLoadedEmpty(def, value, { mode, edit })` from `@atscript/ui`.
- Decimal dual input: both halves shown empty = emptied.
- Technical only — held editor: while focus is in the input row the input, its × and the dirty marker stay (window/app switch too); "Not set" after blur. An optional UNION (any mode) keeps its variant the same way; its "Add" shows after blur.
- Technical only — "Click to edit" starts the field at its `@meta.default`, else `""` (text; date/time over a string), `0` (number; date/time over a number) or `"0"` (decimal, long). Untouched `""` is a value: `@meta.required` still fails.
- `number.timestamp`, or a `number` typed `@ui.form.type` / `@ui.type` `'date'` / `'datetime'` / `'time'` (its field type decides) — and a STRING shown as one (`string.date`, `string.isoDate`, a `string` typed date / datetime / time): a new form (`createFormData` — `createAsFormDef`, `reset()`, an added object row, wf / action input forms) leaves it UNSET → a required one is refused until a date is picked; a required `number.timestamp | null` (or a `number | null` typed date / datetime / time) starts `null`. A plain `number` / `number | null` still starts at `0`. `<AsForm>` adds one unset too (array add, tuple pad, a union switched to its date variant → empty input, refused until a date or Null); where only the value shows what was added it still gets `0`: an optional field switched on (technical "Click to edit"), an optional union's variant, an array's union item (variant read off the value). A custom renderer's add: `createFormData(type, resolver, { added: true })`. A date input at a TUPLE position starts unset too, the position kept (`[number.timestamp, number.timestamp]` → `[undefined, undefined]`; a required `T | null` position → `null`; other positions keep their value).
- Checkbox + `@db.default true` (optional, or required on a create form — rule 7): untouched it shows unchecked, a create omits it → stored `true`. Add `@meta.default true`.
- Unique-indexed optional text (`@db.index.unique`): a business edit form empties it to `""` → a second emptied row CONFLICTs. Add `@expect.minLength 1` (→ `null`) or `@ui.form.optionalMode 'technical'`.

### Required marker

The `*` (`.required` class), `aria-required` (checkbox input too) and a control's `required` prop = `isFieldRequired(field, { mode, edit, readonly, variant? })` (`@atscript/ui`, re-exported by vue-form): the value the field is left with once emptied (table above, per optional mode + create/edit; `[]` for a required array; a union's SHOWN variant's emptied value, judged by the UNION's rules) is REFUSED by the validator.

- Marked: required number / decimal / long / date / datetime / time / select (→ `null`) — technical mode too; a required FK picker or number-key picker (no key); required text only when its type refuses `""` (`@meta.required`, pattern, `string.email` / formats, `minLength ≥ 1`); a required checkbox only with `@meta.required` (unchecked = `false` — `emptiedValue` of a required boolean is `false`); a required array with `@expect.minLength ≥ 1`; a required union by its shown variant (`@meta.required x: string | null` showing text; `string | number` showing number — `AsUnion` binds the variant's `required` / class / aria, off while read-only); optional `@meta.required` text ONLY on a business edit form (holds `null` → refused).
- NOT marked: plain required text (`""` valid), a `@ui.valueHelp` binding on a plain string (`""` valid), optional fields in technical mode / on create forms (emptied = unset), read-only (`@meta.readonly`, `@ui.form.fn.readonly`, an enclosing lock — AsField passes the shown state), derived, phantom, object sections, tuples, an array taking `[]`, optional array / union, a union without `variant`.
- Only the type's rules (kind, `@expect.*`, `@meta.required`, picker) — `@ui.form.validate` is NOT asked (may read other fields).
- Custom renderer (no AsField): `const { optionalMode, edit } = useAsData()` → `isFieldRequired(field, { mode: resolveOptionalMode(field, optionalMode.value), edit: edit.value, readonly })`.

## firstValidation strategies

Field-level live validation is gated until one of these conditions matches. Once the first submit happens, every field is "active" regardless.

| Strategy            | Live validation activates when…                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------- |
| `'on-change'`       | First submit happened **or** the field's model has changed (touched). (default)                               |
| `'touched-on-blur'` | First submit happened **or** (blur happened AND touched).                                                     |
| `'on-blur'`         | First submit happened **or** blur happened.                                                                   |
| `'on-submit'`       | First submit happened. Live updates never run before then.                                                    |
| `'none'`            | Disable validation entirely: never live, and a submit validates nothing (emits `submit`, returns `ok: true`). |

## Fresh-fields suppression

A field that registers AFTER the first submit (e.g. newly-added array item) is marked "fresh". Live validation is suppressed for it until either:

- The user types into it (model watcher removes it from `freshFields`).
- The user tabs past it (`onBlur` removes it from `freshFields`).
- The next submit fires (entire set is cleared).

Without this, an array item with a `@meta.required` field would render with a red error the moment it mounts.

## External errors

Pass server-supplied errors keyed by absolute dotted path:

```vue
<AsForm
  :def="def"
  :form-data="formData"
  :types="types"
  :errors="{
    name: 'Already taken',
    'address.street': 'Missing house number',
    __form: 'Server is down — try again later',
  }"
/>
```

- Each leaf error renders next to its field.
- `__form` is reserved — it renders in the form-level banner slot (or default `<div role="alert">`), and never shows up at a leaf path.
- A leaf error is **dismissed locally** when the user edits that field (model watcher in AsField). A control that replaces a whole array / object / tuple / union value dismisses the field's error and those below it whose value changed. The dismissal is in-component state — it resets when a fresh `:errors` object reference arrives.
- Dismissals do NOT reset on in-place mutation of the same errors object — only on identity change. Treat `errors` as immutable per server response.
- To prune paths from a host-maintained `:errors` map, use `omitPaths(errors, paths)` from `@atscript/ui` — identity-preserving (returns the SAME object when no key matched), so a no-op prune doesn't create a fresh reference and spuriously reset the dismissals above.
- To build `:errors` from your own atscript `Validator` (e.g. a server check), use `validatorErrorsToMap(validator.errors)` from `@atscript/ui` — the same map `getFormValidator` returns: a root-level error goes under `__form` (`FORM_ERROR_KEY`), first error per path wins.

Imperative dismissal from inside a custom component:

```vue
<script setup lang="ts">
import { useAsErrorDismiss } from "@atscript/vue-form";
const dismissAt = useAsErrorDismiss();
function pickDate(...) {
  // ...commit value via side channel...
  dismissAt(path);   // hide the server's error for this path
}
</script>
```

## Form-level submit validator

`useAsForm` accepts a `submitValidator` indirectly via `useAsState`. The default form validator runs atscript's `getFormValidator(def)` over the entire data tree on submit. To replace it with a custom check, drop down to `useAsState`:

```typescript
import { useAsState } from "@atscript/vue-form";

const { submit, clearErrors, reset, setErrors } = useAsState({
  formData,
  formContext,
  firstValidation: ref("on-change"),
  submitValidator: () => {
    const errors: Record<string, string> = {};
    if (data.value.password !== data.value.passwordConfirm) {
      errors["passwordConfirm"] = "Passwords don't match";
    }
    return errors; // empty = passed
  },
});
```

`submitValidator` is called with no args; it returns `Record<path, message>` (empty = passed). The validator is responsible for reading data from its closure. ONE submit flow: `submitValidator`, then the `rules` of every registered field it does not judge — a control's own `useAsField({ rules })` (e.g. `AsConsentArray`'s required consents) — refused when any fails, a path keeps its first error; `<AsField>`'s own rule is the validator's verdict and is not re-run. Without `submitValidator`: every registered field's rules. Then `setErrors(errors)` keeps per-field state in sync.

## reset / clearErrors / setErrors

Available on the return value of `useAsForm`, scoped on all `<AsForm>` slots, AND exposed on the `<AsForm>` template ref (alongside `submit`, `reset`, `revert`, and the change-tracking surface — [form-change-tracking.md](form-change-tracking.md)), so a host shell can push server errors or wipe error state without slot plumbing: `formRef.value?.setErrors({ "address.street": "Unknown address" })`.

| Helper           | Effect                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `reset()`        | Each of the form's FIELDS takes a new form's value (`createFormData` of the def's type — what `createAsFormDef` seeds; edit forms too, never the loaded row): `@meta.default` / `fn.value` reapplied, optional fields absent, added rows gone. Written into the bound data object; non-field keys (edit form's version column, nav rows) untouched. Remounts the field subtree (`remountKey`), then the reset form's `useAsField` `resetValue`s are written; clears touched + validation errors; dismisses `:errors` only where the value changed (`__form` stays); re-baselines tracking. Async. `<AsForm>`'s reset (ref + slot props): when the reset removed/disabled the focused element (remounted field, Reset button `:disabled="!isDirty"`), focus moves to the first field control that takes it — any input incl. checkbox / radio, select, textarea (buttons / read-only / disabled / hidden / `tabindex="-1"` skipped); focus on a surviving enabled element or outside the form stays. `useAsForm().reset()` does not touch focus. |
| `revert()`       | Tracking on: fields back to the change-tracking baseline, same as `reset()` (remount, errors cleared, `:errors` dismissed where changed, focus) minus `resetValue`s and re-baseline; no-op without tracking. [form-change-tracking.md](form-change-tracking.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `clearErrors()`  | Reset `firstSubmitHappened`, clear `freshFields`, clear external and submit errors on every registered field, and wipe the form-level submit map that feeds badges.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `setErrors(map)` | Set errors by absolute path; the ones set before go. A mounted field shows its own until edited; `__form` and paths without a mounted field show in the banner until the next submit / `setErrors` / `clearErrors` / `reset` / dismiss.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

**Another record in the same form** (`formData.value = row`): fields stay, so an error of the last submit stays where the value is the same. Call `clearErrors()`, or `:key="row.id"` on `<AsForm>`.

`useAsForm` additionally exposes `internalErrors: Ref<Record<string, string>>` — the most-recent submit's validator output. Descendant error-count badges on collapsed objects are **live**, not a submit snapshot: the badge map merges external `:errors`, each mounted field's currently displayed error (external > submit > live rule, per `firstValidation` gating), and submit-time entries only for paths no mounted field owns (a not-selected union variant, a disabled optional subtree). Fixing a value — typed or programmatic (e.g. a "discard changes" data restore) — drops the count immediately, no second submit; `clearErrors()` wipes the map including that orphaned submit-time portion.
