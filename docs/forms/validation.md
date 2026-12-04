---
outline: deep
---

# Validation

Forms in `vue-form` are validated end-to-end without writing a single
schema by hand. Every rule lives on the `.as` type as an annotation,
runs through the atscript validator, and surfaces in the UI through
`AsField`. This page covers the three rule layers, how live validation
fires, fresh-field behaviour, how optional fields are offered and what an
emptied input holds, and how to merge server-side errors.

## Three layers of rules

```text
@expect.*         (declarative constraints — runs through Validator)
   ▼
@meta.required    (non-empty check)
   ▼
@ui.form.validate (custom JS expression — requires @atscript/ui-fns)
```

### Layer 1: `@expect.*`

Defined by atscript core. vue-form just hands them to
`getFormValidator(def)` and walks the result.

```atscript
@meta.label 'Username'
@meta.required 'Username is required'
@expect.minLength 3, 'Must be at least 3 characters'
@expect.maxLength 20, 'Must be at most 20 characters'
username: string
```

`@expect.min` / `@expect.max` work for numbers and dates
(`@expect.exclusiveMin` / `@expect.exclusiveMax` reject the bound itself);
`@expect.minLength` / `@expect.maxLength` for strings and arrays;
`@expect.pattern` for regex.

### Layer 2: `@meta.required`

The validation message is a positional argument:

```atscript
@meta.required 'Email is required'
email: string.email
```

A required field with a non-string-format failure surfaces the
`required` message; a format failure (e.g. malformed email) surfaces
the validator's format-specific message.

::: tip Optional + required
`field?: string` with `@meta.required` means "if present, can't be
empty". It shows the [required marker](#the-required-marker) only on a
business edit form, where emptying it fails.

