---
description: Write every element of a Vue form yourself, headless and without our components on the page - and keep the data, the rules and the errors - for a design system, a custom look or a phone app.
framework: vue
counterpart: /forms/own-ui-react
---

# Only Your Markup with Vue

You can write all elements of a form yourself, for example with the components of your design system. `useAsForm()` runs the form. `<AsField>` stands for one field: **it draws no element itself**, but gives your component all that the form knows about the field. You need no styles of ours.

::: tip Not every field needs its own component
Write one component for each **kind** of field that your app uses. All forms share them. To use our fields in a layout of yours, see [A Form in Your Own Layout](./own-ui).
:::

This order is the example of the page:

```atscript
// src/order.as
export interface Order {
    @meta.label 'Product'
    @meta.required 'Which product?'
    product: string

    @meta.label 'Ship to'
    shipTo: {
        @meta.label 'Street'
        street: string

        @meta.label 'City'
        city: string
    }

    @meta.label 'Serial numbers'
    @ui.form.label.singular 'serial number'
    serials: string[]
}
```

## A field

The component of a field gets its value, its texts, its error and its state as props:

```vue
<!-- src/TextField.vue -->
<script setup lang="ts">
import type { TAsComponentProps } from "@atscript/vue-form";

type Text = string | null | undefined;
const props = defineProps<TAsComponentProps<Text>>();

function write(event: Event) {
  const text = (event.target as HTMLInputElement).value;
  props.model.value = text || (props.emptiedValue as Text);
}
</script>

<template>
  <p v-show="!hidden">
    <label :for="inputId">
      {{ label }} {{ arrayIndex !== undefined ? arrayIndex + 1 : "" }} {{ required ? "*" : "" }}
    </label>
    <input
      :id="inputId"
      :value="model.value ?? ''"
      :type="type"
      :autocomplete="autocomplete"
      :placeholder="placeholder"
      :disabled="disabled"
      :readonly="readonly"
      :aria-required="required || undefined"
      :aria-invalid="!!error || undefined"
      :aria-describedby="error ? errorId : undefined"
      @input="write"
      @blur="onBlur"
    />
    <em v-if="error" :id="errorId" role="alert">{{ error }}</em>
  </p>
</template>
```

What to do with each value is in [What the control has to do](./custom-components#the-props).

## An object

The component of an object gets its description as `field`, and puts an `<AsField>` for each field in it. These know where they are in the data:

```vue
<!-- src/ObjectFields.vue -->
<script setup lang="ts">
import { AsField, useAsVisibleFields, type TAsComponentProps } from "@atscript/vue-form";
import { isObjectField } from "@atscript/ui";

const props = defineProps<TAsComponentProps>();
const fields = useAsVisibleFields(() =>
  props.field && isObjectField(props.field) ? props.field.objectDef.fields : [],
);
</script>

<template>
  <fieldset v-show="!hidden">
    <legend>{{ title }}</legend>
    <AsField v-for="inner in fields" :key="inner.path" :field="inner" />
    <em v-if="error" role="alert">{{ error }}</em>
  </fieldset>
</template>
```

## A list

`useAsArray()` has the rows, and functions that add and remove them:

```vue
<!-- src/ListFields.vue -->
<script setup lang="ts">
import { AsField, useAsArray, type TAsComponentProps } from "@atscript/vue-form";
import type { FormArrayFieldDef } from "@atscript/ui";

const props = defineProps<TAsComponentProps>();
const list = useAsArray(props.field as FormArrayFieldDef);
const { arrayValue, itemKeys, canAdd, canRemove } = list;
</script>

<template>
  <fieldset v-show="!hidden">
    <legend>{{ title }}</legend>
    <div v-for="(_, index) in arrayValue" :key="itemKeys[index]">
      <AsField :field="list.getItemField(index, singularLabel)" :array-index="index" />
      <button type="button" :disabled="!canRemove" @click="list.removeItem(index)">Remove</button>
    </div>
    <button type="button" :disabled="!canAdd" @click="list.addItem()">
      Add {{ singularLabel }}
    </button>
    <em v-if="error" role="alert">{{ error }}</em>
  </fieldset>
</template>
```

`useAsTuple()` and `useAsUnion()` work the same way. What they return, and how to keep the focus after "Remove", is in [Your Own Array, Union or Tuple](./own-structures).

## The page

`types` says which of your components draws which kind of field. Ours are not in it:

```vue
<!-- src/OrderPage.vue -->
<script setup lang="ts">
import { AsField, createAsFormDef, useAsForm } from "@atscript/vue-form";
import { fieldOf } from "@atscript/ui";
import ListFields from "./ListFields.vue";
import ObjectFields from "./ObjectFields.vue";
import TextField from "./TextField.vue";
import { Order } from "./order.as";

const emit = defineEmits<{ save: [order: Order] }>();
const types = { text: TextField, object: ObjectFields, array: ListFields };
const { def, formData } = createAsFormDef(Order);
const { onSubmit, formError, hiddenErrors, remountKey } = useAsForm({
  def: () => def,
  formData: () => formData,
  types: () => types,
  emits: { submit: (order) => emit("save", order) },
});
</script>

<template>
  <form :key="remountKey" novalidate @submit.prevent="onSubmit">
    <AsField :field="fieldOf(def, 'product')" />
    <AsField :field="fieldOf(def, 'shipTo')" />
    <AsField :field="fieldOf(def, 'serials')" />
    <p v-if="formError || hiddenErrors.length" role="alert">
      {{ formError }}
      <template v-for="error in hiddenErrors" :key="error.path">
        {{ error.label }}: {{ error.message }}
      </template>
    </p>
    <button type="submit">Save</button>
  </form>
</template>
```

To show all fields in a loop, take `<AsIterator :def="def" />`. It draws nothing itself either. If a form has a kind of field that is missing in `types`, a notice in its place names it: the [names of all kinds](/api/vue-form#tastypecomponents).

## Composables for the hard parts

| For                                                    | Composable                                                                                            |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| numbers and amounts, written as in the user's language | [`useAsNumber`, `useAsDecimalInput`](/api/vue-form-controls#inputs)                                   |
| dates and times                                        | [`useAsDate`](/api/vue-form-controls#useasdate-options)                                               |
| a record from your server, with a search               | [`useAsValueHelp`](/api/vue-form-controls#useasvaluehelp)                                             |
| a menu that opens and closes                           | [`useAsDropdown`](/api/vue-form-controls#useasdropdown)                                               |
| "Not set", for an optional field                       | [`useAsOptionalField`](/api/vue-form#useasoptionalfield-field), the props `optional` and `switchedOn` |
| sections that open and close                           | [`useAsNestedSectionsStore`](/api/vue-form#useasnestedsections)                                       |
| where the focus goes when a row or an input goes away  | [Focus](/api/vue-form-controls#focus)                                                                 |

They draw nothing.

## Next steps

- [A Form in Your Own Layout](./own-ui): reset, a busy form, a dialog
- [Your Design, Our Logic](/guide/your-design): a form with one question at a time
- [All composables](/api/vue-form)
