---
outline: deep
---

# Ecosystem Map

atscript-ui sits inside a three-site family. They share one source-of-truth (the `.as` file) and split responsibility by layer: language at the bottom, database in the middle, UI on top.

## The three sibling sites

| Site                                           | What it covers                                                                                                                                                                 |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [**atscript.dev**](https://atscript.dev)       | The `.as` language: `@meta.*`, `@expect.*`, primitives, `asc` codegen, `unplugin-atscript`, the `Validator`, JSON Schema export, VSCode LSP, plugin authoring.                 |
| [**db.atscript.dev**](https://db.atscript.dev) | The DB layer: `@db.*` annotations, adapters (sqlite / postgres / mysql / mongo), `DbSpace`, `BaseDbAdapter`, schema sync, relations, queries, `moost-db` REST, browser Client. |
| **ui.atscript.dev** (this site)                | The UI layer: forms, tables, workflows, styling. The `@ui.*` and `@wf.*` annotation families. Components for Vue 3 and React 19 on a framework-agnostic core.                  |

The boundary is clean — atscript doesn't know about HTTP, atscript-db doesn't know about your UI framework, atscript-ui doesn't know about your SQL dialect. A `.as` file flows through all three.

::: tip Built on top: Atscript OData
[**Atscript OData**](https://odata.atscript.dev) — typed OData v2/v4 apps: models from `$metadata`, Vue tables, forms and value helps.
:::

::: tip Built on top: Aooth
[**Aooth**](https://aooth.moost.org) — auth + RBAC for the Moost / atscript ecosystem — ships login, password-recovery, and invite workflows whose `.as` form models are rendered client-side by `<AsWfForm>`. A working example of the four-layer story: `.as` → DB → server workflow → rendered UI.
:::

## Package dependency graph

::: vue

```
@atscript/ui                ← framework-agnostic core: FormDef, TableDef,
  │                          annotation keys, FieldResolver, validators
  │
  ├─ @atscript/ui-fns       ← opt-in: dynamic @ui.form.fn.* computed props
  │                          (uses new Function)
  │
  ├─ @atscript/ui-table     ← framework-agnostic: filter model,
  │                          filter→Uniquery, presets
  │
  ├─ @atscript/ui-core      ← reactive state and behaviour the vue-* pkgs
  │                          share (installed with them)
  │
  ├─ @atscript/ui-styles    ← shared UnoCSS preset + as-* shortcuts +
  │                          icons + AsResolver (consumed by every vue-* pkg)
  │
  ├─ @atscript/vue-form     ← Vue 3 form components + composables
  │
  ├─ @atscript/vue-table    ← Vue 3 table components + composables
  │                          (depends on ui-table)
  │
  ├─ @atscript/vue-wf       ← Vue 3 workflow form: HTTP round-trip loop
  │                          driven by atscript metadata
  │
  ├─ @atscript/vue-aooth    ← Aooth-flavoured custom field components
  │                          (consent + password rules)
  │
  ├─ @atscript/moost-wf     ← Moost server-side workflow:
  │                          decorators, interceptors, AsWfStore
  │
  └─ @atscript/moost-ui-presets ← Moost controller + atscript schema
                              for table-preset persistence
```

:::

::: react

```
@atscript/ui                ← framework-agnostic core: FormDef, TableDef,
  │                          annotation keys, FieldResolver, validators
  │
  ├─ @atscript/ui-fns       ← opt-in: dynamic @ui.form.fn.* computed props
  │                          (uses new Function)
  │
  ├─ @atscript/ui-table     ← framework-agnostic: filter model,
  │                          filter→Uniquery, presets
  │
  ├─ @atscript/ui-core      ← reactive state and behaviour the react-* pkgs
  │                          share (installed with them)
  │
  ├─ @atscript/ui-styles    ← shared UnoCSS preset + as-* shortcuts +
  │                          icons (consumed by every react-* pkg)
  │
  ├─ @atscript/react-form   ← React 19 form components + hooks
  │
  ├─ @atscript/react-table  ← React 19 table components + hooks
  │                          (depends on ui-table)
  │
  ├─ @atscript/react-wf     ← React 19 workflow form: HTTP round-trip loop
  │                          driven by atscript metadata
  │
  ├─ @atscript/react-aooth  ← Aooth-flavoured fields: consents, password
  │                          rules, QR code, SSO buttons
  │
  ├─ @atscript/moost-wf     ← Moost server-side workflow:
  │                          decorators, interceptors, AsWfStore
  │
  └─ @atscript/moost-ui-presets ← Moost controller + atscript schema
                              for table-preset persistence
```

:::

External deps each package leans on:

- `moost-wf` and `moost-ui-presets` depend on [Moost](https://moost.org/) and live alongside any server adapter you already use.

::: vue

- All client packages depend on Vue 3 and consume `@atscript/ui-styles`.
- `vue-wf` and `vue-table` also consume `@atscript/vue-form` (the form is how steps and value-help dialogs render).
- `vue-aooth` consumes `@atscript/vue-form` (its components implement `TAsComponentProps`) and `@atscript/ui-fns` (for evaluating policy rule strings via `compileFieldFn`).
- `vue-table`'s URL data path expects a [`moost-db`](https://db.atscript.dev/http/) compatible endpoint. Any `(query, page, size) => { data, count }` function works as an alternative — see [Tables: Query function](/tables/query-function).

:::

::: react

- All client packages need React 19 and consume `@atscript/ui-styles`. The package `vue` comes with them, for its reactivity: [Pick your packages](./installation-react#pick-your-packages).
- `react-table`, `react-wf` and `react-aooth` also consume `@atscript/react-form`: a workflow step, the form of a table action and the texts are the same as in your forms.
- `react-table`'s URL data path expects a [`moost-db`](https://db.atscript.dev/http/) compatible endpoint. A `queryFn` of yours, or rows you have already, work as well — see [Tables: Query function](/tables/query-function).

:::

## When to use which package

::: vue

| I want…                                                  | Install                                                                                                                                                                |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Just forms (no tables, no workflows)                     | `@atscript/ui` `@atscript/ui-styles` `@atscript/vue-form`                                                                                                              |
| Forms + tables                                           | + `@atscript/ui-table` `@atscript/vue-table`                                                                                                                           |
| Forms + tables + HTTP workflows                          | + `@atscript/vue-wf` (client), `@atscript/moost-wf` (server)                                                                                                           |
| Aooth consent + password-policy UI in those forms        | + `@atscript/vue-aooth`                                                                                                                                                |
| Server-side preset persistence (saved-views per user)    | + `@atscript/moost-ui-presets`                                                                                                                                         |
| Dynamic, schema-defined computed props (`@ui.form.fn.*`) | + `@atscript/ui-fns` (and call `installDynamicResolver()`)                                                                                                             |
| My own framework binding (Solid / Svelte)                | Port from `@atscript/ui` + `@atscript/ui-table`. Re-use `@atscript/ui-styles`' pre-built CSS (`@atscript/ui-styles/css/all`) or the UnoCSS preset.                     |
| To author a new annotation namespace                     | Read the plugin guide on [atscript.dev](https://atscript.dev). atscript-ui's plugins (`@atscript/ui/plugin`, `@atscript/ui-fns/plugin`) are reference implementations. |

:::

::: react

| I want…                                                  | Install                                                                                 |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Forms                                                    | `@atscript/ui` `@atscript/ui-styles` `@atscript/react-form`                             |
| Forms + tables                                           | + `@atscript/react-table`                                                               |
| Forms + HTTP workflows                                   | + `@atscript/react-wf` (client), `@atscript/moost-wf` (server)                          |
| Aooth consent + password-policy UI in those forms        | + `@atscript/react-aooth`                                                               |
| Dynamic, schema-defined computed props (`@ui.form.fn.*`) | + `@atscript/ui-fns` (and call `installDynamicResolver()`)                              |
| Saved views of a table, for each user                    | + `@atscript/moost-ui-presets` (server)                                                 |
| My own markup and components                             | The hooks of the packages: [forms](/forms/own-ui-react), [tables](/tables/own-ui-react) |

:::

`@atscript/ui` and `@atscript/ui-table` are plain TypeScript without a framework: the form and table definitions built from `.as` metadata, validation, value help, filters and preset snapshots. The `vue-*` and `react-*` packages add the components and the live state of a form, a table or a workflow. A binding of your own for another framework can use the definitions, the validation and the pre-built CSS as they are; it brings its own state and components.

## Glossary

A one-line definition of every term that recurs in the docs. Click through for the full API.

- **FormDef** — the materialised form descriptor (`def`) made from a type. Fields, validators, layout, submit action, all resolved from `.as` metadata. [API](/api/ui).
- **TableDef** — the materialised table descriptor `<AsTableRoot>` builds. Columns, filterable fields, sortable fields, default sort, value-help wiring. [API](/api/ui).
- **FieldResolver** — the indirection layer between annotations and rendered components. Reads `@ui.*` from the `.as` runtime descriptor; `ui-fns` swaps in a dynamic version that also evaluates `@ui.form.fn.*`. [API](/api/ui).
- **FilterCondition** — a single condition of a filter (`{ type, value }`). Changed by filter chips / dialogs. [API](/api/ui-table).
- **FieldFilters** — the applied conditions by field, `{ status: [{ type, value }] }`. Independent of which filter inputs are shown (`filterFields`). [API](/api/ui-table).
- **PresetSnapshot** — the `{ columns, filters, filterOps, sorters, itemsPerPage }` users save as a "saved view". Persisted by `moost-ui-presets`. [API](/api/ui-table).
- **TFnScope** — what a `@ui.form.fn.*` function string reads: `v`, `data`, `context`, `entry` and `t`. [API](/api/ui-fns).
- **AsWfStore** — server-side workflow state container. Tracks current step, persisted form data, context, outlets. [API](/api/moost-wf).
- **`@WfInput()`** / **`useAtscriptWf(Form)`** — how a workflow step reads the data of its form. The type they name is what `<AsWfForm>` renders. [API](/api/moost-wf).
- **AsResolver** — the `unplugin-vue-components` resolver that auto-imports the components you write as tags in Vue templates. Shipped from `@atscript/ui-styles/vite`. [API](/api/ui-styles).
- **`asPresetVunor`** — the UnoCSS preset that wires up the vunor shortcuts engine + the `as-*` shortcut tree + the baked icon set. [Styling](/styling/).
- **Uniquery** — the URL-encoded query format `moost-db` understands. `<AsTableRoot>` serialises filter/sort/page state into it. [db.atscript.dev](https://db.atscript.dev).

## What's next

- [Quick Start](./quick-start) — wire up Vite and render your first form + table.
- [The `.as` file](./the-as-file) — the five annotation families.
- [Forms](/forms/) — components and patterns.
- [Tables](/tables/) — query, filter, sort, presets.
- [Workflows](/workflows/) — multi-step HTTP forms.
