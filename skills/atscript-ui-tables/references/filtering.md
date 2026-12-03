Filter model, condition types, dialogs, OR/AND semantics.

## Contents

- [Filter model](#filter-model)
- [Per-field OR / AND semantics](#per-field-or--and-semantics)
- [filterFields vs filters](#filterfields-vs-filters)
- [filtersToUniqueryFilter](#filterstouniqueryfilter)
- [Decoding a Uniquery filter](#decoding-a-uniquery-filter)
- [Residual filter conditions](#residual-filter-conditions)
- [Condition availability per column type](#condition-availability-per-column-type)
- [Existence-only columns](#existence-only-columns)
- [AsFilters component](#asfilters-component)
- [AsFilterField component](#asfilterfield-component)
- [AsFilterDialog component](#asfilterdialog-component)
- [AsFilterValueHelp](#asfiltervaluehelp)
- [Date and time filters (since 0.1.148)](#date-and-time-filters-since-01148)
- [Date shortcuts](#date-shortcuts)
- [Recipes](#recipes)

## Filter model

```typescript
export type FilterConditionType =
  | "eq"
  | "ne"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "contains"
  | "starts"
  | "ends"
  | "bw"
  | "null"
  | "notNull"
  | "regex";

export interface FilterCondition {
  type: FilterConditionType;
  value: (string | number | boolean)[];
}

export type FieldFilters = Record<string, FilterCondition[]>;
```

Each entry on `state.filters` is a path → conditions array. Value usage:

| Type                     | Uses                                | Notes                                                       |
| ------------------------ | ----------------------------------- | ----------------------------------------------------------- |
| `eq`, `ne`               | `value[0]`                          | Exact compare.                                              |
| `gt`, `gte`, `lt`, `lte` | `value[0]`                          | Order ops.                                                  |
| `contains`               | `value[0]`                          | Compiled to `$regex: /escaped/i`.                           |
| `starts`                 | `value[0]`                          | Compiled to `$regex: /^escaped/i`.                          |
| `ends`                   | `value[0]`                          | Compiled to `$regex: /escaped$/i`.                          |
| `bw`                     | `value[0]` (low), `value[1]` (high) | Inclusive between.                                          |
| `null` / `notNull`       | ignored                             | `$exists: false` / `$exists: true`.                         |
| `regex`                  | `value[0]`                          | Raw uniqu regex (no escape, no `i` flag — caller controls). |

`isFilled(condition)` determines whether a condition contributes to the Uniquery: `null`/`notNull` always count; `bw` requires both values present; everything else needs `value[0]`.

A custom value picker reads what is picked with `pickedValues(column, conditions)` (`@atscript/ui-table`, 0.1.208+): each filled `eq` value, typed by the column's options — an old URL / preset `"true"` reads as `true`, so it shows picked. It writes picks back with `pickedConditions(values)` (one `eq` each), keeping the conditions `isSimpleEq` rejects. The inline filter field and the filter dialog both use them.

## Per-field OR / AND semantics

`filtersToUniqueryFilter` semantics:

| Group within one field                                                                              | Combiner |
| --------------------------------------------------------------------------------------------------- | -------- |
| Inclusion ops (`eq`, `gt`, `gte`, `lt`, `lte`, `contains`, `starts`, `ends`, `bw`, `null`, `regex`) | `$or`    |
| Exclusion ops (`ne`, `notNull`)                                                                     | `$and`   |
| Across fields                                                                                       | `$and`   |

Single-condition groups unwrap to a bare expression (no enclosing `$or`/`$and`). Empty groups are skipped. The function returns `undefined` when nothing is filled — `buildTableQuery` then omits `filter` entirely.

`EXCLUSION_TYPES` is the source of truth for exclusion ops — extend only if a new condition type is added to the model.

## filterFields vs filters

`state.filterFields: string[]` — **display state**, ordered list of paths whose inline filter input is visible (`<AsFilters>` renders one `<AsFilterField>` per entry).

`state.filters: FieldFilters` — **applied state**, dict of conditions per path that compose the Uniquery filter.

Invariant 3:

| Mutation                         | Effect on `filterFields` | Effect on `filters`                       |
| -------------------------------- | ------------------------ | ----------------------------------------- |
| `state.addFilterField(path)`     | append if absent         | none                                      |
| `state.removeFilterField(path)`  | remove                   | none                                      |
| `state.setFieldFilter(path, [])` | none                     | delete `[path]`                           |
| `state.removeFieldFilter(path)`  | none                     | delete `[path]`                           |
| `state.resetFilters()`           | none                     | `{}` (+ `residualFilters = []`, 0.1.140+) |

A field can have applied conditions but no visible input (preset applied state, URL hydration); a field can have a visible input but no applied conditions (user opened the input but hasn't typed). When building a custom filter dialog, write `filterFields` and `filters` independently — cross-clearing one from the other fights the watcher and produces double-fetches.

## filtersToUniqueryFilter

```typescript
import { filtersToUniqueryFilter } from "@atscript/ui-table";

const filter = filtersToUniqueryFilter({
  status: [
    { type: "eq", value: ["active"] },
    { type: "eq", value: ["pending"] },
  ],
  name: [{ type: "contains", value: ["acme"] }],
});
// → { $and: [
//      { $or: [{ status: "active" }, { status: "pending" }] },
//      { name: { $regex: "/acme/i" } },
//    ] }
```

Pure function — no framework dependencies. The atscript-db skill documents the `Uniquery` `FilterExpr` shape (`$eq`, `$ne`, `$regex`, `$gt`, `$gte`, `$lt`, `$lte`, `$exists`, `$and`, `$or`, `$not`).

## Decoding a Uniquery filter

`uniqueryFilterToFieldFilters(expr, knownFields?, onUnsupportedFilter?)` rebuilds `FieldFilters`; the URL bridge decodes every restored URL with it.

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Exact for everything `filtersToUniqueryFilter` writes** — round-trip never reports.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2   | **Exact mappings:** `$in` → `eq` per value (OR); `$nin` → `ne` per value; `null` member → `null` / `notNull`; same-field `$or` → that field's OR'd conditions; `$not` of eq/ne/null/notNull → inverse (De Morgan over `$in`); split `$gte` + `$lte` → `bw`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 3   | **Fields next to `$or` / `$and` / `$not` in one object are kept** (≤ 0.1.138 dropped them).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 4   | **Never approximates.** An AND-ed piece the model can't hold is left out whole and reported (or, 0.1.140+, carried — see [Residual filter conditions](#residual-filter-conditions)): `reason` `"cross-field"` (`a=1 OR b=2`, correlated ORs), `"conjunction"` (second positive group on a field, e.g. `$gt` + `$lt`; the first is kept — with `carry`, none is), `"negation"` (`$not` of a range, negative inside `$or`), `"operator"` (unknown `$op`, `$nor`, empty `$in`, object operand), `"relation"` (`nav: { $some \| $none }`, 0.1.147+), `"syntax"` (URL segment that does not parse — `issue.raw`, `expr` `{}`, 0.1.147+). Result = superset of the input. ≤ 0.1.138: cross-field `$or` became an AND per field (broader / narrower), `$in` vanished — silently. |
| 5   | **Report channel:** `onUnsupportedFilter(issue)` (`{ reason, expr, fields }`) when given, else dev-mode `console.warn("[ui-table] Filter left out …")`. `urlQueryStringToState` never warns — it returns the carried pieces as `result.residual` (0.1.140+) and only the lost ones as `result.unsupported`. The table reports only the lost pieces via `useTable({ onUnsupportedFilter })` / `<AsTableRoot @unsupported-filter>`, else dev `console.warn("[vue-table] URL filter left out …")`. Pieces on unknown fields are NOT this channel (0.1.141+) — see rule 6.                                                                                                                                                                                                    |
| 6   | **A piece naming any field outside `knownFields` is left out whole (0.1.141+), never `unsupported`** — `decomposeUniqueryFilter().unknown` / `urlQueryStringToState().unknown` (`{ expr, fields }`, + `unknownSorters`; pass `localFields` so client-owned columns aren't unknown); `uniqueryFilterToFieldFilters` ignores them silently. `unknown` = "caller can't use it", `unsupported` = "model can't express it". The table reports them as `@fields-dropped` ([hidden-fields.md](hidden-fields.md)). ≤ 0.1.140 a mixed known/unknown piece was reported as `unsupported`.                                                                                                                                                                                           |

Do not hand-roll a residual/fallback filter for a left-out piece — the table carries it (0.1.140+). What is still reported is genuinely dropped; surface that to the user.

## Residual filter conditions

0.1.140+. `state.residualFilters: ShallowRef<FilterExpr[]>` — AND-ed Uniquery conjuncts the field model can't hold, AND'd after `filters` into every query / URL / export. Restored from URLs automatically; shown by `<AsFilters>` as "Custom filter" chips.

```typescript
import { decomposeUniqueryFilter } from "@atscript/ui-table";

// Apply a FilterExpr you hold (dashboard drill-down) exactly:
const { filters, residual } = decomposeUniqueryFilter(expr, {
  knownFields: state.allColumns.value.map((c) => c.path),
  carry: true,
});
state.filters.value = filters;
state.setResidualFilters(residual);
```

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Mutators:** `setResidualFilters(exprs)` (normalizes: drops `{}`, dedupes, canonical order), `removeResidualFilter(index)`, `resetFilters()` clears them with the field filters. Writing the ref works too; the root watcher refetches (page 1) and writes the URL.                                                                                                                                                |
| 2   | **Carried from a URL only when every field is a server-backed column** (`allColumns` minus `local` ones) and the filter gate owns it. Otherwise dropped + reported: a hidden/unknown field → `@fields-dropped`; a server column correlated with a `local` one → `@unsupported-filter`. A condition naming a hidden field set via `setResidualFilters` stays in state, but the query leaves it out whole (0.1.141+). |
| 3   | **Decompose before writing.** A representable conjunct written raw into `residualFilters` filters correctly but comes back as a field chip after a URL round trip. `decomposeUniqueryFilter(expr, { carry: true })` gives the normalized split.                                                                                                                                                                     |
| 4   | **`carry` normalizes for round trips:** a field with ≥ 2 positive groups keeps none as a field filter (all residual; negatives stay). `$not: { $not: p }` always reads as `p`. Without `carry` → the 0.1.139 split (`uniqueryFilterToFieldFilters` is that wrapper); `decomposeUniqueryFilter().unsupported` lists only lost pieces. Identity of a condition: `filterExprKey(expr)`.                                |
| 5   | **Not a preset aspect.** Never saved; applying a preset that owns `filterOps` (or Reset) clears them; while one is active the view is dirty against such a preset.                                                                                                                                                                                                                                                  |
| 6   | **Not `forceFilters`.** Residuals are user state (URL, chip, clearable). Use `:force-filters` for a condition that must always apply.                                                                                                                                                                                                                                                                               |
| 7   | **Opt out:** `urlQuerySync: { residual: false }` → 0.1.139 behaviour byte for byte (nothing carried or written, everything reported). In-memory (`:rows`) tables ignore residuals, like field filters.                                                                                                                                                                                                              |

Words for a condition: `formatFilterExpr(expr, labelOf?)` → `(Status equals shipped and Total greater than 500) or (…)`. Custom chip: `controls.residualFilter` (props `expr`, `index`), default `AsResidualFilter`.

**Relational predicates (0.1.147+, display only).** A residual may filter by related rows on a relation `/meta` marks filterable (`tableDef.relations[].filterable`, server `@db.rel.filterable`): `{ ticket: { $some: { status: "open" } } }` → chip `Ticket has some (status equals open)` (`has none` for `$none`, `(any)` for `{}`; operand paths are the related table's, unlabelled). No UI authors them — set them via `setResidualFilters`. The decoder never turns one into a field condition: reason `"relation"`, `fields` = the relation name only.

## Condition availability per column type

| Filter kind | Available conditions                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `text`      | `eq`, `ne`, `contains`, `starts`, `ends`, `bw`, `null`, `notNull`, `regex`                                                                 |
| `number`    | `eq`, `ne`, `gt`, `gte`, `lt`, `lte`, `bw`, `null`, `notNull`                                                                              |
| `boolean`   | `eq`, `ne`, `null`, `notNull`                                                                                                              |
| `date`      | `eq`, `ne`, `gt`, `gte`, `lt`, `lte`, `bw`, `null`, `notNull` (worded on / not on / before / on or before / after / on or after / between) |
| `datetime`  | same as `date` (0.1.148+: timestamp and ISO date-time columns)                                                                             |
| `enum`      | same as `text`, minus the pattern ops when `valueKind` is not `string`                                                                     |
| `ref`       | same as `text`, minus the pattern ops when `valueKind` is not `string`                                                                     |

Non-nullable columns (per `@expect.optional` absent) drop `null` / `notNull`. Use `conditionsForType(type, nullable)` to read the resolved list. **Since 0.1.148 the kind comes from `columnFilterKind(column)`**, which reads `ColumnDef.valueKind` (the scalar storage kind `createTableDef` derives from the atscript type) before the display type: `timestamp` → `datetime` (`date` when displayed as a date, `number` when displayed as a plain number — an opt-out to raw ms), `isoDate` → `datetime` / `date`, `date` → `date`, a text kind over a numeric or boolean `valueKind` → `number` / `boolean`; `enum` and `ref` keep their kind. `columnFilterType(columnType)` maps a display type string only (`"datetime"` → `"datetime"`). `columnFilterConditions(column)` additionally drops `contains` / `starts` / `ends` / `regex` whenever `valueKind` is set and is not `string` (a numeric `ref` / `enum` cannot take `$regex`), and covers existence-only columns (next section). `conditionLabel(type, kind?)` words date comparisons.

## Date and time filters (since 0.1.148)

The model stays in calendar terms; the query is encoded in the table time zone. A date condition value is one of: day `2026-10-05`, minute `2026-10-05T14:30`, month `2026-10`, relative `today` / `today-6` / `week` / `week-1` / `month` / `month-1` / `year` / `year-1`, ISO instant (`Z` or offset), or an epoch-ms number. Each denotes a period `[s, e)`: `eq` → `{ $gte: s, $lt: e }`, `ne` → `$or` of `$lt s` / `$gte e`, `lt` → `$lt s`, `lte` → `$lt e`, `gt` → `$gte e`, `gte` → `$gte s`, `bw [a,b]` → `$gte s(a), $lt e(b)`; `null` / `notNull` unchanged. Storage form by `valueKind`: epoch ms (`timestamp`, numeric columns), `toISOString()` strings (`isoDate` — right for UTC-normalized storage; offset-stored strings compare lexically), `YYYY-MM-DD` (`date`: precision cut to the day, `e` the next day). Residual conditions (`residualFilters`, e.g. a URL's second range on one field) go through the same encoder, comparison by comparison (each element of `$in` / `$nin` too, so mixed epoch/date lists are typed per element), at any depth of `$and` / `$or` / `$not`; `forceFilters` are never encoded. A full ISO instant picked from a `@ui.valueHelp.distinct` picker on an `isoDate` column is sent as picked (raw `$eq`/`$ne` of the stored string, not a 1 ms range); days/months typed there are still period-encoded. An epoch number against an epoch column keeps its raw comparison; a string the grammar cannot read passes through unchanged so the server answers 400 (never approximated).

```typescript
import { buildTableQuery, createColumnValueEncoder } from "@atscript/ui-table";

buildTableQuery({
  visibleColumnPaths: [],
  sorters: [],
  filters: { createdAt: [{ type: "bw", value: ["today-6", "today"] }] },
  encodeCondition: createColumnValueEncoder(state.allColumns.value, { timeZone: "Europe/Berlin" }),
}); // state.buildQuery() already does this with state.timeZone
```

- **Time zone**: `<AsTableRoot :time-zone>` / `useTable({ timeZone })` → the cell locale's zone (`provideCellLocale`) → browser — in every table, a local-mode `<AsTableRoot :rows>` / `createStaticTableState` too since 0.1.207 (before, its chips / date inputs used the browser zone); `state.timeZone` is the effective one; cells, inputs, chips and queries share it; a change re-queries only when a date filter is set. Week start from `Intl.Locale#getWeekInfo` (`useTable({ weekStart })` overrides). DST gaps take the later instant, repeats the earlier; 23 / 25-hour days are exact.
- **URL / presets**: raw model — `createdAt>='today-6'&createdAt<=today` — so relative stays relative ("last 7 days" means the opener's last 7 days). No "freeze to absolute" option by design.
- **Inputs**: default `AsFilterInput` → native `date` input (plus a clock toggle `as-filter-input-time-toggle` → `datetime-local` on `datetime` kinds, precision from the value shape); a relative or epoch value shows as a pill (`as-filter-input-token`) that opens into a prefilled input. A custom `controls.filterInput` must tolerate `filterType === "datetime"`.
- **Shortcuts**: `temporalShortcuts()` → `{ id, label, conditions }` (Today, Yesterday, Last 7 / 30 days, This / Last week, This / Last month, This year), relative conditions. **Chips** word a condition for the column ("Last 7 days", "on Oct 5, 2026", "after Oct 5, 2026, 14:30"); `formatFilterExpr(expr, labelOf, formatValue)` takes a value formatter for residual chips.
- **Bar text**: `parseColumnFilterInput` accepts the grammar after the operator (`>=2026-01-01`, `today-6...today`); a non-date sends nothing.
- **Upgrading**: timestamps used to get a text filter the server refused (drop any "timestamps non-filterable in /meta" workaround); `string.date` / `string.isoDate` move from the text filter to a date filter (no `contains` / `regex`); non-string `valueKind`s lose the pattern ops; clearing a number input is unfilled (never `= 0`); a boolean column accepts only `true` / `false` (since 0.1.165 also its labels); `ColumnFilterType` gains `"datetime"`.

## Existence-only columns

Since 0.1.139 (needs `@atscript/moost-db` 0.1.132+): `/meta.fields[P]` = `{ filterable: false, filterOps: ["$exists"] }` for a column whose value can't be compared but whose presence can (JSON / array storage on a relational adapter). `createTableDef` copies it to `ColumnDef.filterOps`. Since `@atscript/moost-db` 0.1.196 a `filterable: true` field may carry `filterOps` too (an adapter accepts fewer operators than the type takes): `columnFilterConditions` keeps only conditions whose operators are all listed, and a value picker needs `$eq`.

| #   | Rule                                                                                                                                                                                                                                                             |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Built-in filter UIs offer only `null` / `notNull` on it** (column menu, config dialog, filter dialog, filter bar). ≤ 0.1.138: hidden from filtering.                                                                                                           |
| 2   | **Gate custom filter UIs on `isColumnFilterable(column)`, list ops with `columnFilterConditions(column)`** — never on `column.filterable` (value comparison only) or `getFilterableColumns` from `@atscript/ui`.                                                 |
| 3   | **Non-nullable existence-only column → `[]`** (never empty, nothing to offer). `filterOps: ["$geoWithin"]` alone → `[]` (no UI condition).                                                                                                                       |
| 4   | **Use the column-level helpers:** `parseColumnFilterInput(text, col)`, `columnDefaultCondition(col)` — keep typed input and the default inside what the column offers. The type-level `parseFilterInput` / `defaultCondition` don't know existence-only columns. |

### Value coercion in inline input

`parseFilterInput(text, columnType, nullable?)` (and `parseColumnFilterInput(text, column)`) validates the typed value against the column and returns `undefined` (nothing is sent) when it is not one: `number` columns get numbers, `integer` rejects fractions, `decimal` keeps the typed text as a **string**, `long` (0.1.205+; a text input) takes integer text within the 64-bit range only and keeps it as canonical **string** text — the query sends it as text, never a JS number, `boolean` takes `true` / `false` (case-insensitive) as real booleans, and on a column with `options` an option's exact label or key (case-insensitive) is its typed value (`Active` → `eq true`, since 0.1.165), date / date-time columns take the temporal grammar (default operator `eq`). Values from URLs, presets and dropdowns are typed the same way at query time — see "Typed values" in [tables/filtering](https://ui.atscript.dev/tables/filtering#typed-values-everywhere).

## AsFilters component

Renders one `<AsFilterField>` per visible filter path.

| Prop           | Type                  | Notes                                                                                                                                        |
| -------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `filterFields` | `string[]`            | Override the visible list; defaults to `state.filterFields.value`.                                                                           |
| `maxVisible`   | `number`              | 0.1.133+. How many fields render inline; the rest overflow. Omitted → all inline (unchanged behaviour).                                      |
| `overflow`     | `'popover' \| 'none'` | 0.1.133+. Default `'popover'` when `maxVisible` is set. `'none'` drops the extra fields entirely.                                            |
| `residual`     | `boolean`             | 0.1.140+. Default `true`: one "Custom filter" chip per `state.residualFilters` entry after the fields — always inline, never in the popover. |

All `$attrs` pass through to each `<AsFilterField>` — including the ones inside the overflow popover.

### Overflow (0.1.133+)

`<AsFilters :max-visible="3" />` renders 3 fields inline plus a **More filters**
trigger (`as-filters-overflow-trigger`, a plain `<button>` with
`aria-label="More filters"`) that opens a Reka `Popover` holding the rest
(`as-filters-overflow`). The trigger badges the count of ACTIVE overflow filters
(`as-filters-overflow-badge`) so a filter narrowing the result set from
off-screen stays discoverable.

| Rule                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The cap is COUNT-based and deterministic — `<AsFilters>` never measures the toolbar. Width-driven responsiveness belongs to the host (feed a smaller `maxVisible` / `filterFields`).                              |
| `<AsFilters>` is a MULTI-ROOT fragment: no wrapper element, no `as-filters` class, no layout of its own. The fields and the trigger are direct children of the host's toolbar row, which is what the host styles. |
| `overflow: 'none'` does NOT clear anything: a filter applied to a dropped field still rides `state.filters` into the query. Only pick it when your app surfaces those fields elsewhere.                           |
| The popover renders the same resolved `controls.filterField` component as the inline row.                                                                                                                         |

Popover control (0.1.142+):

| API                                                        | Use                                                                                                                                      |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `v-model:overflow-open`                                    | Drive / observe the open state. Unbound → uncontrolled.                                                                                  |
| `@overflow-open-auto-focus` / `@overflow-close-auto-focus` | Forwarded popover focus events (`Event`); `preventDefault()` keeps focus where it is / stops the return to the trigger. Fired once each. |
| `#overflow-trigger="{ activeCount, open }"`                | Own trigger. Render ONE focusable element (button, or component forwarding attrs) — the popover merges ARIA + click onto it.             |
| `#overflow="{ columns, close }"`                           | Own popover body; `columns` = overflowed `ColumnDef[]`.                                                                                  |

| Rule                                                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F4 in an overflowed field does NOT close the popover (focus returns to the same input after the dialog). A host with its own non-reka filter dialog closes it: `watch(() => state.filterDialogColumn.value, (c) => c && (open.value = false))`. |

Use a separate `<AsFilters>` block in the toolbar to render the chip strip; the "Add filter" affordance is up to the consumer (or use the Filters tab inside `<AsConfigDialog>` — see [state-persistence.md](state-persistence.md)).

## AsFilterField component

Renders the inline filter UI for one column: input + condition selector + delete button. Reads its conditions from `state.filters[column.path]` and writes via `state.setFieldFilter`.

Props (the only required one is `column`):

| Prop     | Type        |
| -------- | ----------- |
| `column` | `ColumnDef` |

Internally delegates value entry to `controls.filterInput` (`AsFilterInput` by default). Override `controls.filterField` to replace the entire shell, or `controls.filterInput` to change just the value editor.

## AsFilterDialog component

Per-column condition builder. Opens when `state.filterDialogColumn.value !== null`; close via `state.closeFilterDialog()`.

Open programmatically:

```typescript
state.openFilterDialog(column);
```

Or from the column-header menu via `<AsColumnMenu>` ("Filter…" item — `columnMenu.filters: true` on `<AsTable>` / `<AsWindowTable>`).

Dialog UI lets the user:

- pick `FilterConditionType` per condition row
- enter the value(s) (one or two for `bw`)
- add/remove condition rows (multiple rows produce the per-field OR/AND fold above)
- apply or cancel

On apply, calls `state.setFieldFilter(column.path, conditions)` once. Cancel does nothing — no in-place edits.

Override via `controls.filterDialog`. The dialog edits `useTableFilter(column, state)` (0.1.208+) — build a replacement on it: `column` a getter (`() => state.filterDialogColumn.value`) — the draft re-seeds itself when the column changes (`reset()` only discards edits); `picked` (the value picker's `eq`s, while `pickerMode`; a picker declined meanwhile moves them into `conditions`) and `conditions` (never empty: a blank default row); `addCondition` / `removeCondition` / `updateCondition` / `applyShortcut(shortcuts[i])` (date / date-time only, worded in the table's texts); `clear()` empties the draft; `apply()` writes it to the current column (nothing filled → filter removed). Chips: `useConditionFormat(state, { draft: true })`.

## AsFilterValueHelp

A Tier-3 internal helper. Renders a typeahead / mini-table inside the filter UI for enum columns (`column.options`), FK / `@ui.valueHelp` columns, or distinct values. Resolves enum members or queries the referenced table via `createStaticTableState` (in-memory dataset) for enum, or via the normal table client for a dictionary.

Not directly imported by consumers — `<AsFilterDialog>` / `<AsFilterInput>` mount it automatically when the column type is `enum` or `ref`.

**Picker sources, in order** (`ColumnDef.valueHelpInfo` / `options`): a `@ui.valueHelp` binding, an FK, a literal union, distinct values. Annotation specs: [atscript-ui annotations](../../atscript-ui/references/annotations.md#uivaluehelp-uivaluehelpdistinct-uiliterallabel).

**A custom filter (0.1.208+)** reads the same machinery from `useTableContext().state.valuePickers` — never re-derives it:

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1  | Which picker: `mode(column)` → `"dictionary"` / `"options"` / `"distinct"` / `undefined` (typed conditions only) — `valuePickerMode` (`@atscript/ui`) with the table's declined dictionaries; `undefined` on a column without `$eq` (existence-only). It reads `boundColumn(column)`.                                                                                                                                              |
| P2  | Dictionary: `useValueHelpTable(info, opts)` — `await open()` then `state.query()` (a dropdown: `search(text)`, latest wins); a 4xx declines the picker in that table (`decline(info, err)`, `mode` turns to the next source) until the table reloads. Mount the picker per `mode` (key on it).                                                                                                                                     |
| P3  | Distinct: a dropdown uses `useDistinctPicker(column, { limit? })` (`search(text)` latest wins → `results` / `more` / `querying` / `queryError`; search on every open) over `distinctPager(column)` — one pager per column per table, in its `forceFilters`; the first page is shared with the stock dialog (30 s, re-read after `invalidateValueHelpCache`). Core: `createDistinctPager(column, { scope, texts, clientFactory })`. |
| P4  | Options: `boundColumn(column).options` (`optionValue(opt)` = the typed value); read/write picks with `pickedValues` / `pickedConditions`.                                                                                                                                                                                                                                                                                          |
| P5  | Edit a column's whole filter (picked + typed conditions, temporal shortcuts) with `useTableFilter(column, state)` — the stock dialog's model (see [AsFilterDialog component](#asfilterdialog-component)).                                                                                                                                                                                                                          |

- **Dictionary scope (since 0.1.148).** `valueHelpInfo.filter` is applied as `forceFilters` to every picker query (dialog and inline), `valueHelpInfo.pinned` fields (those the filter pins with `=`) lose their column and filter input, and the committed field (`targetField`) is always fetched (`alwaysSelected`) — also a unique non-key field. `ValueHelpClient.search(resolved, { filter, valueField })` ANDs the scope into the search and matches `valueField` exactly. A dictionary that answers 4xx on `/meta` (unreadable) turns that table's column back into free text until the table reloads.
- **Since 0.1.190.** Host references of a binding (`ValueHelpInfo.hostFilter`) never apply in the filter bar (it reads `info.filter`, literal-only). `alwaysSelected` of the dialog and inline picker is `valueHelpSelect(resolved, info, "filter")` (committed field + dict view + `columns` + fill targets). `info.columns` (`@ui.valueHelp.column`) sets the dialog's columns exactly, in order (pinned not hidden then); since 0.1.207 the inline dropdown too — both through `valueHelpColumns(resolved, info, available)` (else the dict view minus pinned) — and the dropdown fetches only the columns it shows. Since 0.1.207 the rows of both picker tables fill the texts cache (`valueHelpSource(info).pages`), so a picked code shows its text without a lookup; both tables are set up by ONE composable, public since 0.1.208: `useValueHelpTable(info, { scope?, clientFactory?, limit?, provideContext?, selectionPersistence?, selectedRows? })` (`clientFactory` defaults to the table around's; source + inner `useTable` + `resolve()` with 4xx decline on the table around + `open()` = resolve, wait for the def, clamp columns — then `state.query()`); each component keeps its trigger (dropdown open vs mount). A column with `@ui.type 'select'` and a binding (no options) becomes a literal-options checklist once `state.valuePickers.boundColumn(column)` loads ≤ 200 values (first read starts the load) (`AsFilterField` and the filter dialog remount the picker with a column copy carrying `options` and no `valueHelpInfo`); more, or a failed read, keeps the dictionary picker (options listed with `valueHelpDropdown`; `listsDictionary(column)` decides, 0.1.207+). Only the picker works with the column copy (`AsFilterFieldBody`'s `pickerColumn`): its chips and the filter dialog it opens keep the column itself and word values as the cells do (`Berlin (BER)`), NOT with the checklist option text (`Berlin — Capital`) (0.1.207+).
- **Distinct values.** `ColumnDef.distinct = { url, field }`: `createTableDef` sets it only when `fields[path]` is `filterable && groupable`, the column has `@ui.valueHelp.distinct`, and no other help. The picker reads the column's values from the table's own controller via `$groupBy` (null group dropped; text = case-insensitive prefix, numbers exact). The table's `forceFilters` narrow the values like they narrow the rows (and a changed scope re-asks). A sortable column is ordered and pages on scroll in the dialog; a non-sortable one is not paged (first 100 values, search narrows). Inline dropdown: first 10 + "See All". A 4xx shows as an error in the picker; it is not remembered.
- **Code labels in chips (since 0.1.207).** `useConditionFormat(state, { draft? })` (public since 0.1.208) passes `state.textOptions.value` (the cells' options: locale, zone, `t`, `valueText`) to `formatColumnCondition` / `formatColumnValue` (`FormatColumnConditionOptions.valueText`, the same `(column, value)` hook as `CellTextOptions.valueText`); the date pills of `AsFilterInput` read the same options. The filter dialog's DRAFT chips (`draft: true`) swap in `state.valueText(c, v, { peek: true })`: only known texts (picker rows, codes the table shows), never a lookup per keystroke; applied chips (filter bar) read normally. These show the values of `eq` / `ne` chips (field chips, dialog chips) and of residual chips via `displayValue` — option label, `Yes`/`No`, else code + text — same text and arrangement as the cells; the condition / query keeps the code. A `@ui.valueLabel` column has no row in a chip: its chips show the dictionary label if the binding declares one, else the code. The inline dropdown and the filter dialog list the dictionary by the binding's label (`resolveValueHelp(url, { info })` → `labelField`).
- **Union labels (since 0.1.148).** `@ui.literalLabel` fills `column.options[].label`; the default cell, dropdown, dialog, eq / ne chips and export show the label while the wire value stays the literal. A custom cell reads the label with `optionLabel(column, value)` from `@atscript/ui`; a prop label for a literal wins over the referenced type's.
- **Boolean labels (since 0.1.165).** A `boolean` column gets `options` `true` / `false` labelled by `@ui.literalLabel 'true' | 'false', '…'` or `DEFAULT_BOOLEAN_LABELS` (`Yes` / `No`): cells, chips, export, the inline picker and dialog, and the condition editor's select show the labels (the cell no longer shows a check mark; export writes the label). `T | null` columns are `nullable` (offer is empty / not empty); `'a' | 'b' | null` unions keep their options. `parseColumnFilterInput` maps an option's exact label or key (exact first, then case-insensitive) to `eq` / `ne` of its typed value (`Active` → `eq true`) on any column with `options`. In the filter bar picker, Enter commits the highlighted row; text no row shows (`!=Active`, `<empty>`, raw `true`) goes through `parseColumnFilterInput`. A boolean column's default width fits its labels.
- **Upgrading to 0.1.148:** all additive and gated by server support (`groupable` needs `@atscript/moost-db` 0.1.148). A custom picker that builds its own query passes `info.filter` and selects `info.targetField`; `ValueHelpClient.search` matches `valueField ?? primaryKeys[0]`.

## Date shortcuts

> **Deprecated (0.1.148).** `dateShortcuts()` produces absolute dates; use `temporalShortcuts()` ([above](#date-and-time-filters-since-01148)), whose conditions carry relative tokens. It stays exported unchanged and will be removed in a future breaking release.

```typescript
import { dateShortcuts } from "@atscript/ui-table";

dateShortcuts(); // → DateShortcut[]
// [
//   { label: "Last 7 Days",  dates: [iso, iso] },
//   { label: "Last 30 Days", dates: [iso, iso] },
//   { label: "Month to Date", dates: [iso, iso] },
//   { label: "Last 90 Days", dates: [iso, iso] },
//   { label: "Last 6 Months", dates: [iso, iso] },
//   { label: "Last 12 Months", dates: [iso, iso] },
//   { label: "Year to Date", dates: [iso, iso] },
// ]
```

Each shortcut maps to a `bw` condition: `{ type: "bw", value: [start, end] }`. Wire from a custom date filter dropdown by calling `state.setFieldFilter(path, [{ type: "bw", value: shortcut.dates }])`.

Optional `now` parameter for tests:

```typescript
dateShortcuts(new Date("2025-06-15"));
```

## Recipes

### Set an initial filter programmatically

```typescript
state.setFieldFilter("status", [{ type: "eq", value: ["active"] }]);
// Watcher reacts; query refires after 500ms debounce.
```

### Set an initial filter through the URL bridge

```typescript
state.applyUrlQuery("status=active"); // overlays the boot baseline (preset/draft/props)
state.applyUrlQuery("status=active&$snapshot"); // exactly this — clears the rest (0.1.139+)
// Or use useTableUrlQuery — see state-persistence.md.
```

### Read current applied filters

```typescript
const f = state.filters.value; // FieldFilters
const count = filledFilterCount(f); // from @atscript/ui-table
```

### Force a filter the user can't remove

Use `<AsTableRoot :force-filters>`:

```vue
<AsTableRoot url="/api/db/tables/orders" :force-filters="{ tenantId: currentTenantId }" />
```

`forceFilters` is a Uniquery `FilterExpr` — see atscript-db skill. AND'd at the top level with user filters; not visible in `state.filters`; not echoed in the URL bridge. **Live since 0.1.148**: bind it to a computed (e.g. from a route key) and a change re-queries the mounted table on page 1, keeping the user's filters, search, sorters and columns — structural compare, no `:key` remount; add `:block-query` to hold the first fetch until the scope is known. See [query.md](query.md#force-filters-and-sorters).

### Replace the filter chip strip

Render your own list, write to `state.filters` directly:

```vue
<button v-for="path in customChipPaths" :key="path" @click="state.removeFieldFilter(path)">
  {{ filterTokenLabel(path, state.filters.value[path] ?? []) }}
</button>
```

`filterTokenLabel(path, conditions, columnLabel?)` from `@atscript/ui-table` returns a one-line summary.

### Clear all applied filters

```typescript
state.resetFilters(); // state.filters = {}, state.residualFilters = []
```

This does NOT clear `filterFields` (display) — visible inputs stay. To clear both:

```typescript
state.resetFilters();
state.filterFields.value = [];
```
