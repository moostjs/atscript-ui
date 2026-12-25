---
description: Your own component for an object in a Vue or React form - an address on one line, an address that can be switched on, tabs with a count of errors - while our fields stand inside it.
---

# Components That Hold Fields

An object such as an address is a section in the form, with its fields one below the other. Your own component can lay them out in another way. The fields inside stay ours: they keep their data, their rules and their errors.

For one input take [Your Own Field Component](./custom-components). It also shows how to register a component.

## An address on one line {#an-object-of-your-own}

The component gets the description of the object as `field`, and shows each field in it with `<AsField>`:

```atscript
// src/order.as
export interface Order {
    @meta.label 'Ship to another address'
    @ui.form.component 'address'
    shipTo?: {
        @meta.label 'Street'
        @meta.required 'Which street?'
        street: string

        @meta.label 'Postcode'
        zip: string

        @meta.label 'City'
        city: string
    }
}
```

::: vue

```vue
<!-- src/AddressFields.vue -->
<script setup lang="ts">
import { AsField, useAsVisibleFields, type TAsComponentProps } from "@atscript/vue-form";
import { isObjectField } from "@atscript/ui";

const props = defineProps<TAsComponentProps>();
const fields = useAsVisibleFields(() =>
  props.field && isObjectField(props.field) ? props.field.objectDef.fields : [],
);
const toggle = (event: Event) =>
  props.onToggleOptional?.((event.target as HTMLInputElement).checked);
</script>

<template>
  <fieldset
    v-show="!hidden"
    :class="props.class"
    :style="props.style"
    :aria-describedby="error ? errorId : undefined"
  >
    <legend>
      <label v-if="optional">
        <input
          type="checkbox"
          :checked="model.value != null"
          :disabled="disabled || readonly"
          @change="toggle"
        />
        {{ title }}
      </label>
      <template v-else>{{ title }}</template>
    </legend>
    <div v-if="model.value != null" class="address-line">
      <div v-for="inner in fields" :key="inner.path">
        <AsField :field="inner" />
      </div>
    </div>
    <p v-if="error" :id="errorId" role="alert">{{ error }}</p>
  </fieldset>
</template>

<style>
.address-line {
  display: flex;
  flex-wrap: wrap;
  gap: 1em;
}
</style>
```

:::

::: react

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
    <fieldset
      hidden={props.hidden}
      className={props.className}
      style={props.style}
      aria-describedby={props.error ? props.errorId : undefined}
    >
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
      {isSet && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "1em" }}>
          {fields.map((inner) => (
            <div key={inner.path}>
              <AsField field={inner} />
            </div>
          ))}
        </div>
      )}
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

`readsValue = false` says that the component does not use `value`. It then does not render at each key typed in its fields.

:::

