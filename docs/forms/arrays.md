---
outline: deep
---

# Arrays

`vue-form` renders any `T[]` field through the `AsArray` Tier-2 default.
Add and remove are wired automatically, length constraints flow from
`@expect.minLength` / `@expect.maxLength`, and the item-noun for the
"Add" button is configurable.

## Patterns at a glance

```text
T[]   →  AsArray
T[]?  →  AsArray with "enable this section" affordance when undefined
```

Four shapes show up in practice:

1. **Optional scalar arrays** — `tags?: string[]`. Collapsed to an Add
   placeholder until the user starts.
2. **Required scalar arrays** — `headers: string[]`. Starts with zero
   items; submit blocks on `@expect.minLength 1`.
3. **Object arrays** — `contacts?: { ... }[]`. Each item renders as a
   card with its own Remove button.
4. **Union-item arrays** — `events: EventA | EventB[]`. Adding picks a
   variant; switching wipes the item data.

After a remove, keyboard focus that was in the row or on its button moves to
the Remove button of the next row, else of the one before it, else to the Add
button (as while `@expect.minLength` disables Remove). Pressing Enter twice
removes two rows; holding it removes one. "Clear" moves the focus to the Add
button too, or to the section's header while the section is closed.

A row your own component renders is found by the Remove button of
`<AsFieldShell>` when that is the component's root. With a button of its own,
the focus goes to the Add button.

Plus the composition pattern: **nested arrays** — `team?: { name,
members?: string[] }[]`.

## The canonical example

A `Team.as` schema that covers every array shape in one form.

```atscript
@meta.label 'Array Showcase'
@meta.description 'Every array variant in one form.'
@ui.form.submit.text 'Save'
export interface ArrayShowcaseForm {
    // Optional array of primitives — collapsed to the Add placeholder
    // when empty.
    @meta.label 'Tags'
    @ui.form.label.singular 'tag'
    tags?: string[]

    // Required array of primitives — opens with zero items and a
    // footer Add button.
    @meta.label 'HTTP headers'
    @ui.form.label.singular 'header'
    @expect.minLength 1, 'At least one header is required'
    headers: string[]

    // Optional array of objects — each item is a card.
    @meta.label 'Contacts'
    @ui.form.label.singular 'contact'
    contacts?: {
        @meta.label 'First name'
        @meta.required 'First name is required'
        @ui.form.grid.colSpan '6'
        firstName: string

        @meta.label 'Last name'
        @ui.form.grid.colSpan '6'
        lastName?: string

        @meta.label 'Email'
        @meta.required 'Email is required'
        email: string.email
    }[]

    // Required array of objects — at least one entry.
    @meta.label 'Phone numbers'
    @ui.form.label.singular 'phone'
    @expect.minLength 1, 'At least one phone is required'
    phones: {
        @meta.label 'Label'
        @meta.required 'Label is required'
        @ui.form.grid.colSpan '4'
        label: string

        @meta.label 'Number'
        @meta.required 'Number is required'
        @ui.form.grid.colSpan '8'
        number: string
    }[]

    // Nested array.
    @meta.label 'Team'
    @ui.form.label.singular 'team'
    team?: {
        @meta.label 'Team name'
        @meta.required 'Team name is required'
        name: string

        @meta.label 'Members'
        @ui.form.label.singular 'member'
        members?: string[]
    }[]
}
```

Mount the form the usual way and every array gets +/− buttons, count
badges, and per-item validation for free:

```vue
<script setup lang="ts">
import { AsForm, createDefaultTypes, createAsFormDef } from "@atscript/vue-form";
import { ArrayShowcaseForm } from "./ArrayShowcase.as";

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(ArrayShowcaseForm);
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" @submit="onSave" />
</template>
```

## Add / Remove constraints

`canAdd` and `canRemove` are derived from the length constraints:

```ts
const canAdd = !disabled && length < maxLength;
const canRemove = !disabled && length > minLength;
```

