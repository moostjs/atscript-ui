# Dynamic Fields

Static `@ui.form.*` annotations describe a frozen form. Real apps need fields
that react to other fields — hide a "plus-one name" until the "bringing a
plus-one" checkbox is set, recompute a select's options from a sibling country
code, swap a submit button's label based on the current draft.

`@atscript/ui-fns` adds a parallel `@ui.form.fn.*` family of annotations. Each
takes a function body as a string. The body is compiled once with `new Function`
and re-evaluated whenever form data changes.

## Install the resolver

`@atscript/ui` ships a static resolver that ignores every `*.fn.*` key. Install
the dynamic resolver once at app startup — under SSR in both the client and the
server entry. Forms render on the server too: without the resolver there, the
server HTML carries the static values (a `@ui.form.fn.hidden` field shows, a
computed label is missing) and differs from the markup the client hydrates.

```typescript
// entry-client.ts / entry-server.ts
import { installDynamicResolver } from "@atscript/ui-fns";

installDynamicResolver();
```

`installDynamicResolver()` swaps in `DynamicFieldResolver` and registers the
ui-fns validator plugin so `@ui.form.validate '(v, data) => ...'` strings also
compile.

## Scope passed to every function

Every compiled function body sees these variables in scope:

| Variable  | What it is                                                                                |
| --------- | ----------------------------------------------------------------------------------------- |
| `v`       | Current value of the annotated field                                                      |
| `data`    | Unwrapped domain data (`formData.value`)                                                  |
| `context` | The form context passed to `<AsForm>` (`formContext`), or `{}`                            |
| `entry`   | Per-field evaluated snapshot (name, type, disabled, options, …)                           |
| `action`  | Dispatched action id when the evaluation was kicked off by an action click                |
| `t`       | `t(text, params?)` — `text` in the app's language ([below](#texts-in-the-users-language)) |

The full type is `TFnScope` ([@atscript/ui-fns reference](/api/ui-fns)).
Functions are called as `(v, data, context, entry, t)`.

Form-level functions — `@ui.form.fn.title`, `@ui.form.fn.description`,
`@ui.form.fn.submit.text`, and `@ui.form.fn.submit.disabled` on the root
`interface` — receive only `(data, context, t)`; there is no `v`, `entry`, or
`action` at the form-level scope. The same `fn.title` / `fn.description`
keys on a **nested object field** (its section header) are field-level and
use the full `(v, data, context, entry, t)` signature.

A function runs with the data as it is just then, which may not have everything
yet: write `data.address?.city`. When the `@ui.form.fn.value` of a field throws,
the rest of the form works, and the console names the field and the error, once:

- A read-only field keeps the value it has, and gets the computed one as soon as
  the data has what the function reads. That may be the value of another computed
  field, in any order.
- A field the user can edit takes its value from the function only when a form is
  new or reset, and when a row, an optional object or a variant is added. If the
  function throws then, the field starts empty.

While the defaults of a new form are made, `data` is empty and there is no
`entry`. A function that throws for want of data runs again once the other
defaults are there, so `data.lines.length` is `0` in a new form.

::: react

Any other function that throws, such as a label, a hint or `fn.hidden`:

- In the first render of its field it is an error of the page, for the error boundary around the form.
- Later the field keeps what that function said last. All else goes on: what is typed shows, and so do the
  error of the field and its other texts. The error goes to `reportError`, as that of an event handler
  does, once for each field, and the function shows again as soon as it answers.

:::

::: vue

With an `app.config.errorHandler`, the error goes there instead, except for the
defaults `createAsFormDef` makes: they are no part of an app yet.

:::

The form's banner and the error counts of the sections go on for all other fields. While a label
throws, the banner lists the error under the name of the field. While `fn.hidden` throws, it lists the
error of that field, so that it is seen in any case.

## Texts in the user's language {#texts-in-the-users-language}

A server that translates (moost's `setTranslator`, see
[Translations on the server](/guide/i18n-server)) collects the string literals
of every text-producing function — `fn.label`, `fn.description`, `fn.hint`,
`fn.placeholder`, `fn.title`, `fn.submit.text`, `fn.options`, `fn.attr`,
`fn.value`, `@ui.form.validate` — and serves the
translations it has with the form. On the client:

- a **result** that is exactly one of those texts is shown translated — labels,
  descriptions, hints, placeholders, titles, submit texts, option labels (never
  option keys) and validation messages;
- **`t(text, params?)`** translates a text yourself, with `{name}`
  placeholders filled from `params` (the text itself when there is no
  translation):

