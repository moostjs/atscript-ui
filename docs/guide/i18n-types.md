---
description: Translate the labels, hints, options and rule messages that you wrote into .as files - for types that your app imports, and for types that a server sends.
---

# Texts of Your Types

The labels, hints and messages in your `.as` files are texts in one language. How they get translated depends on where the form has its type from.

## Types compiled into the client {#types-compiled-into-the-client}

A form of an imported type, `import { Order } from "./order.as"`, translates its texts when it renders. It asks the function that you gave with [the locale](./i18n#provideaslocale-getter-translate), and **the text itself is the id**:

```atscript
@meta.label 'Due'
@meta.required 'When is it due?'
due: string.date
```

```ts
const de = {
  Due: "Fällig am",
  "When is it due?": "Wann ist sie fällig?",
};
```

There is nothing to switch on. A text without a translation stays as you wrote it. A server that [translates types](https://atscript.dev/packages/typescript/i18n#serving-a-translated-type) uses the same ids, so one file of translations serves both.

These texts are translated:

- `@meta.label`, `@meta.description`, and the messages of `@meta.required` and `@expect.*`
- `@ui.form.placeholder`, `@ui.form.hint`, `@ui.form.prefix`, `@ui.form.suffix`, `@ui.form.label.singular`, `@ui.form.submit.text`
- the labels of `@ui.form.options`, `@ui.literalLabel` and `@ui.form.action`, and the sentence of `@ui.literalLabel`
- the results of [`@ui.form.fn.*`](/forms/dynamic-fields#texts-in-the-users-language), and the labels of [routes made from models](/tables/model-routes)

**The values of options are never translated**: `'open'` stays `'open'` in your data. So does a select that shows the bare values. Give them labels: [Choices, Lists and Tags](/forms/choices).

::: warning Do not change a type to translate it
A type is one object for all forms, and on a server for all users.
:::

## Types that a server sends {#served-types}

A [table](/tables/), a workflow and the form of a table action get their type from the server, in the language of the request. The library marks such a type as translated, so that nothing is translated twice.

If you read a type yourself, use `deserializeServedType` for it, which sets the same mark:

```ts
import { Client } from "@atscript/db-client";
import { createFormDef, deserializeServedType } from "@atscript/ui";

const client = new Client("/api/orders", { locale: "de" });
const meta = await client.meta();
const def = createFormDef(deserializeServedType(meta.type));
```

If a translated type reaches you in another way, for example through [`client.getActionForm()`](https://db.atscript.dev/http/client-actions#get-action-form) in a dialog of your own, call `markServedType(type)` on it.

## A served form in another language {#a-served-form-in-another-language}

A form with a type of the server does not follow a switch of the language. Read the type again, and give the form the new definition with the same data. The form keeps what was typed, the focus and its errors.

::: vue

```vue
<script setup lang="ts">
import { Client } from "@atscript/db-client";
import { deserializeServedType } from "@atscript/ui";
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { shallowRef, watch } from "vue";

const props = defineProps<{ locale: string }>();

const types = createDefaultTypes();
const form = shallowRef<ReturnType<typeof createAsFormDef>>();

watch(
  () => props.locale,
  async (locale) => {
    const meta = await new Client("/api/orders", { locale }).meta();
    if (locale !== props.locale) return;
    const { def, formData } = createAsFormDef(deserializeServedType(meta.type));
    // Another definition with the data of the first one
    form.value = { def, formData: form.value?.formData ?? formData };
  },
  { immediate: true },
);
</script>

<template>
  <AsForm v-if="form" :def="form.def" :form-data="form.formData" :types="types" />
</template>
```

:::

::: react

```tsx
import { Client } from "@atscript/db-client";
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { deserializeServedType } from "@atscript/ui";
import { useEffect, useState } from "react";

const types = createDefaultTypes();

export function NewOrder({ locale }: { locale: string }) {
  const [type, setType] = useState<TAtscriptAnnotatedType>();
  useEffect(() => {
    let current = true;
    void new Client("/api/orders", { locale }).meta().then((meta) => {
      if (current) setType(deserializeServedType(meta.type));
    });
    return () => {
      current = false;
    };
  }, [locale]);
  return type && <OrderFields type={type} />;
}

function OrderFields({ type }: { type: TAtscriptAnnotatedType }) {
  const { def, formData } = useAsFormDef(type, { dataKey: "/api/orders/new" });
  return <AsForm def={def} formData={formData} types={types} />;
}
```

`dataKey` says what the data belongs to. With the same key as before, another `type` keeps the data; without a key it starts with new data. Name the source and the record in it, such as `/api/orders/17`. The forms of two servers can have the same fields, and what was typed is for one of them.

:::

The form stays the same one when the type has the same name and the same fields. An input whose options have changed is made anew.

## In your own components

A component of yours that shows a text of the type translates it with `useAsModelTexts()`:

::: vue

```vue
<script setup lang="ts">
import { type FormFieldDef, META_LABEL, fieldText } from "@atscript/ui";
import { useAsModelTexts } from "@atscript/vue-form";

defineProps<{ field: FormFieldDef }>();
const modelT = useAsModelTexts();
</script>

<template>
  <b>{{ fieldText(field.prop, META_LABEL, modelT()) }}</b>
</template>
```

:::

::: react

```tsx
import { type FormFieldDef, META_LABEL, fieldText } from "@atscript/ui";
import { useAsModelTexts } from "@atscript/react-form";

export function Title({ field }: { field: FormFieldDef }) {
  const modelT = useAsModelTexts();
  return <b>{fieldText(field.prop, META_LABEL, modelT)}</b>;
}
```

:::

In a form with a served type there is nothing to translate, and `fieldText` gives the text as it came. The labels of union variants have [a function of their own](/api/ui-forms).

## Next steps

- [Language & Translations](./i18n): the locale and the built-in texts
- [Translations on the Server](./i18n-server): how a server translates types
