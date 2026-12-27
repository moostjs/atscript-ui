---
description: Lists in a form - lines that the user adds and removes, lists of texts, a smallest and largest number of items, the texts of the buttons, and lists inside lists.
---

# Arrays

A [list in the type](https://atscript.dev/packages/typescript/interfaces-types#lists-and-tuples) is a section with a button to add an item, and a button at each item to remove it:

```atscript
// src/order.as
export interface OrderLine {
    @meta.label 'Product'
    @meta.required 'Which product?'
    @ui.form.grid.colSpan '8'
    product: string

    @meta.label 'Pieces'
    @expect.min 1, 'At least one'
    @ui.form.grid.colSpan '4'
    pieces: number.int
}

export interface Order {
    @meta.label 'Lines'
    @ui.form.label.singular 'line'
    @expect.minLength 1, 'Add at least one line'
    @expect.maxLength 20, 'At most 20 lines'
    lines: OrderLine[]

    @meta.label 'Send a copy to'
    @ui.form.label.singular 'address'
    copyTo?: string.email[]
}
```

::: picture
![A form with the list Lines. It has two cards, "Line #1" and "Line #2", each with Product, Pieces and a button to remove it. Below them stand the buttons "Add line" and "Add Send a copy to".](/pictures/forms-arrays.webp)

1. **Each line** has the fields of `OrderLine`, and a number.
2. **Remove** this line.
3. **Add** one more. The word comes from `@ui.form.label.singular`.
4. **An optional list** is a button first.

:::

A list of single values, such as `copyTo`, has one input for each.

- **A required list** starts empty and open.
- **An optional list** is a button first, "Add Send a copy to". A click adds the list with its first item. "Unset" in its header takes it away.
- **A list with fixed values**, such as `('gift' | 'express')[]`, is [one input with several choices](./choices#multi-select). To type short texts one after the other, use [tags](./choices#tags).

## How many items

`@expect.minLength` and `@expect.maxLength` are checked when the user saves, and the buttons follow them: "Add" is locked at the largest number, "Remove" at the smallest. A new form starts with no item, also when one is required, so the message tells the user to add one.

`@expect.array.uniqueItems` refuses the same item twice.

A [locked](./dynamic-fields#show-or-hide) list has no buttons that work, and the fields of its lines are locked too.

## Texts of the buttons {#button-texts}

| Annotation                              | What it changes                                                                            |
| --------------------------------------- | ------------------------------------------------------------------------------------------ |
| `@ui.form.label.singular 'line'`        | the name of one item: "Add line", "Line #1". Without it: "Add item", "Item #1"             |
| `@ui.array.add.label 'Invite somebody'` | the whole text of the add button                                                           |
| `@ui.array.remove.label 'Take back'`    | the name of the remove button, in its tooltip and for screen readers. Without it: "Remove" |

Like all labels they can be [translated](/guide/i18n-types).

## Values of a new item

A new item starts like [a new form](./hello-world#start-values): texts empty, numbers missing, and the values of `@meta.default`. Here a new line starts with one piece:

```atscript
@meta.label 'Pieces'
@meta.default '1'
pieces: number.int
```

A [function](./dynamic-fields#computed-values) can make the value from the rest of the form. In a function of a line, `data` is still the whole order, not the line.

## With the keyboard

After "Add", the cursor is in the first field of the new item. After "Remove", the focus is on the button of the next item, so pressing Enter again removes that one too. Holding Enter down removes only one.

## Lists of several shapes

Put the shapes into parentheses. The add button then asks which one:

```atscript
// src/history.as
@meta.label 'Payment'
export interface PaymentEvent {
    @ui.form.hidden
    kind: 'payment'

    @meta.label 'Amount'
    amount: decimal
}

@meta.label 'Call'
export interface CallEvent {
    @ui.form.hidden
    kind: 'call'

    @meta.label 'Who called'
    who: string
}

export interface History {
    @meta.label 'Events'
    @ui.form.label.singular 'event'
    events: (PaymentEvent | CallEvent)[]
}
```

Without the parentheses, `PaymentEvent | CallEvent[]` is either one payment or a list of calls. See [Unions](./unions) for `kind`.

## Lists inside lists

A line can have a list of its own, at any depth:

```atscript
export interface OrderLine {
    @meta.label 'Product'
    product: string

    @meta.label 'Serial numbers'
    @ui.form.label.singular 'serial number'
    serials?: string[]
}
```

::: warning A list directly in a list is left out of the form
`string[][]` shows nothing, without a message. Give the inner list a name, `rows: { cells: string[] }[]`, or show it with [your own component](./own-structures).
:::

A list of [tuples](./tuples), `[number, number][]`, works.

## Next steps

- [Your Own Array, Union or Tuple](./own-structures): a table or cards in place of the sections
- [Unions](./unions): one of several shapes
- [What the Patch Holds](./patch-rules): what is sent when one line has changed