```atscript
@ui.form.fn.hint '(v, data, ctx, entry, t) => t("{count} of 500 characters", { count: v ? v.length : 0 })'
notes?: string

@ui.form.fn.label '(v) => v ? "Name (set)" : "Name"'
name: string

@ui.form.fn.value '(v, data, ctx, entry, t) => t("Code sent to {recipient}.", { recipient: ctx.recipient })'
codeSent: ui.paragraph
```

Write texts as whole literals: `"Hello " + name` cannot match a translation,
`t("Hello {name}", { name })` can.

**Data in results.** The exact match does not know where a string came from:
`(v, data) => data.name` shows "Administrator" for a user named "Admin" when
the server translates "Admin". Return literals from text functions, put data
in with `t("… {name}", { name: data.name })`, and wrap data itself in `t` only
when you mean to translate it. Your own `translate` (`provideAsLocale`) is
called with these results too. The results of `fn.value` and `fn.attr` are
never matched against the served texts — a value is data — so wrap their texts
in `t`, as `codeSent` above does. `fn.classes`, `fn.styles` and the boolean
functions hold no texts. `t` uses the texts of `provideAsLocale`
([Language & Translations](/guide/i18n)).

## Every static prop has a dynamic counterpart

Field-level keys:

| Static                 | Dynamic                   |
| ---------------------- | ------------------------- |
| `@meta.label`          | `@ui.form.fn.label`       |
| `@meta.description`    | `@ui.form.fn.description` |
| `@ui.form.placeholder` | `@ui.form.fn.placeholder` |
| `@ui.form.hint`        | `@ui.form.fn.hint`        |
| `@ui.form.hidden`      | `@ui.form.fn.hidden`      |
| `@ui.form.disabled`    | `@ui.form.fn.disabled`    |
| `@meta.readonly`       | `@ui.form.fn.readonly`    |
| `@ui.form.options`     | `@ui.form.fn.options`     |
| `@meta.default`        | `@ui.form.fn.value`       |
| `@ui.form.attr`        | `@ui.form.fn.attr`        |
| `@ui.form.classes`     | `@ui.form.fn.classes`     |
| `@ui.form.styles`      | `@ui.form.fn.styles`      |

Form-level keys (on the root `interface`):

| Static                 | Dynamic                       |
| ---------------------- | ----------------------------- |
| `@meta.label`          | `@ui.form.fn.title`           |
| `@meta.description`    | `@ui.form.fn.description`     |
| `@ui.form.submit.text` | `@ui.form.fn.submit.text`     |
| —                      | `@ui.form.fn.submit.disabled` |

When both static and dynamic are present, the dynamic one wins.

A field with a `@ui.form.attr` or `@ui.form.fn.attr` of its own does not get those of its type:
repeat the ones it needs. Only `@ui.form.classes` and `@ui.form.styles` add up.

## Worked example

A `DynamicForm.as` schema that exercises every dynamic key on one form:

```atscript
@meta.label 'Event Registration'

@ui.form.fn.title '(data, ctx, t) => data.firstName ? t("Registration for {name}", { name: data.firstName }) : "Event Registration"'
@ui.form.fn.submit.text '(data) => data.hasPlusOne ? "Register 2 attendees" : "Register"'
@ui.form.fn.submit.disabled '(data) => !data.firstName || !data.email'
export interface EventRegistration {
    @meta.label 'First Name'
    @ui.form.grid.colSpan '6'
    firstName: string

    @meta.label 'Email'
    @ui.form.grid.colSpan '6'
    @ui.form.fn.placeholder '(v, data, ctx, entry, t) => data.firstName ? t("Email for {name}", { name: data.firstName }) : "you@example.com"'
    email: string

    @meta.label 'Bringing a plus-one?'
    hasPlusOne: boolean

    @meta.label "Plus-one's name"
    @ui.form.fn.hidden '(v, data) => !data.hasPlusOne'
    plusOneName: string

    @meta.label 'T-shirt size'
    @ui.form.fn.options '(v, data) => data.hasPlusOne ? [{ key: "S", label: "Small" }, { key: "M", label: "Medium" }, { key: "L", label: "Large" }, { key: "XS-PLUS", label: "Plus-One Small" }] : [{ key: "S", label: "Small" }, { key: "M", label: "Medium" }, { key: "L", label: "Large" }]'
    shirtSize: ui.select

    @meta.label 'Notes'
    @ui.form.fn.hint '(v, data, ctx, entry, t) => t("{count} / 500 chars", { count: v ? v.length : 0 })'
    @ui.form.fn.classes '(v, data) => (v && v.length > 400) ? "as-notes-warn" : ""'
    @ui.form.validate '(v, data) => !v || v.length <= 500 || "Notes must be 500 chars or fewer"'
    notes: string

    @meta.label 'Total attendees'
    @ui.form.fn.value '(v, data) => data.hasPlusOne ? 2 : 1'
    attendees: ui.paragraph
}
```

