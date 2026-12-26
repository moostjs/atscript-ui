---
description: What Atscript UI does with your annotated types - forms, tables and multi-step forms for Vue and React - what it is not, and how it fits with its sister projects.
---

# What Is Atscript UI

You describe your data in an [`.as` file](https://atscript.dev/packages/typescript/what). Atscript UI renders forms, tables and multi-step forms from it, with components for Vue 3 and React 19.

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
    due: string.date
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

The form shows an amount in euros, a select with three values and a date input, and accepts only an order that follows the rules of the type. The table shows the same fields as columns, with sorting and filters that fit each of them.

To try it, follow the [Quick Start](./quick-start).

## What it does for you

- **[Forms](/forms/)** with nested objects, lists, [rules](/forms/validation), fields that [depend on others](/forms/dynamic-fields), and pickers for [records of another table](/forms/references).
- **[Tables](/tables/)** that sort, filter and search on the server, with [saved views](/tables/presets), [actions](/tables/actions), [totals per group](/tables/totals), [charts](/tables/charts) and [export](/tables/export).
- **[Workflows](/workflows/)**: forms of several steps. Your server decides which step comes next.
- **Your look.** Set your [colors](/styling/theme), restyle [a single part](/styling/shortcuts), or put [your own components](/forms/customization) in place of ours.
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

- [Why Atscript UI](./why): when to choose it, and when not to
- [Quick Start](./quick-start): a form on the page in five minutes
- [Core Concepts](./): the words that this documentation uses
