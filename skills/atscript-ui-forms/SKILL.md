---
name: atscript-ui-forms
description: >-
  Render forms from `.as` types with `@atscript/vue-form` (Vue) or
  `@atscript/react-form` (React). Use with `<AsForm>`, `<AsField>`,
  `<AsIterator>`, `<AsFormRoot>`; for `.as` types with `@ui.form.*` /
  `@ui.form.fn.*`; for validation (`@meta.required`, `@expect.*`,
  `@ui.form.validate`); optional fields ("Not set", emptied inputs); arrays,
  nested objects, unions, tuples; form actions (`@ui.form.action`) or FK
  value-help (`@db.rel.FK` → `AsRef`); change tracking — dirty state, a db
  patch, a 3-way rebase onto fresh server data (`track-changes`,
  `useAsFormPatch`, `getPatch`, `$cas`, `rebaseOnto`); to override defaults
  (`types` / `components`); custom fields (`TAsComponentProps`, `AsFieldShell`,
  `useAsCustomField`, `vue-aooth` / `react-aooth`); or `useAsForm` /
  `useAsFormDef` / `useAsFormState` / `useAsField` / `useAsArray` /
  `useAsUnion`. Out of scope: tables (`atscript-ui-tables`), HTTP workflow forms
  (`atscript-ui-wf`), styling (`atscript-ui-styles`), `createFormDef`
  (`atscript-ui`).
---

# atscript-ui-forms

## Vue or React

The app's own `package.json` decides (`vue` in the lockfile of a React app comes with `@atscript/react-form` and says nothing):

- `@atscript/react-*` or `react` → **React**: read [references/react.md](references/react.md) (forms, edit page, field components) and, for own markup, [references/react-own-ui.md](references/react-own-ui.md). Of this file the invariants hold, except 5 and the `<AsForm>` syntax; skip Install, Quick start, Key imports and Customization.
- `@atscript/vue-*` or `vue` → **Vue**: go on here; skip `react*.md`.

## Install

```bash
npx skills add moostjs/atscript-ui      # installs all atscript-ui skills (this one + general + tables + wf + styles)
npx skills add moostjs/atscript         # sibling — .as language
```

```bash
pnpm add @atscript/core @atscript/typescript @atscript/ui @atscript/vue-form @atscript/db-client vue
pnpm add @atscript/ui-fns                       # opt-in: dynamic @ui.form.fn.* + @ui.form.validate
pnpm add @atscript/ui-styles vunor unocss       # styling
pnpm add unplugin-vue-components                # for AsResolver()
```

## Quick start

```atscript
// src/contact.as
@meta.label 'Contact'
@ui.form.submit.text 'Send'
export interface Contact {
    @meta.label 'Name'
    @meta.required 'Name is required'
    @ui.form.placeholder 'Jane Doe'
    name: string

    @meta.label 'Email'
    @meta.required 'Email is required'
    @ui.form.placeholder 'jane@example.com'
    email: string.email

    @meta.label 'Message'
    @ui.form.type 'textarea'
    @expect.maxLength 500, 'Keep it under 500 characters'
    message: string
}
```

```vue
<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { Contact } from "./contact.as";

const { def, formData } = createAsFormDef(Contact);
const types = createDefaultTypes();

function onSubmit(data: Contact) {
  // formData was { value: <Contact> } — vue-form unwrapped before emitting
  console.log(data);
}
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" @submit="onSubmit" />
</template>
```

`AsResolver()` from `@atscript/ui-styles/vite` auto-imports `AsForm`, `AsField`, `AsIterator`, `AsCollapsible`
in templates — no manual import needed if `unplugin-vue-components` is wired.

