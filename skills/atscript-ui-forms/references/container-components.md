# Components around other fields

Your own markup for an object, tabs, a list, a union, a tuple. The fields inside stay ours: data, rules, errors, lock. Register them like any [field component](customization.md): `@ui.form.component 'address'` and `components`. The props are the same; `field` describes the object or list.

- Yours are: the class, the style, `hidden`, and showing `error`.
- **Read `field` each time**, in the template, in a `computed` or while rendering: another language brings another description.
- **React: `MyComponent.readsValue = false`** when it does not use `value`, else it renders at each key typed in its fields.
- Each `<AsField>` in an element of its own: its class is made for our 12 columns. For our grid: `<div class="as-form-grid"><AsIterator :def="…" /></div>`.

## An object

An address that can be switched on:

```vue
<!-- src/AddressFields.vue -->
<script setup lang="ts">
import { AsField, useAsVisibleFields, type TAsComponentProps } from "@atscript/vue-form";
import { isObjectField } from "@atscript/ui";

const props = defineProps<TAsComponentProps>();
const fields = useAsVisibleFields(() =>
  props.field && isObjectField(props.field) ? props.field.objectDef.fields : [],
);
</script>

<template>
  <fieldset v-show="!hidden" :class="props.class" :style="props.style">
    <legend>
      <label v-if="optional">
        <input
          type="checkbox"
          :checked="model.value != null"
          :disabled="disabled || readonly"
          @change="onToggleOptional?.(($event.target as HTMLInputElement).checked)"
        />
        {{ title }}
      </label>
      <template v-else>{{ title }}</template>
    </legend>
    <template v-if="model.value != null">
      <div v-for="inner in fields" :key="inner.path"><AsField :field="inner" /></div>
    </template>
    <p v-if="error" :id="errorId" role="alert">{{ error }}</p>
  </fieldset>
</template>
```

```tsx
// src/address-fields.tsx
import {
  AsField,
  isObjectField,
  useAsVisibleFields,
  type AsComponentProps,
} from "@atscript/react-form";

export function AddressFields(props: AsComponentProps) {
  const { field, title, isSet, optional, onToggleOptional, error } = props;
  const fields = useAsVisibleFields(isObjectField(field) ? field.objectDef.fields : undefined);
  return (
    <fieldset hidden={props.hidden} className={props.className} style={props.style}>
      <legend>
        {optional ? (
          <label>
            <input
              type="checkbox"
              checked={isSet}
              disabled={props.disabled || props.readonly}
              onChange={(event) => onToggleOptional?.(event.target.checked)}
            />{" "}
            {title}
          </label>
        ) : (
          title
        )}
      </legend>
      {isSet &&
        fields.map((inner) => (
          <div key={inner.path}>
            <AsField field={inner} />
          </div>
        ))}
      {error && (
        <p id={props.errorId} role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
AddressFields.readsValue = false;
```

