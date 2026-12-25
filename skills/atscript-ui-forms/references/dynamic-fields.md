# Fields that depend on others

An annotation `@ui.form.fn.…` holds a small function as text. It runs again when a value changes that it has read.

## Install

`npm install @atscript/ui-fns`, `uiFnsPlugin()` of `@atscript/ui-fns/plugin` in `atscript.config`, and once, before the first form, in the server entry too when pages render there:

```ts
import { installDynamicResolver } from "@atscript/ui-fns";

installDynamicResolver();
```

**Without the call nothing is reported**: hidden fields show, computed values stay empty, `@ui.form.validate` does not run.

## What a function gets

Above a field `(v, data, context, entry, t)`, above the interface of the form (`title`, `description`, `submit.text`, `submit.disabled`, `submit.hidden`) `(data, context, t)`.

| Argument  | Is                                                                                                                                         |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `v`       | the value of the field                                                                                                                     |
| `data`    | the **whole** form, also for a field in a section or in a row of a list                                                                    |
| `context` | `formContext` of the form, else `{}`. Functions see no variables of your app                                                               |
| `entry`   | what the form knows of the field: `name`, `field` (its path), `type`, `component`, `optional`, `hidden`, `disabled`, `readonly`, `options` |
| `t`       | `t("Hello {name}", { name })`: a text in the language of the user                                                                          |

**Values can be missing:** `data.pieces ?? 0`, `data.shipTo?.city`. A `decimal` is a text: `Number(data.price ?? 0)`. An [amount in cents](fields.md#amounts-in-cents) is the stored number, and a function returns whole cents: `Math.round((data.net ?? 0) * 1.19)`.

The names (`hidden`, `readonly`, `value`, `options`, `label`, `attr`, …) with what each returns: [annotations.md](../../atscript-ui/references/annotations.md#forms-functions). A function wins over the fixed annotation; classes and styles add up. A field with an `attr` of its own does not get those of its type.

## Show, lock, compute

```atscript
export interface OrderLine {
    @meta.label 'Pieces'
    pieces: number.int

    @meta.label 'Price'
    price: decimal
}

export interface Order {
    @meta.label 'Gift wrap'
    gift: boolean

    @meta.label 'Message'
    @ui.form.fn.hidden '(v, data) => !data.gift'
    message?: string

    @meta.label 'Lines'
    lines: OrderLine[]

    @meta.label 'Total'
    @meta.readonly
    @db.amount.currency 'EUR'
    @ui.form.fn.value '(v, data) => data.lines.reduce((sum, line) => sum + (line.pieces ?? 0) * Number(line.price ?? 0), 0).toFixed(2)'
    total: decimal

    @ui.form.fn.value '(v, data) => data.lines.length + " lines"'
    summary: ui.paragraph
}
```

- A hidden field keeps its value and is still checked: [validation.md](validation.md#hidden-fields).
- **`fn.value` with `@meta.readonly` follows the others and is sent; without it, it is only the start value.** `ui.paragraph` only shows. The server computes a total again.
- `fn.value` that gives `NaN` counts as empty.

## Other options

```atscript
export interface Delivery {
    @meta.label 'Country'
    country: 'NL' | 'DE'

    @meta.label 'City'
    @ui.form.fn.options '(v, data, context) => context.cities[data.country]'
    @ui.form.validate '(v, data, context, entry) => entry.options.some((o) => o.key === v) || "Choose a city"'
    city: ui.select
}
```

It returns `{ key, label }[]` or texts. **After a change of the country the old city stays in the data**, though the select is empty: the rule refuses it, and the server should too.

The cities come from the page. Vue: `createAsFormDef(Delivery, context)` and `:form-context="context"`; React: `useAsFormDef(Delivery, { context })` and `formContext={context}`. Both places: the first is for start values. In a workflow the server fills it with `@wf.context.pass`.

## Texts

A returned text is translated when it is exactly one of the app's texts. So write whole sentences with placeholders, `t("{count} of 500", { count: v ? v.length : 0 })`, never `"Hello " + name`. Do not return data as a text. `fn.value` and `fn.attr` are never translated: use `t` there.

## A function that throws

`fn.value` leaves the field empty until it succeeds; every other function keeps its last result. In the first render there is none: in Vue the field is left out and `app.config.errorHandler` gets the error (without a handler, Vue throws it in development and the form is gone); in React it goes to the error boundary.

## Security

- The text becomes code with `new Function`. Never put a text of a user there, never store functions that users write. A type from a server brings its functions along: only from servers you trust.
- A strict Content-Security-Policy needs `'unsafe-eval'` in `script-src`. If that is not possible, do without `@ui.form.fn.*`, `@ui.table.fn.*` and `@ui.form.validate`.
- Hidden and locked fields protect nothing.