## Invariants

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **`@ui.form.type` is for built-in renderer ids only.** Built-ins: `text`, `password`, `textarea`, `number`, `decimal`, `select`, `radio`, `checkbox`, `multiselect`, `tags`, `paragraph`, `action`, `date`, `datetime`, `time`, plus structural `object`/`array`/`union`/`tuple`/`ref`. For custom renderers use `@ui.form.component` + the `:components` prop map. `multiselect` auto-dispatches on `(literal \| union)[]` and on primitive-item arrays carrying `@ui.form.options` / `@ui.form.fn.options`; value model is `T[]`. `tags` = free entry (typed values → chips; Enter/`,` adds, Backspace removes, dedupe only with `@expect.array.uniqueItems`); the × of a chip (`multiselect` too) is no Tab stop: from the keyboard Enter in the list takes an option back; a `multiselect` with no options to pick from renders as `tags` too. `tags` on a non-array field is a compile error.                                                                                                                                                                                                                                                                                          |
| 2   | **`@ui.form.fn.*` and `@ui.form.validate` require `installDynamicResolver()` from `@atscript/ui-fns`.** Call once at app startup before mounting any `<AsForm>` — in SSR apps from BOTH the client and the server entry, so the server HTML matches the hydrated markup ([dynamic-fields.md](references/dynamic-fields.md)). Without it, dynamic annotations silently evaluate to `undefined` and custom validators do nothing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 3   | **Form data is wrapped: `{ value: domainData }`.** Pass it as `:form-data` or omit and let `createAsFormDef` produce one. Path helpers and composables unwrap automatically. When you supply a `submitValidator`, it receives the _unwrapped_ domain data.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 4   | **Component resolution precedence**: `@ui.form.component` (name → `:components[name]`; a missing name falls through with a dev warning once per name) → `@ui.form.type` / `@ui.type` (name → `:types[customType]`) → structural `field.type` (`:types[type]`) — `resolveComponent` (`@atscript/ui`), also for union variants and table cells. Custom components belong in `:components`; the `:types` map is reserved for built-ins.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 5   | **Empty slots do NOT suppress fallback.** `<template #form.submit />` still renders the default Submit button. Use the explicit boolean prop (e.g. `hide-submit`) instead.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 6   | **Fresh fields suppress live validation until edit or submit.** Items newly added via `<AsArray>` skip the field validator on first render to avoid surprise "required" errors on freshly-rendered slots.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 7   | **External errors are keyed by absolute dotted path.** Pass `:errors="{ 'address.street': 'msg', '__form': 'top-level' }"`. The `__form` key is reserved for form-wide banners.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 8   | **Union variant switching replaces the data.** The new variant gets what the user had there before, else its type's defaults; nothing is carried over from the old one. Earlier variants are kept while the field is mounted; to keep them longer, store them yourself.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 9   | **`AsAction` is a phantom field.** It renders a button that emits `action` from `<AsForm>` with `(name: string, data: TFormData)`. The phantom field carries `@ui.form.action 'id', 'label'` and no real data slot.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 10  | **`@ui.form.action` on a regular input renders an inline link.** On a non-phantom input it appears as a link-styled button in the field footer and emits the same `action` event; in `<AsWfForm>` it resolves via `@WfAction()`. See [actions-refs.md](references/actions-refs.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 11  | **`@ui.form.pushDown` renders a field below the submit button** in its own grid (same 12-col layout; `@ui.form.order` / `@ui.form.grid.*` apply). The default `AsAction` also reads `@ui.form.attr 'text'` (prefix before the link) and `'align'` (`left`/`center`/`right`, default `left`) — phantom `ui.action` fields only. All three carry into `<AsWfForm>` unchanged. See [actions-refs.md](references/actions-refs.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 12  | **Navigation fields (`@db.rel.from` / `.to` / `.via` / `.store`) are NOT form fields by default** — the form, its validator, the `submit` data and the patch skip them at any depth (`omitSkippedNavFields(def, data)` for hand-built payloads); edit the FK instead. Any `@ui.form.*` on the nav prop (even `@ui.form.order`) opts it in — an opted-in nav object is a section, and its changes are NESTED WRITES to the related table. Recursive types (tree `children: Node[]`, mutual refs, a union holding itself) are safe at any depth — nested defs repeat; a recursive object renders as a section where it closes the loop.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 12a | **Type of "a form schema" = `TAtscriptAnnotatedType` from `@atscript/typescript/utils`** (a peer dep of `@atscript/vue-form`, so the app has it; `@atscript/vue-form` does not re-export it). `FormDef` / `CreateFormDefOptions` come from `@atscript/ui` (a direct dependency of the app per the install guide). Don't spell it `Parameters<typeof createAsFormDef>[0]`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 13  | **Edit forms: `createAsFormDef(type, context?, { mode: "edit" })`** (same options as `createFormDef`). Edit mode makes server-stamped update fields and `@db.writable.create` fields read-only (never sent) and drops the `@db.column.version` field from `def.fields` (still in data → `$cas`); a create form does so for `@db.writable.update` fields ([customization.md](references/customization.md)). It also sets `FormDef.edit`, so an emptied optional field holds `""` / `null` and a whole-record `update` clears it — without it the field is `undefined` (`getPatch()` still sends `null`, a whole-record update leaves it). ALWAYS build edit pages with it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 13a | **Server-owned vs `@meta.readonly`.** Over a `/meta` type pass `createFormDef(type, { metaFields: meta.fields })`: a field `/meta` marks `readOnly` (derived / computed / host-computed, a writable view's own fields, permission-overlay fields) is `derived` — read-only, never required / validated / SENT — unless the form writes it (fill target, `@ui.form.fn.value`, `@ui.form.fn.readonly`). A model's OWN `@meta.readonly` is display-only: still validated (`@meta.required` too) and sent; if the server fills it, make it optional, give it a `@db.default*`, or pin it via a permission overlay. [customization.md](references/customization.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 14  | **Optional scalar fields render as PLAIN inputs by default** ("business"): no unset ×, no "Not set", no click-to-edit; checkbox never indeterminate; radio can't be emptied. Untouched = `undefined` (create omits it → column default). CREATE forms: every `@db.default*` field is optional too, declared required or not — starts unset, emptied → unset, omitted → DB default; add `@meta.default` to show the default. Emptied: create form or technical → `undefined`; business EDIT form → `""` (text accepting `""`) / `null` (everything else, incl. e-mail / pattern / `minLength ≥ 1` text) — the validator accepts both, except optional + `@meta.required` → `REQUIRED`. Tri-state = "technical": `setDefaultOptionalMode("technical")` at startup ▸ `<AsForm optional-mode="technical">` ▸ `@ui.form.optionalMode 'technical'` per field (field wins, both directions). Optional objects / arrays / tuples / unions / `T \| null` stay technical. Diff: stored unset → `""` = no change. Custom components: write `props.emptiedValue`, show an unset control only when `props.optionalMode === "technical"`. Table + rules: [forms.md](references/forms.md#optional-fields). |
| 15  | **`reset()` empties the form's FIELDS, never back to the loaded row**. Each field gets a new form's value (`createFormData` of the def's type, what `createAsFormDef` seeds): `@meta.default` / `fn.value` back, optional fields absent, added rows and switched-on optional objects / unions gone — written into the bound data object; what the form does not render (edit form's `@db.column.version`, nav rows, other keys) stays, so `$cas` keeps the stored version. The field subtree remounts (a custom `useAsForm` root binds `remountKey` as `:key`); touched + validation errors cleared; tracking re-baselines → clean. `useAsField`'s `resetValue` is only for state outside the form data (written after, by fields of the reset form). `<AsForm>` reset: lost focus → first field control. Details: [forms.md](references/forms.md#reset--clearerrors--seterrors).                                                                                                                                                                                                                                                                                                           |
| 16  | **`AsRef`'s × clears the value**, as emptying an input does — writes `emptiedValue`: optional → `null` on a business edit form (string FK too), else `undefined`; a cleared pick's fills → `null` on an edit form, else `undefined`; required → `""` (string key) / `null` (other key) — never `@meta.default`. Shown with a value or typed search text, never disabled / read-only. A new form, `reset()`, nested objects and added object rows leave a SCALAR value-help field (a picker) without a default UNSET; union-typed, array-item / tuple and switched-on (technical) optional ones keep `0` / `""` (validated as values). An unpicked (absent / `null` / `""` on an FK, unless `@meta.default ''`) required picker (`FormFieldDef.picker`; `@ui.form.component` keeps one, another `@ui.type` makes a plain field) fails with code `REQUIRED`: "Must not be empty" or its `@expect.message` (word a number key with `@expect.message`, not `@expect.min 1`) — so does ANY required field left empty ([forms.md](references/forms.md)). [actions-refs.md](references/actions-refs.md).                                                                                           |
| 17  | **A pick commits the row picked, through `selectItem`**: the combobox and the picker dialog (`AsRefPicker` from `@atscript/vue-table`, registered as `{ ...createDefaultTypes(), ref: AsRefPicker }`) hand the picked ROW to `useAsValueHelp().selectItem(row)` — fills come from that row. The dropdown lists VALUES: a value one row holds goes through `selectItem(row)`, a value several rows hold through `commitValue(value)` (no fills; the last pick's fills are cleared like ×), and VH6 warns on a `select`/`radio` with a host-pinned key member (a key member listed as a column satisfies VH6 elsewhere). Never look a row up by the committed value (composite-key dictionaries repeat it). A code shows with its text in read-only fields and the unfocused reference field (`props.displayText()`): an `@ui.valueLabel` sibling's, else the dictionary label (`@ui.valueHelp.label` / `@ui.dict.label`) read by the form — `useAsData().displayText`; call it only where the text shows. [actions-refs.md](references/actions-refs.md).                                                                                                                                     |

## Key imports

```ts
// Tier 1 — primary (auto-imported by AsResolver)
import { AsForm, AsField, AsIterator, AsCollapsible } from "@atscript/vue-form";

// Tier 2 — defaults (swap targets; subpath imports also available)
import {
  AsFieldShell,
  AsInput,
  AsNumber,
  AsDecimal,
  AsSelect,
  AsRadio,
  AsCheckbox,
  AsDate,
  AsDatetime,
  AsTime,
  AsParagraph,
  AsAction,
  AsObject,
  AsArray,
  AsUnion,
  AsTuple,
  AsRef,
  AsMultiSelect,
} from "@atscript/vue-form";

// Composables
import {
  useAsForm,
  useAsFormPatch,
  useAsField,
  useAsState,
  useAsArray,
  useAsUnion,
  useAsTuple,
  useAsValueHelp,
  useAsDropdown,
  useAsOptionalAddFlow,
  useAsTriStateCheckbox,
  useAsDate,
  useAsDecimal,
  useAsNumber,
  useAsDualInput,
  useAsLocale,
  useValueHelpTexts, // dictionary texts of codes for a custom root
  useAsPath,
  useAsTypeMap,
  useAsData, // .displayText(field, value) — a value as read-only text
  useAsErrorDismiss,
  useAsNestedSectionsStore,
  useAsDescendantErrorCounts,
  useAsExternalErrors,
  useAsUnionVariant,
} from "@atscript/vue-form";

// Factories + providers
import {
  createDefaultTypes,
  createAsFormDef,
  formatIndexedLabelParts,
  provideAsLocale,
  provideAsNestedSectionsStore,
  setDefaultOptionalMode, // app-wide "business" | "technical"
  UI_FORM_OPTIONAL_MODE, // the `@ui.form.optionalMode` key (re-exported from @atscript/ui)
} from "@atscript/vue-form";

// Types
import type {
  AsFormExposed, // type of an <AsForm> template ref
  TAsFormError, // one `@error` entry: { path, message }
  TAsFormSubmitResult, // what submit() returns
  TAsComponentProps,
  TAsComponentEmits,
  TAsCollapsibleProps,
  TAsCollapsibleSlots,
  TAsChangeType,
  TAsTypeComponents,
  TAsUnionContext,
  TFormState,
  TFormRule,
  UseAsFieldOptions,
  UseAsFieldReturn,
  UseAsFormOptions,
  UseAsFormReturn,
  TOptionalMode, // "business" | "technical"
} from "@atscript/vue-form";
```

## References — load only what's needed

| Domain               | File                                                          | When                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React                | [react.md](references/react.md)                               | FIRST in every React app: `useAsFormDef`, `useAsForm`, edit page with patch and conflicts, field components, Vue → React names                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| React, own markup    | [react-own-ui.md](references/react-own-ui.md)                 | In a React app that renders the fields itself: `<AsFormRoot>`, `useAsField(field)`, `AsFieldScope`, `useAsArray` rows, hooks for pickers / numbers / focus                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| First contact        | [getting-started.md](references/getting-started.md)           | Minimal mount, `createAsFormDef`, `:types` / `:components` / `:errors` props, the submit/action emit contract                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `<AsForm>` reference | [forms.md](references/forms.md)                               | AsForm/AsField/AsIterator props/emits/slots, default type map, validation (`@expect.*`, `@meta.required`, `firstValidation` strategies, fresh-fields suppression, external errors, `__form` banner, form-level `@ui.form.validate` on the interface incl. nested use); optional fields — plain input vs the "Not set" tri-state (`optional-mode`, `setDefaultOptionalMode`, `@ui.form.optionalMode`), what an emptied input writes (`undefined` / `""` / `null`) on create vs `mode: "edit"` forms, an optional field cleared by the user still failing validation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Structural fields    | [structural-fields.md](references/structural-fields.md)       | Arrays (scalar/object/nested, union-item), nested objects (collapsible, path nesting, `provideAsNestedSectionsStore`), discriminated unions (variant detection, `useAsUnion` stash), tuples (`useAsTuple.fillMissing`, position labels, prop-level annotations only)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Dynamic fields       | [dynamic-fields.md](references/dynamic-fields.md)             | `@atscript/ui-fns`: `installDynamicResolver()`, `@ui.form.fn.*` (label, hidden, disabled, readonly, options, value, attr, classes, styles, title, submit.text, submit.disabled), `@ui.form.validate`, `TFnScope` (`v` / `data` / `context` / `entry`), security model, Content-Security-Policy `'unsafe-eval'`, FNPool caching                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Customization        | [customization.md](references/customization.md)               | Three-level override: `:types` (built-in id swap) → `:components` (custom name + `@ui.form.component`) → `AsFieldShell` wrap → fully custom root via `useAsForm`. The **`<AsForm>` slot-props bag** (canonical key list spread onto every slot) + per-slot extras + the empty-slot-≠-hidden rule. `TAsComponentProps` contract for custom components. **Container renderers** replacing an object field's section chrome (`useAsVisibleFields`, `useAsFieldScope`, `useAsOptionalField`, `useAsLevel`/`provideAsNestedLevel`, `AsIterator` `:fields`/`:path-prefix`/`:levels`, delegate arrays/unions to `<AsField>`). Locale providers (`provideAsLocale`, currency, units).; `AsFieldShell` slot table (`header` / `after-input` / `status`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Actions + refs       | [actions-refs.md](references/actions-refs.md)                 | `@ui.form.action` + `AsAction` (single + multi-action forms, submit text, conditional disable, `@ui.form.pushDown` below-submit placement, alt-action `text`/`align` via `@ui.form.attr`), `@db.rel.FK` + `AsRef` value-help (`@db.http.path`, `@ui.dict.*` on target, `clientFactory` for auth headers, `ValueHelpClient` flow)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Change tracking      | [form-change-tracking.md](references/form-change-tracking.md) | Tracking form edits / dirty state / `track-changes` prop / `useAsFormPatch`; building an `@atscript/db` patch from a form for `table.updateOne`; gating Save on `isDirty`; per-field dirty to mark changed fields (`isPathDirty`/`isDirtyPath`/`useAsField().isDirty`/`data-dirty`); `getPatch`/`getChanges`/`rebase`; after a save: `rebase(sent)` + `rebaseOnto`, text typed during a save lost or not sent; baseline lifecycle — why a form can look dirty right after loading, filling the form data container after mount / clean-swap re-baseline; `rebaseOnto` 3-way merge (fold fresh server data into a dirty form) + `buildFormRebase`/`applyFormChanges`; nested replace-vs-`merge`; keyed-array `$update`/`$insert`/`$remove` (whole item vs `merge` changed fields; a 400 `PATCH_FIELD_REQUIRED` / `PATCH_KEY_REQUIRED` on a keyed array; `$replace` for a row missing a key value); `$cas` OCC from `@db.column.version`; marking a changed SECTION / collapsible heading (`AsCollapsible :is-dirty`); announcing "modified" to screen readers (`AsFieldShell` `status` slot, `statusId`, `aria-describedby`, `as-field-status`); recoloring / dropping the dirty rail, a visible "Changed" badge (`replaceShortcut`, `UI_FORM_MODIFIED`) |
| Canonical example    | [canonical-example.md](references/canonical-example.md)       | Wiring a form to the db client end to end: how do I wire a form to the `@atscript/db-client`; OCC form example (`getPatch()` + `$cas` + `VersionMismatchError` → `rebaseOnto`); server field errors (mapping a 400 `ClientError.errors` envelope onto `:errors` / `__form`); unchanged submit must send nothing; registering ONE custom control via `@ui.type` + `types`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| A server             | https://ui.atscript.dev/guide/server                          | When the app has no backend yet: `.as` table type, SQLite adapter, schema sync, moost-db controller and the start of the app, in the Vite dev server; both frameworks                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Aooth components     | [aooth-components.md](references/aooth-components.md)         | Reaching for the prebuilt `@atscript/vue-aooth` field components — `AsConsentArray`, `AsPasswordRules`, `AsQrCode`, `AsCopy`, `AsSsoProviders` — or one-click SSO/social-login provider buttons that fire a form action, or building a phantom display field driven by workflow context (`ui.paragraph` + `@ui.form.fn.value` + `@wf.context.pass`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Collapsible sections | [collapsible-sections.md](references/collapsible-sections.md) | Wrapping a custom component in section chrome / adding a header-row action to a section / using `<AsCollapsible>` directly / full-bleed section dividers to a padded card or enclosing island (`--as-inset`); `:is-dirty` on a section (`data-dirty` on root + heading only)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

## OCC-enabled edit forms

For tables annotated with `@db.column.version`, the server returns `meta.versionColumn` and auto-handles compare-and-set on update. Wire the form so the version field doesn't render as an input but the value still rides the wire:

```ts
import { createFormDef, deserializeServedType } from "@atscript/ui";
import { VersionMismatchError } from "@atscript/db-client";

const meta = await client.meta();
const formDef = createFormDef(deserializeServedType(meta.type), {
  mode: "edit", // @db.onUpdate.now / .inc and @db.writable.create fields → read-only, never sent
  versionColumn: meta.versionColumn, // logical field name — https://ui.atscript.dev/api/ui#metaresponse
  metaFields: meta.fields, // `/meta` readOnly fields → derived: read-only, never sent (references/customization.md)
});

async function onSubmit(data: unknown) {
  try {
    await client.update(data as never);
  } catch (e) {
    showError(
      e instanceof VersionMismatchError
        ? `Row changed (current version: ${e.currentVersion}). Reload to continue.`
        : (e as Error).message, // also when the server did not answer
    );
  }
}
```

For the complete, type-checked edit form — patch-only submit, `$cas`, keeping what the user types during the save, the `rebaseOnto()` recovery after a mismatch, and server field errors — see [canonical-example.md](references/canonical-example.md).

The version prop is excluded from `def.fields[]` (so `<AsForm>` doesn't paint it) but stays in `flatMap` and the underlying form data, so the PATCH body preserves it for the server's `$cas` lift. `createTableDef` does the symmetric thing on the table side — the version column never appears in column / filter / sort dialogs. See the `atscript-db` skill (OCC reference) for the server-side mechanics (`@db.column.version`, `$cas`, `VersionMismatchError`).

## Customization

Forms expose three swap mechanisms, layered on the tier model:

- **Tier 1** — `<AsForm>`, `<AsField>`, `<AsIterator>` are the integration surface. Configure them via props and slots; if you need a fully custom shell, build one with `useAsForm` / `useAsField` directly.
- **Tier 2** — the default field components (`AsInput`, `AsSelect`, `AsRadio`, `AsCheckbox`, `AsDate`, `AsParagraph`, `AsAction`, `AsObject`, `AsArray`, `AsUnion`, `AsTuple`, `AsRef`, `AsMultiSelect` — see "Key imports"). These are what you swap.
- **Tier 3** — internal composition helpers. Not directly tagged or swapped; their style classes ride with whichever defaults import them.

### Swap a built-in renderer (`:types`)

`:types` maps built-in renderer ids (per invariant 1: `text`, `select`, `date`, …) to a component. Useful when you want every field of a given built-in type to render with your design system's input:

```vue
<script setup lang="ts">
import { createDefaultTypes } from "@atscript/vue-form";
import MyTextInput from "./MyTextInput.vue";

const types = { ...createDefaultTypes(), text: MyTextInput };
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" />
</template>
```

### Swap a specific field (`:components` + `@ui.form.component`)

`:components` looks up by a custom name the `.as` type opts into. Use this when you want one field — not every field of that type — to render with a custom widget (e.g. a country picker that's still a `string` to the rest of the system):

```atscript
export interface Profile {
    @meta.label 'Country'
    @ui.form.component 'country-picker'
    country: string
}
```

```vue
<script setup lang="ts">
import CountryPicker from "./CountryPicker.vue";
const components = { "country-picker": CountryPicker };
</script>

<template>
  <AsForm :def="def" :form-data="formData" :components="components" />
</template>
```

`:components` takes precedence over `:types` (invariant 4). The `:types` map stays reserved for built-in ids — point custom names at `:components` and you keep the renderer ids available for genuine type-level overrides.

### Wrap with `AsFieldShell`

When the framing (label, hint, error, required marker, description) is already what you want but the input itself isn't, wrap your custom input in `AsFieldShell` rather than re-implementing the chrome:

```vue
<script setup lang="ts">
import { AsFieldShell } from "@atscript/vue-form";
import type { TAsComponentProps } from "@atscript/vue-form";
defineProps<TAsComponentProps<string>>();
</script>

<template>
  <AsFieldShell v-bind="$props" v-slot="{ inputId }">
    <input
      :id="inputId"
      v-model="$props.model.value"
      :disabled="disabled"
      :readonly="readonly"
      :aria-describedby="ariaDescribedBy"
      @blur="onBlur"
    />
  </AsFieldShell>
</template>
```

If instead you render a **bare root** (no `AsFieldShell` — e.g. a section or media block that doesn't want the label/error chrome), you must bind `:class="props.class"` (and `:style="props.style"`) on that root yourself. `class`/`style` are _declared_ props on `TAsComponentProps`, so they arrive as `props.class` — not `$attrs` — and are not auto-applied to the root; `AsFieldShell` does this for you. Omit it and the field loses its `@ui.form.grid.colSpan`/`.rowSpan` placement (renders at the wrong width). Binding `props.class` is sufficient at every span — the default full-width and any `colSpan` override both ride on it, so you don't add `as-grid-item` or `col-span-*` yourself.

Full contract for custom components (`TAsComponentProps`, `TAsComponentEmits`, locale providers) lives in [customization.md](references/customization.md).

### Style consequence

If you swap `AsSelect` for a custom dropdown, the `as-select-*` shortcuts the default tagged drop out of your bundle automatically. Keep the default when its styling already fits your design system; for granular opt-out, see `atscript-ui-styles` (`allShortcuts` super-merge, swap in a narrower subset).

### In-tree examples

`@atscript/vue-aooth` ships five production examples of the custom-component and phantom-field patterns — `AsConsentArray`, `AsPasswordRules`, `AsQrCode`, `AsCopy`, `AsSsoProviders`. They demonstrate `useAsField` inside a component, re-using `compileFieldFn` from `@atscript/ui-fns` for fn-string arrays, the phantom (`ui.paragraph` + `@ui.form.fn.value` + `@wf.context.pass`) display pattern, and — via `AsSsoProviders` — **emitting a form action from a custom component** (one-click: select + fire `@ui.form.action`). See [aooth-components.md](references/aooth-components.md).

## See also

Reference docs: https://ui.atscript.dev/forms/. Source: https://github.com/moostjs/atscript-ui.