`onToggleOptional(false)` takes the object away, with what was typed in it. For a [related row](structural-fields.md#rows-of-a-related-table) of a stored record it is missing: show no checkbox then.

## Tabs

A component for an object whose inner objects are the tabs. The fields of one tab:

- Vue `<div :key="tab.path" class="as-form-grid"><AsIterator :def="tab.objectDef" :path-prefix="tab.path" :levels="1" /></div>`
- React `<div key={tab.path} className="as-form-grid"><AsIterator def={tab.objectDef} pathPrefix={tab.path} levels={1} /></div>`

| Need                    | Take                                                                                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| the tabs                | `useAsVisibleFields(…)` as above, `.filter(isObjectField)`; show the other fields with `<AsIterator def fields={others} />`                                    |
| name of a tab           | `const { resolveProp, absolutePath } = useAsFieldScope()`, `resolveProp(tab, UI_FORM_FN_LABEL, META_LABEL) ?? tab.name`; in React inside `useTracked(() => …)` |
| errors in a tab         | `useAsDescendantErrorCounts()`, `.get(absolutePath(tab))` (a computed map in Vue)                                                                              |
| an optional tab         | `useAsOptionalField(tab)`: `enabled`, `toggle(true)`                                                                                                           |
| tabs for the whole form | the annotation above the interface, `objectDef.mainFields` in place of `.fields`                                                                               |

- **`pathPrefix` is where the fields are in the data.** Without it they write to the wrong place.
- `levels` is how many sections your markup stands for, so that sections inside look right. Without `<AsIterator>`: Vue `provideAsNestedLevel(1)` in the setup of the component around the fields, React `<AsFieldScope levels={1}>`.
- The `key` gives each tab inputs of its own. Only the open tab is on the page; the rules of the others still count, and their errors stand above the submit button.
- `role="tablist"`, `tab`, `tabpanel`, arrow keys: yours.

## A row of a list

Often enough: `@ui.form.component 'order-line'` above the type of the row. The list keeps its header, "Add" and its limits. The component is the one of [an object](#an-object) without the checkbox, and has a button:

```vue
<button v-if="onRemove" type="button" :disabled="!canRemove" @click="onRemove">
  {{ removeLabel ?? "Remove" }}
</button>
```

React: `{onRemove && <button type="button" disabled={!canRemove} onClick={onRemove}>…</button>}`. `arrayIndex` is the number of the row, `model.value` / `value` its data (in React then without `readsValue = false`). Name the row: `role="group"` and `aria-label`. A button of your own for each row goes in here.

## A whole list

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
  <fieldset v-show="!hidden" ref="rootRef" :class="props.class" :style="props.style">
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
  const add = () =>
    focusNewFocusableAfter(
      () => addItem(),
      () => list.current,
    );
  return (
    <fieldset hidden={props.hidden} className={props.className} style={props.style}>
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
      <button ref={addButton} type="button" disabled={!canAdd} onClick={() => void add()}>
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

- Key: `itemKeys[index]` / `row.key`, never the index.
- `canAdd` and `canRemove` follow the limits and the lock. `addItem(1)` adds the second shape of a union. Also there: `clear()`, `addLabel`, `removeLabel`.
- `removeRowKeepingFocus` puts the focus on the next "Remove", else the one before, else "Add"; without it a keyboard user starts at the top of the page.

## A union

|                    | Vue `useAsUnion(props)`           | React `useAsUnion(props.field)` |
| ------------------ | --------------------------------- | ------------------------------- |
| shapes             | `unionField.value?.unionVariants` | `variants`                      |
| the one that shows | `localUnionIndex`                 | `currentIndex`                  |
| switch             | `changeVariant(index)`            | the same                        |
| it has a value     | `optionalEnabled`                 | `isSet`                         |
| the user is in it  | `editing`                         | the same                        |
| its fields         | `innerField`                      | `innerField`, `position`        |

The fields of the shape, with a `key` of its index:

```vue
<div
  v-if="optionalEnabled && innerField && isObjectField(innerField)"
  :key="localUnionIndex"
  class="as-form-grid"
>
  <AsIterator :def="innerField.objectDef" />
</div>
```

```tsx fragment
const fields = isSet && innerField && isObjectField(innerField) && (
  <AsFieldScope key={currentIndex} position={position}>
    <div className="as-form-grid">
      <AsIterator def={innerField.objectDef} />
    </div>
  </AsFieldScope>
);
```

- A shape that is a single value (`string | number`): `<AsField>` with `innerField`.
- A shape that is one fixed value (`'not_yet'`) has a `fixedValue` in its variant (`variants[currentIndex]?.fixedValue !== undefined`, in Vue `unionField.value?.unionVariants[localUnionIndex.value]`): show no input, `changeVariant` has written the value.
- Name of a shape: `variantLabel(variant, t, texts)` with `t` of `useAsLocale()` and `useAsModelTexts()` (in Vue call its result: `texts()`). It is "1. Card": `.replace(/^\d+\. /, "")`.

## A tuple

Vue `const { itemFields } = useAsTuple(props.field as FormTupleFieldDef)`, an `<AsField>` for each. React `const { positions } = useAsTuple(props.field)`, `<AsField field={field} arrayIndex={arrayIndex} />` for each `{ field, arrayIndex }`. One control for all positions, such as a color picker, calls it too, because it gives a new form a place for each value, and writes the whole list each time.

## A section with buttons in its header

`<AsCollapsible>` is the section of our objects and lists, for content of your own:

```vue
<!-- src/ParcelsSection.vue -->
<script setup lang="ts">
import { AsCollapsible, type TAsComponentProps } from "@atscript/vue-form";

const props = defineProps<TAsComponentProps<{ id: string; code: string }[]>>();
const print = () => window.print();
</script>

<template>
  <AsCollapsible
    :level="level ?? 1"
    :path="path"
    :title="title"
    :description="description"
    :hidden="hidden"
    :error="error"
    :is-dirty="isDirty"
    :class="props.class"
  >
    <template #actions><button type="button" @click="print">Print labels</button></template>
    <template #body>
      <p v-for="parcel in model.value" :key="parcel.id">{{ parcel.code }}</p>
    </template>
  </AsCollapsible>
</template>
```

React: the same props (`className`), `actions={<button …>}`, the body as children. Other parts: `title-extras`, `badges`, `empty` (React `titleExtras`, `badges`, `empty`).

- `level` and `path` are required. Odd levels have a line above, even ones are a card. For a section that is no field: `level` 1 and a `path` that no field has.
- The parts of the header show also while it is closed. Is it open: Vue `useAsNestedSectionsStore()?.isOpen(path)`, React `useAsNestedSections().isOpen(path)`.
- It starts closed; `defaultOpen` opens it.
- Optional value with an "Add …" button: `optional`, `optionalEnabled` (is it set), `onAdd={() => onToggleOptional?.(true)}`, `locked={disabled || readonly}`.
- In a card of yours with a padding the lines reach its edge with the same value in `--as-inset`: `style="padding: 24px; --as-inset: 24px"`.
