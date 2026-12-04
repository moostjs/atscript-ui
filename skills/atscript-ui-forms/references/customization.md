# customization

Four levels of customization, the `TAsComponentProps` contract for custom components, every composable available inside a swap component, and locale / currency / unit wiring.

## Contents

- [The two prop maps](#the-two-prop-maps)
- [Level 1 — Global type swap (built-in ids)](#level-1--global-type-swap-built-in-ids)
- [Level 2 — Per-field named component](#level-2--per-field-named-component)
- [Level 3 — Wrap with AsFieldShell](#level-3--wrap-with-asfieldshell)
- [Level 4 — Fully custom root](#level-4--fully-custom-root)
- [AsForm slot-props bag](#asform-slot-props-bag)
- [TAsComponentProps contract](#tascomponentprops-contract)
- [TAsComponentEmits](#tascomponentemits)
- [Custom component skeleton](#custom-component-skeleton)
- [Composables for custom components](#composables-for-custom-components)
- [Container renderers (custom section shells)](#container-renderers-custom-section-shells)
- [Grid layout](#grid-layout)
- [Locale & currency](#locale--currency)

## The two prop maps

`<AsForm>` accepts two maps:

| Prop          | Type                        | Keys                                          | Purpose                                                       |
| ------------- | --------------------------- | --------------------------------------------- | ------------------------------------------------------------- |
| `:types`      | `TAsTypeComponents`         | Built-in renderer ids (`text`, `select`, ...) | Replace the default component for every field of that type.   |
| `:components` | `Record<string, Component>` | Arbitrary custom names                        | Targeted by `@ui.form.component 'name'` on individual fields. |

API contract:

- **`:types` accepts built-in renderer ids only.** The reserved ids are `text`, `select`, `multiselect`, `tags`, `radio`, `checkbox`, `paragraph`, `action`, `object`, `array`, `union`, `tuple`, `ref`, `number`, `decimal`, `date`, `datetime`, `time`, plus textarea/password aliases. Putting a custom name here won't be matched by AsField's resolver.
- **Every `TAsTypeComponents` key is optional (0.1.164+).** For a smaller bundle + CSS, build a narrow map from named imports (`{ object: AsObject, text: AsInput, ... }` — `object` always, it renders the root) and never call `createDefaultTypes()` (the ui-styles extractor treats the call as "all defaults"). A type with no entry renders a "No component for type" notice.
- **Custom widgets go through `:components`** + `@ui.form.component 'name'`.

Resolution order at AsField — `resolveComponent(entry, maps)` from `@atscript/ui` (0.1.208+), the one order of fields, union variants and table cells. The entry is the field's `FormFieldDef` itself: `field.component` carries `@ui.form.component` (read once by `createFormDef`, 0.1.208+):

```typescript
import { resolveComponent } from "@atscript/ui";

resolveComponent(field, { components, types }); // → the component, or undefined (no match)
```

1. `@ui.form.component 'name'` → `:components[name]`. Wins regardless of type; a name the map lacks falls through (0.1.208+; it showed a "not supplied" placeholder) — a dev build (`DEV`) warns once per name.
2. `@ui.form.type 'X'` (structured kinds — `customType`) → `:types[X]`.
3. Structural `field.type` → `:types[type]`.

`AsUnion` resolves its active variant the same way (0.1.208+): a variant type annotated `@ui.form.component` (or `@ui.form.type`) renders that component.

For primitive fields, `@ui.form.type 'textarea'` folds the override into `field.type` directly at create-def time, so the existing single-key `:types[type]` lookup still matches.

## Level 1 — Global type swap (built-in ids)

Replace every text input across the form:

```vue
<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { MyDesignSystemInput } from "@/components/my-input.vue";
import { Contact } from "./contact.as";

const { def, formData } = createAsFormDef(Contact);
const types = {
  ...createDefaultTypes(),
  text: MyDesignSystemInput,
  textarea: MyDesignSystemInput,
  password: MyDesignSystemInput,
};
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" />
</template>
```

`MyDesignSystemInput` must accept `TAsComponentProps`. See [skeleton below](#custom-component-skeleton).

## Level 2 — Per-field named component

For one-off custom renderers (star rating, color picker, signature pad):

```atscript
@meta.label 'Rating'
@ui.form.component 'stars'
rating: number
```

```vue
<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { StarRating } from "@/components/star-rating.vue";
import { Review } from "./review.as";

const { def, formData } = createAsFormDef(Review);
const types = createDefaultTypes();
const components = { stars: StarRating };
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" :components="components" />
</template>
```

`@ui.form.component` is the mechanism for custom renderer names; the resolver looks `stars` up in `:components`, not `:types`.

## Level 3 — Wrap with AsFieldShell

Re-use the default label / description / hint / error / optional-clear chrome (the optional chrome follows `optionalMode` — keep `v-bind="$props"`):

```vue
<script setup lang="ts">
import { AsFieldShell } from "@atscript/vue-form";
import type { TAsComponentProps } from "@atscript/vue-form";

defineProps<TAsComponentProps<number>>();
</script>

<template>
  <AsFieldShell v-bind="$props">
    <template #default="{ inputId }">
      <!-- Your custom control. Bind `:id="inputId"` so the shell label points at it. -->
      <input
        :id="inputId"
        type="range"
        :value="model.value"
        @input="model.value = +($event.target as HTMLInputElement).value"
        @blur="onBlur"
      />
    </template>
  </AsFieldShell>
</template>
```

`AsFieldShell` props (extends `TAsComponentProps`):

| Prop                   | Purpose                                                                                                    |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| `fieldClass`           | Extra CSS class on the wrapper element.                                                                    |
| `chromeless`           | Hide all default chrome (label, description, optional clear). Inline-header fields like checkbox use this. |
| `optionalMode`         | "Not set" + unset × only for `"technical"`; `optional` without it = business (none). 0.1.205+.             |
| `hideEmptyPlaceholder` | Skip the technical empty-state placeholder when the optional field is unset (e.g. radio group).            |
| `hideOptionalClear`    | Skip the technical label-row unset × — the control unsets the field itself (`AsRef`'s own ×). 0.1.203+.    |

A `disabled` / `readonly` field gets no label-row unset × and no array-item remove × from the shell (0.1.203+; before, a clickable one) — nor `AsObject`'s heading ×, an optional array / tuple's unset × or `AsCheckbox`'s ×.

Locked fields (0.1.203+) — mirror these in a custom component:

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `AsField` passes `disabled` / `readonly` = own flag OR the enclosing object / array / tuple / union's (items, members and variants inherit). A custom container rendering `<AsField>` children gets this for free; the fn scope's `entry.readonly` / `entry.disabled` and `@ui.form.fn.value` write-back still use the field's OWN flag.                                                                                           |
| 2   | Unset technical optional + locked: the shell's "Not set" placeholder is inert (no button role, no tabindex, `data-disabled=""`; the `as-no-data` shortcut drops pointer + hover under `data-disabled`). A custom "switch on" control must be `:disabled="disabled \|\| readonly"` (the built-in "Add …" buttons are).                                                                                                              |
| 3   | A native control that ignores `readonly` (`<select>`, radio, checkbox) must be locked by hand: `AsSelect` renders a read-only `<input>` with the option label (+ hidden `<input name>` for native submit); `AsRadio` disables every option except the checked one; `AsCheckbox` blocks the toggle.                                                                                                                                 |
| 4   | Arrays, tuples, unions, optional toggles: `useAsArray(field)` / `useAsTuple(field)` / `useAsUnion(props)` / `useAsOptionalField(field).toggle` (= the `onToggleOptional` prop) are locked by the same inherited state — nothing to pass (`useAsArray`'s 2nd argument = override; the others since 0.1.208) — see [structural-fields.md](structural-fields.md). A nested `<AsForm>` rendered by a custom component starts unlocked. |

`AsFieldShell` slots:

| Slot          | Scope                                                             | Renders                                                                                                                                              |
| ------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `default`     | `inputId`, `errorId`, `descId`                                    | Your control.                                                                                                                                        |
| `header`      | `inputId`, `descId`, `optionalEnabled`, `isDirty`\*, `statusId`\* | Replaces the default label + actions row.                                                                                                            |
| `after-input` | `descId`                                                          | Extra chrome directly under the control.                                                                                                             |
| `status`\*    | `isDirty`, `error`, `hint`, `statusId`, `inputId`                 | Footer error/hint block + the sr-only "Modified" node. Overriding it replaces BOTH — keep `statusId` on your own node or `aria-describedby` dangles. |

\* 0.1.133+. `header`'s `optionalEnabled` = the control is shown: always, except for an unset technical optional field (0.1.205+; before: `false` for any empty field).

Unset TECHNICAL optional field (`optionalMode === "technical"`, `model.value == null`) → the shell shows the "Not set" placeholder instead of the default slot (a business one shows the default slot like a required field) — but NOT while focus is inside the default slot's row (0.1.176+; a window/app switch keeps it), so a control that commits `undefined` when emptied keeps the cursor; the placeholder appears on blur. While held, the clear button, `data-dirty` and the `header` / `status` slots' `optionalEnabled` / `isDirty` keep the with-value state (dirty never turns off mid-edit). Emptied → write `props.emptiedValue` (rules: [forms.md](forms.md#emptied-inputs)).

## Level 4 — Fully custom root

Drop `<AsForm>` entirely; render the field tree yourself with `useAsForm`:

```vue
<script setup lang="ts">
import { useAsForm, AsField, createDefaultTypes } from "@atscript/vue-form";
import { Contact } from "./contact.as";
import { createFormDef } from "@atscript/ui";

const props = defineProps<{ initial?: Contact }>();
const def = createFormDef(Contact);
const types = createDefaultTypes();

const form = useAsForm<Contact>({
  def: () => def,
  formData: () => ({ value: props.initial ?? {} }),
  types: () => types,
  emits: {
    submit: (data) => alert(JSON.stringify(data)),
  },
});
</script>

<template>
  <form @submit.prevent="form.onSubmit">
    <h1>Contact</h1>
    <AsField :key="form.remountKey.value" :field="def.rootField" />
    <div v-if="form.formError.value || form.hiddenErrors.value.length" role="alert">
      {{ form.formError.value }}
      <p v-for="e of form.hiddenErrors.value" :key="e.path">{{ e.label }}: {{ e.message }}</p>
    </div>
    <button :disabled="form.submitDisabled.value">{{ form.submitText.value }}</button>
  </form>
</template>
```

Bind `form.remountKey` as the field tree's `:key` (0.1.177+): `reset()` bumps it to remount the fields (and, with `trackChanges`, a data swap landing another union variant). Without it a union shows its pre-reset variant over the reset data and a picker keeps its typed search.

The remount also removes the focused element if focus was inside the fields. `<AsForm>` (0.1.178+) then focuses the first field control; `form.reset()` leaves focus alone — a custom root mirrors it: note `document.activeElement` before `await form.reset()`, and if it was inside the root and after `await nextTick()` is disconnected or `:disabled` (Reset button bound to `isDirty`), focus the first field control (checkbox / radio included).

`useAsForm` MUST be called from `<script setup>` of a component (it issues `provide()` calls). Its return is shaped to back the `<AsForm>` template; reach for it only when you need a non-form root element or radically different layout.

- `types` is optional (0.1.182+): a root that renders its own inputs (`useAsField` children, no `<AsField>`) leaves it out — the type map is then empty.
- `form.onSubmit()` emits `submit` / `error` AND returns `{ ok: true, data } | { ok: false, errors }` (`TAsFormSubmitResult`, 0.1.182+); the `error` callback gets `TAsFormError[]`.

`createFormDef(type, { versionColumn })` — pass the second argument when consuming meta from an OCC-protected table (`@db.column.version`). The version column is excluded from `fields[]` so renderers don't paint it as an input, but stays in `flatMap` + form data so the wire payload preserves it for the server's `$cas` lift. `versionColumn` is the logical field name ([`MetaResponse`](https://ui.atscript.dev/api/ui#metaresponse)). See the OCC edit pattern in [`atscript-ui-forms/SKILL.md`](../SKILL.md) and the `atscript-db` skill's OCC reference.

`@db.column.derived`, `@db.compute` and `@db.compute.host` fields need no option — `createFormDef` reads the annotation from the `/meta` type (`@atscript/db` 0.1.142+; the view markers served as `db.compute: true` / `db.compute.host: [inputs]` from 0.1.205, read since 0.1.203) and sets `FormFieldDef.derived`: `<AsField>` renders it read-only with no required marker, `getFormValidator` / `createFieldValidator` never fail it (a required derived field left empty on a create form passes), `buildFormDiff` never sends it. The validators also pass an absent `@db.default*` / `@db.column.version` value; a `@db.rel.FK` stays required unless it has a `@db.default*` of its own (0.1.197+: the database fills it). Since 0.1.144.

Always pass `createFormDef(type, { metaFields: meta.fields })` for a form over a `/meta` type (0.1.205+, with `@atscript/db` 0.1.209). A field `/meta` marks `fields[path].readOnly` — `@db.column.derived` / `@db.compute` / `@db.compute.host`, a `@db.view.writable` view's own fields (join columns, aliases), fields a permission layer lets the caller read but not write — is `derived` unless the form writes it: read-only, never required, never validated, NEVER sent (create payload, update, patch), out of change tracking. The form writes it — so it stays ordinary: validated, sent, the server drops the key — when it is a `@ui.valueHelp.fill` target (a pick keeps a writable view's join-column text current), a `@ui.form.fn.value` field or a `@ui.form.fn.readonly` field. Since 0.1.204 a form over a writable view's COMPILED type (no `/meta`) marks the top-level fields the view declares itself rather than inherits (join columns, aliases, `@db.compute` / `@db.compute.host` — `writableViewReadOnlyFields` of `@atscript/db/meta` — with their inline leaves) `derived` the same way; inherited table fields stay editable. A model's OWN `@meta.readonly` is a display flag everywhere (0.1.205+; before, a top-level one with `metaFields` was never required / validated): read-only, but validated (`@meta.required` honoured) and sent when changed. The server fills such a field (`onWrite`)? Make it optional, give it a `@db.default*`, or pin it via a permission overlay — a required one fails a create form.

Edit forms: pass `createFormDef(type, { mode: "edit" })`. An `@db.onUpdate.now` field (`number.timestamp.updated`) — set by the server on every update/replace, a sent value ignored — then gets the same `derived` treatment, at any depth (embedded objects, array items, `T | null`) — not a field reference (`x: Other.updatedAt`), a `number[]` element, or below a tuple / a union of several types (server stores those as sent). Default `mode: "create"` keeps it editable: optional when it also has `@db.default.now`, required for a bare `@db.onUpdate.now`. `getFormValidator` and `<AsField>` skip every `derived` field (incl. computed view columns); standalone `createFieldValidator(prop)` only sees annotations. `/meta` carries the annotation from `@atscript/db` 0.1.156. Since 0.1.154. An `@db.onUpdate.inc` change counter is `derived` in an edit form too, and optional in a create form — see `atscript-ui` `references/annotations.md`.

A form per write mode (0.1.209+, `@atscript/db` 0.1.213): `@db.writable.update` (never set by an insert) is `derived` on a CREATE form, `@db.writable.create` (never changed after) on an EDIT form (`mode: "edit"`), as the fields above: a required update-only field without a default does not block a create, and it is never a pick's fill target; `createFormData` leaves update-only fields unset, their own default too. A flagged OBJECT field is one read-only section (its leaves carry no flag), never inline leaves; every field inside it (inside ANY derived object / array / tuple / union) is `derived` too (0.1.211+: before, its read-only fields validated live and showed errors after a failed submit). In the other mode the field is ordinary, except: an edit form lets an ABSENT required update-only field pass (as an absent `@db.default*` one) and fails an emptied one — rows never updated lack it. No `mode` = create form: a wf / action input form holds `@db.writable.update` read-only and unsent when its type carries the flag (`extends` a table, `annotate … as` copy; a field ref does not). Compiled and served (`/meta` keeps both flags) types alike. A server with `unwritable: "reject"` answers a sent one with a 400 `FIELD_NOT_WRITABLE` entry at its `path` — map it like any server field error.

## AsForm slot-props bag

`useAsForm` returns a `slotProps` bag (a `ComputedRef`) that `<AsForm>` spreads onto **every** slot. Reach for it when overriding a form slot (custom header, error banner, submit button) or when building a fully custom root with `useAsForm` — read keys off the bag instead of re-deriving form state.

Bag keys (typed in the docs' `useAsForm` return — don't paste the type, read them off `slotProps`): `title`, `description`, `data` (the `{ value }` container), `errors` (external, by path), `formError` (`__form` banner), `hiddenErrors` (the errors of hidden fields the banner lists, `{ path, label, message }[]`, 0.1.211+; the `form.error` slot renders while `formError` or `hiddenErrors` has one — its `message` is then `undefined` when only hidden fields err), `disabled` (submit), `loading`, `submitText`, `submit()` (→ `{ ok, data | errors }`), `action(name)` (fire a declared form action as its button does, 0.1.208+), `reset()`, `revert()` (0.1.196+), `clearErrors()`, `setErrors(map)`, `dismissError(path)`, `dismissFormError()`, `formContext`, change tracking (`isDirty`, `changes`, `getPatch(opts?)`, `getChanges()`, `isDirtyPath(path)` — inert when `trackChanges` is off), `displayText(field, value, options?)` (0.1.207+).

Per-slot extras layered on top of the bag:

| Slot                                                                          | Bag + extras               |
| ----------------------------------------------------------------------------- | -------------------------- |
| `form.header` / `form.before` / `form.after` / `form.footer` / `form.loading` | bag (no extras)            |
| `form.error`                                                                  | bag + `message`, `dismiss` |
| `form.submit`                                                                 | bag + `text`               |

Hide props (booleans on `<AsForm>`): `hideRootTitle`, `hideSubmit`, `loading`.

> **`hideRootTitle` hides the root TITLE only** — the root `@meta.description` still renders. No prop hides both; use the `form.header` slot for a fully custom header.

> **Empty slot ≠ hidden.** `<template #form.submit />` is read by Vue as "slot provided" and _suppresses the default submit button without rendering anything_. To hide the submit, use `hide-submit`; to hide the root title, use `hide-root-title`. Never blank a slot to hide its default.

## TAsComponentProps contract

Implement this interface in your custom component (or use it via `defineProps<TAsComponentProps>()`).

```typescript
export interface TAsComponentProps<V = unknown> extends TAsBaseComponentProps { ... }
```

| Prop               | Type                                | Source                                                                                                                                                                                                                                                                                                                                                      |
| ------------------ | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `model`            | `{ value: V }`                      | Reactive wrapper. Bind `v-model="model.value"`.                                                                                                                                                                                                                                                                                                             |
| `value`            | `unknown`                           | Phantom field display value (`@meta.default` / `@ui.form.fn.value`). `undefined` for data fields.                                                                                                                                                                                                                                                           |
| `label`            | `string`                            | `@meta.label` or `@ui.form.fn.label`.                                                                                                                                                                                                                                                                                                                       |
| `description`      | `string`                            | `@meta.description` or `@ui.form.fn.description`.                                                                                                                                                                                                                                                                                                           |
| `hint`             | `string`                            | `@ui.form.hint` or `@ui.form.fn.hint`.                                                                                                                                                                                                                                                                                                                      |
| `placeholder`      | `string`                            | `@ui.form.placeholder` or `@ui.form.fn.placeholder`.                                                                                                                                                                                                                                                                                                        |
| `disabled`         | `boolean`                           | `@ui.form.disabled` or `@ui.form.fn.disabled`.                                                                                                                                                                                                                                                                                                              |
| `hidden`           | `boolean`                           | `@ui.form.hidden` or `@ui.form.fn.hidden`. AsField passes through `v-show`; some defaults also honor it.                                                                                                                                                                                                                                                    |
| `readonly`         | `boolean`                           | `@meta.readonly` or `@ui.form.fn.readonly`.                                                                                                                                                                                                                                                                                                                 |
| `required`         | `boolean`                           | Show as required (`*`, `aria-required`) — `isFieldRequired` (0.1.208+; before: `@meta.required`), see [forms.md](forms.md#required-marker).                                                                                                                                                                                                                 |
| `optional`         | `boolean`                           | `true` when the field is declared `optional?`.                                                                                                                                                                                                                                                                                                              |
| `onToggleOptional` | `(enabled: boolean) => void`        | Present only when `optional === true` (both modes). `true` → set default; `false` → set `undefined`.                                                                                                                                                                                                                                                        |
| `optionalMode`     | `'business' \| 'technical'`         | Set whenever `optional` is true (0.1.205+; `'technical'` for object / array / tuple / union). `'business'` → render NO unset control / "Not set"; `'technical'` → the tri-state.                                                                                                                                                                            |
| `emptiedValue`     | `unknown`                           | What to write when the user empties the control (0.1.205+): `undefined` / `""` / `null` / `false` per field, mode and create vs edit — never hard-code it ([forms.md](forms.md#emptied-inputs)).                                                                                                                                                            |
| `error`            | `string`                            | Merged external + props + form-composable error.                                                                                                                                                                                                                                                                                                            |
| `onBlur`           | `() => void`                        | Activates `firstValidation` on-blur strategies + dismisses external error.                                                                                                                                                                                                                                                                                  |
| `type`             | `string`                            | Resolved input type (e.g. `'text'`, `'select'`, `'checkbox'`).                                                                                                                                                                                                                                                                                              |
| `field`            | `FormFieldDef`                      | Full field def — escape hatch when you need metadata that isn't pre-resolved.                                                                                                                                                                                                                                                                               |
| `formAction`       | `TFormAction`                       | `{ id, label }` for phantom action buttons. Set via `@ui.form.action 'id', 'label'`.                                                                                                                                                                                                                                                                        |
| `name`             | `string`                            | Last path segment.                                                                                                                                                                                                                                                                                                                                          |
| `options`          | `TFormEntryOptions[]`               | For select/radio/checkbox. Resolved from `@ui.form.fn.options` / `@ui.form.options` / literal-union type, in that order.                                                                                                                                                                                                                                    |
| `class`            | `Record<string, boolean> \| string` | **Declared prop, not a fall-through attr.** Carries the grid footprint (`@ui.form.grid.colSpan`/`.rowSpan`) + `@ui.form.classes`. A bare root must bind `:class="props.class"` or the spans are silently dropped — see callout below.                                                                                                                       |
| `style`            | `Record<string, string> \| string`  | From `@ui.form.styles` / `@ui.form.fn.styles`. Like `class`, a bare root must bind `:style="props.style"` (AsFieldShell does it for you).                                                                                                                                                                                                                   |
| `path`             | `string`                            | Absolute dotted path. Empty string at root.                                                                                                                                                                                                                                                                                                                 |
| `level`            | `number`                            | Nesting level (0 = root structured; -1 = leaf). Set on structured/union fields only.                                                                                                                                                                                                                                                                        |
| `inputId`          | `string`                            | Stable id for `<input>` / `<label :for>`. Always populated.                                                                                                                                                                                                                                                                                                 |
| `errorId`          | `string`                            | Stable id for error/hint container.                                                                                                                                                                                                                                                                                                                         |
| `descId`           | `string`                            | Stable id for description container.                                                                                                                                                                                                                                                                                                                        |
| `ariaDescribedBy`  | `string`                            | Pre-resolved — `errorId` when error/hint present, else `descId`, else `undefined`.                                                                                                                                                                                                                                                                          |
| `maxLength`        | `number`                            | `@expect.maxLength`.                                                                                                                                                                                                                                                                                                                                        |
| `autocomplete`     | `string`                            | `@ui.form.autocomplete`.                                                                                                                                                                                                                                                                                                                                    |
| `prefixIcon`       | `string`                            | CSS class to paint the left adornment glyph.                                                                                                                                                                                                                                                                                                                |
| `suffixIcon`       | `string`                            | CSS class to paint the right adornment glyph.                                                                                                                                                                                                                                                                                                               |
| `prefix`           | `string`                            | Resolved left adornment text (currency symbol / `@ui.form.prefix` / `@ui.form.prefix.ref`).                                                                                                                                                                                                                                                                 |
| `suffix`           | `string`                            | Resolved right adornment text (`@db.unit` / `@ui.form.suffix` / `@ui.form.suffix.ref`).                                                                                                                                                                                                                                                                     |
| `currencyCode`     | `string`                            | Resolved currency code (`@db.amount.currency` literal or `.ref`). Useful for tooltips.                                                                                                                                                                                                                                                                      |
| `unitCode`         | `string`                            | Resolved unit-of-measure code (`@db.unit` / `.ref`).                                                                                                                                                                                                                                                                                                        |
| `scale`            | `number`                            | `resolveMeasurement`'s scale: `min(currencyDecimals, precisionScale)`, else either alone (a precision-only field gets `precisionScale`, 0.1.208+).                                                                                                                                                                                                          |
| `precisionScale`   | `number`                            | DB column scale cap (`@db.column.precision`).                                                                                                                                                                                                                                                                                                               |
| `hasAdornment`     | `boolean`                           | `true` when AsField saw any adornment-driving annotation. Keeps shell visible while ref-source is empty.                                                                                                                                                                                                                                                    |
| `valueHelp`        | `ValueHelpInfo`                     | Value-help descriptor (`@db.rel.FK` + `@db.http.path`, or `@ui.valueHelp`; since 0.1.190 with `hostFilter` / `fill` / `columns`). Commit picks via `useAsValueHelp(...).selectItem(row)` so fills apply.                                                                                                                                                    |
| `displayText`      | `() => string`                      | 0.1.207+ (REPLACES the `valueLabel` prop): the value as read-only text — own option label, `Yes`/`No`, a code with its text (`@ui.valueLabel` sibling, else dictionary), else the value; `""` for none. Call only where the text shows (read-only / unfocused): the call reads the dictionary. Migrate `props.valueLabel ?? value` → `props.displayText()`. |
| `singularLabel`    | `string`                            | `@ui.form.label.singular` — drives "Add X" buttons in arrays.                                                                                                                                                                                                                                                                                               |
| `arrayIndex`       | `number`                            | Zero-based index when rendered as a direct array item.                                                                                                                                                                                                                                                                                                      |
| `onRemove`         | `() => void`                        | Remove-this-item callback (array context).                                                                                                                                                                                                                                                                                                                  |
| `canRemove`        | `boolean`                           | Whether removal is allowed (respects `@expect.minLength`).                                                                                                                                                                                                                                                                                                  |
| `removeLabel`      | `string`                            | Label for the remove affordance.                                                                                                                                                                                                                                                                                                                            |
| `title`            | `string`                            | For structured fields (object/array/union) — title in the collapsible header.                                                                                                                                                                                                                                                                               |

> **`class` and `style` are declared props — a bare root must apply them.** Because they're declared on `TAsComponentProps`, Vue routes them to `props.class` / `props.style`, **not** `$attrs`, and does **not** auto-apply them to your component's root element. `AsFieldShell` — and the built-ins, which forward `$props` to it — binds `$props.class` for you, so any component rendered through the shell gets its grid placement automatically. A component with a **bare root** (no `AsFieldShell`) must bind them itself:
>
> ```vue
> <div class="…your styles…" :class="props.class" :style="props.style">
> ```
>
> Omit `:class="props.class"` and the field silently falls back to the default single-column grid slot: `@ui.form.grid.colSpan` / `.rowSpan` (and `@ui.form.classes`) appear ignored even though `AsField` computed them correctly. This is the most common reason a custom widget renders at the wrong width. Binding it is sufficient at every span — the default full-width placement and any `colSpan` / `rowSpan` override both ride on `props.class`, so you never add `as-grid-item` or `col-span-*` to the root yourself.

## TAsComponentEmits

```typescript
export interface TAsComponentEmits<_V = unknown> {
  (e: "action", name: string): void;
}
```

Only emit `action` from phantom buttons. `<AsField>` listens for it and routes through the form's action handler:

```vue
<button @click="emit('action', formAction!.id)">{{ formAction!.label }}</button>
```

## Custom component skeleton

```vue
<script setup lang="ts">
import { AsFieldShell } from "@atscript/vue-form";
import type { TAsComponentProps, TAsComponentEmits } from "@atscript/vue-form";

const props = defineProps<TAsComponentProps<number>>();
defineEmits<TAsComponentEmits<number>>();
</script>

<template>
  <AsFieldShell v-bind="$props">
    <template #default="{ inputId }">
      <input
        :id="inputId"
        :value="props.model.value"
        :placeholder="props.placeholder"
        :disabled="props.disabled"
        :readonly="props.readonly"
        :required="props.required"
        :aria-describedby="props.ariaDescribedBy"
        @input="props.model.value = +($event.target as HTMLInputElement).value"
        @blur="props.onBlur"
      />
    </template>
  </AsFieldShell>
</template>
```

Notes:

- Mutate `model.value`, not `props.model` (the wrapper is stable, the inner value is reactive).
- The shell's default slot is a flex ROW: a lone root fills it (`flex:1; min-width:0`, 0.1.164+). Several roots side by side → size them yourself (`flex-1 min-w-0` on the control, `shrink-0` on extras). A content-width control (segmented switch) keeps its width with a flex utility on its root, `class="flex-none"`: with the UnoCSS preset (0.1.182+) a flex utility on the row's direct child — a root element or a bare `<input>` / `<select>` / `<textarea>` — wins over the fill; on 0.1.164–0.1.181 only `!flex-none` or a wrapper element did. A min-width utility only sets how far the control may shrink. With the pre-built CSS the outcome depends on the app's own CSS load order.
- Wire `aria-describedby="ariaDescribedBy"` so screen readers reach the error/hint/description container set up by `AsFieldShell`.
- `inputId` / `descId` / `errorId` / `statusId` are pre-resolved on the props — AsFieldShell defaults use them, custom components should too. `ariaDescribedBy` already joins the right ids (error/hint or description, plus `statusId` while dirty).

## Custom field-level rules from inside a component

`useAsField` is safe to call from any custom field component rendered as
a descendant of `<AsForm>` — even one that already lives under an
`<AsField>` parent. Field-state registrations are keyed by symbol, so
multiple registrations at the same path coexist; every registered rule
runs at submit — except under a hidden field (`@ui.form.hidden` /
`@ui.form.fn.hidden`, its own or an enclosing field's): its rules never run,
live or at submit, and run again once it shows; AsField tells the control,
nothing to wire (0.1.210+). The form's validator still judges a hidden
field, live and at submit, and the form's banner lists its errors
(`hiddenErrors`, 0.1.211+). Use this
when a component owns a constraint that can't be expressed as a single
`@ui.form.validate` expression on the schema (e.g. an array field whose
items each carry their own per-item required flag):

```ts
import { useAsField } from "@atscript/vue-form";

const { error, onBlur } = useAsField<string[]>({
  getValue: () => props.model.value ?? [],
  setValue: (v) => {
    props.model.value = v;
  },
  rules: [
    (value) => {
      for (const item of items.value) {
        if (item.required && !value.includes(item.id)) return item.required;
      }
      return true;
    },
  ],
  path: () => props.path,
});
```

No `resetValue` for a value held in the form data: since 0.1.177 the form's reset puts the empty-form value there itself; `resetValue` (written after it) is only for state outside the form data.

## Re-using the ui-fns compiler from a custom component

When a custom component receives an array of policy / rule objects via
`@ui.form.fn.attr` (i.e. the consumer supplies `{ rule: string, ... }[]`
where `rule` is itself a function string), evaluate those strings
through the same compiler the framework uses — don't allocate a new
`FNPool` or hand-roll `new Function`. `compileFieldFn` from
`@atscript/ui-fns` honors the shared cache and security model:

```ts
import { compileFieldFn } from "@atscript/ui-fns";

function evalRule(rule: string, value: string): boolean {
  return !!compileFieldFn<boolean>(rule)({
    v: value,
    data: {},
    context: {},
    entry: undefined,
  });
}
```

The scope object must include every key the compiled body references —
the compiler wraps the call in a `with()` block, so missing keys throw a
`ReferenceError` at evaluation time. Pass `entry: undefined` even when
the rule body doesn't read it.

## Composables for custom components

Available from `@atscript/vue-form`:

| Composable                    | Returns                                                                                                                    | Use case                                                                                                                                                                                                                                                                                                                           |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useAsField(opts)`            | `{ model, error, onBlur }`                                                                                                 | Build a field that isn't backed by an AsField parent.                                                                                                                                                                                                                                                                              |
| `useAsForm(opts)`             | Full form state (see [forms.md](forms.md))                                                                                 | Custom form root.                                                                                                                                                                                                                                                                                                                  |
| `useAsState(opts)`            | `{ formState, clearErrors, reset, submit, setErrors }`                                                                     | Low-level form-state machine without provide/inject. Its `reset` leaves the data alone (`useAsForm` resets it).                                                                                                                                                                                                                    |
| `useAsPath()`                 | `{ path: ComputedRef<string> }`                                                                                            | Read absolute path prefix without other context.                                                                                                                                                                                                                                                                                   |
| `useAsTypeMap()`              | `{ types: ComputedRef<Record<string, Component>> }`                                                                        | Read the form's `:types` map (for components that compose).                                                                                                                                                                                                                                                                        |
| `useAsData()`                 | `{ rootData, getValueAt, siblingValue, setSibling, setValueAt, displayText, optionalMode, edit }`                          | Reactive read of any value in the form, by path or sibling name; `setSibling` / `setValueAt` write other fields (tracked + re-validated); `optionalMode` / `edit` (0.1.208+): the form's, for `resolveOptionalMode` / `emptiedValue` / `isFieldRequired` in a renderer of your own.                                                |
| `useAsLocale()`               | `{ locale: ComputedRef<string \| undefined>, t }`                                                                          | Read provided locale for formatting; `t(code, params?)` = built-in UI text in the app's language (atscript-ui skill `i18n.md`).                                                                                                                                                                                                    |
| `useAsErrorDismiss()`         | `(path: string) => void`                                                                                                   | Dismiss a server error from a custom commit path.                                                                                                                                                                                                                                                                                  |
| `useAsValueHelp(opts)`        | FK picker state (resolved, status, searchText, results, kickoff, selectItem, clear)                                        | Build a custom FK picker.                                                                                                                                                                                                                                                                                                          |
| `useAsDropdown(containerRef)` | `{ isOpen, toggle, close, select }`                                                                                        | Click-outside-aware dropdown state.                                                                                                                                                                                                                                                                                                |
| `useAsOptionalAddFlow(opts)`  | `{ composeAction, runAndFocusNew }`                                                                                        | Choreograph "enable optional + add + focus first new field".                                                                                                                                                                                                                                                                       |
| `useAsTriStateCheckbox(opts)` | `{ checked, indeterminate, inputRef, onChange }`                                                                           | Boolean field whose model may be `undefined` (technical; business: `modelValue: () => model.value ?? false`).                                                                                                                                                                                                                      |
| `useAsDate(opts)`             | `{ inputType, displayValue, setFromInput }`                                                                                | HTML5 date / datetime / time mechanics; pass `prop: field.prop` so an unset `string.date` commits text (0.1.205+). Text commits follow the STORED type (0.1.211+, also `T \| null`): `string.isoDate` → ISO instant `…Z` (was zone-less text its pattern refused), `string.date` → `YYYY-MM-DD`, other strings → the input's text. |
| `useAsNumber(opts)`           | `{ decimalSeparator, displayValue, rawValue, setFromInput }`                                                               | Locale-aware single-input number control.                                                                                                                                                                                                                                                                                          |
| `useAsDecimal(opts)`          | `{ scale, storageScale, decimalSeparator, thousandsSeparator, displayValue, rawValue, parts, setFromInput, setFromParts }` | Decimal mechanics; never cuts a stored digit (0.1.208+).                                                                                                                                                                                                                                                                           |
| `useAsDualInput(opts)`        | Integer/decimal half input refs + handlers                                                                                 | Bank-UX two-input pattern (integer + decimal halves).                                                                                                                                                                                                                                                                              |
| `useAsExternalErrors(opts)`   | `{ effective, formError, isFormDismissed, dismissAt, dismissForm, reset }`                                                 | Manage server errors with local dismissal (used internally by useAsForm).                                                                                                                                                                                                                                                          |
| `useAsNestedSectionsStore()`  | `AsNestedSectionsStore \| undefined`                                                                                       | Read the open/closed registry for collapsible sections.                                                                                                                                                                                                                                                                            |
| `useAsUnionVariant()`         | `TAsUnionContext \| undefined`                                                                                             | Consume and clear the union variant picker injection inside a custom variant renderer.                                                                                                                                                                                                                                             |
| `useAsVisibleFields(fields)`  | `ComputedRef<FormFieldDef[]>`                                                                                              | [Container renderer](#container-renderers-custom-section-shells): partition out hidden children (`@ui.form.hidden` + `fn.hidden`).                                                                                                                                                                                                 |
| `useAsFieldScope()`           | `{ absolutePath, scopeFor, resolveProp }`                                                                                  | Container renderer: child path + custom-annotation resolution (static + `fn`).                                                                                                                                                                                                                                                     |
| `useAsOptionalField(field)`   | `{ optional, enabled, toggle }`                                                                                            | Container renderer: enable/clear an optional object child.                                                                                                                                                                                                                                                                         |
| `useAsLevel()`                | `ComputedRef<number>`                                                                                                      | Read structured-field nesting level (odd=section / even=island).                                                                                                                                                                                                                                                                   |
| `provideAsNestedLevel(n=1)`   | `void`                                                                                                                     | Bump nesting level RELATIVE to parent for a mounted-children subtree.                                                                                                                                                                                                                                                              |

## Container renderers (custom section shells)

A `@ui.form.component` on a **structured (object) field** replaces that field's whole section chrome (the stock `AsObject` collapsible). The component gets the object's `FormObjectFieldDef` on `props.field` and re-renders the children itself — tabbed shell, side-nav, wizard, split. Children stay first-class fields (data binding, validation, path, level alternation) as long as you route them back through `AsIterator` / `AsField`.

AsField already provides two things to the custom component's subtree: `PATH_PREFIX_KEY` = the object's **absolute path**, and `LEVEL_KEY` = the object's **level**. So an `AsIterator` with no `:path-prefix` / `:levels` re-renders the object's own direct children exactly as `AsObject` would.

Primitives (all exported from `@atscript/vue-form`):

| Primitive                          | Signature / returns                                                              | Use                                                                                                                                                                                                |
| ---------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useAsVisibleFields(fields)`       | `(MaybeRefOrGetter<FormFieldDef[] \| undefined>) => ComputedRef<FormFieldDef[]>` | Partition out hidden children. Static `@ui.form.hidden` hides unconditionally; `@ui.form.fn.hidden` resolved against live scope. Subscribes to form data only when some child carries `fn.hidden`. |
| `useAsFieldScope()`                | `{ absolutePath, scopeFor, resolveProp }`                                        | Child path + annotation resolution. Plain functions — wrap in your own `computed` for reactivity.                                                                                                  |
| `useAsOptionalField(field)`        | `{ optional: boolean, enabled: ComputedRef<boolean>, toggle(on): void }`         | Enable (annotated defaults) / clear (`undefined`) an optional object child. `toggle` emits the blur-committed `update` change; a no-op inside a locked field (0.1.208+). `null` counts as unset.   |
| `useAsLevel()`                     | `ComputedRef<number>`                                                            | Read current nesting level (`-1` outside a structured field; root struct = `0`). Drives odd=section / even=island.                                                                                 |
| `provideAsNestedLevel(levels = 1)` | `void`                                                                           | Bump level RELATIVE to parent for the current subtree. Call it when your chrome absorbs a structural section and mounts children directly.                                                         |

`useAsFieldScope()` returns:

- `absolutePath(field)` → current prefix joined with `field.path`.
- `scopeFor(field, { withEntry? })` → fn scope `{ v, data, context }` with `v` at the child's abs path; `withEntry` layers the evaluated field `entry` (display fns take entry scope, constraint fns take bare — AsField's dual-scope pattern). 0.1.208+: the SAME `entry` AsField builds and a `@ui.form.validate` rule gets — one builder, see [dynamic-fields.md](dynamic-fields.md#tfnscope).
- `resolveProp<T>(field, fnKey?, staticKey?, opts?)` → resolve a custom annotation pair, presence-gated like AsField: neither key → `undefined` (no reactive read); only static → inert scope; `fn` present → full reactive scope. For tab icons, group keys, layout hints on children.

`AsIterator` props for re-rendering a slice:

| Prop           | Effect                                                                                                                                                |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `:def`         | The `FormDef` to iterate. Object you replaced: `(props.field as FormObjectFieldDef).objectDef`. Descend into a child object: pass its `.objectDef`.   |
| `:fields`      | Explicit field list overriding `def.fields` — feed a precomputed partition (visible leaves, one tab's children).                                      |
| `:path-prefix` | Dotted segment prepended to children's paths. When `:def` is a child object's `.objectDef`, set `:path-prefix="child.name"`. Identity / non-reactive. |
| `:levels`      | Sugar for `provideAsNestedLevel(n)` scoped to these children. Identity / non-reactive.                                                                |

**Level rule.** When your chrome stands in for a structural section — you render a child object's fields directly instead of letting it render its own section — the children land one level too shallow and break alternation. Bump with `provideAsNestedLevel(1)` (or `AsIterator :levels="1"`) per absorbed section level. The bump is **relative**, so the renderer is correct at any depth.

> **BREAKING:** `provideAsNestedLevel` was **absolute**, now **relative** (`parent + levels`, `levels` default `1`). A `provideAsNestedLevel(1)` call at root is unchanged; nested it now computes the correct (not shallow) level.

**`fn` resolution needs the dynamic resolver.** `@ui.form.fn.hidden` in `useAsVisibleFields`, and any `fn` key in `resolveProp`, only evaluate when `installDynamicResolver()` from `@atscript/ui-fns` ran at startup. Static keys resolve either way.

**Delegate arrays/unions to `<AsField>`.** Don't hand-layout array/union children — `<AsField :field="child" />` carries add/remove (honoring `@expect.minLength`/`.maxLength`), per-item variant pickers, and the within-mount variant stash for free. It reads the same provided prefix + level, so no extra props.

**Chrome extras (already public):** `useAsDescendantErrorCounts()` → `Map<absolutePath, count>` to badge tabs/nav items; `useAsNestedSectionsStore()` → shared expand/collapse registry. Both covered in [structural-fields.md](structural-fields.md#provideasnestedsectionsstore--useasnestedsectionsstore).

Tabbed-shell skeleton:

```vue
<script setup lang="ts">
import { computed, ref } from "vue";
import {
  AsIterator,
  useAsVisibleFields,
  useAsFieldScope,
  type TAsComponentProps,
} from "@atscript/vue-form";
import {
  isObjectField,
  META_LABEL,
  UI_FORM_FN_LABEL,
  type FormFieldDef,
  type FormObjectFieldDef,
} from "@atscript/ui";

const props = defineProps<TAsComponentProps>();
const objectDef = computed(() => (props.field as FormObjectFieldDef).objectDef);
const visible = useAsVisibleFields(() => objectDef.value.fields);
const tabs = computed(() => visible.value.filter(isObjectField));
const leaves = computed(() => visible.value.filter((f) => !isObjectField(f)));
const { resolveProp } = useAsFieldScope();
const tabLabel = (f: FormFieldDef) =>
  resolveProp<string>(f, UI_FORM_FN_LABEL, META_LABEL) ?? f.name;
const active = ref(0);
</script>

<template>
  <div :class="props.class">
    <AsIterator v-if="leaves.length" :def="objectDef" :fields="leaves" />
    <nav role="tablist">
      <button
        v-for="(t, i) of tabs"
        :key="t.path"
        type="button"
        role="tab"
        :aria-selected="i === active"
        @click="active = i"
      >
        {{ tabLabel(t) }}
      </button>
    </nav>
    <AsIterator
      v-if="tabs[active]"
      :def="(tabs[active] as FormObjectFieldDef).objectDef"
      :path-prefix="tabs[active].name"
      :levels="1"
    />
  </div>
</template>
```

Bare root → bind `:class="props.class"` for grid placement. Framework-agnostic helpers `joinPath`, `hasFieldMeta`, `isFieldHidden` are also re-exported from `@atscript/vue-form` for container code.

## Grid layout

Every `AsObject` renders a 12-column CSS grid; fields default to the full row. Two annotations set the footprint:

```atscript
@ui.form.grid.colSpan '6'          // columns: '1'..'12' or aliases 'full' (12), 'half' (6), 'third' (4)
@ui.form.grid.rowSpan '2'          // rows: positive numeric strings only, no aliases
@ui.form.grid.colSpan '4', '6'     // optional 2nd arg = span on narrow containers
```

| Rule                                                                                                                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Invalid values (`'0'`, negatives, decimals, unknown aliases) silently fall back to the default (col 12 / row 1).                                                                                                                        |
| Responsiveness is **container-query** driven, not viewport: `as-narrow:` compiles to `@container as-grid (max-width: 480px)`. The grid registers `container-name: as-grid` via the `as-form-grid` shortcut.                             |
| Narrow span defaults to `'12'` (auto-stack) regardless of desktop span — never write `'6', '12'` by hand. The narrow 2nd arg exists to opt into something other than full-width.                                                        |
| A nested `AsObject` re-checks its **own** width: a `colSpan '6'` struct whose inner field is `colSpan '6'` auto-stacks on desktop because the inner container is `< 480px`.                                                             |
| `col-span-1..12` / `row-span-1..6` (+ `as-narrow:` flavours) are pre-safelisted by `@atscript/ui-styles` — arbitrary spans need no preset edits.                                                                                        |
| The generated classes ride on the `class` prop — a custom component with a bare root MUST bind `:class="props.class"` or the spans are silently dropped (see the callout in [TAsComponentProps contract](#tascomponentprops-contract)). |

Docs: https://ui.atscript.dev/forms/grid-layout

## Locale & currency

Provide the locale once at the root of your app (or inside a layout above forms):

```typescript
import { provideAsLocale } from "@atscript/vue-form";

provideAsLocale(() => userPrefs.value?.language); // BCP-47, e.g. "en-GB", "de-DE"
```

The signature accepts a getter so reactive sources don't need wrapping in computeds.

`useAsLocale()` inside any component returns `{ locale: ComputedRef<string | undefined>, t }` (`t` = built-in UI texts; `provideAsLocale(getter, translate?)` — see the atscript-ui skill's `i18n.md`). AsDecimal / AsNumber use it for `Intl.NumberFormat`-driven separators.

### Currency

```atscript
// Literal — one fixed currency (currency annotations require `decimal`):
@db.amount.currency 'EUR'
amount: decimal

// Sibling-driven:
currencyCode: string
@db.amount.currency.ref 'currencyCode'
lineTotal: decimal
```

AsField resolves the chain at setup: literal wins, else sibling-ref. AsDecimal then renders the locale-narrow currency symbol as the prefix.

### Units

```atscript
@db.unit 'kg'
weight: number

// Sibling-driven:
unitCode: string
@db.unit.ref 'unitCode'
netWeight: number
```

Resolved by the same chain; rendered as the suffix.

### Precision

```atscript
@db.column.precision 10, 2   // precision, scale — 10 total digits, 2 after the decimal
amount: number
```

`scale` is exposed to components as `precisionScale` (storage cap). The `scale` prop (`resolveMeasurement` from `@atscript/ui` — table cells use the same rule, 0.1.208+) is `min(currencyDecimals, precisionScale)` when a currency is resolved, else `precisionScale`. `useAsDecimal` shows and edits at it widened to the digits the stored value holds, up to `precisionScale` (no cap without one) — a stored digit is never cut (0.1.208+): `0.1234` in a `USD` field of scale `4` stays `0.1234`, an edit keeps four digits, a new value pads to `2`; only a currency switched on an existing amount re-rounds it (a load bringing amount + currency together keeps the amount).

AsField hands these as plain props on `TAsComponentProps` — your custom component reads them like any other prop without touching annotations.

### Decimal helpers

When writing a custom decimal renderer (or formatting decimals in a cell), `@atscript/ui` exposes the storage-string-safe primitives the built-in `AsDecimal` uses. Storage values are strings so DB-precision decimals never bounce through floats.

```ts
import {
  enforceScale,
  parseDecimalInput,
  formatDecimalForDisplay,
  getCurrencyDisplayParts,
} from "@atscript/ui";

const normalized = enforceScale("123.4567", 2); // "123.45"
const stored = parseDecimalInput("1 234,56", "de-DE"); // "1234.56" (locale-aware) or null
const display = formatDecimalForDisplay({
  value: stored ?? "0",
  scale: 2,
  locale: "de-DE",
  useGrouping: true,
});
const { symbol, position } = getCurrencyDisplayParts("EUR", "de-DE"); // { symbol: "€", position: "suffix" }
```

`parseDecimalInput` returns `null` on garbage input; `formatDecimalForDisplay` accepts `{ value, scale?, locale?, currency?, unit?, useGrouping? }` (`scale` pads and cuts; with a `currency` it only pads — money is never cut, 0.1.208+). Use these instead of `Intl.NumberFormat` directly when you need to round-trip through a string-typed model and preserve the user's locale for separators.
