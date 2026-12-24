---
framework: vue
counterpart: /forms/own-ui-react
---

# Your Own UI with Vue

To take over rendering entirely, build your own root component that calls
`useAsForm()` directly and renders the field tree however you want. For less
than that (another component for a field, a header, a footer) see
[Customization](/forms/customization).

```vue
<script setup lang="ts">
import { useAsForm, AsField, type TAsTypeComponents } from "@atscript/vue-form";
import { getFieldMeta, META_LABEL, type FormDef } from "@atscript/ui";
import { computed } from "vue";

const props = defineProps<{ def: FormDef; formData: object; types: TAsTypeComponents }>();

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

## Fields by name

To put the fields where you want them, take each one by its name with
[`fieldOf`](/api/ui#fieldof-def-path) instead of looping over `def.fields`:

```vue
<script setup lang="ts">
import { AsField, createAsFormDef, createDefaultTypes, useAsForm } from "@atscript/vue-form";
import { fieldOf } from "@atscript/ui";
import { ContactCard } from "./contact-card.as";

const { def, formData } = createAsFormDef(ContactCard);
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

### In a grid of your own

A field brings the class of its width along: the full row, or what
`@ui.form.grid.colSpan` says. As a direct child of your own CSS grid it would take
the whole row there, so give each field an element of yours:

```vue
<div class="names">
  <div><AsField :field="fieldOf(def, 'firstName')" /></div>
  <div><AsField :field="fieldOf(def, 'lastName')" /></div>
</div>
```

To place the fields by their annotations instead, take our grid:
`<div class="as-form-grid">` with the fields as its children.

A nested object placed with `<AsField>` shows its title and its fields, without
the section that `<AsForm>` puts around them. For the sections, call
[`provideAsNestedLevel()`](/api/vue-form#provideasnestedlevel-levels)
in the component that calls `useAsForm`: it says that your markup stands for the
form's own level.

## Remounting the fields

Bind `form.remountKey` into the fields' `key`, as above.
`reset()` and `revert()` bump it so the fields mount afresh, as does a `def` of another
form (with change tracking on, also a `rebaseOnto()` that lands another union variant). Without it, a union
offers what its variants held before the reset, and a picker keeps its typed search.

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
same way. Pass the busy flag to `useAsForm` as `loading` (nothing
submits the form then), bind `inert` and a template ref on the `<form>`, and call
`useAsBusyFocus` with both to get [`<AsForm>`'s `loading` rule](/forms/customization#hide-props).
The additions to the root above:

```vue fragment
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
form-level banner too: `form.formError` and `form.hiddenErrors`, the errors no
field on the page shows, so also those of a field you left out (see
[Where an error shows](/forms/validation#where-an-error-shows)).

For lower-level access — replacing `<AsField>` itself with your own per-field
component that calls `useAsField()` — see
[Custom field components](/forms/custom-components).

## A dialog of your own

A form in a dialog or a sheet of your own needs two things from the focus: it
goes to the first field as the dialog opens, and back to where it was as it
closes. `focusFirstField` and `rememberFocus` do that, without our UI:

```vue
<script setup lang="ts">
import { AsForm, createDefaultTypes, focusFirstField, rememberFocus } from "@atscript/vue-form";
import type { FormDef } from "@atscript/ui";
import { onBeforeUnmount, onMounted, useTemplateRef } from "vue";

defineProps<{ def: FormDef; formData: { value: unknown }; title: string }>();

const types = createDefaultTypes();
const sheet = useTemplateRef<HTMLElement>("sheet");
let giveBack: (() => void) | undefined;

onMounted(() => {
  giveBack = rememberFocus();
  sheet.value?.focus({ preventScroll: true });
  focusFirstField(sheet.value);
});
onBeforeUnmount(() => giveBack?.());
</script>

<template>
  <div ref="sheet" role="dialog" aria-modal="true" :aria-label="title" tabindex="-1">
    <AsForm :def="def" :form-data="formData" :types="types" />
  </div>
</template>
```

- Focus the dialog itself first (`tabindex="-1"`): `focusFirstField` leaves focus
  alone that is on something else. The dialog keeps it while a picker, as the first
  field, loads.
- A form that comes later: call `focusFirstField` again once it is rendered. A user
  who has gone to a button of the dialog meanwhile stays there.
- Safari gives a clicked button no focus. Pass it on:
  `rememberFocus(event.currentTarget)` in the click handler.
- A dialog of a library such as Reka UI gives the focus back by itself. There,
  call `focusFirstField` in its `open-auto-focus` event, after
  `event.preventDefault()` and focusing the dialog.

## See also

- [Custom field components](/forms/custom-components): the props of a field, and components that hold others.
- [`useAsForm`](/api/vue-form#useasform-options) in the API reference.
