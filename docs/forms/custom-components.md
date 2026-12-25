---
description: Write your own component for a form field in Vue or React - value, emptied field, read-only, labels and errors, several inputs as one value, and access to other fields.
---

# Your Own Field Component

A field component gets everything the form knows about its field as props: the value, the label, the error, whether it is read-only. You write the control, and the form does the rest. When you need one and where to register it is in [What You Can Replace](./customization).

## A control with a label and an error {#in-the-field-shell}

A note with a counter of its characters:

::: vue

```vue
<!-- src/NoteInput.vue -->
<script setup lang="ts">
import { AsFieldShell, type TAsComponentProps } from "@atscript/vue-form";

type Text = string | null | undefined;
const props = defineProps<TAsComponentProps<Text>>();

function write(event: Event) {
  const text = (event.target as HTMLTextAreaElement).value;
  props.model.value = text || (props.emptiedValue as Text);
}
</script>

<template>
  <AsFieldShell v-bind="$props">
    <textarea
      :id="inputId"
      :value="model.value ?? ''"
      :placeholder="placeholder"
      :disabled="disabled"
      :readonly="readonly"
      :aria-required="required || undefined"
      :aria-invalid="!!error || undefined"
      :aria-describedby="ariaDescribedBy"
      @input="write"
      @blur="onBlur"
    />
    <template v-if="maxLength" #after-input>
      <small>{{ model.value?.length ?? 0 }} of {{ maxLength }}</small>
    </template>
  </AsFieldShell>
</template>
```

:::

::: react

```tsx
// src/note-input.tsx
import { AsFieldShell, useAsTextInput, type AsComponentProps } from "@atscript/react-form";

type Text = string | null | undefined;

export function NoteInput(props: AsComponentProps<string | null>) {
  const { value, onChange, emptiedValue, maxLength } = props;
  const write = (text: string) => onChange(text || (emptiedValue as Text));
  return (
    <AsFieldShell
      {...props}
      afterInput={maxLength && <small>{`${value?.length ?? 0} of ${maxLength}`}</small>}
    >
      <textarea
        {...useAsTextInput(value, write).inputProps}
        id={props.inputId}
        placeholder={props.placeholder}
        disabled={props.disabled}
        readOnly={props.readonly}
        aria-required={props.required || undefined}
        aria-invalid={!!props.error || undefined}
        aria-describedby={props.ariaDescribedBy}
        onBlur={props.onBlur}
      />
    </AsFieldShell>
  );
}
```

`useAsTextInput` keeps the text whole while somebody writes Japanese, Chinese or an accent. Take it for every input of text.

:::

Name the component at the field, and give the form the component under this name:

```atscript
// src/order.as
export interface Order {
    @meta.label 'Note'
    @ui.form.component 'note'
    @expect.maxLength 200, 'Too long'
    note?: string
}
```

::: vue

```vue
<!-- src/OrderForm.vue -->
<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import NoteInput from "./NoteInput.vue";
import { Order } from "./order.as";

const types = createDefaultTypes();
const components = { note: NoteInput };
const { def, formData } = createAsFormDef(Order);
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" :components="components" />
</template>
```

:::

::: react

```tsx
// src/order-form.tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { NoteInput } from "./note-input";
import { Order } from "./order.as";

const types = createDefaultTypes();
const components = { note: NoteInput };

export function OrderForm() {
  const { def, formData } = useAsFormDef(Order);
  return <AsForm def={def} formData={formData} types={types} components={components} />;
}
```

Write `types`, `components` and the field components outside of `OrderForm`. A component that is made while rendering is another one each time, and the input loses the focus at every key.

:::

`<AsFieldShell>` is the frame of our own inputs: the label, the description, the error or the hint, and the buttons to unset or remove the field. It takes the props of the field as they are.

