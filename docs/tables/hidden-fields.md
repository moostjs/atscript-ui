---
description: Users see different fields of the same table - how the server hides a field, what the table does with views and links that name it, and what stays readable.
---

# Fields Hidden by Role

Only the staff may see what an order cost. Everybody else works with the same table, without that column. Your **server**
hides the field. The table then notices by itself that the field is missing, and leaves it out of saved views and links
that name it, so that they still work.

## Hide the field on the server {#server}

This is the part that protects the data. In a controller of Atscript DB it takes these steps:

| Step                                                                                | Without it                                                    |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| [refuse and leave out the field](https://db.atscript.dev/http/field-access)         | everybody can read it from the address of your API            |
| [the same for related rows](https://db.atscript.dev/http/field-access#related-rows) | it can be read through another table                          |
| [refuse to write it](https://db.atscript.dev/http/write-hooks)                      | a user can change a field that they cannot see                |
| [take it out of `/meta`](https://db.atscript.dev/http/meta-hooks#applymetaoverlay)  | the table shows the column and asks for it, and gets an error |

With the roles of [Aooth](https://aooth.moost.org/moost/db-controllers) you write no hooks for this: a role says which fields it
[sees](https://aooth.moost.org/moost/db-read#fields) and which it [may write](https://aooth.moost.org/moost/db-write#allowedfields-and-set), and `/meta` follows.

::: danger Hiding a column in the browser protects nothing
A column that you leave out of `columnNames`, or exclude with an annotation, is not on the page. But a user can still
ask your server for it, with one request typed into the address bar. The same is true for `forceFilters`.
:::

The table reads `/meta` with the rights of the user who is signed in. It keeps the answer, so tell it when another user
signs in: see [Rows from Your Own Server](/tables/query-function).

## Which fields a table can use

A field becomes a column when it is in `fields` of `/meta` and not marked `writeOnly` there. All other fields do not
exist for the table: no column, no filter, no sorting, and [no field for a cell](/tables/extra-fields).

## Tell the user what is missing {#the-report}

Somebody of the staff saves a public view "Expensive orders", with the cost as a column, as a filter and as the sorting.
A user without the right opens it: they get the other columns and filters, and no error. A listener can say so:

::: vue

```vue
<script setup lang="ts">
import { ref } from "vue";
import {
  AsPresetPicker,
  AsTable,
  AsTableRoot,
  type DroppedFieldsReport,
} from "@atscript/vue-table";

const preset = { url: "/api/presets", tableKey: "orders" };
const missing = ref<string[]>([]);

function onDropped({ fields }: DroppedFieldsReport) {
  missing.value = fields;
}
</script>

<template>
  <p v-if="missing.length" role="status">Not available to you: {{ missing.join(", ") }}</p>
  <AsTableRoot url="/api/orders" :preset="preset" @fields-dropped="onDropped">
    <AsPresetPicker />
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
import { useState } from "react";
import { AsPresetPicker, AsTable, AsTableRoot, type AsPresetConfig } from "@atscript/react-table";

const PRESET: AsPresetConfig = { url: "/api/presets", tableKey: "orders" };

export function OrdersPage() {
  const [missing, setMissing] = useState<string[]>([]);
  return (
    <>
      {missing.length > 0 && <p role="status">Not available to you: {missing.join(", ")}</p>}
      <AsTableRoot
        url="/api/orders"
        preset={PRESET}
        onFieldsDropped={({ fields }) => setMissing(fields)}
      >
        <AsPresetPicker />
        <AsTable />
      </AsTableRoot>
    </>
  );
}
```

:::

It is called once each time a view or a link is applied and something was left out. That is no error, so a quiet note is
enough. The report has:

| Field                                                                   | Holds                                                                                 |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `source`                                                                | `"preset"` or `"url"`, or `"model"` for the [groups and charts of your page](#totals) |
| `presetId`                                                              | the view, with `"preset"`                                                             |
| `fields`                                                                | the names of the fields                                                               |
| `columns`, `filterFields`, `filters`, `residual`, `sorters`, `grouping` | what was left out: the parts of the view or of the link                               |

::: warning The names, and the values in the filters, are not secret
The report has the name of the hidden field, and a user can read it in the saved view and in the link too, together with
the value that it is filtered by. If even the name is a secret, or the values are, do not let the staff publish such views
([who may publish](/tables/server-presets#who-may-publish)).
:::

## What is left out {#what-is-left-out}

The user then sees **more** rows than the view meant, never fewer:

- **Columns** keep their order. If none is left, the table shows all it has.
- **Filters** on the field go, the others stay.
- **A condition with several fields**, such as "cost over 100 or paid", goes as a whole.
- **Sorting** by the field goes, the rest keeps its order.
- **Groups** by the field and its totals go, the other levels and totals stay.

## Saved views {#presets}

- The view on the server stays as it is. Somebody with the right still sees all of it.
- For the others it does not count as changed, and `<AsPresetPicker>` says in its menu that some fields are not available.
- **Save** by an owner who has lost the right keeps the hidden parts in the view. Only the widths of hidden columns are lost.
- **Save as…** stores only what the user can see.
- Changes that are not saved yet, in the [browser of the user](/tables/preset-rules#drafts), are treated the same way.

## Links {#urls}

The address stays as it came until the user changes the table. So somebody with the right who gets the same address sees
everything.

A plain `cost=5` in a link is left out without a report. The table cannot tell it from
[a key of your page](/tables/url-keys).

## Totals {#totals}

The server adds up [totals](/tables/totals) with the rights of the user who is signed in:

- **Only rows that this user may see count.** If you [limit the rows](https://db.atscript.dev/http/row-access), somebody who sees only Germany gets the total of Germany, in the line "Total" too.
- **A hidden field makes no groups and has no total.** It is missing in the bar, in the menus and in the settings. A request that asks for it all the same is refused.
- If the hidden field holds the [currency](/tables/totals#currencies) of an amount, this amount has no total either.
- **A [chart](/tables/charts) by such a field, or of it, is not on the page** for this user. In [a chart of your own](/tables/own-charts#own), ask `hasNothing`.
- **A [KPI tile](/tables/kpis) of such a field** is left out, and the others stay.
- **If a user may see none of the fields to group by or to total**, the table says so in place of the groups: "There are no totals to show for you here."

The `grouping` of your page, a chart or a KPI tile can name such a field for the users who see it. For the others it is left out, and reported once, with the `source` `"model"`. A name that is misspelled is reported in the same way.

## Filters of your page {#forcefilters-and-forcesorters}

`forceFilters` and `forceSorters` are **not** left out. They are there to limit the view, so dropping one in silence
would be wrong. With a hidden field in them the server refuses the request, and the table shows its error. Use only fields
that every role may read, or make them depend on the role.

Filters that your page sets itself on a hidden field stay in the state, are not sent, and give no report. During
development the console has a warning.

To do the same in code of your own, `@atscript/ui-table` has the [functions](/api/ui-table-presets#hidden-field-pruning).

## Next steps

- [Hide Fields](https://db.atscript.dev/http/field-access): the code for the server
- [Saved Views on the Server](/tables/server-presets): who reads and writes them
- [Links to a View](/tables/url-links)
