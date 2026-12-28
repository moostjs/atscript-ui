---
description: Amounts, currencies, units and digits in a form, written as the user's language writes them, and what is stored behind them.
---

# Numbers, Currencies and Units

An amount shows with its currency, a weight with its unit, and both with the separators of the user: `€ 1,234.50` in English, `€ 1.234,50` in German. The stored value has none of this. It is a plain number, or the text `"1234.50"`.

```atscript
// src/order.as
export interface Order {
    @meta.label 'Total'
    @db.amount.currency 'EUR'
    @db.column.precision 12, 2
    total: decimal

    @meta.label 'Weight'
    @db.unit 'kg'
    @db.column.precision 8, 3
    weight?: decimal

    @meta.label 'Pieces'
    @db.unit 'pcs'
    pieces: number.int

    @meta.label 'Discount'
    @ui.form.suffix '%'
    discount?: number
}
```

::: picture
![The same four fields twice: 1,249.50 and 2.500 kg in English, 1.249,50 and 2,500 kg in German.](/pictures/forms-languages.webp)

The same order in two languages.

1. **English**, `en-US`.
2. **German**, `de-DE`.

:::

Tables show the same currency and unit in [their cells](/tables/cells).

## Money

Your data can hold 19.99 euros in two ways: as the text `"19.99"`, or as the number of cents, `1999`. The user sees and types `19.99` with both.

```atscript
// src/basket.as
export interface Basket {
    // the data holds "19.99"
    @meta.label 'Total'
    @db.amount.currency 'EUR'
    total: decimal

    // the data holds 1999
    @meta.label 'Shipping'
    @db.amount.minor 'EUR'
    shipping: number.int
}
```

