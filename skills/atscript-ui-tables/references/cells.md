Built-in cells, custom cell dispatch, slot API, locale.

## Contents

- [Default cell type map](#default-cell-type-map)
- [Resolution order](#resolution-order)
- [Built-in cell components](#built-in-cell-components)
- [provideCellLocale and useCellLocale](#providecelllocale-and-usecelllocale)
- [Custom cell renderer](#custom-cell-renderer)
- [Per-column slot API on AsTable](#per-column-slot-api-on-astable)
- [Per-cell styling annotations](#per-cell-styling-annotations)
- [Fetching sibling fields](#fetching-sibling-fields)

## Default cell type map

| Cell type   | Default component  | Render                                                                                                       |
| ----------- | ------------------ | ------------------------------------------------------------------------------------------------------------ |
| `text`      | `AsTableCellValue` | `state.cellText` (`formatCellText`).                                                                         |
| `enum`      | `AsTableCellValue` | Enum label (lookup `column.options`).                                                                        |
| `ref`       | `AsTableCellValue` | The key with its text: the dictionary's `@ui.dict.label` (looked up) or the row's `@ui.valueLabel` sibling.  |
| `boolean`   | `AsTableCellValue` | Option label: `@ui.literalLabel` or `Yes` / `No` (a boolean reads `Yes` / `No` in ANY column).               |
| `number`    | `AsCellNumber`     | Locale number with currency (`Intl.NumberFormat`), precision, unit (`12.5 kg`). Right-aligned, tabular-nums. |
| `date`      | `AsCellDate`       | Date-only via `Intl.DateTimeFormat`. Default for `string.date`. Same day in any zone (`toDate`).             |
| `datetime`  | `AsCellDate`       | Date + time-of-day. Default for `number.timestamp`, `string.isoDate`. Timezone from `useCellLocale`.         |
| `relative`  | `AsCellDate`       | "3 hours ago" (largest unit reached, `Intl.RelativeTimeFormat`).                                             |
| `array`     | `AsCellArray`      | Primitive arrays → chips from `state.cellItems` (item words); complex arrays → JSON popover.                 |
| `object`    | `AsCellJson`       | JSON tree popover.                                                                                           |
| `union`     | `AsCellUnion`      | Per-row dispatcher: primitive / array / object branches; switches subtree per row.                           |
| `__actions` | `AsRowActions`     | Synthesized row-actions pseudo-column. See [actions-selection.md](actions-selection.md).                     |

**One cell text.** `AsTableCellValue` (also inlined by `AsTableRow`), `AsCellNumber`, `AsCellDate` (keeps its ISO `title`) and `AsCellUnion`'s primitive branch render `useCellText().cellText(row, column)` = the context's `state.cellText(row, column)` = `formatCellText(column, row, state.textOptions.value)` from `@atscript/ui-table` (`state.textOptions`: `{ locale: cell locale, timeZone: state.timeZone, t, valueText }` — the ONE options source of cells, filter chips, date pills and export, the cells' dictionary reads counted for the preload; also a root slot prop). `AsCellArray` and `AsCellUnion`'s array branch render one chip per `state.cellItems(row, column)` (`formatCellItems`: each item's words — option labels, `Yes`/`No`, codes with dictionary text; `undefined` unless a non-empty array of strings/numbers/booleans). `useCellText()` returns `{ cellText, cellItems }` (`CellTexts`) — destructure it. Outside a table context (bare `AsTableBase`) it writes the same rule in the cell locale and its zone, without dictionary texts (`@ui.valueLabel` siblings still show). `formatCellText(column, row, opts?)` is re-exported by vue-table. The stock cells work without a table context — they just get no dictionary texts; mount them under `AsTableRoot` / `provideTableContext` (in tests too) for dictionary texts.

**Time zone.** `state.timeZone` = the `timeZone` option, else the cell locale's zone — in EVERY table, a local-mode `<AsTableRoot :rows>` too. `weekStart` likewise defaults from the cell locale's language. Cells, chips and date inputs all read `state.timeZone`; `<AsTableRoot>` re-provides the cell locale to its subtree with the table's zone.

**Code with its text.** `formatCellText` = core `displayValue` (option label → `Yes`/`No` → code with text) with the number/date text as the code's written form: the text is `ColumnDef.valueLabel`'s row text (`@ui.valueLabel` — `createTableDef` sets `{ path, arrangement }`, the sibling's full path, and appends it to `selectWith`; wins even when empty), else `opts.valueText(column, value)`. `state.valueText(column, value)` → `ValueText | undefined`: with `column.valueHelpInfo`, the dictionary label (`@ui.valueHelp.label`, else `@ui.dict.label`) via `valueHelpText` — one batched `$in` lookup per dictionary per tick, cached; the state preloads each landed page / window range (`loadValueTexts`, one request per labelled column per range — never per scroll step) for the stock cells' columns, and for a `@ui.table.component` column once its cell has read a text (non-`peek` `state.valueText` / `cellText` / `cellItems`; not `textOptions` — the chips, the export) — a custom cell that never reads one costs no request; `undefined` while loading / none → the code alone. `state.valueText(column, value, { peek: true })` reads only known texts (the filter dialog's draft chips — no lookup per keystroke). Reactive (renders re-run on arrival or cache drop). A custom cell: `useCellText()`, or `valueText` + `displayValue` / `arrangeText` from `@atscript/ui`. Failure / caching rules: [atscript-ui-forms actions-refs.md](../../atscript-ui-forms/references/actions-refs.md#code-with-its-text--dictionary-label--uivaluelabel).

## Resolution order

1. `@ui.table.component "name"` annotation on the field → `ctx.components[name]` (a name the map lacks falls through; a dev build warns once per name)
2. `column.type` → `ctx.types[type]`
3. Fallback → `AsTableCellValue`

The same order as form fields — `resolveComponent(entry, maps)` in `@atscript/ui`. A custom table resolves a column's component with `resolveCellComponent(column, useTableContext())` from `@atscript/vue-table` (the `__actions` column included).

```atscript
@db.table 'orders'
export interface Order {
    @ui.table.component 'orderStatusBadge'  // resolves :components.orderStatusBadge
    status: 'pending' | 'shipped' | 'cancelled'

    // No @ui.table.component → resolves :types.number → AsCellNumber
    total: number
}
```

Per invariant 4, `@ui.table.type` is **only** for swapping among built-in renderer ids (e.g. forcing a relative date on a `number` epoch column with `@ui.table.type 'relative'`). Custom cells always go through `@ui.table.component` + the `:components` map.

The stock renderers resolve once per column and reuse it for every row in that column.

## Built-in cell components

Every cell component accepts the same minimal contract:

```typescript
defineProps<{
  row: Record<string, unknown>;
  column: ColumnDef;
}>();
```

### AsTableCellValue

Writes `useCellText().cellText(row, column)`. Adds `as-cell-number` class for numeric columns so the alignment shortcut applies.

### AsCellNumber

Locale-aware decimal formatter. Reads:

| Source                  | Annotation                                | Field on `ColumnDef`        |
| ----------------------- | ----------------------------------------- | --------------------------- |
| Locale                  | `useCellLocale().locale`                  | —                           |
| Currency code (fixed)   | `@db.amount.currency 'USD'`               | `currencyCode`              |
| Currency code (per-row) | `@db.amount.currency.ref 'currencyField'` | `currencyRefField`          |
| Unit (fixed / per-row)  | `@db.unit 'kg'` / `@db.unit.ref 'unit'`   | `unitCode` / `unitRefField` |
| Precision scale         | `@db.column.precision 2`                  | `precisionScale`            |

Unit: the number in the cell locale, a space, the unit code as declared (`12.5 kg`) — never `Intl.NumberFormat`'s `style: "unit"` (a unit is a free code). Money: CLDR currency fraction digits, capped at `precisionScale` (a `USD` column of scale `0` shows `$12`); a value with more digits keeps them — never rounded. A `.ref` (currency / unit) is read next to the amount: `price.currency` for a `price.amount` column, and fetched with the column even when its own column is hidden (`createTableDef` appends it to `selectWith`). Same rule as a form field: `resolveMeasurement` (`@atscript/ui`). Non-finite raw values render the source string so malformed decimals stay visible. Internally delegates to `formatDecimalForDisplay` from `@atscript/ui`.

`decimal` and `long` columns (`type: 'number'`) arrive as TEXT and display from that text, never through a JS number (here and in `AsTableCellValue`): no rounding (long > 2^53, decimal > 15 significant digits); without `@db.column.precision` a decimal keeps the served fraction digits (`"12.50"` from PostgreSQL / MySQL). A currency amount too (`"12.505"` USD → `$12.505`). A local sort orders them by value, not by text. A custom cell must not `Number()` them either.

### AsCellDate

Three sub-modes based on `column.type`:

- `date` → `{ year: "numeric", month: "short", day: "2-digit" }`
- `datetime` → adds `{ hour: "2-digit", minute: "2-digit" }`
- `relative` → `formatTimeAgoIntl` from `@vueuse/core`

Reads the zone from `state.timeZone` (the `timeZone` option, else `useCellLocale().timezone`; omitted → browser default). `title` attribute always carries the canonical ISO string for e2e tests.

Renders blank for null-like values (`null` / `undefined` / `""` / unparseable) **and** for the Unix epoch sentinel — an instant at exactly `0` (the number, a `Date`, an ISO text). A backend that stores "no date" as epoch 0 gets an empty cell, not `Jan 01, 1970`; a form date input blanks it too (`toDate`'s rule). The calendar date `"1970-01-01"` is a real day and shows. `cellDate(value)` (`@atscript/ui-table`) is the `Date`: a date-only value is midnight UTC of its day — format it in UTC, or read `toDate(value).dateOnly`.

### AsCellArray

Branches on element type:

- Empty array → empty cell.
- All primitive elements → chip list `<span class="as-cell-chips">`, one chip per `state.cellItems(row, column)` text (option labels, `Yes`/`No`, dictionary texts).
- Any complex element → `<AsCellJsonPopover>` with `[N]` count.

### AsCellJson

Object → JSON tree popover via `<AsCellJsonPopover>`. Non-object values render empty (use `AsTableCellValue` for those).

### AsCellUnion

Per-row dispatcher: inspects `getCellValue(row, column.path)`, picks one of `array-chips` / `array-json` / `array-empty` / `object` / `primitive`, and renders the matching sub-component. Its array chips are `state.cellItems` (option labels, like `AsCellArray`). Use for fields whose `.as` type is a union of disparate shapes.

### AsRowActions

Renders either:

- 0 actions → empty `<td>` (placeholder for `table-layout: fixed`).
- 1 action → single labelled / icon button.
- ≥2 actions → `…` dropdown via `<AsActionMenuContent>`.

Resolves the row's actions with `resolveRowActions(state, row)` — per-row `$actions` gate + `:row-actions` policy; a custom cell calls it too. See [actions-selection.md](actions-selection.md#asrowactions).

## provideCellLocale and useCellLocale

```typescript
import { provideCellLocale } from "@atscript/vue-table";

provideCellLocale(() => ({
  language: "en-US", // BCP-47, drives Intl.* formatters
  timezone: "America/New_York", // IANA, or undefined / "system" → browser TZ
}));
```

Accepts `MaybeRefOrGetter<CellLocale | undefined>`. Reactive — flipping the source updates cell formatting live.

```typescript
import { useCellLocale } from "@atscript/vue-table";

const { locale, timezone } = useCellLocale();
// locale.value : ComputedRef<string>  (falls back to navigator.language → "en-US")
// timezone.value : ComputedRef<string | undefined>
```

Fallback resolution when no provider:

- `locale` → `navigator.language` → `"en-US"`.
- `timezone` → `undefined` (Intl picks the browser TZ).
- `"system"` is treated as `undefined` (avoids `Intl.DateTimeFormat` throw on a non-IANA name).

Pair with `useAppPrefs` to wire from the user's `appConf`:

```typescript
const { prefs } = useAppPrefs({ url: "/api/db/_presets" });
provideCellLocale(() => ({
  language: prefs.value.language,
  timezone: prefs.value.timezone,
}));
```

Cross-link: [state-persistence.md](state-persistence.md) for `useAppPrefs`.

## Custom cell renderer

Component contract:

```vue
<script setup lang="ts">
import { computed } from "vue";
import type { ColumnDef } from "@atscript/ui";
import { getCellValue } from "@atscript/vue-table";

const props = defineProps<{
  row: Record<string, unknown>;
  column: ColumnDef;
}>();

const value = computed(() => getCellValue(props.row, props.column.path));
</script>

<template>
  <td :class="['as-cell-status', `status-${value}`]">{{ value }}</td>
</template>
```

Wire via the `:components` map (named, per-field):

```vue
<script setup>
import StatusBadgeCell from "./StatusBadgeCell.vue";

const components = {
  statusBadge: StatusBadgeCell,
};
</script>

<template>
  <AsTableRoot :components="components" ... />
</template>
```

Annotate the field:

```atscript
@ui.table.component 'statusBadge'
status: 'pending' | 'shipped' | 'cancelled'
```

Or wire via the `:types` map (cell-type-wide):

```vue
<script setup>
import { createDefaultCellTypes } from "@atscript/vue-table";
import MyEnumCell from "./MyEnumCell.vue";

const types = { ...createDefaultCellTypes(), enum: MyEnumCell };
</script>

<template>
  <AsTableRoot :types="types" ... />
</template>
```

Use `getCellValue(row, column.path)` for nested-path support (`"address.city"` etc.). Use `const { cellText, cellItems } = useCellText()` (in setup) for the stock texts — labels, `Yes`/`No`, money, dates, a code with its dictionary text; `cellItems` for chips of an array.

**State inside a cell** (an input, an open detail) stays with the row's PLACE, not with the row: the table shows other rows in the same elements after a sort, on another page, on a scroll. Key what holds the state by the row: `<td><NoteEditor :key="String(row.id)" :row="row" /></td>`.

For numeric cells, write `cellText(row, column)` so currency / precision / unit annotations keep working.

## Per-column slot API on AsTable

`<AsTable>` / `<AsWindowTable>` forward named slots from the consumer through `<AsTableBase>`:

| Slot name           | Slot props                                   | Replaces                                                           |
| ------------------- | -------------------------------------------- | ------------------------------------------------------------------ |
| `#header-<colPath>` | `{ column, sorters, multiIndex, direction }` | The default `<th>` content for that column.                        |
| `#cell-<colPath>`   | `{ row, column, value, rowIndex }`           | The default `<td>` content for that column (one row).              |
| `#empty`            | `{ filters, searchTerm, clearFilters }`      | Empty-state body when results are empty.                           |
| `#query-loading`    | —                                            | Spinner / skeleton during fetch (default is a small icon overlay). |
| `#error`            | `{ error, kind, retry }`                     | Error-state body.                                                  |
| `#last-row`         | —                                            | Pseudo-row rendered after the last data row (footer / totals).     |

Slot scope-name uses the column path verbatim (dots included): `<template #cell-address.city="...">`. Slots win over the cell-component dispatch for matched columns.

An explicit `#header-<colPath>` slot also renders for a fixed (synthesised) column such as `__actions`; only its default header stays blank.

Client-owned [display columns](customization.md#display-only-columns-displaycolumns) dispatch through the same three rules. Nothing on the server backs them, so `getCellValue(row, path)` is usually `undefined` and the default `AsTableCellValue` renders an empty cell — always give them a `#cell-<key>` slot, a `component`, or a `type`.

### Interactive controls inside a cell

Table keyboard nav leaves Enter and Space to an interactive element under the event target: `button`, `a[href]`, `input`, `select`, `textarea`, `summary`, `[contenteditable]` (not `="false"`), or `role` in `button` / `link` / `checkbox` / `menuitem` / `switch` / `tab` / `option`. No `preventDefault`, no row activation, no selection toggle. The walk stops at the `td` / `th` / `tr` / `tbody` boundary.

Opt a control back OUT with `data-as-nav-keys` — Enter then reaches the row's default action as usual:

```vue
<template #cell-status="{ row }">
  <td>
    <button type="button" data-as-nav-keys>{{ row.status }}</button>
  </td>
</template>
```

Mechanism: `handleNavKey()` always applies the guard — there is no opt-out flag. The walk runs from `event.target` up to `event.currentTarget` (the element the handler is bound on), so `useTableNavBridge` on an external search input is immune by construction: its handler sits ON the input, target and boundary are the same element, and the walk never starts. Enter in the search box still fires the main action.

## Per-cell styling annotations

Static annotations (resolved once per column, cached):

| Annotation                       | Effect                                                                                                                                                                     |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ui.table.classes "name"`       | Add CSS class. Repeatable.                                                                                                                                                 |
| `@ui.table.styles "color: red"`  | Inline style.                                                                                                                                                              |
| `@ui.table.attr "title", "hint"` | HTML attribute. Repeatable; key/value pairs.                                                                                                                               |
| `@ui.table.width "8em"`          | Default column width (rendered if not user-resized).                                                                                                                       |
| `@ui.table.fill`                 | Column takes the spare width of a wide table (no filler column); its width is its minimum, the table scrolls sideways rather than squeeze columns. First visible one wins. |

Without `@ui.table.width`, `computeDefaultColumnWidth` derives the default from the type (`@expect.maxLength` for text, the longest option label for booleans and enums, 160px for a number with a currency), widened to fit the header label (label length × 8px + 48px), clamped to 64–320px. A renderer's `columns` override (`<AsTable :columns>`, `useTableRenderer({ columns })`) counts: its `label` is the one measured and its `width` is the default; a resized width stays.

Dynamic variants (per-cell, require `@atscript/ui-fns`):

| Annotation                                                    | Type signature                                                |
| ------------------------------------------------------------- | ------------------------------------------------------------- |
| `@ui.table.fn.classes 'row.foo > 10 ? "hot" : "cold"'`        | `(row, ctx) => string \| string[] \| Record<string, boolean>` |
| `@ui.table.fn.styles 'row.bg ? `background: ${row.bg}` : ""'` | `(row, ctx) => string \| Record<string, unknown>`             |
| `@ui.table.fn.attr 'title', 'row.tooltip'`                    | `(row, ctx) => string`. Repeatable per attribute name.        |

A column with its own `@ui.table.attr` / `@ui.table.fn.attr` does not get those of its type (same key replaces): repeat the ones it needs. Only `@ui.table.classes` and `@ui.table.styles` add up.

Function expressions run with this scope (`state.cellBindings` builds it; `t` = the table's UI texts):

```typescript
{
  row,
  ctx: {
    searchTerm,
    filters,
    sorters,
    rowIndex,
  },
}
```

Available variables: `row.<field>` (current row), `ctx.searchTerm`, `ctx.filters`, `ctx.sorters`, `ctx.rowIndex`, `t`. A custom renderer binds them with `v-bind="state.cellBindings(row, column, index)"` (`index` = `ctx.rowIndex`) — a frozen empty object for a column with none. Static-only columns reuse a cached object.

```atscript
@db.table 'orders'
export interface Order {
    @ui.table.fn.classes 'row.status === "cancelled" ? "as-row-cancelled" : ""'
    status: string

    @ui.table.fn.attr 'data-row-state', 'row.archived ? "archived" : "active"'
    name: string
}
```

`@ui.table.fn.*` requires installing `@atscript/ui-fns` and wiring it as the `FieldResolver` — see the atscript-ui-styles skill for the runtime setup. Without it, dynamic annotations are silently ignored.

## Fetching sibling fields

A custom cell only receives the row payload, and the payload carries **only the visible columns**. When a cell composites sibling leaves that aren't themselves columns (e.g. a `username` cell rendering `avatar` + `firstName` + `lastName`), declare those leaves so they ride into `$select` — they are fetched, never painted as columns.

Two sources:

- `@ui.table.selectWith 'path'` (constant `UI_TABLE_SELECT_WITH` from `@atscript/ui`) — co-locate on the owning column; **repeatable**, one leaf path each. Rides only while that column is displayed.
- `alwaysSelected` prop on `<AsTableRoot>` (and `useTable` query options) — table-level `string[]`, always fetched regardless of visible columns. Use it for a fully renderless/custom renderer that drives `<AsTableRoot>`'s default slot with no `ColumnDef` to hang deps on.

| #   | Invariant                                                                                                                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `@ui.table.selectWith 'f'` declares one sibling leaf to fetch when its column is displayed; repeat the annotation to add more (appended). `alwaysSelected` is the table-level unconditional set.                                      |
| 2   | `selectWith` deps are harvested from **visible** columns → they ride only while the owning column is shown, and disappear when it's toggled off. `alwaysSelected` rides always.                                                       |
| 3   | Extra fields are **never** rendered as their own column, never toggleable, never appear in the config dialog. They only ride along in the row payload.                                                                                |
| 4   | Both sources are gated against the meta the (possibly access-narrowed) table actually exposes. A declared dep absent from meta (e.g. removed by server-side access control) is **silently dropped**, not requested — no error.        |
| 5   | `alwaysSelected` is **additive only**: it unions into the projection. It does not AND-merge or restrict (contrast `forceFilters` / `forceSorters`, which are non-removable AND constraints).                                          |
| 6   | **Not for currency/unit refs.** A number cell's `@db.amount.currency.ref` / `@db.unit.ref` sibling is auto-included server-side by moost-db whenever the amount is projected — it rides for free. Do **not** list it in `selectWith`. |

Identity-cell example — `username` renders an avatar + `First Last`; the parts are not columns of their own:

```atscript
@db.table 'users'
@db.http.path '/db/users'
export interface User {
    @meta.id
    @db.default.increment
    id: number

    @meta.label 'User'
    @ui.table.component 'identityCell'
    @ui.table.selectWith 'avatar'
    @ui.table.selectWith 'firstName'
    @ui.table.selectWith 'lastName'
    username: string

    @ui.table.exclude
    avatar: string

    @ui.table.exclude
    firstName: string

    @ui.table.exclude
    lastName: string
}
```

`@ui.table.exclude` keeps `avatar` / `firstName` / `lastName` out of the table entirely — they never become columns, can't be added from the config dialog, and aren't filterable or sortable — while `@ui.table.selectWith` still pulls their data into `$select` whenever the `username` column is visible. The `identityCell` component reads them off `row` via `getCellValue(row, 'firstName')` etc. Toggle `username` off and the three deps stop being fetched.

For a renderless renderer with no anchoring column, set the same leaves on the root instead:

```vue
<template>
  <AsTableRoot url="/api/db/users" :always-selected="['avatar', 'firstName', 'lastName']">
    <template #default="{ results }">
      <!-- custom layout reading results[i].firstName etc. -->
    </template>
  </AsTableRoot>
</template>
```

Cross-link: `@ui.table.selectWith` full row in the `atscript-ui` skill ([annotations.md](../../atscript-ui/references/annotations.md) → `@ui.table.*`); `alwaysSelected` prop in [getting-started.md](getting-started.md) (AsTableRoot props summary).
