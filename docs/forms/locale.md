# Locale & Currency

Decimal separators, thousands grouping, currency symbols, and date/time
formatting all key off a single BCP-47 locale string, which the app provides once.

## Provide once at the shell

::: vue

`provideAsLocale(getter)` takes a function that returns a BCP-47 locale (or
`undefined`). Wire it from your app prefs / user-settings reactive source:

```vue
<script setup lang="ts">
import { computed } from "vue";
import { provideAsLocale } from "@atscript/vue-form";
import { provideCellLocale, useAppPrefs } from "@atscript/vue-table";
import { clientFactory } from "@/api/client-factory";

const { prefs } = useAppPrefs({ url: "/api/db/_presets", clientFactory });

// Forms — drives decimal separator, currency symbol, AsDate/AsDatetime formatting.
provideAsLocale(() => prefs.value.language);

// Tables — same source, separate provider for the table side.
provideCellLocale(
  computed(() => ({
    language: prefs.value.language,
    timezone: prefs.value.timezone,
  })),
);
</script>

<template>
  <div>
    <SidebarNav />
    <main><slot /></main>
  </div>
</template>
```

Two providers because forms and tables intentionally don't depend on each
other — both read from the same source on the host side.

`useAsLocale()` returns `{ locale: ComputedRef<string | undefined>, t }`. When no
provider is present (`undefined`), built-in components fall back to the
browser's runtime locale via `new Intl.NumberFormat(undefined, ...)`.

The same provider sets the language of the built-in texts ("Add item",
"Clear filters", …) — `provideAsLocale(getter, translate?)`; `t` reads them.
See [Language & Translations](/guide/i18n).

:::

::: react

Put `<AsLocaleProvider>` around the app:

```tsx
import { AsLocaleProvider } from "@atscript/react-form";
import { useState, type ReactNode } from "react";

export function AppShell({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState("de-DE");
  return (
    <AsLocaleProvider locale={language}>
      <select value={language} onChange={(event) => setLanguage(event.target.value)}>
        <option value="de-DE">Deutsch</option>
        <option value="en-US">English</option>
      </select>
      {children}
    </AsLocaleProvider>
  );
}
```

`useAsLocale()` returns `{ locale, t }`. Without a provider, or without its
`locale`, numbers and dates follow the browser. With server rendering, always
name the locale: a server has another one than the browser.

The same provider sets the language of the built-in texts ("Add item",
"Not set", …); `t` reads them. See [Language & Translations](/guide/i18n).

:::

## Inside a custom field

::: vue

```vue
<script setup lang="ts">
import { computed } from "vue";
import { useAsLocale, type TAsComponentProps } from "@atscript/vue-form";

const props = defineProps<TAsComponentProps<number | null | undefined>>();
const { locale } = useAsLocale();

const formatted = computed(() => {
  if (props.model.value == null) return "";
  return new Intl.NumberFormat(locale.value ?? undefined).format(props.model.value);
});
</script>
```

:::

::: react

```tsx
import { useAsLocale, type TAsComponentProps } from "@atscript/react-form";

export function ReadOnlyNumber({ value, className }: TAsComponentProps<number>) {
  const { locale } = useAsLocale();
  if (value === undefined) return null;
  return <output className={className}>{new Intl.NumberFormat(locale).format(value)}</output>;
}
```

