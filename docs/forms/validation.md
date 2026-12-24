---
outline: deep
---

# Validation

Forms are validated end-to-end without writing a single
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

Defined by atscript core. The form runs them through the type's own validator.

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

Such a field rejects `null` (it may only be omitted), and `""` fails
`@meta.required` too. Emptied on a create form it is
left out (`undefined`) and passes. Emptied on an
[edit form](#emptied-inputs) in the business mode it fails with `REQUIRED` —
what the server answers too: once stored, the value can be changed but not
cleared. A technical form empties it to `undefined`: the form accepts it, but
`getPatch()` sends `null` for a stored value, which the server refuses.
:::

#### A required field left empty

A required field of any input kind left empty — `undefined`, or `null` its
type refuses (a `T | null` takes `null`) — fails with code
`REQUIRED`: "Must not be empty", or the field's `@expect.message`, not its
type error (`"Expected number, got undefined"`). The verdict is the type's own,
worded as a missing value, so the [required marker](#the-required-marker)
follows it. A `@meta.required` field keeps its own message. A picker's `""`
[counts as unpicked](/forms/references#in-a-new-form) on a foreign key.

#### Limits of numbers

`@expect.min`, `@expect.max` and their `exclusive` forms are for `number`
fields. The value of a `decimal` or a `long` is text, and the compiler refuses
them there. For an amount with a limit there are two ways:

- **`number` with `@db.column.precision`** takes the limits, and the server
  checks them too. A JavaScript number holds about 15 digits exactly, enough for
  most amounts.
- **`decimal` with a rule of the form**, when every digit counts. The rule runs
  in the form only, so check the value on the server as well.

```atscript
@meta.label 'Price'
@db.column.precision 10, 2
@expect.min 0, 'Not below zero'
price: number

@meta.label 'Balance'
@ui.form.validate '(v) => v == null || Number(v) >= 0 || "Not below zero"'
balance: decimal
```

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

`@normalize.trim`, `@normalize.lowercase` and
`@normalize.uppercase` (atscript core) apply on submit the way they apply on
the server: `<AsForm>` normalizes the data, validates the result and hands
**the normalized data** to your submit handler. A field validates its value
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

- **The form keeps what the user typed.** The normalized value is what is
  validated and handed over; the inputs don't change under the user's cursor. To
  show the stored value after saving, load it back into `formData` (e.g. from
  the server's answer).
- **Actions carry the same data**: your action handler gets the normalized
  data a submit would send (not validated), and so does a workflow's `@wf.action.withData` action.
- **Rules see it live too**: a `@ui.form.validate` rule reads
  its siblings (`data`) normalized while the user types, and a container's
  rule judges its normalized value — the same view a submit validates.
- **Change tracking** (`getPatch()` / `changes`) compares what the form shows;
  `@atscript/db-client` writes normalize their payload again before sending,
  so a patch built from the form is stored normalized as well. Normalizing
  twice changes nothing.
- Building your own form root? `getFormValidator(def).normalize(data)` does
  the same step ([@atscript/ui reference](/api/ui#getformvalidator-def-opts)).

## Optional fields

An optional scalar field (`name?: T` — text, textarea, password, number,
decimal, long, date / time, select, reference, checkbox) renders as a plain
input, like a required one: no unset ×, no "Not set" placeholder, no click to
edit. This is the **business** mode, the default. Left untouched the field stays
unset, so a create form leaves it out and column defaults apply. What the input
holds once the user empties it is in [Emptied inputs](#emptied-inputs).

The **technical** mode is a tri-state: the field shows "Not set" until the user
switches it on, and an unset × while it holds a value — for forms where "no
value" and "empty value" mean different things.

Optional objects, arrays (multiselect and tags included), tuples and unions
keep their own controls in both modes — "Add …", "Not set" and remove.
`T | null` is a union: declare `T?` for a plain input.

### Fields the database fills

On a create form, a field the database fills when an insert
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
- An **edit form** (`mode: "edit"`) is not affected: the field holds the stored
  row's value and is as required as its type says.
- Where the database fills it: at any depth (embedded objects, object rows of
  an array, `T | null`), but not below a tuple or a union of several types,
  where it fills none.

A select starts on its empty option and a checkbox unchecked, while the
database stores its default. To show the default, give the field a
`@meta.default` as well: the form then starts with it and sends it.

### Choosing the mode

The most specific setting wins: the field's `@ui.form.optionalMode` ▸ the
form's `optionalMode` ▸ the app-wide default ▸ `"business"`.

::: vue

```ts
// main.ts — every form of the app, next to createDefaultTypes()
import { setDefaultOptionalMode } from "@atscript/vue-form";

setDefaultOptionalMode("technical");
```

:::

::: react

```tsx
// main.tsx: every form of the app, before the first render
import { setDefaultOptionalMode } from "@atscript/react-form";

setDefaultOptionalMode("technical");
```

:::

::: vue

```vue
<!-- one form -->
<AsForm :def="def" :form-data="formData" :types="types" optional-mode="technical" />
```

:::

::: react

```tsx fragment
// one form
<AsForm def={def} formData={formData} types={types} optionalMode="technical" />
```

:::

```atscript
// one field — either way: a business field in a technical form works too
@ui.form.optionalMode 'technical'
discount?: number
```

- `optionalMode` is read when the fields mount. `<AsWfForm>` and a table
  action's dialog have no such prop: the app-wide default and the annotation
  reach them.
- `@ui.form.optionalMode` is a compile error on a required field and on an
  optional object, array, tuple or union. It is served with `/meta`, and a
  field that refers to this one does not inherit it.
- Custom components get the field's mode as `props.optionalMode`.

### Emptied inputs

What a default input writes when the user deletes its whole value:

| Input                                                                                                                | Required field                     | Optional — technical, or a create form | Optional — business edit form                   |
| -------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | -------------------------------------- | ----------------------------------------------- |
| text, password, textarea                                                                                             | `""`                               | `undefined`                            | `""`; `null` when the field's type rejects `""` |
| number, decimal, long (a text input), date, datetime, time                                                           | `null`                             | `undefined`                            | `null`                                          |
| select over its own options (literal union, `@ui.form.options`) — the empty option                                   | (no empty option)                  | `undefined`                            | `null`                                          |
| reference — the picker's ×, a dictionary dropdown's empty option, plain-text input, a foreign key with no value help | `""` for a string key, else `null` | `undefined`                            | `null`                                          |
| checkbox — unchecked (it is clicked, not emptied; see below)                                                         | `false`                            | `undefined`                            | `false`                                         |

::: vue

An **edit form** is one whose def is built with `mode: "edit"`:
`createAsFormDef(type, undefined, { mode: "edit" })`.

:::

::: react

An **edit form** is one whose def is built with `mode: "edit"`:
`useAsFormDef(type, { data: record, mode: "edit" })`.

:::

Build every form that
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
  `undefined`: an empty input keeps the stored secret. On an edit form a
  required one does too, and passes validation while it is empty — except
  inside an array or a tuple, whose secrets are never kept.
- A select over its own options gets an empty option only in the business
  mode; a technical one is unset with its ×, and a required one has none.

**[Change tracking](/forms/change-tracking):** emptying a stored value is a
change — to `""` or `null` on a business edit form, sent as `null` from a
technical one. A field stored unset — absent or `null` — that now holds `""`
is no change, at any depth (nested objects and array rows too), in both modes:
typed into and emptied again, or switched on and left empty. `null`,
`undefined` and absent are one value to the diff. The reverse is a change: a
field stored as `""` that the form now holds unset is sent as `null`.

**Loaded `""`:** a stored or prefilled `""` on an optional field whose type
refuses it — an e-mail, a pattern, a number, a date, a selection, a key —
would fail validation on a field the user never touched and block every save.
`<AsForm>` normalizes the data object in place as it arrives (the first data
and each one swapped in), before change tracking takes its baseline: such a
`""` becomes the field's emptied value — `null` on a business edit form, the
key removed on a create form or in the technical mode. The field is no edit,
`getPatch()` leaves it out, and a whole-record update sends `null`. Plain
text that accepts `""` keeps it. A form renderer of your own calls
[`normalizeLoadedEmpty`](/api/ui#normalizeloadedempty-def-value-opts).

- **Checkbox.** A checkbox is clicked, not emptied. In the business mode an
  unset optional checkbox shows unchecked — never indeterminate — and a click
  writes `true` or `false`, which a create form sends too (it is not left
  out). The technical mode keeps the indeterminate state and the unset ×.
- **Radio.** A radio group cannot be emptied in the business mode, like a
  required one. Offer a choice the user may take back as a select, or give the
  field `@ui.form.optionalMode 'technical'`.
- **Decimal.** The decimal input with integer and fraction halves counts as
  emptied once both halves show empty.
- **Long.** A `long` field renders a text input, but its value is never
  `""`: emptied, it holds `null` where a text field would hold `""`.
- A custom input component writes the value itself: write `props.emptiedValue`
  when it is emptied.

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

A field shows as required — the `*` after its label and
`aria-required` on its input — when the value the field is left with once the
user empties it (the table above) is one the validator refuses. One rule,
[`isFieldRequired`](/api/ui#isfieldrequired-field-opts), for `<AsField>` and
the `required` prop a custom control gets:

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

The `*` is drawn, not read out: a screen reader announces the field as
required from `aria-required` and reads the label without the star.

### Technical mode: the tri-state

In the technical mode an emptied input stays in place while focus is in it, so
the user can keep typing — also through a window or app switch. The clear
button and the "modified" marker stay too. Once focus leaves, the field shows
its "Not set" placeholder, as after the clear button. Pressing that button
moves keyboard focus to what sets the field again: the placeholder, or the
"Add" button of an object, array, tuple or union. An optional union (in
either mode) keeps its variant the same way and shows its "Add" button once
focus leaves.

**Click to edit** starts a field with its `@meta.default`, else with `""`
(text inputs, and date / time inputs over a string), `0` (number inputs, and
date / time inputs over a number) or `"0"` (decimal, long). A text field left
untouched at `""` is a value: `@meta.required` still reports it.

## Messages in the user's language

Messages are reported in [the app's language](/guide/i18n), looked up by the validator's code: see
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

::: vue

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

:::

::: react

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { ValidationForm } from "./ValidationForm.as";

const types = createDefaultTypes();

export function ValidationDemo() {
  const { def, formData } = useAsFormDef(ValidationForm);
  return (
    <AsForm
      def={def}
      formData={formData}
      types={types}
      onSubmit={(data) => console.log("valid:", data)}
      onError={(errors) => console.warn("invalid:", errors)}
    />
  );
}
```

:::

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

::: vue

```vue
<AsForm :def="def" :form-data="formData" :types="types" first-validation="touched-on-blur" />
```

:::

::: react

```tsx fragment
<AsForm def={def} formData={formData} types={types} firstValidation="touched-on-blur" />
```

:::

On **submit**, the entire form validates synchronously — every field
with a rule runs, errors collect, and either your submit handler (clean, with the
[normalized data](#normalized-before-validation)) or your error handler is called. Sections containing errors auto-expand so the
user can see what went wrong.

::: info Default is `on-change`
After the first edit on a leaf field, errors update on every
keystroke. Until the user types, validation is silent.
:::

### The outcome of `submit()`

::: vue

`submit()` (on an `<AsForm>` [template ref](#programmatic-control),
in the slot props, and `onSubmit()` from `useAsForm`) also returns the
outcome, next to the event it emits:

- `{ ok: true, data }` — `data` is what `@submit` carries.
- `{ ok: false, errors }` — `errors` is the `{ path, message }[]` list
  `@error` carries (type `TAsFormError[]`). While the form is `loading` it is
  empty: nothing was checked, and no event is emitted.

So a page that saves several forms with one button can check them all
before it saves:

```ts fragment
const person = personForm.value!.submit();
const address = addressForm.value!.submit();
if (person.ok && address.ok) await save({ ...person.data, address: address.data });
```

With `first-validation="none"` nothing is validated: `submit()` emits
`@submit` and returns `{ ok: true, data }` whatever the data holds.

:::

::: react

`form.submit()` of the handle from `useAsForm` also returns the outcome, next to
calling `onSubmit` or `onError`:

- `{ ok: true, data }`: the data that `onSubmit` gets.
- `{ ok: false, errors }`: the list that `onError` gets, `{ path, message }[]`.
  While the form is `loading` it is empty: nothing was checked, and no callback is
  called.

So a page that saves several forms with one button can check them all before it
saves:

```tsx fragment
const person = personForm.submit();
const address = addressForm.submit();
if (person.ok && address.ok) await save({ ...person.data, address: address.data });
```

With `firstValidation="none"` nothing is validated: `submit()` calls `onSubmit`
and returns `{ ok: true, data }` whatever the data holds.

:::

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

Server-side validation errors land in the form via the `errors` prop.
The shape is `Record<absolutePath, message>`. Use `__form` as the key
for a form-level banner. An error at a path where no field is on the page
shows in the banner too: see [where an error shows](#where-an-error-shows).

::: vue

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

:::

::: react

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { useState } from "react";
import { signUp } from "./api";
import { ValidationForm } from "./ValidationForm.as";

const types = createDefaultTypes();

export function SignUp() {
  const { def, formData } = useAsFormDef(ValidationForm);
  // The answer in state: a new object only when the server has answered again.
  const [errors, setErrors] = useState<Record<string, string>>();
  return (
    <AsForm
      def={def}
      formData={formData}
      types={types}
      errors={errors}
      // It returns `{ username: "Already taken" }`, or `{ __form: "Could not save" }`, or nothing.
      onSubmit={async (data) => setErrors(await signUp(data))}
    />
  );
}
```

Each new object shows its errors, also the ones the user has dealt with before.

:::

External errors **auto-dismiss** as the user edits the offending
field. The form-level banner has its own
explicit dismiss button. In code, `dismissError(path)` and
`dismissFormError()` of the form do the same.

For arrays / unions / structured fields the dismissal still works —
any descendant mutation drops the ancestor error from the internal
map too. A control that replaces the whole value (a multiselect, tags, a
custom control of an array or object field) dismisses the field's own error,
and the errors inside it whose value changed: with `["a", "b"]` → `["a", "c"]`
an error at `tags.0` stays, one at `tags.1` goes.

A `@atscript/db` 400 lists one entry per field, with its `path` — a
`FIELD_NOT_WRITABLE` refusal of a [field the write may not set](/api/ui#a-form-per-write-mode)
included: map the entries by path (see the
[canonical example](/forms/canonical-example#server-field-errors-land-on-the-fields)).

::: vue

If your host maintains its own `serverErrors` map and prunes entries
as they get resolved, use
[`omitPaths(errors, paths)`](/api/ui#error-map-utilities) from
`@atscript/ui`. It is identity-preserving — when no key matched it
returns the _same_ object, so a no-op prune doesn't hand the form a
fresh `:errors` reference and resurrect errors the user already
dismissed by editing.

:::

## Form-level errors

Put `@ui.form.validate` on the interface itself to get a form-level
rule. The function receives the same `(value, data, context, entry)`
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

- it runs on submit. A failing rule blocks the submit, and the message
  shows in the form-level banner above the submit button (the same
  banner and `formError` as an external `__form` error);
- your error handler gets it with the path `__form`;
- field rules still run. Their errors show on their fields, in the same
  list of errors — in the banner only when [no field shows them](#where-an-error-shows);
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

::: vue

```ts
async function onSubmit(data: SignupForm) {
  try {
    await api.signup(data);
  } catch (e) {
    serverErrors.value = { __form: e.message };
  }
}
```

:::

::: react

```tsx fragment
onSubmit={async (data) => {
  try {
    await api.signUp(data);
  } catch {
    setErrors({ __form: "Could not save. Please try again." });
  }
}}
```

:::

### Where an error shows

Each error shows once, whatever it comes from: a submit, a server (`errors`), or
`setErrors()`.

| The error's path is that of                                             | It shows                                                             |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------- |
| a field on the page                                                     | at the field                                                         |
| a field in a closed section                                             | at the field; the section opens                                      |
| a [hidden field](#errors-of-hidden-fields)                              | in the banner, with the field's label                                |
| a field of another union variant, or of a row that is not there         | in the banner, with the label of the closest field                   |
| a field your own markup leaves out, or has on another tab               | in the banner, with the field's label; at the field once it is there |
| no field of the form (misspelled, or a property the form does not have) | in the banner, with the path                                         |
| the form itself: `__form`, or the empty path                            | in the banner, on its own                                            |

An error of `setErrors()` leaves the banner with the next submit, `setErrors()`,
`clearErrors()`, `reset()` or `revert()`, with the banner's dismiss button, and
with an edit of what is around its path.

### Errors of hidden fields

The form's validator judges a hidden field — `@ui.form.hidden`,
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
  error (`errors`) at the field's path. So does an error at a path below a
  hidden field, rendered or not — a field of a hidden section, or a server
  error at a path where no field is (`box.zip` below a hidden `box`).
- The label is the one the field shows — `@ui.form.fn.label` /
  `@meta.label`, else its name; an array item or a tuple position without
  one shows as its array's label numbered (`Dates #2`).
- A field `@ui.form.fn.hidden` shows again takes its error back: it leaves
  the banner and shows on the field.
- It follows the banner: the dismiss button hides it until the next submit;
  `reset()`, `revert()`, `clearErrors()` and a fresh `errors` object re-arm
  it.
- The form reads the fields along an error's path off the def, so a
  container of your own that leaves hidden fields out loses none of their errors.
- The rules that a control of your own adds never run under a
  hidden field: they belong to a control that is not shown.

::: vue

A banner of your own reads the list as `hiddenErrors` — `{ path, label,
message }[]` (`TAsHiddenError`) — from the slot props (the `form.error` slot
renders while `formError` or `hiddenErrors` has something; `message` is
`undefined` when there are only errors no field shows) or from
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

:::

::: react

A banner of your own reads the list as `hiddenErrors`, `{ path, label, message }[]`.
`renderError` is called while the form has an error of its own or one of a hidden
field; `message` is `undefined` when there are only hidden ones:

```tsx fragment
<AsForm
  def={def}
  formData={formData}
  types={types}
  renderError={({ message, hiddenErrors, dismiss }) => (
    <MyAlert onClose={dismiss}>
      {message && <p>{message}</p>}
      {hiddenErrors.map((error) => (
        <p key={error.path}>
          {error.label}: {error.message}
        </p>
      ))}
    </MyAlert>
  )}
/>
```

:::

## Programmatic control

::: vue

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

:::

::: react

The handle of `useAsForm` does all of it. Hand it to `<AsForm form={form}>`, and
call its functions from your own buttons and effects:

```tsx
import { AsForm, createDefaultTypes, useAsForm, useAsFormDef } from "@atscript/react-form";
import { ValidationForm } from "./ValidationForm.as";

const types = createDefaultTypes();

export function SignUpPage() {
  const { def, formData } = useAsFormDef(ValidationForm);
  const form = useAsForm({ def, formData, onSubmit: (data) => console.log(data) });
  return (
    <>
      <button type="button" onClick={() => form.reset()}>
        Reset
      </button>
      <button type="button" onClick={() => form.clearErrors()}>
        Clear errors
      </button>
      <AsForm form={form} types={types} />
    </>
  );
}
```

:::

- `reset()` — returns the form to its empty state and clears all errors
  ([details below](#what-reset-does)).
- `revert()` — with [change tracking](/forms/change-tracking) on, returns the
  fields to the baseline (the loaded data) and clears their errors as `reset()` does: a "Discard changes" button
  ([details](/forms/change-tracking#discard-changes-revert)).
- `clearErrors()` — clears all error state without touching values:
  per-field (touched / blur / submit / external) plus the form-level
  submit map that feeds descendant error-count badges.
- `setErrors({ path: msg })` — push errors from outside the form (e.g.
  after a server response), `__form` for one of the form itself. Each stays
  until the user edits its field; an edit of another field leaves it. One without
  a field on the page [shows in the banner](#where-an-error-shows).

::: vue

`clearErrors` and `setErrors` are also exposed on the `<AsForm>`
template ref (alongside `submit`, `reset`, `revert`, and the change-tracking
surface), so a host shell can drive them without slot plumbing. `<AsForm>`
is a generic component, so type the ref with `AsFormExposed`:

```ts fragment
import type { AsFormExposed } from "@atscript/vue-form";

const formRef = ref<AsFormExposed<typeof formData>>();
formRef.value?.clearErrors();
formRef.value?.setErrors({ "address.street": "Unknown address" });
```

:::

### Another record in the same form

::: vue

Give a form another record by replacing `formData.value`. The fields stay as
they are, with what the user did in them: an error of the last submit stays on a
field the new record has the same value for. So begin the new record with
`clearErrors()`, or with a form of its own by a `:key` of the record:

```vue
<AsForm :key="order.id" :def="def" :form-data="formData" :types="types" />
```

:::

::: react

Other `data` of `useAsFormDef` puts another record into the form. The fields
stay as they are, with what the user did in them: an error of the last submit
stays on a field the new record has the same value for. So begin the new record
with `form.clearErrors()`, or with a form of its own, by a `key` on the component
that calls `useAsFormDef`:

```tsx fragment
<EditOrder key={order.id} order={order} />
```

:::

### What `reset()` does

`reset()` gives every field of the form the value a newly created form holds
— the values a new form starts with:

- each field takes the value of a new form: for example `""` for a
  required string, `0` for a number, `false` for a boolean, `[]` for an
  array — or its `@meta.default` / `@ui.form.fn.value` default, on optional
  fields too;
- a scalar [reference](/forms/references#in-a-new-form) field the form
  renders as a picker is unset without a default, required or not;
- a field the database fills ([`@db.default*`](#fields-the-database-fills))
  is unset without a `@meta.default` / `@ui.form.fn.value` default — on an
  edit form too, which a reset turns into a new record's form;
- a number or a string shown as a date or time input — `number.timestamp`,
  `string.date`, `string.isoDate`, or a number or string with
  `@ui.form.type 'date'` / `'datetime'` / `'time'` — is unset without a
  default, `null` if a required `T | null` (see
  [`createFormData`](/api/ui#createformdata-type-resolver)); so is one at a
  tuple's position, which stays: a required
  `[number.timestamp, number.timestamp]` is `[undefined, undefined]`;
- a `@db.writable.update` field is unset, its default too: an insert never
  sets it;
- optional fields without a default are absent — an optional object or
  union that was switched on is off again;
- rows added to an array are gone;
- the field subtree is mounted afresh, so nothing typed before survives in
  a component (a union's remembered variants, a picker's search);
- touched state and validation errors are cleared; a server error
  (`errors`) is dismissed on a field whose value the reset changed, as an
  edit would dismiss it — elsewhere it stays, and so does a form-level
  `__form` server error.

Only the form's fields are reset, in the object you bound — what the form
does not render stays as it is: an edit form's `@db.column.version` column
(so the next save's `$cas` still carries the stored version), navigation
rows, and any other key of the data. A field of a form opened on a stored
record resets to the new-form value too, not back to the record. To throw
away unsaved edits instead, call
[`revert()`](/forms/change-tracking#discard-changes-revert). With [change tracking](/forms/change-tracking) on, the
reset state is the new baseline: the form is clean and `getPatch()`
returns `{}`.

A reset keeps keyboard focus in the form. When the focused
element is removed or disabled by the reset — an input in the fields when a
keyboard shortcut resets the form, a button of a custom field, or a Reset
button that the now clean form disables — focus
moves to the first field control that can take it instead of falling back to
the page: an input of any kind (a checkbox, or the first radio button of a
group, too), a select or a textarea. Buttons, and read-only, disabled, hidden
or `tabindex="-1"` controls, are skipped. Focus anywhere else — on a Reset button
that stays enabled, outside the form, or nowhere —
stays where it is.

## Action-vs-submit

Form actions (`AsAction` fields) call your action handler, not the submit
handler, and do **not** validate the form. See [Actions](/forms/actions).

## Next steps

- [Annotations](/forms/annotations) — full `@expect.*` /
  `@ui.form.validate` reference.
- [Dynamic Fields](/forms/dynamic-fields) — the `@ui.form.fn.*`
  family, including dynamic disabled / hidden that participate in
  validation.
- [Arrays](/forms/arrays) — array-specific length constraints.
