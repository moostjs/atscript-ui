# Customization

Every aspect of how a field renders is replaceable. Pick the smallest hammer
that fits — atscript-ui exposes four layered override mechanisms, from a
one-line global swap to a fully custom field render.

| Level | Scope                     | Use when                                              |
| ----- | ------------------------- | ----------------------------------------------------- |
| 1     | Global type swap          | Every field of a given type should use your component |
| 2     | Per-field named component | One specific field needs a different widget           |
| 3     | Wrap with `AsFieldShell`  | Custom control, standard label/error chrome           |
| 4     | A form root of your own   | Take over the entire field-rendering loop             |

Mix as needed: a global swap for `text` plus a single per-field `'colorSwatch'`
override is normal.

## Level 1 — Global type swap

Pass a `types` map to `<AsForm>`. The map's keys are the **built-in field
type ids** resolved by `<AsField>`:
`text`, `password`, `textarea`, `number`, `decimal`, `select`, `radio`,
`checkbox`, `multiselect`, `paragraph`, `action`, `object`, `array`,
`union`, `tuple`, `ref`, `date`, `datetime`, `time`.

::: vue

```vue
<script setup lang="ts">
import { AsForm, createDefaultTypes, createAsFormDef } from "@atscript/vue-form";
import { Contact } from "./contact.as";
import GrowingTextarea from "@/components/GrowingTextarea.vue";

const { def, formData } = createAsFormDef(Contact);

const types = {
  ...createDefaultTypes(),
  text: GrowingTextarea,
};
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" />
</template>
```

:::

::: react

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { Contact } from "./contact.as";
import { GrowingTextarea } from "./growing-textarea";

const types = { ...createDefaultTypes(), text: GrowingTextarea };

export function ContactForm() {
  const { def, formData } = useAsFormDef(Contact);
  return <AsForm def={def} formData={formData} types={types} />;
}
```

:::

Every `string` field on the form now renders with `GrowingTextarea`. Other
types are untouched.

`createDefaultTypes()` returns a freshly-built map of the built-in defaults
(`AsInput`, `AsSelect`, …). Spread it, so that every type keeps a component.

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
field with a name, then register that name in the `components` map:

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

::: vue

```vue fragment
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

:::

::: react

```tsx fragment
import { ColorSwatch, StarRating, TagInput } from "./custom";

const components = { stars: StarRating, "color-swatch": ColorSwatch, "tag-input": TagInput };

<AsForm def={def} formData={formData} types={types} components={components} />;
```

:::

