# structural-fields

Arrays, nested objects, discriminated unions, and tuples — composables, path nesting, variant detection, and the shared nested-sections store.

## Contents

- [Arrays — useAsArray contract](#arrays--useasarray-contract)
- [Array patterns](#array-patterns)
- [AsArray default component](#asarray-default-component)
- [Nested objects — AsObject](#nested-objects--asobject)
- [Path nesting](#path-nesting)
- [provideAsNestedSectionsStore / useAsNestedSectionsStore](#provideasnestedsectionsstore--useasnestedsectionsstore)
- [Discriminated unions — AsUnion](#discriminated-unions--asunion)
- [Variant switching replaces the data](#variant-switching-replaces-the-data)
- [Tuples — AsTuple](#tuples--astuple)

## Arrays — useAsArray contract

```typescript
import { useAsArray } from "@atscript/vue-form";

const props = defineProps<TAsComponentProps>();
const arr = useAsArray(props.field as FormArrayFieldDef);
```

Locked by default when the array is disabled OR read-only — its own flag or an enclosing object / array / tuple / union's. Locked: `canAdd` / `canRemove` are `false` and `addItem` / `removeItem` / `clear` do nothing. Optional 2nd argument `locked: ComputedRef<boolean>` overrides the inherited state.

| Return                       | Type                             | Notes                                                                                                                        |
| ---------------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `arrayValue`                 | `ComputedRef<unknown[]>`         | The current array. Empty array when the model is `undefined` or non-array.                                                   |
| `itemKeys`                   | `string[]` (reactive)            | Stable per-item keys (`as-item-0`, `as-item-1`, ...). Use as `<template v-for :key>` to avoid remounting siblings on splice. |
| `getItemField(index, name?)` | `(index, name?) => FormFieldDef` | Cloned item field with `path: String(index)`. Caches by index; invalidated on splice ≥ index.                                |
| `addItem(variantIndex?)`     | `(variantIndex = 0) => void`     | Appends a new item created via `createFormData`. For union-item arrays, picks variant by index.                              |
| `removeItem(index)`          | `(index) => void`                | Splices at `index`. Respects `canRemove`.                                                                                    |
| `clear()`                    | `() => void`                     | Optional array → set `undefined`; required array → `length = 0`. No-op while locked.                                         |
| `canAdd`                     | `ComputedRef<boolean>`           | `false` when disabled OR `length >= @expect.maxLength`.                                                                      |
| `canRemove`                  | `ComputedRef<boolean>`           | `false` when disabled OR `length <= @expect.minLength`.                                                                      |
| `isOptional`                 | `boolean`                        | Captured from `field.prop.optional` at setup.                                                                                |
| `isEmpty`                    | `ComputedRef<boolean>`           | `arrayValue.length === 0`.                                                                                                   |
| `isUnion`                    | `boolean`                        | Whether the item type is a discriminated union.                                                                              |
| `unionVariants`              | `FormUnionVariant[]`             | Variant list when `isUnion`; empty array otherwise.                                                                          |

The composable dispatches the same change types the form emits: `'array-add'` on `addItem`, `'array-remove'` on `removeItem` and `clear`.

### Length constraints

```atscript
@expect.minLength 1, 'At least one tag required'
@expect.maxLength 10
tags: string[]
```

`useAsArray` reads these to drive `canAdd` / `canRemove`. The minLength rule also fires through the validator on submit.

### Button labels

```atscript
@ui.form.label.singular 'phone'         // "Add phone"; can stand on the item type; default "item"
@ui.array.add.label 'New phone'         // whole text of the add button, wins over the singular
@ui.array.remove.label 'Remove phone'   // tooltip + accessible name of each remove button; default "Remove"
phones: string[]
```

Translated like other labels. In a custom array: `addLabel` / `removeLabel` of `useAsArray` (refs, `undefined` without the annotation); a custom row component gets the text as `props.removeLabel`.

## Array patterns

### Scalar array

```atscript
@ui.form.label.singular 'Tag'
@expect.minLength 1
tags: string[]
```

Each item is a `text` field. `name` falls back to a `#N` suffix for the label.

### Object array

```atscript
interface Address {
    @meta.label 'Street'
    street: string

    @meta.label 'City'
    city: string
}

export interface Person {
    @ui.form.label.singular 'Address'
    addresses: Address[]
}
```

Each item renders as an `AsObject` (collapsible — see below).

### Nested array

A direct array of arrays (`string[][]`) needs a `@ui.form.component` of your own: without one the form leaves the field out. Rows that are objects with arrays, tuples, or unions with an array variant work with the defaults, each row with its remove button:

```atscript
@ui.array.remove.label 'Remove point'
points: [number, number][]
```

`useAsArray` invariants compose — each level paths as `parent.0.0`, etc.

### Union-item array

```atscript
interface CreditCard { type: 'card', number: string }
interface BankTransfer { type: 'bank', iban: string }

export interface Customer {
    paymentMethods: (CreditCard | BankTransfer)[]
}
```

`useAsArray` sets `isUnion = true` and exposes `unionVariants`. The default `AsArray` renders a per-item variant picker; calling `addItem(variantIndex)` adds the chosen variant.

## AsArray default component

Built against `useAsArray`. Renders:

- Header (label + count). A form that is itself an array (`level === 0`) is a card that starts open and is not in the sections store.
- Item list with stable keys.
- Add button, disabled while `!canAdd`.
- Per-item remove button, disabled while `!canRemove`. Focus that was in the removed row moves to the next row's Remove button, else the previous row's, else Add; a held Enter removes one row; Clear moves focus to Add (the default component does all this; `removeItem` alone leaves focus to you). A custom row component is recognised by the Remove button of `<AsFieldShell>` as its root, else focus goes to Add.
- Empty-state placeholder (when `isEmpty` and `isOptional` and the model is `undefined`).

Swap it via `:types="{ ...createDefaultTypes(), array: MyDnDList }"` for drag-reorder / virtualization. Re-use `useAsArray` inside your custom component to inherit `addItem` / `removeItem` / `canAdd` semantics.

## Nested objects — AsObject

`AsObject` renders the fields of a nested structure. Two modes:

| Position             | Mode                       | Chrome                                                                       |
| -------------------- | -------------------------- | ---------------------------------------------------------------------------- |
| Root (`level === 0`) | Flat grid via `AsIterator` | No collapsible wrapper. `hideRootTitle` prop on AsForm suppresses the title. |
| Nested (`level > 0`) | Wrapped in `AsCollapsible` | Click to expand/collapse. Open state shared via `useAsNestedSectionsStore`.  |

### Section or namespace

A nested object only becomes a field — and therefore a section — when it carries an annotation addressing the object itself: **any `@ui.form.*`** key, plus `@meta.label`, `@meta.description` and `@ui.type`. With none of them it is a **namespace**: `createFormDef` drops it and its children render inline in the parent's grid at their full dotted paths (`address.street`), which is what stops a DB-flattened struct from growing chrome nobody asked for. A promoted section with no label titles itself from the prop name.

It makes no difference whether the object is written inline (`address: { … }`) or as a referenced interface (`address: Address`) — annotations on the referenced declaration count as if written at the prop.

Placement keys are the exception: `@ui.form.order` and `@ui.form.grid.*` position a field among its siblings, and a namespace has no position of its own — its children carry their own. `@db.*`, `@expect.*` and the rest of `@meta.*` are not triggers either, since a DB-flattened struct carries exactly those.

Under `<AsForm track-changes>` `AsObject` / `AsArray` / `AsTuple` also forward their `isDirty` prop into `AsCollapsible`, which paints `data-dirty=""` on the section root and its heading only — see [collapsible-sections.md](collapsible-sections.md) and [form-change-tracking.md](form-change-tracking.md).

AsField provides the nesting level downward — incremented for every nested structured field or union. Read it in a custom container renderer with `useAsLevel(): ComputedRef<number>` (`-1` outside any structured field; root struct = `0`); bump it for a mounted-children subtree with `provideAsNestedLevel(levels = 1)`. Full container-renderer kit in [customization.md](customization.md#container-renderers-custom-section-shells).

## Path nesting

AsField of a structured/union container provides its absolute path to the fields inside; read it with `const { path } = useAsPath()` (a `ComputedRef<string>`).

For descendants of `<AsForm>`, use the public read-only wrappers:

```typescript
import { useAsPath, useAsData } from "@atscript/vue-form";

const { path } = useAsPath(); // ComputedRef<string>
const { rootData, getValueAt, siblingValue, setSibling, setValueAt } = useAsData();

const country = siblingValue<string>("country"); // sibling on the same parent
const street = getValueAt("address.street"); // absolute path
```

`useAsPath()` returns the current dotted prefix. `useAsData()` reads any value in the form by absolute path (`getValueAt`) or relative to the current prefix (`siblingValue`). Inside an array item, `siblingValue` walks up to the same item — the natural shape for "this field depends on its row's sibling".

Writes: `setSibling(name, v)` (relative to the prefix) and `setValueAt(path, v)` (absolute; creates missing parents) — e.g. a picker filling the fields next to it. A write is a committed edit: change tracking records it, the written field clears its error and re-validates, and `AsForm` emits `change("update", path, value)`. Missing containers are created (index segment → array). Never write via provide/inject or by mutating `rootData` yourself; outside a form the writers are no-ops.

## provideAsNestedSectionsStore / useAsNestedSectionsStore

Page-level reactive store of open/closed paths for collapsible object sections.

```typescript
export interface AsNestedSectionsStore {
  open: Ref<Set<string>>;
  register: (id: string) => void;
  unregister: (id: string) => void;
  toggle: (id: string) => void;
  setOpen: (id: string, open: boolean) => void;
  isOpen: (id: string) => boolean;
  expandAll: () => void;
  collapseAll: () => void;
  allOpen: () => boolean;
}
```

`AsForm` calls `provideAsNestedSectionsStore()` automatically. To drive Expand-all / Collapse-all from above the form, call it yourself in a parent component — `useAsForm` then re-uses your store instead of creating its own. A form inside another form's tree keeps its own store and level (only a store provided BETWEEN the two reaches it).

Sections start closed. `<AsForm default-open-sections>` (or `provideAsNestedSectionsStore({ defaultOpen: true })` for a lifted store) starts them open, also ones that appear later.

```vue
<script setup lang="ts">
import { provideAsNestedSectionsStore, useAsNestedSectionsStore } from "@atscript/vue-form";

const sections = provideAsNestedSectionsStore();
</script>

<template>
  <button @click="sections.expandAll()">Expand all</button>
  <button @click="sections.collapseAll()">Collapse all</button>
  <AsForm :def="def" ... />
</template>
```

`AsForm` also auto-opens every ancestor of an error path so users see invalid fields immediately.

`useAsDescendantErrorCounts()` injects the read-only map that drives the collapsed-section error badge: `ComputedRef<Map<absolutePath, errorCount>> | undefined`, keyed by every dotted-path prefix with ≥1 error at or below it (`map.value.get("address")` = errors anywhere under `address`). Read it from a custom section shell (tabbed / side-nav) to badge your own chrome or jump to the first errored section. Returns `undefined` with no `<AsForm>` ancestor — guard `?.value`. Counts are **live** — they mirror what each mounted field currently displays and drop the moment a value is fixed (typed or programmatic), not just on the next submit; the exact merge model lives in [forms.md → reset / clearErrors / setErrors](forms.md#reset--clearerrors--seterrors).

```typescript
import { useAsDescendantErrorCounts } from "@atscript/vue-form";

const errorCounts = useAsDescendantErrorCounts();
const count = errorCounts?.value.get("address") ?? 0;
```

To use the same collapsible chrome standalone in a custom display component — with a header-row action — render `AsCollapsible` directly: see [collapsible-sections.md](collapsible-sections.md).

## Discriminated unions — AsUnion

A union field renders one variant at a time. Variant detection happens by required-prop fingerprinting: `detectUnionVariant(modelValue, variants)` picks the variant whose required props all exist on the value the form receives — at mount, and whenever the app puts other data in its place (`formData.value = row`, a replaced array row), tracked or not. What the user does (a switch, an added item, an emptied required field) keeps the variant; so does a value changed in place.

`useAsUnion(props)` for custom union components:

```typescript
import { useAsUnion } from "@atscript/vue-form";

const props = defineProps<TAsComponentProps>();
const u = useAsUnion(props);
// u.unionField              ComputedRef<FormUnionFieldDef | undefined>
// u.hasMultipleVariants     ComputedRef<boolean>          (false if only one variant)
// u.localUnionIndex         Ref<number>                   (current selected variant index)
// u.innerField              ComputedRef<FormFieldDef | undefined>   (synthesized child field)
// u.changeVariant(i)        switch to variant i: its earlier data, else its defaults (no-op while locked)
// u.optionalEnabled         ComputedRef<boolean>          (model !== null && !== undefined)
```

Variant labels: render `variantLabel(v, t, modelT())` (`@atscript/vue-form`; `t` = `useAsLocale().t`, `modelT = useAsModelTexts()`), never raw `v.label` — that is the English generated name (`labelCode`) or the untranslated `@meta.label` (`labelText`) of a local type.

`innerField` is the synthesized FormFieldDef for the active variant — pass to `<AsField :field="u.innerField.value" />` to dispatch through normal AsField wiring (e.g. AsObject for a struct-variant, AsField for an itemField-variant).

## Variant switching replaces the data

`changeVariant(newIndex)` gives the field a value of the new variant: what the user had there when leaving it, else that type's defaults. The two variants share nothing, even where both have a property of the same name.

| Situation                                              | Result                                                                          |
| ------------------------------------------------------ | ------------------------------------------------------------------------------- |
| Email → Phone → Email, without leaving the page        | The email data is back                                                          |
| The union (or its form) unmounted in between           | Gone: only the variant in `formData` survives                                   |
| The app puts other data in its place                   | Gone: the union shows the variant of the new data                               |
| An optional union unset, then switched on with "Add …" | Variants left earlier are back; the one that was unset starts with its defaults |
| The union is disabled or read-only, itself or a parent | `changeVariant` does nothing                                                    |

- To keep every variant across mounts (a tabbed wizard), store the values yourself, in the form context or a parent's state, and put the right one into `formData` before the form mounts.
- Each switch fires the form's `change` event with the type `'union-switch'`, the union's path and its new value.

## Tuples — AsTuple

Fixed-length, positionally-typed arrays. `useAsTuple(field, opts?)`:

```typescript
import { useAsTuple } from "@atscript/vue-form";

const t = useAsTuple(props.field as FormTupleFieldDef);
// t.itemFields        FormFieldDef[]    (one per position; .path = String(i))
// t.positionLabeled   boolean[]         (whether the position's type resolves @meta.label)
// t.isOptional        boolean
// t.isEmpty           ComputedRef<boolean>
// t.clear()           clear an optional tuple (set undefined)
// t.fillMissing()     pad with createFormData defaults if length < itemFields.length
```

`fillMissing()` runs `onMounted` automatically when the tuple is not optional. Skip it for optional tuples — the user clicks "Add" to populate. A locked tuple (disabled / read-only, own or inherited — the lock `useAsArray` reads) is never filled or cleared: `fillMissing` / `clear` are no-ops; a required one is filled when its lock lifts.

Tuple positions take no annotations of their own — annotate the tuple prop as a whole (`@meta.label`, `@meta.description`, `@ui.form.validate` for range / cross-position rules). Each position renders with its type name as the base label (`number` → `Number` after capitalization) plus a 1-based `#N` suffix: `Number #1`, `Number #2`. Need named slots (latitude / longitude)? Use an object, or a custom renderer via `@ui.form.component`.

```atscript
@meta.label 'Coordinates'
@ui.form.validate '(v) => (v[0] >= -90 && v[0] <= 90) || "Latitude must be within ±90"'
@ui.form.validate '(v) => (v[1] >= -180 && v[1] <= 180) || "Longitude must be within ±180"'
coords: [number, number]
```
