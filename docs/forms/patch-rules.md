---
description: Reference for the patch of a form with change tracking - what is sent for simple fields, objects, lists, JSON, secrets and emptied fields, and when the version goes along.
---

# What the Patch Holds

`getPatch()` of a form with [change tracking](./change-tracking) compares the data with the loaded one and returns [a patch](https://db.atscript.dev/api/update-patch): an object with the changed fields. `client.update({ id, ...patch })` sends it. This page lists what is in it. You need it when you save with code of your own, or wonder about a request.

## At a glance

The loaded order has version 7. The second column is the patch, without the version:

| The user                                             | The patch                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------ |
| changes nothing, or types the old value back         | `{}`                                                         |
| changes the discount from 5 to 6                     | `{ discount: 6 }`                                            |
| changes an amount whose currency is in another field | `{ total: "25.00", currency: "EUR" }`: see [below](#numbers) |
| empties the note                                     | `{ note: "" }`, or `null`: see [below](#empty)               |
| changes the city in `shipTo`                         | `{ shipTo: { street: "3 Park", city: "Rome" } }`             |
| the same, with `@db.patch.strategy 'merge'`          | `{ shipTo: { city: "Rome" } }`                               |
| removes `shipTo`                                     | `{ shipTo: null }`                                           |
| changes one line of the order                        | `{ lines: { $update: [ … ] } }`: see [Lists](#lists)         |
| chooses another variant of `payment`                 | `{ payment: { kind: "invoice", … } }`, always whole          |
| changes one number of the tuple `parcel`             | `{ parcel: [1, 5, 3] }`, always whole                        |

With `@db.column.version` in the type, a patch that is not empty also has `$cas: { version: 7 }`: see [Notice a second user](./saving-edits#optimistic-concurrency-cas).

**Always the result, never "add one".** The form sees 5 and 6 and cannot know what the user meant. For a stock that several people change at once, send [`$inc`](https://db.atscript.dev/api/update-patch#field-ops) yourself.

Fields that are never in a patch: those of the server, such as computed fields, the version itself, buttons and texts, and fields that the form's type does not have.

## Objects {#nested-objects}

The whole object goes out, because the server [replaces the stored one](https://db.atscript.dev/api/update-patch#replace-strategy-default). So a second user who changed another field of the same address is overwritten, if there is no version.

With `@db.patch.strategy 'merge'` at the object, only the changed fields go out:

```atscript
export interface Order {
    @meta.label 'Ship to'
    @db.patch.strategy 'merge' // [!code highlight]
    shipTo?: {
        street: string
        city: string
    }
}
```

It has [no effect](https://db.atscript.dev/api/patch-rules#where-merge-applies) inside a row of a list, a variant of a union, a tuple and a JSON field: these go out whole. So does an object that was not stored before.

## Lists {#lists}

A list goes out whole, as `{ $replace: [ … ] }`, unless its rows have [a key](https://db.atscript.dev/api/array-patches#keyed-object-arrays):

```atscript
export interface OrderLine {
    @expect.array.key // [!code highlight]
    product: string

    pieces: number.int

    remark?: string
}

export interface Order {
    lines: OrderLine[]
}
```

Now the patch names the rows:

| The user                                                                                  | The patch for `lines`                                          |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| changes the pieces of a line                                                              | `{ $update: [{ product: "Cup", pieces: 6, remark: "blue" }] }` |
| the same, with `@db.patch.strategy 'merge'` at `lines`                                    | `{ $update: [{ product: "Cup", pieces: 6 }] }`                 |
| adds a line at the end                                                                    | `{ $insert: [ … ] }`                                           |
| removes a line                                                                            | `{ $remove: [{ product: "Cup" }] }`                            |
| sorts the lines, inserts one in the middle, or changes a key that is not in the last line | `{ $replace: [ … ] }`, all lines                               |

All lines also go out when two rows have the same key, or when a changed row has no complete key.

| Other lists                                                             | The patch                                      |
| ----------------------------------------------------------------------- | ---------------------------------------------- |
| texts or numbers                                                        | `{ $replace: [ … ] }`                          |
| the same with `@expect.array.uniqueItems`                               | `{ $insert: ["new"], $remove: ["old"] }`       |
| `@db.json` or [`@db.encrypted`](https://db.atscript.dev/api/encryption) | the plain list: `["new"]`                      |
| an optional list that the user **removes**                              | `null`                                         |
| a list that the user **empties**                                        | `{ $replace: [] }`, or `$remove` with all keys |

The [rows of a related table](./nested-objects#related-rows) go by the `@meta.id` of that table: `$insert`, `$update` with the key and the changed fields, and `$remove`. Rows that were not loaded, or that others have added, stay. Only a table without a key gets `{ $replace: [ … ] }` when a row was changed or removed.

What the server does with these operators: [Change Items of a List](https://db.atscript.dev/api/array-patches).

## Empty fields {#empty}

What an input holds after the user has emptied it is in [the table of emptied inputs](./optional-fields#emptied-inputs). For the patch:

- `null`, `undefined` and a missing field are the same. If one becomes the other, nothing has changed.
- A field that was not stored and now holds `""` has not changed either, for example after typing and deleting.
- A stored value that is gone goes out as `null`, or as `""` or `false` where the form writes these.
- A stored `""` that becomes unset goes out as `null`.

## Secrets {#write-only-fields}

A [`@db.writeOnly`](https://db.atscript.dev/http/write-only) field, such as an API key, never comes back from the server. Its input starts empty.

- **Left empty, it is not in the patch**, and the server keeps the stored value, also inside an object that goes out whole. A required one may stay empty in a form for a stored record.
- Typed, it replaces the stored value.

::: danger The patch holds what the user has typed as a secret
Do not log patches or lists of changes, and do not keep them in the browser. The same is true for the data of the submit.
:::

::: warning Do not keep a secret in a row of a list
The server leaves the whole list out of its answers. So the form starts with an empty one, and a save can replace the stored rows. Give the secret a field of its own.
:::

## Numbers and amounts {#numbers}

A `decimal` and a `long` are compared by their value: `"36"` and `"36.00"` are equal. Text is compared as text: in a `string` field the two differ.

An amount in [cents](./locale#cents) goes out as it is stored, `{ amount: 2500 }`.

If the [currency of an amount](./locale#the-currency-from-another-field) or the [unit of a number](./locale#units) stands in another field, **it goes along**, also when only the number was changed. This is so for `@db.amount.currency.ref`, `@db.amount.minor.ref` and `@db.unit.ref`:

```js
{ price: "25.00", currency: "EUR" }
{ weight: 5, weightUnit: "kg" }
```

So €25.00 cannot turn into ¥25.00 because somebody else has changed the currency in the meantime.

- `changes` does not list the currency or unit, as the user has not changed it.
- It is not sent when the user has emptied the number, when the row has no currency or unit, or when the server does not take it in an update, as with `@db.writable.create`.

If the currency or unit is a reference to a table, and your roles in Aooth [check references](https://aooth.moost.org/moost/db-relations#check-refs), a user who changes such numbers must be allowed to read that table. Otherwise the save is refused with `403`.

::: warning Several numbers with one currency or unit need a version
Somebody else has changed the row from euros to yen, and you save one amount in euros. This puts the currency back to euros, but the other amounts are yen by now: ¥1,999 becomes €1,999.00, or €19.99 if it is stored in cents. With [a version](./saving-edits#optimistic-concurrency-cas) the server refuses such a save.
:::

## A form type that refers to a table {#by-reference}

A form often has a type of its own, with fields that refer to the table: `labels: Product.labels`. Such a reference brings the rules along, but **not how the field is stored**. Repeat these annotations at the field of the form:

```atscript fragment
export interface ProductForm {
    @db.json // [!code highlight]
    labels: Product.labels

    @db.patch.strategy 'merge' // [!code highlight]
    size: Product.size
}
```

| Missing                       | What happens                                                                           |
| ----------------------------- | -------------------------------------------------------------------------------------- |
| `@db.json` or `@db.encrypted` | the patch has list operators, and the save is refused with `ARRAY_OP_ON_JSON`          |
| `@db.patch.strategy 'merge'`  | a field that the user has emptied is missing in the object, so the old value **stays** |

The compiler warns about both. A currency or a unit from another field is lost too: see [A field that refers to another one](./annotations#by-reference).

## Next steps

- [Save and Conflicts](./saving-edits): when to send the patch, and what to do with the answer.
- [Patch Rules](https://db.atscript.dev/api/patch-rules): what the server does with it.
- [`buildFormDiff`](/api/ui-forms): the same comparison in code of your own.
