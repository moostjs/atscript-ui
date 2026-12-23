# References (FK)

A foreign-key field — a customer id on an order, a category id on a product —
renders as a **value-help picker**: a searchable combobox backed by the target
table's own metadata. atscript-ui resolves everything from two annotations on
the field plus a couple of dictionary hints on the target type.

## The annotations

The shape comes from `.as` schemas (see
[atscript-db relations](https://db.atscript.dev/relations)).

```atscript
import { CustomersTable } from './Customer'
import { ProductsTable } from './Product'

@db.table 'orders'
export interface OrdersTable {
    @meta.id
    @db.default.increment
    id: number

    @meta.label 'Customer'
    @db.rel.FK
    customerId: CustomersTable.id

    @meta.label 'Product'
    @db.rel.FK
    productId: ProductsTable.id

    @meta.label 'Quantity'
    quantity: number
}
```

- `@db.rel.FK` plus `CustomersTable.id` declares the foreign-key relationship.
- The target type (`CustomersTable`) carries `@db.http.path '/api/customers'`
  in its own definition so the form knows where to query.

When `<AsField>` resolves to a FK field it routes through the `ref` entry in
your types map — by default `AsRef`, a Reka-ui Combobox driven by a
[`ValueHelpClient`](/api/ui#valuehelpclient).

## Reference chains

A field does not have to point straight at the dictionary. A view field is
often declared against an intermediate table — `errorCode: Issue.errorCode`,
where `Issue.errorCode: ErrorCode.code` is the link that actually carries
`@db.rel.FK`:

```atscript
@db.view
export interface IssueView {
    /// No `@db.rel.FK` here — the FK lives one hop down, on `Issue.errorCode`.
    errorCode: Issue.errorCode
}
```

The UI follows such chains: `extractValueHelp(prop)` walks
`prop.ref` → the referenced field → its own `ref` until it finds a link that
carries `@db.rel.FK` **and** whose target declares `@db.http.path`, so the
picker targets the dictionary (`ErrorCode`) rather than losing its value help.
The walk is depth-bounded and cycle-safe; a chain that never reaches an FK link
simply yields no value help.

The server does the same on its side: `/meta` and `/meta/form/:name`
serialize such a view field with `ref` pointing at the **terminal** field and
`db.rel.FK: true` lifted onto the field. So a form built from a compiled `.as`
type and one built from `/meta` resolve to the same dictionary.

## How the picker resolves the target

`ValueHelpClient` is a thin wrapper around a `Client` from `@atscript/db-client`
that:

1. Fetches the target type's `@db.http.path` metadata once and caches it.
2. Queries the target with `$select` scoped to PK + label + (optional) descr —
   plus the committed field, the binding's [columns](#dialog-columns-ui-valuehelp-column)
   and [fill targets](#a-pick-fills-other-fields-ui-valuehelp-fill) (one
   select rule for every value-help read, `valueHelpSelect`).
3. On search, sends `$search` to a `@db.index.fulltext` target, or builds an
   `$or` regex filter for non-searchable targets, plus an exact-PK match —
   typed by the fields' kinds (regex only on text, date and whole-number
   fields, a `decimal` / `long` key matched by its text), and only on fields
   `/meta` marks `filterable` and whose `filterOps`, when listed, hold the
   operator (`$regex`; `$eq` for the key). A `/meta` that marks no field at all
   (a value-help controller without `@ui.dict.filterable`) limits nothing. With no
   field left, a typed text finds nothing.
4. Honours `$limit` (default 20).
5. Shares identical searches on the same client: pickers mounting together
   send one request, and a result is reused for 5 s. Tune with
   `setValueHelpCacheTtl(ms)`; after writing a dictionary outside
   `<AsTable>` actions, call `invalidateValueHelpCache()` so pickers refetch at
   once. See the [API reference](/api/ui#setvaluehelpcachettl-ms-invalidatevaluehelpcache-client).

The client is created lazily and shared by every ref field in the form — pass
`<AsForm>`'s [`clientFactory`](#authenticated-fetches-clientfactory) prop to build it your way.

## Binding without a foreign key: `@ui.valueHelp`

A foreign key is a real constraint, and it needs a unique target
column. A dictionary keyed by `(attribute, value)` has none, and a view field
cannot point its `@db.rel.FK` at a second table without changing its column
source. `@ui.valueHelp` binds a field to a dictionary for the picker alone:
**no constraint, no query semantics, presentation only.**

```atscript
import { AttributeValue } from './attribute-value'

@db.view 'ticket_overview'
@db.view.for Ticket
export interface TicketOverview {
    @ui.valueHelp AttributeValue, 'value', `attribute = 'color'`
    color: Ticket.color

    @ui.valueHelp AttributeValue, 'value', `attribute = 'size' and active = true`
    size?: Ticket.size

    @ui.valueHelp Country, 'code'
    countryCode: Ticket.countryCode
}
```

| Argument | Meaning                                                                                                               |
| -------- | --------------------------------------------------------------------------------------------------------------------- |
| target   | The dictionary interface (a `@db.alias` is refused). Served by a moost-db controller; the controller stamps its path. |
| `field`  | A top-level scalar field of the target. The picker stores this field's value, and it must have the host field's type. |
| `filter` | Optional static scope, field-to-literal comparisons of the target only. AND'd into **every** picker query.            |

- **It wins over `@db.rel.FK`** on the field or on its chain, and it travels
  through chain refs and `extends` (the field's own annotation wins, nearest
  first). A binding whose target arrives without a path (an interface that is neither a
  `@db.table` / `@db.view` nor declares `@db.http.path`) is ignored and the FK
  walk runs. A `@db.table` / `@db.view` target needs no literal `@db.http.path`:
  its controller stamps the path at runtime.
- **Pinned fields are hidden.** A field the filter pins with `=`
  (`attribute = 'color'`) is constant inside the picker, so in the default
  view the table pickers drop its column and filter input. Declared
  [columns](#dialog-columns-ui-valuehelp-column) are shown as declared.
- **A hidden field asks nothing.** The dictionary of a field with
  `@ui.form.hidden` (or `@ui.form.fn.hidden` answering `true`) is read once
  the field shows.
- **The committed value is `field`**, never the label or the key head. The
  picker also fetches it when it is a unique non-key field, and the exact-match
  search runs on it.
- The same binding drives the form picker, the table's filter dialog and inline
  filter field, and workflow forms (the server sends the target's path with the
  form schema).
- The compiler checks the binding — target kind (a warning when the target is
  neither a `@db.table` / `@db.view` nor has `@db.http.path`), field
  existence and type, the filter's scope, repeating values and a
  manual-filterable target whose filter fields lack `@db.column.filterable`
  (the last two are warnings) — and the editor completes the target, the field
  and the filter. On `@ui.literalLabel` it completes the union's literals (`'true'` /
  `'false'` on a boolean) for the value and jumps from the value to the literal
  it names.
- `@ui.valueHelp` on a navigation field (`@db.rel.from` / `.to` / `.via` /
  `.store`) is a compile error: bind the foreign-key field instead.

A custom picker that builds its own query passes `info.filter` and selects
`info.targetField` — see the [API reference](/api/ui#valuehelpinfo). In a form,
it passes `valueHelpScope(info, read).filter` instead, so the
[values of the form](#values-of-the-form-narrow-the-picker) apply too, and
`info` to `ValueHelpClient.search`, which then selects the columns and fill
targets as well.

## Values of the form narrow the picker

A condition `targetField = Host.field` in the binding's filter
names a field of the form: `Host` is the interface that declares the bound
field (in an `annotate Host { … }` block, the annotated interface). The picker
filters the dictionary by that field's current value.

```atscript
export interface Customer {
    country?: string

    @ui.valueHelp City, 'id', `country = Customer.country and active = true`
    city?: string
}
```

- **Empty leaves it out.** While `country` is empty (`undefined`, `null`, `""`)
  the condition is dropped and the picker lists every active city. The value is
  sent as the form holds it.
- **A change re-scopes.** An open picker searches again at once (also for
  unchanged search text); a closed one on its next open. A value already picked
  that the new scope excludes stays until it is changed.
- **By name, wherever the binding goes.** The reference reads the sibling named
  `country` in every form the binding reaches — the declaring interface, an
  `extends`, a chain reference (`city: Customer.city`), a view column. A form
  without that sibling gets the wider picker.
- **Next to the field.** A bound field of a
  [namespace](/forms/nested-objects#section-or-namespace) object
  (`shipping: Address`, rendered inline) reads its host value from its own
  sibling: `Address.country` is `shipping.country` there, not the form's
  `country`. Its fills land next to it too.
- **Forms only.** The table's filter bar shows the unscoped list: table
  filters never read host values. `ValueHelpInfo.filter` holds only the
  literal comparisons; the host references are in `ValueHelpInfo.hostFilter`.

The compiler accepts a host reference only as a **top-level `and` condition
`targetField = Host.field`** whose `field` is an existing scalar field of the
host (declared or inherited; not an object, an array, `@db.json` or a
navigation) of the same type as `targetField`, and not the bound field
itself. A host reference under `or` / `not`, with another operator, on the
left side, on a field of an inline structure, or in an `annotate … as` copy is
a compile error. The editor offers the host interface after the operator and
its fields after `Host.`, and go-to-definition and hover work on them. A
dictionary bound from its own interface (`manager` of `Employee` picking from
`Employee`) works: the right-hand side is the host.

A composite-key member a host reference pins (`country` of a city keyed by
`country` + `id`) is pinned only while the host field has a value: an empty
one lists the ids of every country. So the compiler keeps its "values may
repeat" warning unless a fill writes the host field back from the picked row
(`@ui.valueHelp.fill 'country', 'country'`), or the member is one of the
binding's [columns](#columns-tell-rows-apart) — and on a dropdown
(`@ui.form.type 'select'` or `'radio'`) in any case, since it commits a value,
not a row. While it has a value, the
scope lists it in `pinned` (`useAsValueHelp().scope`), so a custom picker can
hide it.

## A pick fills other fields: `@ui.valueHelp.fill`

`@ui.valueHelp.fill 'local', 'targetField'` writes the picked
row's `targetField` into the sibling field `local`. Repeat it per field.

```atscript
export interface Customer {
    country?: string

    @ui.valueHelp City, 'id', `country = Customer.country`
    @ui.valueHelp.fill 'cityName', 'name'
    @ui.valueHelp.fill 'country', 'country'
    city?: string

    cityName?: string
}
```

- Each write is an edit, as if the user had typed it: change tracking sees
  it, the field validates, and `<AsForm>` emits `change`. A value the field
  already holds is not written again.
- Fills apply to the field's **own** binding — its `@ui.valueHelp`, else its
  `@db.rel.FK` help; a fill in an `annotate` block that declares a binding takes
  the block's. Where the fill is written with no binding, the one a mutating
  `annotate` block gives the field counts as its own. A binding the field only
  gets through its type or a chain reference takes no fills (the names are
  siblings of the declaring interface), and fills are not passed through
  references. `extends` keeps them.
- A fill whose field the form does not have (a view without it, a field the
  served type leaves out), or holds as derived or a navigation, is skipped:
  no key is written. The compiler warns for the last two.
- A read-only field is written, and the compiler does not warn about it. This is
  the usual text next to a code: a `customerName` the server computes next to
  `customerId` shows the picked row's name. The user still cannot edit it. The
  form's patch sends it like any value the app sets, and a backend that computes
  the field ignores or drops it.
- A filled field that has fills of its own does not pick again: fills do not
  cascade.
- A field can be both a host value and a fill target (`country` above): an
  empty country lists every city, and a pick sets it.
- In the combobox and the picker dialog, the fills come from the row the user
  picked, also where the committed value repeats (a city keyed by `country` +
  `id`: two countries may have the same `id`). Picking another row with the
  value the field already holds is a pick too, and writes that row's fields.
  A dropdown lists values, not rows: a value several rows
  hold is committed without fills (see
  [A dropdown from a dictionary](#a-dropdown-from-a-dictionary)).

The compiler checks that `local` is a top-level scalar field of the host (not
the bound field), that `targetField` is a top-level scalar field of the
dictionary, and that their types match. An `annotate` entry that replaces the
field's own binding re-checks the fills and columns written with it against
the new dictionary. A fill or column of a field bound only by a block is
checked where it is written, against that block's dictionary, and reported
once. Fills are refused on a field of an inline structure and
in an `annotate … as` copy. The editor completes `local` with the host's
fields and `targetField` with the dictionary's. It looks the dictionary up by
name in the file the annotation is written in, while the compiler resolves it
where the binding is written: for a binding a block in another file gives,
import the dictionary in the annotation's file too to get completion.

A target the server computes — `@db.column.derived`, or a view's `@db.compute`
/ `@db.compute.host` field — is never written: the compiler
warns, and the form drops that fill. The compiler also warns when a mutating
`annotate` block gives the target one of these. A fill target
stays a value the form sends even when `/meta` marks it `readOnly` (a writable
view's join column, say; the server drops the key) — see
[`createFormDef`](/api/ui#createformdef-type-opts).

### Clearing filled fields

The picker's × (and the empty option of a [dropdown](#a-dropdown-from-a-dictionary))
also clears the fields this field's **last pick** filled — each only while it
still holds what that pick wrote, and never one the binding reads as a host
value. Clearing writes `null` on an edit form (built with `mode: "edit"`), so
a whole-record update clears those fields too, and `undefined` on a create
form. A field the user changed
since keeps its value; resets, loaded records and other fields' fills clear
nothing.

## Dialog columns: `@ui.valueHelp.column`

`@ui.valueHelp.column 'field'` (repeat per column) sets the
columns of the binding's picker tables — the table's filter dialog, its
inline filter dropdown and the form's
[picker dialog](#a-picker-dialog-asrefpicker) — to exactly these dictionary
fields, in this order, instead of the dictionary's key / label / description
view. The form's combobox and dropdown keep key, label and description; the combobox also shows the key members listed as columns
next to each key (see [Columns tell rows apart](#columns-tell-rows-apart)).
Like fills, columns belong to the field's binding (see
[A pick fills other fields](#a-pick-fills-other-fields-ui-valuehelp-fill));
unlike fills, they travel with the binding through references.

```atscript
@ui.valueHelp City, 'id'
@ui.valueHelp.column 'id'
@ui.valueHelp.column 'name'
@ui.valueHelp.column 'region'
city?: string
```

A column the served dictionary does not have (a field hidden from the
caller) is left out of the dialog.

### Columns tell rows apart

When the committed field is one member of a composite key,
the compiler warns that values may repeat in the picker unless the other
members are pinned. A member listed as a column of the binding counts too:
the picker shows it, so the user can tell the rows apart. The picker dialog
shows it as a column, and the combobox shows its value next to each row's
key (`7 · DE`, `7 · FR`). Columns that are no key members stay in the
dialog.

```atscript
export interface Order {
    @ui.valueHelp Warehouse, 'code'
    @ui.valueHelp.column 'country'
    @ui.valueHelp.column 'code'
    @ui.valueHelp.column 'name'
    warehouse?: string
}
```

Here `Warehouse` is keyed by `country` + `code`. Two countries may use the
same `code`, and the `country` column tells their rows apart. A pick commits from the row picked, and fills from it too. The
column makes the pick unambiguous, not the stored record: only the committed
field is stored, so when the record is loaded again the list marks no row —
unless a host reference pins the other member to a host field that holds it
(for instance one a fill writes back). A dropdown
(`@ui.form.type 'select'` or `'radio'`) shows no columns, so it keeps the
warning. Other ways to satisfy the rule are a literal pin in the filter and
a [host field a fill writes back](#values-of-the-form-narrow-the-picker).
The check reads the field as the runtime does: a column, a write-back fill or
a `@ui.form.type` / `@ui.type` that a mutating `annotate` block or the
field's type gives it counts, and a binding a later block replaces or resets
gets no warning.

## A dropdown from a dictionary

`@ui.form.type 'select'` (or `'radio'`, or `@ui.type`) on a
bound field with no options of its own lists the dictionary's values instead
of a search picker: one read in the binding's scope (host values included),
with the usual select. Each option shows the label (the key when it has none)
and the description; the stored value is the committed field. Use it for small
dictionaries.

```atscript
@ui.form.type 'select'
@ui.valueHelp AttributeValue, 'value', `attribute = 'color'`
@ui.valueHelp.fill 'colorLabel', 'label'
color?: string
```

- A choice goes through the same pick path as the picker, so fills apply.
- The dropdown starts with an empty option; choosing it empties the field as
  the picker's × does and clears what the last choice filled.
- A changed host value reads the list again.
- More than 200 values (`VALUE_HELP_OPTIONS_CAP`) is too many for a dropdown:
  the field falls back to the search picker (the `ref` entry of the types
  map), with one warning in development.
- A value the list does not hold stays and shows as it is stored.
- A value several rows hold (a dictionary keyed by more fields than the
  committed one) is committed without fills: an option is a value, not a row.
  What the previous choice filled is cleared as the × clears it, so no stale
  text stays next to the new value.
- A field with options of its own (a literal union, `@ui.form.options`) lists
  those, with its placeholder, not the dictionary.
- Read-only, it shows the value as a table cell does: the
  code with the dictionary's [label](#a-code-with-its-text-ui-dict-label),
  `Berlin (BER)` — the code alone without one — not the option text
  `Berlin — Capital`.

Without our components, [`listsDictionary`](/api/ui#valuehelpdropdown-rows-resolved-info-listsdictionary-holder)
tells whether a field lists its dictionary, and `valueHelpDropdown` lists the
options a read of it brings.

In the table's filter bar, a dictionary column with `@ui.type 'select'` picks
from a checklist of the dictionary's values instead of the dictionary table —
see [Value-help filters](/tables/filtering#value-help-filters).

For union labels see [Union labels](/tables/filtering#union-labels); for
distinct-value filters, [Distinct values](/tables/filtering#distinct-values).

::: vue

## A picker dialog: `AsRefPicker`

For a dictionary too large to browse in a list, register
`AsRefPicker` from `@atscript/vue-table` for the `ref` type. It is the
reference field plus a button after the input and a **See all** entry under
its list; both open `AsValueHelpDialog`, the dictionary as a table.

```ts
import { createDefaultTypes } from "@atscript/vue-form";
import { AsRefPicker } from "@atscript/vue-table";

const types = { ...createDefaultTypes(), ref: AsRefPicker };
```

- **The field's binding.** The dialog shows the binding's
  [columns](#dialog-columns-ui-valuehelp-column) as declared (else the
  dictionary's key, label and description, without a key member a host value
  pins while it has a value), in the field's scope — the filter with the
  form's [host values](#values-of-the-form-narrow-the-picker). Its query selects what every
  value-help read selects (the committed field, the columns, the fill
  targets). Search, filters, sorting and paging work as in any table.
- **One pick path.** Enter or a double-click picks a row: the dialog hands it
  to the field's `selectItem`, so the value is committed, the
  [fills](#a-pick-fills-other-fields-ui-valuehelp-fill) are written from that
  row and the field validates — as for a pick from the list. The dialog
  closes.
- **See all** carries the typed text into the dialog's search. It shows
  however many rows match (no count is asked for). Limitation: a dictionary
  without full-text search has no search box in the dialog, so the text is
  not carried; its filters are.
- A disabled or read-only field shows neither the button nor the entry.

The dialog is a component of its own: a custom picker opens it with the
field's `selectItem`, `scope` and client factory, which `AsRef`'s `trailing`
slot (after the input) and `list-end` slot (under the list) hand over —
see the [vue-table API](/api/vue-table#asvaluehelpdialog).

:::

::: react

## A picker dialog: `AsRefPicker`

For a dictionary too large to browse in a list, use `AsRefPicker` of
`@atscript/react-table` for the `ref` type. It is the reference field plus a
button after the input and a **See all** entry under its list; both open
`AsValueHelpDialog`, the dictionary as a table.

```tsx
import { createDefaultTypes } from "@atscript/react-form";
import { AsRefPicker } from "@atscript/react-table";

export const types = { ...createDefaultTypes(), ref: AsRefPicker };
```

- **The field's binding.** The dialog shows the binding's
  [columns](#dialog-columns-ui-valuehelp-column) as declared, else the
  dictionary's key, label and description, narrowed by the form's
  [host values](#values-of-the-form-narrow-the-picker). Search, filters,
  sorting and paging work as in any table.
- **A pick is a pick.** Enter or a double click picks a row: the value is
  committed, the [fills](#a-pick-fills-other-fields-ui-valuehelp-fill) are
  written from that row, the field validates, and the dialog closes.
- **See all** carries the typed text into the dialog's search. A dictionary
  without full-text search has no search box there, so the text is not
  carried; its filters are.
- A disabled or read-only field has neither the button nor the entry.

The code of the dialog is loaded when it is first opened. The dialog itself,
for a picker of your own: [`AsValueHelpDialog`](/api/react-table#asvaluehelpdialog).

## A picker of your own next to the list

`<AsRef>` has a place for another way to pick, such as a dialog with a table:
`renderTrailing` next to the input, `renderListEnd` below the rows of its list.
Both get what a picker needs: the typed text, the `scope` the search is narrowed
to, `selectItem` for the row, and `close` and `focus`.

```tsx
import { AsRef, createDefaultTypes, type AsComponentProps } from "@atscript/react-form";
import { useState } from "react";
import { CustomerDialog } from "./customer-dialog";

export function RefWithDialog(props: AsComponentProps) {
  const [open, setOpen] = useState(false);
  return (
    <AsRef
      {...props}
      renderTrailing={({ searchText, selectItem, focus }) => (
        <>
          <button type="button" disabled={props.disabled} onClick={() => setOpen(true)}>
            Browse
          </button>
          {open && (
            <CustomerDialog
              search={searchText}
              onPick={(row: Record<string, unknown>) => selectItem(row)}
              onClose={() => {
                setOpen(false);
                focus();
              }}
            />
          )}
        </>
      )}
    />
  );
}

export const types = { ...createDefaultTypes(), ref: RefWithDialog };
```

`selectItem(row)` does what a pick from the list does: it commits the value,
writes the [fills](#a-pick-fills-other-fields-ui-valuehelp-fill) from that row and
validates the field.

:::

## A code with its text: `@ui.dict.label`

A field bound to a dictionary — an FK (`@db.rel.FK`) or a
[`@ui.valueHelp`](#binding-without-a-foreign-key-ui-valuehelp) binding — shows
its code together with the text of the dictionary row, when the dictionary
declares its label with `@ui.dict.label`. Nothing is needed on the field and
nothing is stored next to it.

```atscript
@db.table 'categories'
export interface Category {
    @meta.id
    id: number

    @ui.dict.label
    name: string
}

@db.table 'products'
export interface Product {
    @meta.id
    id: number

    @db.rel.FK
    categoryId: Category.id      // shows `Laptops (2)`
}
```

| Arrangement (`@ui.dict.label 'keyText'`) | Shows         |
| ---------------------------------------- | ------------- |
| `'textKey'` (default)                    | `Laptops (2)` |
| `'keyText'`                              | `2 (Laptops)` |
| `'text'`                                 | `Laptops`     |

- **Where.** Table cells (number cells too), [export](/tables/export#cell-values),
  filter chips, read-only form fields, a read-only dropdown, and the reference
  field while it is not focused — focused, it shows the code, to search from.
  The pickers show the label as each row's text. A text is read only where it
  shows: an editable field never reads it, and the filter dialog's draft chips
  show only the texts already known — typing sends no lookup.
- **The dictionary's own table**: an action names each row
  it runs on by its key with the label, arranged as every other display
  arranges them — `Dune (3f2a9c1e-7b4d-4e2a-9f10-6c8b2d4e1a05)` under the
  default `textKey`, the full key — in its dialog's chips and a confirm's
  `$1`, when the row is loaded and its text is not empty (the key alone
  otherwise). For the label alone, declare `@ui.dict.label 'text'` on the
  label field. The table always fetches the label field, hidden column or
  not.
- **The value stays the code.** Sorting, filtering and search use the code;
  only the chip that shows a filter value reads the label.
- **Loading.** The texts are read from the dictionary's own controller by key,
  through the client the pickers use: one request per dictionary for the
  codes a page — or a scrolled range of rows — brings (`$filter` the key `$in`
  the codes, `$select` the key and the label field), cached for the session —
  the 10 000 most recently read texts per dictionary. Codes show first, their
  text when it arrives. A column with its own cell (`@ui.table.component`) is
  preloaded with each page once its cell has read a text, so a cell that
  never shows one costs no request. A picker's rows fill the same cache, so a
  pick shows its text at once. An export reads the texts of each page before
  it writes it.
- **In the binding's scope.** A `@ui.valueHelp` filter scopes the texts too:
  the lookup ANDs it in (`$filter` the scope and the key `$in` the codes), and
  each scope keeps its own texts. A code several rows hold with different
  texts shows alone — never one of them.
- **After a change.** A backend action or a delete in a table — or your
  `invalidateValueHelpCache()` after writing a dictionary — keeps the texts on
  screen and reads each code again once; the new text replaces the old one.
- **Only when declared.** Without a label — neither `@ui.dict.label` nor
  [`@ui.valueHelp.label`](#another-field-as-the-label-ui-valuehelp-label) —
  codes show alone: the dictionary's `/meta` is read (once per session) to
  find there is no label, and no lookup follows. A picker without a declared
  label still shows each row's first string field the caller can read (else
  its key).
- **Falls back to the code** — no error in the table or the form:
  - A code no row holds, or an empty text, shows the code alone.
  - A failed lookup (no access, no network) shows the code and asks again
    after a while (30 s).
  - A dictionary whose `/meta` cannot be read is not asked again until
    `resetMetaCache()` / `invalidateValueHelpCache()`: its codes show alone.
  - A dictionary label field the caller may not read (missing from the
    `/meta` `fields`, or write-only) is no label: its codes show alone.
  - A binding's `@ui.valueHelp.label` the caller cannot read counts as absent:
    the dictionary's `@ui.dict.label` applies.
- **Limitations.** These get no lookup — their codes show alone; their
  pickers still show the label:
  - a dictionary keyed by more than one field (`@meta.id` on two fields);
  - a binding whose filter refers to host values (`targetField = Host.field`,
    see [values of the form](#values-of-the-form-narrow-the-picker)) when its key
    is not the dictionary's single primary key — a code then names no one row
    a batched lookup could find.
- **Request size.** A lookup asks for at most 50 codes and bounds its answer
  with `$limit` — twice its codes, at most 100 rows — whatever the service's
  default page size. For a key that is not unique, an
  ambiguous code is told within that bound.
- A field's own [`@ui.valueLabel`](#a-code-with-a-text-of-the-row-ui-valuelabel)
  wins where its row is at hand (cells, export, form fields).

### Another field as the label: `@ui.valueHelp.label`

`@ui.valueHelp.label 'field', 'arrangement'?` names the dictionary field that
holds this binding's text, instead of the dictionary's `@ui.dict.label` — one
label per binding, so the binding's pickers show it as each row's text too. It
applies to an FK's binding as well. Without an arrangement, the dictionary's
applies (else `textKey`).

```atscript
@db.rel.FK
@ui.valueHelp.label 'fullName', 'text'
assigneeId?: User.id
```

The compiler checks that the field has a binding of its own (`@ui.valueHelp`
or `@db.rel.FK`, or one a mutating `annotate` block gives it)
and that the label is a string field of its dictionary; the editor completes
the dictionary's fields and jumps to them. Like
`@ui.valueHelp.column`, it is passed through references.

::: vue

Custom controls and custom tables read the same texts: a form's
`displayText` ([`props.displayText()`](/api/vue-form#tascomponentprops-v) in a
control, [`useAsData().displayText`](/api/vue-form#useaspath-useastypemap-useasdata)
elsewhere in a form — the `<AsForm>` slot's is the same), a table's
[`state.cellText` / `state.valueText`](/api/vue-table#value-texts), or, without
our components, [`displayValue`](/api/ui#displayvalue-holder-value-opts-codeof-value) with
[`valueHelpText`](/api/ui#value-help-texts).

:::

::: react

A component of your own reads the same texts:
[`useTracked(props.displayText)`](/forms/custom-components-react#a-value-as-text)
for its own field, `displayText(field, value)` of
[`useAsFieldScope()`](/api/react-form#useasfieldscope) for another one, and
[`useValueHelpTexts()`](/api/react-form#language-and-texts) outside of a form.

:::

## A code with a text of the row: `@ui.valueLabel`

`@ui.valueLabel 'field'` shows the field's value — a code —
together with its text, read from a string field of the same interface.

```atscript
export interface Office {
    @ui.valueHelp City, 'code'
    @ui.valueHelp.fill 'cityName', 'name'
    @ui.valueLabel 'cityName'
    city?: string

    cityName?: string
}
```

The arrangements are those of [`@ui.dict.label`](#a-code-with-its-text-ui-dict-label).

- **Where.** Table cells, [export](/tables/export#cell-values), read-only form
  fields, and the reference field while it is not focused — focused, it shows
  the code, to search from. An empty text shows the code alone.
- **Wins over a dictionary label** where the row is at hand. A filter chip has
  no row: it shows the dictionary's label, if the binding declares one, else
  the code.
- **The value stays the code.** Sorting and filtering use the code.
- **Keep the text current.** On a bound field, let the pick fill the text
  (`@ui.valueHelp.fill`): the compiler warns when no fill writes it, since the
  text would go stale after a pick. A `@meta.readonly` text, one the server
  computes, is filled too, so the label shows the picked text at once. A
  `@meta.readonly` field is never picked, so it gets no warning; the check
  also counts the `@meta.readonly` that a mutating `annotate` block gives the
  field. Wherever the `@ui.valueLabel` is written, the check reads the binding
  and the fills every mutating `annotate` block gives the field, as the
  runtime does: a block's fills replace the field's own and an earlier
  block's. A `@ui.valueLabel` written in a block on a field the interface
  inherits, or in an `annotate … as` copy, sees only the field's own fills
  and that block's.
- The text field is a sibling in the declaring interface, so the annotation is
  not passed through references.

The compiler checks that the text field exists, is a string and is not the
field itself, and refuses `@ui.valueLabel` next to `@ui.literalLabel`. The
editor completes the text field with the string fields of the interface
(inherited ones included) and jumps to it.

## Controlling display with `@ui.dict.*`

The target type's dictionary annotations decide what the picker shows for each
row.

```atscript
@db.table 'customers'
@db.http.path '/api/customers'
export interface CustomersTable {
    @meta.id
    id: number

    @ui.dict.label
    @db.index.fulltext 'customers_search'
    name: string

    @ui.dict.descr
    email: string

    @ui.dict.attr
    region: string

    @ui.dict.attr
    tier: 'gold' | 'silver' | 'bronze'
}
```

| Annotation            | Picker behaviour                                                |
| --------------------- | --------------------------------------------------------------- |
| `@ui.dict.label`      | Primary text shown for each row — and the label of every code   |
| `@ui.dict.descr`      | Secondary text under the label                                  |
| `@ui.dict.attr`       | Extra columns shown in the expanded mini-table view             |
| `@ui.dict.searchable` | Forces the picker to send `$search` even without fulltext index |
| `@ui.dict.filterable` | Field appears in the picker's filter dialog                     |
| `@ui.dict.sortable`   | Field appears in the picker's sort options                      |

Without `@ui.dict.label`, the picker shows each row's first readable string
field that is not a key (else the key), and codes bound to the dictionary show alone —
see [A code with its text](#a-code-with-its-text-ui-dict-label).

See [atscript-db queries](https://db.atscript.dev/api/queries) for the server
side of `$search`, `$select`, `$limit`, and `$or` filter syntax.

## Authenticated fetches: `clientFactory`

The default `clientFactory` builds a plain `Client(url)` — no auth headers. To
inject a session token (or any other transport concern) pass a `clientFactory`
prop to `<AsForm>` (or `<AsWfForm>`):

::: vue

```vue fragment
<script setup lang="ts">
import { AsForm, type ClientFactory } from "@atscript/vue-form";
import { Client } from "@atscript/db-client";

const clientFactory: ClientFactory = (url, options) =>
  new Client(url, {
    ...options,
    // Read before each request, so a renewed token goes out with the next one.
    headers: () => ({ Authorization: `Bearer ${getToken()}` }),
  });
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" :client-factory="clientFactory" />
</template>
```

For an app-wide default, call `setDefaultClientFactory` once at startup:

```typescript
import { setDefaultClientFactory } from "@atscript/vue-form";

setDefaultClientFactory(
  (url, options) =>
    new Client(url, {
      ...options,
      /* auth */
    }),
);
```

:::

::: react

```tsx
import { AsForm, createDefaultTypes, useAsFormDef, type ClientFactory } from "@atscript/react-form";
import { Client } from "@atscript/db-client";
import { getToken } from "./session";
import { Office } from "./office.as";

const types = createDefaultTypes();

// Outside of the component: the form reads it once.
const clientFactory: ClientFactory = (url, options) =>
  new Client(url, {
    ...options,
    // Read before each request, so a renewed token goes out with the next one.
    headers: () => ({ Authorization: `Bearer ${getToken()}` }),
  });

export function OfficeForm() {
  const { def, formData } = useAsFormDef(Office);
  return <AsForm def={def} formData={formData} types={types} clientFactory={clientFactory} />;
}
```

For an app-wide default, call `setDefaultClientFactory(clientFactory)` once,
before the first render.

:::

With a `fetch` of your own instead, hand on its second argument: it holds the
method, the body and the headers of the request, so without it a save or a delete
goes out as a plain `GET`:

```typescript
fetch: (input, init) => fetch(input, { ...init, credentials: "include" }),
```

Per-form `clientFactory` props override the default. Both fall back to the
built-in `new Client(url, options)` factory when unset. Spread the second
argument into the `Client` options: it carries the
library's `metaKey` / `metaStore` requests — see
[Client factory](/api/ui#client-factory).

## Picker UX

The default `AsRef` component is a combobox with:

- Inline text search (debounced; `$search` for fulltext targets, `$or` regex
  fallback for non-searchable ones).
- Keyboard-navigable list of results (`data-highlighted` / `data-state` for
  your styles).
- An open list marks the row of the stored value, or no row when the list does
  not have it. Enter then changes nothing: with the stored row marked it closes
  the list. The first result is marked once the user types, any other with the
  arrow keys or the pointer.
- Enter picks the highlighted result, and only one that belongs to the typed
  text. Pressed before the results are there, it searches at once and picks
  nothing: the user sees what was found, then picks. While the list is open
  Enter never submits the form; Escape closes the list.
- Display of the binding's label (`@ui.valueHelp.label`, else `@ui.dict.label`)
  plus a faint secondary `@ui.dict.descr` line.
- A clear button (×) that clears the field's value and the search text —
  shown while the field has a value or search text, never on a disabled or
  read-only field. Focus returns to the input. It also clears what the last
  pick [filled](#clearing-filled-fields).
- One pick path: a pick commits the value, writes the binding's fills and
  validates the field (`selectItem`) — with the row picked, never one looked
  up by its value. The field is marked touched at once and the form reports
  the change; it does not wait for blur. The list marks the row picked
  (`data-state="checked"`), not every row that holds its value.
- A read-only reference field opens no list.

::: vue

- Loading and empty-state slots, a `trailing` slot after the input and a
  `list-end` slot under the list (`AsRefPicker` fills them). The root
  (`as-ref-root`) is a flex row: the input, then what `trailing` adds.

:::

::: react

- `renderTrailing` and `renderListEnd` for
  [a picker of your own](#a-picker-of-your-own-next-to-the-list), and
  `popupContainer`, the element the list is put into. By default the list is in
  place, below the input.

:::

For deeper customisation (column layout, filters, mini-tables) swap the `ref`
entry in the types map — see [Customization](/forms/customization).

### In a new form

A scalar reference field the form renders as a picker — a scalar
`@db.rel.FK` field, a [reference chain](#reference-chains) to one, a
[`@ui.valueHelp` binding](#binding-without-a-foreign-key-ui-valuehelp) (also
as a [dropdown from a dictionary](#a-dropdown-from-a-dictionary), or through a
component of your own named with `@ui.form.component`) — starts
unset, whatever its key type and whether it is required: in a new form (what
a form starts with and what
[`reset()`](/forms/validation#what-reset-does) writes back), in its nested
objects, and in an object row added to an array. A `@meta.default` or
`@ui.form.fn.value` default still applies.

An unset required reference fails validation on submit, so the form is not
sent until a reference is picked. It fails as required, whatever
its key type — absent, or emptied by its × to `null`, or to `""` for a foreign
key (a `@db.rel.FK` field or a chain to one). A `@ui.valueHelp` binding on a
plain string column takes `""`, as the server does, so a row saved with `""`
stays editable. A foreign key whose own `@meta.default` is `''` takes `""` too:
`""` is then its "none", a value it may keep — an action input
that copies from nothing, say. Only a static `@meta.default ''` counts (a
`@ui.form.fn.value` that yields `''` does not), and `""` must still pass the
key's own rules (an `@expect.pattern` or `@expect.minLength` on the referenced
key rejects it, here as on the server). The error is "Must not be empty" (code
`REQUIRED`, so a translator words it like every validator message), or the
field's `@expect.message`. A `@meta.required` string key shows its
`@meta.required` message. A number key cannot carry `@meta.required`; word its
error with `@expect.message` — not `@expect.min 1`: an unpicked picker holds no
value, not `0`.

```atscript
@meta.label 'Customer'
@db.rel.FK
@expect.message 'Pick a customer'
customerId: CustomersTable.id
```

A reference with a `@db.default*` of its own — a `@db.rel.FK` field or a
`@ui.valueHelp` binding — is the exception on a create form: it is an
[optional field](/forms/validation#fields-the-database-fills) there, sent
without a value unless the user picks one, and the database fills it. The ×
leaves it unset again. On an edit form it stays required: the database fills
defaults only on insert.

These keep the value a plain field of their type gets (`0` for a number,
`""` for a string), and the form accepts it:

- an optional reference in the [technical mode](/forms/validation#optional-fields),
  switched on through its "Not set" placeholder;
- an array item or a tuple position that is a reference;
- a union-typed reference — a nullable `@db.rel.FK` (`Customer.id | null`),
  a `@ui.valueHelp` field typed `string | null`, a literal union with a
  binding: the form renders it as a union or a select, not as a picker;
- a reference whose `@ui.type` / `@ui.form.type` names anything other than
  `ref`, `select` or `radio` — another input (`'text'`, `'number'`) or a
  custom type name: a plain field for both rules. A component named with
  `@ui.form.component` keeps it a picker, whatever its type.

### Clearing a reference

The × empties the field as emptying an input does
([Emptied inputs](/forms/validation#emptied-inputs)):

- **Optional reference** — on an edit form (built with `mode: "edit"`) in the
  business mode, the default: `null`, so a whole-record update clears it too
  (`""` is no key, a string key included). On a create form, and in the
  [technical mode](/forms/validation#optional-fields): unset (`undefined`), so a
  create leaves it out. In the business mode the field keeps showing its empty
  picker and has no other ×. In the technical mode the input stays while focus
  is in it; once focus leaves, the field shows its "Not set" placeholder. It is
  the field's only unset × there: the label row shows one only while the target
  loads and when the field falls back to a plain input because its target cannot
  be reached. A disabled or read-only field shows no ×. With
  [change tracking](/forms/change-tracking), clearing a stored value is a change
  (the patch sends `null`), and clearing a value the stored row never had leaves
  the form clean.
- **Required reference** — `""` for a string key, `null` for any other key
  (a number id, say). Never its `@meta.default`: the field stays empty. It
  shows the [required error](#in-a-new-form) by the field's usual
  [validation timing](/forms/validation#when-does-validation-fire), and the
  form cannot be submitted until a reference is picked — `""` only on a
  foreign key without `@meta.default ''`: a `@ui.valueHelp` binding on a plain
  string column takes it.
  On an edit form this holds for a reference with a `@db.default*` too; on a
  create form such a reference is optional (above).

## Cross-references

- Server-side relation metadata — [db.atscript.dev/relations](https://db.atscript.dev/relations)
- Query controls (`$search`, `$select`, `$limit`, filters) —
  [db.atscript.dev/api/queries](https://db.atscript.dev/api/queries)
- Building the target's REST controller — [db.atscript.dev/moost-db](https://db.atscript.dev/moost-db)

## Next steps

- [Customization](/forms/customization) — swap `AsRef` for your own picker
- [Validation](/forms/validation) — error messages for required FKs
- [Locale & currency](/forms/locale) — formatting nearby decimal columns
