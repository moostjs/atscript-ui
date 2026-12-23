---
outline: deep
---

# Hello World

This page builds a full working form end-to-end. It is the canonical
"prove the pipeline runs" example: a `.as` type, a component that shows
it, a submit handler. To save what the form sends, see
[A server for tables and forms](/guide/server).

## Install

::: vue

```bash
pnpm add @atscript/core @atscript/typescript @atscript/ui @atscript/vue-form @atscript/db-client
```

:::

::: react

```bash
pnpm add @atscript/core @atscript/typescript @atscript/ui @atscript/react-form @atscript/db-client
```

:::

Make sure your `atscript.config.*` enables the TypeScript plugin so
`.as` imports compile to runtime metadata. See the
[atscript docs](https://atscript.dev) for compiler setup.

`@ui.form.validate` and the `@ui.form.fn.*` annotations need one call more,
see [Dynamic Fields](/forms/dynamic-fields#install-the-resolver). This page
uses neither.

## 1. Write the type

`src/forms/BasicForm.as` — the source of truth for both the data
shape and the rendered form.

```atscript
@meta.label 'Basic Form'
@ui.form.submit.text 'Submit'
export interface BasicForm {
    @meta.label 'First Name'
    @meta.description 'Your given name'
    @ui.form.placeholder 'John'
    @ui.type 'text'
    @meta.required 'First name is required'
    @ui.form.order 1
    firstName: string

    @meta.label 'Last Name'
    @ui.form.placeholder 'Doe'
    @ui.type 'text'
    @meta.required 'Last name is required'
    @ui.form.order 2
    lastName: string

    @meta.label 'Age'
    @ui.type 'number'
    @meta.default '25'
    @ui.form.order 3
    @expect.min 18, 'Must be 18 or older'
    age: number

    @meta.label 'Email'
    @ui.type 'text'
    @ui.form.placeholder 'john@example.com'
    @ui.form.order 4
    email?: string.email

    @meta.label 'Password'
    @ui.form.placeholder 'Enter password'
    @ui.type 'password'
    @meta.required 'Password is required'
    @ui.form.order 5
    password: string
}
```

A few things to notice without diving in yet:

- `@meta.label` at the top decorates the **type** itself — it becomes
  the form title.
- `@ui.form.submit.text` sets the submit-button text. The form
  composable also accepts `@ui.form.fn.submit.text` (dynamic) — see
  [Dynamic Fields](/forms/dynamic-fields).
- `@ui.form.order` is sufficient to control field order; missing
  fields fall through in declaration order.
- `?: string.email` makes `email` optional and applies an `email`
  format check via the atscript validator.

## 2. Mount the form

::: vue

`src/views/MyForm.vue` — the consumer side.

```vue
<script setup lang="ts">
import { AsForm, createDefaultTypes, createAsFormDef } from "@atscript/vue-form";
import { BasicForm } from "../forms/BasicForm.as";

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(BasicForm);

function onSubmit(data: unknown) {
  console.log("BasicForm submitted:", data);
}
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" @submit="onSubmit" />
</template>
```

:::

::: react

`src/views/my-form.tsx`:

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { BasicForm } from "../forms/BasicForm.as";

// One map for the whole app, made outside of the components.
const types = createDefaultTypes();

export function MyForm() {
  const { def, formData } = useAsFormDef(BasicForm);
  return (
    <AsForm
      def={def}
      formData={formData}
      types={types}
      onSubmit={(data) => console.log("BasicForm submitted:", data)}
    />
  );
}
```

:::

That is the entire form.

## How the three pieces line up

::: vue

**`createAsFormDef(BasicForm)`** parses the imported type's runtime
metadata into a `FormDef` (the framework-agnostic shape from
`@atscript/ui`) and creates a reactive `formData` container with all
declared defaults already applied — see
[`createAsFormDef`](/api/vue-form#createasformdef-type-context-opts).

:::

::: react

**`useAsFormDef(BasicForm)`** parses the imported type's runtime metadata
into a `FormDef` (the framework-agnostic shape from `@atscript/ui`) and
makes the `formData` container with all declared defaults already applied.
It does so once for the component: both are the same objects at every
render, which the form relies on. See
[`useAsFormDef`](/api/react-form#useasformdef-type-options), and
[What has to stay the same](/guide/react-renders) for the rule behind it.

:::

The returned `formData` is **wrapped**: `{ value: domainData }`. This
wrapping lets `getByPath`/`setByPath` treat the root the same way as
any other path. The callbacks of the form hand you the data without it.

```ts
formData.value ===
  {
    firstName: "",
    lastName: "",
    age: 25, // from @meta.default '25'
    email: undefined, // optional → undefined
    password: "",
  };
```

**`createDefaultTypes()`** returns a fresh map of every built-in field
type (`text`, `number`, `password`, `select`, `object`, `array`, …) to
its default component. Spread it to override one type while
keeping the rest:

```ts
const types = { ...createDefaultTypes(), text: MyDesignSystemInput };
```

See [Field Types](/forms/field-types) for the full map.

**`<AsForm>`** renders it. Its main props:

::: vue

| Prop        | Type                | Why                                                         |
| ----------- | ------------------- | ----------------------------------------------------------- |
| `def`       | `FormDef`           | What to render — produced by `createAsFormDef`.             |
| `types`     | `TAsTypeComponents` | Type-to-component map. Use `createDefaultTypes()` to start. |
| `form-data` | reactive object     | Container `{ value: domainData }`. Recommended — see below. |

If `form-data` is omitted, `useAsForm` falls back to a bare
`ref<{}>` with **no `{ value }` wrapper and no `@meta.default`
values applied**. For anything but the most trivial throwaway form,
always pass `formData = createAsFormDef(MyType).formData` (or a
manually-wrapped `ref({ value: { ... } })`). That keeps the wrapper
invariant intact and ensures declared defaults are in place at first
render.

The full prop surface is in the [`AsForm` reference](/api/vue-form#asform)
(e.g. `errors`, `firstValidation`, `loading`, `hideRootTitle`,
`clientFactory`, `components`).

:::

::: react

| Prop       | Type                | Why                                                         |
| ---------- | ------------------- | ----------------------------------------------------------- |
| `def`      | `FormDef`           | What to render — from `useAsFormDef`.                       |
| `types`    | `TAsTypeComponents` | Type-to-component map. Use `createDefaultTypes()` to start. |
| `formData` | object              | Container `{ value: domainData }`, from `useAsFormDef`.     |

Without `formData` the form starts empty: **no `@meta.default` values are
applied**. Pass the one of `useAsFormDef`.

Any other attribute (`id`, `className`, `data-…`) goes to the `<form>`
element. The full prop surface is in the
[`AsForm` reference](/api/react-form#asform).

:::

## Submit flow

::: vue

`@submit` fires with the **unwrapped domain data** (no `value`
wrapper) once submit-time validation passes. If validation fails,
`@error` fires instead with `{ path, message }[]`.

```vue
<AsForm :def="def" :form-data="formData" :types="types" @submit="onSubmit" @error="onErrors" />
```

```ts
import type { TAsFormError } from "@atscript/vue-form";

function onSubmit(data: BasicForm) {
  // data: { firstName, lastName, age, email?, password }
}

function onErrors(errors: TAsFormError[]) {
  console.warn("validation failed:", errors);
}
```

:::

::: react

`onSubmit` is called with the **unwrapped domain data** (no `value`
wrapper) once submit-time validation passes. If validation fails,
`onError` is called instead, with `{ path, message }[]`. Like every
callback of the form, they are always the ones of the last render: no
`useCallback` is needed.

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { BasicForm } from "../forms/BasicForm.as";

const types = createDefaultTypes();

export function MyForm() {
  const { def, formData } = useAsFormDef(BasicForm);
  return (
    <AsForm
      def={def}
      formData={formData}
      types={types}
      onSubmit={(data) => {
        // data: { firstName, lastName, age, email?, password }
      }}
      onError={(errors) => console.warn("validation failed:", errors)}
    />
  );
}
```

:::

Validation runs through the atscript validator
(`getFormValidator(def)`) so every `@expect.*`, `@meta.required` and
`string.email` constraint baked into the type is enforced
automatically. Add custom rules with `@ui.form.validate`; see
[Validation](/forms/validation).

:::: vue

::: info Where state lives
`<AsForm>` calls [`useAsForm()`](/api/vue-form#useasform-options) under the
hood. It owns the
data container, validator, external-error dismissal, action dispatch
and change-merging logic. You can call `useAsForm()` directly from a
custom form root if you need a non-standard chrome.
:::

::::

:::: react

::: info Where state lives
`<AsForm>` calls [`useAsForm()`](/api/react-form#useasform-options) under the
hood. Call it yourself to act on the form from around it (reset it, submit
it from a toolbar), and hand the form over: `<AsForm form={form} types={types} />`.
With your own markup instead of `<AsForm>`, see
[Your own UI](/forms/own-ui-react).
:::

::::

## Next steps

You now have a form rendering. The next thing you almost certainly
want is more control over what each field looks like and how it
validates — both live on the type, via annotations.

- [Annotations](/forms/annotations) — the authoritative reference.
- [Field Types](/forms/field-types) — the default type map.
- [Validation](/forms/validation) — `@expect.*`, custom rules,
  external errors.
- [The canonical example](/forms/canonical-example) — the same pipeline
  grown into a real edit form: PATCH + `$cas`, version-mismatch
  recovery, server field errors and a custom control, in one
  type-checked component.
