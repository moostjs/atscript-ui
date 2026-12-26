---
description: Write your own table cells in Vue and React - for one column by its name or for all dates - with the text our cells show, buttons that work with the keyboard, and state that stays with its row.
---

# Cells of Your Own

A status in color, a small picture, a link: write the cell yourself, and the table does the rest. There are three ways, by how far the cell reaches:

| The cell is for                   | Do this                                                                                                     |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| one column of one table           | say what goes into the cell, right at the table: [A cell and a header of one column](./customization#slots) |
| some columns, in all tables       | [name it in the type](#by-name)                                                                             |
| all dates, all numbers, all lists | [put it in the place of ours](#by-type)                                                                     |

This page is about the second and the third: a component that is used again.

## A cell by its name {#by-name}

Give the field a name for its cell:

```atscript
// src/order.as
export interface Order {
    @meta.label 'Status'
    @ui.literalLabel 'open', 'Open'
    @ui.literalLabel 'paid', 'Paid'
    @ui.literalLabel 'shipped', 'On its way'
    @ui.table.component 'status' // [!code highlight]
    status: 'open' | 'paid' | 'shipped'
}
```

Write the component. It makes the `<td>`:

::: vue

```vue
<!-- src/StatusCell.vue -->
<script setup lang="ts">
import { computed } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { getCellValue, useCellText } from "@atscript/vue-table";

const props = defineProps<{ row: Record<string, unknown>; column: ColumnDef }>();
const { cellText } = useCellText();

const COLORS: Record<string, string> = { open: "#8a4b00", paid: "#1b6e3c", shipped: "#555" };
const color = computed(() => COLORS[String(getCellValue(props.row, props.column.path))]);
</script>

<template>
  <td>
    <strong :style="{ color }">{{ cellText(row, column) }}</strong>
  </td>
</template>
```

:::

::: react

```tsx
// src/status-cell.tsx
import { useCellText, type AsCellComponentProps } from "@atscript/react-table";

const COLORS: Record<string, string> = { open: "#8a4b00", paid: "#1b6e3c", shipped: "#555" };

export function StatusCell({ row, value, column, cellProps }: AsCellComponentProps) {
  const text = useCellText(row, column);
  return (
    <td {...cellProps}>
      <strong style={{ color: COLORS[String(value)] }}>{text}</strong>
    </td>
  );
}
```

:::

Fixed colors stay the same in dark mode. With [UnoCSS](https://unocss.dev/), `<strong class="as-status-badge scope-good">` makes a label in a [color of the theme](https://vunor.atscript.dev/guide/colors) that fits both: see [Styles for Your Own Markup](/styling/own-markup).

And give it to the tables under this name:

::: vue

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import { AsTable, AsTableRoot, createDefaultCellTypes } from "@atscript/vue-table";
import StatusCell from "./StatusCell.vue";

const types = createDefaultCellTypes();
const components = { status: StatusCell };
</script>

<template>
  <AsTableRoot url="/api/orders" :types="types" :components="components">
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx
// src/orders-page.tsx
import { AsTable, AsTableRoot, createDefaultCellTypes } from "@atscript/react-table";
import { StatusCell } from "./status-cell";

const types = createDefaultCellTypes();
const components = { status: StatusCell };

export const OrdersPage = () => (
  <AsTableRoot url="/api/orders" types={types} components={components}>
    <AsTable />
  </AsTableRoot>
);
```

Make both maps outside of the component, or in `useMemo`.

:::

A table that does not have the name shows its usual cell, and says so in the console during development. So one type can serve tables with and without your cell.

## A cell for a whole type {#by-type}

Replace an entry in the map of [our cells](./cells#default-cell-type-map). Every column of this type gets it:

::: vue

```ts
import { createDefaultCellTypes } from "@atscript/vue-table";
import DayCell from "./DayCell.vue";

export const types = { ...createDefaultCellTypes(), date: DayCell, datetime: DayCell };
```

:::

::: react

```ts
import { createDefaultCellTypes } from "@atscript/react-table";
import { DayCell } from "./day-cell";

export const types = { ...createDefaultCellTypes(), date: DayCell, datetime: DayCell };
```

:::

If a column has both, the name wins.

## What a cell gets, and what it has to do {#the-cell-contract}

::: vue

| Prop     | What it is                                                                          |
| -------- | ----------------------------------------------------------------------------------- |
| `row`    | the row as the server sent it                                                       |
| `column` | the column: `path`, `label`, `type`, `options` and [more](/api/ui-tables#columndef) |

- **Return one `<td>`.** Vue puts the role, and the class, the style and the attributes of the type (`@ui.table.classes` and the like), on it by itself.
- **Declare both props**, also when you use only one. A prop that is not declared ends up as text in the HTML.
- The value is `getCellValue(row, column.path)`. It also reads a path with a dot, such as `shipTo.city`.
- What `@ui.table.attr 'max', '100'` names arrives as a prop if you declare it, else as an attribute of the `<td>`.

:::

::: react

| Prop        | What it is                                                                          |
| ----------- | ----------------------------------------------------------------------------------- |
| `row`       | the row as the server sent it                                                       |
| `value`     | its value in this column                                                            |
| `column`    | the column: `path`, `label`, `type`, `options` and [more](/api/ui-tables#columndef) |
| `cellProps` | for the `<td>`: its role, and the class, the style and the attributes of the type   |

- **Return one `<td>`, and spread `cellProps` on it.** For a class of your own, join both: ``className={`${cellProps.className ?? ""} mine`}``.
- Another field with a dot in its path is `getCellValue(row, "shipTo.city")`.

:::

- `row` has the fields of the visible columns and the key. A cell that needs another field [asks for it](./extra-fields).
- The value can be missing. A row can come from an older record, or be one whose field the user may not see.
- The [export](./export) does not run your cells. It writes the text that our cell would show.

## The text our cells show {#cell-text}

::: vue

`useCellText()` gives the text of our own cell for any row and column, as in the example above: labels, amounts, dates in the [language of the cells](./cells#cell-locale). For a list, `cellItems` gives one text for each value:

```vue
<!-- src/ExtrasCell.vue -->
<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";
import { useCellText } from "@atscript/vue-table";

defineProps<{ row: Record<string, unknown>; column: ColumnDef }>();
const { cellItems } = useCellText();
</script>

<template>
  <td>
    <em v-for="(text, index) in cellItems(row, column)" :key="index" style="margin-right: 0.5em">{{
      text
    }}</em>
  </td>
</template>
```

`cellItems` is `undefined` for an empty list, and for a list of objects.

:::

::: react

`useCellText(row, column)` gives the text of our own cell, as in the example above: labels, amounts, dates in the [language of the cells](./cells#cell-locale). For a list, `useCellItems` gives one text for each value:

```tsx
// src/extras-cell.tsx
import { useCellItems, type AsCellComponentProps } from "@atscript/react-table";

export function ExtrasCell({ row, column, cellProps }: AsCellComponentProps) {
  const items = useCellItems(row, column) ?? [];
  return (
    <td {...cellProps}>
      {items.map((text, index) => (
        <em key={index} style={{ marginRight: "0.5em" }}>
          {text}
        </em>
      ))}
    </td>
  );
}
```

`useCellItems` gives `undefined` for an empty list, and for a list of objects.

:::

In a column that refers to another table, the cell shows the code first and the name when it has arrived. The names are only asked for if your cell uses this text.

Outside of a table, and on a server, [`formatFieldValue()`](./cells#without-a-table) gives the same text.

## A button in a cell {#buttons}

A click on a row can select it, and Enter can open it. A button in the cell has to keep both for itself:

::: vue

```vue
<!-- src/CopyCell.vue -->
<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";

defineProps<{ row: Record<string, unknown>; column: ColumnDef }>();
const copy = (text: unknown) => navigator.clipboard.writeText(String(text));
</script>

<template>
  <td>
    <button type="button" @click.stop="copy(row.id)">Copy {{ row.id }}</button>
  </td>
</template>
```

:::

::: react

```tsx
// src/copy-cell.tsx
import type { AsCellComponentProps } from "@atscript/react-table";

export function CopyCell({ row, cellProps }: AsCellComponentProps) {
  return (
    <td {...cellProps}>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          void navigator.clipboard.writeText(String(row.id));
        }}
      >
        Copy {String(row.id)}
      </button>
    </td>
  );
}
```

:::

- **The click:** stop it, as above. Otherwise it is a click on the row as well.
- **Enter and Space:** the table leaves them to a button, a link, an input and everything else that has a role such as `button` or `switch`. A `<div>` with a click handler gets neither.
- If Enter should open the row although the focus is on the button, give the button the attribute `data-as-nav-keys`.

For something that is done with a row, take an [action](./actions) in place of a button in a cell. It has its question, its form and its refusals already.

## A cell with a state of its own {#state}

An open detail or a half-typed text belongs to one row. The table shows other rows in the same place after sorting, on another page, and while a long table scrolls.

::: vue

Vue keeps the component at its place, so its state would stay for another row. Give the part with the state the key of the row, and it starts anew:

```vue
<!-- src/NoteCell.vue -->
<script setup lang="ts">
import type { ColumnDef } from "@atscript/ui";
import NoteEditor from "./NoteEditor.vue";

defineProps<{ row: Record<string, unknown>; column: ColumnDef }>();
</script>

<template>
  <td>
    <NoteEditor :key="String(row.id)" :row="row" />
  </td>
</template>
```

:::

::: react

The state goes with its row, if the table knows which row is which: by `@meta.id` in the type, or by `rowValueFn` of `<AsTableRoot>`. Without both, it stays at its place and is shown with another row after sorting.

:::

When the row leaves the page, the state is gone. What has to outlast that belongs into your page, stored by the key of the row.

## Next steps

- [Fields a Cell Needs](./extra-fields): the name next to the picture
- [Built-in Cells](./cells)
- [Replace Parts of a Table](./customization)
