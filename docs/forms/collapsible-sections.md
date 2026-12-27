---
description: Use the form's own section header around your component in Vue or React - with buttons and badges in the header, an Add button for an optional value, and lines that reach the edge of a card.
---

# Collapsible Sections

Objects and lists stand in sections that open and close. `<AsCollapsible>` is that section, for a component of your own. You need it when your own content should look like the rest of the form, or when a button has to stand in the header.

For an object you need nothing of this: it has its section already. See [Nested Objects](./nested-objects).

## A section with a button in the header

The parcels of an order, with a button that prints their labels:

```atscript
// src/order.as
export interface Order {
    @meta.label 'Parcels'
    @meta.description 'Handed over to the carrier'
    @ui.form.component 'parcels'
    @meta.readonly
    parcels: {
        id: string
        code: string
    }[]
}
```

::: vue

```vue
<!-- src/ParcelsSection.vue -->
<script setup lang="ts">
import { AsCollapsible, type TAsComponentProps } from "@atscript/vue-form";

const props = defineProps<TAsComponentProps<{ id: string; code: string }[]>>();
const print = () => window.print();
</script>

<template>
  <AsCollapsible
    :level="level ?? 1"
    :path="path"
    :title="title"
    :description="description"
    :hidden="hidden"
    :error="error"
    :is-dirty="isDirty"
    :class="props.class"
  >
    <template #actions>
      <button type="button" @click="print">Print labels</button>
    </template>
    <template #body>
      <ul class="as-grid-item">
        <li v-for="parcel in model.value" :key="parcel.id">{{ parcel.code }}</li>
      </ul>
    </template>
  </AsCollapsible>
</template>
```

:::

::: react

```tsx
// src/parcels-section.tsx
import { AsCollapsible, type AsComponentProps } from "@atscript/react-form";

export function ParcelsSection(props: AsComponentProps<{ id: string; code: string }[]>) {
  const { value, level = 1, path, title, description, hidden, error, isDirty, className } = props;
  return (
    <AsCollapsible
      level={level}
      path={path}
      title={title}
      description={description}
      hidden={hidden}
      error={error}
      isDirty={isDirty}
      className={className}
      actions={
        <button type="button" onClick={() => window.print()}>
          Print labels
        </button>
      }
    >
      <ul className="as-grid-item">
        {value?.map((parcel) => (
          <li key={parcel.id}>{parcel.code}</li>
        ))}
      </ul>
    </AsCollapsible>
  );
}
```

:::

