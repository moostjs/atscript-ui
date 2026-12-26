---
name: atscript-ui-forms
description: >-
  Forms from `.as` types with `@atscript/vue-form` (Vue) or
  `@atscript/react-form` (React). Use for `<AsForm>`, `<AsField>`,
  `<AsIterator>`, `<AsFormRoot>`, `useAsForm`, `useAsFormDef`,
  `createAsFormDef`; validation (`@meta.required`, `@expect.*`,
  `@ui.form.validate`), errors of a server, optional fields and "Not set",
  selects, tags, amounts, lists, objects, unions, tuples, related rows
  (`@db.rel.*`), dependent fields (`@ui.form.fn.*`), form actions; foreign keys
  and pickers (`@db.rel.FK`, `@ui.valueHelp`, `AsRef`, `AsRefPicker`); edit
  pages: `trackChanges`, `getPatch`, `$cas`, `rebase`; own design, design system,
  phone layout, one question at a time; own inputs, sections, tabs (`types`,
  `components`, `AsFieldShell`, `useAsField`, `AsFieldScope`, `useAsArray`,
  `useAsUnion`); sign-in fields and passkeys (`vue-aooth`, `react-aooth`, `AsPasskey`). Not here: set-up,
  all annotations (`atscript-ui`), tables (`atscript-ui-tables`), forms led by a
  server (`atscript-ui-wf`), colors and classes (`atscript-ui-styles`).
---

# atscript-ui-forms

`<AsForm>` renders a whole form from a type: inputs, sections, lists, rules, messages, submit button. You write annotations, and replace a part only where you need another one.

**The form is logic first; the look is yours.** Fields, labels, checks, errors, options and unsaved changes come from the type, and live in public composables and hooks. `<AsForm>` is one look on top of them. Keep it, replace one field, or write all the markup yourself: the logic stays the same. A design of your own, or a phone layout, is no reason to write a form by hand. Own layout, one question at a time, only your markup: [own-ui.md](references/own-ui.md).

The app's `package.json` decides: `@atscript/react-*` or `react` → read [react.md](references/react.md) too; `@atscript/vue-*` or `vue` → skip every `react*.md`. Packages, compiler, Vite: [getting-started.md](../atscript-ui/references/getting-started.md) of `atscript-ui`. Every annotation: [annotations.md](../atscript-ui/references/annotations.md) there.

## Smallest form

```atscript
// src/order.as
@meta.label 'New order'
@ui.form.submit.text 'Place the order'
export interface Order {
    @meta.label 'Due'
    @meta.required 'When is it due?'
    due: string.day

    @meta.label 'Pieces'
    @expect.min 1, 'At least one'
    @meta.default '1'
    pieces: number.int

    @meta.label 'Note'
    @ui.type 'textarea'
    note?: string
}
```

Vue:

```vue
<!-- src/OrderForm.vue -->
<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { Order } from "./order.as";

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Order);
const save = (order: Order) => console.log(order); // valid data only
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" @submit="save" />
</template>
```

React:

```tsx
// src/order-form.tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { Order } from "./order.as";

const types = createDefaultTypes(); // outside of the component

export function OrderForm({ save }: { save: (order: Order) => void }) {
  const { def, formData } = useAsFormDef(Order);
  return <AsForm def={def} formData={formData} types={types} onSubmit={save} />;
}
```

## Rules

