---
description: A fixed number of values in one field, such as length, width and height - how a form shows them, names and rules for the positions, and when an object or a list is better.
---

# Tuples

A [tuple](https://atscript.dev/packages/typescript/interfaces-types#lists-and-tuples) is a list with a fixed number of values, each with its own type. The size of a parcel is one:

```atscript
// src/order.as
export interface Order {
    @meta.label 'Parcel in cm'
    @ui.form.validate '(v) => v.every((side) => side > 0 && side <= 120) || "Each side has 1 to 120 cm"'
    parcel: [number, number, number]
}
```

The form shows a section with three inputs, "Number #1" to "Number #3". The data is `[30, 20, 10]`. There is nothing to add or remove.

- **Annotations** belong to the whole tuple. A rule gets the whole list as `v`, and its message shows at the header. ([`@ui.form.validate`](./validation) needs the [resolver](./dynamic-fields#install-the-resolver).)
- **Each position is required.** An empty one has its own message.
- **A stored tuple with too few values** gets empty inputs for the others. With too many values it is refused when the user saves.
- **An optional tuple** is a button first, "Add Parcel in cm".

A read-only tuple is shown as it is stored, and is not filled up.

## Names for the positions

Give the positions types with a label:

```atscript
// src/parcel.as
@meta.label 'Length'
export type Length = number

@meta.label 'Width'
export type Width = number

@meta.label 'Height'
export type Height = number

export interface Parcel {
    @meta.label 'Size in cm'
    size: [Length, Width, Height]
}
```

## Tuple, object or list

| You have                                           | Use                                                                  |
| -------------------------------------------------- | -------------------------------------------------------------------- |
| values that always come together, in a fixed order | a tuple                                                              |
| values with names, or with rules of their own      | [an object](./nested-objects): `{ length: number, width: number }`   |
| any number of the same                             | [a list](./arrays), with `@expect.minLength` and `@expect.maxLength` |
| one of several shapes                              | [a union](./unions)                                                  |

If you are not sure, take the object. It is easier to read in the database and to change later.

## Next steps

- [Your Own Array, Union or Tuple](./own-structures): one control for all positions, such as a color picker
- [Arrays](./arrays): lists of tuples
- [Validation](./validation): rules
