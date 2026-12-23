---
outline: deep
---

# Arrays

A form renders any `T[]` field through the `AsArray` component.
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
   variant, and an item can switch to another one.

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

::: vue

```vue
<script setup lang="ts">
import { AsForm, createDefaultTypes, createAsFormDef } from "@atscript/vue-form";
import { ArrayShowcaseForm } from "./ArrayShowcase.as";

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(ArrayShowcaseForm);
const onSave = (data: ArrayShowcaseForm) => console.log(data);
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" @submit="onSave" />
</template>
```

:::

::: react

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { ArrayShowcaseForm } from "./ArrayShowcase.as";

const types = createDefaultTypes();

export function ArrayShowcase() {
  const { def, formData } = useAsFormDef(ArrayShowcaseForm);
  return (
    <AsForm def={def} formData={formData} types={types} onSubmit={(data) => console.log(data)} />
  );
}
```

:::

## Add / Remove constraints

`canAdd` and `canRemove` are derived from the length constraints:

```ts
const canAdd = !disabled && length < maxLength;
const canRemove = !disabled && length > minLength;
```

| Annotation                            | Effect                        |
| ------------------------------------- | ----------------------------- |
| `@expect.minLength N, 'msg'`          | Remove is disabled at N items |
| `@expect.maxLength N, 'msg'`          | Add is disabled at N items    |
| `@ui.form.disabled` on the array prop | Both Add and Remove disable   |

Validation runs at submit (and live, depending on
`firstValidation`) — exceeding `maxLength` is gated by the UI, but
`minLength` is enforced by both the UI (Remove disabled) and the
submit-time validator.

## The texts of the buttons {#button-texts}

| Annotation                              | Names                                                                                         |
| --------------------------------------- | --------------------------------------------------------------------------------------------- |
| `@ui.form.label.singular 'tag'`         | One item: the add button says "Add tag". Without it: "Add item"                               |
| `@ui.array.add.label 'New phone'`       | The whole text of the add button, in place of "Add …"                                         |
| `@ui.array.remove.label 'Remove phone'` | The remove button of each item: its tooltip, and what a screen reader says. Default: "Remove" |

```atscript
@meta.label 'Phones'
@ui.form.label.singular 'phone'
@ui.array.add.label 'New phone'
@ui.array.remove.label 'Remove phone'
phones: string[]
```

`@ui.form.label.singular` can stand on the type of the items too. All three are
[translated](/guide/i18n) like other labels.

## Item identity

Each item gets a stable string key generated by `useAsArray`
(`as-item-0`, `as-item-1`, …). The key persists across remounts as
long as the item doesn't get re-added; removing item 2 from `[a, b, c]`
leaves `a` and `c` with their original keys.

This is what makes per-item validation behave correctly — a fresh-just-
added item stays fresh; an existing item that gets edited promotes out
of freshness, no matter what its current array index is.

::: vue

The key is exposed on `useAsArray()`'s `itemKeys` array if you write
a custom array renderer.

:::

::: react

In a component of your own the key is `row.key` of `useAsArray()`: use it as
the `key` of the row.

:::

## Nested arrays

An array inside the objects of another one needs nothing special: the child
fields compute their absolute paths by themselves (`team.0.members.2`).
Required/optional toggles cascade naturally: an optional outer array
is collapsed until enabled; a required inner array under it starts
with the inner constraint.

**An array directly in an array (`string[][]`)** has no built-in component. Name
one of your own with `@ui.form.component`; without it the form leaves the field
out. Or give the rows a name: `rows: { cells: string[] }[]` needs no component.

```atscript
@meta.label 'Matrix'
@ui.form.component 'matrix'
matrix: number[][]
```

Rows that are tuples (`[number, number][]`), or a union with an array among its
variants (`(string | string[])[]`), do have one: each row is a section, with the
remove button in its header.

## Union-item arrays

`events: EventA | EventB[]` renders the Add button as a multi-action
menu (one Add per variant). Switching an existing
item to another variant keeps what the user had entered, for the time they
switch back — see [Unions](/forms/unions#switching-variants).

## Custom array renderer

::: vue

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
  addLabel,
  removeLabel,
} = useAsArray(props.field as FormArrayFieldDef);
</script>

<template>
  <AsFieldShell v-bind="$props">
    <template #default>
      <div v-for="(_, idx) in arrayValue" :key="itemKeys[idx]">
        <AsField :field="getItemField(idx)" />
        <button type="button" :disabled="!canRemove" @click="removeItem(idx)">
          {{ removeLabel ?? "Remove" }}
        </button>
      </div>
      <button type="button" :disabled="!canAdd" @click="addItem()">{{ addLabel ?? "Add" }}</button>
    </template>
  </AsFieldShell>
</template>
```

Register it via the `components` map and opt-in per field with
`@ui.form.component 'sortable-array'`.

A disabled or read-only array — its own flag or an enclosing object's,
array's, tuple's or union's — is locked without passing anything: `canAdd`
and `canRemove` are `false`, and `addItem`, `removeItem` and `clear` do
nothing. Pass a `ComputedRef<boolean>` as the second argument to lock it by
your own rule instead.

`addLabel` and `removeLabel` are the texts of [the annotations](#button-texts), in
the language of the app, and `undefined` without them.

`removeItem` leaves focus alone: your component owns the DOM, so move it from
the button that goes with the row.

:::

::: react

For an array UI of your own (a sortable list, cards, a table), call
`useAsArray(field)` in a component of your own:

```tsx
import { AsField, AsFieldShell, useAsArray, type TAsComponentProps } from "@atscript/react-form";

export function PlainList(props: TAsComponentProps) {
  const { rows, canAdd, canRemove, addItem, addLabel, removeLabel } = useAsArray(props.field);
  return (
    <AsFieldShell {...props}>
      <div>
        {rows.map((row) => (
          <div key={row.key}>
            <AsField field={row.field} />
            <button type="button" disabled={!canRemove} onClick={row.remove}>
              {removeLabel ?? "Remove"}
            </button>
          </div>
        ))}
        <button type="button" disabled={!canAdd} onClick={() => addItem()}>
          {addLabel ?? "Add"}
        </button>
      </div>
    </AsFieldShell>
  );
}
PlainList.readsValue = false;
```

Register it in the `components` map and opt in per field with
`@ui.form.component 'plain-list'`. `readsValue = false` says that the component
does not use `value`, so it does not render at every key typed in a row.

`addLabel` and `removeLabel` are the texts of [the annotations](#button-texts), in
the language of the app, and `undefined` without them.

For an array of a union `variants` lists the kinds of rows, and `addItem(1)`
adds one of the second kind. The whole list is in
[`useAsArray`](/api/react-form#useasarray-field-options).

A disabled or read-only array, by its own flag or that of a field around it, is
locked without passing anything: `canAdd` and `canRemove` are `false`, and
adding and removing do nothing. The option `locked` sets a rule of your own
instead.

Removing a row leaves the focus alone: your component owns the elements, so move
it from the button that goes with the row, or use
[`removeRowKeepingFocus`](/api/react-form#focus).

:::

## Next steps

- [Nested Objects](/forms/nested-objects) — combining arrays and
  objects.
- [Unions](/forms/unions) — union-item arrays in depth.
- [Validation](/forms/validation) — how `@expect.minLength` /
  `maxLength` errors surface.
- [Custom Components](/forms/custom-components) — the props a
  component of your own gets.