| #   | Rule                                                                                                                                                                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **`formData` is a container**: the record is `formData.value`. Submit, action and change callbacks get the record itself. Always pass it: without it the values of `@meta.default` are missing.                                                                                                                                 |
| 2   | **A required number, decimal, date or reference is missing in the data until the user fills it**, though its TypeScript type says otherwise. `@meta.default '0'` where a zero is right. A default that breaks a rule of the field (`'0'` with `@expect.min 1`) is not taken.                                                    |
| 3   | **A form for a stored record needs `mode: "edit"`**, else an emptied optional field keeps its old value in the database. Each record gets its own form: `key` = its id.                                                                                                                                                         |
| 4   | **Never send a whole stored record back.** Track changes and send `getPatch()`; with `@db.column.version` in the type a second user gets a conflict. After the save `rebase(copy from before the request)`, then `rebaseOnto(the row read again)`, in this order. Copy [canonical-example.md](references/canonical-example.md). |
| 5   | **Set `loading` while a new record is saved**, else a second Enter makes a second one.                                                                                                                                                                                                                                          |
| 6   | **Hidden and read-only fields are still checked and sent.** A hidden empty field with `@meta.required` blocks every submit: put the condition into the rule ([validation.md](references/validation.md#hidden-fields)).                                                                                                          |
| 7   | **The browser protects nothing.** The server repeats each `@ui.form.validate`, computes totals again, checks picked ids and consents.                                                                                                                                                                                           |
| 8   | **`@ui.form.fn.*` and `@ui.form.validate` do nothing, without a message, before `installDynamicResolver()`** ([dynamic-fields.md](references/dynamic-fields.md)).                                                                                                                                                               |
| 9   | **`@ui.form.type` takes only built-in names.** An input of your own: `@ui.form.component 'stars'` and `components={ stars: … }`; for all fields of a kind an entry in `types`.                                                                                                                                                  |
| 10  | **Write `note?: string`, not `string \| null`**: the second is a union with "Add …". The same for references.                                                                                                                                                                                                                   |
| 11  | **`@meta.required` is for texts and booleans only**, `@expect.min` / `max` for `number` only. Message of an empty number, date or reference: `@expect.message`. A required plain text accepts `""` without `@meta.required`.                                                                                                    |
| 12  | **A reference needs `@db.http.path` on the other type**, else it is a plain input, without a message.                                                                                                                                                                                                                           |
| 13  | **A component of your own** writes `emptiedValue` when emptied, calls `onBlur`, locks itself when `disabled` or `readonly`, and writes a new list, never into the old one.                                                                                                                                                      |
| 14  | **A type from `/meta`**: `createFormDef(deserializeServedType(meta.type), { mode, metaFields: meta.fields })`. Without `metaFields` the form sends fields that this user may not write. Only from a server you trust: it can bring functions.                                                                                   |

## Task → file

| Task                                                                                                             | Read                                                                                     |
| ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Props, events, slots, start values, submit / reset from code, two forms, busy form, buttons and actions          | [forms.md](references/forms.md)                                                          |
| Which input for which type; select, radio, multi-select, tags; money, cents, units, digits; columns side by side | [fields.md](references/fields.md)                                                        |
| Optional fields, what an emptied input stores, defaults of the database, the star, read-only                     | [optional-fields.md](references/optional-fields.md)                                      |
| Rules, messages, when they show; errors of the server at their fields                                            | [validation.md](references/validation.md)                                                |
| Sections, lists, one of several shapes, tuples, rows of a related table                                          | [structural-fields.md](references/structural-fields.md)                                  |
| Show, lock or compute a field from others; dependent options; values of the page in a function                   | [dynamic-fields.md](references/dynamic-fields.md)                                        |
| Pick a customer; list that depends on another field; a pick fills fields; dialog with a table; tokens            | [pickers.md](references/pickers.md)                                                      |
| **An edit page**: load, save, conflict, server errors, whole component                                           | [canonical-example.md](references/canonical-example.md)                                  |
| **Unfinished work, drafts, "go on later"**, autosave, a question before leaving the page                         | [form-change-tracking.md](references/form-change-tracking.md#keep-unfinished-work)       |
| Dirty state, undo, what a patch holds, conflicts in detail, marks at changed fields                              | [form-change-tracking.md](references/form-change-tracking.md)                            |
| Own input for a field, own number / date / picker input, value outside of the type                               | [customization.md](references/customization.md)                                          |
| Own markup for an object, tabs, a list, its rows, a union, a tuple; a section with buttons in its header         | [container-components.md](references/container-components.md)                            |
| Each field in a place of your choice, a dialog of your own                                                       | [own-ui.md](references/own-ui.md)                                                        |
| A form without one component of ours: composables or hooks only                                                  | [vue-own-ui.md](references/vue-own-ui.md), [react-own-ui.md](references/react-own-ui.md) |
| Names in React, a query library                                                                                  | [react.md](references/react.md)                                                          |
| Consents, password rules, QR code, copy button, recovery codes, "Continue with Google", passkeys                 | [aooth-components.md](references/aooth-components.md)                                    |
| Edit a row next to its table                                                                                     | [edit-form-occ.md](../atscript-ui-tables/references/edit-form-occ.md)                    |
| Validate or make a patch without a component                                                                     | [core-functions.md](../atscript-ui/references/core-functions.md)                         |

Docs: https://ui.atscript.dev/forms/. The backend: [server.md](../atscript-ui/references/server.md) and the skill `atscript-db`.