- **An optional object** starts without a value. `onToggleOptional(true)` fills it with its start values, `false` takes it away, and what was typed in it is gone. For a [related row](./nested-objects#related-rows) of a stored record there is no `onToggleOptional`: leave the checkbox out.
- **Hidden fields** are left out by `useAsVisibleFields()`, also those hidden by a [function](./dynamic-fields#show-or-hide), and related rows that were not loaded.
- **Each field has a `<div>` of its own.** Its class is made for the 12 columns of our [grid](./grid-layout), and would not fit into yours. For our grid, take `<AsIterator>` as below.
- **The lock comes by itself:** in a read-only or disabled object all fields are locked.

## Tabs {#container-renderers}

Here each object inside becomes a tab. The number next to its name says how many errors are in it:

```atscript
// src/order.as
export interface Order {
    @meta.label 'Details'
    @ui.form.component 'tabs'
    details: {
        @meta.label 'Delivery'
        delivery: {
            @meta.label 'Street'
            @meta.required 'Which street?'
            street: string
        }

        @meta.label 'Invoice'
        invoice: {
            @meta.label 'Company'
            @meta.required 'Which company?'
            company: string
        }
    }
}
```

::: vue

```vue
<!-- src/FormTabs.vue -->
<script setup lang="ts">
import {
  AsIterator,
  useAsDescendantErrorCounts,
  useAsFieldScope,
  useAsVisibleFields,
  type TAsComponentProps,
} from "@atscript/vue-form";
import { isObjectField, META_LABEL, UI_FORM_FN_LABEL } from "@atscript/ui";
import { computed, ref, useTemplateRef } from "vue";

const props = defineProps<TAsComponentProps>();
const inner = computed(() =>
  props.field && isObjectField(props.field) ? props.field.objectDef : undefined,
);
const visible = useAsVisibleFields(() => inner.value?.fields);
const tabs = computed(() => visible.value.filter(isObjectField));
const others = computed(() => visible.value.filter((field) => !isObjectField(field)));

const chosen = ref<string>();
const active = computed(() => tabs.value.find((t) => t.path === chosen.value) ?? tabs.value[0]);

const { absolutePath, resolveProp } = useAsFieldScope();
const errors = useAsDescendantErrorCounts();
const buttons = useTemplateRef<HTMLElement[]>("buttons");

function move(step: number) {
  const { length } = tabs.value;
  const index = (tabs.value.indexOf(active.value) + step + length) % length;
  chosen.value = tabs.value[index].path;
  buttons.value?.[index].focus();
}
</script>

<template>
  <div v-show="!hidden" :class="props.class" :style="props.style">
    <div v-if="inner && others.length" class="as-form-grid">
      <AsIterator :def="inner" :fields="others" />
    </div>
    <div role="tablist" :aria-label="title">
      <button
        v-for="tab in tabs"
        :id="`${inputId}-${tab.name}`"
        :key="tab.path"
        ref="buttons"
        type="button"
        role="tab"
        :aria-selected="tab === active"
        :aria-controls="`${inputId}-panel`"
        :tabindex="tab === active ? 0 : -1"
        @click="chosen = tab.path"
        @keydown.right.prevent="move(1)"
        @keydown.left.prevent="move(-1)"
      >
        {{ resolveProp(tab, UI_FORM_FN_LABEL, META_LABEL) ?? tab.name }}
        <span v-if="errors?.get(absolutePath(tab))">({{ errors.get(absolutePath(tab)) }})</span>
      </button>
    </div>
    <div
      v-if="active"
      :id="`${inputId}-panel`"
      :key="active.path"
      role="tabpanel"
      :aria-labelledby="`${inputId}-${active.name}`"
      class="as-form-grid"
    >
      <AsIterator :def="active.objectDef" :path-prefix="active.path" :levels="1" />
    </div>
    <p v-if="error" :id="errorId" role="alert">{{ error }}</p>
  </div>
</template>
```

:::

::: react

```tsx
// src/form-tabs.tsx
import {
  AsIterator,
  isObjectField,
  META_LABEL,
  UI_FORM_FN_LABEL,
  useAsDescendantErrorCounts,
  useAsFieldScope,
  useAsVisibleFields,
  useTracked,
  type AsComponentProps,
} from "@atscript/react-form";
import { useState, type KeyboardEvent } from "react";

export function FormTabs(props: AsComponentProps) {
  const { field, inputId, error } = props;
  const inner = isObjectField(field) ? field.objectDef : undefined;
  const visible = useAsVisibleFields(inner?.fields);
  const tabs = visible.filter(isObjectField);
  const others = visible.filter((other) => !isObjectField(other));

  const [chosen, setChosen] = useState<string>();
  const active = tabs.find((tab) => tab.path === chosen) ?? tabs[0];

  const { absolutePath, resolveProp } = useAsFieldScope();
  const errors = useAsDescendantErrorCounts();
  const labels = useTracked(() =>
    tabs.map((tab) => resolveProp<string>(tab, UI_FORM_FN_LABEL, META_LABEL) ?? tab.name),
  );

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = (tabs.indexOf(active) + step + tabs.length) % tabs.length;
    setChosen(tabs[index].path);
    event.currentTarget.querySelectorAll("button")[index].focus();
  }

  return (
    <div hidden={props.hidden} className={props.className} style={props.style}>
      {inner && others.length > 0 && (
        <div className="as-form-grid">
          <AsIterator def={inner} fields={others} />
        </div>
      )}
      <div role="tablist" aria-label={props.title} onKeyDown={onKeyDown}>
        {tabs.map((tab, index) => {
          const count = errors.get(absolutePath(tab));
          return (
            <button
              key={tab.path}
              id={`${inputId}-${tab.name}`}
              type="button"
              role="tab"
              aria-selected={tab === active}
              aria-controls={`${inputId}-panel`}
              tabIndex={tab === active ? 0 : -1}
              onClick={() => setChosen(tab.path)}
            >
              {labels[index]} {count && `(${count})`}
            </button>
          );
        })}
      </div>
      {active && (
        <div
          key={active.path}
          id={`${inputId}-panel`}
          role="tabpanel"
          aria-labelledby={`${inputId}-${active.name}`}
          className="as-form-grid"
        >
          <AsIterator def={active.objectDef} pathPrefix={active.path} levels={1} />
        </div>
      )}
      {error && (
        <p id={props.errorId} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
FormTabs.readsValue = false;
```

:::

- **`path-prefix` / `pathPrefix`** says where the fields are in the data. `active.objectDef` knows only their own names, and a wrong prefix writes to the wrong place.
- **The `key`** gives each tab inputs of its own. Without it the inputs of the last tab are used again for the next one.
- **Only the open tab is on the page.** The data and the rules of the others stay in force. After a refused submit, the message above the submit button names their errors.
- **The keyboard:** the arrow keys move between the tabs, Tab goes on into the fields.

## More for such components {#more}

::: vue

| You want                                         | Take                                                                                                                                            |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| tabs for the whole form                          | `@ui.form.component 'tabs'` above the interface, and `objectDef.mainFields` in place of `objectDef.fields`                                      |
| an optional object in a tab                      | [`useAsOptionalField(tab)`](/api/vue-form#useasoptionalfield-field): `enabled` says if it has a value, `toggle(true)` gives it one              |
| an icon for a tab, written in the type           | [your own annotation](https://atscript.dev/packages/typescript/custom-annotations), read with `resolveProp(tab, undefined, "ui.form.tab.icon")` |
| a section with our header around your own fields | [`<AsCollapsible>`](./collapsible-sections)                                                                                                     |
| another list, or another choice of shapes        | [Your Own Array, Union or Tuple](./own-structures). With `<AsField>` or `<AsIterator>` you get ours                                             |

`useAsVisibleFields()`, `useAsFieldScope()` and `useAsDescendantErrorCounts()` have their details in the [reference](/api/vue-form#composables-custom-container-renderers). The names of the tabs in an app of several languages: [In your own components](/guide/i18n#in-your-own-components).

:::

::: react

| You want                                         | Take                                                                                                                                            |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| tabs for the whole form                          | `@ui.form.component 'tabs'` above the interface, and `objectDef.mainFields` in place of `objectDef.fields`                                      |
| an optional object in a tab                      | [`useAsOptionalField(tab)`](/api/react-form#useasoptionalfield-field): `enabled` says if it has a value, `toggle(true)` gives it one            |
| an icon for a tab, written in the type           | [your own annotation](https://atscript.dev/packages/typescript/custom-annotations), read with `resolveProp(tab, undefined, "ui.form.tab.icon")` |
| a section with our header around your own fields | [`<AsCollapsible>`](./collapsible-sections)                                                                                                     |
| another list, or another choice of shapes        | [Your Own Array, Union or Tuple](./own-structures). With `<AsField>` or `<AsIterator>` you get ours                                             |

`useAsVisibleFields()`, `useAsFieldScope()` and `useAsDescendantErrorCounts()` have their details in the [reference](/api/react-form#the-place-in-the-form). `resolveProp` and `absolutePath` read the form as it is now: call them in [`useTracked`](/api/react-form#following-the-state) to follow changes. The names of the tabs in an app of several languages: [In your own components](/guide/i18n#in-your-own-components).

:::

::: warning Read `field` each time
The form can get another description while your component is on the page, for example in another language. Read `field` in the template, in a `computed`, or while rendering. A copy that you made once keeps the old texts.
:::

## Lines and cards {#level-alternation}

The form shows an object as a section with a line above it, an object in it as a card, and the next one as a section again. It counts how deep it is.

Your markup replaces a section, so the form has to count it too: `levels` of `<AsIterator>` is the number of sections that your component stands for. With `1`, as in the tabs above, the objects in a tab look as they do in a section.

::: vue

Without `<AsIterator>`, call [`provideAsNestedLevel(1)`](/api/vue-form#provideasnestedlevel-levels) in the component around the fields.

:::

::: react

Without `<AsIterator>`, put [`<AsFieldScope levels={1}>`](/api/react-form#asfieldscope) around the fields.

:::

## Next steps

- [Your Own Array, Union or Tuple](./own-structures)
- [Collapsible Sections](./collapsible-sections)
- [A Form in Your Own Layout](./own-ui): the layout of the whole form
