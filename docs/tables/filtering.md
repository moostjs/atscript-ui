---
outline: deep
---

# Filtering

The filters of a table are plain data. Whatever changes them — our dialog,
your toolbar, a value your page holds — writes that data, and the table asks
for the rows again.

## The filter model

It is `filters` in the state of the table:

```typescript
type FieldFilters = Record<string, FilterCondition[]>;

interface FilterCondition {
  type: FilterConditionType;
  value: (string | number | boolean)[];
}

type FilterConditionType =
  | "eq"
  | "ne"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "contains"
  | "starts"
  | "ends"
  | "bw" // between (value[0]..value[1])
  | "null"
  | "notNull"
  | "regex";
```

A `FieldFilters` map can hold multiple conditions per field. Most
condition types use `value[0]`; `bw` uses `value[0]` (low) and
`value[1]` (high); `null` and `notNull` ignore the value.

### Combination rules

- **Per field — inclusion conditions are OR-ed.** `eq`, `gt`, `gte`,
  `lt`, `lte`, `contains`, `starts`, `ends`, `bw`, `null`, `regex` are
  inclusive: any one matching counts.
- **Per field — exclusion conditions are AND-ed.** `ne` and `notNull`
  are exclusive: every one must hold.
- **Across fields — AND.** Every field group is AND-ed at the top
  level.

```typescript
// filters
{
  status: [
    { type: "eq", value: ["paid"] },
    { type: "eq", value: ["draft"] },
  ],
  amount: [
    { type: "gt", value: [100] },
  ],
}

// → Uniquery filter
{
  $and: [
    { $or: [{ status: "paid" }, { status: "draft" }] },
    { amount: { $gt: 100 } },
  ]
}
```

::: details Condition types and their Uniquery shape
| UI condition          | Uniquery emission                               |
| --------------------- | ----------------------------------------------- |
| `eq`                  | `{ field: value }`                              |
| `ne`                  | `{ field: { $ne: value } }`                     |
| `gt`/`gte`/`lt`/`lte` | `{ field: { $gt: value } }` (etc.)              |
| `contains`            | `{ field: { $regex: "/<value>/i" } }` (escaped) |
| `starts`              | `{ field: { $regex: "/^<value>/i" } }`          |
| `ends`                | `{ field: { $regex: "/<value>$/i" } }`          |
| `bw`                  | `{ field: { $gte: lo, $lte: hi } }`             |
| `null`                | `{ field: { $exists: false } }`                 |
| `notNull`             | `{ field: { $exists: true } }`                  |
| `regex`               | `{ field: { $regex: <value> } }`                |
:::

## Filterable columns

Which columns take a filter, and which conditions they offer, comes from
the server's `/meta` (see [Annotations Reference](/tables/annotations)):

| `/meta.fields[path]`                          | Filter UI offers                                   |
| --------------------------------------------- | -------------------------------------------------- |
| `filterable: true`                            | the column type's conditions (text, number, date…) |
| `filterable: true`, `filterOps: [...]`        | those of them the listed operators allow           |
| `filterable: false`, `filterOps: ["$exists"]` | only _is empty_ / _is not empty_                   |
| `filterable: false`, no `filterOps`           | nothing — the column is not in any filter UI       |

An adapter may accept fewer operators on a field than its type takes; the
server then lists them in `filterOps` on a filterable field too (the second
row), and a condition is offered only when the list holds every operator it
sends — `bw` needs `$gte` and `$lte`, a date's `eq` the period bounds `$gte`
and `$lt`, a value picker `$eq`.

The third row is a column whose value cannot be compared but whose
presence can — typically a JSON-stored object or array on a relational
database. The column menu, config dialog, filter dialog and filter bar
offer it with exactly those two conditions. As everywhere, `null` /
`notNull` are dropped for a non-nullable column (a column is nullable when
it is optional or typed `T | null`), which leaves such a column with
nothing to offer.

### Storage kind (`valueKind`)

A column also carries `valueKind` — the scalar storage kind
`createTableDef` derives from its atscript type, which is what the server's
filter guard checks. The filter UI follows it, so a column never offers a
filter the server would refuse:

