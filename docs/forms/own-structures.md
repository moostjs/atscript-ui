---
description: Your own component for a list, a choice between shapes, or a fixed number of values in a Vue or React form - adding, removing and switching from the package, the markup from you.
---

# Your Own Array, Union or Tuple

Lists, unions and tuples are sections in the form. You can show them in another way, and still use our functions that add a line, find the shape of a stored value, or keep to the limits of the type.

How to register a component is in [What You Can Replace](./customization#one-field). `<AsField>` then tells it where in the data it is. A component that calls `useAsField()` itself passes the `position` on: [Composables Only](./own-ui-vue#a-list) with Vue, [Hooks Only](./own-ui-react#a-list) with React.

## A line of a list {#an-item}

Often the list is fine, and only its lines are too high. Name a component above the type of the line:

```atscript
// src/order.as
@ui.form.component 'order-line'
export interface OrderLine {
    @meta.label 'Product'
    @meta.required 'Which product?'
    product: string

    @meta.label 'Pieces'
    @expect.min 1, 'At least one'
    pieces: number.int
}

export interface Order {
    @meta.label 'Lines'
    @ui.form.label.singular 'line'
    lines: OrderLine[]
}
```

::: vue

```vue
<!-- src/OrderLineRow.vue -->
<script setup lang="ts">
import { AsField, useAsVisibleFields, type TAsComponentProps } from "@atscript/vue-form";
import { isObjectField } from "@atscript/ui";

const props = defineProps<TAsComponentProps>();
const fields = useAsVisibleFields(() =>
  props.field && isObjectField(props.field) ? props.field.objectDef.fields : [],
);
</script>

<template>
  <div
    v-show="!hidden"
    :class="props.class"
    :style="[props.style, { display: 'flex', gap: '1em' }]"
    role="group"
    :aria-label="`${title} ${(arrayIndex ?? 0) + 1}`"
  >
    <div v-for="inner in fields" :key="inner.path">
      <AsField :field="inner" />
    </div>
    <button v-if="onRemove" type="button" :disabled="!canRemove" @click="onRemove">
      {{ removeLabel ?? "Remove" }}
    </button>
  </div>
</template>
```

:::

::: react

```tsx
// src/order-line-row.tsx
import {
  AsField,
  isObjectField,
  useAsVisibleFields,
  type AsComponentProps,
} from "@atscript/react-form";

export function OrderLineRow(props: AsComponentProps) {
  const { field, title, arrayIndex = 0, onRemove, canRemove, removeLabel } = props;
  const fields = useAsVisibleFields(isObjectField(field) ? field.objectDef.fields : undefined);
  return (
    <div
      hidden={props.hidden}
      className={props.className}
      style={{ ...props.style, display: "flex", gap: "1em" }}
      role="group"
      aria-label={`${title} ${arrayIndex + 1}`}
    >
      {fields.map((inner) => (
        <div key={inner.path}>
          <AsField field={inner} />
        </div>
      ))}
      {onRemove && (
        <button type="button" disabled={!canRemove} onClick={onRemove}>
          {removeLabel ?? "Remove"}
        </button>
      )}
    </div>
  );
}
OrderLineRow.readsValue = false;
```

:::

- The header, the add button and the limits stay ours. When the list may not lose a line, or is locked, `canRemove` is `false`.
- A button of your own for each line goes in here too, such as "Check stock". The data of the line is `model.value` in Vue and `value` in React. An [action](./actions#actions-that-do-not-run) does not work in a line.
- After a line is removed, the focus is on the add button.

## A whole list {#an-array}

The addresses for a copy of the invoice, as a plain list:

```atscript
// src/invoice.as
export interface Invoice {
    @meta.label 'Send a copy to'
    @ui.form.label.singular 'address'
    @ui.form.component 'plain-list'
    @expect.maxLength 5, 'At most five'
    copyTo: string.email[]
}
```

::: vue

`useAsArray()` has the items, and functions that add and remove them:

```vue
<!-- src/PlainList.vue -->
<script setup lang="ts">
import {
  AsField,
  removeRowKeepingFocus,
  useAsArray,
  useAsFocusFirstAfter,
  type TAsComponentProps,
} from "@atscript/vue-form";
import { useTemplateRef } from "vue";

const props = defineProps<TAsComponentProps>();
const list = useAsArray(props.field!);
const { arrayValue, itemKeys, canAdd, canRemove } = list;
const { rootRef, runAndFocusNew } = useAsFocusFirstAfter();
const lines = useTemplateRef<HTMLElement>("lines");
const addButton = useTemplateRef<HTMLElement>("addButton");

const remove = (index: number) =>
  removeRowKeepingFocus(() => list.removeItem(index), index, {
    rows: () => [...(lines.value?.children ?? [])],
    removeButton: (line) => line.querySelector<HTMLElement>(":scope > button"),
    addButton: () => addButton.value,
  });
</script>

<template>
  <fieldset
    v-show="!hidden"
    ref="rootRef"
    :class="props.class"
    :style="props.style"
    :aria-describedby="error ? errorId : undefined"
  >
    <legend>{{ title }}</legend>
    <ol ref="lines">
      <li v-for="(_, index) in arrayValue" :key="itemKeys[index]">
        <AsField :field="list.getItemField(index, singularLabel)" :array-index="index" />
        <button type="button" :disabled="!canRemove" @click="remove(index)">Remove</button>
      </li>
    </ol>
    <button
      ref="addButton"
      type="button"
      :disabled="!canAdd"
      @click="runAndFocusNew(() => list.addItem())"
    >
      Add {{ singularLabel }}
    </button>
    <p v-if="error" :id="errorId" role="alert">{{ error }}</p>
  </fieldset>
</template>
```

- Use `itemKeys[index]` as the `key`. It stays with its item when another one is removed.

:::

::: react

`useAsArray()` has the rows, and functions that add and remove them:

```tsx
// src/plain-list.tsx
import {
  AsField,
  focusNewFocusableAfter,
  removeRowKeepingFocus,
  useAsArray,
  type AsComponentProps,
} from "@atscript/react-form";
import { useRef } from "react";

export function PlainList(props: AsComponentProps) {
  const itemName = props.singularLabel;
  const { rows, canAdd, canRemove, addItem } = useAsArray(props.field, { itemName });
  const list = useRef<HTMLOListElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const focus = {
    rows: () => [...(list.current?.children ?? [])],
    removeButton: (row: Element) => row.querySelector<HTMLElement>(":scope > button"),
    addButton: () => addButton.current,
  };
  return (
    <fieldset
      hidden={props.hidden}
      className={props.className}
      style={props.style}
      aria-describedby={props.error ? props.errorId : undefined}
    >
      <legend>{props.title}</legend>
      <ol ref={list}>
        {rows.map((row) => (
          <li key={row.key}>
            <AsField field={row.field} arrayIndex={row.index} />
            <button
              type="button"
              disabled={!canRemove}
              onClick={() => void removeRowKeepingFocus(row.remove, row.index, focus)}
            >
              Remove
            </button>
          </li>
        ))}
      </ol>
      <button
        ref={addButton}
        type="button"
        disabled={!canAdd}
        onClick={() =>
          void focusNewFocusableAfter(
            () => addItem(),
            () => list.current,
          )
        }
      >
        Add {itemName}
      </button>
      {props.error && (
        <p id={props.errorId} role="alert">
          {props.error}
        </p>
      )}
    </fieldset>
  );
}
PlainList.readsValue = false;
```

- Use `row.key` as the `key`. It stays with its row when another one is removed.

:::

- **`canAdd` and `canRemove`** follow `@expect.maxLength` and `@expect.minLength`, and are `false` in a locked list. Adding and removing then do nothing.
- **`addItem()`** gives the new item its [start values](./arrays#values-of-a-new-item). In a list of [several shapes](./arrays#lists-of-several-shapes), `addItem(1)` adds the second one.
- **`addLabel` and `removeLabel`** are the texts of the [annotations](./arrays#button-texts), in the language of the app.
- **The focus** is your part, because the elements are yours. `removeRowKeepingFocus()` puts it on the remove button of the next item, else of the one before, else on "Add". Without it, somebody on a keyboard starts again at the top of the page.
- **`string[][]`** has no input of ours. A component for it reads and writes the whole value.

## A union {#a-union}

The ways to pay as radio buttons, and the fields of the chosen one below:

```atscript
// src/payment.as
@meta.label 'Card'
export interface Card {
    @ui.form.hidden
    kind: 'card'

    @meta.label 'Name on the card'
    holder: string
}

@meta.label 'Invoice'
export interface ByInvoice {
    @ui.form.hidden
    kind: 'invoice'

    @meta.label 'VAT number'
    vat: string
}

export interface Checkout {
    @meta.label 'Payment'
    @ui.form.component 'shape-choice'
    payment: Card | ByInvoice
}
```

::: vue

```vue
<!-- src/ShapeChoice.vue -->
<script setup lang="ts">
import {
  AsIterator,
  useAsLocale,
  useAsModelTexts,
  useAsUnion,
  variantLabel,
  type TAsComponentProps,
} from "@atscript/vue-form";
import { isObjectField } from "@atscript/ui";

const props = defineProps<TAsComponentProps>();
const { unionField, localUnionIndex, innerField, changeVariant, optionalEnabled } =
  useAsUnion(props);
const { t } = useAsLocale();
const texts = useAsModelTexts();
</script>

<template>
  <fieldset
    v-show="!hidden"
    :class="props.class"
    :style="props.style"
    :aria-describedby="error ? errorId : undefined"
  >
    <legend>{{ title }}</legend>
    <label v-for="(variant, index) in unionField?.unionVariants" :key="index">
      <input
        type="radio"
        :name="path"
        :checked="optionalEnabled && index === localUnionIndex"
        :disabled="disabled || readonly"
        @change="changeVariant(index)"
      />
      {{ variantLabel(variant, t, texts()).replace(/^\d+\. /, "") }}
    </label>
    <div
      v-if="optionalEnabled && innerField && isObjectField(innerField)"
      :key="localUnionIndex"
      class="as-form-grid"
    >
      <AsIterator :def="innerField.objectDef" />
    </div>
    <p v-if="error" :id="errorId" role="alert">{{ error }}</p>
  </fieldset>
</template>
```

:::

::: react

```tsx
// src/shape-choice.tsx
import {
  AsFieldScope,
  AsIterator,
  isObjectField,
  useAsLocale,
  useAsModelTexts,
  useAsUnion,
  variantLabel,
  type AsComponentProps,
} from "@atscript/react-form";

export function ShapeChoice(props: AsComponentProps) {
  const union = useAsUnion(props.field);
  const { variants, currentIndex, changeVariant, innerField, isSet, position } = union;
  const { t } = useAsLocale();
  const texts = useAsModelTexts();
  return (
    <fieldset
      hidden={props.hidden}
      className={props.className}
      style={props.style}
      aria-describedby={props.error ? props.errorId : undefined}
    >
      <legend>{props.title}</legend>
      {variants.map((variant, index) => (
        <label key={index}>
          <input
            type="radio"
            name={props.path}
            checked={isSet && index === currentIndex}
            disabled={props.disabled || props.readonly}
            onChange={() => changeVariant(index)}
          />{" "}
          {variantLabel(variant, t, texts).replace(/^\d+\. /, "")}
        </label>
      ))}
      {isSet && innerField && isObjectField(innerField) && (
        <AsFieldScope key={currentIndex} position={position}>
          <div className="as-form-grid">
            <AsIterator def={innerField.objectDef} />
          </div>
        </AsFieldScope>
      )}
      {props.error && (
        <p id={props.errorId} role="alert">
          {props.error}
        </p>
      )}
    </fieldset>
  );
}
ShapeChoice.readsValue = false;
```

:::

- A stored value opens with [its shape](./unions#variant-detection), and what was typed in a shape is there again after switching back.
- For shapes that are single values, such as `string | number`, show `innerField` with `<AsField>`. In an optional union, `editing` keeps the input on the page while the user empties it: `optionalEnabled || editing` in Vue, `isSet || editing` in React.
- `variantLabel()` is the name of a shape in the language of the app, with a number in front: "1. Card". The example takes the number away.
- A shape that is [one fixed value](./unions#fixed-values), such as `'not_yet'`, has a `fixedValue`. Show no input for it: `changeVariant()` has written the value. In Vue it is `unionField.value?.unionVariants[localUnionIndex.value]?.fixedValue`, in React `variants[currentIndex]?.fixedValue`; for any other shape it is `undefined`.

## A tuple {#a-tuple}

The size of a parcel on one line. Types with a label name the inputs:

```atscript
// src/parcel.as
@meta.label 'Length'
export type Length = number

@meta.label 'Width'
export type Width = number

@meta.label 'Height'
export type Height = number

export interface Parcel {
    @meta.label 'Size in cm'
    @ui.form.component 'one-line'
    size: [Length, Width, Height]
}
```

::: vue

```vue
<!-- src/OneLine.vue -->
<script setup lang="ts">
import { AsField, useAsTuple, type TAsComponentProps } from "@atscript/vue-form";

const props = defineProps<TAsComponentProps>();
const { itemFields } = useAsTuple(props.field!);
</script>

<template>
  <fieldset
    v-show="!hidden"
    :class="props.class"
    :style="props.style"
    :aria-describedby="error ? errorId : undefined"
  >
    <legend>{{ title }}</legend>
    <div style="display: flex; gap: 1em">
      <div v-for="position in itemFields" :key="position.path">
        <AsField :field="position" />
      </div>
    </div>
    <p v-if="error" :id="errorId" role="alert">{{ error }}</p>
  </fieldset>
</template>
```

:::

::: react

```tsx
// src/one-line.tsx
import { AsField, useAsTuple, type AsComponentProps } from "@atscript/react-form";

export function OneLine(props: AsComponentProps) {
  const { positions } = useAsTuple(props.field);
  return (
    <fieldset
      hidden={props.hidden}
      className={props.className}
      style={props.style}
      aria-describedby={props.error ? props.errorId : undefined}
    >
      <legend>{props.title}</legend>
      <div style={{ display: "flex", gap: "1em" }}>
        {positions.map(({ field, arrayIndex }) => (
          <div key={field.path}>
            <AsField field={field} arrayIndex={arrayIndex} />
          </div>
        ))}
      </div>
      {props.error && (
        <p id={props.errorId} role="alert">
          {props.error}
        </p>
      )}
    </fieldset>
  );
}
OneLine.readsValue = false;
```

:::

`useAsTuple()` also gives a new form a place for each value. So call it in a component that is one control for all of them, such as a color picker, too. That one writes the whole list each time, `[...]`, never a single place in it.

## Next steps

- [Components That Hold Fields](./container-components): your own component for an object
- [Your Own Field Component](./custom-components): what each control has to do
- The functions in full: [Vue](/api/vue-form#composables-field-structure), [React](/api/react-form#fields-that-hold-others)