|                   | [`decimal`](https://atscript.dev/packages/typescript/exact-numbers)  | [Cents](#cents)                               |
| ----------------- | -------------------------------------------------------------------- | --------------------------------------------- |
| At least one euro | [a function](./validation#limits-of-numbers), in the browser only    | `@expect.min 100`, on the server too          |
| Parts of a cent   | stored and shown, [not typed](#digits)                               | no                                            |
| Take it when      | people read the stored data, or your server computes parts of a cent | your database or payment service counts cents |

Both are exact. A `number` that holds euros is not: it loses cents in long sums.

The currency sets how many digits come after the separator: two for euros and dollars, none for yen. The input has two parts, before and after the separator. The user can paste an amount with any separators: `1.234,50` and `1,234.50` are both understood.

### Amounts in cents {#cents}

```atscript
// src/payment.as
export interface Payment {
    @meta.label 'Amount'
    @db.amount.minor 'EUR'
    @expect.min 100 // [!code highlight]
    amount: number.int
}
```

The user types `19.99`, and your submit function gets `{ amount: 1999 }`.

The field is a `number.int` or a `long`. A `long` is for very large sums: it holds the text `"1999"`, and takes no `@expect.min`.

::: warning Only the user sees euros. Everything you write is in cents
`@expect.min 100` is **one euro**. The stored number also counts in `@meta.default`, `@ui.form.validate` and all [functions](./dynamic-fields), in the data of the form and in [patches](./patch-rules#numbers), in the address of a table, and in each request to the API.
:::

- A built-in message says what the user sees: "Expected minimum €1.00, got €0.50". A message of your own stays as you wrote it.
- The errors that your server sends need one call, [`serverErrors()`](./errors#amounts-in-cents).
- "Cents" stands for the smallest unit of any currency, by the list of ISO 4217: `1999` is €19.99, ¥1,999 or KWD 1.999.
- **For a code that is not in this list, write the digits:** `@db.amount.minor 'BTC', 8`, or `@db.amount.minor 'MILES', 0` for points.

More about such fields on the server: [Amounts in cents](https://db.atscript.dev/api/quantities#minor) in the docs of Atscript DB.

### The currency from another field

`.ref` names a field next to the amount. It works in both ways of storing:

```atscript
// src/invoice.as
export interface Invoice {
    @meta.label 'Currency'
    currency: 'EUR' | 'USD' | 'JPY'

    @meta.label 'Total'
    @db.amount.currency.ref 'currency'
    @db.column.precision 12, 2
    total: decimal

    @meta.label 'Paid'
    @db.amount.minor.ref 'currency'
    paid: number.int
}
```

**When the user picks another currency, the amount stays:** €19.99 becomes $19.99. There is no exchange rate.

In cents, the stored number changes then, because yen have no cents: ¥1,999 becomes €1,999.00, and `1999` in the data becomes `199900`.

::: warning A currency with fewer digits cuts the amount
When the user changes from euros to yen, `1,234.50` becomes `1,234`, and that is stored. It is not rounded. An amount that is loaded with its currency stays as it is stored.
:::

**Without a currency, nobody can type an amount in cents.** The input is locked, shows the stored number, and says "Choose a currency first". So put the currency above the amount.

With the digits in the annotation, `@db.amount.minor.ref 'currency', 2`, they are the same for every currency. Then nothing is locked, and the stored number never changes with the currency.

On the server, a currency or a unit from another field also keeps [totals](https://db.atscript.dev/api/quantities#totals) from adding euros to dollars. A table with several currencies [asks for one](/tables/filtering#amounts-in-cents) before it filters an amount in cents.

In a patch, the currency [goes along with the amount](./patch-rules#numbers). If two people may edit the same row, give it a version.

## Units

`@db.unit 'kg'` shows the unit behind the number, `@db.unit.ref 'weightUnit'` takes it from a field next to it:

```atscript
@meta.label 'Unit'
weightUnit: 'kg' | 'lb'

@meta.label 'Weight'
@db.unit.ref 'weightUnit'
weight?: decimal
```

In a patch, a unit from another field [goes along with the number](./patch-rules#numbers).

A text that is no currency or unit goes in front with `@ui.form.prefix 'https://'` or behind with `@ui.form.suffix '%'`. Both work for texts and numbers, and win over the currency and the unit. With `.icon` they take the class of an [icon](/styling/icons).

## Digits

`@db.column.precision 12, 2` stands for 12 digits in all, 2 of them after the separator.

- **A `decimal` keeps two digits** unless its currency or `@db.column.precision` says something else. More digits are cut while typing, so a rate like `0.1234` needs `@db.column.precision 5, 4`.
- **The smaller number counts** when there is a currency too: euros with a precision of `12, 4` are typed with two digits.
- **Stored digits are not cut.** An amount that was stored as `"0.1234"` shows all its digits, unless `@db.column.precision` allows fewer.
- **An amount in cents has the digits of its currency.** `@db.column.precision` does not go with it.
- **A new `decimal` amount is filled up:** `12` is stored as `"12.00"`.

The form does not check the number of digits in all. That is up to [your database](https://db.atscript.dev/api/exact-numbers#precision). For a smallest and a largest amount see [Limits of numbers](./validation#limits-of-numbers).

## The language of the user {#language}

Without a setting the separators follow the language of the browser. Name the language of your app around it:

::: vue

```vue
<!-- src/App.vue -->
<script setup lang="ts">
import { provideAsLocale } from "@atscript/vue-form";
import { ref } from "vue";
import OrderForm from "./OrderForm.vue";

const language = ref("de");
provideAsLocale(() => language.value);
</script>

<template>
  <OrderForm />
</template>
```

:::

::: react

```tsx
// src/localized.tsx
import { AsLocaleProvider } from "@atscript/react-form";
import type { ReactNode } from "react";

export function Localized({ language, children }: { language: string; children: ReactNode }) {
  return <AsLocaleProvider locale={language}>{children}</AsLocaleProvider>;
}
```

:::

- **Numbers are written as in the [country of the user](/guide/i18n#country).** In an app in `de`, a user from Switzerland sees and types `1’234.50`, one from Germany `1.234,50`. `de-DE` is German for everybody.
- An amount and another number can differ in one country: Austria writes `€ 1.234,50` and `1 234,5 kg`. Each input takes both.
- Tables follow the same call. A [setting for the cells](/tables/cells#cell-locale) names a time zone, or another language for the tables alone.
- The same call translates the built-in texts: [Language & Translations](/guide/i18n).
- **Always name the language when you render on the server.** The server has another one than the browser. To have the same numbers before and after the page has loaded, [name the country too](/guide/i18n-server#server-rendering).

In a component of your own, `useAsLocale()` has the language and the texts. See [Your Own Field Component](./custom-components).

## Dates {#dates}

Inputs for dates and times are those of the browser. They show the format of the browser's language, not of the one above, and take the time zone of the computer. A field for another zone needs [your own component](./custom-components).

A date without a time, such as `"2027-01-15"`, is the same day for everybody. A moment, `number.timestamp` or `string.isoDate`, shows in the zone of each user.

## Next steps

- [Field Types](./field-types): what each input stores
- [Validation](./validation): smallest and largest values
- [Built-in Cells](/tables/cells): the same numbers in a table