| Annotation                            | Effect                                             |
| ------------------------------------- | -------------------------------------------------- |
| `@expect.minLength N, 'msg'`          | Add starts enabled; Remove hides once length === N |
| `@expect.maxLength N, 'msg'`          | Add hides once length === N                        |
| `@ui.form.disabled` on the array prop | Both Add and Remove disable                        |

Validation runs at submit (and live, depending on
`firstValidation`) — exceeding `maxLength` is gated by the UI, but
`minLength` is enforced by both the UI (Remove disabled) and the
submit-time validator.

## The "Add \_\_\_" button text

`@ui.form.label.singular 'tag'` controls the noun used in the Add
button: "Add tag", "Add tag", "Add tag". Without it the default is
"item" — fine for prototypes, not for real UI.

Falls back to the item's prop name if not set on the array prop —
useful for tuples and inline arrays.

## Item identity

Each item gets a stable string key generated by `useAsArray`
(`as-item-0`, `as-item-1`, …). The key persists across remounts as
long as the item doesn't get re-added; removing item 2 from `[a, b, c]`
leaves `a` and `c` with their original keys.

This is what makes per-item validation behave correctly — a fresh-just-
added item stays fresh; an existing item that gets edited promotes out
of freshness, no matter what its current array index is.

The key is exposed on `useAsArray()`'s `itemKeys` array if you write
a custom array renderer.

## Nested arrays

Nested arrays just work — `AsArray` recurses through `AsField` →
`AsArray`. Child fields compute their absolute paths
automatically (`team.0.members.2`).
Required/optional toggles cascade naturally: an optional outer array
is collapsed until enabled; a required inner array under it starts
with the inner constraint.

## Union-item arrays

`events: EventA | EventB[]` renders the Add button as a multi-action
menu (one Add per variant). Switching variants on an existing item
wipes the item's data — see [Unions](/forms/unions) for the underlying
behaviour and how to preserve user input across switches.

## Custom array renderer

If you want a fully custom array UI — a sortable list, a chip input,
an SAP-like detail-master — call `useAsArray(field)` from a Tier-2
swap component:

```vue
<script setup lang="ts">
import { useAsArray, AsField, AsFieldShell, type TAsComponentProps } from "@atscript/vue-form";
import type { FormArrayFieldDef } from "@atscript/ui";

const props = defineProps<TAsComponentProps>();
const {
  arrayValue,
  itemKeys,
  isUnion,
  unionVariants,
  isEmpty,
  getItemField,
  addItem,
  removeItem,
  canAdd,
  canRemove,
} = useAsArray(props.field as FormArrayFieldDef);
</script>

<template>
  <AsFieldShell v-bind="$props">
    <template #default>
      <div v-for="(_, idx) in arrayValue" :key="itemKeys[idx]">
        <AsField :field="getItemField(idx)" />
        <button v-if="canRemove" @click="removeItem(idx)">−</button>
      </div>
      <button v-if="canAdd" @click="addItem()">Add</button>
    </template>
  </AsFieldShell>
</template>
```

Register it via the `:components` map and opt-in per field with
`@ui.form.component 'sortable-array'`.

A disabled or read-only array — its own flag or an enclosing object's,
array's, tuple's or union's — is locked without passing anything: `canAdd`
and `canRemove` are `false`, and `addItem`, `removeItem` and `clear` do
nothing. Pass a `ComputedRef<boolean>` as the second argument to lock it by
your own rule instead.

`removeItem` leaves focus alone: your component owns the DOM, so move it from
the button that goes with the row.

## Phantom helpers

`@ui.array.add.label 'X'` (alias for `@ui.form.label.singular`) is
still accepted for backwards compatibility — both produce the same
button text. Prefer `@ui.form.label.singular`.

## Next steps

- [Nested Objects](/forms/nested-objects) — combining arrays and
  objects.
- [Unions](/forms/unions) — union-item arrays in depth.
- [Validation](/forms/validation) — how `@expect.minLength` /
  `maxLength` errors surface.
- [Custom Components](/forms/custom-components) — building a Tier-2
  swap with `useAsArray`.
