---
name: atscript-ui
description: >-
  Atscript UI: logic of forms, tables and workflow pages from `.as` types, for
  Vue 3 and React 19, with our look, your own design or headless. Start here to install or configure `@atscript/vue-*` /
  `@atscript/react-*` (Vite, Next.js, `atscript.config`, TypeScript,
  `installDynamicResolver`), to look up an annotation (`@ui.form.*`,
  `@ui.form.fn.*`, `@ui.table.*`, `@ui.dict.*`, `@ui.valueHelp*`, `@ui.nav.*`,
  `@ui.type`, `@db.amount.minor`), for a small server behind a table and a form, translations
  (`provideAsLocale`, `AsLocaleProvider`, `AS_UI_MESSAGES`, `$i18n`), bundle
  size (`excludeComponents`), the functions of `@atscript/ui`
  (`createFormDef`, `getFormValidator`, `createTableDef`, `buildModelRoutes`,
  `setDefaultClientFactory`, `setMetaCacheIdentity`), and to choose between the
  skills for forms, tables, wf and styles. Out of scope: `.as` syntax,
  `@meta.*`, `@expect.*`, `asc` (use `atscript`); `@db.*`, DbSpace, moost-db
  controllers, `Client` (use `atscript-db`).
---

# atscript-ui

A type in an `.as` file becomes a form, a table or a workflow page. Components have the same names, props and `as-*` classes in Vue and React.

**Atscript UI is logic first; the look is yours.** Fields, labels, checks, errors, options, unsaved changes, queries, filters, sorting, pages, selection, actions, saved views and totals come from your types, and live in public composables, hooks and state. The components that ship with it are one look on top of them. Keep them, replace one field or cell, or write all the markup yourself: the logic stays the same. A design of your own, or a phone layout, is no reason to write forms and lists by hand.

Before you write a label, a check, a list of choices or a format by hand, look whether the model says it or could say it. What belongs into the `.as` file and what does not: https://atscript.dev/packages/typescript/idea.

| The user wants                               | Take                                                                                                                                                                                |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| other colors, another look of one part       | skill `atscript-ui-styles`                                                                                                                                                          |
| own component for a field or a cell          | [customization.md](../atscript-ui-forms/references/customization.md) of forms, [cells.md](../atscript-ui-tables/references/cells.md) of tables                                      |
| rows as cards, a list, an own `<table>`      | `<AsTableRoot>` with your markup inside: [own-ui.md](../atscript-ui-tables/references/own-ui.md) of tables                                                                          |
| a form in an own layout, one question a page | `useAsForm()` + `<AsField>`: [own-ui.md](../atscript-ui-forms/references/own-ui.md) of forms                                                                                        |
| no element of ours, an own design system     | `useAsField()`, `useAsArray()` … alone: [vue-own-ui.md](../atscript-ui-forms/references/vue-own-ui.md), [react-own-ui.md](../atscript-ui-forms/references/react-own-ui.md) of forms |

## Vue or React

The app's own `package.json` decides. `vue` in the lockfile of a React app comes with `@atscript/react-form` and says nothing.

- `@atscript/react-*` or `react`: read [react.md](references/react.md) before any code, then the `react.md` of the skill for the task.
- `@atscript/vue-*` or `vue`: skip every `react*.md`.

## Smallest form

Set-up of packages, compiler and Vite: [getting-started.md](references/getting-started.md).

```atscript
// src/order.as
@meta.label 'New order'
@ui.form.submit.text 'Save'
export interface Order {
    @meta.label 'Due'
    @meta.required 'When is it due?'
    due: string.date

    @meta.label 'Pieces'
    @expect.min 1, 'At least one'
    pieces: number.int

    @meta.label 'Note'
    @ui.type 'textarea'
    note?: string
}
```

Vue:

```vue
<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { Order } from "./order.as";

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Order);
const save = (order: Order) => console.log(order); // runs only with valid data
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" @submit="save" />
</template>
```

React:

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { Order } from "./order.as";

const types = createDefaultTypes(); // outside of the component

