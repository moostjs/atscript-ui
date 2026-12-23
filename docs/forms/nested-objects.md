---
outline: deep
---

# Nested Objects

Object types in `.as` schemas nest naturally. `AsObject` renders the
root field as an iterator grid and every deeper **section** as a
collapsible, with path-aware children that compute absolute paths
automatically.

## Section or namespace

Not every nested object becomes a section. An object prop is a
**section** when it carries at least one annotation that gives it an
identity of its own:

| Annotation                               | Effect                                     |
| ---------------------------------------- | ------------------------------------------ |
| `@meta.label`                            | Section with that title                    |
| `@meta.description`                      | Section with a description under the title |
| `@ui.form.component`                     | Your component renders the whole object    |
| `@ui.form.type` / `@ui.type`             | Dispatches to that entry in the types map  |
| `@ui.form.hidden` / `@ui.form.fn.hidden` | The object and everything under it hides   |

An object with none of them is a **namespace**: it is not a field, and
its children render inline in the parent's grid at their full dotted
paths. That is what keeps a DB-flattened struct (`addr.street` stored
as `addr__street`) from growing chrome nobody asked for.

```atscript
export interface Example {
    // Namespace — renders `street` and `city` straight into the parent grid
    address: {
        street: string
        city: string
    }

    // Section — renders a collapsible titled "Billing"
    @meta.label 'Billing'
    billing: {
        iban: string
    }
}
```

Without a label, a section falls back to the prop name as its title.

::: tip It makes no difference whether the object is written inline or
referenced
`address: Address` and `address: { … }` follow exactly the same rule.
Annotations on the referenced declaration count as if written at the
prop, so an `@meta.label`-annotated interface is a section everywhere
it is used.
:::

`@ui.form.order` is **not** in the table: order positions a field among
its siblings, and a namespace object has no position of its own — its
children carry their own order. Give the object a label if you want to
place it as a unit.

## Recursive types and navigation fields

