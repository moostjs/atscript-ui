---
description: Show at a glance which fields of a form the user has changed - the built-in bar and how to restyle it, a visible badge, marks in your own components, and what a screen reader says.
---

# Mark Changed Fields

On a long form users want to see what they have touched before they save. With [change tracking](./change-tracking) on, every changed field has a thin bar at its left side. There is nothing to add:

::: picture
![A form with blue bars at the left side of the field Due, of the section "Ship to" and of the list "Send a copy to". The titles of both sections are blue too. The field Contact has no bar.](/pictures/forms-changed.webp)

Three changes that are not saved yet.

1. **A field.**
2. **A section**, when something in it has changed. Its title has the color too.
3. **A list**, as a whole.

:::

A field is marked when its value differs from the loaded one, and a section when something in it does. The mark goes away when the old value is back, and after a save.

::: tip Lists are marked as a whole
In a list of order lines the list gets the mark, not the single row.
:::

## Change the bar {#the-default-marker-and-how-to-restyle-it}

The bar belongs to the styles `as-default-field`, for a field, and `as-collapsible-section`, for a section. Replace it, or clear it with an empty text:

```ts
// src/changed-styles.ts
import { defineShortcuts } from "@atscript/ui-styles";
import { replaceShortcut } from "vunor/theme";

export const changedStyles = defineShortcuts({
  "as-default-field": {
    // a wider bar in the color for warnings
    "[&:is([data-dirty])]:before:": replaceShortcut(
      'content-[""] absolute left-[-0.4em] top-0 bottom-0 w-[0.25em] rounded-full scope-warn bg-current-hl',
    ),
  },
  "as-collapsible-section": {
    // no bar at sections
    "[&:is([data-dirty])]:before:": "",
  },
});
```

Merge it in `uno.config.ts`, after ours: see [Override a style](/styling/shortcuts#overriding-a-built-in-as-shortcut).

`scope-warn` takes the color for warnings, and `bg-current-hl` paints with it: see [Colours](https://vunor.atscript.dev/guide/colors#shades) of Vunor. `replaceShortcut()` puts your classes [in place of ours](https://vunor.atscript.dev/guide/custom-styles#remove-or-replace), where a plain text would only add them.

With CSS of your own, use the attribute: `data-dirty` is on the element of a changed field and of a changed section.

## A badge with a word {#a-visible-changed-badge}

Below a changed field there is already the word "Modified", for screen readers only. Make it visible:

```ts
// src/changed-styles.ts
import { defineShortcuts } from "@atscript/ui-styles";
import { replaceShortcut } from "vunor/theme";

export const changedStyles = defineShortcuts({
  "as-field-status": replaceShortcut(
    "scope-primary bg-current-hl/10 text-current-hl text-callout font-600 rounded-base px-$xs",
  ),
  // the badge is enough
  "as-default-field": { "[&:is([data-dirty])]:before:": "" },
});
```

`text-callout` is a [text style](https://vunor.atscript.dev/guide/typography#the-styles) of the theme, and `$xs` one of its [gaps](https://vunor.atscript.dev/guide/spacing). The word is the text `UI_FORM_MODIFIED` of your [translations](/guide/i18n). Sections have no such word, so leave them their bar.

## What a screen reader says {#announcing-it-to-screen-readers}

The word "Modified" is read together with the description or the error when the focus comes to the field. A color alone would say nothing there. So if you replace the area below the input, keep the `id` on your own element: the input refers to it.

::: vue

```vue
<!-- src/NoteField.vue -->
<script setup lang="ts">
import { AsFieldShell, type TAsComponentProps } from "@atscript/vue-form";

const props = defineProps<TAsComponentProps<string>>();
</script>

<template>
  <AsFieldShell v-bind="props">
    <template #default="{ inputId }">
      <textarea
        :id="inputId"
        v-model="props.model.value"
        :aria-describedby="props.ariaDescribedBy"
        :disabled="props.disabled"
        :readonly="props.readonly"
        @blur="props.onBlur"
      />
    </template>
    <template #status="{ isDirty, error, hint, statusId }">
      <div v-if="error || hint" class="as-error-slot">{{ error || hint }}</div>
      <strong v-if="isDirty" :id="statusId">Not saved yet</strong>
    </template>
  </AsFieldShell>
</template>
```

:::

::: react

```tsx fragment
<AsFieldShell
  {...props}
  renderStatus={({ isDirty, error, hint, statusId }) => (
    <>
      {(error || hint) && <div className="as-error-slot">{error || hint}</div>}
      {isDirty && <strong id={statusId}>Not saved yet</strong>}
    </>
  )}
>
  {/* your input */}
</AsFieldShell>
```

:::

`AsFieldShell` is the frame of label, message and input around [a field component of your own](./custom-components). The place for the title gets `isDirty` too.

## In your own components {#marking-changed-fields-per-field-dirty}

A field component has `isDirty` among its props. Anywhere else in the form, ask by the path, for example to mark a tab:

::: vue

```vue
<!-- src/AddressTab.vue -->
<script setup lang="ts">
import { useAsFormPatch } from "@atscript/vue-form";

const { isDirtyPath } = useAsFormPatch();
</script>

<template>
  <a href="#ship-to">Address{{ isDirtyPath("shipTo") ? " (changed)" : "" }}</a>
</template>
```

:::

::: react

```tsx
// src/address-tab.tsx
import { useAsFormState } from "@atscript/react-form";

export function AddressTab() {
  const isChanged = useAsFormState((state) => state.isDirtyPath("shipTo"));
  return <a href="#ship-to">Address{isChanged && " (changed)"}</a>;
}
```

Take it from `useAsFormState`, not from the handle of the form: only the first renders again after a change.

:::

| Path       | Is `true` when                                             |
| ---------- | ---------------------------------------------------------- |
| `"note"`   | the field has changed                                      |
| `"shipTo"` | anything in the object has changed                         |
| `"lines"`  | the list has changed. `"lines.0.pieces"` is always `false` |
| `""`       | anything in the form has changed                           |

### Sections of your own {#sections-light-up-too}

A [section of your own](./collapsible-sections) shows the bar when you pass `isDirty` on to `AsCollapsible`, as `:is-dirty="props.isDirty"` in Vue and `isDirty={isDirty}` in React.

## Next steps

- [Change Tracking](./change-tracking): the list of all changes, and the button to discard them.
- [Change the Style of a Part](/styling/shortcuts): the other styles of a field.
