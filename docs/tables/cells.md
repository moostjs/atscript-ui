---
outline: deep
---

# Cells

Every visible column in `<AsTable>` has a component for its cells: one of the
built-in ones, by the column's type, or one of yours, by a name in the `.as`
file.

## Default cell-type map

`createDefaultCellTypes()` returns a fresh, mutable map seeded with
every built-in. Spread it to add or replace entries:

::: vue

```ts
import { createDefaultCellTypes } from "@atscript/vue-table";

const types = {
  ...createDefaultCellTypes(),
  rating: MyRatingCell,
};
```

:::

::: react

```tsx
import { createDefaultCellTypes } from "@atscript/react-table";
import { MyRatingCell } from "./cells/MyRatingCell";

const types = {
  ...createDefaultCellTypes(),
  rating: MyRatingCell,
};
```

:::

The seeded entries:

| Column type                      | Component          |
| -------------------------------- | ------------------ |
| `text`, `boolean`, `enum`, `ref` | `AsTableCellValue` |
| `number`                         | `AsCellNumber`     |
| `date`, `datetime`, `relative`   | `AsCellDate`       |
| `array`                          | `AsCellArray`      |
| `object`                         | `AsCellJson`       |
| `union`                          | `AsCellUnion`      |
| `__actions` (synthesised pseudo) | `AsRowActions`     |

A `T | null` column takes the type of its value: `number.timestamp | null`
is a `datetime` column, `string.date | null` a `date` one, `number | null`
a `number` one. A union of literals is an `enum` column (`boolean | null` a
`boolean` one); only a union of several types is a `union` column.

Pass the map to the table root:

::: vue

```vue
<AsTableRoot url="/db/products" :types="types">
  <AsTable />
</AsTableRoot>
```

:::

::: react

```tsx fragment
<AsTableRoot url="/db/products" types={types}>
  <AsTable />
</AsTableRoot>
```

:::

Without `types` each cell shows its plain text. Every built-in cell also has
a path of its own, for a map with a few of them:
`@atscript/vue-table/as-cell-date` (a default export) or
`@atscript/react-table/as-cell-date` (`{ AsCellDate }`).

## Resolution rules

The component of a column is the one `@ui.table.component "name"` names in
`components`, else the one of its type in `types`, else `AsTableCellValue`.

::: vue

