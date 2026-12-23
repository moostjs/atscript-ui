---
outline: deep
---

# Unions

Discriminated unions in `.as` types map to a variant picker + dispatch
to the active variant's component. `AsUnion` detects which variant
matches the current data using a **required-prop fingerprint**, lets
the user switch variants, and stashes the previous variant's data so
flipping back restores the user's work.

## The canonical example

A `Customer.as` schema defines three contact-method types and unions
them on a `primaryContact` field:

```atscript
@meta.label 'Email contact'
type CustomerEmailContact = {
    @meta.label 'Email'
    @meta.required 'Email is required'
    email: string

    @meta.label 'HTML newsletter'
    htmlNewsletter?: boolean
}

@meta.label 'Phone contact'
type CustomerPhoneContact = {
    @meta.label 'Phone'
    @meta.required 'Phone is required'
    phone: string
}

@meta.label 'Postal contact'
type CustomerPostalContact = {
    @meta.label 'Street'
    @meta.required 'Street is required'
    street: string

    @meta.label 'City'
    @meta.required 'City is required'
    city: string
}

@db.table 'customers'
export interface CustomersTable {
    @meta.id
    @db.default.increment
    id: number

    name: string

    @meta.label 'Primary contact'
    @meta.description 'Optional fingerprint union — variant detected by required-prop set.'
    @db.json
    primaryContact?: CustomerEmailContact | CustomerPhoneContact | CustomerPostalContact
}
```

Mount the form, and the union renders with a variant picker (Email /
Phone / Postal) plus the selected variant's fields below:

::: vue

```vue
<AsForm :def="def" :form-data="formData" :types="types" @submit="onSave" />
```

:::

::: react

```tsx fragment
<AsForm def={def} formData={formData} types={types} onSubmit={save} />
```

:::

## Variant detection

`detectUnionVariant(value, unionVariants)` from `@atscript/ui` picks
the active variant by checking each variant's **required prop set**
against the current data shape. The first variant whose required props
all appear in the data wins. If the data is `null`/`undefined`,
detection returns index 0 (the first variant).

Detection applies to the data the form receives, whenever that is: a record
that arrives after the form is on the page, or replaces another one, shows
its own variant, also in the rows of an array and in a union inside a
union. The other fields keep their inputs and the focus.

What the user does keeps the variant. An item added to an array of a union,
a variant the user switches to, and one whose fields are being edited stay
as they are even while the value does not show the variant — an object
whose fields start unset, an emptied required field. The form takes a
value for other data when the app puts another object (or another plain
value) in its place, with other content: one you change in place keeps its variant.

This is what "fingerprinting" means in the schema comment — variants
need a distinct required-prop set to be unambiguously detectable.
Avoid sibling variants that share their required-prop fingerprint.

::: tip Disambiguate by required props
Two variants that both require `{ email }` would collide. Add a
discriminant required field (`kind: 'email'` vs `kind: 'phone'`) or
make one variant's email property optional.
:::

## Switching variants

Picking a different variant:

1. **Keeps** the current variant's data, for when the user comes back
   to it.
2. **Fills in** what the user had in the new variant before, otherwise
   the defaults of its type.
3. Reports a change of the type `'union-switch'` to the form; an error
   shown for the field goes away.

The form keeps this data while the field is on the page — flipping Email → Phone →
Email returns the original Email data. Unmounting the form discards
the stash, and so does other data for the union.

::: vue

## `useAsUnion`

For custom variant pickers (cards, segmented control, dropdown menu),
call the composable directly. It returns:

```ts fragment
const {
  unionField, // FormUnionFieldDef | undefined
  hasMultipleVariants, // ComputedRef<boolean>
  localUnionIndex, // Ref<number>
  innerField, // ComputedRef<FormFieldDef | undefined>
  changeVariant, // (newIndex: number) => void — a no-op while the union is disabled / read-only
  optionalEnabled, // ComputedRef<boolean>
} = useAsUnion(props);
```

`innerField` is a synthesized field for the active variant — handing
it to `<AsField>` dispatches the variant's component (`AsObject` for
object variants, `AsField` for primitive itemField variants). For
custom layouts you can also iterate the variant's nested fields
yourself.

:::

::: react

## `useAsUnion`