export function OrderForm({ save }: { save: (order: Order) => void }) {
  const { def, formData } = useAsFormDef(Order);
  return <AsForm def={def} formData={formData} types={types} onSubmit={(order) => save(order)} />;
}
```

A table needs no type in the browser, only the address of its data: `<AsTableRoot url="/api/orders"><AsTable /></AsTableRoot>`.

## Rules for every task

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                          |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Run `npx asc` after each change of an `.as` file** and before `tsc` / `vue-tsc`. It writes the types; the bundler plugin compiles the code.                                                                                                                                                                                                                                 |
| 2   | **An annotation needs its plugin** in `atscript.config`: `@ui.*`, `@ui.form.fn.*`, `@db.*` and `@wf.*` each have one. `ts()` always stays first: without it `asc` writes nothing and exits with 0.                                                                                                                                                                            |
| 3   | **`@ui.form.fn.*`, `@ui.table.fn.*` and `@ui.form.validate` do nothing, without a message, until `installDynamicResolver()`** of `@atscript/ui-fns` has run, once, before the first form or table, and in the server entry too when pages render there. They become code with `new Function`: only types you trust, never text of a user; a strict CSP needs `'unsafe-eval'`. |
| 4   | **`@ui.type`, `@ui.form.type` and `@ui.table.type` take only built-in names.** A component of your own goes by a name through `@ui.form.component` / `@ui.table.component` and the `components` map.                                                                                                                                                                          |
| 5   | **`formData` is a container**: the record is `formData.value`. Submit callbacks get the record itself.                                                                                                                                                                                                                                                                        |
| 6   | **An empty number, `decimal`, `long`, date or reference is `undefined`**, also where the type says it is required. Write `data.pieces ?? 0`. Want a `0` at the start: `@meta.default '0'`.                                                                                                                                                                                    |
| 7   | **`decimal` and `long` are strings.** Never store the result of `Number()`; `@expect.min` / `max` are for `number` only. An amount with `@db.amount.minor` is in cents everywhere in code: `1999`, `@expect.min 100` is one euro.                                                                                                                                             |
| 8   | **The browser protects nothing.** Hidden, disabled, read-only and computed fields, conditions of pickers and `@ui.form.validate` can all be passed by. The server checks the type again and repeats every rule that lives in `@ui.form.validate`.                                                                                                                             |
| 9   | **A form for a stored record** is made with `mode: "edit"`; else emptied fields stay as they were. With `@db.column.version` in the type, a save sends the loaded version and a second user gets a conflict.                                                                                                                                                                  |
| 10  | **A table or a workflow belongs to one address.** For another `url`, `name` or record, give the component another `key`.                                                                                                                                                                                                                                                      |
| 11  | **Call `setMetaCacheIdentity(userAndRole)` after each sign-in and sign-out** (`null` when signed out), else the next user sees columns and actions of the one before: [core-functions.md](references/core-functions.md#requests).                                                                                                                                             |
| 12  | Never import `@atscript/ui-core`, or `/internal` and `/reactivity` of a package: they are not for apps. Messages of the packages for developers start with `[atscript-ui]`.                                                                                                                                                                                                   |

## Task → file

| Task                                                                                                   | Read                                                                         |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Install, configure, "No component for type", types not found                                           | [getting-started.md](references/getting-started.md)                          |
| React rendering rules, Next.js                                                                         | [react.md](references/react.md)                                              |
| No backend yet: a database table behind `/api/orders`, with controller and start                       | [server.md](references/server.md)                                            |
| Which annotation does X, what does it take                                                             | [annotations.md](references/annotations.md)                                  |
| Routes and a menu made from the models                                                                 | [annotations.md](references/annotations.md#uinav-model-level-navigation)     |
| Another language, translated labels, `Accept-Language`, hand-over after a server render                | [i18n.md](references/i18n.md)                                                |
| Less JavaScript or CSS                                                                                 | [bundle-optimization.md](references/bundle-optimization.md)                  |
| Tokens or headers for requests, sign-out, validation or patches without a component, formatting values | [core-functions.md](references/core-functions.md)                            |
| A form: fields, validation, errors, pickers, change tracking, own components                           | [atscript-ui-forms](../atscript-ui-forms/SKILL.md)                           |
| Load a record, edit, save, conflict                                                                    | [canonical-example.md](../atscript-ui-forms/references/canonical-example.md) |
| A table: filters, cells, actions, saved views, export, totals per group, numbers and charts            | [atscript-ui-tables](../atscript-ui-tables/SKILL.md)                         |
| Edit a row of a table in a form                                                                        | [edit-form-occ.md](../atscript-ui-tables/references/edit-form-occ.md)        |
| Forms of several steps led by a server                                                                 | [atscript-ui-wf](../atscript-ui-wf/SKILL.md)                                 |
| Colors, icons, dark mode, one detail of the look                                                       | [atscript-ui-styles](../atscript-ui-styles/SKILL.md)                         |
| Sign-in, passkeys, consent, password rules, QR code fields                                             | [aooth-components.md](../atscript-ui-forms/references/aooth-components.md)   |

"An editable orders table with an edit form" = getting-started, server (if there is none), then the two rows on forms and tables with the edit page.

Missing a skill? `npx skills add moostjs/atscript-ui` has all five; `moostjs/atscript` and `moostjs/atscript-db` have the language and the database. Docs: https://ui.atscript.dev, as text https://ui.atscript.dev/llms.txt.
