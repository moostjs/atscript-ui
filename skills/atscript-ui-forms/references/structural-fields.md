# Sections, lists, unions, tuples, related rows

The form needs no code for any of these. Own markup: [container-components.md](container-components.md).

```atscript
// src/order.as
export interface Address {
    @meta.label 'Street'
    @meta.required 'Enter the street'
    street: string

    @meta.label 'City'
    city: string
}

export interface OrderLine {
    @meta.label 'Product'
    @meta.required 'Which product?'
    @ui.form.grid.colSpan '8'
    product: string

    @meta.label 'Pieces'
    @meta.default '1'
    @ui.form.grid.colSpan '4'
    pieces: number.int
}

@meta.label 'Card'
export interface Card {
    @ui.form.hidden
    kind: 'card'

    @meta.label 'Name on the card'
    holder: string
}

@meta.label 'Invoice'
export interface Invoice {
    @ui.form.hidden
    kind: 'invoice'

    @meta.label 'VAT number'
    vat: string
}

export interface Order {
    @meta.label 'Ship to'
    shipTo: Address

    @meta.label 'Billing address'
    billTo?: Address

    @meta.label 'Lines'
    @ui.form.label.singular 'line'
    @expect.minLength 1, 'Add at least one line'
    @expect.maxLength 20, 'At most 20 lines'
    lines: OrderLine[]

    @meta.label 'Payment'
    payment: Card | Invoice
}
```

Paths have dots: `shipTo.street`, `lines.0.pieces`.

## Objects

- **A label makes the section.** `@meta.label`, `@meta.description`, `@ui.type` or any `@ui.form.*` on the field or above the type of the object, except `@ui.form.order` and `@ui.form.grid.*`. Without one the inner fields stand among the others, right for an object that only groups columns.
- `@ui.form.hidden` or `@meta.readonly` on the object holds for all fields in it.
- **Give an optional object a label**: it is an "Add …" button then, with a button to take it away. Without a label its fields stand there from the start; once something is typed, the user cannot leave the object out again.
- A type may contain itself: `children?: Category[]`. Make the inner one optional or a list.

## Open and closed sections

Objects start closed; required lists and tuples, rows, and what was just added start open. `defaultOpenSections` opens all. A refused submit and errors of the server open the sections around the error; a closed one shows the number of errors.

"Open all" from the page:

- Vue: `const sections = provideAsNestedSectionsStore()` in a component **above** `<AsForm>`; `sections.expandAll()`, `.collapseAll()`, `.allOpen()`, `.setOpen("shipTo", true)`, `.isOpen(path)`. With open sections at the start: `provideAsNestedSectionsStore({ defaultOpen: true })`.
- React: `const [store] = useState(() => createAsNestedSectionsStore())`, `<AsForm sections={store} …>`, and `useAsNestedSections(store)` with the same functions; `allOpen` is a value there.

Inside of the form, for links to the sections: Vue `useAsNestedSectionsStore()?.setOpen(path, true)` and `useAsDescendantErrorCounts()?.value.get(path)`, React `useAsNestedSections().setOpen` and `useAsDescendantErrorCounts().get(path)`: the number of errors at and below a path.

## Lists

- A new form starts with no row, also with `@expect.minLength 1`. "Add" is locked at the largest number, "Remove" at the smallest.
- A new row has its start values: `@meta.default`, or `@ui.form.fn.value`, whose `data` is the whole form.
- An optional list is a button first. A list of fixed values is one input: [fields.md](fields.md#choices).
- Buttons: `@ui.form.label.singular 'line'`, or whole texts with `@ui.array.add.label`, `@ui.array.remove.label`.
- **`string[][]` is left out of the form, without a message.** Name the inner list: `rows: { cells: string[] }[]`. `[number, number][]` works.
- Rows of several shapes need parentheses: `(Card | Invoice)[]`. Without them it is one card or a list of invoices.
- So that a save sends only changed rows: `@expect.array.key` at the field that names a row ([form-change-tracking.md](form-change-tracking.md#what-the-patch-holds)).

## Unions

One shape at a time, with a menu for the others, named by `@meta.label` of the types. A new form starts with the first.

- **Give each shape a literal field** (`kind: 'card'`), hidden. Then a stored value opens as the right shape also when it is incomplete, and messages stand at their fields, not at the whole union.
- What was typed in a shape is there again after switching back, but **only the shape on the screen is sent**.
- `string | null` is a union: write `note?: string`. `'open' | 'paid'` is a select.
- **A day or a word:** `deliveredOn: string.day | NotYet` with `@meta.label 'Not yet' export type NotYet = 'not_yet'`. A fixed value beside other types is an entry of the menu without an input: choosing it writes the value. Several are one entry each. Name: `@ui.literalLabel` at the field or the type, else `@meta.label` of the type, else the value.

## Tuples

`parcel: [number, number, number]` is a section with three inputs. Annotations belong to the whole tuple; in a rule `v` is the list. Each position is required. Names for the inputs: types with a label, `[Length, Width]` with `@meta.label 'Length' export type Length = number`. When in doubt take an object.

## Rows of a related table

Fields with `@db.rel.from`, `.to`, `.via`, `.store` are **left out** of the form, its checks and its data. To choose one record show the foreign key: [pickers.md](pickers.md). To edit related rows in the same form:

```atscript
@db.table 'order_lines'
export interface OrderLine {
    @meta.id
    @db.default.increment
    @ui.form.hidden
    id: number

    @db.rel.FK
    @ui.form.hidden
    orderId?: Order.id

    @meta.label 'Product'
    product: string
}

@db.table 'orders'
@db.depth.limit 1
export interface Order {
    @meta.id
    @db.default.increment
    @ui.form.hidden
    id: number

    @meta.label 'Lines'
    @db.rel.from
    @ui.form.label.singular 'line'
    lines?: OrderLine[]

    @db.column.version
    version: number
}
```

1. Any `@ui.form.*` at the field shows it; `@db.depth.limit 1` lets the server take the rows (else: "Nested write depth …").
2. **Load the record with its rows, each time you read it**, also for `rebaseOnto()`: `client.one(id, { controls: { $with: ["lines"] } })`. Without them the form shows "Add Lines" as if there were none; the lines that a user adds join the stored ones.
3. Save with `getPatch()`: it has only the rows that the user added, changed or removed, by the key of their table (`@meta.id`). Rows of others stay. The order of the rows is not stored. A save of the whole record (`replace()`) means "these are all rows".
4. After a save that added rows read the record again and `rebaseOnto()` it. Until then the form does not know their keys, and the server refuses a change or a removal of one.
5. **`@db.depth.limit` opens the other table**: whoever may write an order may add, change and delete its lines, and nothing in the controller of the lines is asked. Refuse in the controller of the order what you do not want.
6. A related table **without `@meta.id`**: a change or a removal replaces all its rows. Give it a key.
7. A new row cannot bring related rows of its own: save it first.
8. Many-to-many (`@db.rel.via`): an added row with a key is linked, a removed one unlinked. A changed text changes the shared row, for everybody.
9. One related row (`@db.rel.to`): with `mode: "edit"` its fields can be changed, but there is no button to add or remove it, as the server refuses both. To choose or remove one, show the foreign key. **Load the row (`$with`) and the foreign key**: a row that was not loaded does not show, and "Not set" stands there when the key is empty or missing in the data.