For a variant picker of your own (cards, a segmented control, a menu) call the
hook. It has the `variants`, the `currentIndex`, `changeVariant(index)`, the
field of the current variant as `innerField`, and the `position` for the fields
inside. All of it: [`useAsUnion`](/api/react-form#useasunion-field-options).

:::

## Custom union renderer

A component with a button for each variant, and the fields of the current
one below.

::: vue

```vue
<script setup lang="ts">
import { computed } from "vue";
import {
  AsField,
  AsFieldShell,
  type TAsComponentProps,
  useAsLocale,
  useAsModelTexts,
  useAsUnion,
  variantLabel,
} from "@atscript/vue-form";
import { isObjectField } from "@atscript/ui";

const props = defineProps<TAsComponentProps>();
const { unionField, localUnionIndex, innerField, changeVariant } = useAsUnion(props);
const { t } = useAsLocale();
const modelT = useAsModelTexts();

const variants = computed(() => unionField.value?.unionVariants ?? []);
const activeFields = computed(() => {
  const inner = innerField.value;
  return inner && isObjectField(inner) ? inner.objectDef.fields : [];
});

function pick(index: number) {
  if (props.disabled) return;
  if (localUnionIndex.value === index) return;
  changeVariant(index);
}
</script>

<template>
  <AsFieldShell v-bind="$props">
    <template #default>
      <div role="radiogroup">
        <button
          v-for="(v, vi) in variants"
          :key="vi"
          type="button"
          :aria-checked="localUnionIndex === vi"
          @click="pick(vi)"
        >
          {{ variantLabel(v, t, modelT()) }}
        </button>
      </div>
      <AsField v-for="f of activeFields" :key="f.path ?? f.name" :field="f" />
    </template>
  </AsFieldShell>
</template>
```

`variantLabel` renders a variant's label in the app's
language: a generated name ("1. String") through `t`, a declared `@meta.label`
through the model-text translator. `v.label` alone is the English or source
text — see [Types compiled into the client](/guide/i18n#types-compiled-into-the-client).

:::

::: react

```tsx
import {
  AsFieldScope,
  AsFieldShell,
  AsIterator,
  isObjectField,
  useAsLocale,
  useAsModelTexts,
  useAsUnion,
  variantLabel,
  type TAsComponentProps,
} from "@atscript/react-form";

export function ContactCard(props: TAsComponentProps) {
  const { variants, currentIndex, changeVariant, innerField, position } = useAsUnion(props.field);
  const { t } = useAsLocale();
  const modelT = useAsModelTexts();
  return (
    <AsFieldShell {...props}>
      <div>
        <div role="radiogroup" aria-label={props.label || props.name}>
          {variants.map((variant, index) => (
            <button
              key={index}
              type="button"
              role="radio"
              aria-checked={index === currentIndex}
              disabled={props.disabled}
              onClick={() => index !== currentIndex && changeVariant(index)}
            >
              {variantLabel(variant, t, modelT)}
            </button>
          ))}
        </div>
        {innerField && isObjectField(innerField) && (
          <AsFieldScope position={position}>
            <AsIterator def={innerField.objectDef} />
          </AsFieldScope>
        )}
      </div>
    </AsFieldShell>
  );
}
ContactCard.readsValue = false;
```

`variantLabel` writes a variant's label in the app's language: a generated name
("1. String") as well as a declared `@meta.label`. `variant.label` alone is the
English or source text — see
[Types compiled into the client](/guide/i18n#types-compiled-into-the-client).

:::

Opt in per field with `@ui.form.component`:

```atscript
@ui.form.component 'contact-card'
contact: EmailContact | PhoneContact | PostalContact
```

Register the renderer in the components map:

```ts
const components = { "contact-card": ContactCard };
```

::: vue

Wrap with `<AsFieldShell>` — `useAsUnion` does **not** itself provide
the union context that `AsFieldShell` would inject; only the default
`AsUnion` component does. That means the shell will render label /
description / error / required marker but **not** paint its own
variant picker on top of yours.

:::

::: react

`<AsFieldShell>` shows the label, the description and the error, and no switch of
its own next to yours. A component for one **variant** sits inside `AsUnion`:
there the shell shows the switch, and `hideVariantPicker` leaves it out.

:::

## Preserving variant data

The built-in stash handles "flip and come back" within one mount.
For longer-lived persistence (e.g. user navigates away and returns)
you have two options:

1. **External stash.** Keep the discarded variant data in your own
   reactive store and re-hydrate it on the next mount.
2. **Merge into one type.** If the variants genuinely share fields,
   collapse them into one type with optional fields per branch and use
   a discriminant tag.

::: warning Only the current variant is in the form's data
The other variants' data is never submitted, and it is gone once the
form unmounts. Within one form session it comes back with its variant.
:::

## Optional unions

`primaryContact?: A | B | C` renders a placeholder ("Add primary
contact") until the user enables it. Enabling instantiates variant 0
with its defaults; subsequent picks switch through the stash.

Unsetting it sets `primaryContact` back to `undefined`; variants the
user had left before keep their data.

An optional union keeps this placeholder in every
[optional mode](/forms/validation#optional-fields). A nullable field
(`notes?: string | null`) is a union too; declare `notes?: string` for a
plain input.

Emptying the input of a primitive variant (`reference?: string | number`)
unsets the union too — the [emptied-input rule](/forms/validation#emptied-inputs).
The variant stays while its input has focus, so the user can type on; the
"Add" placeholder shows once focus leaves.

## Union-item arrays

`events: EventA | EventB[]` renders the Add button as a multi-action
menu — one Add per variant. Each added item is its own union value
with its own variant state. See [Arrays](/forms/arrays).

## Next steps

- [Tuples](/forms/tuples) — fixed-length positional structures.
- [Custom Components](/forms/custom-components) — the props a
  component of your own gets.
- [References](/forms/references) — FK pickers, another structural
  field with similar dispatch logic.