Since atscript 0.1.103 such a field rejects `null` (it may only be
omitted), and `""` fails `@meta.required` too. Emptied on a create form it is
left out (`undefined`) and passes. Emptied on an
[edit form](#emptied-inputs) in the business mode it fails with `REQUIRED` —
what the server answers too: once stored, the value can be changed but not
cleared. A technical form empties it to `undefined`: the form accepts it, but
`getPatch()` sends `null` for a stored value, which the server refuses.
:::

#### A required field left empty

_Since 0.1.209._ A required field of any input kind left empty — `undefined`,
or `null` its type refuses (a `T | null` takes `null`) — fails with code
`REQUIRED`: "Must not be empty", or the field's `@expect.message`, not its
type error (`"Expected number, got undefined"`). The verdict is the type's own,
worded as a missing value, so the [required marker](#the-required-marker)
follows it. A `@meta.required` field keeps its own message. A picker's `""`
[counts as unpicked](/forms/references#in-a-new-form) on a foreign key.

### Layer 3: `@ui.form.validate`

Custom JS expression evaluated against `(value, data, context)`. Return
`true` for pass or a string for error. Requires `@atscript/ui-fns` to
parse the expression.

```atscript
@meta.label 'Password'
@meta.required 'Password is required'
@expect.minLength 8, 'Password must be at least 8 characters'
@ui.form.validate '(v) => /[A-Z]/.test(v) || "Must contain an uppercase letter"'
password: string

@meta.label 'I agree to terms'
@ui.form.validate '(v) => !!v || "You must agree to terms"'
agreeToTerms: ui.checkbox
```

Multiple custom validators on one field run in order — the first
failing one short-circuits.

#### Cross-field validators

The second argument is the full (unwrapped) form data — read sibling
fields to express constraints across the form. The same rule runs on
every keystroke (subject to the `firstValidation` strategy) and on
submit, so the field stays in sync as either side changes.

```atscript
@meta.label 'New password'
newPassword: string

@meta.label 'Confirm password'
@ui.form.validate '(v, data) => v === data.newPassword || "Passwords must match"'
confirmPassword: string
```

For a constraint that depends on multiple fields at once, prefer a
[form-level validator](#form-level-errors) — it reports in the
form-level banner instead of under one of the fields.

## Normalized before validation

_Since 0.1.165._ `@normalize.trim`, `@normalize.lowercase` and
`@normalize.uppercase` (atscript core) apply on submit the way they apply on
the server: `<AsForm>` normalizes the data, validates the result and emits
**the normalized data** with `@submit`. A field validates its value
normalized too, so live errors and submit agree.

```atscript
@normalize.trim
@normalize.lowercase
@expect.minLength 3
login: string
```

Typing `"  Ann "` submits `{ login: "ann" }`; typing `" ab "` fails
`minLength 3` (two characters once trimmed) — the same answer the server would
give.

::: warning BREAKING
Since 0.1.165 live and submit validation judge the **normalized** value of
fields with `@normalize.*`: a value that only met a length rule thanks to
surrounding spaces now fails in the browser, as it always did on the server.
:::

- **The form keeps what the user typed.** The normalized value is what is
  validated and emitted; the inputs don't change under the user's cursor. To
  show the stored value after saving, load it back into `formData` (e.g. from
  the server's answer).
- **Actions carry the same data** (since 0.1.168): `@action` /
  `@unsupported-action` emit the normalized data a submit would send (not
  validated), and so does a workflow's `@wf.action.withData` action.
- **Rules see it live too** (since 0.1.168): a `@ui.form.validate` rule reads
  its siblings (`data`) normalized while the user types, and a container's
  rule judges its normalized value — the same view a submit validates.
- **Change tracking** (`getPatch()` / `changes`) compares what the form shows;
  `@atscript/db-client` writes normalize their payload again before sending,
  so a patch built from the form is stored normalized as well. Normalizing
  twice changes nothing.
- Building your own form root? `getFormValidator(def).normalize(data)` does
  the same step ([@atscript/ui reference](/api/ui#getformvalidator-def-opts)).

## Optional fields

_Since 0.1.205._ An optional scalar field (`name?: T` — text, textarea,
password, number, decimal, long, date / time, select, reference, checkbox) renders
as a plain input, like a required one: no unset ×, no "Not set" placeholder,
no click to edit. This is the **business** mode, the default. Left untouched
the field stays unset, so a create form leaves it out and column defaults
apply. What the input holds once the user empties it is in
[Emptied inputs](#emptied-inputs).

The **technical** mode is the tri-state of earlier versions: the field shows
"Not set" until the user switches it on, and an unset × while it holds a
value — for forms where "no value" and "empty value" mean different things.

Optional objects, arrays (multiselect and tags included), tuples and unions
keep their own controls in both modes — "Add …", "Not set" and remove, as
before. `T | null` is a union: declare `T?` for a plain input.

### Fields the database fills

_Since 0.1.206._ On a create form, a field the database fills when an insert
leaves it out is an optional field, declared optional or not — the fields
`@atscript/db` makes optional on insert: every `@db.default*`
(`@db.default <value>`, `@db.default.uuid`, `.increment`, `.now`, `.store`).

```atscript
@meta.id
@db.default.uuid
@ui.form.hidden
ID: string.uuid          // left out of a create: the database issues the key

@db.default.now
createdAt: number.timestamp

@db.default 'normal'
priority: 'low' | 'normal' | 'high'
```

- **It starts unset**: a new form, `reset()` and an added object row leave it
  out unless it has a `@meta.default` or `@ui.form.fn.value`.
- **Emptied, it is unset again**, in both modes — a create leaves it out and
  the database default applies.
- **It is validated only when it holds a value**: what the user types is
  checked (an invalid UUID fails) and sent as usual.
- It is offered like any optional field: a plain input in the business mode
  (a select gets its empty option), the tri-state in the technical mode.
- Compiled types and served `/meta` types alike: `/meta` serves the
  `@db.default*` annotations.
- An **edit form** (`mode: "edit"`) is unchanged: the field holds the stored
  row's value and is as required as its type says.
- Where the database fills it: at any depth (embedded objects, object rows of
  an array, `T | null`), but not below a tuple or a union of several types,
  where it fills none.

A select starts on its empty option and a checkbox unchecked, while the
database stores its default. To show the default, give the field a
`@meta.default` as well: the form then starts with it and sends it.

Before 0.1.206 such a field started with its type's value — `""` for a
hidden `string.uuid` key, which failed "Invalid UUID format" and blocked the
submit without a visible error; `0` for an auto-increment key or a
`@db.default.now` timestamp; a select's first option — and the form sent it.

### Choosing the mode

The most specific setting wins: the field's `@ui.form.optionalMode` ▸ the
form's `optional-mode` ▸ the app-wide default ▸ `"business"`.

```ts
// main.ts — every form of the app, next to createDefaultTypes()
import { setDefaultOptionalMode } from "@atscript/vue-form";

setDefaultOptionalMode("technical");
```

```vue
<!-- one form -->
<AsForm :def="def" :form-data="formData" :types="types" optional-mode="technical" />
```

```atscript
// one field — either way: a business field in a technical form works too
@ui.form.optionalMode 'technical'
discount?: number
```

- `optional-mode` is read when the fields mount. `<AsWfForm>` and a table
  action's dialog have no such prop: the app-wide default and the annotation
  reach them.
- `@ui.form.optionalMode` is a compile error on a required field and on an
  optional object, array, tuple or union. It is served with `/meta`, and a
  field that refers to this one does not inherit it.
- Custom components get the field's mode as `props.optionalMode` — see
  [Custom Components](/forms/custom-components#the-contract).

### Emptied inputs

What a default input writes when the user deletes its whole value:

| Input                                                                                                                | Required field                     | Optional — technical, or a create form | Optional — business edit form                   |
| -------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | -------------------------------------- | ----------------------------------------------- |
| text, password, textarea                                                                                             | `""`                               | `undefined`                            | `""`; `null` when the field's type rejects `""` |
| number, decimal, long (a text input), date, datetime, time                                                           | `null`                             | `undefined`                            | `null`                                          |
| select over its own options (literal union, `@ui.form.options`) — the empty option                                   | (no empty option)                  | `undefined`                            | `null`                                          |
| reference — the picker's ×, a dictionary dropdown's empty option, plain-text input, a foreign key with no value help | `""` for a string key, else `null` | `undefined`                            | `null`                                          |
| checkbox — unchecked (it is clicked, not emptied; see below)                                                         | `false`                            | `undefined`                            | `false`                                         |

An **edit form** is one whose def is built with `mode: "edit"` —
`createAsFormDef(type, undefined, { mode: "edit" })` or
`createFormDef(type, { mode: "edit" })` (`FormDef.edit`). Build every form that
edits a stored record that way: without it, an emptied field is `undefined` —
`getPatch()` still sends `null` for a stored value, but a whole-record update
leaves the field as it was.

`undefined` means the optional field is not set:

- **The validator skips it** — `@meta.required`, `@expect.minLength`,
  `@expect.pattern` and `@ui.form.validate` don't run — so an optional e-mail
  the user cleared is no error.
- **A create form leaves it out of the payload**: the submitted data holds it
  as `undefined`, which JSON drops, so a column default (`@db.default`)
  applies instead of an empty value.

On a business edit form the field holds its **empty value**, so a whole-record
update clears it as well as a patch does:

- `""` for text whose type accepts it; `null` for text whose type rejects
  `""` — an `@expect.pattern`, `string.email` and the other string formats,
  an `@expect.minLength` of 1 or more, `@meta.required` — and for numbers,
  dates, selections and references (a string foreign key too: `""` is no
  key).
- The form validator accepts both on an optional field, as `@atscript/db`
  does. An optional field with `@meta.required` is the exception: it fails
  with `REQUIRED`, as on the server — see
  [Optional + required](#layer-2-meta-required).
- A set-only field (`@db.writeOnly`, e.g. a password) always empties to
  `undefined`: an empty input keeps the stored secret.
- A select over its own options gets an empty option only in the business
  mode; a technical one is unset with its ×, and a required one has none.

**[Change tracking](/forms/change-tracking):** emptying a stored value is a
change — to `""` or `null` on a business edit form, sent as `null` from a
technical one. A field stored unset — absent or `null` — that now holds `""`
is no change, at any depth (nested objects and array rows too), in both modes:
typed into and emptied again, or switched on and left empty. `null`,
`undefined` and absent are one value to the diff (since 0.1.176 — before, a
stored `null` counted as changed); the `""` rule is new in 0.1.205. The
reverse is a change: a field stored as `""` (earlier versions saved emptied
text inputs that way) that the form now holds unset is sent as `null`.

**Loaded `""`:** a stored or prefilled `""` on an optional field whose type
refuses it — an e-mail, a pattern, a number, a date, a selection, a key —
would fail validation on a field the user never touched and block every save.
`<AsForm>` normalizes the data object in place as it arrives (the first data
and each one swapped in), before change tracking takes its baseline: such a
`""` becomes the field's emptied value — `null` on a business edit form, the
key removed on a create form or in the technical mode. The field is no edit,
`getPatch()` leaves it out, and a whole-record update sends `null`. Plain
text that accepts `""` keeps it. Since 0.1.205; a form renderer of your own
calls [`normalizeLoadedEmpty`](/api/ui#normalizeloadedempty-def-value-opts).

- **Checkbox.** A checkbox is clicked, not emptied. In the business mode an
  unset optional checkbox shows unchecked — never indeterminate — and a click
  writes `true` or `false`, which a create form sends too (it is not left
  out). The technical mode keeps the indeterminate state and the unset ×.
- **Radio.** A radio group cannot be emptied in the business mode, like a
  required one. Offer a choice the user may take back as a select, or give the
  field `@ui.form.optionalMode 'technical'`.
- **Decimal.** The decimal input with integer and fraction halves counts as
  emptied once both halves show empty (since 0.1.205; before, it committed
  zero).
- **Long.** A `long` field renders a text input, but its value is never
  `""`: emptied, it holds `null` where a text field would hold `""` (since
  0.1.205).
- _Since 0.1.176_ the text inputs and a number input without prefix, suffix
  or unit (the native number input) follow these rules: before, they held
  `""` — on optional fields too, where the validator then ran every rule
  against it. The other inputs follow them since 0.1.153.
- A custom input component writes the model itself: write `props.emptiedValue`
  when it is emptied — see
  [Custom Components](/forms/custom-components#the-contract).

::: tip Optional fields and database defaults

- **A checkbox whose column defaults to `true`** (`@db.default true`,
  optional or not — see [Fields the database fills](#fields-the-database-fills)):
  untouched it shows unchecked, but a create leaves it out and the database
  stores `true`. Add `@meta.default true` — the form then starts checked and
  sends `true`.
- **A unique-indexed optional text** (`@db.index.unique`): emptied on an edit
  form it holds `""`, which is a value for the index, so a second emptied row
  conflicts. Give the field `@expect.minLength 1` (it then empties to `null`)
  or `@ui.form.optionalMode 'technical'`.
  :::

### The required marker

_Since 0.1.208._ A field shows as required — the `*` after its label and
`aria-required` on its input — when the value the field is left with once the
user empties it (the table above) is one the validator refuses. One rule,
[`isFieldRequired`](/api/ui#isfieldrequired-field-opts), for `<AsField>` and
the `required` prop a [custom control](/forms/custom-components#the-contract)
gets:

- A required number, decimal, long, date, datetime, time or selection is
  marked, in the technical mode too: it empties to `null`. So is a required
  foreign-key picker, or one over a number key: emptied, it holds no key. A
  `@ui.valueHelp` binding on a plain string field empties to `""`, which is
  valid, so it is not marked.
- Required text is marked only when its type refuses `""` — `@meta.required`,
  an `@expect.pattern`, `string.email` and the other string formats, an
  `@expect.minLength` of 1 or more. A plain `title: string` takes `""` and is
  not marked.
- A required checkbox is marked only with `@meta.required` (it must be
  checked): unchecked, it holds `false`.
- A required array is marked when it refuses `[]` — an `@expect.minLength` of
  1 or more: with every item removed it holds `[]`. A tuple or an object is not
  marked: it keeps its positions / fields, each marked on its own.
- A union is marked by the variant it shows: that variant's emptied value,
  judged by the union's rules. `@meta.required note: string | null` showing its
  text input is marked (`""` fails); `amount: string | number` is marked while
  it shows its number input (`null` is neither) and not while it shows its
  text input.
- An optional field is never marked in the technical mode or on a create
  form — emptied, it is unset. On a business edit form it holds its empty
  value: an optional `@meta.required` text field is marked there, as `null`
  fails.
- Never marked: a read-only field (`@meta.readonly`, `@ui.form.fn.readonly`
  or an enclosing field's lock), a field the server owns, a phantom field, an
  object section, and an optional array, tuple or union.
- Only the type's rules count — its kind, `@expect.*` and `@meta.required`;
  a `@ui.form.validate` rule is not asked, as it may read other fields.

Before 0.1.208 a required field showed the marker for `@meta.required` alone —
a required number, date or selection showed none. An optional `@meta.required`
field showed no `*` but had `aria-required="true"`; now it has neither on a
create or technical form, and both on a business edit form.

### Technical mode: the tri-state

In the technical mode an emptied input stays in place while focus is in it, so
the user can keep typing — also through a window or app switch. The clear
button and the "modified" marker stay too. Once focus leaves, the field shows
its "Not set" placeholder, as after the clear button. An optional union (in
either mode) keeps its variant the same way and shows its "Add" button once
focus leaves. The input staying in place while focused is new in 0.1.176.

**Click to edit** starts a field with its `@meta.default`, else with `""`
(text inputs, and date / time inputs over a string), `0` (number inputs, and
date / time inputs over a number) or `"0"` (decimal, long). A text field left
untouched at `""` is a value: `@meta.required` still reports it.

## Messages in the user's language

_Since 0.1.165._ Messages are reported in the app's language
([`provideAsLocale`](/guide/i18n)), looked up by the validator's code: see
[Validation messages in the browser](/guide/i18n#validation-messages-in-the-browser).

## A complete example

A `ValidationForm.as` schema that exercises all three layers in one type:

```atscript
@meta.label 'Validation Demo'
@ui.form.submit.text 'Validate & Submit'
export interface ValidationForm {
    @meta.label 'Username'
    @meta.required 'Username is required'
    @expect.minLength 3, 'Must be at least 3 characters'
    @expect.maxLength 20, 'Must be at most 20 characters'
    username: string

    @meta.label 'Email'
    @meta.required 'Email is required'
    email: string.email

    @meta.label 'Age'
    @ui.form.validate '(v) => !!v || "Age is required"'
    @expect.min 18, 'Must be 18 or older'
    @expect.max 120, 'Must be 120 or younger'
    age?: number

    @meta.label 'Password'
    @meta.required 'Password is required'
    @expect.minLength 8, 'Password must be at least 8 characters'
    @ui.form.validate '(v) => /[A-Z]/.test(v) || "Must contain an uppercase letter"'
    password: string

    @meta.label 'I agree to terms'
    @ui.form.validate '(v) => !!v || "You must agree to terms"'
    agreeToTerms: ui.checkbox

    @meta.label 'Tags'
    @expect.minLength 1, 'At least one tag required'
    @expect.maxLength 5, 'Maximum 5 tags'
    tags: string[]
}
```

Mount it the same way as any form:

```vue
<script setup lang="ts">
import { AsForm, createDefaultTypes, createAsFormDef } from "@atscript/vue-form";
import { ValidationForm } from "./ValidationForm.as";

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(ValidationForm);
</script>

<template>
  <AsForm
    :def="def"
    :form-data="formData"
    :types="types"
    @submit="(data) => console.log('valid:', data)"
    @error="(errs) => console.warn('invalid:', errs)"
  />
</template>
```

## When does validation fire?

Each field decides per-keystroke whether it's "validation-active" based
on the form's `firstValidation` strategy:

| Strategy          | Becomes active after…                  |
| ----------------- | -------------------------------------- |
| `on-change`       | first submit OR first edit (default)   |
| `touched-on-blur` | first submit OR (edited AND blurred)   |
| `on-blur`         | first submit OR first blur             |
| `on-submit`       | first submit only                      |
| `none`            | never (validation suppressed entirely) |

Pass it as a prop:

```vue
<AsForm :def="def" :form-data="formData" :types="types" first-validation="touched-on-blur" />
```

On **submit**, the entire form validates synchronously — every field
with a rule runs, errors collect, and either `@submit` (clean, with the
[normalized data](#normalized-before-validation)) or `@error` (dirty) fires. Sections containing errors auto-expand so the
user can see what went wrong.

::: info Default is `on-change`
After the first edit on a leaf field, errors update on every
keystroke. Until the user types, validation is silent.
:::

### The outcome of `submit()`

_Since 0.1.182._ `submit()` (on an `<AsForm>` [template ref](#programmatic-control),
in the slot props, and `onSubmit()` from `useAsForm`) also returns the
outcome, next to the event it emits:

- `{ ok: true, data }` — `data` is what `@submit` carries.
- `{ ok: false, errors }` — `errors` is the `{ path, message }[]` list
  `@error` carries (type `TAsFormError[]`).

So a page that saves several forms with one button can check them all
before it saves:

```ts
const person = personForm.value!.submit();
const address = addressForm.value!.submit();
if (person.ok && address.ok) await save({ ...person.data, address: address.data });
```

With `first-validation="none"` nothing is validated: `submit()` emits
`@submit` and returns `{ ok: true, data }` whatever the data holds.

## Fresh fields

Newly-mounted fields are marked **fresh** until the user edits them or
submits again. This
prevents a freshly-added array item from lighting up every required
field red the moment it renders.

A field stops being fresh when:

- the user types into it,
- the user tabs through it (blur counts),
- the form submits.

You don't configure freshness — it's automatic for every leaf field.

## External errors

Server-side validation errors land in the form via the `:errors` prop.
The shape is `Record<absolutePath, message>`. Use `__form` as the key
for a form-level banner.

```vue
<AsForm :def="def" :form-data="formData" :types="types" :errors="serverErrors" />
```

```ts
const serverErrors = {
  "address.street": "Unknown address",
  "phones.0.number": "Invalid format",
  __form: "Could not save — please try again",
};
```

External errors **auto-dismiss** as the user edits the offending
field. The form-level banner has its own
explicit dismiss button. Programmatic dismissal is available via
`useAsForm()`'s `dismissError(path)` and `dismissFormError()`.

For arrays / unions / structured fields the dismissal still works —
any descendant mutation drops the ancestor error from the internal
map too.

A `@atscript/db` 400 lists one entry per field, with its `path` — a
`FIELD_NOT_WRITABLE` refusal of a [field the write may not set](/api/ui#a-form-per-write-mode)
included: map the entries by path (see the
[canonical example](/forms/canonical-example#server-field-errors-land-on-the-fields)).

If your host maintains its own `serverErrors` map and prunes entries
as they get resolved, use
[`omitPaths(errors, paths)`](/api/ui#error-map-utilities) from
`@atscript/ui`. It is identity-preserving — when no key matched it
returns the _same_ object, so a no-op prune doesn't hand the form a
fresh `:errors` reference and resurrect errors the user already
dismissed by editing.

## Form-level errors

Put `@ui.form.validate` on the interface itself to get a form-level
rule (_since 0.1.158_). The function receives the same `(value, data, context, entry)`
arguments as a field rule, with `value` set to the whole object. On the
form's root interface `value` and `data` are the same object.

```atscript
@ui.form.validate '(v) => v.password === v.confirm || "Passwords must match"'
export interface SignupForm {
    @meta.label 'Password'
    @meta.required 'Password is required'
    password: string

    @meta.label 'Confirm password'
    confirm: string
}
```

When the form's root interface carries the rule:

- it runs on submit. A failing rule blocks `@submit`, and the message
  shows in the form-level banner above the submit button (the same
  banner and `formError` slot prop as an external `__form` error);
- `@error` reports it with the path `__form`;
- field rules still run. Their errors show on their fields, in the same
  `@error` payload — in the banner only for a field that is
  [hidden](#errors-of-hidden-fields);
- after the first submit the rule is re-checked as the data changes, so
  the banner clears as soon as the data passes;
- the banner's dismiss button hides it until the next submit;
- while it fails, it is shown instead of an external `__form` error.

### The same interface as a nested object

When another form uses the interface as a nested object prop, its rule
belongs to that prop. It does not become a form-level error there:

```atscript
export interface AccountForm {
    @meta.label 'Title'
    title: string

    @meta.label 'Sign-up'
    signup: SignupForm
}
```

Here a mismatch is reported at the path `signup`. It shows on the
`signup` section and counts in that section's error badge.

::: tip Use `value`, not `data`, in a container rule
`data` is always the whole form's data. `data.password` works while
`SignupForm` is the form root, but is `undefined` when `SignupForm` is
nested under `signup`. Read the object's own fields from `value` (`v`)
so the rule works in both places.
:::

### Form-level errors from the server

To show a server error in the same banner, set `__form` from your
submit handler:

```ts
async function onSubmit(data: SignupForm) {
  try {
    await api.signup(data);
  } catch (e) {
    serverErrors.value = { __form: e.message };
  }
}
```

### Errors of hidden fields

_Since 0.1.211._ The form's validator judges a hidden field — `@ui.form.hidden`,
`@ui.form.fn.hidden`, its own or an enclosing field's — as the server does: a
hidden required field left empty refuses the submit. Its error shows in the
form-level banner, as `<label>: <message>`, since the field itself is not on
screen:

```atscript
export interface TenantForm {
    @meta.label 'Name'
    name: string

    @meta.label 'Tenant'
    @meta.required 'Tenant is missing'
    @ui.form.hidden
    tenant: string
}
```

A submit with `tenant` empty is refused, and the banner reads
"Tenant: Tenant is missing".

- Every error counts, whatever its source: the submit, live validation
  after it (a rendered hidden field is judged as its value changes: fix it in
  code and its line goes, make it invalid again and it is back), and a server
  error (`:errors`) at the field's path. So does an error at a path below a
  hidden field, rendered or not — a field of a hidden section, or a server
  error at a path where no field is (`box.zip` below a hidden `box`).
- The label is the one the field shows — `@ui.form.fn.label` /
  `@meta.label`, else its name; an array item or a tuple position without
  one shows as its array's label numbered (`Dates #2`).
- A field `@ui.form.fn.hidden` shows again takes its error back: it leaves
  the banner and shows on the field.
- It follows the banner: the dismiss button hides it until the next submit;
  `reset()`, `revert()`, `clearErrors()` and a fresh `:errors` object re-arm
  it.
- The form reads the fields along an error's path off the def, so a
  [container of your own](/forms/custom-components#partitioning-children-useasvisiblefields)
  that leaves hidden fields out loses none of their errors.
- The rules a control registers through
  [`useAsField`](/api/vue-form#useasfield-opts) still never run under a
  hidden field (since 0.1.210): they belong to a control that is not shown.

A banner of your own reads the list as `hiddenErrors` — `{ path, label,
message }[]` (`TAsHiddenError`) — from the slot props (the `form.error` slot
renders while `formError` or `hiddenErrors` has something; `message` is
`undefined` when only hidden fields err) or from
[`useAsForm`](/api/vue-form#useasform-options):

```vue
<AsForm :def="def" :form-data="formData" :types="types">
  <template #form.error="{ message, hiddenErrors, dismiss }">
    <MyAlert @close="dismiss">
      <p v-if="message">{{ message }}</p>
      <p v-for="e of hiddenErrors" :key="e.path">{{ e.label }}: {{ e.message }}</p>
    </MyAlert>
  </template>
</AsForm>
```

Before 0.1.211 such an error refused the submit with nothing on screen.

## Programmatic control

The slots on `<AsForm>` expose imperative helpers:

```vue
<AsForm :def="def" :form-data="formData" :types="types">
  <template #form.header="{ reset, clearErrors, setErrors }">
    <div class="form-toolbar">
      <button type="button" @click="reset">Reset</button>
      <button type="button" @click="clearErrors">Clear errors</button>
    </div>
  </template>
</AsForm>
```

- `reset()` — returns the form to its empty state and clears all errors
  ([details below](#what-reset-does)).
- `revert()` — with [change tracking](/forms/change-tracking) on, returns the
  fields to the baseline (the loaded data) and clears their errors as `reset()` does: a "Discard changes" button
  ([details](/forms/change-tracking#discard-changes-revert), since 0.1.196).
- `clearErrors()` — clears all error state without touching values:
  per-field (touched / blur / submit / external) plus the form-level
  submit map that feeds descendant error-count badges.
- `setErrors({ path: msg })` — push errors from outside the form (e.g.
  after a server response).

`clearErrors` and `setErrors` are also exposed on the `<AsForm>`
template ref (alongside `submit`, `reset`, `revert`, and the change-tracking
surface), so a host shell can drive them without slot plumbing. `<AsForm>`
is a generic component, so type the ref with `AsFormExposed` (since 0.1.182):

```ts
import type { AsFormExposed } from "@atscript/vue-form";

const formRef = ref<AsFormExposed<typeof formData>>();
formRef.value?.clearErrors();
formRef.value?.setErrors({ "address.street": "Unknown address" });
```

### What `reset()` does

`reset()` gives every field of the form the value a newly created form holds
— what `createAsFormDef` seeds a new form with:

- each field takes the value of a new form: for example `""` for a
  required string, `0` for a number, `false` for a boolean, `[]` for an
  array — or its `@meta.default` / `@ui.form.fn.value` default, on optional
  fields too;
- a scalar [reference](/forms/references#in-a-new-form) field the form
  renders as a picker is unset without a default, required or not (since
  0.1.197);
- a field the database fills ([`@db.default*`](#fields-the-database-fills))
  is unset without a `@meta.default` / `@ui.form.fn.value` default — on an
  edit form too, which a reset turns into a new record's form (since 0.1.206);
- a number or a string shown as a date or time input — `number.timestamp`,
  `string.date`, `string.isoDate`, or a number or string with
  `@ui.form.type 'date'` / `'datetime'` / `'time'` — is unset without a
  default, `null` if a required `T | null` (since 0.1.209; strings since
  0.1.211; see
  [`createFormData`](/api/ui#createformdata-type-resolver)); so is one at a
  tuple's position, which stays: a required
  `[number.timestamp, number.timestamp]` is `[undefined, undefined]` (since
  0.1.211);
- a `@db.writable.update` field is unset, its default too: an insert never
  sets it (since 0.1.209);
- optional fields without a default are absent — an optional object or
  union that was switched on is off again;
- rows added to an array are gone;
- the field subtree is mounted afresh, so nothing typed before survives in
  a component (a union's remembered variants, a picker's search);
- touched state and validation errors are cleared; a server error
  (`:errors`) is dismissed on a field whose value the reset changed, as an
  edit would dismiss it — elsewhere it stays, and so does a form-level
  `__form` server error.

Only the form's fields are reset, in the object you bound — what the form
does not render stays as it is: an edit form's `@db.column.version` column
(so the next save's `$cas` still carries the stored version), navigation
rows, and any other key of the data. A field of a form opened on a stored
record resets to the new-form value too, not back to the record. To throw
away unsaved edits instead, call
[`revert()`](/forms/change-tracking#discard-changes-revert) (since 0.1.196). With [change tracking](/forms/change-tracking) on, the
reset state is the new baseline: the form is clean and `getPatch()`
returns `{}`.

Since 0.1.178 a reset keeps keyboard focus in the form. When the focused
element is removed or disabled by the reset — an input in the fields when a
keyboard shortcut resets the form, a button of a custom field, or a Reset
button bound `:disabled="!isDirty"` that the now clean form disables — focus
moves to the first field control that can take it instead of falling back to
the page: an input of any kind (a checkbox, or the first radio button of a
group, too), a select or a textarea. Buttons, and disabled, hidden or
`tabindex="-1"` controls, are skipped. Focus anywhere else — on a Reset button
in a `form.footer` slot that stays enabled, outside the form, or nowhere —
stays where it is.

::: warning Changed in 0.1.177
Before 0.1.177 `reset()` wrote `""` into every non-optional field that was
not an object or array — a number, boolean, literal-union or timestamp field
then held a string and failed validation. Annotation defaults were not
reapplied, and rows added to an array could reappear half-filled.
:::

## Action-vs-submit

Form actions (`AsAction` fields) fire `@action` instead of `@submit`
and do **not** validate the entire form by default. See
[Actions](/forms/actions) for action lifecycles and validation
opt-ins.

## Next steps

- [Annotations](/forms/annotations) — full `@expect.*` /
  `@ui.form.validate` reference.
- [Dynamic Fields](/forms/dynamic-fields) — the `@ui.form.fn.*`
  family, including dynamic disabled / hidden that participate in
  validation.
- [Arrays](/forms/arrays) — array-specific length constraints.
