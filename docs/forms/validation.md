---
outline: deep
---

# Validation

Forms in `vue-form` are validated end-to-end without writing a single
schema by hand. Every rule lives on the `.as` type as an annotation,
runs through the atscript validator, and surfaces in the UI through
`AsField`. This page covers the three rule layers, how live validation
fires, fresh-field behaviour and how to merge server-side errors.

## Three layers of rules

```text
@expect.*         (declarative constraints — runs through Validator)
   ▼
@meta.required    (non-empty check + label * marker)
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
empty". vue-form does **not** paint the required marker on these.

Since atscript 0.1.103 such a field rejects `null` (it may only be
omitted). An emptied default input on an optional field therefore commits
`undefined`, never `null` — see [Emptied inputs](#emptied-inputs). Declare
the field `field?: string | null` when `null` is a value your API accepts.
:::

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

## Emptied inputs

What a default input writes when the user deletes its whole value:

| Input                                                            | Optional field (`name?: T`) | Required field |
| ---------------------------------------------------------------- | --------------------------- | -------------- |
| text, password, textarea, the plain-text fallback of a reference | `undefined`                 | `""`           |
| number, decimal, date, datetime, time                            | `undefined`                 | `null`         |

`undefined` means the optional field is not set:

- **The validator skips it** — `@meta.required`, `@expect.minLength`,
  `@expect.pattern` and `@ui.form.validate` don't run — so an optional e-mail
  the user cleared is no error.
- **A create form leaves it out of the payload**: the submitted data holds it
  as `undefined`, which JSON drops, so a column default (`@db.default`)
  applies instead of an empty string.
- **[Change tracking](/forms/change-tracking)** sends `null` for a field that
  had a value. A field stored unset — absent or `null` — that the user types
  into and empties again is no change, at any depth (nested objects and array
  rows too; since 0.1.176 — before, a stored `null` counted as changed). A
  field stored as `""` (earlier versions saved emptied text
  inputs that way) is a change: after emptying it is unset, sent as `null`.

The input stays in place while focus is in it, so the user can keep typing —
also through a window or app switch. The clear button and the "modified"
marker stay too, and an optional union keeps its variant. Once focus leaves,
the field shows its "Not set" placeholder (a union its "Add" button), as
after the clear button.

- _Since 0.1.176_ for the text inputs and for a number input without prefix,
  suffix or unit (the native number input): before, they held `""` — on
  optional fields too, where the validator then ran every rule against it.
  The other inputs follow the rule since 0.1.153. The input staying in place
  while focused is new in 0.1.176 as well.
- **Click to edit** starts a field with its `@meta.default`, else with `""`
  (text inputs, and date / time inputs over a string), `0` (number inputs,
  and date / time inputs over a number) or `"0"` (decimal). A text field left
  untouched at `""` is a value: `@meta.required` still reports it.
- A custom input component writes the model itself: commit `undefined` when
  it is emptied on an optional field (`props.optional`) to behave the same.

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
  `@error` payload, and never in the banner;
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
