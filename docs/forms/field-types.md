---
description: Which field of a type gets which input in a form, what the input stores, how to take another built-in input, and how the form finds the component of a field.
---

# Field Types

The [type of a field](https://atscript.dev/packages/typescript/primitives) decides which input the form shows and what is stored. You only write an annotation when you want something else.

## Single values

::: picture
![A form with eight fields: a text, a whole number, an amount in euros, a select, a date, a date with a time, a customer to pick, and a checkbox. Below each label stands the type of the field.](/pictures/fields-single.webp)

Below each label stands the type that makes the input. The browser writes a date in the order of its own region.
:::

| Type                                         | Input                               | Stored value                                                                            |
| -------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------- |
| `string`                                     | text                                | text                                                                                    |
| `string.email`, `string.url`, …              | text, checked for its format        | text                                                                                    |
| `number`                                     | number, any decimals                | a JavaScript number, exact to about 15 digits                                           |
| `number.int`                                 | number, counts in ones              | a whole number. A fraction is refused                                                   |
| `decimal`                                    | [amount](./locale), two parts       | text, [always exact](https://atscript.dev/packages/typescript/exact-numbers): `"12.50"` |
| `long`                                       | text                                | text of digits, always exact                                                            |
| `number.int`, `long` with `@db.amount.minor` | [amount](./locale#cents), two parts | cents: the user types `19.99`, stored is `1999`                                         |
| `boolean`                                    | checkbox                            | `true` or `false`                                                                       |
| `string.day`                                 | date                                | `"2027-01-15"`, only days that exist                                                    |
| `string.isoDate`                             | date and time                       | a moment as text: `"2027-01-15T09:30:00.000Z"`                                          |
| `number.timestamp`                           | date and time                       | a moment in milliseconds                                                                |
| `'open' \| 'paid'`, `1 \| 2`                 | [select](./choices)                 | the chosen value                                                                        |
| `Customer.id` with `@db.rel.FK`              | [record picker](./references)       | the `id` of the picked record                                                           |
| any type with `@ui.valueHelp`                | [picker](./reference-bindings)      | the picked value                                                                        |

**For a day take `string.day`.** `string.date` has the same input, but takes a text such as `01/15/2027` or `15 January 2027` too, and does not check that the day exists.

A date with a time is entered in the time zone of the browser. A date alone has no time zone: everybody sees the same day. More about that is in [Numbers, Currencies and Units](./locale#dates).

## Several values

::: picture
![A form with five fields: an input with two chosen values, a list with one email, a section with street and city, a section with the button Invoice beside its title, and a section with length, width and height.](/pictures/fields-several.webp)

Several choices, a list, an object, one of two shapes, and a tuple.
:::

| Type                               | What the form shows                                           |
| ---------------------------------- | ------------------------------------------------------------- |
| `('road' \| 'air')[]`              | an input with [several choices](./choices#multi-select)       |
| `string[]` with `@ui.form.options` | the same                                                      |
| any other `T[]`                    | [a list](./arrays) with buttons to add and remove             |
| `{ street: string }`               | [a section](./nested-objects), or its fields among the others |
| `Card \| Invoice`                  | [one of several shapes](./unions)                             |
| `[number, number, number]`         | [a fixed number of values](./tuples)                          |
| `string \| null`                   | a union too. Write `note?: string` for a plain input          |

## Fields without data {#fields-without-data}

These are there for the form only:

| Type           | What the form shows                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `ui.paragraph` | a text, from `@meta.default` or [`@ui.form.fn.value`](./dynamic-fields#computed-values). Its `@meta.label` does not show |
| `ui.action`    | a button, see [Actions](./actions)                                                                                       |

`ui.select`, `ui.radio` and `ui.checkbox` do hold data. They are short for a `string` or `boolean` with that input, see [Choices](./choices#options-that-are-not-in-the-type).

## Take another input

`@ui.form.type` names another built-in input:

```atscript
export interface Order {
    @meta.label 'Note'
    @ui.form.type 'textarea'
    note?: string

    @meta.label 'Door code'
    @ui.form.type 'password'
    doorCode?: string

    @meta.label 'Shipping'
    @ui.form.type 'radio'
    shipping: 'road' | 'air'

    // only the day of a moment
    @meta.label 'Ordered'
    @ui.form.type 'date'
    orderedAt?: number.timestamp

    // "09:30" as a text
    @meta.label 'Deliver after'
    @ui.form.type 'time'
    after?: string
}
```

The names are `text`, `textarea`, `password`, `number`, `decimal`, `select`, `radio`, `checkbox`, `multiselect`, `tags`, `date`, `datetime`, `time`, `paragraph` and `action`. The type of the data stays the same, so take one that can hold it.

- `@ui.type 'textarea'` does the same for forms and tables. `@ui.form.type` wins in a form.
- A `string.date` whose `@expect.pattern` asks for another format than `2027-01-15` needs `@ui.form.type 'text'`: the date input always stores that format.
- `time` stores hours and minutes. Seconds in a stored value do not show.
- An input of your own has another annotation, `@ui.form.component`: see [What You Can Replace](./customization).

### The keyboard of a phone {#keyboard}

A phone shows a keyboard of digits for numbers. `inputmode` asks for another one, for example for an amount below zero, as the keyboard of an iPhone for amounts has no minus:

```atscript
@meta.label 'Correction'
@db.amount.currency 'EUR'
@ui.form.attr 'inputmode', 'text'
correction: decimal

@meta.label 'Pick-up code'
@ui.form.attr 'inputmode', 'numeric'
pickupCode: string
```

It takes the [values of HTML](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/inputmode).

## How the form finds a component {#component-resolution}

`<AsForm>` gets two maps, `types` and `components`. For each field it takes the first that is there:

1. `@ui.form.component 'my-stars'`: the entry `my-stars` of **`components`**
2. `@ui.form.type`, else `@ui.type`: the entry of that name in **`types`**
3. the kind of the field from the tables above: its entry in **`types`**

Without any, the form shows "No component for type …" in place of the field.

## A shorter types map {#a-narrow-type-map}

`createDefaultTypes()` brings all inputs into your bundle, with their styles. When your forms use only a few kinds, write the map yourself:

::: vue

```ts
// src/form-types.ts
import {
  AsArray,
  AsDate,
  AsInput,
  AsNumber,
  AsObject,
  AsSelect,
  type TAsTypeComponents,
} from "@atscript/vue-form";

export const types: TAsTypeComponents = {
  object: AsObject, // always: the form itself is an object
  array: AsArray,
  text: AsInput,
  textarea: AsInput,
  number: AsNumber,
  select: AsSelect,
  date: AsDate,
};
```

:::

::: react

```ts
// src/form-types.ts
import {
  AsArray,
  AsDate,
  AsInput,
  AsNumber,
  AsObject,
  AsSelect,
  type AsTypeComponents,
} from "@atscript/react-form";

export const types: AsTypeComponents = {
  object: AsObject, // always: the form itself is an object
  array: AsArray,
  text: AsInput,
  textarea: AsInput,
  number: AsNumber,
  select: AsSelect,
  date: AsDate,
};
```

:::

A single call of `createDefaultTypes()` anywhere in the app brings all of them back, and all their styles. The other keys are `password`, `decimal`, `radio`, `checkbox`, `multiselect`, `tags`, `datetime`, `time`, `paragraph`, `action`, `union`, `tuple` and `ref`; each default component has the name of its key, such as `AsUnion`, and `AsInput` also shows a password, `AsMultiSelect` also tags. See [Bundle Size](/guide/bundle-optimization) for the rest.

## Next steps

- [Choices, Lists and Tags](./choices): labels and options
- [What You Can Replace](./customization): your own input for one field, or for all of a kind
- [Optional and Empty Fields](./optional-fields): what an empty input stores