The page is a normal `<AsForm>`:

::: vue

```vue
<script setup lang="ts">
import { AsForm, createDefaultTypes, createAsFormDef } from "@atscript/vue-form";
import { EventRegistration } from "./schemas/EventRegistration.as";

const { def, formData } = createAsFormDef(EventRegistration);
const types = createDefaultTypes();
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" />
</template>
```

:::

::: react

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { EventRegistration } from "./schemas/EventRegistration.as";

const types = createDefaultTypes();

export function Registration() {
  const { def, formData } = useAsFormDef(EventRegistration);
  return <AsForm def={def} formData={formData} types={types} />;
}
```

:::

No imperative wiring: whatever depends on another value of the form is
evaluated again when that value changes.

## Common patterns

### Hide a field unless a sibling is set

```atscript
@meta.label "Plus-one's name"
@ui.form.fn.hidden '(v, data) => !data.hasPlusOne'
plusOneName: string
```

### Dynamic options list

```atscript
@meta.label 'City'
@ui.form.fn.options '(v, data) => citiesByCountry[data.country] ?? []'
city: ui.select
```

`citiesByCountry` must be in scope. Functions only see `v`, `data`, `context`,
`entry`. To inject an external lookup table, pass it as the form context
to `<AsForm>` and read `context.citiesByCountry` instead.

::: vue

```vue
<AsForm :def="def" :form-data="formData" :form-context="{ citiesByCountry }" :types="types" />
```

:::

::: react

```tsx fragment
<AsForm def={def} formData={formData} formContext={{ citiesByCountry }} types={types} />
```

:::

```atscript
@ui.form.fn.options '(v, data, ctx) => ctx.citiesByCountry[data.country] ?? []'
city: ui.select
```

### Computed label from form context

```atscript
@meta.label 'Welcome'
@ui.form.fn.title '(data, ctx, t) => t("Welcome {name}", { name: ctx.userName })'
export interface WelcomeForm {
    @meta.label 'Company'
    company: string
}
```

### Disable submit until required fields are set

```atscript
@ui.form.fn.submit.disabled '(data) => !data.firstName || !data.email'
export interface RegistrationForm {
    firstName?: string
    email?: string.email
}
```

The form-level scope reuses the same compiler — `data` is the first argument.

### Read-only depending on a sibling

```atscript
@meta.label 'Dietary preferences'
@ui.form.fn.readonly '(v, data) => !data.email'
@ui.form.fn.hint '(v, data) => !data.email ? "Enter your email first to enable this" : "Comma-separated"'
dietary: string
```

### Custom validator string

`@ui.form.validate` lives outside the `fn.*` namespace but uses the same
compiler. Return `true` for pass, a string message for fail.

```atscript
@ui.form.validate '(v, data) => !v || v.length <= 500 || "Notes must be 500 chars or fewer"'
notes: string
```

The validator runs alongside `@expect.*` rules and reports through the same
error pipeline. See [Validation](/forms/validation).

## Performance

Compiled functions are cached by `@prostojs/deserialize-fn`'s `FNPool`, keyed on
the function-body string. Two annotations with identical bodies share a single
compiled function instance.

The resolver is invoked per field per data change; bodies should stay cheap.
Pull lookup tables through `context` instead of allocating new arrays inside the
function body when possible.

## Security

`new Function` is real `eval`. The function strings ship in your `.as` files,
which are compile-time artifacts you own — that's safe.

::: info Content-Security-Policy
The resolver compiles each function string — `@ui.form.fn.*`,
`@ui.table.fn.*`, `@ui.form.validate` — in the browser with `new Function`. A
page served with a Content-Security-Policy runs them only when its
`script-src` allows `'unsafe-eval'`; otherwise the browser refuses to compile
them. Under a policy without `'unsafe-eval'`, keep these annotations off the
models that page renders.
:::

Two things to never do:

::: warning

- **Don't store user-authored expressions** in a database and feed them to
  `ui-fns`. Anyone with write access to that store gets arbitrary code
  execution in the browser.
- **Don't disable `installDynamicResolver()` in production while keeping
  `@ui.form.fn.*` in your `.as`** — the static resolver silently ignores
  `*.fn.*` keys and your forms will appear broken with no error.
:::

## Next steps

- [Validation](/forms/validation) for `@ui.form.validate` and `@expect.*` rules
- [Grid layout](/forms/grid-layout) for the `@ui.form.grid.*` annotations used above
- [Actions](/forms/actions) for action buttons and dynamic submit text