Register it under the name `parcels`, as in [What You Can Replace](./customization#one-field).

- **`level` and `path` are required.** Pass those of the field. `path` is the name under which the form remembers that the section is open.
- **`class` or `className`** gives the section its place in the [grid](./grid-layout). `hidden` hides it: the form does not do that for you.
- **The body is a [grid](./grid-layout)** of 12 columns. `as-grid-item` lets your element take all of them.
- **In a form** the section works like the others: it has a part in [Expand all](./sections#expand-all-from-the-page), opens at an [error inside](./sections#error-aware-auto-open), and shows the number of errors while it is closed.

A section of your page that is no field works too, inside of the form. Give it `level` 1 and a `path` that no field has.

## The parts of the header

::: picture
![The section Parcels. Next to the title stands 2, at the right a green badge "On the way" and the button "Print labels", and below the header two parcel numbers.](/pictures/forms-section-parts.webp)

A section with something in each place.

1. **After the title.**
2. **Badges.**
3. **Actions.**
4. **The body.**

:::

::: vue

| Slot            | Stands                                                                           |
| --------------- | -------------------------------------------------------------------------------- |
| `#title-extras` | right after the title                                                            |
| `#badges`       | after the title and the description                                              |
| `#actions`      | at the end, for buttons                                                          |
| `#body`         | in the section, below the header                                                 |
| `#empty`        | in place of the section while an [optional value](#an-optional-value) is not set |

:::

::: react

| Prop          | Stands                                                                           |
| ------------- | -------------------------------------------------------------------------------- |
| `titleExtras` | right after the title                                                            |
| `badges`      | after the title and the description                                              |
| `actions`     | at the end, for buttons                                                          |
| `children`    | in the section, below the header                                                 |
| `empty`       | in place of the section while an [optional value](#an-optional-value) is not set |

:::

The buttons show **also while the section is closed**. For one that makes sense only with an open section, ask whether it is open:

::: vue

```vue
<!-- src/HistorySection.vue -->
<script setup lang="ts">
import { AsCollapsible, useAsNestedSectionsStore } from "@atscript/vue-form";

const sections = useAsNestedSectionsStore();
</script>

<template>
  <AsCollapsible :level="1" path="$history" title="History">
    <template #actions>
      <button v-if="sections?.isOpen('$history')" type="button">Clear</button>
    </template>
    <template #body>Ordered on 3 May</template>
  </AsCollapsible>
</template>
```

:::

::: react

```tsx
// src/history-section.tsx
import { AsCollapsible, useAsNestedSections } from "@atscript/react-form";

export function HistorySection() {
  const { isOpen } = useAsNestedSections();
  return (
    <AsCollapsible
      level={1}
      path="$history"
      title="History"
      actions={isOpen("$history") && <button type="button">Clear</button>}
    >
      Ordered on 3 May
    </AsCollapsible>
  );
}
```

:::

## Line or card

`level` says how deep the section is, and this decides how it looks:

| `level`   | Look                                                                                |
| --------- | ----------------------------------------------------------------------------------- |
| 1, 3, 5 … | a section with a line above it                                                      |
| 2, 4, 6 … | a card with a border                                                                |
| 0         | a card that starts open and is not remembered, for a form that is a list as a whole |

::: picture
![The section Delivery has a line above and below. In it the section "Pick up" is a card with a border. In the card, the section Contact has a line above it.](/pictures/forms-section-levels.webp)

An object in an object in an object.

1. **Level 1.**
2. **Level 2.**
3. **Level 3.**

:::

The title is an `<h3>` at level 1, and an `<h4>` below. In a component that shows other fields, the form can [count the levels](./container-components#level-alternation) for you.

A section starts closed. `defaultOpen` opens it.

## An optional value

For an optional field the section can start as a button, "Add Parcels", like our own:

::: vue

```vue fragment
<AsCollapsible
  :level="level ?? 1"
  :path="path"
  :title="title"
  :optional="optional"
  :optional-enabled="model.value != null"
  :on-add="() => onToggleOptional?.(true)"
  :locked="disabled || readonly"
  default-open
>
```

:::

::: react

```tsx fragment
<AsCollapsible
  level={level}
  path={path}
  title={title}
  optional={optional}
  optionalEnabled={isSet}
  onAdd={() => onToggleOptional?.(true)}
  locked={disabled || readonly}
  defaultOpen
>
```

:::

`locked` turns the button off in a read-only or disabled field. For a [related row](./nested-objects#related-rows) that a stored record does not have, `onToggleOptional` is missing: show a text such as "No customer" there, or the button stands there for nothing. To take the value away again, put a button into the header that calls `onToggleOptional(false)`. All props are in the reference: [Vue](/api/vue-form#ascollapsible), [React](/api/react-form#ascollapsible).

## Lines to the edge of a card {#full-bleed-dividers-in-a-padded-card}

The lines between the sections end where your card has its padding. Set the variable `--as-inset` to this padding, and they reach the edges. The texts stay where they are:

::: vue

```vue fragment
<div style="padding: 24px; --as-inset: 24px">
  <AsForm :def="def" :form-data="formData" :types="types" />
</div>
```

:::

::: react

```tsx fragment
<div style={{ padding: 24, "--as-inset": "24px" } as React.CSSProperties}>
  <AsForm def={def} formData={formData} types={types} />
</div>
```

:::

With a larger value the lines stick out of the card. In our own cards inside of a form it is set already.

## Next steps

- [Open and Close Sections](./sections): all sections of a form at once
- [Components That Hold Fields](./container-components)
- [Mark Changed Fields](./changed-marks): what `isDirty` shows
