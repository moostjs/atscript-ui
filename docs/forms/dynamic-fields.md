---
description: Fields that depend on other fields - show, hide or lock a field, compute a value, offer other options - with small functions written into the type, and what they mean for security.
---

# Dynamic Fields

Show the gift message only for a gift, add up the lines, offer the cities of the chosen country: a field can depend on the rest of the form. You write a small function into the type, in an annotation that starts with `@ui.form.fn.`:

```atscript
@meta.label 'Gift wrap'
gift: boolean

@meta.label 'Message'
@ui.form.fn.hidden '(v, data) => !data.gift'
message?: string
```

The function runs again whenever a value changes that it has read.

::: danger These functions are code
The browser turns the text of the annotation into code. Never put a text there that a user has written, and load types only from servers you trust. See [Security](#security).
:::

## Install the resolver {#install-the-resolver}

The functions come with a package of their own:

```bash
npm install @atscript/ui-fns
```

Add its plugin to the [configuration of the compiler](https://atscript.dev/packages/typescript/configuration), so that it knows the annotations:

```js
// atscript.config.js
import ts from "@atscript/typescript";
import uiFnsPlugin from "@atscript/ui-fns/plugin";
import uiPlugin from "@atscript/ui/plugin";

export default {
  rootDir: "src",
  plugins: [ts(), uiPlugin(), uiFnsPlugin()],
};
```

And call this once, in the file that starts your app, before the first form:

```ts
// src/main.ts
import { installDynamicResolver } from "@atscript/ui-fns";

installDynamicResolver();
```

::: warning Without this call the functions are ignored, without a message
Hidden fields show, computed values stay empty, and rules in `@ui.form.validate` do not run. When you render on the server, call it in the entry file of the server too.
:::

## What a function gets {#scope-passed-to-every-function}

It is called with `(v, data, context, entry, t)`. Leave out what you do not need at the end.

| Argument  | What it is                                                                                                                                    |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `v`       | the value of the field                                                                                                                        |
| `data`    | the data of the whole form, also for a field inside a section or a list                                                                       |
| `context` | what [your page gives to the form](#values-from-your-page), else `{}`                                                                         |
| `entry`   | what the form knows about the field: `name`, `field` (its path), `type`, `component`, `optional`, `hidden`, `disabled`, `readonly`, `options` |
| `t`       | [a text in the user's language](#texts-in-the-users-language)                                                                                 |

A function above the type itself, such as for the title, is called with `(data, context, t)`.

**A value can be missing.** An empty number is `undefined`, and so is an optional object. Write `data.pieces ?? 0` and `data.shipTo?.city`. A `decimal` is a text: `Number(data.price ?? 0)`.

**An amount in [cents](./locale#cents) is the stored number,** `1999` for €19.99. A function that computes such an amount returns cents too, as a whole number: `Math.round((data.net ?? 0) * 1.19)`.

## Show or hide {#show-or-hide}

```atscript
// src/gift.as
export interface Order {
    @meta.label 'Gift wrap'
    gift: boolean

    @meta.label 'Message'
    @ui.form.fn.hidden '(v, data) => !data.gift'
    @ui.form.validate '(v, data) => !data.gift || !!v || "Write a message"'
    message: string
}
```

- **A hidden field keeps its value, and the value is sent.** When the user writes a message and then unchecks the gift, the order still has the message. Ignore it on the server, where `gift` is `false`.
- **A hidden field is still checked.** With `@meta.required` a hidden empty message would stop the submit, and the message would show above the button. So put the condition into [a rule](./validation), as above.

`@ui.form.fn.disabled` and `@ui.form.fn.readonly` lock a field in the same way.

## Compute a value {#computed-values}

`@ui.form.fn.value` with `@meta.readonly` is a value that always follows the others:

```atscript
// src/totals.as
export interface OrderLine {
    @meta.label 'Pieces'
    pieces: number.int

    @meta.label 'Price'
    price: decimal
}

export interface Order {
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

`total` is sent with the order, `summary` only shows.

::: warning Compute it again on the server
The value comes from the browser, where a user can change anything. Do not charge a total that a form has sent.
:::

**Without `@meta.readonly`** the function only gives the start value: in a new form, after a reset, and in a line that the user adds. Then the field belongs to the user.

## Other options {#options}

```atscript
// src/delivery.as
export interface Delivery {
    @meta.label 'Country'
    country: 'NL' | 'DE'

    @meta.label 'City'
    @ui.form.fn.options '(v, data, context) => context.cities[data.country]'
    @ui.form.validate '(v, data, context, entry) => entry.options.some((o) => o.key === v) || "Choose a city"'
    city: ui.select
}
```

The function returns a list of `{ key, label }`, or of texts that are both. With `description` an option has [a sentence that explains it](./choices#descriptions), with `group` a [heading above it](./choices#groups).

::: warning The old choice stays in the data
When the user picks a city and then another country, the dropdown is empty, but the data still has the old city and would be sent. The rule above refuses it. Your server should do the same.
:::

## Values from your page {#values-from-your-page}

A function sees only its arguments, not the variables of your app. Give it what it needs as the context of the form. The cities from above:

::: vue

```vue
<!-- src/DeliveryForm.vue -->
<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { Delivery } from "./delivery.as";

const context = {
  cities: {
    NL: [{ key: "ams", label: "Amsterdam" }],
    DE: [{ key: "ber", label: "Berlin" }],
  },
};
const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Delivery, context);

function save(delivery: Delivery) {
  console.log(delivery);
}
</script>

<template>
  <AsForm :def="def" :form-data="formData" :form-context="context" :types="types" @submit="save" />
</template>
```

`createAsFormDef()` gets the context too, for functions that make the start values.

:::

::: react

```tsx
// src/delivery-form.tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { Delivery } from "./delivery.as";

const types = createDefaultTypes();
const context = {
  cities: {
    NL: [{ key: "ams", label: "Amsterdam" }],
    DE: [{ key: "ber", label: "Berlin" }],
  },
};

export function DeliveryForm({ save }: { save: (delivery: Delivery) => void }) {
  const { def, formData } = useAsFormDef(Delivery, { context });
  return (
    <AsForm def={def} formData={formData} formContext={context} types={types} onSubmit={save} />
  );
}
```

`useAsFormDef()` gets the context too, for functions that make the start values.

:::

In a [workflow](/workflows/context), the server fills the context.

## All functions {#all-functions}

- **Above a field:** `hidden`, `disabled`, `readonly`, `value`, `options`, `label`, `description`, `hint`, `placeholder`, `classes`, `styles`, and `attr` with the name of the attribute first: `@ui.form.fn.attr 'data-state', '(v) => v'`.
- **Above the type:** `title`, `description`, `submit.text`, `submit.disabled` and `submit.hidden`.

Each stands behind `@ui.form.fn.` and wins over the annotation with a fixed value. A field with an `attr` of its own does not get those of its type, so repeat them. Classes and styles add up. What each one takes is in [Form Annotations](./annotations).

For the header of a [section](./nested-objects), write `@ui.form.fn.label` at the field, or `@ui.form.fn.title` above the interface of the object, which wins. Both get the five arguments of a field, and `v` is the object.

## Texts in the user's language {#texts-in-the-users-language}

A text that a function returns is translated when it is exactly one of [your translated texts](/guide/i18n). For a text with a value in it, use `t` with a placeholder:

```atscript
@meta.label 'Note'
@ui.form.fn.hint '(v, data, context, entry, t) => t("{count} of 500 characters", { count: v ? v.length : 0 })'
note?: string
```

- **Write whole sentences.** `"Hello " + name` matches no translation, `t("Hello {name}", { name })` does.
- **Do not return data as a text.** A function that returns the name of a customer shows the translation, if a customer has the name of one of your texts. Put it into a placeholder.
- **Values and attributes are never translated**, as they are data. Use `t` in `fn.value` and `fn.attr`.

Types that a server sends are translated there, see [Translations on the Server](/guide/i18n-server).

## When a function throws

The rest of the form goes on working.

- **`fn.value`:** a read-only field gets its value as soon as the function succeeds. An editable field starts empty. The console names the field.
- **Any other function** keeps its last result, and works again as soon as it succeeds.
- **In the first render** there is no last result.

::: vue

The field is then left out of the form. Your `app.config.errorHandler` gets all these errors. Without such a handler, Vue throws them again while you develop, and then the whole form is missing.

:::

::: react

Then the error goes to the error boundary around the form. See [Functions That Throw or Render Without End](/guide/react-errors#when-a-function-throws).

:::

## Security {#security}

The text of an annotation becomes code with `new Function`. In a type of your own project that is as safe as the rest of your code. But:

- **A type that a server sends brings its functions along**, and your page runs them. This is so for tables, action forms and workflows. Connect them only to servers you trust.
- **Never store functions that users write**, in a database or elsewhere, to put them into a type. Whoever writes there could run code in the browser of everybody else.
- **A strict Content-Security-Policy blocks them.** [`script-src`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src) has to allow `'unsafe-eval'`. If your policy cannot, do without `@ui.form.fn.*`, `@ui.table.fn.*` and `@ui.form.validate` on that page.
- **They do not protect anything.** A hidden or locked field can be changed by whoever knows how. What a user may write is for [your server](https://db.atscript.dev/http/field-access) to decide.

## Next steps

- [Validation](./validation): rules that compare fields
- [Actions](./actions): the submit button and others
- [Bundle Size](/guide/bundle-optimization): what the package adds