For an input that is read and written this way there are
[`useAsNumberInput`, `useAsDecimal` and `useAsDate`](/api/react-form#inputs).

:::

The same source feeds the built-in `AsNumber`, `AsDecimal`, `AsDate`,
`AsDatetime`, and `AsTime` defaults — they all read `useAsLocale()` internally.

## Currency

Two annotations declare a decimal field as a currency amount.

### Static currency

```atscript
@meta.label 'Price'
@db.amount.currency 'USD'
@db.column.precision 10, 2
price: decimal
```

`AsDecimal` renders the locale-narrow currency symbol as a prefix adornment,
clamps display scale to the currency's natural decimals (USD → 2, JPY → 0),
and stores the canonical decimal string honoring `@db.column.precision`.

### Currency from a sibling

```atscript
@meta.label 'Currency'
currencyCode: string

@meta.label 'Amount'
@db.amount.currency.ref 'currencyCode'
@db.column.precision 10, 2
amount: decimal
```

Now the same field renders `$1,234.50`, `€1.234,50`, or `¥1235` depending on
what `currencyCode` resolves to in the same record. Useful for multi-currency
invoices.

The resolved `currencyCode` and `prefix` flow through `TAsComponentProps`:

| Prop           | Holds                                                |
| -------------- | ---------------------------------------------------- |
| `currencyCode` | The symbolic identifier (`'USD'`, `'EUR'`, …)        |
| `prefix`       | The locale-aware narrow symbol (`'$'`, `'€'`, `'¥'`) |
| `scale`        | Effective fractional digits (currency-clamped)       |

They follow the sibling: change its value and the prefix updates.

## Units of measure

`@db.unit` is the unitless counterpart of `@db.amount.currency`. It paints the
unit code as a **suffix adornment**:

```atscript
@meta.label 'Weight'
@db.unit 'kg'
@db.column.precision 6, 2
weight: decimal

speedUnit: string

@meta.label 'Speed'
@db.unit.ref 'speedUnit'
speed: decimal
```

The `unitCode` and `suffix` props on `TAsComponentProps` carry the same string
when resolved from a unit annotation.

## Precision and scale

`@db.column.precision precision, scale` caps storage:

- `precision` = total significant digits
- `scale` = maximum fractional digits

`AsDecimal` reads both — outgoing values are padded to `scale`, and the input
shows and edits at the currency's digits capped at `scale`
([`resolveMeasurement`](/api/ui#misc-utilities), the table cells' rule too).
A stored digit is never cut on display or edit: a value
holding more digits shows and edits with them, up to `scale` — or all of them
without `@db.column.precision` — so `0.1234` in a `USD` field stays `0.1234`; a
new value pads to the currency's `2`. A switch to a currency with fewer digits
on an existing amount re-rounds it to them (`10.99` → `10` for `JPY`); a record
loaded with its currency keeps its amount as stored.

Without `@db.amount.currency`, only the scale matters for the form:

```atscript
@meta.label 'Tax rate'
@db.column.precision 5, 4
taxRate: decimal
```

Renders with 4 fractional digits regardless of locale.

## Date and time

`AsDate`, `AsDatetime`, and `AsTime` use the resolved locale for formatting:

```atscript
@meta.label 'Published'
publishedAt?: number.timestamp
```

A timestamp field (`number.timestamp`) routes through `datetime` in the default
types map, as does a `string.isoDate` (a `string.date` routes through
`date`); pair with `@ui.form.type 'date'` to get a date-only renderer. A new
form leaves it unset (see
[`createFormData`](/api/ui#createformdata-type-resolver)).

The locale is the language only, not the timezone. Form
date inputs use the runtime timezone by default; pass an explicit timezone via
`@ui.form.attr` or a custom `AsDate` swap if you need a fixed one.

Forms and tables read a stored date the same way, and a date-only value
(`2026-10-05`) shows the same day in every zone — see
[`toDate`](/api/ui#misc-utilities) for which values follow the zone.

::: vue

## Tables, briefly

The table side has its own provider, `provideCellLocale`, exported from
`@atscript/vue-table`. It carries `{ language, timezone }`. Wire both from the
same source at the shell — see [Table cells](/tables/cells).

:::

## Worked example — multi-currency line item

```atscript
@meta.label 'Line item'
export interface LineItem {
    @meta.label 'Description'
    description: string

    @meta.label 'Currency'
    @ui.form.options 'USD'
    @ui.form.options 'EUR'
    @ui.form.options 'GBP'
    @ui.form.options 'JPY'
    @ui.form.grid.colSpan 'third'
    currencyCode: ui.select

    @meta.label 'Unit price'
    @db.amount.currency.ref 'currencyCode'
    @db.column.precision 12, 2
    @ui.form.grid.colSpan 'third'
    unitPrice: decimal

    @meta.label 'Quantity'
    @db.unit 'pcs'
    @ui.form.grid.colSpan 'third'
    quantity: number

    @meta.label 'Weight'
    @db.unit.ref 'weightUnit'
    weight?: decimal

    @meta.label 'Weight unit'
    @ui.form.options 'kg'
    @ui.form.options 'lb'
    weightUnit?: ui.select
}
```

With the locale `de-DE`, `unitPrice` reads as `€ 1.234,50`. Switch the currency dropdown to `'JPY'` and
it becomes `¥ 1235` — display scale drops to 0, no fractional digits.

## Next steps

- [Field types](/forms/field-types) — built-in renderers and their adornments

::: vue

- [Custom components](/forms/custom-components) — call `useAsLocale` inside your own widget
- [Table cells](/tables/cells) — `provideCellLocale` and per-cell formatting

:::

::: react

- [Custom components](/forms/custom-components-react) — a widget of your own

:::
