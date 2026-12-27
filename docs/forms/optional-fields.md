---
description: What a form does with fields that may stay empty - what an emptied input holds, why an edit form needs a mode, fields that the database fills, the star of required fields, and fields that are only read.
---

# Optional and Empty Fields

"Not set" and "empty" are different things for a database. This page says which of the two your form sends, when a field shows a star, and which fields the server fills by itself.

## An optional field {#optional-fields}

```atscript
// src/order.as
export interface Order {
    @meta.label 'Note'
    note?: string // [!code highlight]

    @meta.label 'Email for the receipt'
    email?: string.email
}
```

An optional field looks like any other input, without a star. As long as the user leaves it alone, it is not in the data: a new order goes to the server without it, and the default of the database applies. **An optional field without a value is not validated.** Its rules run only when there is something in it.

Optional objects, lists, tuples and unions have a button "Add …" and a way to remove them again.

::: tip Write `note?: string`, not `note: string | null`
A type [with `| null`](https://atscript.dev/packages/typescript/interfaces-types#optional-fields-and-null) is a [union](./unions). The form shows it with "Add …" and a choice, not as a plain input.
:::

## A form for a stored record {#edit-forms}

::: warning Say that the record is stored
Every form that edits a stored record needs `mode: "edit"`. Without it, an optional field that the user empties is only left out of the data, and a save of the whole record **keeps the old value**.
:::

::: vue

```ts
import { createAsFormDef } from "@atscript/vue-form";
import { Order } from "./order.as";

const { def, formData } = createAsFormDef(Order, undefined, { mode: "edit" });
```

:::

::: react

```tsx fragment
const { def, formData } = useAsFormDef(Order, { data: order, mode: "edit" });
```

:::

## What an emptied input holds {#emptied-inputs}

| Input                                 | Required field                       | Optional, new record | Optional, stored record                         |
| ------------------------------------- | ------------------------------------ | -------------------- | ----------------------------------------------- |
| text, textarea, password              | `""`                                 | not set              | `""`, or `null` when the type refuses `""` (\*) |
| number, `decimal`, `long`, date, time | `null`                               | not set              | `null`                                          |
| select, by its empty option           | has no empty option                  | not set              | `null`                                          |
| [reference](./references), by its ×   | `null`, or `""` if the key is a text | not set              | `null`                                          |
| checkbox that is unticked             | `false`                              | `false`              | `false`                                         |

(\*) A type refuses `""` when it has `@meta.required`, a pattern, a format such as `string.email`, or `@expect.minLength 1`.

- **Not set** is `undefined`, which JSON leaves out.
- `null` in a required field is refused at the submit: "Must not be empty".
- An optional checkbox that nobody has touched is not set, though it looks unticked.
- Radio buttons cannot be emptied. Take a select if the user may take the choice back.
- **A [unique column](https://db.atscript.dev/api/indexes#unique-index)** takes only one `""`. With `@db.index.unique` on an optional text, add `@expect.minLength 1`: the field then empties to `null`.
- A stored `""` in a field whose type refuses it, such as an email, becomes empty when the record is loaded. It is no change of the user, and does not block the save.
- An input of your own writes `emptiedValue`, which it gets as a prop.

### Optional, but not to be cleared {#optional-and-required}

`phone?: string` together with `@meta.required` means: a new record may come without a phone, but a stored one can only be changed, not cleared. In a form for a stored record the field has a star, and refuses to be emptied.

## Fields that the database fills {#fields-the-database-fills}

```atscript
@db.table 'orders'
export interface Order {
    @meta.id
    @db.default.increment // [!code highlight]
    @ui.form.hidden
    id: number

    @meta.label 'Status'
    @db.default 'open' // [!code highlight]
    status: 'open' | 'paid' | 'shipped'

    @db.default.now // [!code highlight]
    @ui.form.hidden
    createdAt: number.timestamp
}
```

In the form for a new record, a field with a [default of the database](https://db.atscript.dev/api/defaults) is optional, also without `?`. It starts empty, and the server fills what the user leaves out. In a form for a stored record it is as required as its type says.

**The form does not show the default.** The select above starts empty, though the order will be open. Worse, a checkbox with `@db.default true` starts unticked and is stored as `true`. To show it, give the form the same value:

```atscript
@meta.label 'Send a receipt'
@db.default true
@meta.default 'true' // [!code highlight]
receipt: boolean
```

Inside a tuple and a union of several types the database fills nothing, so there the field stays required.

## The star {#the-required-marker}

A field has a star, and a screen reader calls it required, when the form would refuse it empty:

| Has a star                                                           | Has none                                                   |
| -------------------------------------------------------------------- | ---------------------------------------------------------- |
| required numbers, dates, selects and references                      | required text that accepts `""`. Add `@meta.required`      |
| text with `@meta.required`, a pattern, a format, or a minimum length | a checkbox without `@meta.required`                        |
| a list with `@expect.minLength 1`                                    | objects and tuples: their fields have their own            |
|                                                                      | optional fields, except [this one](#optional-and-required) |
|                                                                      | fields that are only read, or that the server fills        |

A rule in `@ui.form.validate` gives no star, because it may depend on other fields.

## Show "Not set" {#technical-mode-the-tri-state}

For settings, "not set" and "empty" may both be meant. The technical mode shows the difference:

::: picture
![One field, "Discount in percent", three times: with the text "Not set", with an empty input, and with 10 in it. The last two have a × at the label.](/pictures/forms-optional.webp)

1. **Not set.** A click on it opens the input.
2. **Open and empty.** The × goes back.
3. **Set.**

:::

```atscript
@meta.label 'Discount in percent'
@ui.form.optionalMode 'technical' // [!code highlight]
discount?: number
```

- After the click, a number or a date has an empty input with the focus. If nothing is typed, the field is "Not set" again.
- A text holds `""` from the click on, which counts as a value. A select takes its first option. With a `@meta.default` every field begins with that.
- An emptied field is not set, in a form for a stored record too.
- A checkbox has a third state, and a select has a × in place of the empty option.
- The annotation is only for a single optional value. On a required field, an object or a list the compiler refuses it.

For a whole form, pass the prop `optionalMode="technical"` (Vue: `optional-mode`). For the whole app, say it once at the start:

::: vue

```ts
// src/main.ts
import { setDefaultOptionalMode } from "@atscript/vue-form";

setDefaultOptionalMode("technical");
```

:::

::: react

```tsx
// src/main.tsx
import { setDefaultOptionalMode } from "@atscript/react-form";

setDefaultOptionalMode("technical");
```

:::

The field wins over the form, and the form over the app. With `'business'` a field or a form goes back to the plain input. Workflows and the forms of table actions have no such prop: there the annotation and the setting of the app count. The mode is read when a field appears, so a later change of the prop has no effect on the page.

## Fields that are only read {#read-only}

`@meta.readonly` shows a field without letting the user change it. `@ui.form.disabled` greys it out. Both can [depend on other fields](./dynamic-fields).

::: warning Read-only protects nothing
The field is still validated and sent, and your code can still set it. An empty one with `@meta.required` refuses every submit, though the user cannot fill it. A client can send any value. What a user may not change, the [server has to refuse](https://db.atscript.dev/http/write-hooks).
:::

- The state passes to everything inside an object, a list or a union: no row can be added or removed. A form of its own inside a component does not get it.
- **Some fields belong to the server**, and the form never sends them: computed fields, and in a form for a stored record those that the server [sets at each save](https://db.atscript.dev/api/update-stamps), such as `@db.onUpdate.now`. They show as read-only.
- A field with [`@db.writable.create`](https://db.atscript.dev/api/write-lifecycle) can only be filled in a new record, one with `@db.writable.update` only in a stored one. This too depends on `mode: "edit"`.

## Next steps

- [Validation](./validation): the rules for what is in a field.
- [Change Tracking](./change-tracking): send only what has changed.
- [Your First Form](./hello-world): start values of a new record.
