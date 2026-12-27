---
description: What Atscript UI does with your annotated types - the logic of forms, tables and multi-step forms for Vue and React, in our look, in your own design or without our components - and what it is not.
---

# What Is Atscript UI

You describe your data in an [`.as` file](https://atscript.dev/packages/typescript/what). Atscript UI makes forms, tables and multi-step forms from it, for Vue 3 and React 19. What belongs into such a file, and what does not, is in [The Atscript Idea](https://atscript.dev/packages/typescript/idea).

**Atscript UI is logic first; the look is yours.** Fields, labels, checks, errors, options, unsaved changes, queries, filters, sorting, pages, selection, actions, saved views and totals come from your types, and live in public composables, hooks and state. The components that ship with it are one look on top of them. Keep them, replace one field or cell, or write all the markup yourself: the logic stays the same.

## One type, a form and a table

```atscript
// src/order.as
@meta.label 'Order'
@db.table 'orders'
export interface Order {
    @meta.id
    @db.default.increment
    @ui.form.hidden
    id: number

    @meta.label 'Total'
    @db.amount.currency 'EUR'
    total: decimal

    @meta.label 'Status'
    status: 'open' | 'paid' | 'shipped'

    @meta.label 'Due'
    @meta.required 'When is it due?'
    due: string.day
}
```

::: vue

```vue
<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { AsTable, AsTableRoot } from "@atscript/vue-table";
import { Order } from "./order.as";

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Order);

function save(order: Order) {
  console.log(order);
}
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" @submit="save" />

  <AsTableRoot url="/api/orders">
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { AsTable, AsTableRoot } from "@atscript/react-table";
import { Order } from "./order.as";

const types = createDefaultTypes();

export function Orders({ save }: { save: (order: Order) => void }) {
  const { def, formData } = useAsFormDef(Order);
  return (
    <>
      <AsForm def={def} formData={formData} types={types} onSubmit={save} />
      <AsTableRoot url="/api/orders">
        <AsTable />
      </AsTableRoot>
    </>
  );
}
```

:::

::: picture
![At the left a form with Total, Status, Due and a button. At the right a table with the same three fields as columns.](/pictures/what.webp)

What this gives, with orders on the server.

1. **An amount in euros**, from `@db.amount.currency`.
2. **A select** with the three values of the type.
3. **The same field as a column.** Its menu sorts and filters, with what fits this type.

:::

The form accepts only an order that follows the rules of the type.

To try it, follow the [Quick Start](./quick-start).

## How much of the look do you want to own? {#your-look}

You can start at any step, and mix them in one app:

| You want                                     | See                                                                                                                                               |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| our look in your colors                      | [Theme](/styling/theme)                                                                                                                           |
| another look of one part, such as the button | [Shortcuts](/styling/shortcuts)                                                                                                                   |
| a component of yours for a field or a cell   | [Your Own Field Component](/forms/custom-components), [Cells of Your Own](/tables/custom-cells)                                                   |
| rows as cards, or in a list of yours         | [Your Own Table UI](/tables/own-ui)                                                                                                               |
| a form in a layout of yours                  | [A Form in Your Own Layout](/forms/own-ui)                                                                                                        |
| no component of ours that draws something    | forms with [Vue](/forms/own-ui-vue) or [React](/forms/own-ui-react), tables with [Vue](/tables/own-table-vue) or [React](/tables/own-table-react) |

A design of your own, or a phone layout, is no reason to write forms and lists by hand. [Your Design, Our Logic](./your-design) shows both without one component of our look.

## What it does for you

- **[Forms](/forms/)** with nested objects, lists, [rules](/forms/validation), fields that [depend on others](/forms/dynamic-fields), and pickers for [records of another table](/forms/references).
- **[Tables](/tables/)** that sort, filter and search on the server, with [saved views](/tables/presets), [actions](/tables/actions), [totals per group](/tables/totals), [KPI tiles](/tables/kpis), [charts](/tables/charts) and [export](/tables/export).
- **[Workflows](/workflows/)**: forms of several steps. Your server decides which step comes next.
- **Your language.** All texts, numbers and dates [follow the user](./i18n).

## What it is not

- **Not a component library** for a whole app. It brings what forms and tables need, but no page layout or navigation.
- **Not a server.** A form hands you its data. A table reads from an address of yours: [Atscript DB](https://db.atscript.dev/http/) serves it, or [your own function](/tables/query-function) does.
- **Not a page builder.** Types are source files that developers write.

## How it fits with the sister projects

| Project                                                   | What it adds                                                                                                     |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| [Atscript](https://atscript.dev/packages/typescript/what) | the `.as` language, its compiler, and the rules that check data                                                  |
| [Atscript DB](https://db.atscript.dev/guide/what)         | tables in your database, and the REST API that our tables read                                                   |
| [Moost](https://moost.org/moost/what)                     | the server framework under that API and under the workflows                                                      |
| [Aooth](https://aooth.moost.org/guide/what)               | sign-in, roles and permissions; its forms [are shown with this UI](https://aooth.moost.org/moost/spa-components) |
| [Vunor](https://vunor.atscript.dev/guide/what-is-vunor)   | the theme behind the styles, with a [Theme Builder](/styling/theme#theme-builder)                                |

[Atscript OData](https://odata.atscript.dev/guide/) and [Atscript for Java](https://java.atscript.dev/guide/) use the same tables and forms with other servers.

## Next steps

- [Your Design, Our Logic](./your-design): cards on a phone, and a form with one question at a time
- [Why Atscript UI](./why): when to choose it, and when not to
- [Quick Start](./quick-start): a form on the page, step by step
- [Core Concepts](./): the words that this documentation uses
