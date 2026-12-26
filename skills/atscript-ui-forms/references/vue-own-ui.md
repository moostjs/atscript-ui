# Vue: a form without our components

Composables keep the data, run the rules and find the texts; every element is yours. No `types`, no styles. Often less work: your inputs in [`types`](customization.md), or our fields in [your layout](own-ui.md).

```atscript
// src/order.as
export interface Order {
    @meta.label 'Product'
    @meta.required 'Which product?'
    product: string

    @meta.label 'Ship to'
    shipTo: {
        @meta.label 'City'
        city: string
    }

    @meta.label 'Serial numbers'
    @ui.form.label.singular 'serial number'
    serials: string[]
}
```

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

| #   | Rule                                                                                                                                                                                                                                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **One component for each field, with one `useAsField(() => props.field)`.** The field belongs to the form while it is on the page, and renders alone. What to do with each value: [customization.md](customization.md#what-the-control-has-to-do).                                                                  |
| 2   | **Each value is a ref**: `error.value` in the script, `error` in the template after destructuring. `onBlur`, `displayText`, `onAction` are functions, `position` is a plain object. Many at once: `const own = reactive(useAsField(field))`.                                                                        |
| 3   | **`<AsFieldScope :position="position">` around the fields of an object, list, tuple or union.** Without it they read and write at the wrong place.                                                                                                                                                                  |
| 4   | **In the component that calls `useAsField` itself pass `{ position }`** to `useAsArray`, `useAsTuple`, `useAsUnion(field, { position })`, `useAsVisibleFields`, `useAsData`, `useAsFieldScope`, `useAsOptionalField`, and `position` to `useAsValueHelp`. In a component that `<AsField>` renders it is not needed. |
| 5   | `useAsField()` works only below the component that calls `useAsForm()`.                                                                                                                                                                                                                                             |
| 6   | A component that shows another field later needs `:key="field.path"`.                                                                                                                                                                                                                                               |
| 7   | An optional object: fields only with `v-if="model != null"`; `onToggleOptional?.(true)` switches it on. An optional input with a "Not set": `v-if="model != null \|\| switchedOn"`: else the input goes while the user empties it.                                                                                  |
| 8   | A field that you leave out is still checked: show `hiddenErrors`.                                                                                                                                                                                                                                                   |
| 9   | A form from a server: go through `def.fields` with `:key="field.path"` and choose the component by `field.type`.                                                                                                                                                                                                    |
| 10  | After a reset the fields start anew with `:key="remountKey"` around them.                                                                                                                                                                                                                                           |
| 11  | `useAsField({ path, getValue, setValue, rules })` is for a value that is not in the type: [customization.md](customization.md#a-value-that-is-not-in-the-type).                                                                                                                                                     |

## Focus the first error

`emits: { submit, error: focusFirstError }` and `ref="root"` on the form:

```ts fragment
async function focusFirstError() {
  await nextTick();
  root.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
}
```

## Composables for the hard parts

| For                                      | Composable                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| numbers, amounts, dates                  | `useAsNumber` (`setFromInput` at `change`, not `input`), `useAsDecimalInput`, `useAsDate`, with `useAsField<Amount>(…)` (`type Amount = number \| null \| undefined`), `modelValue: () => model.value` and `onCommit: (value) => (model.value = value ?? (emptiedValue.value as Amount))`: [customization.md](customization.md#numbers-dates-passwords) |
| a choice                                 | `options` of `useAsField`, with `optKey`, `optLabel`, `optionValue` of `@atscript/ui`                                                                                                                                                                                                                                                                   |
| a checkbox that may be unset             | `useAsTriStateCheckbox`                                                                                                                                                                                                                                                                                                                                 |
| a record                                 | `useAsValueHelp({ info: valueHelp.value!, model, onBlur, position })`: `searchText`, `results`, `selectItem(row)`. Keys of the list: the combobox of Reka UI                                                                                                                                                                                            |
| menu below a button                      | `useAsDropdown(containerRef)`: `isOpen`, `toggle`, `close`, `select`                                                                                                                                                                                                                                                                                    |
| focus after "Remove", "Add", at a dialog | `removeRowKeepingFocus`, `useAsFocusFirstAfter`; [own-ui.md](own-ui.md#a-dialog-of-your-own)                                                                                                                                                                                                                                                            |
