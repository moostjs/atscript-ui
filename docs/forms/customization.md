# Customization

Every aspect of how a field renders is replaceable. Pick the smallest hammer
that fits — atscript-ui exposes four layered override mechanisms, from a
one-line global swap to a fully custom field render.

| Level | Scope                      | Use when                                              |
| ----- | -------------------------- | ----------------------------------------------------- |
| 1     | Global type swap           | Every field of a given type should use your component |
| 2     | Per-field named component  | One specific field needs a different widget           |
| 3     | Wrap with `AsFieldShell`   | Custom control, standard label/error chrome           |
| 4     | Full `AsForm` default slot | Take over the entire field-rendering loop             |

Mix as needed: a global swap for `text` plus a single per-field `'colorSwatch'`
override is normal.

## Level 1 — Global type swap

Pass a `:types` map to `<AsForm>`. The map's keys are the **built-in field
type ids** resolved by `<AsField>`:
`text`, `password`, `textarea`, `number`, `decimal`, `select`, `radio`,
`checkbox`, `multiselect`, `paragraph`, `action`, `object`, `array`,
`union`, `tuple`, `ref`, `date`, `datetime`, `time`.

```vue
<script setup lang="ts">
import { AsForm, createDefaultTypes, createAsFormDef } from "@atscript/vue-form";
import { ContactForm } from "./ContactForm.as";
import GrowingTextarea from "@/components/GrowingTextarea.vue";

const { def, formData } = createAsFormDef(ContactForm);

const types = {
  ...createDefaultTypes(),
  text: GrowingTextarea,
};
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" />
</template>
```

Every `string` field on the form now renders with `GrowingTextarea`. Other
types are untouched.

`createDefaultTypes()` returns a freshly-built map of the built-in defaults
(`AsInput`, `AsSelect`, …). Always spread it — the map shape is required by
`TAsTypeComponents`.

To **flip one specific field** to a different built-in renderer without
replacing the whole types map, use `@ui.form.type` (or the cross-cutting
`@ui.type`). The value must be one of the built-in ids above — `@ui.form.type`
is a _built-in renderer dispatcher_, not a place to wire custom components.

```atscript
@meta.label 'Bio'
@ui.form.type 'textarea'
bio: string

@meta.label 'Confirm password'
@ui.form.type 'password'
confirm: string
```

For anything outside the built-in id list — your own widgets, design-system
components, third-party pickers — jump to Level 2.

## Level 2 — Per-field named component

`@ui.form.component` is the dedicated mechanism for custom renderers. Tag the
field with a name, then register that name in the `:components` map:

```atscript
@meta.label 'Rating'
@ui.form.component 'stars'
rating: number

@meta.label 'Brand color'
@ui.form.component 'color-swatch'
brandColor: string

@meta.label 'Tags'
@ui.form.component 'tag-input'
@ui.form.label.singular 'tag'
tags: string[]
```

```vue
<script setup lang="ts">
import { StarRating, ColorSwatch, TagInput } from "@/components/custom";

const components = {
  stars: StarRating,
  "color-swatch": ColorSwatch,
  "tag-input": TagInput,
};
</script>

<template>
  <AsForm :def="def" :form-data="formData" :components="components" />
</template>
```