A table of your own does the same with
[`resolveCellComponent(column, useTableContext())`](/api/vue-table#resolvecellcomponent-column-ctx),
and binds a cell's `@ui.table.classes` / `styles` / `attr` with
[`state.cellBindings(row, column, index)`](/api/vue-table#cell-bindings).

:::

::: react

A table of your own does the same with `useAsCellComponents(columns)`, and
gets a cell's `@ui.table.classes` / `styles` / `attr` from `useAsRowCells`:
see [Your own UI](/tables/own-ui-react#a-table-of-your-own).

:::

## Display-only columns

A column declared through
[`displayColumns`](/tables/customization#display-only-columns) follows the
same rule. It has no server field behind it, so it has no value, and the
default cell is empty — say what goes into it:

::: vue

```vue
<AsTableRoot :display-columns="[{ key: 'margin', label: 'Margin' }]" url="/db/orders">
  <AsTable>
    <template #cell-margin="{ row }">
      <td>{{ format(Number(row.revenue) - Number(row.cost)) }}</td>
    </template>
  </AsTable>
</AsTableRoot>
```

:::

::: react

```tsx fragment
const DISPLAY_COLUMNS = [{ key: "margin", label: "Margin" }];
const cells: AsCells = {
  margin: ({ row }) => format(Number(row.revenue) - Number(row.cost)),
};

<AsTableRoot displayColumns={DISPLAY_COLUMNS} url="/db/orders">
  <AsTable cells={cells} />
</AsTableRoot>;
```

:::

…or give it a named component (`component: 'marginCell'` with `components`),
or a cell type (`type: 'number'` with `types`). Whatever it reads must be in
the row — add it with `alwaysSelected` when it isn't one of the visible
columns.

## Built-in cells

What a cell gets, and how to write one: [Custom Cells](/tables/custom-cells#the-cell-contract).

The text cells — `AsTableCellValue`, `AsCellNumber`, `AsCellDate` and the
primitive branch of `AsCellUnion` — all show one text. A cell of yours gets
it from [`useCellText`](/tables/custom-cells#the-cell-contract). It covers:

- option labels of a union or boolean column (`@ui.literalLabel`), and
  `Yes` / `No` for a boolean in any column;
- a code with its text — a dictionary's label
  ([`@ui.dict.label`](/forms/references#a-code-with-its-text-ui-dict-label),
  read by key, the code alone until it arrives) or the row's
  [`@ui.valueLabel`](/forms/references#a-code-with-a-text-of-the-row-ui-valuelabel)
  text: `Laptops (2)`;
- numbers and dates as described below, in the cell locale and the table's
  time zone;
- an array's items, each worded as above, joined with `, `;
- anything else as text; nullish values render as empty.

The chips of `AsCellArray` and of `AsCellUnion`'s array branch are the same
item texts, one per chip.

### `AsTableCellValue`

The default for scalar types (`text`, `boolean`, `enum`, `ref`). Adds
`as-cell-number` when the column happens to be numeric so right
alignment kicks in.

### `AsCellNumber`

Locale-formatted, right-aligned, tabular-nums: the number in its currency
(`@db.amount.currency` / `.ref`), else with its scale (`@db.column.precision`)
and unit (`@db.unit` / `.ref`, written after it: `12.5 kg`) — resolved by
[`resolveMeasurement`](/api/ui#misc-utilities), as a form field's.

These annotations reach the table in the `/meta` type.

A number reads the same in a table and in a form.

A `decimal` or `long` column renders here too (`type: 'number'`). Its value
arrives as text and is shown from that text, never through a JS number — in
this cell and in `AsTableCellValue`: no digit is rounded (a
long above 2^53, a decimal past 15 significant digits), and without
`@db.column.precision` a decimal keeps the fraction digits it is served with
(`"12.50"` from PostgreSQL or MySQL shows two). A currency amount too:
`Intl.NumberFormat` formats it from its text, never rounded to the
currency's digits (`"12.505"` USD shows `$12.505`, `"1234.50"` JPY
`¥1,234.50`). A local sort orders such a column by value, not by its text.

### `AsCellDate`

Locale-and-timezone aware. The column type picks the format:

- `date` → `{ year, month: 'short', day: '2-digit' }`
- `datetime` → adds `{ hour: '2-digit', minute: '2-digit' }`
- `relative` → how long ago, in the largest unit reached (e.g. `3 hours ago`).

A `number.timestamp` or `string.isoDate` column is a `datetime` column by
default and a `string.date` column a `date` one. A date-only value
(`2026-10-05`) shows the same day in every zone; a value with a time is
shown in the cell time zone — see
[`toDate`](/api/ui#misc-utilities). Null-like values (`null` /
`undefined` / `""`), an impossible day (`2026-02-30`) and the Unix-epoch
sentinel (the instant `0`) render as blank cells; the calendar date
`1970-01-01` shows.

The tooltip (`title`) has the exact time as an ISO string.

### `AsCellArray`

Chips when every element is primitive — each item's text (option labels,
`Yes` / `No`, codes with their dictionary text); a popover button with a JSON tree when at least one element is a
non-primitive. Empty arrays render as blank.

### `AsCellJson`

Button glyph (`{}`) opens a popover that pretty-prints the object as
a JSON tree. Used for free-form `@db.json` columns.

### `AsCellUnion`

Dispatches by runtime shape — primitive → text, object → JSON
popover, array of primitives → chips (option labels too, as in
`AsCellArray`), array of objects → JSON popover. Useful for tagged-union columns where each variant renders
differently per row.

## The language and time zone of cells {#cell-locale}

Numbers and dates are shown in the language and the time zone of the browser,
unless you say otherwise: a language tag and an IANA time zone for every
table below, such as the ones the user has chosen.

::: vue

```vue
<script setup lang="ts">
import { provideCellLocale, useAppPrefs } from "@atscript/vue-table";

const { prefs } = useAppPrefs({ url: "/api/db/_presets" });
provideCellLocale(() => ({
  language: prefs.value.language,
  timezone: prefs.value.timezone,
}));
</script>
```

`provideCellLocale` takes a value, a ref or a getter. A cell of yours reads
them with `useCellLocale()`.

:::

::: react

```tsx
import type { ReactNode } from "react";
import { AsCellLocaleProvider, useAppPrefs } from "@atscript/react-table";

export function UserLocale({ children }: { children: ReactNode }) {
  const { prefs } = useAppPrefs({ url: "/api/db/_presets", app: "shop" });
  return (
    <AsCellLocaleProvider language={prefs.language} timezone={prefs.timezone}>
      {children}
    </AsCellLocaleProvider>
  );
}
```

A cell of yours reads them with `useCellLocale()`: `{ locale, timezone }`.

:::

## Adding a custom cell renderer

Two-step: tag the field with `@ui.table.component`, then register the
component in the `components` map. `@ui.table.type` and `@ui.type` are for
the built-in cell types above.

```atscript
@meta.label 'Rating'
@ui.table.component 'rating'
rating: number
```

::: vue

```ts
import MyRatingCell from "./cells/rating.vue";

const components = { rating: MyRatingCell };
```

:::

::: react

```tsx
import { MyRatingCell } from "./cells/MyRatingCell";

const components = { rating: MyRatingCell };
```

:::

Pass it as `components` of `<AsTableRoot>`.

::: tip Which map

- `types` — by cell type: the built-in ids (`text`, `number`, `date`,
  `array`, …), chosen by the column or by `@ui.table.type` / `@ui.type`.
- `components` — your cells by name, chosen by `@ui.table.component`.

:::

## Interactive controls inside a cell

A `<button>`, link, form control or `role="button"`-style widget
inside a cell keeps Enter and Space for itself — table nav does not
consume them, so a keyboard user can operate the control without the
row activating underneath. Recognised as interactive: `button`,
`a[href]`, `input`, `select`, `textarea`, `summary`,
`[contenteditable]`, and `role` in `button` / `link` / `checkbox` /
`menuitem` / `switch` / `tab` / `option`.

To opt a control back OUT — i.e. let Enter fall through to the row's
default action even though focus is on the control — add
`data-as-nav-keys`:

::: vue

```vue
<template #cell-status="{ row }">
  <td>
    <!-- Enter opens the row, as it would anywhere else in the table. -->
    <button type="button" data-as-nav-keys>{{ row.status }}</button>
  </td>
</template>
```

:::

::: react

```tsx fragment
const cells: AsCells = {
  // Enter opens the row, as it would anywhere else in the table.
  status: ({ value }) => (
    <button type="button" data-as-nav-keys>
      {String(value)}
    </button>
  ),
};
```

:::

## Next steps

- [Custom Cells](/tables/custom-cells) — write your own.
- [Customization](/tables/customization) — replace dialogs, header
  cells, row actions, the column menu.
