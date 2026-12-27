---
description: The sections of a form - which ones are open at the start, open and close them all from your page, what happens at an error, and show the number of errors in your own navigation.
---

# Open and Close Sections

Each [object](./nested-objects), [list](./arrays) and [tuple](./tuples) with a label is a section with a header. The user opens and closes it with a click.

## Which are open at the start

- **Closed:** objects.
- **Open:** required lists and tuples, the lines of a list, and an optional part that the user has just added.

To start with all of them open:

::: vue

```vue
<AsForm :def="def" :form-data="formData" :types="types" default-open-sections />
```

:::

::: react

```tsx fragment
<AsForm def={def} formData={formData} types={types} defaultOpenSections />
```

:::

This is also so for sections that appear later.

## Sections with an error open {#error-aware-auto-open}

When the user saves and something is wrong, all sections around the wrong fields open. The same happens for [errors of your server](./errors).

::: picture
![A form with two sections after a refused save. First both are open, each with a red message. Then both are closed, each with a red 1 in its header.](/pictures/forms-sections.webp)

1. **After the save** both sections are open, at their errors.
2. **When the user closes them**, the header says how many errors are inside.

:::

## Open and close all from your page {#expand-all-from-the-page}

The form keeps which sections are open. To change it from outside of the form, let your page keep it:

```atscript
// src/order.as
export interface Order {
    @meta.label 'Ship to'
    shipTo: {
        @meta.label 'Street'
        @meta.required 'Enter the street'
        street: string
    }

    @meta.label 'Contact'
    contact: {
        @meta.label 'Email'
        email: string.email
    }
}
```

::: vue

```vue
<!-- src/OrderPage.vue -->
<script setup lang="ts">
import {
  AsForm,
  createAsFormDef,
  createDefaultTypes,
  provideAsNestedSectionsStore,
} from "@atscript/vue-form";
import { Order } from "./order.as";

const sections = provideAsNestedSectionsStore();
const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Order);
</script>

<template>
  <button type="button" @click="sections.allOpen() ? sections.collapseAll() : sections.expandAll()">
    {{ sections.allOpen() ? "Close all" : "Open all" }}
  </button>
  <AsForm :def="def" :form-data="formData" :types="types" />
</template>
```

Every form below this component uses it. To start with open sections here, call `provideAsNestedSectionsStore({ defaultOpen: true })`.

:::

::: react

```tsx
// src/order-page.tsx
import {
  AsForm,
  createAsNestedSectionsStore,
  createDefaultTypes,
  useAsFormDef,
  useAsNestedSections,
} from "@atscript/react-form";
import { useState } from "react";
import { Order } from "./order.as";

const types = createDefaultTypes();

export function OrderPage() {
  const { def, formData } = useAsFormDef(Order);
  const [store] = useState(() => createAsNestedSectionsStore());
  const { allOpen, expandAll, collapseAll } = useAsNestedSections(store);
  return (
    <>
      <button type="button" onClick={allOpen ? collapseAll : expandAll}>
        {allOpen ? "Close all" : "Open all"}
      </button>
      <AsForm def={def} formData={formData} types={types} sections={store} />
    </>
  );
}
```

Several forms can share one store. To start with open sections here, call `createAsNestedSectionsStore({ defaultOpen: true })`.

:::

`setOpen("shipTo", true)` opens a single one, by the path of its field. For a section inside another one, open both.

A form inside another form, such as one in a dialog of a field, keeps its own.

## Links to the sections, with their errors {#reading-the-error-counts-yourself}

A long form can have a list of its sections at the side or on top. The component below shows how many errors each has, and opens it. It has to be inside the form:

::: vue

```vue
<!-- src/SectionLinks.vue -->
<script setup lang="ts">
import { useAsDescendantErrorCounts, useAsNestedSectionsStore } from "@atscript/vue-form";

defineProps<{ links: { path: string; label: string }[] }>();

const errors = useAsDescendantErrorCounts();
const sections = useAsNestedSectionsStore();
</script>

<template>
  <nav>
    <button
      v-for="{ path, label } of links"
      :key="path"
      type="button"
      @click="sections?.setOpen(path, true)"
    >
      {{ label }} {{ errors?.get(path) ?? "" }}
    </button>
  </nav>
</template>
```

Put it into a slot of the form:

```vue
<AsForm :def="def" :form-data="formData" :types="types">
  <template #form.before>
    <SectionLinks :links="[{ path: 'shipTo', label: 'Ship to' }]" />
  </template>
</AsForm>
```

:::

::: react

```tsx
// src/section-links.tsx
import { useAsDescendantErrorCounts, useAsNestedSections } from "@atscript/react-form";

export function SectionLinks({ links }: { links: { path: string; label: string }[] }) {
  const errors = useAsDescendantErrorCounts();
  const { setOpen } = useAsNestedSections();
  return (
    <nav>
      {links.map(({ path, label }) => (
        <button key={path} type="button" onClick={() => setOpen(path, true)}>
          {label} {errors.get(path) ?? ""}
        </button>
      ))}
    </nav>
  );
}
```

Put it into the form:

```tsx fragment
<AsForm
  def={def}
  formData={formData}
  types={types}
  renderBefore={() => <SectionLinks links={[{ path: "shipTo", label: "Ship to" }]} />}
/>
```

:::

The number counts the errors that the fields show at the moment, so it goes down while the user corrects them. A path without errors has no entry.

## Next steps

- [Collapsible Sections](./collapsible-sections): sections with buttons and badges in the header
- [Components That Hold Fields](./container-components): tabs in place of sections
- [Errors from the Server](./errors)
