---
outline: deep
---

# Forms

`@atscript/vue-form` and `@atscript/react-form` render forms directly from an annotated `.as`
type. You write the type once — labels, defaults, validation, layout,
field components and submit text all flow from the same source of truth.
No render boilerplate, no field-by-field wiring, no schema duplication
between the form and the API contract that consumes it.

## Mental model

The pipeline is three short steps:

```text
.as type  →  FormDef  →  <AsForm>
 (source)    (parsed)    (rendered)
```

1. **`.as` type.** A normal atscript interface decorated with `@meta.*`,
   `@expect.*`, `@ui.form.*` and optionally `@ui.form.fn.*` (dynamic).
   See [atscript.dev](https://atscript.dev) for the language; see
   [Annotations](/forms/annotations) for everything a form reads.

2. **The form definition.** One call parses the type into a
   framework-agnostic `FormDef` and makes the data of the form, a container
   shaped as `{ value: domainData }`.

3. **`<AsForm>`.** It walks the FormDef and renders each field with a
   component from the `types` map (defaults + your overrides).

::: vue

```vue
<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { BasicForm } from "./BasicForm.as";

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(BasicForm);
const save = (data: BasicForm) => console.log(data);
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" @submit="save" />
</template>
```

:::

::: react

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { BasicForm } from "./BasicForm.as";

const types = createDefaultTypes();

export function MyForm() {
  const { def, formData } = useAsFormDef(BasicForm);
  return (
    <AsForm def={def} formData={formData} types={types} onSubmit={(data) => console.log(data)} />
  );
}
```

:::

## The components

- **Primary**, the ones you write as tags: `AsForm`, `AsField`, `AsIterator`,
  and `AsCollapsible` for sections of a layout of your own.
- **Defaults**, one for each kind of field, which you can replace through the
  `types` and `components` maps: `AsInput`, `AsNumber`, `AsDecimal`,
  `AsSelect`, `AsMultiSelect`, `AsRadio`, `AsCheckbox`, `AsDate`,
  `AsDatetime`, `AsTime`, `AsParagraph`, `AsAction`, `AsObject`, `AsArray`,
  `AsUnion`, `AsTuple`, `AsRef`, and `AsFieldShell`, the frame around them.

::: vue

The primary ones are imported by themselves with `AsResolver()`; the defaults are
always explicit imports from `@atscript/vue-form`.

:::

::: react

Below the components are the hooks they are made of, all of them public:
`useAsForm`, `useAsField` and the rest. With these alone a form has
[no markup but yours](/forms/own-ui-react).

:::

You will spend most of your time with `<AsForm>` and annotations. Replace a
default to change how a kind of field looks, and register a component by name for
one field with a widget of its own: [Customization](/forms/customization).

## Where to go next

- [Hello World](/forms/hello-world) — a full working form in 25 lines.
- [Annotations](/forms/annotations) — the authoritative reference for
  every `@meta.*`, `@expect.*`, `@ui.form.*` and `@ui.form.fn.*` key
  a form reads.
- [Field Types](/forms/field-types) — the default type map and how
  component resolution works.
- [Validation](/forms/validation) — `@expect.*`, custom rules, external
  errors, fresh-field strategies, and
  [optional fields](/forms/validation#optional-fields): plain inputs by
  default, the "Not set" tri-state on request, what an emptied input holds.
- [Arrays](/forms/arrays), [Nested Objects](/forms/nested-objects),
  [Unions](/forms/unions), [Tuples](/forms/tuples) — structured fields.
- [Dynamic Fields](/forms/dynamic-fields) — `@ui.form.fn.*` JS
  expressions (requires `@atscript/ui-fns`).
- [Grid Layout](/forms/grid-layout), [Actions](/forms/actions),
  [References](/forms/references) — layout, submit/server actions, FK
  pickers.
- [Change Tracking](/forms/change-tracking) — opt-in dirty state, a
  changed-fields list, per-field dirty marking on edited inputs, and an
  `@atscript/db` patch for edit flows (`getPatch()` → `table.updateOne()`),
  with `$cas` optimistic concurrency and a 3-way `rebaseOnto()` that folds
  fresh server data back into a form with unsaved edits.

::: vue

- [Customization](/forms/customization),
  [Custom Components](/forms/custom-components),
  [Your Own UI](/forms/own-ui),
  [Locale](/forms/locale) — make it yours.

:::

::: react

- [Customization](/forms/customization),
  [Custom Components](/forms/custom-components-react),
  [Your Own UI](/forms/own-ui-react),
  [Locale](/forms/locale) — make it yours.

:::

- [Collapsible Sections](/forms/collapsible-sections) — wrap a custom
  component in `AsObject`'s section chrome with your own header actions, and
  full-bleed section dividers to a padded card's edges (`--as-inset`).
- [Aooth Components](/forms/aooth-components) — pre-built field
  components for consent collection, password rules, QR-code enrolment,
  one-shot copy values and SSO/social-login provider picking.

::: tip A server to try it with
Forms that load and save a row need one. [A server for tables and forms](/guide/server) is a
complete small one: type, database, controller, start.
:::

::: tip Related ecosystem docs
The `.as` language, `asc` CLI, `@meta.*`, `@expect.*` and validators
live in the [atscript core docs](https://atscript.dev). The `@db.*`
annotations (FK, currency, units, precision) are covered in the
[atscript-db docs](https://db.atscript.dev). A form reads several
of them too — see [References](/forms/references) and
[Annotations](/forms/annotations#db-annotations-cross-cutting).
:::
