---
description: Put the fields of a form side by side - column and row spans, another layout for narrow places, and why the width of the form counts, not that of the screen.
---

# Grid Layout

A form has 12 columns, and each field takes all of them. `@ui.form.grid.colSpan` gives a field fewer, so that the next one fits beside it:

```atscript
// src/address.as
export interface Address {
    @meta.label 'Street'
    @ui.form.grid.colSpan '8'
    street: string

    @meta.label 'Number'
    @ui.form.grid.colSpan '4'
    houseNumber: string

    @meta.label 'Zip code'
    @ui.form.grid.colSpan 'third'
    zip: string

    @meta.label 'City'
    @ui.form.grid.colSpan 'third'
    city: string

    @meta.label 'Country'
    @ui.form.grid.colSpan 'third'
    country: string
}
```

These are two rows: street and number, then three fields of the same width.

`colSpan` takes `'1'` to `'12'`, `'third'` (4), `'half'` (6) and `'full'` (12). When the next field does not fit into the rest of a row, that rest stays empty.

## Narrow places

Where the form is 480 px wide or less, each field takes the whole row again. You do not have to do anything for that:

::: picture
![The address above twice. In a wide place it has two rows, with five fields in them. In a narrow place the five fields stand below each other.](/pictures/forms-grid.webp)

The address from above.

1. **In a wide place** it has two rows.
2. **In a narrow one** each field has its own.

:::

A second argument asks for another width there:

```atscript
@meta.label 'Pieces'
@ui.form.grid.colSpan '3', '6'
pieces: number.int

@meta.label 'Discount'
@ui.form.grid.colSpan '3', '6'
discount?: number
```

Each is a quarter of a wide form, and half of a narrow one.

**The width of the form counts, not that of the screen.** So a form in a narrow side panel is stacked on a large screen too. It is the same for a [section](./nested-objects): it has 12 columns of its own, and stacks when the section itself is narrow.

## Higher fields

`@ui.form.grid.rowSpan` lets a field stand beside several others. It takes `'1'` to `'6'` rows:

```atscript
@meta.label 'Note'
@ui.type 'textarea'
@ui.form.grid.colSpan 'half'
@ui.form.grid.rowSpan '2'
note?: string

@meta.label 'Due'
@ui.form.grid.colSpan 'half'
due: string.day

@meta.label 'Status'
@ui.form.grid.colSpan 'half'
status: 'open' | 'paid'
```

The note has the left half, due and status stand to its right. In a narrow place it is one row high again, unless a second argument says something else.

## Order {#order}

Fields stand in the order of the type. `@ui.form.order 1` moves one: fields with an order come first, the lowest number first, then all others. Fields that come from an extended type stand before the own ones.

## Hidden fields

A field that is hidden gives its place to the next ones. To keep a row in balance, [hide one field and show another](./dynamic-fields#show-or-hide) of the same width.

A hidden field [keeps its value](./dynamic-fields#show-or-hide), and the value is sent.

## Next steps

- [Nested Objects](./nested-objects): each section with a grid of its own
- [Arrays](./arrays): the fields of a line side by side
- [A Form in Your Own Layout](./own-ui): when annotations are not enough
