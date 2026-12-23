---
outline: deep
---

# Cells

Every visible column in `<AsTable>` resolves to a Vue component. The
resolver picks one of the built-in cells based on the column's
`.as`-derived metadata, or honours an explicit named override. Apps
override individual cells without forking the table.

## Default cell-type map

`createDefaultCellTypes()` returns a fresh, mutable map seeded with
every built-in. Spread it to add or replace entries:

```ts
import { createDefaultCellTypes } from "@atscript/vue-table";

const types = {
  ...createDefaultCellTypes(),
  rating: MyRatingCell,
};
```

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

Every built-in cell is also importable individually via its kebab
subpath (e.g. `import AsCellDate from "@atscript/vue-table/as-cell-date"`)
when you'd rather hand-pick entries than spread the full default map.

Pass the map to the table root:

```vue
<AsTableRoot url="/db/products" :types="types" />
```

## Resolution rules

The table resolves each column's component once, on mount and on every
TableDef change, in the order of form fields —
[`resolveComponent`](/api/ui#misc-utilities): `@ui.table.component "name"` in
`components`, else the column's `type` in `types`, else `AsTableCellValue`.

A custom table resolves the same way with
[`resolveCellComponent(column, useTableContext())`](/api/vue-table#resolvecellcomponent-column-ctx),
and binds a cell's `@ui.table.classes` / `styles` / `attr` with
[`state.cellBindings(row, column, index)`](/api/vue-table#cell-bindings).

The lookup happens per-column, not per-row — a 50×10 table avoids
about 500 redundant resolutions per render. Named overrides win
because they're explicit; type-map overrides cover whole categories
(every `date` column or every `number` column) without touching the
`.as`.

## Display-only columns

A column declared through
[`:display-columns`](/tables/customization#display-only-columns) is
dispatched by the same three rules. It has no server field behind it, so
`getCellValue(row, column.path)` is usually `undefined` and the default
`AsTableCellValue` renders an empty cell — give it a renderer:

```vue
<AsTableRoot :display-columns="[{ key: 'margin', label: 'Margin' }]" url="/db/orders">
  <AsTable>
    <template #cell-margin="{ row }">
      <td>{{ format(Number(row.revenue) - Number(row.cost)) }}</td>
    </template>
  </AsTable>
</AsTableRoot>
```

…or a named component (`component: 'marginCell'` + `:components`), or a
cell type (`type: 'number'` + `:types`). Whatever the column needs to
read must be in the payload — add it with `:always-selected` when it
isn't one of the visible columns.

## Built-in cells

Every cell receives the same two props:

```ts
defineProps<{
  row: Record<string, unknown>;
  column: ColumnDef;
}>();
```

The cell uses `getCellValue(row, column.path)` to walk the dotted
path. Per-cell class / style / attribute annotations are applied by
the resolver before the cell mounts — your cell doesn't read them.

The text cells — `AsTableCellValue`, `AsCellNumber`, `AsCellDate` and the
primitive branch of `AsCellUnion` — all write one text: the
table's `state.cellText(row, column)`, built on `formatCellText` from
`@atscript/ui-table`. A custom cell gets the same text from
[`useCellText()`](/tables/custom-cells#the-stock-text-usecelltext). It covers:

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
item texts, one per chip: `state.cellItems(row, column)`, built on
`formatCellItems` (also from `useCellText()`).

### `AsTableCellValue`

The default for scalar types (`text`, `boolean`, `enum`, `ref`). Adds
`as-cell-number` when the column happens to be numeric so right
alignment kicks in.

### `AsCellNumber`

Locale-formatted, right-aligned, tabular-nums: the number in its currency
(`@db.amount.currency` / `.ref`), else with its scale (`@db.column.precision`)
and unit (`@db.unit` / `.ref`, written after it: `12.5 kg`) — resolved by
[`resolveMeasurement`](/api/ui#misc-utilities), a form field's rule too.

These annotations reach the table in the `/meta` type.

Shares `formatDecimalForDisplay` with `<AsNumber>` so form input and
table cell render identically.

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

The cell always stamps `title` with the absolute ISO string so e2e
tests can assert the canonical timestamp regardless of locale.

### `AsCellArray`

Chips when every element is primitive — each item's text from
`state.cellItems` (option labels, `Yes` / `No`, codes with their dictionary
text); a popover button with a JSON tree when at least one element is a
non-primitive. Empty arrays render as blank.

### `AsCellJson`

Button glyph (`{}`) opens a popover that pretty-prints the object as
a JSON tree. Used for free-form `@db.json` columns.

### `AsCellUnion`

Dispatches by runtime shape — primitive → text, object → JSON
popover, array of primitives → chips (option labels too, as in
`AsCellArray`), array of objects → JSON popover. Useful for tagged-union columns where each variant renders
differently per row.

## App-wide locale

The cell suite reads two values via provide / inject: a BCP-47
language tag and an IANA timezone. Pipe them in once at the app root
and every cell picks them up:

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

`provideCellLocale` accepts a `MaybeRefOrGetter<CellLocale>`, so a
getter closing over reactive state recomputes on every change.
Without a provider, `useCellLocale` falls back to `navigator.language`
and the browser's resolved timezone.

## Adding a custom cell renderer

Two-step: tag the field with `@ui.table.component`, then register the
component in the `:components` map. `@ui.table.component` is the
dedicated mechanism for hand-rolled cells — `@ui.table.type` (and the
cross-cutting `@ui.type`) is reserved for the built-in renderer ids
above.

```atscript
@meta.label 'Rating'
@ui.table.component 'rating'
rating: number
```

```ts
import MyRatingCell from "./cells/rating.vue";

const components = { rating: MyRatingCell };
```

Pass it through `<AsTableRoot :components="components">` (or the
controls/options object that consumes it).

:::tip Convention

- `:types` map — **built-in** cell renderer ids (`text`, `number`,
  `date`, `array`, …). Touched by `@ui.table.type` / `@ui.type`.
- `:components` map — your custom cells. Touched by
  `@ui.table.component`.

The TS type for the cells map is `TAsCellTypeComponents`, exported
from `@atscript/vue-table`. It declares every built-in slot plus an
open `Record<string, Component>` index — but reserve that open slot
for renderers you genuinely want to dispatch by _type id_ across many
fields (e.g. a project-wide `currency` cell). One-off cells belong in
`:components`.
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

```vue
<template #cell-status="{ row }">
  <td>
    <!-- Enter opens the row, as it would anywhere else in the table. -->
    <button type="button" data-as-nav-keys>{{ row.status }}</button>
  </td>
</template>
```

## Next steps

- [Custom Cells](/tables/custom-cells) — write your own cell, or use
  a per-column slot.
- [Customization](/tables/customization) — swap dialogs, header
  cells, row actions, the column menu.
