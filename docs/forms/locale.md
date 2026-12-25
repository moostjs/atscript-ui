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

Tables show the same currency and unit in [their cells](/tables/cells).

## Money

Use [`decimal`](https://atscript.dev/packages/typescript/exact-numbers) for money. It is stored as text and stays exact, where a `number` loses cents in long sums. `@db.amount.currency` is only for `decimal`. On the server, a currency or a unit from another field also keeps [totals](https://db.atscript.dev/api/quantities#totals) from adding euros to dollars.

The currency sets how many digits come after the separator: two for euros and dollars, none for yen. The input has two parts, before and after the separator. The user can paste an amount with any separators: `1.234,50` and `1,234.50` are both understood.

### The currency from another field

```atscript
// src/invoice.as
export interface Invoice {
    @meta.label 'Currency'
    currency: 'EUR' | 'USD' | 'JPY'

    @meta.label 'Total'
    @db.amount.currency.ref 'currency'
    @db.column.precision 12, 2
    total: decimal
}
```

`.ref` names a field next to the amount. The sign follows when the user picks another currency.

::: warning A currency with fewer digits cuts the amount
When the user changes from euros to yen, `1,234.50` becomes `1,234`, and that is stored. It is not rounded, and nothing is converted. An amount that is loaded with its currency stays as it is stored.
:::

## Units

`@db.unit 'kg'` shows the unit behind the number, `@db.unit.ref 'weightUnit'` takes it from a field next to it:

```atscript
@meta.label 'Unit'
weightUnit: 'kg' | 'lb'

@meta.label 'Weight'
@db.unit.ref 'weightUnit'
weight?: decimal
```

A text that is no currency or unit goes in front with `@ui.form.prefix 'https://'` or behind with `@ui.form.suffix '%'`. Both work for texts and numbers, and win over the currency and the unit. With `.icon` they take the class of an [icon](/styling/icons).

## Digits

`@db.column.precision 12, 2` stands for 12 digits in all, 2 of them after the separator.

- **A `decimal` keeps two digits** unless its currency or `@db.column.precision` says something else. More digits are cut while typing, so a rate like `0.1234` needs `@db.column.precision 5, 4`.
- **The smaller number counts** when there is a currency too: euros with a precision of `12, 4` are typed with two digits.
- **Stored digits are not cut.** An amount that was stored as `"0.1234"` shows all its digits, unless `@db.column.precision` allows fewer.
- **A new amount is filled up:** `12` is stored as `"12.00"`.

The form does not check the number of digits in all. That is up to [your database](https://db.atscript.dev/api/exact-numbers#precision). For a smallest and a largest amount see [Limits of numbers](./validation#limits-of-numbers).

## The language of the user {#language}

Without a setting the separators follow the language of the browser. Name another one around your app:

::: vue

```vue
<!-- src/App.vue -->
<script setup lang="ts">
import { provideAsLocale } from "@atscript/vue-form";
import { ref } from "vue";
import OrderForm from "./OrderForm.vue";

const language = ref("de-DE");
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

- This is for forms. Tables have [their own setting](/tables/cells#cell-locale), as an app can use one without the other.
- The same call translates the built-in texts: [Language & Translations](/guide/i18n).
- **Always name the language when you render on the server.** The server has another one than the browser, and the page would change after it has loaded.

In a component of your own, `useAsLocale()` has the language and the texts. See [Your Own Field Component](./custom-components).

## Dates {#dates}

Inputs for dates and times are those of the browser. They show the format of the browser's language, not of the one above, and take the time zone of the computer. A field for another zone needs [your own component](./custom-components).

A date without a time, such as `"2027-01-15"`, is the same day for everybody. A moment, `number.timestamp` or `string.isoDate`, shows in the zone of each user.

## Next steps

- [Field Types](./field-types): what each input stores
- [Validation](./validation): smallest and largest values
- [Built-in Cells](/tables/cells): the same numbers in a table
