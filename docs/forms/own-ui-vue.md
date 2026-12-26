---
description: Write every element of a Vue form yourself, headless and without our components on the page - with composables for the data, the rules and the errors - for a design system or a custom look.
framework: vue
counterpart: /forms/own-ui-react
---

# Composables Only with Vue

You can write all elements of a form yourself, for example with the components of your design system. The composables keep the data, run the rules and find the texts. No component of ours that draws something is on the page, and you need no types map and no styles.

::: tip This is the most work
Often your own inputs in [the `types` map](./customization#all-fields-of-a-kind) are enough: write each one once, and every form uses it. To place our fields yourself, see [A Form in Your Own Layout](./own-ui).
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

`useAsField()` gives you what our components get as props, each value as a ref:

```vue
<!-- src/TextField.vue -->
<script setup lang="ts">
import { useAsField } from "@atscript/vue-form";
import type { FormFieldDef } from "@atscript/ui";
import { computed } from "vue";

type Text = string | null | undefined;
const props = defineProps<{ field: FormFieldDef; index?: number }>();

const own = useAsField<Text>(() => props.field);
const { model, emptiedValue, label, required, error, hidden, disabled, readonly } = own;
const { type, autocomplete, placeholder, inputId, errorId, onBlur } = own;
const text = computed({
  get: () => model.value ?? "",
  set: (typed) => (model.value = typed || (emptiedValue.value as Text)),
});
</script>

<template>
  <p v-if="!hidden">
    <label :for="inputId">
      {{ label }} {{ index !== undefined ? index + 1 : "" }} {{ required ? "*" : "" }}
    </label>
    <input
      :id="inputId"
      v-model="text"
      :type="type"
      :autocomplete="autocomplete"
      :placeholder="placeholder"
      :disabled="disabled"
      :readonly="readonly"
      :aria-required="required || undefined"
      :aria-invalid="!!error || undefined"
      :aria-describedby="error ? errorId : undefined"
      @blur="onBlur"
    />
    <em v-if="error" :id="errorId" role="alert">{{ error }}</em>
  </p>
</template>
```

What to do with each value is in [What the control has to do](./custom-components#the-props). The field belongs to the form as long as this component is on the page, and it renders alone: typing in one field does not render the others.

## An object

The fields in an object have to know where they are in the data. `useAsField()` of the object gives you its `position`, and `<AsFieldScope>` hands it on. It draws nothing:

```vue
<!-- src/ObjectFields.vue -->
<script setup lang="ts">
import { AsFieldScope, useAsField } from "@atscript/vue-form";
import { isObjectField, type FormFieldDef } from "@atscript/ui";
import TextField from "./TextField.vue";

const props = defineProps<{ field: FormFieldDef }>();
const { title, hidden, error, position } = useAsField(() => props.field);
</script>

<template>
  <fieldset v-if="!hidden && isObjectField(field)">
    <legend>{{ title }}</legend>
    <AsFieldScope :position="position">
      <TextField v-for="inner in field.objectDef.fields" :key="inner.path" :field="inner" />
    </AsFieldScope>
    <em v-if="error" role="alert">{{ error }}</em>
  </fieldset>
</template>
```

::: warning Without the position the values go to the wrong place
`city` is then a field of the order, not of `shipTo`. The same holds for a list, a tuple and a union.
:::

An optional object, `shipTo?: { … }`, is not there at first: `model` is then `undefined`. Show its fields with `v-if="model != null"`. `onToggleOptional?.(true)` switches it on, `false` off. For an optional input with a "Not set" of yours, write `v-if="model != null || switchedOn"`: the input stays while the user empties it.

## A list

`useAsArray()` has the rows, and takes the `position` too:

```vue
<!-- src/ListFields.vue -->
<script setup lang="ts">
import { AsFieldScope, useAsArray, useAsField } from "@atscript/vue-form";
import type { FormFieldDef } from "@atscript/ui";
import TextField from "./TextField.vue";

const props = defineProps<{ field: FormFieldDef }>();
const { title, hidden, error, position, singularLabel } = useAsField(() => props.field);
const list = useAsArray(() => props.field, { position });
const { itemKeys, canAdd, canRemove } = list;
</script>

<template>
  <fieldset v-if="!hidden">
    <legend>{{ title }}</legend>
    <AsFieldScope :position="position">
      <div v-for="(key, index) in itemKeys" :key="key">
        <TextField :field="list.getItemField(index, singularLabel)" :index="index" />
        <button type="button" :disabled="!canRemove" @click="list.removeItem(index)">Remove</button>
      </div>
    </AsFieldScope>
    <button type="button" :disabled="!canAdd" @click="list.addItem()">
      Add {{ singularLabel }}
    </button>
    <em v-if="error" role="alert">{{ error }}</em>
  </fieldset>
</template>
```

`useAsTuple(field, { position })` and `useAsUnion(field, { position })` work the same way. What they return, and how to keep the focus after "Remove", is in [Your Own Array, Union or Tuple](./own-structures).

## The page

```vue
<!-- src/OrderPage.vue -->
<script setup lang="ts">
import { createAsFormDef, useAsForm } from "@atscript/vue-form";
import { fieldOf } from "@atscript/ui";
import ListFields from "./ListFields.vue";
import ObjectFields from "./ObjectFields.vue";
import TextField from "./TextField.vue";
import { Order } from "./order.as";

const emit = defineEmits<{ save: [order: Order] }>();
const { def, formData } = createAsFormDef(Order);
const { onSubmit, formError, hiddenErrors, remountKey } = useAsForm({
  def: () => def,
  formData: () => formData,
  emits: { submit: (order) => emit("save", order) },
});
</script>

<template>
  <form :key="remountKey" method="post" novalidate @submit.prevent="onSubmit">
    <TextField :field="fieldOf(def, 'product')" />
    <ObjectFields :field="fieldOf(def, 'shipTo')" />
    <ListFields :field="fieldOf(def, 'serials')" />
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

`useAsField()` works in the components below the one that calls `useAsForm()`, not in that one itself.

An app needs one such component for each kind of field that it uses. When a form comes from a server, you do not know its fields by name: go through `def.fields`, with `field.path` as the `key`, and choose the component by `field.type`.

## Focus the first error

After a submit with errors, the focus should be at the first one. Your inputs have `aria-invalid`, and that finds it. Give the form `ref="root"`, and add `error` to its `emits`:

```ts fragment
const root = useTemplateRef<HTMLFormElement>("root");
const { onSubmit, formError, hiddenErrors, remountKey } = useAsForm({
  def: () => def,
  formData: () => formData,
  emits: { submit: (order) => emit("save", order), error: focusFirstError },
});

async function focusFirstError() {
  await nextTick(); // the errors are on the page now
  root.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
}
```

## Composables for the hard parts

| For                                                    | Composable                                                                                  |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| numbers and amounts, written as in the user's language | [`useAsNumber`, `useAsDecimalInput`](/api/vue-form-controls#inputs)                         |
| dates and times                                        | [`useAsDate`](/api/vue-form-controls#useasdate-options)                                     |
| a checkbox for a value that may be missing             | [`useAsTriStateCheckbox`](/api/vue-form-controls#useastristatecheckbox)                     |
| a menu that opens and closes                           | [`useAsDropdown`](/api/vue-form-controls#useasdropdown)                                     |
| a record from your server, with a search               | [`useAsValueHelp`](/api/vue-form-controls#useasvaluehelp)                                   |
| the fields of an object that are not hidden            | [`useAsVisibleFields`](/api/vue-form#composables-custom-container-renderers)                |
| "Not set", for an optional field                       | `optional`, `switchedOn` and `onToggleOptional` of [`useAsField`](/api/vue-form#useasfield) |
| sections that open and close                           | [`useAsNestedSectionsStore`](/api/vue-form#useasnestedsections)                             |
| where the focus goes when a row or an input goes away  | [Focus](/api/vue-form-controls#focus)                                                       |

They draw nothing, and take what `useAsField()` returns. A number:

```ts fragment
type Amount = number | null | undefined;
const { model, emptiedValue, onBlur } = useAsField<Amount>(() => props.field);
const { displayValue, setFromInput } = useAsNumber({
  modelValue: () => model.value,
  onCommit: (value) => (model.value = value ?? (emptiedValue.value as Amount)),
});
```

Show `displayValue`, and call `setFromInput()` at the event `change`, not at `input`: what is half typed, such as `1,` on the way to `1,5`, then stays.

A record from your server:

```ts fragment
const { model, valueHelp, onBlur, position } = useAsField(() => props.field);
const { results, searchText, selectItem } = useAsValueHelp({
  info: valueHelp.value!,
  model,
  onBlur,
  position,
});
```

## Next steps

- [A Form in Your Own Layout](./own-ui): reset, a busy form, a dialog
- [Your Design, Our Logic](/guide/your-design): a form with one question at a time
- [All composables](/api/vue-form)