`<AsField>`, a union's active variant and a table cell resolve their component
in one order — [`resolveComponent`](/api/ui#misc-utilities):
`@ui.form.component 'name'` in `components`, else `@ui.form.type 'name'` (a
built-in id) or the structural type (`'text'`, `'number'`, …) in `types`. The
name is on the field's def (`FormFieldDef.component`): a renderer
of your own calls `resolveComponent(field, { components, types })`.

:::tip Convention
The `types` map is reserved for **built-in renderer ids**. Custom
components always go through `@ui.form.component` + the `components` map.
The same rule applies to `@ui.type` / `@ui.table.type` — built-ins only.
:::

## Level 3 — Wrap with `AsFieldShell`

When you want a custom control but the standard label / description / error /
optional-toggle chrome should stay consistent with the rest of the form,
compose your widget inside `<AsFieldShell>`. The shell is the same wrapper the
built-in defaults use, and it takes the props of the field as they are.

::: vue

It exposes a `default` slot with the resolved `inputId`:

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

:::

::: react

```tsx
import { AsFieldShell, useAsGroupUse, type TAsComponentProps } from "@atscript/react-form";

const PALETTE = ["#ef4444", "#f97316", "#facc15", "#22c55e", "#0ea5e9"];

export function ColorSwatch(props: TAsComponentProps<string>) {
  const { value, onChange, onBlur, inputId, disabled } = props;
  return (
    <AsFieldShell {...props}>
      <div
        {...useAsGroupUse(onBlur).groupProps}
        role="radiogroup"
        aria-label={props.label || props.name}
        aria-describedby={props.ariaDescribedBy}
      >
        {PALETTE.map((color, index) => (
          <button
            key={color}
            id={index === 0 ? inputId : undefined}
            type="button"
            role="radio"
            aria-checked={value === color}
            style={{ backgroundColor: color }}
            disabled={disabled}
            onClick={() => onChange(color)}
          />
        ))}
      </div>
    </AsFieldShell>
  );
}
```

:::

What you get for free by wrapping with `AsFieldShell`:

- Label (`@meta.label` / `@ui.form.fn.label`)
- Description (`@meta.description` / `@ui.form.fn.description`)
- Hint text (`@ui.form.hint` / `@ui.form.fn.hint`)
- Error message and `scope-error` styling
- Optional-field toggle (`onToggleOptional`) — the "Not set" placeholder and
  unset × of a technical optional field (`optionalMode`)
- `aria-describedby` wiring via `errorId` / `descId` / `statusId`
- The `data-dirty` change-tracking hook and its screen-reader status node

::: vue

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

:::

::: react

### Parts of `AsFieldShell`

| Prop           | What it does                                                             |
| -------------- | ------------------------------------------------------------------------ |
| `children`     | Your control                                                             |
| `renderHeader` | Instead of the label; gets `isDirty`, `statusId`, `error`, `hint`        |
| `renderStatus` | Instead of the error, the hint and the dirty announcement; gets the same |
| `afterInput`   | Below the control                                                        |
| `chromeless`   | Leaves out the label, the description, the unset button and "Not set"    |

Without `renderStatus`, the footer shows the error or the hint, and a visually hidden
"Modified" text for a changed field: see
[Change tracking](/forms/change-tracking#announcing-it-to-screen-readers).

:::

A technical optional field the user just emptied keeps your control on screen
while focus is inside its row; meanwhile `isDirty` does not turn
off. The "Not set" placeholder shows once focus leaves — see
[Technical mode](/forms/validation#technical-mode-the-tri-state).

Stars for a rating, a tag input, a number stepper or a textarea that grows
are typical components of this kind.

## Level 4 — A form root of your own

Write the `<form>` and its layout yourself, with our fields in it or with none:

::: vue

[Your Own UI with Vue](/forms/own-ui).

:::

::: react

[Your Own UI with React](/forms/own-ui-react).

:::

::: vue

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

:::

::: react

## Around the fields

Short of a form root of your own, `<AsForm>` has a prop for each part around the
fields. Each is a function that gets what the form shows and returns your markup.

| Prop            | Gets besides the state | Renders                                    |
| --------------- | ---------------------- | ------------------------------------------ |
| `renderHeader`  |                        | At the top of the form                     |
| `renderBefore`  |                        | Before the fields                          |
| `renderAfter`   |                        | After the fields                           |
| `renderError`   | `message`, `dismiss`   | Instead of the error banner                |
| `renderSubmit`  | `text`                 | Instead of the submit button               |
| `renderFooter`  |                        | At the bottom of the form                  |
| `renderLoading` |                        | Instead of the spinner over a loading form |

The state is what [`useAsFormState`](/api/react-form#useasformstate-select-form)
returns (title, data, errors, `disabled`, `isDirty`, …), with `submit`, `action`,
`reset`, `revert` and the `form` itself.

`renderError` is called while the form has an error of its own (`message`) or
errors of hidden fields (`hiddenErrors`); `message` is `undefined` when there are
only hidden ones. See [Errors of hidden fields](/forms/validation#errors-of-hidden-fields).

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { Contact } from "./contact.as";

const types = createDefaultTypes();

export function ContactForm() {
  const { def, formData } = useAsFormDef(Contact);
  return (
    <AsForm
      def={def}
      formData={formData}
      types={types}
      hideRootTitle
      renderHeader={({ title, description }) => (
        <>
          <h2 className="as-form-title">{title}</h2>
          {description && <p className="as-form-description">{description}</p>}
        </>
      )}
      renderSubmit={({ text, disabled, reset }) => (
        <>
          <button type="button" onClick={() => reset()}>
            Clear
          </button>
          <button disabled={disabled}>{text}</button>
        </>
      )}
    />
  );
}
```

These functions are called while the form renders, so they may be written in
place; hooks belong in a component, which the function can return.

:::

### Hide props

Three booleans on `<AsForm>` control the default chrome:

- **`hideRootTitle`** — suppress the root field's title (use when the host
  chrome already shows the form's `@meta.label`, e.g. a dialog header) — this
  hides the title only; the field's `@meta.description` still renders. There is
  no built-in switch to hide both; render your own header if you need full
  control.
- **`hideSubmit`** — suppress the default submit button (use when the host owns
  the submit affordance). A submit button of yours outside the form
  [names the form](/forms/actions#customising-the-submit-button), so that Enter
  in a field still submits.
- **`loading`** — freeze the form: the body becomes `inert`, a loading
  overlay paints over the whole form area, and nothing submits the form: no
  button outside it (`<button form="…">`), no `submit()`. `<AsWfForm>` wires
  this to its server round-trip. `inert` takes keyboard focus away from the element that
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

:::: vue

::: warning Empty slot ≠ hidden
Vue 3 treats an empty `<template #form.submit />` as **"slot provided"**, which
suppresses the default button's fallback content but still renders the slot
wrapper. To actually drop the default submit button, use the `hideSubmit` prop —
not an empty slot.
:::

::::

### Restyling the chrome

To restyle (not replace) the header, footer, submit, or error banner, override
their `as-*` shortcuts — `as-form-title`, `as-form-description`, `as-submit-btn`,
`as-form-error` — instead of writing your own. See
[Overriding a built-in `as-*` shortcut](/styling/shortcuts#overriding-a-built-in-as-shortcut).

## Worked example — combining levels

A page can run two forms side-by-side to exercise multiple override
mechanisms.

**Section A** uses Level 1 — every `string` field on the form picks up
`GrowingTextarea` via the types map:

```ts
const typesA = { ...createDefaultTypes(), text: GrowingTextarea };
```

**Section B** uses Levels 1 + 2 — `bio` is flipped to the built-in `textarea`
renderer via `@ui.form.type`; the rest are `@ui.form.component '<name>'`
widget swaps routed through the components map. `displayName: string` has no
annotation and falls back to the default `text` renderer:

```ts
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

| Annotation           | Looks up in  | Value space                               |
| -------------------- | ------------ | ----------------------------------------- |
| `@ui.form.type`      | `types`      | Built-in ids only (`text`, `textarea`, …) |
| `@ui.form.component` | `components` | Any custom name you register              |

Rule of thumb:

- Use **`@ui.form.type`** to flip between built-in renderers — render a
  `string` as `textarea` / `password`, force a `number` field to use the
  `decimal` input, etc.
- Use **`@ui.form.component`** for every custom widget — your design system's
  date range picker, a domain-specific color swatch, a tag input, an
  address card.

Names of your own belong to `@ui.form.component` and the `components` map alone;
`@ui.form.type`, `@ui.type` and the `types` map hold the built-in ids.

## Next steps

::: vue

- [Custom field components](/forms/custom-components) — the `TAsComponentProps` contract in detail

:::

::: react

- [Custom field components](/forms/custom-components-react) — the `TAsComponentProps` contract in detail

:::

- [Locale & currency](/forms/locale) — how dates and amounts are written
- [Validation](/forms/validation) — how errors reach your custom widget