| Atscript type                                            | `valueKind` | Filter kind                                                            |
| -------------------------------------------------------- | ----------- | ---------------------------------------------------------------------- |
| `number.timestamp` (and `.created` / `.updated`)         | `timestamp` | `datetime` — see [Date and time filters](#date-and-time-filters)       |
| `string.isoDate`                                         | `isoDate`   | `datetime`                                                             |
| `string.date`                                            | `date`      | `date`                                                                 |
| `number.int`, `@expect.int`, `@db.default.increment`…    | `integer`   | `number` (whole numbers only)                                          |
| `number`                                                 | `number`    | `number`                                                               |
| `decimal`                                                | `decimal`   | `number`                                                               |
| `long`                                                   | `long`      | `number`, typed as integer text within the 64-bit range (a text input) |
| `boolean`                                                | `boolean`   | `boolean` (`true` / `false`, or a [label](#boolean-labels))            |
| `string`                                                 | `string`    | `text`                                                                 |
| a union of literals of one kind (`1 \| 2`, `'a' \| 'b'`) | that kind   | `enum`, with typed option values                                       |
| arrays, objects, JSON, mixed unions                      | none        | follows the column type, no value coercion                             |

A column whose `valueKind` is anything but `string` does not offer the
pattern conditions (`contains`, `starts`, `ends`, `regex`) — they compile to
`$regex`, which the server only accepts on a string field. That rules them
out on a numeric `ref` or `enum` column too. `@ui.table.type` and `@ui.type`
choose how a cell renders; they change the filter kind only where noted
below (`number` on a timestamp column opts out to raw milliseconds).

Building your own filter UI? Read the same answer the built-ins read:

::: vue

```ts
import {
  columnDefaultCondition,
  columnFilterConditions,
  columnFilterKind,
  isColumnFilterable,
  parseColumnFilterInput,
} from "@atscript/ui-table";

const filterable = state.allColumns.value.filter(isColumnFilterable);
const kind = columnFilterKind(column); // "datetime" for a timestamp, "number" for an integer…
const ops = columnFilterConditions(column); // e.g. ["null", "notNull"]
const initial = columnDefaultCondition(column); // "null" there, "contains" on text
const typed = parseColumnFilterInput("!<empty>", column); // { type: "notNull", value: [] }
```

:::

::: react

```ts
import { useTableState } from "@atscript/react-table";
import {
  columnDefaultCondition,
  columnFilterConditions,
  columnFilterKind,
  isColumnFilterable,
  parseColumnFilterInput,
} from "@atscript/ui-table";

function useMyFilters() {
  const columns = useTableState((state) => state.allColumns);
  return columns.filter(isColumnFilterable).map((column) => ({
    column,
    kind: columnFilterKind(column), // "datetime" for a timestamp, "number" for an integer…
    conditions: columnFilterConditions(column), // e.g. ["null", "notNull"]
    initial: columnDefaultCondition(column), // "null" there, "contains" on text
    parse: (text: string) => parseColumnFilterInput(text, column), // "!<empty>" → notNull
  }));
}
```

:::

- **Do** gate on `isColumnFilterable(column)` — **don't** gate on
  `column.filterable`, which is value comparison only and hides
  existence-only columns.
- **Do** use the column-level helpers `columnDefaultCondition(column)`
  and `parseColumnFilterInput(text, column)` so the default operator and
  typed input stay inside what the column offers: plain text is a
  `contains` on a text column, an exact value on one that takes only `$eq`.
  The type-level
  `defaultCondition(type)` / `parseFilterInput(text, type, nullable)`
  know nothing about existence-only columns.

## Date and time filters

Timestamp (`number.timestamp`, epoch milliseconds),
`string.isoDate` and `string.date` columns get a **date filter** (`date` or
`datetime` kind): the same conditions as a number (`on`, `not on`, `before`,
`on or before`, `after`, `on or after`, `between`, plus _is empty_ / _is not
empty_ when nullable), with calendar-aware inputs. The text conditions
(`contains`, `regex`) are not offered — the server refuses them on non-string
storage.

The model stays in **calendar terms**; it is turned into what the server
takes only when the query is built, in the table's time zone. So URLs and
saved presets stay readable (`createdAt>='today-6'`), and "last 7 days" keeps
meaning that.

### Values

A date condition value is one of these, and each denotes a **period**
`[start, end)`:

| Value        | Example                                                                    | Period                                         |
| ------------ | -------------------------------------------------------------------------- | ---------------------------------------------- |
| Day          | `2026-10-05`                                                               | that day in the table's time zone              |
| Minute       | `2026-10-05T14:30`                                                         | that minute                                    |
| Month        | `2026-10`                                                                  | that month                                     |
| Relative     | `today`, `today-6`, `week`, `week-1`, `month`, `month-1`, `year`, `year-1` | the current (minus N) day, week, month or year |
| ISO instant  | `2026-10-05T12:00:00Z`, `…+02:00`                                          | that exact instant (1 ms)                      |
| Epoch number | `1759622400000`                                                            | that instant (1 ms) — e.g. app-built links     |

How a condition compares against its period `[s, e)` (for `between`, from the
first value's start to the second value's end):

| Condition          | Meaning           | Sent as                                            |
| ------------------ | ----------------- | -------------------------------------------------- |
| `eq`               | on                | `{ $gte: s, $lt: e }`                              |
| `ne`               | not on            | `{ $or: [{ f: { $lt: s } }, { f: { $gte: e } }] }` |
| `lt`               | before            | `{ $lt: s }`                                       |
| `lte`              | on or before      | `{ $lt: e }`                                       |
| `gt`               | after             | `{ $gte: e }`                                      |
| `gte`              | on or after       | `{ $gte: s }`                                      |
| `bw`               | between           | `{ $gte: s(a), $lt: e(b) }`                        |
| `null` / `notNull` | empty / not empty | unchanged (`$exists`; nullable columns only)       |

The bounds are written in the column's storage form: epoch milliseconds for a
timestamp (and for a number column shown as a date), an ISO string
(`toISOString()`) for `string.isoDate`, `YYYY-MM-DD` for `string.date` —
where an instant's time of day is cut and the end is the next day. Two rules
keep it exact: an **epoch number** against an epoch column is compared as is
(`eq 1759622400000` is `= 1759622400000`), and a string the grammar cannot
read (a hand-edited URL) is sent unchanged, so the server answers a clear 400
instead of the filter quietly meaning something else.

::: warning ISO strings compare lexically
A `string.isoDate` column is compared as text. The bounds are UTC
(`…Z`), which is exactly right when stored values are UTC-normalized — what
`toISOString()` and the database adapters write. A value stored with an
offset (`…+02:00`) compares by its spelling, not its instant.
:::

### Time zone

"Which instant is Oct 5" and "when does today start" belong to the **viewer**.
The table reads them in this order, and cells, filter inputs, chips and queries
all use the same one:

1. `timeZone` of `<AsTableRoot>` — it is the time zone of the cells inside
   too;
2. the [cell locale](/tables/cells#cell-locale) around the table, which an app
   sets from the user's preferences;
3. the browser's zone.

`timeZone` of the state is the one in use. Changing it asks for the rows again
when a date filter is set (and only then). The week starts on the day the locale says
(`Intl.Locale#getWeekInfo`), Monday when the runtime cannot tell; `weekStart`
(1 for Monday to 7) says otherwise: a prop of `<AsTableRoot>` in React, an
option of `useTable(url, { weekStart: 7 })` in Vue. Wall times a daylight-saving change
skips take the later valid instant, repeated ones the earlier; days that are
23 or 25 hours long are measured, not assumed.

### Inputs, shortcuts and chips

- **Date** column: a native `<input type="date">`. **Date-time** column: the
  same, plus a clock button that switches the input (or both inputs of a
  _between_) to `datetime-local`; the precision follows the value's shape, so
  it survives a reload. No picker library is added — an app that wants one
  replaces `controls.filterInput`, whose `filterType` is `"date"` or `"datetime"` on
  these columns. A replacement that falls back to a text input for them still
  filters correctly, because the encoder reads typed day, minute and ISO
  strings.
- A relative token or an epoch number shows as a **pill** worded like its chip
  ("yesterday", "Oct 5, 2026, 14:30"). Click the pill to edit it as a day (or
  minute); `×` empties it.
- The conditions panel's **Quick** row writes relative conditions —
  `temporalShortcuts()`: Today, Yesterday, Last 7 days (`bw today-6…today`),
  Last 30 days, This week, Last week, This month, Last month, This year.
- Chips word a condition for the column: an exact shortcut shows its name
  ("Last 7 days"), anything else an operator and a date in the table's zone and
  locale ("on Oct 5, 2026", "Oct 1 – Oct 5, 2026", "after Oct 5, 2026, 14:30").
- The filter bar takes the same grammar: `>=2026-01-01`, `today-6...today`,
  `month-1`. A value that is not a date sends nothing.

### URLs and presets stay relative

The URL carries the raw model — `createdAt>='today-6'&createdAt<=today`,
`createdAt='2026-10-05'` — and a saved preset stores it too. A shared "Last 7
days" link therefore means the recipient's last 7 days, in their time zone. A
`YYYY-MM-DD` value on a timestamp column reads as that day, and an epoch number
keeps its exact instant.
There is deliberately no "freeze to absolute dates" option: a user who wants
fixed dates picks an absolute range.

### Typed values, everywhere

One encoder turns every filter value — typed in, from a URL, from a preset or
from a dropdown — into the type the column stores, when the query is built.
Text input only **validates** (text that is not a value for the column is not
a filter and sends nothing); it shares the encoder's helpers, so a value means
the same whatever its source.

| `valueKind`                    | What is sent                                                                                                                                                           |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `timestamp`, `isoDate`, `date` | the date periods above                                                                                                                                                 |
| `number`                       | a number (`'5'` from a URL becomes `5`); an empty box stays unfilled, never `0`                                                                                        |
| `integer`                      | a whole number; `5.5` is not a filter                                                                                                                                  |
| `decimal`                      | a numeric **string** (`'12.50'`; a number from a URL is stringified) — decimals are strings end to end, so no digit is rounded, and the server accepts numeric strings |
| `long`                         | integer **text** (`'9007199254740993'`; a whole number from a URL becomes its text) — never a JS number, so no digit is rounded; `5.5` is not a filter                 |
| `boolean`                      | `true` / `false` (case-insensitive text becomes a boolean, and so does a [label](#boolean-labels); anything else is not a filter)                                      |
| literal union dropdown         | the typed literal (`true`, `3`), not its string key                                                                                                                    |
| anything else                  | as it is                                                                                                                                                               |

A string the encoder cannot read (a hand-edited URL) is sent unchanged, so the
server answers a clear 400.

## Display state vs applied state

Two independent parts of the state drive filtering:

- **`filterFields`**, a list of paths — display state. Which filter
  inputs are currently shown in the filter bar.
- **`filters`** — applied state. The actual
  conditions sent to the server.

They are independent on purpose:

- Hiding an input (`removeFilterField(path)`) does **not** clear its
  value. The next time you re-show it, the previous filter is still
  applied.
- Clearing a value (`removeFieldFilter(path)`) does **not** hide the
  input. The empty filter row stays in the bar so the user can re-type.

Keep to it in what you add yourself: a control that shows or hides an
input leaves its conditions alone, and the other way round.

## Components

### `<AsFilters>` — the filter bar

`<AsFilters>` renders one field for each entry of `filterFields`. Its own
`filterFields` prop shows other ones instead: a fixed choice for one
toolbar.

It has no element of its own: the fields are children of the element you put it
in, and that element gives them their row and the space between them:

```css
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
}
```

::: vue

```vue
<AsTableRoot url="/db/tables/products">
  <div class="filters">
    <AsFilters />
  </div>
  <AsTable />
</AsTableRoot>
```

:::

::: react

```tsx fragment
<AsTableRoot url="/db/tables/products" defaultFilterFields={["name", "category"]}>
  <div className="filters">
    <AsFilters />
  </div>
  <AsTable />
</AsTableRoot>
```

:::

After the fields it renders one "Custom filter" chip per
[custom filter condition](#custom-filter-conditions) — always inline,
never moved into the overflow popover. `residual` set to `false` hides them,
for a table that shows them elsewhere with `<AsResidualFilter>`.

#### Overflow — capping the row

A wide table can list more filter fields than a toolbar row can
hold. `maxVisible` caps how many render inline and moves the rest into a
popover behind a **More filters** trigger:

::: vue

```vue
<AsFilters :max-visible="3" />
```

:::

::: react

```tsx fragment
<AsFilters maxVisible={3} />
```

:::

The trigger badges the number of **active** filters hidden inside it, so a
filter that is narrowing the result set from off-screen stays discoverable. Open
it with a click or <kbd>Enter</kbd>/<kbd>Space</kbd> — it is an ordinary button,
and focus moves into the panel, which renders the same `<AsFilterField>`s (your
`controls.filterField` swap included).

| Prop         | Default                           | Meaning                                                                                                                                                                                 |
| ------------ | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `maxVisible` | — (all fields inline)             | How many fields render inline.                                                                                                                                                          |
| `overflow`   | `'popover'` when `maxVisible` set | `'popover'` → the More-filters panel; `'none'` → don't render the extra fields at all (only when your app surfaces them elsewhere — an active filter on a dropped field still applies). |

The cap is count-based and deterministic: `<AsFilters>` never measures the
toolbar. Width-driven responsiveness stays with the host, which knows its own
breakpoints — pass a smaller `maxVisible` (or fewer `filterFields`) from
your own media query or container query.

Styling hooks: `as-filters-overflow-trigger`, `as-filters-overflow-badge`,
`as-filters-overflow`.

##### Controlling the popover

::: vue

The popover keeps its own open state unless you bind it:

| API                                         | What it does                                                                                                                                                                  |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `v-model:overflow-open`                     | Open state of the popover — drive it (close before your own dialog opens) or observe it. Unbound → uncontrolled.                                                              |
| `@overflow-open-auto-focus`                 | The popover is about to focus its first field. Cancellable: `event.preventDefault()` keeps focus where it is.                                                                 |
| `@overflow-close-auto-focus`                | The popover closed and is about to return focus to its trigger. Cancellable: `event.preventDefault()` to focus something else.                                                |
| `#overflow-trigger="{ activeCount, open }"` | Replaces the trigger. Render **one** focusable element (a `<button>`, or a component that forwards attrs) — the popover merges its ARIA attributes and click handler onto it. |
| `#overflow="{ columns, close }"`            | Replaces the popover body. `columns` = the overflowed fields' columns; `close()` closes the popover.                                                                          |

```vue
<script setup lang="ts">
import { ref } from "vue";
const moreOpen = ref(false);
</script>

<template>
  <AsFilters v-model:overflow-open="moreOpen" :max-visible="3">
    <template #overflow-trigger="{ activeCount }">
      <button type="button" class="my-more-btn">More ({{ activeCount }})</button>
    </template>
  </AsFilters>
</template>
```

<kbd>F4</kbd> inside an overflowed field opens the value help / filter dialog
and leaves the popover open, so closing the dialog returns focus to the same
input. When your app renders a filter dialog of its own that fights the
popover for focus, close the popover as the dialog opens —
`state.filterDialogColumn` is set while it is open:

```ts
const { state } = useTableContext();
watch(
  () => state.filterDialogColumn.value,
  (column) => column && (moreOpen.value = false),
);
```

`$attrs` still go to every filter field, never to the popover.

:::

::: react

The popover keeps its own open state unless you hold it:

| Prop                                             | What it does                                                                                                         |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `overflowOpen`, `onOverflowOpenChange`           | Whether the popover is open. Without `overflowOpen` it keeps that itself.                                            |
| `onOverflowOpenAutoFocus`                        | The popover is about to focus its first field. `event.preventDefault()` keeps the focus where it is.                 |
| `onOverflowCloseAutoFocus`                       | It has closed and is about to give the focus back to its button. `event.preventDefault()` to focus something else.   |
| `renderOverflowTrigger({ activeCount, isOpen })` | In place of the button. Render **one** element that can have the focus, and pass on the props and the `ref` it gets. |
| `renderOverflow({ columns, close })`             | In place of what is in the popover: the columns past `maxVisible`, and what closes it.                               |

```tsx
import { useState } from "react";
import { AsFilters } from "@atscript/react-table";

function FilterBar() {
  const [open, setOpen] = useState(false);
  return (
    <AsFilters
      maxVisible={3}
      overflowOpen={open}
      onOverflowOpenChange={setOpen}
      renderOverflowTrigger={({ activeCount }) => (
        <button type="button">More ({activeCount})</button>
      )}
    />
  );
}
```

<kbd>F4</kbd> inside an overflowed field opens the value help / filter dialog
and leaves the popover open, so closing the dialog returns focus to the same
input.

:::

### `<AsFilterField>` — one inline filter

One field with its chips. The column decides what it is: text, a number, a
date range, a choice with search. It writes the filter of its column
(`setFieldFilter(path, conditions)`).

Typed values are coerced to the column's type: number columns get
numbers, and boolean columns understand `true` / `false`
(case-insensitive) and produce real booleans, so a boolean filter
round-trips through the URL and matches. A boolean column offers the
Yes / No (or labelled) picker, like a literal union, and typed text may
name an option by its label — see [Boolean labels](#boolean-labels).

Keys in the field: the arrows walk its dropdown and <kbd>Enter</kbd> picks,
<kbd>Backspace</kbd> in the empty input takes the last chip and
<kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Backspace</kbd> every chip (the dropdown's
**Reset**), <kbd>F4</kbd> opens the filter dialog (its **See all**).
<kbd>Tab</kbd> closes the dropdown and goes to the next field.
<kbd>Enter</kbd> picks a value only when the dropdown shows the ones for the
typed text. Where the server searches them and has not answered yet, the typed
text itself becomes the condition, as it does when no value matches.

### `<AsFilterDialog>` — per-column condition builder

`<AsTableRoot>` brings it. It opens when the user picks _Filter_ in a column
menu, or when you call `openFilterDialog(column)`. Lets the user compose
multiple conditions per column (OR-ed, per the
[combination rules](#combination-rules) — use _between_ for a range) and
pick from the operators the column offers
([Filterable columns](#filterable-columns)). `null` / `notNull` are
hidden for non-nullable columns.

Replace it with `filterDialog` of the `controls` map:

::: vue

```ts
import MyFilterDialog from "./MyFilterDialog.vue";

const controls = { filterDialog: MyFilterDialog };
```

A replacement edits the column's filter with
[`useTableFilter(() => state.filterDialogColumn.value, state)`](/api/vue-table#usetablefilter-column-state)
— the draft our dialog edits (picked values, typed conditions with a
blank default row, the temporal shortcuts, apply), seeded again whenever the
dialog opens on another column — and words its chips with
[`useConditionFormat(state, { draft: true })`](/api/vue-table#useconditionformat-state-opts).

:::

::: react

```tsx
import {
  AsTable,
  AsTableRoot,
  useConditionFormat,
  useTableContext,
  useTableFilter,
  useTableState,
  type ColumnDef,
} from "@atscript/react-table";
import { Modal } from "./Modal";

function MyFilterDialog() {
  const table = useTableContext();
  const column = useTableState((state) => state.filterDialogColumn);
  if (!column) return null;
  return <EditFilter key={column.path} column={column} onClose={table.closeFilterDialog} />;
}

function EditFilter({ column, onClose }: { column: ColumnDef; onClose: () => void }) {
  const filter = useTableFilter(column);
  const { formatCondition } = useConditionFormat({ draft: true });
  const apply = () => {
    filter.apply();
    onClose();
  };
  return (
    <Modal label={column.label} onCancel={onClose}>
      {filter.conditions.map((condition, index) => (
        <p key={index}>
          {formatCondition(column, condition)}
          <button onClick={() => filter.removeCondition(index)}>Remove</button>
        </p>
      ))}
      {filter.shortcuts.map((shortcut) => (
        <button key={shortcut.label} onClick={() => filter.applyShortcut(shortcut)}>
          {shortcut.label}
        </button>
      ))}
      <button onClick={apply}>Apply</button>
      <button onClick={onClose}>Cancel</button>
    </Modal>
  );
}

const controls = { filterDialog: MyFilterDialog };

export const Orders = () => (
  <AsTableRoot url="/db/orders" controls={controls}>
    <AsTable />
  </AsTableRoot>
);
```

`Modal` is a component of yours around `<dialog>`: [Dialogs of your own](/tables/own-ui-react#dialogs-of-your-own) has one.

`useTableFilter(column)` is the draft our dialog edits: `picked` values, typed
`conditions` with a blank row of the default one, the `shortcuts` for dates.
`set({ picked })` and `set({ conditions })` write the lists, `updateCondition(index, …)`
one condition, and `apply()` writes the filter of the table.
`useConditionFormat({ draft: true })` has the words of the chips.

:::

### Value-help filters

A column gets a picker (in the filter dialog and as a dropdown in the inline
field) from one of four sources, in this order:

1. a **`@ui.valueHelp` binding** to a dictionary, with no foreign key;
2. a foreign key (`@db.rel.FK`), including chains through views;
3. a **literal union** (`'open' | 'closed'`) — static options;
4. **distinct values** of the column (`@ui.valueHelp.distinct`).

A dictionary picker (1, 2) lists the target's rows by their label (the
binding's `@ui.valueHelp.label`, else `@ui.dict.label`) and searches the
target's controller. The result is a plain `eq` (or `OR` of `eq`s) on the
column; the picker is purely a UI affordance. With a declared label the filter
chips show the picked codes with their text (`Laptops (2)`), arranged as in
the cells, while the query filters by the code — see
[A code with its text](/forms/references#a-code-with-its-text-ui-dict-label).
The filter dialog's chips of conditions still being edited show only the texts
already known (a value picked from its list, a code the table shows): typing a
code reads nothing.

::: vue

A custom filter offers the same pickers from the table's
[`state.valuePickers`](/api/vue-table#value-pickers): which source a column
gets (`mode`, this order), the distinct values' pager, the column a `select`
dictionary column picks with; a dictionary is listed with
[`useValueHelpTable`](/api/vue-table#usevaluehelptable-info-opts), a dropdown
searches the distinct values with
[`useDistinctPicker`](/api/vue-table#usedistinctpicker-column-opts).

:::

::: react

A custom filter offers the same choices: `useAsFilterField(column)` has the
dropdown of our inline field, whatever its source, `useAsValuePicker(column)`
and `useAsFilterValues` the values tab of our dialog. For one source alone,
[`useValueHelpTable`](/api/react-table#usevaluehelptable) lists a dictionary and
[`useDistinctPicker`](/api/react-table#usedistinctpicker) searches the distinct
values.

:::

#### Dictionary bindings

The binding's static `filter` is applied to every picker query, and fields it
pins with `=` are hidden from the picker's columns and filter inputs — see
[`@ui.valueHelp`](/forms/references#binding-without-a-foreign-key-ui-valuehelp).
Conditions that name a field of the form (`country = Customer.country`)
apply in forms only: in the filter bar the picker shows the list without
them. `@ui.valueHelp.column` sets the columns of the filter dialog and of
the inline dropdown — exactly those dictionary fields, in order; without it
both list the dictionary's fields (key, label, description, `@ui.dict.attr`)
minus the fields the binding pins. The dropdown fetches only the columns it
shows. Every read selects the committed field, the columns and the fill
targets. The rows the pickers read also fill the texts of the codes, so a
picked code shows its text without another request. A custom picker that
builds its own query passes the binding's `ValueHelpInfo.filter` and selects
`info.targetField`; `ValueHelpClient.search` takes them as `filter` and
`valueField` and matches the value field exactly — see the
[API reference](/api/ui#valuehelpclient).

A dictionary column with `@ui.type 'select'` picks from a checklist of the
dictionary's values, like a literal union, once they load; with more than
200 values it keeps the dictionary picker. The chips of its inline field
word the values as the cells do (`Berlin (BER)`), not with the checklist's
text (`Berlin — Capital`).
A column whose code shows with a text of its row
([`@ui.valueLabel`](/forms/references#a-code-with-a-text-of-the-row-ui-valuelabel))
filters and sorts on the code; its filter chips have no row and show the
dictionary's label, if the binding declares one, else the code.
If the dictionary answers 4xx — the caller cannot read it — that table's column
falls back to a free-text filter instead of an empty picker, until the table
reloads.

#### Distinct values

`@ui.valueHelp.distinct` offers values already stored — a city,
a brand — read from the table's own controller:

```atscript
@db.table 'customers'
export interface Customer {
    @ui.valueHelp.distinct
    city?: string
}
```

- **Offered only when** `/meta.fields[path]` is `filterable` **and** `groupable`,
  the column carries the annotation, and it has no dictionary binding, FK help
  or literal options. On a table that declares
  `@db.column.dimension` / `@db.column.measure` fields, only dimensions group, so
  declare the column a dimension.
- Values are distinct, with the null group dropped (use the `is empty`
  condition). The table's `forceFilters` narrow them like they narrow the rows,
  so the picker never offers a value the table cannot show. On a **sortable** column they come back ordered and the picker pages
  through them as you scroll. On a column that is not sortable the order is not
  stable, so the picker does not page: it lists the first 100 values — type to
  narrow them.
- Search is a case-insensitive prefix for text and an exact match for numbers.
  The inline dropdown shows the first 10 values and **See All** opens the dialog.
- The server's gates apply as for any grouped read — a hidden field, an ARBAC
  `$groupBy` control, the row scope. A 4xx answer shows as an error in that
  picker; the next open asks again.
- The field must be a string or a number; `@ui.valueHelp.distinct` on a
  `number.timestamp` is a compile error (a timestamp is not a value to pick from
  a list — use the date filter).
- Tables only. It is not offered in forms: picking among stored values defeats
  entering new ones.

#### Union labels

A literal union lists its raw literals unless labelled:

```atscript
@ui.literalLabel 'open', 'Open'
@ui.literalLabel 'in_progress', 'In progress'
export type TicketStatus = 'open' | 'in_progress' | 'closed'
```

A prop's labels are added to the referenced type's; for the same literal the
prop's label wins:

```atscript
export interface Ticket {
    @ui.literalLabel 'open', 'Opened'   // wins for 'open'; the type's other labels stay
    status: TicketStatus
}
```

The labels reach every consumer of the column's `options`: the dropdown and
dialog, the default cell, the filter chips (an `eq` / `ne` chip reads the label),
form selects and radios, and CSV export. The filter value on the wire stays the
literal. Unlabelled literals keep their raw text. A custom cell component reads
the label with `optionLabel(column, value)` from `@atscript/ui`. A union with a
`null` member (`'a' | 'b' | null`) gets the same options and takes
`@ui.literalLabel`; the column is nullable, so it also offers _is empty_ /
_is not empty_.

An array of a union (`tags: Tag[]`) takes the labels too: the array prop's own
`@ui.literalLabel` is added to the element type's labels (per literal, the array prop's label wins), and form selects and table cells and chips show them. On a SQL adapter the array is JSON storage (existence-only), so its filter bar input is the empty / not-empty one, not the value picker; where the adapter reports the column filterable (Mongo, memory), the picker emits `$in` / `eq`, which match by element containment.
In the editor, `@ui.literalLabel` completes the union's literals for its first
argument, hovering that value shows the literal, and go-to-definition on it jumps to the literal. This works in `annotate` blocks too.

#### Boolean labels

A `boolean` column is a two-value option list: `true` / `false`,
labelled **Yes** / **No** unless `@ui.literalLabel` names them (`'true'` /
`'false'` are the only values the compiler accepts on a boolean):

```atscript
@ui.literalLabel 'true', 'Active'
@ui.literalLabel 'false', 'Inactive'
active: boolean
```

The labels reach the same consumers as a union's: the default cell, the filter
chips, CSV export, the inline picker and its dialog, and the condition editor's
boolean select. To show or export something else (a check mark, raw `true` /
`false`), pass a `formatters` entry to the export or a custom cell via
`@ui.table.component`. The filter value stays a real boolean. An optional
(`active?: boolean`) or nullable (`active: boolean | null`) column also
offers _is empty_ / _is not empty_, like any nullable column. A `boolean[]`
takes the labels per element.

Typed filter text names an option by its label or key (an exact match first,
then case-insensitively):
`parseColumnFilterInput("Active", column)` is `eq true`, `!=Active` is
`ne true`; on a literal-union column `In progress` is `eq 'in_progress'`, and
text that names no option keeps the column's default (`contains` on a text
union). The inline picker filters its list by label as you type, and Enter
commits the highlighted row; text the list does not show — `!=Active`,
`<empty>`, `!<empty>`, a raw `true` — is added as a condition instead.

In forms a boolean stays a checkbox; a read-only one shows its label (`Active`,
or `Yes` / `No`) instead of a checkbox, without the optional clear button. The
labels of `active: boolean | null` and `flags: boolean[]` reach the checkbox of
the variant / each item. `@ui.form.type 'select'` or `'radio'` on a boolean
offers the labels and writes a real `true` / `false`. A `true | false` literal
union reads Yes / No too. Likewise, form selects, radios and multiselects over
a number literal union write numbers (`3`), not strings (`"3"`).

## Programmatic filters

### Set an initial filter

- **`filterFields`** — which filter inputs are shown.
- **`urlQuery`** — the filters of a link: see [URL State](/tables/url-state).
- **`forceFilters`** — a `FilterExpr` that is AND-ed with the user's filters,
  who neither sees nor removes it (`resetFilters()` keeps it). See
  [Forced scope is live](#forced-scope-is-live).

For a button of yours:

::: vue

```vue
<AsTableRoot url="/db/tables/orders" v-slot="{ setFieldFilter }">
  <button @click="setFieldFilter('status', [{ type: 'eq', value: ['open'] }])">
    Show open orders
  </button>
  <AsTable />
</AsTableRoot>
```

:::

::: react

```tsx
import { AsTable, AsTableRoot, useTableContext } from "@atscript/react-table";

export const Orders = () => (
  <AsTableRoot url="/db/tables/orders">
    <ShowOpen />
    <AsTable />
  </AsTableRoot>
);

function ShowOpen() {
  const table = useTableContext();
  return (
    <button onClick={() => table.setFieldFilter("status", [{ type: "eq", value: ["open"] }])}>
      Show open orders
    </button>
  );
}
```

To start with filters the user can change, pass `defaultFilters`; to hold them
in your page, `filters` with `onFiltersChange`:

```tsx fragment
<AsTableRoot
  url="/db/tables/orders"
  defaultFilters={{ status: [{ type: "eq", value: ["open"] }] }}
  defaultFilterFields={["status"]}
>
  <AsFilters />
  <AsTable />
</AsTableRoot>
```

:::

`setFieldFilter` writes `filters` only. If you also want the field in
`<AsFilters>`, call `addFilterField('status')`.

### Forced scope is live

`forceFilters`, `forceSorters` and `alwaysSelected`
are **live**: pass a changing value and the table follows it, without being
made anew.

::: vue

```vue
<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import { AsTable, AsTableRoot } from "@atscript/vue-table";

const route = useRoute();
const forceFilters = computed(() => ({ status: String(route.query.status) }));
</script>

<template>
  <AsTableRoot url="/api/db/tables/orders" :force-filters="forceFilters">
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

```tsx fragment
export function OrdersOf({ status }: { status: string }) {
  return (
    <AsTableRoot url="/api/db/tables/orders" forceFilters={{ status }}>
      <AsTable />
    </AsTableRoot>
  );
}
```

:::

What a change does:

- **`forceFilters`** — one new query on **page 1**, with the new filter. The
  user's filters, search, sorters and columns are kept. The value is compared
  by content: a new object with the same content (an inline literal, made at
  every render) does nothing. A held query selection ("select all matching")
  is dropped, as for any scope change: see
  [When it is dropped](/tables/select-all-matching#when-it-is-dropped).
- **`forceSorters`** — one new query that keeps the page, like a user sorter
  change.
- **`alwaysSelected`** — one new query with the new `$select`.
- Changes landing in the same tick — several of these props, or one of them
  together with a URL change — send **one** query. Only a filter change resets
  the page; with a URL change the URL's page wins.
- Nothing is sent before the first query: a change that lands before `/meta`
  resolves is simply what the first fetch uses. To avoid fetching before the
  scope is known at all, hold the table with `blockQuery` — a table that is
  blocked never sends the stale initial scope; on release it sends one query
  with the current one.

The state has the current ones too (`forceFilters`, `forceSorters`), for a
"scoped to …" badge; the config dialog shows forced sorters locked.

::: vue

Everything else on `<AsTableRoot>` that wires the table up — `url`,
`queryFn`, `clientFactory`, `preset`, `urlQuerySync`, `displayColumns`,
`limit`, `components`, `types`, and `columns` with `:rows` — is read once.
Changing one later warns in development; give the component another `:key` to
switch it.

:::

::: react

Which other options follow a change and which belong to the table for good:
[Which options follow the last render](/tables/own-ui-react#which-options-follow-the-last-render).

:::

### Read current filters

::: vue

Inside `<AsTableRoot>` they are in its slot, or in `useTableContext().state`.
From outside, use the exposed `state`:

```vue
<script setup lang="ts">
import { computed, useTemplateRef } from "vue";
import { AsTable, AsTableRoot } from "@atscript/vue-table";

const root = useTemplateRef<InstanceType<typeof AsTableRoot>>("root");
const currentFilters = computed(() => root.value?.state.filters.value);
</script>

<template>
  <p>{{ Object.keys(currentFilters ?? {}).length }} filters</p>
  <AsTableRoot ref="root" url="/db/tables/orders">
    <AsTable />
  </AsTableRoot>
</template>
```

:::

::: react

Inside `<AsTableRoot>` with `useTableState((state) => state.filters)`. Outside of
it make the table with `useTable` and pass its handle:

```tsx
import { AsTable, AsTableRoot, useTable, useTableState } from "@atscript/react-table";

export function OrdersPage() {
  const table = useTable({ url: "/db/tables/orders" });
  const filters = useTableState((state) => state.filters, table);
  return (
    <>
      <p>{Object.keys(filters).length} filters</p>
      <AsTableRoot table={table}>
        <AsTable />
      </AsTableRoot>
    </>
  );
}
```

:::

### `resetFilters()`

Clears every filter and every
[custom filter condition](#custom-filter-conditions). It does not touch
`filterFields`: the empty inputs stay.

## Custom filter conditions

Some filters have no per-field shape: "fast-lane tickets
opened in the last 100 minutes, or slow-lane ones in the last 50" is a
cross-field OR that no set of field chips can hold. The table keeps such
conditions as **residual filters** — AND-ed Uniquery expressions applied
after the field filters — instead of dropping them:

::: vue

```vue
<AsTableRoot url="/api/db/tables/tickets" v-slot="{ setResidualFilters }">
  <button
    @click="
      setResidualFilters([
        {
          $or: [
            { lane: 'fast', openedAt: { $lte: 100 } },
            { lane: 'slow', openedAt: { $lte: 50 } },
          ],
        },
      ])
    "
  >
    Overdue tickets
  </button>
  <AsFilters />
  <AsTable />
</AsTableRoot>
```

:::

::: react

```tsx
import { AsFilters, AsTable, AsTableRoot, useTableContext } from "@atscript/react-table";

const OVERDUE = {
  $or: [
    { lane: "fast", openedAt: { $lte: 100 } },
    { lane: "slow", openedAt: { $lte: 50 } },
  ],
};

export const Tickets = () => (
  <AsTableRoot url="/api/db/tables/tickets">
    <OverdueButton />
    <AsFilters />
    <AsTable />
  </AsTableRoot>
);

function OverdueButton() {
  const table = useTableContext();
  return <button onClick={() => table.setResidualFilters([OVERDUE])}>Overdue tickets</button>;
}
```

:::

The usual source is a link: a URL whose filter the field model cannot
hold restores its extra pieces here automatically — see
[URL State](/tables/url-state#links-the-filter-model-cannot-hold).

| API                                        | What it does                                                  |
| ------------------------------------------ | ------------------------------------------------------------- |
| `residualFilters`                          | In the state: the list of them                                |
| `setResidualFilters(exprs)`                | Replace them (empty expressions and duplicates dropped)       |
| `removeResidualFilter(index)`              | Remove one                                                    |
| `resetFilters()`                           | Clear them together with the field filters                    |
| `formatFilterExpr(expr, labelOf?)`         | Words a condition like the chips do (`@atscript/ui-table`)    |
| `decomposeUniqueryFilter(expr, { carry })` | Split a `FilterExpr` into field filters + residual conditions |

A residual condition may filter by related rows on a relation the server
marks filterable (`tableDef.relations[].filterable`, `@db.rel.filterable`
on the server) —
`{ ticket: { $some: { status: "open" } } }`; the chip words it
`Ticket has some (status equals open)` (`has none` for `$none`). The
table offers no UI to author one.

They behave like the field filters: every change refetches (page 1),
writes the URL and shows in exports (`buildQuery`). `<AsFilters>` shows
each one as a chip in words — `(Lane equals fast and Opened at less or
equal 100) or (…)` — with a remove button; swap the chip through the
`residualFilter` [control](/tables/customization).

- **Do** decompose a `FilterExpr` you hold before applying it —
  `const { filters, residual } = decomposeUniqueryFilter(expr, { knownFields, carry: true })`,
  then write both. A representable condition written straight into
  `residualFilters` still filters correctly, but comes back as a field
  chip after a URL round trip.
- **Do** reference only server-backed columns: a condition on a
  client-owned (`local`) column cannot reach the server, and one on a
  field the caller cannot read is left out of the query whole
  ([Fields Hidden by Role](/tables/hidden-fields)).
- **Don't** expect presets to keep them. A preset cannot store one; applying
  a preset that owns the filter conditions clears them, and while one is
  active the view counts as changed — see
  [Presets](/tables/presets#the-snapshot-model).
- **Don't** use them for filters that must always apply — that is
  `forceFilters`, which survives `resetFilters()` and never reaches
  the URL.
- Server tables only: the in-memory (`rows`) mode ignores them, as it
  ignores field filters.

### Encoding values for the server

`filtersToUniqueryFilter(filters, { encode })` and
`buildTableQuery({ …, encodeCondition })` take a `ConditionEncoder` — a
function `(field, condition, now?) => FilterExpr | undefined` consulted before the
default conversion (`undefined` means "no opinion"; `now` is the query's one
clock reading). The table passes
`createColumnValueEncoder(columns, { timeZone, weekStart })`, which is how
[date filters and the other typed values](#typed-values-everywhere) become
what the server accepts; build your own queries with the same one:

```ts
import { buildTableQuery, createColumnValueEncoder } from "@atscript/ui-table";

const query = buildTableQuery({
  visibleColumnPaths: ["id", "createdAt"],
  sorters: [],
  filters: { createdAt: [{ type: "bw", value: ["today-6", "today"] }] },
  encodeCondition: createColumnValueEncoder(columns, { timeZone: "Europe/Berlin" }),
});
// → createdAt: { $gte: <Berlin midnight 6 days ago>, $lt: <tomorrow midnight> }
```

Residual conditions (a deep link such as
`createdAt>='2026-10-01'&createdAt<'2026-10-05'`, whose second range on one field
the field-filter model cannot hold) go through the same encoder: each comparison
(`$eq`, `$ne`, `$gt`, `$gte`, `$lt`, `$lte`, or a bare value) on a date or boolean
column is typed like a condition built in the dialog, and so is each element of an
`$in` / `$nin` list (a mixed list of epoch numbers and date strings is typed per
element), however deep it sits in
`$and` / `$or` / `$not`. Forced filters are Uniquery you author and are never
encoded. A full ISO instant picked from a distinct-values picker (`@ui.valueHelp.distinct`)
on an `isoDate` column is a string the server itself listed, so it is sent exactly as picked
(`$eq` / `$ne` of the stored string, not a one-millisecond range); a day or month typed into
that column is still encoded as a period. URLs and presets carry the raw model — `stateToUrlQueryString` never
encodes — so a link stays readable and is typed when the query is built.

## `filtersToUniqueryFilter` directly

The translation is a pure function, exported from `@atscript/ui-table`:

```ts
import { filtersToUniqueryFilter } from "@atscript/ui-table";

const filter = filtersToUniqueryFilter({
  status: [{ type: "eq", value: ["paid"] }],
  amount: [{ type: "gt", value: [100] }],
});
// → { $and: [{ status: "paid" }, { amount: { $gt: 100 } }] }
```

Useful when you're piping filters into a non-table query (e.g. an
export endpoint) or wiring `forceFilters` from elsewhere in your app.

## Converting a Uniquery filter back

`uniqueryFilterToFieldFilters` rebuilds `FieldFilters` from a Uniquery
filter — the URL bridge decodes every restored URL with it. It is exact
for everything `filtersToUniqueryFilter` writes, and for:

| Input                                                 | Becomes                                 |
| ----------------------------------------------------- | --------------------------------------- |
| `{ status: { $in: ["open", "review"] } }`             | two `eq` conditions on `status` (OR-ed) |
| `{ status: { $nin: ["done"] } }`                      | an `ne` condition                       |
| `{ $or: [{ n: 1 }, { n: { $gte: 5, $lte: 9 } }] }`    | `eq 1` + `bw 5..9` on `n`               |
| `{ $not: { status: "done" } }`                        | `ne "done"`                             |
| `{ team: "core", $or: [...] }` (fields next to `$or`) | `team` kept alongside the `$or` result  |
| `{ name: { $regex: "/^acme/i" } }`                    | `starts "acme"`                         |
| `{ name: { $regex: "/^a.*z/i" } }`                    | a `regex` condition with that pattern   |

A `$regex` becomes `contains` / `starts` / `ends` only when it is what that
condition writes — a literal text, escaped. Any other pattern stays a `regex`
condition.

Anything the per-field model cannot express is **left out whole and
reported** — never approximated (to keep those pieces instead, see
`decomposeUniqueryFilter` below):

| `reason`        | Example                                           |
| --------------- | ------------------------------------------------- |
| `"cross-field"` | `{ $or: [{ lane: "fast" }, { openedAt: 5 }] }`    |
| `"conjunction"` | `{ total: { $gt: 1, $lt: 5 } }` — keeps `$gt`     |
| `"negation"`    | `{ $not: { total: { $gt: 5 } } }`                 |
| `"operator"`    | `{ tags: { $all: ["a"] } }`, `{ n: { $in: [] } }` |
| `"relation"`    | `{ ticket: { $some: { status: "open" } } }`       |
| `"syntax"`      | URL segment `priority>>2` (URL decoding only)     |

A relational predicate (`$some` / `$none`) filters by
related rows, which no field chip expresses; `fields` names the relation
only. `"syntax"` comes from [URL decoding](/tables/url-state#links-the-filter-model-cannot-hold):
the segment is in `issue.raw` and `expr` is `{}`.

Leaving out an AND-ed piece can only widen the match, so the result is a
superset of the input — and the caller is told:

```ts
import { uniqueryFilterToFieldFilters } from "@atscript/ui-table";

const filters = uniqueryFilterToFieldFilters(expr, knownFields, (issue) =>
  console.info(issue.reason, issue.fields, issue.expr),
);
```

Without a handler each piece is reported with a `console.warn` in
development builds. Pieces that name a field outside `knownFields` are
ignored silently (they are not this table's), including a piece that
mixes a known field with an unknown one.
`urlQueryStringToState` never warns — it returns the
pieces as `unsupported` on its result — and `<AsTableRoot>` tells you of
them (`@unsupported-filter` in Vue, `onUnsupportedFilter` in React) — see
[URL State](/tables/url-state#links-the-filter-model-cannot-hold).

### Keeping what the model cannot hold

`decomposeUniqueryFilter(expr, { knownFields, carry: true })`
returns `{ filters, residual, unsupported, unknown }`: the exact field
filters, the pieces they cannot hold as
[custom filter conditions](#custom-filter-conditions), the pieces that are
still left out because the model cannot express them, and
the pieces left out because they name a field outside `knownFields`,
alone or mixed with known ones (each `{ expr, fields }`, `fields` being
the unknown paths). `filters` AND `residual` selects exactly
`expr`, minus the `unsupported` and `unknown` pieces. `unknown` means
"not this caller's to use" (see [Fields Hidden by Role](/tables/hidden-fields));
`unsupported` means "not expressible".

::: vue

```ts
import { decomposeUniqueryFilter } from "@atscript/ui-table";

const { filters, residual } = decomposeUniqueryFilter(expr, {
  knownFields: state.allColumns.value.map((c) => c.path),
  carry: true,
});
state.filters.value = filters;
state.setResidualFilters(residual);
```

:::

::: react

```ts
import type { AsTableHandle } from "@atscript/react-table";
import { decomposeUniqueryFilter } from "@atscript/ui-table";
import type { FilterExpr } from "@uniqu/core";

function applyFilter(table: AsTableHandle, expr: FilterExpr) {
  const { filters, residual } = decomposeUniqueryFilter(expr, {
    knownFields: table.getState().allColumns.map((column) => column.path),
    carry: true,
  });
  table.set({ filters, residualFilters: residual });
}
```

:::

With `carry`, a field with two positive groups (`total > 1 AND total < 5`)
keeps **neither** as a field filter — both become residual conditions,
so no chip shows half of the range. Without `carry` the first group stays a
field filter and the others are reported as `unsupported` — the split
`uniqueryFilterToFieldFilters` returns.

## Next steps

- [Sorting](/tables/sorting) — multi-sort and force-sort semantics.
- [URL State](/tables/url-state) — shareable filter URLs.
- [Annotations Reference](/tables/annotations) — which columns the server
  lets users filter, and what flips operator availability.
