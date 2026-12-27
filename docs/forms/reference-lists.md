---
description: Show the values of another table as a dropdown or as radio buttons, choose the columns of the picker, open a dialog with a whole table, or put your own way to pick next to the list.
---

# Dropdowns and Picker Dialogs

A [reference](./references) shows a list to search in. A handful of countries is better in a dropdown, and among thousands of customers people want a table with filters. The field stays the same, only its look changes.

## A dropdown {#a-dropdown-from-a-dictionary}

```atscript
// src/ship-to.as
import { Country } from './places'

export interface ShipTo {
    @meta.label 'Country'
    @ui.form.type 'select' // [!code highlight]
    @ui.valueHelp Country, 'code'
    country?: string
}
```

`'radio'` makes radio buttons. Both read the values once, and again when a [field that they depend on](./reference-bindings#values-of-the-form-narrow-the-picker) changes.

- An option shows the label of the row, and after a dash its description if there is one. The key is not shown.
- **With more than 200 values the field becomes a search list again.** During development the console says so. A dropdown that fits today changes when the table grows, so take it only for lists that stay short.
- Options that the field declares itself, as `'DE' | 'ES'` or with `@ui.form.options`, win. Then the table is not read.
- A stored value that is no longer in the table stays selected, and shows as it is stored.
- When several rows hold the same value, choosing it [fills](./reference-bindings#a-pick-fills-other-fields-ui-valuehelp-fill) nothing, because the row is not known.

## A dialog with a table {#a-picker-dialog-asrefpicker}

`AsRefPicker` adds a way from the list to the whole table:

::: picture
![First the field Customer with a button at its right side and an open list, below which stands "See all". Then a dialog with a search box and a table of the customers.](/pictures/forms-reference-dialog.webp)

1. **The button** beside the input, and **See all** below the list, open the dialog.
2. **The dialog** has the table with its filters, sorting and all its rows. A double click or Enter picks a row.

:::

It comes with the package for tables:

::: vue

```bash
npm install @atscript/vue-table
```

```ts
// src/form-types.ts
import { createDefaultTypes } from "@atscript/vue-form";
import { AsRefPicker } from "@atscript/vue-table";

export const types = { ...createDefaultTypes(), ref: AsRefPicker };
```

:::

::: react

```bash
npm install @atscript/react-table
```

```ts
// src/form-types.ts
import { createDefaultTypes } from "@atscript/react-form";
import { AsRefPicker } from "@atscript/react-table";

export const types = { ...createDefaultTypes(), ref: AsRefPicker };
```

The code of the dialog is loaded when it opens for the first time.

:::

Pass these `types` to your forms, and all references have the dialog. The form is still a small one: the table is loaded when somebody asks for it.

**See all** takes the typed text along into the search box of the dialog. The box is only there when the [server can search the table](./references#how-the-picker-resolves-the-target).

### The columns {#dialog-columns-ui-valuehelp-column}

The dialog shows the key, the label and the description. For other columns, name them all, in their order:

```atscript
import { City } from './places'

export interface Pickup {
    @meta.label 'City'
    @ui.valueHelp City, 'id'
    @ui.valueHelp.column 'name' // [!code highlight]
    @ui.valueHelp.column 'zip' // [!code highlight]
    @ui.valueHelp.column 'country' // [!code highlight]
    cityId?: number
}
```

They also count for the filter dialog of a table with this field. A column that a user may not read is left out for this user, if the server [takes it out of `/meta`](https://db.atscript.dev/http/meta-hooks#applymetaoverlay). Otherwise it refuses the whole list.

## When one value stands in several rows {#columns-tell-rows-apart}

Warehouse 7 exists in Germany and in Spain. Its [key has two fields](https://db.atscript.dev/api/tables#composite-primary-keys), and your order stores only one of them:

```atscript
@meta.label 'Warehouse'
@db.table 'warehouses'
@db.http.path '/api/warehouses'
export interface Warehouse {
    @meta.id
    country: string

    @meta.id
    code: string

    @ui.dict.label
    name: string
}

export interface Dispatch {
    @meta.label 'Warehouse'
    @ui.valueHelp Warehouse, 'code'
    @ui.valueHelp.column 'country' // [!code highlight]
    @ui.valueHelp.column 'code' // [!code highlight]
    @ui.valueHelp.column 'name' // [!code highlight]
    warehouse?: string
}
```

The list now says `7 · DE` and `7 · ES`, and without the country the compiler warns that values may repeat. But the order still stores only `7`. To know later which one was meant, store the country as well, in a field that [the pick fills](./reference-bindings#a-pick-fills-other-fields-ui-valuehelp-fill), and use it as a condition of the list.

## Your own button next to the list {#a-picker-of-your-own-next-to-the-list}

`AsRef` is the built-in field. It has a place after the input and one below the list for another way to pick, such as a map or a scanner:

::: vue

```vue
<!-- src/RefWithScan.vue -->
<script setup lang="ts">
import { AsRef, type TAsComponentProps } from "@atscript/vue-form";
import { scan } from "./scanner"; // your own: resolves to a row, or to nothing

const props = defineProps<TAsComponentProps>();

async function pick(selectItem: (row: Record<string, unknown>) => void) {
  const row = await scan();
  if (row) selectItem(row);
}
</script>

<template>
  <AsRef v-bind="props">
    <template #trailing="{ selectItem }">
      <button v-if="!props.disabled && !props.readonly" type="button" @click="pick(selectItem)">
        Scan
      </button>
    </template>
  </AsRef>
</template>
```

```ts
// src/form-types.ts
import { createDefaultTypes } from "@atscript/vue-form";
import RefWithScan from "./RefWithScan.vue";

export const types = { ...createDefaultTypes(), ref: RefWithScan };
```

The slot below the list is `list-end`. To open the dialog with the table from your own button, use [`AsValueHelpDialog`](/api/vue-table#asvaluehelpdialog).

:::

::: react

```tsx
// src/ref-with-scan.tsx
import { AsRef, createDefaultTypes, type AsComponentProps } from "@atscript/react-form";
import { scan } from "./scanner"; // your own: resolves to a row, or to nothing

export function RefWithScan(props: AsComponentProps) {
  return (
    <AsRef
      {...props}
      renderTrailing={({ selectItem }) =>
        !props.disabled &&
        !props.readonly && (
          <button
            type="button"
            onClick={async () => {
              const row = await scan();
              if (row) selectItem(row);
            }}
          >
            Scan
          </button>
        )
      }
    />
  );
}

export const types = { ...createDefaultTypes(), ref: RefWithScan };
```

The place below the list is `renderListEnd`. To open the dialog with the table from your own button, use [`AsValueHelpDialog`](/api/react-table#asvaluehelpdialog).

:::

`selectItem(row)` does what a click in the list does: it stores the value, fills the other fields and validates. So the row needs the stored field and all fields that a fill reads. A fill whose field is missing in the row leaves its target as it is.

Both places also get the typed text, the conditions of the list and functions to close it.

## Next steps

- [Pick from a Dictionary](./reference-bindings): conditions and fills.
- [What You Can Replace](./customization): another component for one field only.
- [Choices, Lists and Tags](./choices): options that are not in a table.