A type may contain itself — a tree node with `children: Node[]`, two
interfaces that point at each other, a union holding the type. Forms build
for any such type: the nested definitions repeat instead of expanding
forever, and the form renders as deep as the data goes. A recursive object
without an identity annotation still becomes a **section** where it closes
the loop (it can't render inline — that would never end).

```atscript
export interface Category {
    name: string
    parent?: Category      // a section — the type reached again
    children?: Category[]  // an array of the same type
}
```

Navigation fields of a db table — `@db.rel.from`, `@db.rel.to`,
`@db.rel.via`, `@db.rel.store` — are **not** form fields by default: they hold related rows
(loaded with `$with`), not data the row's own form edits, and a two-way pair
points straight back at the form's type. The form leaves them out, its
validator ignores loaded related rows, and neither the submitted data nor
the patch carries them — at any depth, so a create or "duplicate" form
seeded from a row loaded with `$with` does not write the related rows back.
Edit the foreign key instead (see [References (FK)](/forms/references)).
Building a payload yourself? `omitSkippedNavFields(def, data)` from
`@atscript/ui` returns a copy without them.

To edit related rows inside the form anyway, annotate the navigation field
with any `@ui.form.*` — even just its position:

```atscript
@db.table 'orders'
export interface Order {
    @meta.id
    id: number

    @db.rel.from
    @ui.form.order 5
    lines?: OrderLine[]   // rendered; `OrderLine.order` (the way back) stays out
}
```

An opted-in navigation object (`@db.rel.to`) always renders as its own
section, never inlined into the parent's fields. Opting in means the form
**writes the related rows**: a changed one goes into the submitted data and
the patch, and the db performs a nested write to the related table — make
sure that is what the form is for, and that the server allows it.

## The canonical example

A `NestedForm.as` schema that builds a two-level company profile.

```atscript
@meta.label 'Company Profile'
@ui.form.submit.text 'Save Profile'
export interface NestedForm {
    @meta.label 'Company Name'
    @meta.required 'Company name is required'
    @ui.form.order 1
    companyName: string

    @meta.label 'Headquarters'
    @ui.form.order 2
    address: {
        @meta.label 'Street'
        @meta.required 'Street is required'
        street: string

        @meta.label 'City'
        @meta.required 'City is required'
        city: string

        @meta.label 'ZIP Code'
        @meta.required 'ZIP code is required'
        zip: string

        @meta.label 'Country'
        country: {
            @meta.label 'Country Name'
            @meta.required 'Country name is required'
            name: string

            @meta.label 'Country Code'
            @meta.required 'Country code is required'
            @ui.form.fn.hint '(v) => v && v.length !== 2 ? "Use a 2-letter ISO code" : ""'
            code: string
        }
    }

    @meta.label 'Contact'
    @ui.form.order 10
    contact: {
        @meta.label 'Contact First Name'
        @meta.required 'First name is required'
        firstName: string

        @meta.label 'Contact Last Name'
        lastName?: string

        @meta.label 'Contact Email'
        @ui.form.fn.description '(v, data, ctx, entry, t) => data.contact?.firstName ? t("Email for {name}", { name: data.contact.firstName }) : "Contact email address"'
        email?: string.email

        @meta.label 'Department'
        department: {
            @meta.label 'Department Name'
            name?: string

            @meta.label 'Floor'
            @expect.min 1, 'Floor must be at least 1'
            @expect.max 100, 'Floor must be at most 100'
            floor?: number

            @meta.label 'Room'
            @ui.form.fn.hidden '(v, data) => !data.contact?.department?.floor'
            room?: string
        }
    }
}
```

Mount it like any other form:

::: vue

```vue
<script setup lang="ts">
import { AsForm, createDefaultTypes, createAsFormDef } from "@atscript/vue-form";
import { NestedForm } from "./NestedForm.as";

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(NestedForm);
const onSave = (data: NestedForm) => console.log(data);
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" @submit="onSave" />
</template>
```

:::

::: react

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { NestedForm } from "./NestedForm.as";

const types = createDefaultTypes();

export function Company() {
  const { def, formData } = useAsFormDef(NestedForm);
  return (
    <AsForm def={def} formData={formData} types={types} onSubmit={(data) => console.log(data)} />
  );
}
```

:::

## How nesting renders

- The **root** level (`NestedForm`) is the form itself — its
  `@meta.label` becomes the form title.
- The **first nested level** (`address`, `contact`) renders inside a
  collapsible section. The section's open/closed state lives in the
  shared sections store (see below).
- **Deeper levels** (`address.country`, `contact.department`) render
  as their own collapsible sections — nested inside the parent's body.
  Drop their `@meta.label` and they stop being sections: `country.name`
  and `country.code` would render straight into the `address` grid.

Each `AsObject` shows a header with the field's label, an
error-count badge (if any descendants have errors), and a toggle
arrow.

## Path provision

`AsField` provides its path to the fields inside, which read it with
`useAsPath()`. Each level's
prefix is the parent's prefix joined with this field's prop name:

```text
root:                  ""
└─ address:            "address"
   └─ country:         "address.country"
      └─ name:         "address.country.name"
      └─ code:         "address.country.code"
└─ contact:            "contact"
   └─ department:      "contact.department"
      └─ room:         "contact.department.room"
```

You see these absolute paths in external errors
(`{ "address.street": "Unknown address" }`), in what the form
reports as changed, and in dynamic `data.*` accesses inside
`@ui.form.fn.*` expressions.

## Optional toggle on object fields

Top-level optional fields render with an "enable this section"
affordance — the user expands the placeholder to instantiate the
object's defaults. Closing the placeholder sets the value back to
`undefined`. Behaviour is identical at every depth.

For example:

```atscript
@meta.label 'Billing address'
billingAddress?: {
    street: string
    city: string
}
```

The form renders an "Add billing address" placeholder; clicking it
populates the field with `{ street: "", city: "" }` and opens the
section.

## Error-aware auto-open

The form follows the path of every error and opens the sections
around it. After a
submit with errors in `address.country.code`, both the `address` and
`address.country` sections are open before the next paint.

This combines with [Validation](/forms/validation) — the user sees
exactly which field failed without having to hunt through closed
sections.

### Reading the error counts yourself

::: vue

The same data that drives the collapsed-section badge is available to
your own components via `useAsDescendantErrorCounts()`. It returns a
`ComputedRef<Map<string, number>>` keyed by every dotted-path prefix
that has at least one error at or below it — so `map.get("address")`
is the total error count anywhere under `address`. `AsObject` reads
this map for its badge; you read it to badge a **custom** section shell
(a tabbed layout, a side-nav) or to jump to the first errored section.

```vue fragment
<script setup lang="ts">
import { useAsDescendantErrorCounts } from "@atscript/vue-form";

const errorCounts = useAsDescendantErrorCounts();

function errorsUnder(path: string): number {
  return errorCounts?.value.get(path) ?? 0;
}
</script>

<template>
  <nav>
    <a v-for="s of sections" :key="s.path" :href="`#${s.path}`">
      {{ s.label }}
      <span v-if="errorsUnder(s.path)" class="badge">{{ errorsUnder(s.path) }}</span>
    </a>
  </nav>
</template>
```

The composable returns `undefined` when no `<AsForm>` ancestor supplies
the map — guard the `.value` access as above. The map is computed, so
the counts update reactively as validation runs.

:::

::: react

The same data that drives the badge of a closed section is available to your own
components with `useAsDescendantErrorCounts()`: a map from each path to the
number of errors at it and below. Use it for sections of your own, such as tabs
or a side navigation:

```tsx
import { useAsDescendantErrorCounts } from "@atscript/react-form";

export function SectionLinks({ sections }: { sections: { path: string; label: string }[] }) {
  const errors = useAsDescendantErrorCounts();
  return (
    <nav>
      {sections.map(({ path, label }) => (
        <a key={path} href={`#${path}`}>
          {label} {errors.get(path) ?? ""}
        </a>
      ))}
    </nav>
  );
}
```

It works inside the form, for example in `renderBefore` of `<AsForm>`.

:::

The map mirrors **what fields display right now**, not just the last
submit: a live rule error (per the form's `firstValidation` gating)
counts the moment the field shows it, and fixing a value — typed or
programmatic (e.g. a "discard changes" data restore) — drops the count
immediately, no second submit needed. Submit-time errors for paths no
mounted field owns (a not-selected union variant, an optional-disabled
subtree) stay counted until the data is corrected or the next submit; the
form's banner [lists them](/forms/validation#where-an-error-shows).
External `errors` entries count until dismissed by an edit.

::: vue

## Shared sections store

`AsForm` provides a `AsNestedSectionsStore` so the entire form shares
one expand/collapse registry
([`useAsNestedSectionsStore()`](/api/vue-form#useasnestedsectionsstore-provideasnestedsectionsstore)).

That registry can be **lifted above** the form. Call
`provideAsNestedSectionsStore()` from a page-level setup block when
you want page chrome (Expand All / Collapse All toolbar) to drive the
form's sections.

```vue
<script setup lang="ts">
import {
  AsForm,
  createDefaultTypes,
  createAsFormDef,
  provideAsNestedSectionsStore,
} from "@atscript/vue-form";
import { NestedForm } from "./NestedForm.as";

const sections = provideAsNestedSectionsStore();
const types = createDefaultTypes();
const { def, formData } = createAsFormDef(NestedForm);
</script>

<template>
  <header class="toolbar">
    <button @click="sections.expandAll()">Expand all</button>
    <button @click="sections.collapseAll()">Collapse all</button>
  </header>
  <AsForm :def="def" :form-data="formData" :types="types" />
</template>
```

`AsForm` will inherit the page-supplied store instead of creating its
own. A form rendered inside another form (in a custom field, a dialog)
keeps its own: the outer form's store reaches it only when a store is
provided between the two.

:::

::: react

## Expand all, from the page

A form keeps which of its sections are open. To open and close them from around
the form, make the store in the page and hand it to the form:

```tsx
import {
  AsForm,
  createAsNestedSectionsStore,
  createDefaultTypes,
  useAsFormDef,
  useAsNestedSections,
} from "@atscript/react-form";
import { useState } from "react";
import { NestedForm } from "./NestedForm.as";

const types = createDefaultTypes();

export function CompanyPage() {
  const { def, formData } = useAsFormDef(NestedForm);
  // One store for the life of the page.
  const [sections] = useState(() => createAsNestedSectionsStore());
  const { expandAll, collapseAll, allOpen } = useAsNestedSections(sections);
  return (
    <>
      <button type="button" onClick={allOpen ? collapseAll : expandAll}>
        {allOpen ? "Collapse all" : "Expand all"}
      </button>
      <AsForm def={def} formData={formData} types={types} sections={sections} />
    </>
  );
}
```

Inside a form `useAsNestedSections()` needs no argument. One store can serve
several forms of a page.

:::

### Sections open from the start

::: vue

Sections start closed (array rows and required arrays aside). Set
`default-open-sections` on the form to start them open:

```vue
<AsForm :def="def" :form-data="formData" :types="types" default-open-sections />
```

It also covers a section that appears later, such as an optional object the
user adds. With a lifted store, say it there:
`provideAsNestedSectionsStore({ defaultOpen: true })`.

:::

::: react

Sections start closed (array rows and required arrays aside). Set
`defaultOpenSections` on the form to start them open:

```tsx fragment
<AsForm def={def} formData={formData} types={types} defaultOpenSections />
```

It also covers a section that appears later, such as an optional object the
user adds. With a store of the page, say it there:
`createAsNestedSectionsStore({ defaultOpen: true })`.

:::

## Custom object renderer

Replace `AsObject` for one shape (e.g. an address card with a map
preview) via the components map:

::: vue

```ts
import AddressCard from "./AddressCard.vue";
const components = { "address-card": AddressCard };
```

:::

::: react

```ts
import { AddressCard } from "./address-card";

const components = { "address-card": AddressCard };
```

:::

```atscript
@ui.form.component 'address-card'
address: {
    street: string
    city: string
}
```

::: vue

Inside `AddressCard.vue`, iterate the fields of the object with
`<AsField>` to recurse into the children (or use `AsIterator` for the
default grid):

```vue
<script setup lang="ts">
import { computed } from "vue";
import { isObjectField } from "@atscript/ui";
import { AsField, AsFieldShell, type TAsComponentProps } from "@atscript/vue-form";

const props = defineProps<TAsComponentProps>();
const fields = computed(() =>
  props.field && isObjectField(props.field) ? props.field.objectDef.fields : [],
);
</script>

<template>
  <AsFieldShell v-bind="$props">
    <template #default>
      <div v-for="child of fields" :key="child.name">
        <AsField :field="child" />
      </div>
    </template>
  </AsFieldShell>
</template>
```

`AsFieldShell` keeps the label/description/error chrome consistent
with built-in object fields.

For a renderer that replaces the object's chrome entirely and re-lays-out its
children — a tabbed shell, side-nav, or wizard — reach for the container-renderer
kit (`useAsVisibleFields`, `useAsFieldScope`, `useAsOptionalField`,
`useAsLevel` / `provideAsNestedLevel`, and `AsIterator`'s `:fields` / `:path-prefix`
/ `:levels` props). See [Container renderers](/forms/custom-components#container-renderers).

:::

::: react

The component renders the fields inside with `<AsIterator>`, or with one
`<AsField>` each:

```tsx
import {
  AsFieldShell,
  AsIterator,
  isObjectField,
  type TAsComponentProps,
} from "@atscript/react-form";

export function AddressCard(props: TAsComponentProps) {
  return (
    <AsFieldShell {...props}>
      <div>{isObjectField(props.field) && <AsIterator def={props.field.objectDef} />}</div>
    </AsFieldShell>
  );
}
// It does not use `value`, so it need not render at every key typed inside.
AddressCard.readsValue = false;
```

`<AsFieldShell>` keeps the label, the description and the error as the other
fields have them. For a layout of its own, such as tabs or a wizard, see
[Components that hold other fields](/forms/custom-components-react#components-that-hold-other-fields).

:::

## Dynamic visibility on nested fields

Combine nesting with `@ui.form.fn.*` for context-aware children:

```atscript
@meta.label 'Room'
@ui.form.fn.hidden '(v, data) => !data.contact?.department?.floor'
room?: string
```

`data` is always the **whole form's** domain data — so
`data.contact?.department?.floor` works from any depth. See
[Dynamic Fields](/forms/dynamic-fields).

## Next steps

- [Arrays](/forms/arrays) — array-of-objects and nested arrays.
- [Dynamic Fields](/forms/dynamic-fields) — context-aware sections.
- [Grid Layout](/forms/grid-layout) — splitting nested fields across
  columns.
