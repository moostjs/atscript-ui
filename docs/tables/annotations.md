---
outline: deep
---

# Annotations Reference

Every visual, behavioural and capability decision the table makes is
driven by an annotation on the underlying `.as` type. This page is the
authoritative list of what each one does, where to put it, and which
component reads it.

Annotations cluster into five namespaces:

- **`@ui.table.*`** — static, table-only.
- **`@ui.table.fn.*`** — dynamic (runtime JS expressions) — requires
  `@atscript/ui-fns`.
- **`@ui.dict.*`** — value-help / dictionary display + capabilities.
  Read both by the table (FK target columns) and by the value-help
  picker UI.
- **`@ui.valueHelp`**, **`@ui.valueHelp.distinct`**, **`@ui.literalLabel`**,
  **`@ui.valueLabel`** — value-help without a foreign key, distinct-values
  picker, union labels, a code shown with its text
  (see [below](#ui-valuehelp-ui-valuehelp-distinct-ui-literallabel)).
- **`@ui.type`** — cross-cutting renderer override (applies wherever
  there's no surface-specific override).
- **`@ui.nav.*`** — model-level navigation metadata, read by
  `buildModelRoutes` when generating app navigation from models.
- **`@meta.*`** / **`@expect.*`** — generic atscript metadata read by
  the table (labels, IDs, max length, nullability).
- **`@db.*`** — DB-layer annotations read indirectly via the moost-db
  `/meta` response (relations, search indexes, currency/units) or
  directly off the type (FK info, JSON, precision).

## `@ui.table.*` — static column annotations

| Annotation                       | Arg(s)                     | Where                       | Controls                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------------------------- | -------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ui.table.type "type"`          | built-in renderer id       | `prop`, `type`              | Flips the built-in cell renderer. Built-in ids: `text`, `number`, `boolean`, `date`, `datetime`, `relative`, `array`, `object`, `union`, `enum`, `ref`. Reserved for built-ins — for custom cells use `@ui.table.component`. Wins over `@ui.type`.                                                                                                                                                                                                                                      |
| `@ui.table.component "name"`     | component name             | `prop`, `type`, `interface` | Named component override for custom cells — looked up in the `components` map passed to `<AsTableRoot>`. The dedicated mechanism for hand-rolled renderers. Wins over `@ui.table.type` when both resolve.                                                                                                                                                                                                                                                                               |
| `@ui.table.selectWith "field"`   | sibling leaf field path    | `prop`, `type`              | Extra sibling leaf field a custom cell needs, fetched into `$select` whenever this column is visible. Never a column itself. Repeatable; see [Custom Cells](/tables/custom-cells).                                                                                                                                                                                                                                                                                                      |
| `@ui.table.width "240px"`        | CSS width string           | `prop`, `type`              | Default column width. Double-clicking the resize handle auto-fits to content; the column menu's _Reset width_ entry restores this value.                                                                                                                                                                                                                                                                                                                                                |
| `@ui.table.fill`                 | —                          | `prop`                      | The column takes the spare width of a table wider than its columns, in place of the empty filler column; its width is its minimum. The first visible one in display order wins. See [Filling a wide table](#filling-a-wide-table).                                                                                                                                                                                                                                                      |
| `@ui.table.exclude`              | —                          | `prop`, `type`              | Completely removes the field from the table: it never becomes a column, is not displayable/filterable/sortable, and does not appear in the config dialog (users cannot add it). The field stays in the type — readable/writable in forms — and remains a valid `@ui.table.selectWith` target, so its data can still ride in the row payload to feed a custom cell. Trade-off: the field can never be shown as its own column. Default column visibility is controlled by table presets. |
| `@ui.table.order N`              | `number`                   | `prop`, `type`              | Initial column ordering. Lower values appear first. The user can change the order; a preset keeps it.                                                                                                                                                                                                                                                                                                                                                                                   |
| `@ui.table.attr "name", "value"` | name, value                | `prop`, `type`              | Custom attribute or component prop applied to the rendered `<td>`. Repeatable.                                                                                                                                                                                                                                                                                                                                                                                                          |
| `@ui.table.classes "names"`      | space-separated class list | `prop`, `type`, `interface` | CSS classes appended to every `<td>` in this column. Repeatable. Use `as-*` shortcuts or vunor primitives — see [Customization](/tables/customization).                                                                                                                                                                                                                                                                                                                                 |
| `@ui.table.styles "css"`         | inline CSS                 | `prop`, `type`, `interface` | Inline styles appended to the rendered `<td>`. Repeatable.                                                                                                                                                                                                                                                                                                                                                                                                                              |

```atscript
@ui.table.width "12em"
@ui.table.order 1
@ui.table.classes "font-mono"
sku: string

@ui.table.component 'identity'
@ui.table.selectWith 'firstName'
@ui.table.selectWith 'lastName'
username: string
```

Without `@ui.table.width`, a column's default width follows its type (`@expect.maxLength` for text, the longest option label for booleans and enums, an amount of seven digits for a number with a currency) and is never narrower than its header label needs, up to 320px. A column relabelled through `columns` of `<AsTable>` measures the label it is shown with, and a `width` set there is its default.

### Filling a wide table

A table wider than its columns shows the spare width as an
empty column after the last one. Mark one column `@ui.table.fill` to give it
that width instead:

```atscript
@ui.table.fill
@ui.table.width "28ch"
description: string
```

- The fill column's own width (`@ui.table.width`, or the default) is its
  minimum. Every other column keeps its width.
- The table is never narrower than the sum of its column widths: in a narrow
  container (a side sheet, a phone) it scrolls sideways instead of squeezing
  the columns.
- Resizing another column moves it by exactly the drag. Dragging the fill
  column wider raises its minimum; dragging it narrower changes nothing while
  it has spare width, and below its minimum it lowers the minimum. _Reset
  width_ returns it to the default.
- Every column's width must be a CSS length (`240px`, `12em`, `28ch`), not a
  keyword such as `auto` or `fit-content` or a bare `0` — with one of those
  the table is not kept at least as wide as its columns.
- When several visible columns carry it, the first one in display order
  fills; hide or move it and the next takes over. With none visible, the
  filler column is back.
- It stays with the interface that declares it: a field referring to the prop
  from another interface (`description: Ticket.description`) does not fill
  that interface's table.

`<AsTable>` and `<AsWindowTable>` both honour it, with or without a header.

## `@ui.table.fn.*` — dynamic column annotations

These require `@atscript/ui-fns` (installed alongside `@atscript/ui`).
The argument is a JavaScript function, called for every rendered cell as
`(row, ctx, t)`: `row` is the row's data, `ctx` the table state
(`searchTerm`, `filters`, `sorters`, `rowIndex`), `t(text, params?)` a text in
the app's language (see [Texts in the user's language](/forms/dynamic-fields#texts-in-the-users-language)).
Use sparingly — this opts into `new Function()`.

| Annotation                       | Arg(s)            | Controls                                                                        |
| -------------------------------- | ----------------- | ------------------------------------------------------------------------------- |
| `@ui.table.fn.attr "name", "fn"` | name, JS function | Per-row attribute/prop on the `<td>`. Repeatable; each evaluated for every row. |
| `@ui.table.fn.classes "fn"`      | JS function       | Per-row class list on the `<td>`.                                               |
| `@ui.table.fn.styles "fn"`       | JS function       | Per-row inline style on the `<td>`.                                             |

```atscript
@ui.table.fn.classes "(row) => row.inStock ? 'text-success' : 'text-error'"
@ui.table.fn.attr 'title', "(row, ctx, t) => row.inStock ? t('In stock') : t('Sold out')"
inStock: boolean
```

A column with a `@ui.table.attr` or `@ui.table.fn.attr` of its own does not get those of its
type: repeat the ones it needs. Only `@ui.table.classes` and `@ui.table.styles` add up.

::: warning Dynamic expressions
`@ui.table.fn.*` expressions are JS evaluated at runtime — keep them
short, side-effect free, and never let untrusted content flow into the
`.as` source.
:::

## `@ui.dict.*` — value-help (FK target) annotations

When a table column is a foreign-key reference (`@db.rel.FK`) or a
`@ui.valueHelp` binding, and the referenced interface declares its label
with `@ui.dict.label`, the table shows the ID together with that label
(`Laptops (2)`) — read from the referenced table by key.
The referenced interface declares which fields play which role with the
`@ui.dict.*` family:

| Annotation            | Node                | Purpose                                                                                                           |
| --------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `@ui.dict.label`      | `prop`              | The label of every code bound to the dictionary, and the pickers' row text. Optional arrangement.                 |
| `@ui.dict.descr`      | `prop`              | Secondary description in the value-help picker.                                                                   |
| `@ui.dict.attr`       | `prop`              | Additional attribute column in table-mode value-help. Repeatable.                                                 |
| `@ui.dict.filterable` | `prop`              | Filterable in the picker UI (surfaced via `meta.fields[name].filterable`).                                        |
| `@ui.dict.sortable`   | `prop`              | Sortable in the picker UI.                                                                                        |
| `@ui.dict.searchable` | `prop`, `interface` | Participates in `$search` inside the value-help picker. On an interface, marks every `string` prop as searchable. |

```atscript
@db.table 'categories'
export interface Category {
    @meta.id
    @db.default.increment
    id: number

    @ui.dict.label
    name: string

    @ui.dict.descr
    description?: string
}
```

When the parent table references `Category`, its `categoryId` column
renders the category's `name` with the ID (`Laptops (2)`; `@ui.dict.label
'text'` shows the name alone), its filter chips show it too while the filter
stays on the ID, and the filter dialog's value-help typeahead searches
against `name` / `description`. Loading, fallbacks and the binding's own
`@ui.valueHelp.label`:
[A code with its text](/forms/references#a-code-with-its-text-ui-dict-label).

::: tip Read server-side
`@ui.dict.filterable` / `@ui.dict.sortable` / `@ui.dict.searchable` are
parsed by moost-db's `AsValueHelpController` and emitted into the
`/meta` response. No additional client wiring is needed.
:::

## `@ui.valueHelp`, `@ui.valueHelp.distinct`, `@ui.literalLabel`

Declared by the `@atscript/ui` plugin, so the compiler and the
editor check them. All three apply to `prop` and `type`.

- `@ui.valueHelp` — binds the field to a dictionary
  without a foreign key: [References](/forms/references#binding-without-a-foreign-key-ui-valuehelp).
  Host references in its filter (`country = Customer.country`) apply in forms
  only.
- `@ui.valueHelp.column` (`prop` only) — the columns of the binding's filter
  dialog and its inline filter dropdown, in order:
  [Dialog columns](/forms/references#dialog-columns-ui-valuehelp-column).
  `@ui.valueHelp.fill` applies in forms only.
- `@ui.valueHelp.label 'field', 'arrangement'?` (`prop` only) —
  the binding's label instead of the dictionary's `@ui.dict.label`:
  [Another field as the label](/forms/references#another-field-as-the-label-ui-valuehelp-label).
- `@ui.valueHelp.distinct` — offers the column's own stored values in the table
  filters: [Distinct values](/tables/filtering#distinct-values).
- `@ui.literalLabel` — labels one literal of a union, or one value of a
  boolean: [Union labels](/tables/filtering#union-labels),
  [Boolean labels](/tables/filtering#boolean-labels).
- `@ui.valueLabel 'field', 'arrangement'?` (`prop` only) — the
  column's value is a code shown with the text of a sibling field
  (`Berlin (BER)`; `'keyText'` `BER (Berlin)`, `'text'` `Berlin`) in cells and
  export, where it wins over a dictionary label. The text field is fetched with
  the column (it joins `selectWith`), so it may be `@ui.table.exclude`. Sorting
  and filtering stay on the code; filter chips (no row) show the dictionary's
  label, if any. Not next to `@ui.literalLabel`:
  [A code with its text](/forms/references#a-code-with-a-text-of-the-row-ui-valuelabel).

## `@ui.type` — shared renderer override

`@ui.type "name"` flips the renderer type wherever the surface-specific
override (`@ui.form.type` / `@ui.table.type`) is missing. The value
must be one of the **built-in** type ids the form/cell type maps know
how to dispatch — `@ui.type` and `@ui.{form,table}.type` are reserved
for built-in renderers.

```atscript
@ui.type 'textarea'
notes: string                  // form renders textarea; table cell stays text
```

For **custom** renderers shared between forms and tables (currency,
status badge, rating, …), use `@ui.form.component` on the form side
and `@ui.table.component` on the table side. Both annotations look up
in the `components` map of the form or the table.

## `@ui.nav.*` — model-level navigation

These sit on the **interface** (not on a prop) and describe how the
declaring model appears in navigation generated from model metadata by
[`buildModelRoutes`](/tables/model-routes). They don't change how the
table itself renders.

| Annotation             | Arg(s) | Where               | Controls                                                                                                                           |
| ---------------------- | ------ | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `@ui.nav.group 'name'` | string | `interface`, `type` | Nav section the model belongs to (`route.group`). Models sharing a value render under one section; grouping is the consumer's job. |
| `@ui.nav.order N`      | number | `interface`, `type` | Position in generated nav (`route.order`) — lower first; models without an order sort last in input order.                         |
| `@ui.nav.hidden`       | —      | `interface`, `type` | Opts the model out of generated nav (API-only models). The route is still returned with `hidden: true`; consumers filter.          |

```atscript
@db.table 'orders'
@ui.nav.group 'Sales'
@ui.nav.order 1
export interface OrdersTable {
    // ...
}
```

See [Model Routes & Nav](/tables/model-routes) for the full
manifest → routes → router pipeline and the path/label derivation
contract.

## `@meta.*` and `@expect.*` — read by the table

These come from atscript core; the table reads a small subset.

| Annotation                        | Effect on the table                                                                                                       |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `@meta.id`                        | Marks the primary key. Surfaces in `tableDef.primaryKeys`; drives action POSTs, `__remove` and row addressing.            |
| `@meta.label "..."`               | Column header text. Falls back to a humanised path when absent.                                                           |
| `@meta.description "..."`         | Tooltip text on the header cell.                                                                                          |
| `@expect.maxLength N`             | Used to derive the default column width when `@ui.table.width` is absent. The longer the max, the wider the column.       |
| `optional` (atscript syntax `?:`) | Sets `ColumnDef.nullable = true`. The filter dialog's operator picker shows `null` / `notNull` only for nullable columns. |

```atscript
@meta.id
@db.default.increment
id: number

@meta.label 'Product Name'
@expect.maxLength 80
name: string

description?: string
```

See the [Annotations Reference](https://atscript.dev/packages/typescript/annotations-reference)
of Atscript for the full `@meta.*` / `@expect.*` reference.

## `@db.*` — read indirectly (and a couple directly)

Most `@db.*` annotations belong to the [atscript-db skill](https://db.atscript.dev),
but several flow back into the table either through the `/meta`
response or by direct introspection of the column's atscript type.

| Annotation                                                     | Read by                       | What it does for the table                                                                                                                                            |
| -------------------------------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@db.table 'name'`                                             | server (`/meta`)              | Makes the interface a DB table; required for moost-db to serve it.                                                                                                    |
| `@db.http.path '/...'`                                         | server                        | Mounts the moost-db controllers under a custom HTTP path — `<AsTableRoot url="..."`> points here.                                                                     |
| `@db.index.fulltext 'name'`                                    | server (`/meta`)              | Adds a full-text search index. `tableDef.searchable` becomes `true`; the search box drives `controls.$search`.                                                        |
| `@db.index.plain 'name'`                                       | server                        | Makes sorting and filtering by the column fast in a large table. Neither needs it; every plain column has both. `@db.index.unique` also refuses a second equal value. |
| `@db.table.sortable 'manual'`, `@db.table.filterable 'manual'` | server (`/meta`)              | Only the columns with `@db.column.sortable` / `@db.column.filterable` can be sorted / filtered. Without `'manual'` every plain column can.                            |
| `@db.rel.FK`                                                   | client (`extractValueHelp`)   | Marks a column as a foreign key. Cell type becomes `ref`; the filter dialog opens a value-help picker against the referenced table.                                   |
| `@db.json`                                                     | server                        | Stores the field as opaque JSON. Sub-paths are NOT auto-flattened into columns — the cell shows the JSON via `AsCellJson`.                                            |
| `@db.amount.currency 'EUR'`                                    | client (`extractMeasurement`) | Literal currency code; `AsCellNumber` formats with `Intl.NumberFormat` for that currency.                                                                             |
| `@db.amount.currency.ref 'fld'`                                | client                        | Sibling-field reference — currency comes from another column on the same row.                                                                                         |
| `@db.unit 'kg'`                                                | client                        | Literal unit-of-measure suffix on numeric cells.                                                                                                                      |
| `@db.unit.ref 'fld'`                                           | client                        | Sibling-field unit reference.                                                                                                                                         |
| `@db.column.precision p, s`                                    | client                        | Decimal precision/scale — `AsCellNumber` honours the second arg as fraction-digit count.                                                                              |

::: info Where to learn more

- The DB / table / column / index / relation annotations:
  [db.atscript.dev/api/tables](https://db.atscript.dev/api/tables) and
  [db.atscript.dev/relations](https://db.atscript.dev/relations).
- The `/meta` HTTP response shape:
  [db.atscript.dev/http/crud](https://db.atscript.dev/http/crud).
:::

## Putting it together

A realistic column annotated for the table:

```atscript
@db.table 'invoices'
export interface InvoicesTable {
    @meta.id
    @db.default.increment
    id: number

    @meta.label 'Invoice #'
    @ui.table.order 1
    @ui.table.width "8em"
    @db.index.unique 'invoice_no_idx'
    number: string

    @meta.label 'Customer'
    @ui.table.order 2
    @db.rel.FK
    customerId: Customer.id

    @meta.label 'Status'
    @ui.table.order 3
    @ui.table.fn.classes "(row) => row.status === 'paid' ? 'text-success' : ''"
    status: 'draft' | 'sent' | 'paid' | 'overdue'

    @meta.label 'Amount'
    @ui.table.order 4
    @db.column.precision 12, 2
    @db.amount.currency.ref 'currency'
    amount: decimal

    currency: 'USD' | 'EUR' | 'GBP'

    @meta.label 'Issued'
    @ui.table.type 'date'
    @db.default.now
    issuedAt: number
}
```

That single declaration drives:

- Column order (`@ui.table.order`), labels (`@meta.label`).
- A fixed-width `Invoice #` column (`@ui.table.width`).
- A FK lookup against `Customer` rendering the customer's
  `@ui.dict.label` (`@db.rel.FK`).
- A coloured status badge per row (`@ui.table.fn.classes`).
- A currency-formatted amount that reads the currency from a sibling
  cell (`@db.amount.currency.ref` + `@db.column.precision`).
- A date renderer for `issuedAt` (`@ui.table.type 'date'`).

## Next steps

- [Query Function](/tables/query-function) — how `/meta` and CRUD wire
  up, and how to bring your own data fetcher.
- [Filtering](/tables/filtering) — the filter model that consumes
  `filterable` / `nullable` / `options` / `valueHelpInfo`.
- [Cells](/tables/cells) — the default cell components and how to plug
  in your own.