An `<input>`, `<select>` or `<textarea>` inside it looks like ours by itself. For other elements there are the classes of Vunor, such as `i8-bare` for [the look of an input](https://vunor.atscript.dev/guide/forms): see [Styles for Your Own Markup](/styling/own-markup).

::: warning Pass on only the props of the field
What else you pass to `<AsFieldShell>` can become an attribute in the HTML of the page: in Vue every other prop, in React each `data-…` and `aria-…`. Do not pass a password or a token this way.
:::

## What the control has to do {#the-props}

::: vue

| Prop                                               | What to do with it                                                                                                           |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `model.value`                                      | show it, and write the new value into it. It can be `undefined` or `null`                                                    |
| `emptiedValue`                                     | write this when the user empties the control. It is [`undefined`, `null`, `""` or `false`](./optional-fields#emptied-inputs) |
| `onBlur`                                           | call it when the focus leaves the control. It runs the rules, and the form emits `change` if the value is another one        |
| `disabled`, `readonly`                             | let the user change nothing. The form does not refuse a write                                                                |
| `inputId`, `ariaDescribedBy`, `required`, `error`  | for `id` and the `aria-…` attributes, as above. The label, the error and a screen reader find the control by them            |
| `placeholder`, `options`, `maxLength`, `prefix`, … | what the annotations say. [The whole list](/api/vue-form#tascomponentprops-v)                                                |

Declare all props with `TAsComponentProps`, also those you do not use: Vue writes a prop that you did not declare into the HTML. What `@ui.form.attr 'rows', '6'` names arrives as a prop too, if you declare it.

:::

::: react

| Prop                                               | What to do with it                                                                                                                        |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `value`                                            | show it. It can be `undefined` or `null`                                                                                                  |
| `onChange`                                         | call it with the new value                                                                                                                |
| `emptiedValue`                                     | give this to `onChange` when the user empties the control. It is [`undefined`, `null`, `""` or `false`](./optional-fields#emptied-inputs) |
| `onBlur`                                           | call it when the focus leaves the control. It runs the rules, and the `onChange` of the form is called if the value is another one        |
| `disabled`, `readonly`                             | let the user change nothing. The form does not refuse a write                                                                             |
| `inputId`, `ariaDescribedBy`, `required`, `error`  | for `id` and the `aria-…` attributes, as above. The label, the error and a screen reader find the control by them                         |
| `placeholder`, `options`, `maxLength`, `prefix`, … | what the annotations say. [The whole list](/api/react-form#ascomponentprops-v)                                                            |

What `@ui.form.attr 'rows', '6'` names arrives as a prop too.

:::

- **Lists and objects:** write a new one, `[...tags, tag]`. A change inside the old one is not noticed.
- **An amount in [cents](./locale#cents)** comes as a text in euros, `"19.99"`, and you write the same. The form stores `1999`.
- **"Not set":** the frame shows it by itself where the form is in the [technical mode](./optional-fields#technical-mode-the-tri-state).
- **The width:** one element in the frame fills the row. With several next to each other, set their widths yourself.

## Several inputs, one value {#a-control-of-several-elements}

The color of a ribbon, as radio buttons. The colors and their names come from the type:

```atscript
// src/order.as
export interface Order {
    @meta.label 'Ribbon'
    @ui.form.component 'ribbon'
    @ui.literalLabel 'crimson', 'Red'
    @ui.literalLabel 'seagreen', 'Green'
    @ui.literalLabel 'navy', 'Blue'
    ribbon?: 'crimson' | 'seagreen' | 'navy'
}
```

::: vue

```vue
<!-- src/RibbonPicker.vue -->
<script setup lang="ts">
import { AsFieldShell, type TAsComponentProps } from "@atscript/vue-form";
import { optKey, optLabel } from "@atscript/ui";

defineProps<TAsComponentProps<string | null | undefined>>();
</script>

<template>
  <AsFieldShell v-bind="$props" hide-empty-placeholder>
    <template #header>
      <span :id="inputId" class="as-field-label">{{ label }}</span>
    </template>
    <div
      class="as-radio-group"
      role="radiogroup"
      :aria-labelledby="inputId"
      :aria-required="required || undefined"
      :aria-readonly="readonly || undefined"
      :aria-invalid="!!error || undefined"
      :aria-describedby="ariaDescribedBy"
    >
      <label v-for="option in options" :key="optKey(option)">
        <input
          v-model="model.value"
          type="radio"
          :name="path"
          :value="optKey(option)"
          :disabled="disabled || (readonly && model.value !== optKey(option))"
          @change="onBlur"
          @blur="onBlur"
        />
        <span :style="{ color: optKey(option) }" aria-hidden="true">●</span>
        {{ optLabel(option) }}
      </label>
    </div>
  </AsFieldShell>
</template>
```

:::

::: react

```tsx
// src/ribbon-picker.tsx
import { AsFieldShell, optKey, optLabel, type AsComponentProps } from "@atscript/react-form";

export function RibbonPicker(props: AsComponentProps<string | null>) {
  const { value, onChange, onBlur, options, inputId, path, disabled, readonly } = props;
  const title = (
    <span id={inputId} className="as-field-label">
      {props.label}
    </span>
  );
  return (
    <AsFieldShell {...props} hideEmptyPlaceholder renderHeader={() => title}>
      <div
        className="as-radio-group"
        role="radiogroup"
        aria-labelledby={inputId}
        aria-required={props.required || undefined}
        aria-readonly={readonly || undefined}
        aria-invalid={!!props.error || undefined}
        aria-describedby={props.ariaDescribedBy}
      >
        {options?.map((option) => {
          const color = optKey(option);
          return (
            <label key={color}>
              <input
                type="radio"
                name={path}
                checked={value === color}
                disabled={disabled || (readonly && value !== color)}
                onChange={() => {
                  onChange(color);
                  onBlur();
                }}
                onBlur={onBlur}
              />
              <span style={{ color }} aria-hidden="true">
                ●
              </span>{" "}
              {optLabel(option)}
            </label>
          );
        })}
      </div>
    </AsFieldShell>
  );
}
```

:::

- **Take real inputs** where you can: the arrow keys, Tab and the screen reader work without your code.
- **The title is no `<label>` here.** A click on a label would choose the first color. The group is named by `aria-labelledby`.
- **`path` is the name of the radio buttons.** `name` is the same in each line of a list, and all lines would be one group.
- **A radio button ignores `readonly`**, so all but the chosen one are disabled.

For a group of checkboxes, call `onBlur` once, when the user has left all of them:

::: vue

[`useAsGroupUse()`](/api/vue-form-controls#useasgroupuse) does it: `const { groupProps } = useAsGroupUse(() => props.onBlur())`, and `v-bind="groupProps"` on the element around them.

:::

::: react

[`useAsGroupUse()`](/api/react-form-controls#helpers-for-controls) does it: `const { groupProps } = useAsGroupUse(props.onBlur)`, and `{...groupProps}` on the element around them.

:::

## Numbers, dates and secrets {#text-inputs}

Some inputs are hard to get right by hand. Take our part for the text in the input, and write the rest yourself:

:::: vue

| For                                                      | Take                                                                                                                                 |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| a number or an amount, written as in the user's language | [`useAsNumber`](/api/vue-form-controls#useasnumber-options), [`useAsDecimalInput`](/api/vue-form-controls#useasdecimalinput-options) |
| a date                                                   | [`useAsDate`](/api/vue-form-controls#useasdate-options)                                                                              |
| a number that is selected when the input gets the focus  | [`@focus="selectOnFocus"`](/api/vue-form-controls#selectonfocus)                                                                     |
| the user's language                                      | [`useAsLocale()`](/api/vue-form#useaslocale-provideaslocale-getter)                                                                  |

::: warning A password or a one-time code
Bind it with `v-model`, not with `:value`. Vue writes `:value` into the HTML, where a script that records the page can read it.
:::

::::

:::: react

| For                                                      | Take                                                                       |
| -------------------------------------------------------- | -------------------------------------------------------------------------- |
| a number or an amount, written as in the user's language | [`useAsNumberInput`, `useAsDecimalInput`](/api/react-form-controls#inputs) |
| a date                                                   | [`useAsDate`](/api/react-form-controls#inputs)                             |
| a number that is selected when the input gets the focus  | [`onFocus={selectOnFocus}`](/api/react-form-controls#focus)                |
| the user's language                                      | [`useAsLocale()`](/api/react-form#useaslocale)                             |

::: warning A password or a one-time code
React writes the `value` of an input into the HTML, where a script that records the page can read it. Give `useAsTextInput` the props of the field as third argument, `useAsTextInput(value, write, props)`: it knows such a field by its `type` and `autocomplete`, and keeps the text out of the HTML.
:::

::::

## Read and fill other fields {#useasdata}

A postcode that finds its city. The input is ours, only leaving it does more:

::: vue

`useAsData()` reads and writes the other fields of the form:

```vue
<!-- src/ZipInput.vue -->
<script setup lang="ts">
import { AsInput, useAsData, type TAsComponentProps } from "@atscript/vue-form";

const props = defineProps<TAsComponentProps<string | null | undefined>>();
const { siblingValue, setSibling } = useAsData();
const city = siblingValue<string>("city");

async function leave() {
  props.onBlur();
  const zip = props.model.value;
  if (!zip || city.value || props.readonly) return;
  const answer = await fetch(`/api/cities/${encodeURIComponent(zip)}`);
  const found = answer.ok && (await answer.text());
  // the user may have gone on typing
  if (found && !city.value && props.model.value === zip) setSibling("city", found);
}
</script>

<template>
  <AsInput v-bind="{ ...$props, onBlur: leave }" />
</template>
```

- `siblingValue("city")` and `setSibling("city", …)` mean the field next to this one, in the same object or the same line of a list. `getValueAt("shipTo.city")` and `setValueAt("shipTo.city", …)` take the whole path.

:::

::: react

`useAsSibling()` reads and writes the field next to this one:

```tsx
// src/zip-input.tsx
import { AsInput, useAsSibling, type AsComponentProps } from "@atscript/react-form";
import { useRef } from "react";

export function ZipInput(props: AsComponentProps<string | null>) {
  const [city, setCity] = useAsSibling<string>("city");
  const now = useRef({ zip: props.value, city });
  now.current = { zip: props.value, city };

  async function leave() {
    props.onBlur();
    const zip = props.value;
    if (!zip || city || props.readonly) return;
    const answer = await fetch(`/api/cities/${encodeURIComponent(zip)}`);
    const found = answer.ok && (await answer.text());
    // the user may have gone on typing
    if (found && !now.current.city && now.current.zip === zip) setCity(found);
  }
  return <AsInput {...props} onBlur={leave} />;
}
```

- `useAsSibling("city")` means the field in the same object or the same line of a list. `useAsValueAt("shipTo.city")` takes the whole path.

:::

- A write counts as an edit of the user: the field loses its old error, [change tracking](./change-tracking) sees it, and the form reports the change.
- Write only fields of the type. Others are not checked, and nobody sees them.
- A choice from a table that fills other fields needs no code: [`@ui.valueHelp.fill`](./reference-bindings#a-pick-fills-other-fields-ui-valuehelp-fill).

## Without the frame {#bare-root-skipping-asfieldshell}

A sum, a picture or a heading needs no label and no error. Then three things of the frame are yours: the class, the style, and `hidden`.

::: vue

```vue
<!-- src/OrderTotal.vue -->
<script setup lang="ts">
import type { TAsComponentProps } from "@atscript/vue-form";

const props = defineProps<TAsComponentProps<string | undefined>>();
</script>

<template>
  <p v-show="!hidden" :class="props.class" :style="props.style">
    To pay: <strong>{{ displayText() }} {{ currencyCode }}</strong>
  </p>
</template>
```

:::

::: react

```tsx
// src/order-total.tsx
import { useTracked, type AsComponentProps } from "@atscript/react-form";

export function OrderTotal(props: AsComponentProps<string>) {
  const { className, style, hidden, displayText, currencyCode } = props;
  const text = useTracked(displayText);
  if (hidden) return null;
  return (
    <p className={className} style={style}>
      To pay:{" "}
      <strong>
        {text} {currencyCode}
      </strong>
    </p>
  );
}
```

:::

- The class has the width and the place of the field in the [grid](./grid-layout). Without it, the field is one column wide.
- `displayText()` is the value as a read-only field shows it: "Yes", the label of a choice, the name of a customer. Call it only where the text shows, because it may [ask the server](./reference-texts#in-a-component-of-your-own).

## A value that is not in the type {#useasfield}

"I accept the terms" is not a part of the order, but the form must not go without it. Such a control takes part in the submit and the reset:

::: vue

```vue
<!-- src/TermsCheck.vue -->
<script setup lang="ts">
import { useAsField } from "@atscript/vue-form";
import { ref } from "vue";

const accepted = ref(false);
const { model, error, onBlur } = useAsField<boolean>({
  path: () => "terms",
  getValue: () => accepted.value,
  setValue: (value) => (accepted.value = value),
  rules: [(value) => value || "Please accept the terms"],
  resetValue: false,
});
</script>

<template>
  <p>
    <label>
      <input
        v-model="model"
        type="checkbox"
        :aria-invalid="!!error || undefined"
        :aria-describedby="error ? 'terms-error' : undefined"
        @blur="onBlur"
      />
      I accept the terms
    </label>
    <em v-if="error" id="terms-error" role="alert">{{ error }}</em>
  </p>
</template>
```

Put it into the form, for example into the slot [`#form.after`](./customization#around-the-fields).

:::

::: react

```tsx
// src/terms-check.tsx
import { useAsCustomField } from "@atscript/react-form";
import { useState } from "react";

export function TermsCheck() {
  const [accepted, setAccepted] = useState(false);
  const { error, onBlur } = useAsCustomField<boolean>({
    path: "terms",
    value: accepted,
    onChange: (value) => setAccepted(!!value),
    rules: [(value) => value || "Please accept the terms"],
    resetValue: false,
  });
  return (
    <p>
      <label>
        <input
          type="checkbox"
          checked={accepted}
          aria-invalid={!!error || undefined}
          aria-describedby={error ? "terms-error" : undefined}
          onChange={(event) => setAccepted(event.target.checked)}
          onBlur={onBlur}
        />{" "}
        I accept the terms
      </label>
      {error && (
        <em id="terms-error" role="alert">
          {error}
        </em>
      )}
    </p>
  );
}
```

Put it into the form, for example with [`renderAfter`](./customization#around-the-fields).

:::

The value is not in the data of the submit. Send it yourself, and check it on the server too.

## Try it before you ship it

1. Type, clear the control, and look at the data: is it the [empty value](./optional-fields#emptied-inputs) you want?
2. Use it with the keyboard only. Does Tab reach it, and leave it?
3. Set `@meta.readonly`, then `@ui.form.disabled`: nothing may change the value.
4. Set `@ui.form.hidden`: it is gone.
5. Submit it empty with `@meta.required`: the error stands at the control, and a screen reader reads it with the label.

## Next steps

- [Components That Hold Fields](./container-components): an address on one line, tabs
- [Your Own Array, Union or Tuple](./own-structures)
- [What You Can Replace](./customization)