`<AsField>`, a union's active variant and a table cell resolve their component
in one order — [`resolveComponent`](/api/ui#misc-utilities):
`@ui.form.component 'name'` in `components`, else `@ui.form.type 'name'` (a
built-in id) or the structural type (`'text'`, `'number'`, …) in `types`. The
name is on the field's def (`FormFieldDef.component`): a renderer
of your own calls `resolveComponent(field, { components, types })`.

:::tip Convention
The `:types` map is reserved for **built-in renderer ids**. Custom
components always go through `@ui.form.component` + the `:components` map.
The same rule applies to `@ui.type` / `@ui.table.type` — built-ins only.
:::

## Level 3 — Wrap with `AsFieldShell`

When you want a custom control but the standard label / description / error /
optional-toggle chrome should stay consistent with the rest of the form,
compose your widget inside `<AsFieldShell>`. The shell is the same wrapper the
built-in defaults use; it consumes the full `TAsComponentProps` contract via
`v-bind="$props"` and exposes a `default` slot with the resolved `inputId`.

```vue
<script setup lang="ts">
import { AsFieldShell, type TAsComponentProps } from "@atscript/vue-form";

const props = defineProps<TAsComponentProps<string | null | undefined>>();

const PALETTE = ["#ef4444", "#f97316", "#facc15", "#22c55e", "#0ea5e9"];

function pick(hex: string): void {
  props.model.value = hex;
}
</script>

<template>
  <AsFieldShell v-bind="$props" data-testid="color-swatch">
    <template #default="{ inputId }">
      <div role="radiogroup" :aria-label="label || name" :aria-describedby="ariaDescribedBy">
        <button
          v-for="(hex, idx) in PALETTE"
          :key="hex"
          :id="idx === 0 ? inputId : undefined"
          type="button"
          :style="{ backgroundColor: hex }"
          :aria-checked="model.value === hex"
          role="radio"
          :disabled="disabled"
          @click="pick(hex)"
        />
      </div>
    </template>
  </AsFieldShell>
</template>
```

What you get for free by wrapping with `AsFieldShell`:

- Label (`@meta.label` / `@ui.form.fn.label`)
- Description (`@meta.description` / `@ui.form.fn.description`)
- Hint text (`@ui.form.hint` / `@ui.form.fn.hint`)
- Error message and `scope-error` styling
- Optional-field toggle (`onToggleOptional`) — the "Not set" placeholder and
  unset × of a technical optional field (`optionalMode`)
- `aria-describedby` wiring via `errorId` / `descId` / `statusId`
- The `data-dirty` change-tracking hook and its screen-reader status node

### `AsFieldShell` slots

| Slot          | Scope                                                         | Renders                                      |
| ------------- | ------------------------------------------------------------- | -------------------------------------------- |
| `default`     | `inputId`, `errorId`, `descId`                                | Your control                                 |
| `header`      | `inputId`, `descId`, `optionalEnabled`, `isDirty`, `statusId` | Replaces the label row content               |
| `after-input` | `descId`                                                      | Extra chrome directly under the control      |
| `status`      | `isDirty`, `error`, `hint`, `statusId`, `inputId`             | The footer's error/hint + dirty announcement |

The default `status` content is the error/hint block plus a visually hidden
"Modified" node — see
[Change tracking](/forms/change-tracking#announcing-it-to-screen-readers) for
the override recipe.

`optionalEnabled` on `header` is `true` while the field shows your control:
always, except for an unset optional field in the
[technical mode](/forms/validation#optional-fields), which shows its "Not
set" placeholder instead.

A technical optional field the user just emptied keeps your control on screen
while focus is inside the `default` slot's row; meanwhile `optionalEnabled`
on `header` stays `true` and `isDirty` on `header` / `status` does not turn
off. The "Not set" placeholder shows once focus leaves — see
[Technical mode](/forms/validation#technical-mode-the-tri-state).

`ColorSwatch.vue`, `StarRating.vue`, `TagInput.vue`,
`NumberStepper.vue`, and `GrowingTextarea.vue` are typical working
examples of this pattern.

## Level 4 — Default slot of `AsForm`

The default slot of `<AsForm>` (well, technically the body content — the field
loop is `<AsField :field="def.rootField" />` inside the form template) lets you
take over rendering entirely. In practice this means: don't use the default
slot. Instead, build your own root component that calls `useAsForm()` directly
and renders the field tree however you want.

```vue
<script setup lang="ts">
import { useAsForm, AsField } from "@atscript/vue-form";
import { getFieldMeta, META_LABEL } from "@atscript/ui";
import { computed } from "vue";

const props = defineProps<{ def; formData; types }>();

const form = useAsForm({
  def: () => props.def,
  formData: () => props.formData,
  types: () => props.types,
});

// Resolve the root form title from the type's `@meta.label`.
const title = computed(() => getFieldMeta(props.def.type, META_LABEL) as string | undefined);
</script>

<template>
  <form @submit.prevent="form.onSubmit">
    <MyCustomHeader :title="title" />
    <AsField
      v-for="field in def.fields"
      :key="`${form.remountKey.value}:${field.path}`"
      :field="field"
    />
    <MySubmitFooter :disabled="form.submitDisabled.value">
      {{ form.submitText.value }}
    </MySubmitFooter>
  </form>
</template>
```

`def.fields` is the flat list of root-level child fields; for the
header label you can also render `<AsField :field="def.rootField" />`
and let `AsForm`'s default chrome resolve the title for you.

### Fields by name

To put the fields where you want them, take each one by its name with
[`fieldOf`](/api/ui#fieldof-def-path) instead of looping over `def.fields`:

```vue
<script setup lang="ts">
import { AsField, createAsFormDef, createDefaultTypes, useAsForm } from "@atscript/vue-form";
import { fieldOf } from "@atscript/ui";
import { Contact } from "../forms/contact.as";

const { def, formData } = createAsFormDef(Contact);
const types = createDefaultTypes();
const form = useAsForm({ def: () => def, formData: () => formData, types: () => types });
</script>

<template>
  <form :key="form.remountKey.value" @submit.prevent="form.onSubmit">
    <div class="names">
      <AsField :field="fieldOf(def, 'firstName')" />
      <AsField :field="fieldOf(def, 'lastName')" />
    </div>
    <AsField :field="fieldOf(def, 'email')" />
    <button>Save</button>
  </form>
</template>
```

A misspelled name is a type error, and an error in the console that lists the
form's fields. A field you leave out is still validated: its error blocks the
submit, so show it (`@error`, or the form's own error) or leave out only fields
that are optional.

### Remounting the fields

Bind `form.remountKey` into the fields' `key`, as above.
`reset()` and `revert()` bump it so the fields mount afresh, as does a `def` of another
form (with change tracking on, also a data swap that lands another union variant). Without it, a union
keeps showing the variant it had before the reset while its data holds
another one, and a picker keeps its typed search.

The remount also removes whatever element had focus inside the fields.
`<AsForm>` then moves focus to the first field control (see
[What `reset()` does](/forms/validation#what-reset-does)); `form.reset()`
and `form.revert()` leave focus alone, because your root owns the DOM. To do the same,
note `document.activeElement` before `await form.reset()` and, if it was
inside your root and after `await nextTick()` is no longer in the document or
is disabled (a Reset button bound to `isDirty`), focus your first field's
control (a checkbox or radio counts).

A root that freezes itself while busy — `inert` on its `<form>`, or a
submit button disabled by `form.submitDisabled` — loses keyboard focus the
same way. Pass the busy flag to `useAsForm` as `loading` (it disables the
submit), bind `inert` and a template ref on the `<form>`, and call
`useAsBusyFocus` with both to get [`<AsForm>`'s `loading` rule](#hide-props).
The additions to the root above:

```vue
<script setup lang="ts">
import { useAsBusyFocus, useAsForm } from "@atscript/vue-form";
import { ref } from "vue";

const props = defineProps<{ def; formData; types; loading?: boolean }>();

const form = useAsForm({
  // …def, formData, types as above
  loading: () => props.loading,
});

const formEl = ref<HTMLFormElement>();
useAsBusyFocus(
  () => formEl.value,
  () => props.loading,
);
</script>

<template>
  <form ref="formEl" :inert="loading" @submit.prevent="form.onSubmit">…</form>
</template>
```

`form.onSubmit()` emits `submit` / `error` through `emits` and also returns
the outcome, `{ ok: true, data }` or `{ ok: false, errors }` (see
[The outcome of `submit()`](/forms/validation#the-outcome-of-submit)).
A root that renders its own inputs with `useAsField()` and no `<AsField>` can
leave `types` out. A root of your own renders the
form-level banner too: `form.formError` and `form.hiddenErrors`, the errors of
hidden fields (see
[Errors of hidden fields](/forms/validation#errors-of-hidden-fields)).

For lower-level access — replacing `<AsField>` itself with your own per-field
component that calls `useAsField()` — see
[Custom field components](/forms/custom-components).

## Slots & the `slotProps` bag

Short of taking over the whole render loop, `<AsForm>` exposes named slots for
the chrome around the field tree — header, footer, error banner, submit button,
loading overlay. Every one receives the **same unified `slotProps` bag**, so you
can read form state from any slot without prop drilling.

The bag — the form's title and description, its data and errors, `submit`,
`action(name)` (fire a declared form action), `reset` /
`revert`, the error controls, the change-tracking surface, `displayText` — is
typed in the [`useAsForm` return](/api/vue-form#useasform-options).

Slot list (each gets the bag, plus the extras noted):

| Slot           | Extra scope props    | Renders                         |
| -------------- | -------------------- | ------------------------------- |
| `form.header`  | —                    | Above the field tree            |
| `form.before`  | —                    | Inside the form, above fields   |
| `form.after`   | —                    | Inside the form, below fields   |
| `form.error`   | `message`, `dismiss` | Form-level error banner         |
| `form.submit`  | `text`               | The submit button               |
| `form.footer`  | —                    | Below the submit row            |
| `form.loading` | —                    | Contents of the loading overlay |

The `form.error` slot renders while the form has a form-level error
(`message`, the bag's `formError`) or errors of hidden fields (the bag's
`hiddenErrors`): `message` is `undefined` when only hidden
fields err. See [Errors of hidden fields](/forms/validation#errors-of-hidden-fields).

```vue
<template>
  <AsForm :def="def" :form-data="formData" :types="types">
    <template #form.header="{ title, description }">
      <h2 class="as-form-title">{{ title }}</h2>
      <p v-if="description" class="as-form-description">{{ description }}</p>
    </template>
  </AsForm>
</template>
```

### Hide props

Three booleans on `<AsForm>` control the default chrome:

- **`hideRootTitle`** — suppress the root field's title (use when the host
  chrome already shows the form's `@meta.label`, e.g. a dialog header) — this
  hides the title only; the field's `@meta.description` still renders. There is
  no built-in switch to hide both; render your own header via the `form.header`
  slot if you need full control.
- **`hideSubmit`** — suppress the default submit button (use when the host owns
  the submit affordance).
- **`loading`** — freeze the form: the body becomes `inert` and a loading
  overlay paints over the whole form area. `<AsWfForm>` wires this to its
  server round-trip. `inert` takes keyboard focus away from the element that
  had it; when `loading` turns off and focus is free, it goes back to that
  element, or — when the element is gone or refuses focus — to the first field
  control the user can edit, an invalid one (`aria-invalid="true"`) first
  (read-only, disabled, hidden and `tabindex="-1"` controls skipped). Focus is
  free on the page body or on an element around the form, such as a dialog's
  focus trap. When focus is already free as loading starts (a mouse click in
  Safari does not focus the button), the element of the form focused last
  counts as the one that had it, unless focus went outside the form since.
  Focus that was outside the form when loading started, or that moved
  elsewhere meanwhile, is never pulled into the form.

::: warning Empty slot ≠ hidden
Vue 3 treats an empty `<template #form.submit />` as **"slot provided"**, which
suppresses the default button's fallback content but still renders the slot
wrapper. To actually drop the default submit button, use the `hideSubmit` prop —
not an empty slot.
:::

### Restyling the chrome

To restyle (not replace) the header, footer, submit, or error banner, override
their `as-*` shortcuts — `as-form-title`, `as-form-description`, `as-submit-btn`,
`as-form-error` — instead of writing a slot. See
[Overriding a built-in `as-*` shortcut](/styling/shortcuts#overriding-a-built-in-as-shortcut).

## Worked example — combining levels

A page can run two forms side-by-side to exercise multiple override
mechanisms.

**Section A** uses Level 1 — every `string` field on the form picks up
`GrowingTextarea` via the types map:

```typescript
const typesA = { ...createDefaultTypes(), text: GrowingTextarea };
```

**Section B** uses Levels 1 + 2 — `bio` is flipped to the built-in `textarea`
renderer via `@ui.form.type`; the rest are `@ui.form.component '<name>'`
widget swaps routed through the components map. `displayName: string` has no
annotation and falls back to the default `text` renderer:

```typescript
const componentsB = {
  stepper: NumberStepper,
  stars: StarRating,
  "color-swatch": ColorSwatch,
  "tag-input": TagInput,
  "address-card": AddressCard,
  "rgb-picker": RgbPicker,
  "contact-card": ContactCard,
};
```

## Picking between `@ui.form.type` and `@ui.form.component`

| Annotation           | Looks up in   | Value space                               |
| -------------------- | ------------- | ----------------------------------------- |
| `@ui.form.type`      | `:types`      | Built-in ids only (`text`, `textarea`, …) |
| `@ui.form.component` | `:components` | Any custom name you register              |

Rule of thumb:

- Use **`@ui.form.type`** to flip between built-in renderers — render a
  `string` as `textarea` / `password`, force a `number` field to use the
  `decimal` input, etc.
- Use **`@ui.form.component`** for every custom widget — your design system's
  date range picker, a domain-specific color swatch, a tag input, an
  address card.

The runtime resolver itself is open-ended — you _can_ stuff a custom name
into `@ui.form.type` and it will be looked up in `:types`. Reserving the
types map for built-ins is the convention: schemas read more predictably and
a future cleanup of unused custom entries is less likely to accidentally
unhook a field.

## Next steps

- [Custom field components](/forms/custom-components) — the `TAsComponentProps` contract in detail
- [Locale & currency](/forms/locale) — common composables for custom date/decimal widgets
- [Validation](/forms/validation) — how errors reach your custom widget
